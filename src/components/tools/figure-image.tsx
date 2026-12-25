"use client";

// A Client Component: the picture is drawn from the reader's own choices and saved on their device (JCE-398).

import { useState } from "react";
import { useEnglish } from "@/hooks/use-english";
import { FIGURE_SIZES, figureSvg, type FigureSize, type FigureSpec } from "@/lib/figure-image";
import { cn } from "@/lib/utils";

function save(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  // A browser may start reading the address after click() returns.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const dataUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

async function toPng(svg: string, size: FigureSize): Promise<Blob> {
  const image = new Image();
  image.src = dataUrl(svg);
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = FIGURE_SIZES[size].width;
  canvas.height = FIGURE_SIZES[size].height;
  canvas.getContext("2d")!.drawImage(image, 0, 0);
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("no image"))), "image/png"));
}

/** `make` is called only when the panel is open, with the size, so its text can say how many are drawn. */
export function FigureImage({ name, make }: { name: string; make: (size: FigureSize) => FigureSpec }) {
  const { t } = useEnglish();
  const [open, setOpen] = useState(false);
  const [size, setSize] = useState<FigureSize>("square");
  const [failed, setFailed] = useState(false);
  const svg = open ? figureSvg(make(size), size) : "";
  const button = "min-h-11 rounded-full border px-4 text-xs";
  return (
    <details className="mt-4 rounded-md border border-border px-3 text-sm" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="flex min-h-11 cursor-pointer items-center">{t("図を画像で保存（記事・資料・動画用）", "Save as a picture (for articles, slides and video)")}</summary>
      {open && (
        <div className="space-y-3 pb-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label={t("大きさ", "Size")}>
            {(Object.keys(FIGURE_SIZES) as FigureSize[]).map((s) => (
              <button key={s} type="button" aria-pressed={size === s} onClick={() => setSize(s)} className={cn(button, size === s ? "border-navy bg-navy text-white" : "border-border hover:border-foreground")}>
                {t(FIGURE_SIZES[s].ja, FIGURE_SIZES[s].en)}
              </button>
            ))}
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element -- drawn in the browser, nothing to optimise */}
          <img src={dataUrl(svg)} alt={make(size).title} className="mx-auto max-h-[28rem] w-auto max-w-full rounded border border-border" />
          <div className="flex flex-wrap gap-2">
            <button type="button" className={cn(button, "border-navy bg-navy text-white")} onClick={() => toPng(svg, size).then((b) => { setFailed(false); save(`${name}-${size}.png`, b); }, () => setFailed(true))}>{t("PNGで保存", "Save PNG")}</button>
            <button type="button" className={cn(button, "border-border hover:border-foreground")} onClick={() => save(`${name}-${size}.svg`, new Blob([svg], { type: "image/svg+xml" }))}>{t("SVGで保存", "Save SVG")}</button>
          </div>
          {failed && <p role="status" className="text-xs">{t("PNGを作れませんでした。SVGで保存してください。", "The PNG could not be made. Please save the SVG.")}</p>}
          <p className="text-xs leading-5 text-muted-foreground">{t("期間・対象・出典・このサイトのアドレスを画像の中に入れています。使うときは切り取らずに載せてください。数値は後から訂正されることがあるため、公開前に元のページで確かめてください。", "The period, who is counted, the source and this site’s address are inside the picture; please do not crop them out. Figures can be corrected later, so check the page before you publish.")}</p>
        </div>
      )}
    </details>
  );
}
