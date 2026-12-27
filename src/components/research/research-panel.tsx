"use client";

// A Client Component: プロ表示 is this browser's own setting, and the panel reads the page the reader has open (JCE-444).

import { PanelRightClose, PanelRightOpen, Pin, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { loadIndex, SearchSuggest } from "@/components/search/search-suggest";
import { useEnglish } from "@/hooks/use-english";
import { useLocalStore } from "@/hooks/use-local-store";
import { COMPARE_LIMITS } from "@/lib/compare";
import { actOf, cellsOf, companyOf, GO_KEYS, isPrimarySource } from "@/lib/research-panel";
import { recentlyViewedStore, RESEARCH_COMPANIES_LIMIT, researchCompaniesStore, settingsStore } from "@/lib/storage/stores";
import { toTsv } from "@/lib/tool-csv";

type PageTable = { title: string; size: string; node: HTMLTableElement };
type Found = { tables: PageTable[]; sources: { href: string; text: string }[] };

/** innerText, not textContent: the page holds both languages, and only the one shown is to be copied. */
const seen = (node: HTMLElement) => node.innerText.replace(/\s+/g, " ").trim();

/** A table inside a closed <details> still has an offsetParent, but its innerText is empty: only checkVisibility knows it is folded. */
const showing = (node: HTMLElement) => node.offsetParent !== null && (node.checkVisibility?.() ?? true);

/** The tables and source documents of the page as it stands now, folded ones left out. */
function readPage(): Found {
  const main = document.getElementById("main");
  if (!main) return { tables: [], sources: [] };
  const headings = [...main.querySelectorAll<HTMLElement>("h1,h2,h3,h4")];
  const tables = [...main.querySelectorAll("table")].filter((n) => showing(n) && n.rows.length > 1).map((node) => {
    const before = headings.filter((h) => h.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING && showing(h)).at(-1);
    return { node, title: (node.caption && seen(node.caption)) || (before && seen(before)) || "", size: `${node.rows.length}×${node.rows[0]!.cells.length}` };
  });
  const sources = new Map<string, string>();
  for (const a of main.querySelectorAll("a")) if (showing(a) && isPrimarySource(a.href) && !sources.has(a.href)) sources.set(a.href, seen(a));
  return { tables: tables.slice(0, 40), sources: [...sources].slice(0, 30).map(([href, text]) => ({ href, text: text || new URL(href).hostname })) };
}

export function ResearchPanel() {
  const professional = useLocalStore(settingsStore).professional;
  // Nothing of it runs, or listens for keys, for a reader who has not chosen プロ表示.
  return professional ? <Panel /> : null;
}

function Panel() {
  const { t, company } = useEnglish();
  const pathname = usePathname();
  const router = useRouter();
  const pins = useLocalStore(researchCompaniesStore);
  const recent = useLocalStore(recentlyViewedStore);
  const [open, setOpen] = useState(false);
  const [names, setNames] = useState<Map<string, string> | null>(null);
  const [found, setFound] = useState<Found>({ tables: [], sources: [] });
  const [said, setSaid] = useState("");
  const waiting = useRef(false);
  const here = companyOf(pathname);

  const pin = useCallback((id: string) => {
    const now = researchCompaniesStore.get();
    researchCompaniesStore.set(now.includes(id) ? now.filter((x) => x !== id) : [id, ...now].slice(0, RESEARCH_COMPANIES_LIMIT));
  }, []);
  const toggle = useCallback(() => setOpen((o) => !o), []);

  useEffect(() => {
    document.documentElement.toggleAttribute("data-research-open", open);
    return () => document.documentElement.removeAttribute("data-research-open");
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let live = true;
    if (!names) void loadIndex().then((all) => live && setNames(new Map(all.filter((e) => e.kind === "company").map((e) => [e.id, e.title]))));
    // The page's own tools draw their tables after their data arrives, and change them as the reader works.
    let timer = setTimeout(() => setFound(readPage()), 100);
    const main = document.getElementById("main");
    const watch = new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(() => setFound(readPage()), 500); });
    if (main) watch.observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ["open", "hidden"] });
    return () => { live = false; clearTimeout(timer); watch.disconnect(); };
  }, [open, names, pathname]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onKey = (e: KeyboardEvent) => {
      const at = e.target as HTMLElement;
      if (e.defaultPrevented || e.isComposing || at.closest?.("input,textarea,select,[contenteditable],[role=dialog]")) return;
      const act = actOf(e.key, waiting.current, e.ctrlKey || e.metaKey || e.altKey);
      clearTimeout(timer);
      waiting.current = act?.type === "wait";
      if (!act) return;
      if (act.type === "wait") timer = setTimeout(() => { waiting.current = false; }, 1500);
      else if (act.type === "go") router.push(act.href);
      else if (act.type === "pin") { if (here) pin(here); }
      else if (act.type === "panel") toggle();
      else {
        e.preventDefault();
        const field = document.getElementById("header-search");
        if (field?.offsetParent) field.focus();
        else setOpen(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); clearTimeout(timer); };
  }, [here, pin, toggle, router]);

  const nameOf = (id: string) => company(id, names ? (names.get(id) ?? id) : "…");
  const copy = async (table: PageTable) => {
    const rows = [...table.node.rows].map((r) => [...r.cells].map((c) => ({ text: seen(c), colSpan: c.colSpan, rowSpan: c.rowSpan })));
    try {
      await navigator.clipboard.writeText(toTsv(cellsOf(rows)));
      setSaid(t(`「${table.title}」をコピーしました。Excelにそのまま貼り付けられます。`, `Copied “${table.title}”. Paste it straight into Excel.`));
    } catch {
      setSaid(t("コピーできませんでした。ブラウザの許可を確かめてください。", "It could not be copied. Check the browser’s permission."));
    }
  };
  const heading = "text-xs font-semibold text-muted-foreground";
  const row = "flex min-h-11 items-center gap-2 border-b border-border/70 text-sm md:min-h-9";
  const compared = pins.slice(0, COMPARE_LIMITS.registered);

  return (
    <>
      <button type="button" aria-expanded={open} aria-controls="research-panel" onClick={toggle} className="fixed right-3 bottom-[calc(var(--bottom-nav-space)+0.25rem)] z-40 flex min-h-11 items-center gap-2 rounded-full glass-bar px-4 text-sm font-medium md:bottom-4 print:hidden">
        {open ? <PanelRightClose className="size-4" aria-hidden /> : <PanelRightOpen className="size-4" aria-hidden />}
        {t("調査パネル", "Research")}
      </button>
      {open && (
        <aside id="research-panel" aria-label={t("調査パネル", "Research panel")} className="fixed inset-x-0 bottom-0 z-50 max-h-[75dvh] overflow-y-auto overscroll-contain rounded-t-3xl border-t border-border bg-background px-4 pt-3 pb-6 shadow-lg md:inset-x-auto md:top-0 md:right-0 md:max-h-none md:w-[22rem] md:rounded-none md:border-t-0 md:border-l xl:shadow-none print:hidden">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-lg font-semibold">{t("調査パネル", "Research panel")}</h2>
            <button type="button" onClick={toggle} className="flex size-11 items-center justify-center" aria-label={t("閉じる", "Close")}><X className="size-5" aria-hidden /></button>
          </div>
          <p role="status" className="min-h-5 text-xs leading-5">{said}</p>
          <div className="mt-1 [&_form]:w-full"><SearchSuggest id="research-search" variant="header" /></div>

          <section className="mt-5">
            <h3 className={heading}>{t(`調査中の会社（${pins.length}）`, `Companies under study (${pins.length})`)}</h3>
            {here && <button type="button" onClick={() => pin(here)} className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-full border border-border px-4 text-sm hover:border-foreground"><Pin className="size-4" aria-hidden />{pins.includes(here) ? t("この会社を外す", "Remove this company") : t("この会社を固定する", "Pin this company")}</button>}
            {pins.length === 0 ? <p className="mt-2 text-xs leading-5 text-muted-foreground">{t("会社のページで「この会社を固定する」を押すと、ここに残ります。この端末の中だけの一覧です。", "Press “Pin this company” on a company page to keep it here, on this device only.")}</p> : (
              <>
                <ul className="mt-1">{pins.map((id) => <li key={id} className={row}><Link href={`/companies/${id}`} aria-current={id === here ? "page" : undefined} className="min-w-0 flex-1 truncate py-2 hover:underline aria-[current]:font-semibold">{nameOf(id)}</Link><Link href={`/companies/${id}/report`} className="shrink-0 px-2 py-2 text-xs text-muted-foreground hover:underline">{t("レポート", "Report")}</Link><button type="button" onClick={() => pin(id)} className="flex size-9 shrink-0 items-center justify-center text-muted-foreground" aria-label={t(`${nameOf(id)}を外す`, `Remove ${nameOf(id)}`)}><X className="size-4" aria-hidden /></button></li>)}</ul>
                {compared.length > 1 && <Link href={`/compare?ids=${compared.join(",")}`} className="mt-2 inline-flex min-h-11 items-center text-sm underline underline-offset-4">{t(`上から${compared.length}社を比較する`, `Compare the first ${compared.length}`)}</Link>}
              </>
            )}
          </section>

          <section className="mt-5">
            <h3 className={heading}>{t("最近見た会社", "Recently viewed")}</h3>
            {recent.length === 0 ? <p className="mt-2 text-xs text-muted-foreground">{t("まだありません。", "None yet.")}</p> : <ul className="mt-1 flex flex-wrap gap-x-4">{recent.map((id) => <li key={id}><Link href={`/companies/${id}`} className="inline-flex min-h-11 items-center text-sm hover:underline md:min-h-8">{nameOf(id)}</Link></li>)}</ul>}
          </section>

          <section className="mt-5">
            <h3 className={heading}>{t(`この画面の表（${found.tables.length}）`, `Tables on this page (${found.tables.length})`)}</h3>
            <ul className="mt-1">{found.tables.map((x, i) => <li key={i} className={row}><button type="button" onClick={() => x.node.scrollIntoView({ block: "center" })} className="min-w-0 flex-1 truncate py-2 text-left hover:underline">{x.title || t("無題の表", "Untitled table")}</button><span className="figures shrink-0 text-xs text-muted-foreground">{x.size}</span><button type="button" onClick={() => void copy(x)} className="min-h-9 shrink-0 rounded-full border border-border px-3 text-xs hover:border-foreground">{t("コピー", "Copy")}</button></li>)}</ul>
            {found.tables.length === 0 && <p className="mt-2 text-xs text-muted-foreground">{t("表示中の表はありません。", "No table is showing.")}</p>}
          </section>

          <section className="mt-5">
            <h3 className={heading}>{t(`この画面の一次資料（${found.sources.length}）`, `Source documents on this page (${found.sources.length})`)}</h3>
            <ul className="mt-1">{found.sources.map((s) => <li key={s.href} className={row}><a href={s.href} target="_blank" rel="noopener noreferrer" className="line-clamp-2 py-1.5 leading-5 hover:underline">{s.text}</a></li>)}</ul>
            {found.sources.length === 0 && <p className="mt-2 text-xs text-muted-foreground">{t("表示中の部分に、一次資料へのリンクはありません。", "No link to a source document is showing.")}</p>}
          </section>

          <section className="mt-5">
            <h3 className={heading}>{t("移動とキーボード", "Go to, and keys")}</h3>
            <ul className="mt-1">{GO_KEYS.map((g) => <li key={g.key} className={row}><Link href={g.href} className="flex-1 py-2 hover:underline">{t(g.label.ja, g.label.en)}</Link><kbd className="text-xs text-muted-foreground">G → {g.key.toUpperCase()}</kbd></li>)}</ul>
            <p className="mt-2 text-xs leading-5 text-muted-foreground">{t("/ 検索　P このパネル　A 開いている会社を固定・解除", "/ search · P this panel · A pin or unpin the open company")}</p>
          </section>
          <p className="mt-5 text-xs"><Link href="/settings" className="inline-flex min-h-11 items-center underline underline-offset-4">{t("プロ表示をやめる（設定）", "Turn off the professional view (settings)")}</Link></p>
        </aside>
      )}
    </>
  );
}
