"use client";

// A Client Component: tens of KB per company, read only when the reader asks (JCE-392).

import { useState } from "react";
import { useEnglish } from "@/hooks/use-english";
import { loadNotes, NOTE_GROUPS, NOTE_LABELS, type FilingNotesData, type NoteBlock } from "@/lib/filing-notes";
import { formatDateJa } from "@/lib/utils/format";

const FIGURE = /^[△▲\-－―–(（]?[\d０-９][\d０-９,，.．]*[%％)）]?$|^[―－–-]$/;

function Block({ block }: { block: NoteBlock }) {
  if (block.type === "paragraph") return <p className="whitespace-pre-line">{block.text}</p>;
  return (
    <div className="overflow-x-auto" tabIndex={0} role="group">
      <table className="min-w-full border-collapse text-xs leading-5">
        <tbody>
          {block.rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, k) => {
                const [text, colSpan, rowSpan] = typeof cell === "string" ? [cell, 1, 1] : cell;
                return (
                  <td key={k} colSpan={colSpan} rowSpan={rowSpan} className={`border border-border px-2 py-1.5 align-top whitespace-pre-line ${FIGURE.test(text.trim()) ? "figures text-right whitespace-nowrap" : "min-w-20"}`}>
                    {text}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The filing's own notes and schedules, as printed: nothing is picked out, added up or judged. */
export function FilingNotes({ companyId }: { companyId: string }) {
  const { t, f } = useEnglish();
  const [state, setState] = useState<"idle" | "loading" | "failed" | "none">("idle");
  const [data, setData] = useState<FilingNotesData | null>(null);
  const open = () => {
    setState("loading");
    loadNotes(companyId).then((x) => { setData(x); setState(x ? "idle" : "none"); }, () => setState("failed"));
  };
  if (!data) {
    return (
      <div className="mt-5">
        {state !== "none" && (
          <button type="button" onClick={open} disabled={state === "loading"} className="min-h-11 rounded-full border border-border px-5 py-2 text-sm hover:border-foreground">
            {state === "loading" ? t("読み込んでいます…", "Loading…") : t("有報の注記・明細を読む（社債・設備・関係会社・監査など）", "Read the notes and schedules (bonds, facilities, affiliates, audit…)")}
          </button>
        )}
        <p aria-live="polite" className="mt-2 text-xs text-muted-foreground">
          {state === "failed" && t("読み込めませんでした。もう一度お試しください。", "Could not load. Please try again.")}
          {state === "none" && t("この会社の注記・明細は、このサイトにはまだありません。", "This site does not yet have the notes and schedules of this company.")}
        </p>
      </div>
    );
  }
  const period = f(formatDateJa(data.periodEnd));
  return (
    <div className="mt-6 border-t border-border pt-5">
      <h3 className="font-serif text-lg font-semibold">{t("有報の注記・明細", "Notes and schedules")}</h3>
      <p className="mt-2 text-xs leading-6 text-muted-foreground">
        {t("有価証券報告書に印字された文と表を、そのまま載せています。出典：", "The text and tables exactly as printed in the annual securities report, in Japanese. Source: ")}
        <a href={`https://disclosure2dl.edinet-fsa.go.jp/searchdocument/pdf/${data.pdf}.pdf`} target="_blank" rel="noopener noreferrer" className="link-ink">{t(`有価証券報告書（${period}期末、${data.pdf}）`, `annual securities report (year ended ${period}, ${data.pdf})`)}</a>
        {t("、EDINET。日本企業百科事典が項目ごとに並べ直しました。図は載せていません。「見つからない」は、有報のデータにその項目の目印が見つからなかったという意味で、該当する事実が無いという意味ではありません。会計基準によっては、別の注記に書かれます。", ", EDINET; arranged by subject by 日本企業百科事典. Figures and images are not included. “Not found” means the report’s data has no marker for that section, not that there is nothing to report; some accounting standards put it in another note.")}
      </p>
      {NOTE_GROUPS.map((group) => (
        <section key={group.en} className="mt-5">
          <h4 className="text-xs font-semibold tracking-[0.12em] text-muted-foreground">{t(group.ja, group.en)}</h4>
          <div className="mt-1 border-t border-border">
            {group.keys.map((key) => {
              const note = data.notes[key];
              const label = t(NOTE_LABELS[key].ja, NOTE_LABELS[key].en);
              if (!note?.blocks) {
                return (
                  <p key={key} className="flex min-h-11 flex-wrap items-baseline justify-between gap-x-4 border-b border-border py-3 text-sm text-muted-foreground">
                    <span>{label}</span>
                    <span className="text-xs">{note?.none ? t("該当なし（有報に明記）", "None (stated in the report)") : t("見つからない", "Not found")}</span>
                  </p>
                );
              }
              return (
                <details key={key} className="border-b border-border">
                  <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">
                    {label}
                    {note.scope === "company" && <span className="ml-2 text-xs font-normal text-muted-foreground">{t("提出会社", "filing company only")}</span>}
                  </summary>
                  <div lang="ja" className="space-y-3 pb-5 text-sm leading-7 break-words">
                    {note.blocks.map((block, i) => <Block key={i} block={block} />)}
                  </div>
                </details>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
