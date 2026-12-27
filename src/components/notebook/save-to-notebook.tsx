"use client";

// A Client Component: it writes the reader's own notebook, which lives in this browser (JCE-441).

import { BookmarkPlus } from "lucide-react";
import { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useEnglish } from "@/hooks/use-english";
import { useLocalStore } from "@/hooks/use-local-store";
import { newClip, newNotebook, NOTEBOOK_LIMITS, withClip, type Clip, type Notebook } from "@/lib/notebook";
import { notebooksStore } from "@/lib/storage/stores";
import { cn } from "@/lib/utils";

export type ClipDraft = Pick<Clip, "kind" | "title" | "detail" | "href" | "source">;
type Props = { className?: string; label?: [ja: string, en: string] } & ({ make: () => ClipDraft; companyId?: undefined } | { companyId: string; make?: undefined });

/** 「ノートに保存」: the view as the reader left it, a passage of a filing, or a company, into a notebook they pick. */
export function SaveToNotebook({ className, label, make, companyId }: Props) {
  const { t } = useEnglish();
  const books = useLocalStore(notebooksStore);
  const [said, setSaid] = useState<string | null>(null);
  const untitled = t("名前のないノート", "Untitled notebook");

  const added = (book: Notebook): Notebook | string => {
    if (companyId !== undefined) {
      if (book.companies.includes(companyId)) return t("このノートには、もう入っています。", "It is already in this notebook.");
      if (book.companies.length >= NOTEBOOK_LIMITS.companies) return t(`1冊に入る会社は${NOTEBOOK_LIMITS.companies}社までです。`, `A notebook holds up to ${NOTEBOOK_LIMITS.companies} companies.`);
      return { ...book, companies: [...book.companies, companyId] };
    }
    const clip = newClip(make());
    if (clip.href.length > NOTEBOOK_LIMITS.clipHref) return t("条件が長すぎて保存できません。", "These conditions are too long to keep.");
    return withClip(book, clip) ?? t(`1冊に入る資料は${NOTEBOOK_LIMITS.clips}件までです。`, `A notebook holds up to ${NOTEBOOK_LIMITS.clips} items.`);
  };
  const put = (book: Notebook | null) => {
    const next = added(book ?? newNotebook(""));
    if (typeof next === "string") return setSaid(next);
    const ok = notebooksStore.set(book ? books.map((b) => (b.id === next.id ? next : b)) : [next, ...books]);
    setSaid(ok ? t(`「${next.name || untitled}」に入れました。`, `Added to “${next.name || untitled}”.`) : t("この端末に保存できませんでした。", "It could not be saved on this device."));
  };

  return (
    <Popover onOpenChange={(open) => { if (open) setSaid(null); }}>
      <PopoverTrigger asChild>
        <button type="button" className={className ?? "inline-flex min-h-11 items-center gap-2 rounded-full glass-button px-4 text-sm hover:border-foreground"}>
          <BookmarkPlus className="size-4 shrink-0" aria-hidden />
          {t(...(label ?? ["ノートに保存", "Save to notebook"]))}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" collisionPadding={12} className="max-w-[calc(100vw-1.5rem)]">
        {said === null ? (
          <>
            <p className="px-2 pt-1 text-xs leading-5 text-muted-foreground">{t("入れる分析ノートを選びます。アカウントへの保存をオンにしていなければ、この端末の中だけに残ります。", "Choose a notebook. It stays on this device unless you switched on saving to your account.")}</p>
            <ul className="max-h-64 overflow-y-auto">
              {books.map((b) => (
                <li key={b.id}>
                  <button type="button" onClick={() => put(b)} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-3 text-left hover:bg-muted">
                    <span className="min-w-0 truncate">{b.name || untitled}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{companyId !== undefined ? t(`${b.companies.length}社`, `${b.companies.length} companies`) : t(`資料${b.clips.length}件`, `${b.clips.length} items`)}</span>
                  </button>
                </li>
              ))}
              {books.length < NOTEBOOK_LIMITS.notebooks && (
                <li><button type="button" onClick={() => put(null)} className={cn("flex min-h-11 w-full items-center rounded-xl px-3 text-left font-medium hover:bg-muted", books.length > 0 && "border-t border-border")}>{t("＋ 新しいノートに入れる", "+ Put it in a new notebook")}</button></li>
              )}
            </ul>
          </>
        ) : (
          <div className="p-2" role="status">
            <p className="leading-6">{said}</p>
            {/* A plain link: the notebook reads this browser's own store when it opens. */}
            <a href="/notebook/" className="mt-1 inline-flex min-h-11 items-center underline underline-offset-2">{t("分析ノートを開く", "Open the notebook")}</a>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
