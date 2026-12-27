"use client";

// A Client Component: the notebook is the reader's own state (localStorage) over the build-time index (JCE-395).

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { RegistrationGate } from "@/components/company/registration-gate";
import { AccountSave, ShareBox, useShares } from "@/components/notebook/notebook-account";
import { FieldOptions, fieldsOf, figure, reasonText, type English } from "@/components/screening/field-text";
import { useEnglish } from "@/hooks/use-english";
import { useLocalStore } from "@/hooks/use-local-store";
import {
  decodeNotebook, encodeNotebook, encodeWhole, middleOf, newNotebook, NOTE_KEYS, NOTEBOOK_LIMITS, percentile, renewed,
  type Clip, type Notebook, type NoteKey,
} from "@/lib/notebook";
import { openShared, tokenIn, unshareNotebook } from "@/lib/account-notebooks";
import { evaluate, formulaUnit, parseFormula } from "@/lib/formula";
import { usePlan, useRegistration } from "@/lib/plan";
import { figureOf, valueOf, withMore, type FieldId, type ScreeningIndex, type ScreeningRow } from "@/lib/screening";
import { favoritesStore, notebooksStore } from "@/lib/storage/stores";
import { saveTable, toTsv } from "@/lib/tool-csv";
import { cn } from "@/lib/utils";

const field = "min-h-11 w-full rounded-md border border-border bg-background px-3 text-sm";
const pill = "inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm hover:border-foreground disabled:opacity-50";
const fold = (s: string) => s.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
const number = (v: number) => v.toLocaleString("ja-JP", { maximumFractionDigits: Math.abs(v) >= 100 ? 1 : 2 });

const NOTES: Record<NoteKey, { ja: string; en: string; hintJa: string; hintEn: string }> = {
  question: { ja: "調べたいこと", en: "Question", hintJa: "例：原材料が上がった年に、利益率はどう動いたか", hintEn: "e.g. What happened to margins in the year materials rose?" },
  hypothesis: { ja: "仮説", en: "Hypothesis", hintJa: "いまの自分の見立て", hintEn: "What you think now" },
  support: { ja: "支える事実", en: "Facts for it", hintJa: "数値と、どの書類で確かめたか", hintEn: "Figures, and the filing you checked them in" },
  against: { ja: "合わない事実", en: "Facts against it", hintJa: "仮説では説明できない数値や会社", hintEn: "Figures or companies it does not explain" },
  next: { ja: "次に確かめること", en: "To check next", hintJa: "足りないデータ、読む書類", hintEn: "Missing data, filings to read" },
};

type Column = { key: string; name: string; note: string; of: (r: ScreeningRow) => number | null; text: (r: ScreeningRow) => string; middle: (v: number) => string; remove: () => void };

export function NotebookTool() {
  const l = useEnglish();
  const { t, f: fig, company, label } = l;
  const notebooks = useLocalStore(notebooksStore);
  const favorites = useLocalStore(favoritesStore);
  const plan = usePlan();
  const registered = useRegistration();
  const limit = plan || registered ? NOTEBOOK_LIMITS.companies : NOTEBOOK_LIMITS.guestCompanies;
  const [index, setIndex] = useState<ScreeningIndex | null>(null);
  const [failed, setFailed] = useState(false);
  const [current, setCurrent] = useState<string | null>(null);
  const [incoming, setIncoming] = useState<Notebook | null>(null);
  const [shared, setShared] = useState<"gone" | "error" | { on: string } | null>(null);
  const [shares, setShares] = useShares();
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState({ name: "", text: "" });
  const [place, setPlace] = useState<"none" | "all" | "industry">("none");
  const [axes, setAxes] = useState<[string, string]>(["", ""]);
  const [said, setSaid] = useState("");

  useEffect(() => {
    // Through a promise like the download below: the address is known only in the browser.
    const id = `n${Date.now().toString(36)}`;
    const token = tokenIn(window.location.hash);
    if (token) void openShared(token, id).then((r) => { if (typeof r === "string") setShared(r); else { setIncoming(r.notebook); setShared({ on: r.sharedOn }); } });
    else void Promise.resolve(decodeNotebook(window.location.hash, id)).then(setIncoming);
    fetch("/screening.json")
      .then((r) => (r.ok ? (r.json() as Promise<ScreeningIndex>) : Promise.reject(new Error(String(r.status)))))
      .then((loaded) => setIndex(withMore(loaded)), () => setFailed(true));
  }, []);

  const rows = useMemo(() => new Map(index?.rows.map((r) => [r.id, r]) ?? []), [index]);
  const names = useMemo(() => new Map(index?.industries.map((i) => [i.id, label(i.name)]) ?? []), [index, label]);
  const book = incoming ?? notebooks.find((n) => n.id === current) ?? notebooks[0] ?? null;

  if (failed) return <p className="text-sm">{t("データを読み込めませんでした。時間をおいて、ページを開き直してください。", "The data could not be loaded. Please reopen the page after a while.")}</p>;
  if (!index) return <p className="text-sm text-muted-foreground">{t("読み込んでいます…", "Loading…")}</p>;

  const save = (next: Notebook) => {
    const known = notebooks.some((n) => n.id === next.id);
    const ok = notebooksStore.set(known ? notebooks.map((n) => (n.id === next.id ? next : n)) : [next, ...notebooks]);
    setSaid(ok ? "" : t("この端末に保存できませんでした。ブラウザの設定で、サイトのデータの保存が止められている可能性があります。", "It could not be saved on this device. Your browser may be blocking site data."));
  };
  const create = (n: Notebook) => { save(n); setCurrent(n.id); setIncoming(null); setShared(null); if (window.location.hash) window.history.replaceState(null, "", window.location.pathname); };
  const untitled = t("名前のないノート", "Untitled notebook");
  const full = notebooks.length >= NOTEBOOK_LIMITS.notebooks;

  const unopened = typeof shared === "string" && (
    <p role="status" className="rounded-xl border border-border p-4 text-sm leading-6">{shared === "gone" ? t("このリンクのノートは、共有が終わっています。", "The notebook behind this link is no longer shared.") : t("共有されたノートを読み込めませんでした。時間をおいて、ページを開き直してください。", "The shared notebook could not be loaded. Please reopen the page after a while.")}</p>
  );

  if (!book)
    return (
      <div className="space-y-4">
      {unopened}
      <AccountSave />
      <div className="rounded-xl border border-border p-6">
        <p className="text-sm leading-7">{t("まだノートがありません。会社を選んで、最初の1冊を作れます。", "You have no notebook yet. Choose companies to make the first one.")}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" onClick={() => create(newNotebook(""))} className="min-h-11 rounded-full bg-navy px-5 text-sm font-medium text-white">{t("ノートを作る", "Create a notebook")}</button>
          {favorites.length > 0 && <button type="button" onClick={() => create({ ...newNotebook(t("フォロー中の会社", "Companies I follow")), companies: favorites.filter((id) => rows.has(id)).slice(0, NOTEBOOK_LIMITS.companies) })} className={pill}>{t("フォロー中の会社で作る", "Start from the companies you follow")}</button>}
          <Link href="/screening" className={pill}>{t("財務で探した結果から作る", "Start from a financial search")}</Link>
        </div>
      </div>
      </div>
    );

  const edit = (part: Partial<Notebook>) => { if (incoming) setIncoming({ ...incoming, ...part }); else save({ ...book, ...part }); };
  const held = book.companies.flatMap((id) => rows.get(id) ?? []);
  const gone = book.companies.filter((id) => !rows.has(id));
  const shown = held.slice(0, limit);
  const fields = fieldsOf(l);
  const wanted = fold(query);
  const found = wanted.length > 0 ? index.rows.filter((r) => !book.companies.includes(r.id) && (fold(r.name).includes(wanted) || fold(company(r.id, r.name)).includes(wanted))).slice(0, 8) : [];
  const changed = renewed(book, rows);

  const columns: Column[] = [
    ...book.fields.map((id): Column => ({
      key: id, name: fields[id].short, note: fields[id].unit, of: (r) => valueOf(r, id), text: (r) => figure(r, id, l),
      middle: (v) => figure({ ...shown[0]!, topLine: null, [id]: v, more: { ...shown[0]!.more, [id]: v } } as ScreeningRow, id, l),
      remove: () => edit({ fields: book.fields.filter((x) => x !== id) }),
    })),
    ...book.formulas.flatMap((x, i): Column[] => {
      const parsed = parseFormula(x.text);
      if (!parsed.ok) return [];
      const of = (r: ScreeningRow) => evaluate(parsed.node, r);
      return [{ key: `f${i}`, name: x.name || t(`計算式${i + 1}`, `Formula ${i + 1}`), note: x.text, of, text: (r) => { const v = of(r); return v === null ? reasonText("uncomputed", t) : number(v); }, middle: number, remove: () => edit({ formulas: book.formulas.filter((_, j) => j !== i) }) }];
    }),
  ];
  const population = (c: Column, r: ScreeningRow) =>
    index.rows.filter((x) => place === "all" || (r.industries[0] !== undefined && x.industries[0] === r.industries[0])).flatMap((x) => c.of(x) ?? []);
  const standing = (c: Column, r: ScreeningRow): string | null => {
    const v = c.of(r);
    const p = place === "none" || v === null ? null : percentile(v, population(c, r));
    return p === null ? null : t(`下から${p}%`, `${p}% at or below`);
  };

  const parsedDraft = parseFormula(draft.text);
  const share = async (whole: boolean) => {
    const what = whole ? t("メモと資料も入っています", "your notes and materials are in it") : t("メモと資料は入っていません", "your notes and materials are not in it");
    window.history.replaceState(null, "", whole ? encodeWhole(book) : encodeNotebook(book));
    try { await navigator.clipboard.writeText(window.location.href); setSaid(t(`リンクをコピーしました（${what}）`, `Link copied (${what})`)); }
    catch { setSaid(t(`アドレスバーのURLをコピーしてください（${what}）`, `Please copy the URL in the address bar (${what})`)); }
  };
  const table = () => [
    [t(`日本企業百科事典 分析ノート。有価証券報告書（EDINET）の数値と、そこから計算した値。${index.asOf} 時点の掲載データ。空欄は数値がないもの。`, `Encyclopedia of Japanese Companies, analysis notebook. Figures from annual securities reports (EDINET) and values computed from them, as listed on ${index.asOf}. Blank: no figure.`)],
    [t("企業", "Company"), t("決算期", "Fiscal year"), ...columns.map((c) => `${c.name} (${c.note})`), t("ページ", "Page")],
    ...shown.map((r) => [company(r.id, r.name), r.fiscalYear && fig(r.fiscalYear), ...columns.map((c, i) => { const v = c.of(r); const id = book.fields[i]; return v === null ? null : id ? v / fields[id].scale : v; }), `https://kigyo-hyakka.com/companies/${r.id}/`]),
  ];
  const download = (format: "csv" | "xlsx") => saveTable(`notebook-${index.asOf}`, format, table(), [
    { name: t("計算式", "Formulas"), rows: [[t("数値", "Figure"), t("計算式", "Formula")], ...book.fields.map((id) => [fields[id].label, fields[id].formula ?? t("書類の印字のまま", "as printed")]), ...book.formulas.map((x) => [x.name, x.text])] },
    { name: t("仮説と資料", "Hypothesis"), rows: [...NOTE_KEYS.map((k) => [t(NOTES[k].ja, NOTES[k].en), book.notes[k] ?? ""]), [], [t("資料", "Material"), t("仮説との関係", "Against the hypothesis"), t("内容", "Content"), t("自分のメモ", "My note"), t("出典", "Source"), t("保存した日", "Saved on"), t("アドレス", "Address")], ...book.clips.map((c) => [c.title, stanceText(c.stance, t), c.detail, c.note, c.source, c.savedOn, c.href.startsWith("/") ? `https://kigyo-hyakka.com${c.href}` : c.href])] },
  ]);
  const copyTable = async () => {
    try { await navigator.clipboard.writeText(toTsv(table().slice(1))); setSaid(t("表をコピーしました。Excelやスプレッドシートにそのまま貼り付けられます。", "Table copied. Paste it straight into Excel or a spreadsheet.")); }
    catch { setSaid(t("コピーできませんでした。Excelでダウンロードしてください。", "It could not be copied. Please download the Excel file.")); }
  };
  const removeBook = () => {
    if (!window.confirm(t(`「${book.name || untitled}」を消します。メモも消え、元に戻せません。アカウントの控えと共有も消えます。`, `Delete “${book.name || untitled}”? Its notes, its copy on your account and its share go with it, and this cannot be undone.`))) return;
    notebooksStore.set(notebooks.filter((n) => n.id !== book.id));
    // A share outlives this device's copy unless it is withdrawn; the reader is told if that failed.
    if (shares.some((s) => s.notebookId === book.id)) void unshareNotebook(book.id).then((left) => { if (left) setShares(left); else setSaid(t("ノートは消しましたが、共有を止められませんでした。「アカウントの控えと共有を消す」から止められます。", "The notebook was deleted, but its share could not be stopped. Use “Remove copies and shares from the account”.")); });
    setCurrent(null);
  };
  const [xAxis, yAxis] = [columns.find((c) => c.key === axes[0]) ?? columns[0], columns.find((c) => c.key === axes[1]) ?? columns[1]];

  const updates = notebooks.map((n) => ({ n, ids: renewed(n, rows) })).filter((x) => x.ids.length > 0);

  return (
    <div className="space-y-9" data-print-page>
      <div className="hidden print:block">
        <p className="font-serif text-xl font-semibold">{book.name || untitled}</p>
        <p className="text-xs">{t(`日本企業百科事典 分析ノート（${index.asOf}時点の掲載データ）`, `Encyclopedia of Japanese Companies, analysis notebook (as listed on ${index.asOf})`)}</p>
      </div>
      {unopened}
      {!incoming && <AccountSave />}
      {!incoming && updates.length > 0 && (
        <details className="rounded-xl border border-border px-4 text-sm print:hidden">
          <summary className="flex min-h-11 cursor-pointer items-center">{t(`新しい決算が入った会社：${new Set(updates.flatMap((x) => x.ids)).size}社（すべてのノート）`, `Companies with a newer year: ${new Set(updates.flatMap((x) => x.ids)).size} (all notebooks)`)}</summary>
          <ul className="space-y-3 pb-4">
            {updates.map(({ n, ids }) => (
              <li key={n.id}>
                <button type="button" onClick={() => setCurrent(n.id)} className="min-h-9 font-medium underline-offset-2 hover:underline">{n.name || untitled}</button>
                <ul className="text-xs leading-6 text-muted-foreground">
                  {ids.map((id) => { const r = rows.get(id)!; return <li key={id}><Link href={`/companies/${id}`} className="text-foreground underline-offset-2 hover:underline">{company(id, r.name)}</Link> {fig(n.read[id]!)} → {fig(r.fiscalYear!)}{r.filed ? t(`（${r.filed}提出）`, ` (filed ${r.filed})`) : ""}</li>; })}
                </ul>
              </li>
            ))}
          </ul>
        </details>
      )}
      {incoming ? (
        <div className="rounded-xl border border-border p-4 text-sm leading-6">
          <p>{t("リンクから開いたノートです。保存すると、この端末の分析ノートに加わります。", "This notebook came from a link. Save it to add it to the notebooks on this device.")}</p>
          <p className="text-xs text-muted-foreground">{t("ノートの名前・計算式・メモは、作った読者が書いたものです。当サイトの見解や、投資の助言ではありません。", "The notebook’s name, formulas and notes were written by the reader who made it. They are not this site’s views or investment advice.")}{shared && typeof shared === "object" && t(`${shared.on}時点の写しです。`, ` Copy from ${shared.on}.`)}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={full} onClick={() => create(incoming)} className="min-h-11 rounded-full bg-navy px-5 text-sm font-medium text-white disabled:opacity-50">{t("ノートに保存", "Save as a notebook")}</button>
            <button type="button" onClick={() => { setIncoming(null); setShared(null); window.history.replaceState(null, "", window.location.pathname); }} className={pill}>{t("保存せずに自分のノートへ", "Go to my notebooks without saving")}</button>
          </div>
          {full && <p className="mt-2 text-xs text-muted-foreground">{t(`ノートは${NOTEBOOK_LIMITS.notebooks}冊までです。1冊消すと保存できます。`, `You can keep ${NOTEBOOK_LIMITS.notebooks} notebooks. Delete one to save this.`)}</p>}
        </div>
      ) : (
        <div className="flex flex-wrap items-end gap-2 print:hidden">
          <label className="block min-w-0 grow text-sm sm:max-w-xs"><span className="font-medium">{t("ノート", "Notebook")}</span>
            <select className={cn(field, "mt-1")} value={book.id} onChange={(e) => setCurrent(e.target.value)}>{notebooks.map((n) => <option key={n.id} value={n.id}>{n.name || untitled}</option>)}</select>
          </label>
          <button type="button" disabled={full} onClick={() => create(newNotebook(""))} className={pill}>{t("新しいノート", "New notebook")}</button>
          <button type="button" onClick={removeBook} className={pill}>{t("このノートを消す", "Delete this one")}</button>
        </div>
      )}

      <label className="block text-sm print:hidden"><span className="font-medium">{t("名前", "Name")}</span>
        <input className={cn(field, "mt-1 max-w-md")} maxLength={NOTEBOOK_LIMITS.name} value={book.name} placeholder={t("例：自動車部品の大手", "e.g. Large auto parts makers")} onChange={(e) => edit({ name: e.target.value })} />
      </label>

      <section className="print:hidden">
        <h2 className="font-serif text-lg font-semibold">{t("会社", "Companies")} <span className="figures text-sm font-normal text-muted-foreground">{book.companies.length}/{NOTEBOOK_LIMITS.companies}</span></h2>
        <input type="search" className={cn(field, "mt-2 max-w-md")} value={query} disabled={book.companies.length >= NOTEBOOK_LIMITS.companies} placeholder={t("会社名で探して加える", "Add a company by name")} aria-label={t("会社名で探して加える", "Add a company by name")} onChange={(e) => setQuery(e.target.value)} />
        {wanted && (
          <ul className="mt-1 max-w-md divide-y divide-border rounded-md border border-border">
            {found.map((r) => <li key={r.id}><button type="button" onClick={() => { edit({ companies: [...book.companies, r.id] }); setQuery(""); }} className="flex min-h-11 w-full items-center justify-between gap-3 px-3 text-left text-sm hover:bg-muted"><span>{company(r.id, r.name)}</span><span className="shrink-0 text-xs text-muted-foreground">{names.get(r.industries[0] ?? "") ?? ""}</span></button></li>)}
            {found.length === 0 && <li className="px-3 py-3 text-sm text-muted-foreground">{t("この名前の会社は、まだ見つかりません。", "No company by that name was found.")}</li>}
          </ul>
        )}
        {changed.length > 0 && !incoming && (
          <p className="mt-3 text-sm leading-6">
            {t("前に確認したあと、新しい期の数値が入った会社：", "Companies with a newer year since you last checked: ")}
            {changed.map((id) => company(id, rows.get(id)!.name)).join(t("、", ", "))}
          </p>
        )}
        {gone.length > 0 && <p className="mt-2 text-xs text-muted-foreground">{t(`いまの掲載にない会社：${gone.join("、")}`, `No longer listed here: ${gone.join(", ")}`)}</p>}
      </section>

      <section>
        <h2 className="font-serif text-lg font-semibold">{t("並べて見る", "Side by side")}</h2>
        <div className="mt-2 grid gap-3 sm:grid-cols-2 print:hidden">
          <label className="block text-sm"><span className="text-xs text-muted-foreground">{t(`数値を加える（${book.fields.length}/${NOTEBOOK_LIMITS.fields}）`, `Add a figure (${book.fields.length}/${NOTEBOOK_LIMITS.fields})`)}</span>
            <select className={cn(field, "mt-1")} value="" disabled={book.fields.length >= NOTEBOOK_LIMITS.fields} onChange={(e) => { const id = e.target.value as FieldId; if (id && !book.fields.includes(id)) edit({ fields: [...book.fields, id] }); }}>
              <option value="">{t("選ぶ", "Choose")}</option>
              <FieldOptions text={(id) => `${fields[id].label}${book.fields.includes(id) ? " ✓" : ""}`} l={l} />
            </select>
          </label>
          <label className="block text-sm"><span className="text-xs text-muted-foreground">{t("ほかの会社の中での位置", "Where each stands among others")}</span>
            <select className={cn(field, "mt-1")} value={place} onChange={(e) => setPlace(e.target.value as typeof place)}>
              <option value="none">{t("出さない", "Do not show")}</option><option value="all">{t("掲載企業すべての中で", "Among all listed companies")}</option><option value="industry">{t("同じ業界の中で", "Within its own industry")}</option>
            </select>
          </label>
        </div>
        {shown.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">{t("会社を加えると、ここに表ができます。", "Add companies and the table appears here.")}</p> : (
          <div className="mt-4 overflow-x-auto print:overflow-visible" tabIndex={0} role="region" aria-label={t("比較の表", "Comparison table")}>
            <table className="min-w-full text-sm">
              <thead>
                <tr className="border-b border-foreground/40 align-bottom text-xs">
                  <th scope="col" className="sticky left-0 z-10 bg-background py-2 pr-3 text-left font-medium">{t("会社", "Company")}</th>
                  {columns.map((c) => (
                    <th key={c.key} scope="col" className="px-2 py-2 text-right font-medium">
                      <span className="block">{c.name}</span>
                      <button type="button" onClick={c.remove} aria-label={t(`「${c.name}」を表から外す`, `Remove “${c.name}” from the table`)} className="inline-flex min-h-8 items-center font-normal text-muted-foreground underline underline-offset-2 hover:text-foreground print:hidden">{t("外す", "Remove")}</button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id} className="border-b border-border/70 align-top">
                    <th scope="row" className="sticky left-0 z-10 w-32 min-w-32 bg-background py-2 pr-3 text-left font-normal sm:w-56 sm:min-w-56">
                      <Link href={`/companies/${r.id}`} className="font-medium underline-offset-2 hover:underline">{company(r.id, r.name)}</Link>
                      <span className="block text-xs text-muted-foreground">{r.fiscalYear ? fig(r.fiscalYear) : ""}</span>
                      <button type="button" onClick={() => edit({ companies: book.companies.filter((id) => id !== r.id) })} aria-label={t(`${r.name}を外す`, `Remove ${company(r.id, r.name)}`)} className="inline-flex min-h-8 items-center text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground print:hidden">{t("外す", "Remove")}</button>
                    </th>
                    {columns.map((c) => { const where = standing(c, r); return <td key={c.key} className="figures px-2 py-2 text-right whitespace-nowrap"><span className={cn(figureCell(c, r) || "text-xs text-muted-foreground")}>{c.text(r)}</span>{where && <span className="block text-xs text-muted-foreground">{where}</span>}</td>; })}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-b border-foreground/40">
                  <th scope="row" className="sticky left-0 z-10 bg-background py-2 pr-3 text-left text-xs font-medium">{t("中央値", "Median")}</th>
                  {columns.map((c) => { const m = middleOf(shown.map(c.of)); return <td key={c.key} className="figures px-2 py-2 text-right whitespace-nowrap">{m ? <>{c.middle(m.median)}<span className="block text-xs text-muted-foreground">{t(`${m.count}社`, `n=${m.count}`)}</span></> : "—"}</td>; })}
                </tr>
              </tfoot>
            </table>
          </div>
        )}
        {held.length > limit && (
          <div className="mt-4">
            <RegistrationGate readOn={false} title={t(`${limit + 1}社目から`, `More than ${limit} companies`)} teaser={t(`登録なしでは${NOTEBOOK_LIMITS.guestCompanies}社まで、無料登録で${NOTEBOOK_LIMITS.companies}社まで並べられます。選んだ会社はノートに残っています。`, `You can line up ${NOTEBOOK_LIMITS.guestCompanies} companies without an account and ${NOTEBOOK_LIMITS.companies} with a free sign-up. The companies you chose stay in the notebook.`)}>{null}</RegistrationGate>
          </div>
        )}
        {place !== "none" && <p className="mt-2 text-xs leading-5 text-muted-foreground">{t("「下から30%」は、数値のある会社のうち30%がその値以下という意味です。高いほど良いという意味ではありません。数値のある会社が20社に満たないときは出しません。", "“30% at or below” means that 30% of the companies with a figure are at or below this one. Higher is not better. It is not shown when fewer than 20 companies have a figure.")}</p>}
        <p className="mt-2 text-xs leading-5 text-muted-foreground">{t("中央値は、数値のある会社が3社以上のときに出します。会計基準や事業の中身が違う会社では、同じ名前の数値でも意味が違うことがあります。", "The median needs figures from three companies or more. Between companies with different accounting standards or businesses, a figure of the same name can mean different things.")}</p>
      </section>

      <section className={book.formulas.length === 0 ? "print:hidden" : undefined}>
        <h2 className="font-serif text-lg font-semibold">{t("自分の計算式", "Your own formulas")} <span className="figures text-sm font-normal text-muted-foreground">{book.formulas.length}/{NOTEBOOK_LIMITS.formulas}</span></h2>
        <p className="mt-1 text-sm leading-6 text-muted-foreground print:hidden">{t("数値の名前を [ ] で囲み、+ − × ÷ とかっこで計算します。例：[売上高] ÷ [従業員] × 100（単位は下の一覧のとおりで、売上高は億円です）", "Put a figure’s name in [ ] and use + − × ÷ and parentheses, e.g. [Revenue] ÷ [Employees] × 100. Each figure is in the unit shown in the list below; revenue, for example, is in units of ¥100 million.")}</p>
        {book.formulas.length > 0 && <ul className="mt-2 text-sm">{book.formulas.map((x, i) => <li key={i} className="border-b border-border py-2"><span className="font-medium">{x.name || t(`計算式${i + 1}`, `Formula ${i + 1}`)}</span> <span className="text-muted-foreground">= {x.text}</span></li>)}</ul>}
        {book.formulas.length < NOTEBOOK_LIMITS.formulas && (
          <div className="mt-3 grid gap-3 sm:grid-cols-[14rem_minmax(0,1fr)] print:hidden">
            <label className="block text-sm"><span className="text-xs text-muted-foreground">{t("名前", "Name")}</span><input className={cn(field, "mt-1")} maxLength={NOTEBOOK_LIMITS.name} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
            <label className="block text-sm"><span className="text-xs text-muted-foreground">{t("式", "Formula")}</span><input className={cn(field, "mt-1")} maxLength={NOTEBOOK_LIMITS.formula} value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} /></label>
            <select className={field} value="" aria-label={t("式に数値を入れる", "Insert a figure")} onChange={(e) => { if (e.target.value) setDraft({ ...draft, text: `${draft.text}[${fields[e.target.value as FieldId].short}]` }); }}>
              <option value="">{t("式に数値を入れる", "Insert a figure")}</option><FieldOptions text={(id) => t(`${fields[id].short}（${formulaUnit(id, false)}）`, `${fields[id].short} (${formulaUnit(id, true)})`)} l={l} />
            </select>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" disabled={!parsedDraft.ok} onClick={() => { edit({ formulas: [...book.formulas, { name: draft.name.trim(), text: draft.text.trim() }] }); setDraft({ name: "", text: "" }); }} className={pill}>{t("表に加える", "Add to the table")}</button>
              {draft.text.trim() !== "" && !parsedDraft.ok && <span role="status" className="text-xs text-muted-foreground">{parsedDraft.at ? t(`「${parsedDraft.at}」のところで読めなくなります`, `Cannot read it at “${parsedDraft.at}”`) : t("式の途中です。数値の名前が1つは必要です", "Incomplete: at least one figure is needed")}</span>}
            </div>
          </div>
        )}
      </section>

      {xAxis && yAxis && shown.length >= 3 && (
        <section>
          <h2 className="font-serif text-lg font-semibold">{t("2つの数値で散らばりを見る", "Spread by two figures")}</h2>
          <div className="mt-2 grid max-w-xl grid-cols-2 gap-3 print:hidden">
            {([[t("横軸", "Across"), xAxis, 0], [t("縦軸", "Up"), yAxis, 1]] as const).map(([name, axis, i]) => (
              <label key={name} className="block text-sm"><span className="text-xs text-muted-foreground">{name}</span><select className={cn(field, "mt-1")} value={axis.key} onChange={(e) => setAxes(i === 0 ? [e.target.value, yAxis.key] : [xAxis.key, e.target.value])}>{columns.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}</select></label>
            ))}
          </div>
          <Spread rows={shown} x={xAxis} y={yAxis} l={l} />
        </section>
      )}

      <section>
        <h2 className="font-serif text-lg font-semibold">{t("仮説とメモ", "Hypothesis and notes")}</h2>
        <p className="mt-1 text-sm leading-6 text-muted-foreground print:hidden">{t("この端末の中だけに残ります。表だけのリンクとCSVには入りません。", "Kept on this device only. They are not in the table-only link or the CSV.")}</p>
        <div className="mt-3 grid gap-4 md:grid-cols-2 print:hidden">
          {NOTE_KEYS.map((k) => (
            <label key={k} className="block text-sm"><span className="font-medium">{t(NOTES[k].ja, NOTES[k].en)}</span>
              <textarea rows={3} maxLength={NOTEBOOK_LIMITS.note} className="mt-1 w-full rounded-md border border-border bg-background px-3 py-2 text-sm leading-6" placeholder={t(NOTES[k].hintJa, NOTES[k].hintEn)} value={book.notes[k] ?? ""} onChange={(e) => edit({ notes: { ...book.notes, [k]: e.target.value } })} />
            </label>
          ))}
        </div>
        {/* A text box prints only what fits in it; on paper the whole note is written out. */}
        <dl className="hidden text-sm leading-6 print:block">
          {NOTE_KEYS.filter((k) => book.notes[k]).map((k) => <div key={k} className="mt-2"><dt className="font-medium">{t(NOTES[k].ja, NOTES[k].en)}</dt><dd className="whitespace-pre-wrap">{book.notes[k]}</dd></div>)}
        </dl>
      </section>

      <section>
        <h2 className="font-serif text-lg font-semibold">{t("保存した資料", "Saved materials")} <span className="figures text-sm font-normal text-muted-foreground">{book.clips.length}/{NOTEBOOK_LIMITS.clips}</span></h2>
        {book.clips.length === 0 ? (
          <p className="mt-1 text-sm leading-7 text-muted-foreground print:hidden">
            {t("「ノートに保存」を押した画面や、有価証券報告書の一節が、ここに並びます。", "Views and passages of annual reports you save with “Save to notebook” are listed here.")}{" "}
            {([["/screening/", "財務で探す", "Screener"], ["/compare/", "企業を見比べる", "Compare"], ["/indicators/compare/", "指標を比べる", "Compare indicators"], ["/filing-search/", "有報の本文を探す", "Search annual reports"]] as const).map(([href, ja, english], i) => <span key={href}>{i > 0 && t("・", ", ")}<Link href={href} className="underline underline-offset-2">{t(ja, english)}</Link></span>)}
          </p>
        ) : (
          <>
            <p className="mt-1 text-sm leading-6 text-muted-foreground print:hidden">{t("仮説を支えるか、合わないかを自分で付けられます。内容は保存した日のもので、「同じ条件で開く」と、いまのデータで見直せます。", "Mark each as for or against your hypothesis. The content is as of the day you saved it; “Open again” shows the same view on today’s data.")}</p>
            {book.notes.hypothesis && <p className="mt-3 border-l-2 border-foreground/40 pl-3 text-sm leading-6"><span className="text-xs text-muted-foreground">{t("仮説", "Hypothesis")}</span><br />{book.notes.hypothesis}</p>}
            {(["for", "against", ""] as const).map((stance) => {
              const clips = book.clips.filter((c) => c.stance === stance);
              return clips.length === 0 ? null : (
                <div key={stance} className="mt-5">
                  <h3 className="text-sm font-semibold">{stanceText(stance, t)} <span className="figures font-normal text-muted-foreground">{clips.length}</span></h3>
                  <ul className="mt-1 divide-y divide-border">
                    {clips.map((c) => <ClipItem key={c.id} clip={c} l={l} change={(part) => edit({ clips: book.clips.map((x) => (x.id === c.id ? { ...x, ...part } : x)) })} remove={() => edit({ clips: book.clips.filter((x) => x.id !== c.id) })} />)}
                  </ul>
                </div>
              );
            })}
          </>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-2 border-t border-border pt-5 print:hidden">
        {!incoming && <button type="button" onClick={() => { save({ ...book, read: Object.fromEntries(held.flatMap((r) => (r.fiscalYear ? [[r.id, r.fiscalYear]] : []))) }); setSaid(t("いまの期を確認済みにしました。新しい期の数値が入ると、このノートでお知らせします。", "Marked as checked. This notebook will point out any company with a newer year.")); }} className={pill}>{t("いまの数値を確認済みにする", "Mark these figures as checked")}</button>}
        <button type="button" onClick={() => share(false)} className={pill}>{t("表だけのリンクをコピー", "Copy a link to the table only")}</button>
        <button type="button" onClick={() => share(true)} className={pill}>{t("メモと資料も含めたリンクをコピー", "Copy a link with notes and materials")}</button>
        <button type="button" onClick={copyTable} disabled={shown.length === 0} className={pill}>{t("表をコピー（Excel用）", "Copy the table (for Excel)")}</button>
        <button type="button" onClick={() => download("xlsx")} className={pill}>{t("Excelでダウンロード", "Download as Excel")}</button>
        <button type="button" onClick={() => download("csv")} disabled={shown.length === 0} className={pill}>{t("CSVでダウンロード", "Download as CSV")}</button>
        <button type="button" onClick={() => window.print()} className={pill}>{t("印刷・PDFで保存", "Print or save as PDF")}</button>
        {held.length > 1 && <Link href={`/compare?ids=${held.slice(0, 5).map((r) => r.id).join(",")}`} className={pill}>{t("比較のページで開く", "Open in Compare")}</Link>}
        <p role="status" className="w-full text-xs leading-5 text-muted-foreground">{said}</p>
      </div>
      {!incoming && <ShareBox key={book.id} book={book} shares={shares} setShares={setShares} />}
      <p className="text-xs leading-6 text-muted-foreground">{t(`数値は各社の有価証券報告書の最新期（${index.asOf} 時点の掲載データ）と、そこからの計算値です。各数値の計算式は「財務で探す」にあります。会社の良し悪しや投資の判断を示すものではありません。`, `Figures are from each company’s latest annual securities report (as listed on ${index.asOf}) and values computed from them; each formula is given on the Screener page. Nothing here is a judgment of a company or investment advice.`)}</p>
    </div>
  );
}

const stanceText = (stance: Clip["stance"], t: English["t"]) => (stance === "for" ? t("仮説を支える", "For the hypothesis") : stance === "against" ? t("仮説に合わない", "Against the hypothesis") : t("まだ決めていない", "Undecided"));

function ClipItem({ clip, l: { t }, change, remove }: { clip: Clip; l: English; change: (part: Partial<Clip>) => void; remove: () => void }) {
  const quote = clip.kind === "quote";
  return (
    <li className="py-4 break-inside-avoid">
      <p className="text-sm font-medium">{clip.title}</p>
      <p lang={quote ? "ja" : undefined} className={cn("mt-1 text-sm leading-6 whitespace-pre-line break-words", quote && "border-l-2 border-border pl-3")}>{clip.detail}</p>
      <p className="mt-1 text-xs leading-5 text-muted-foreground">{t("出典：", "Source: ")}{clip.source}{clip.savedOn && t(`（${clip.savedOn}保存）`, ` (saved ${clip.savedOn})`)}</p>
      {clip.note && <p className="mt-1 hidden text-sm leading-6 whitespace-pre-wrap print:block">{clip.note}</p>}
      <textarea rows={2} maxLength={NOTEBOOK_LIMITS.note} aria-label={t(`「${clip.title}」へのメモ`, `Note on “${clip.title}”`)} placeholder={t("ここから読み取ったこと", "What you read from it")} value={clip.note} onChange={(e) => change({ note: e.target.value })} className="mt-2 w-full max-w-2xl rounded-md border border-border bg-background px-3 py-2 text-sm leading-6 print:hidden" />
      <div className="mt-2 flex flex-wrap items-center gap-2 print:hidden">
        <div className="flex glass-seg" role="group" aria-label={t("仮説との関係", "Relation to the hypothesis")}>
          {([["for", "支える", "For"], ["against", "合わない", "Against"], ["", "未定", "Undecided"]] as const).map(([id, ja, en]) => <button key={id} type="button" aria-pressed={clip.stance === id} onClick={() => change({ stance: id })} className="min-h-11 px-3 text-xs">{t(ja, en)}</button>)}
        </div>
        {/* A plain link: the tools read their conditions from the address when the page loads. */}
        <a href={clip.href} {...(clip.href.startsWith("/") ? {} : { target: "_blank", rel: "noopener noreferrer" })} className={pill}>{quote ? t("書類を開く", "Open the filing") : t("同じ条件で開く", "Open again")}</a>
        <button type="button" onClick={remove} aria-label={t(`「${clip.title}」を消す`, `Remove “${clip.title}”`)} className="min-h-11 px-2 text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground">{t("消す", "Remove")}</button>
      </div>
    </li>
  );
}

/** Whether the cell holds a figure; a word for a missing one is set smaller, so it does not read as a value. */
const figureCell = (c: Column, r: ScreeningRow): string => ((c.key in r ? figureOf(r, c.key as FieldId) : c.of(r)) === null ? "" : "font-medium");

function Spread({ rows, x, y, l }: { rows: ScreeningRow[]; x: Column; y: Column; l: English }) {
  const [on, setOn] = useState<string | null>(null);
  const dots = rows.flatMap((r) => { const [a, b] = [x.of(r), y.of(r)]; return a === null || b === null ? [] : [{ r, a, b }]; });
  if (dots.length < 3) return <p className="mt-3 text-sm text-muted-foreground">{l.t("両方の数値がある会社が3社に満たないため、図にできません。", "Fewer than three companies have both figures, so there is no chart.")}</p>;
  const [W, H] = [360, 260];
  const scale = (values: number[], from: number, to: number) => { const [low, high] = [Math.min(...values), Math.max(...values)]; const pad = (high - low || Math.abs(high) || 1) * 0.08; return (v: number) => from + ((v - low + pad) / (high - low + 2 * pad)) * (to - from); };
  const [px, py] = [scale(dots.map((d) => d.a), 8, W - 8), scale(dots.map((d) => d.b), H - 8, 8)];
  const mid = [middleOf(dots.map((d) => d.a))!.median, middleOf(dots.map((d) => d.b))!.median] as const;
  const now = dots.find((d) => d.r.id === on);
  return (
    <figure className="mt-3 max-w-xl">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full border border-border" role="img" aria-label={l.t(`${x.name}と${y.name}の散布図。${dots.length}社`, `Scatter of ${x.name} and ${y.name}, ${dots.length} companies`)}>
        <line x1={px(mid[0])} x2={px(mid[0])} y1={0} y2={H} stroke="var(--border)" strokeDasharray="4 3" />
        <line x1={0} x2={W} y1={py(mid[1])} y2={py(mid[1])} stroke="var(--border)" strokeDasharray="4 3" />
        {dots.map((d) => (
          <g key={d.r.id} tabIndex={0} role="button" aria-label={l.company(d.r.id, d.r.name)} onPointerEnter={() => setOn(d.r.id)} onFocus={() => setOn(d.r.id)} onClick={() => setOn(d.r.id)}>
            <circle cx={px(d.a)} cy={py(d.b)} r="16" fill="transparent" />
            <circle cx={px(d.a)} cy={py(d.b)} r={on === d.r.id ? 6.5 : 4.5} fill="var(--ink, currentColor)" stroke="var(--background)" strokeWidth="1.5" />
            {dots.length <= 8 && <text x={px(d.a) > W * 0.6 ? px(d.a) - 8 : px(d.a) + 8} y={py(d.b) + 4} textAnchor={px(d.a) > W * 0.6 ? "end" : "start"} className="fill-foreground text-[10px]">{short(l.company(d.r.id, d.r.name))}</text>}
          </g>
        ))}
      </svg>
      <figcaption className="mt-2 min-h-10 glass-card rounded-2xl px-4 py-2 text-xs leading-5" aria-live="polite">
        {now ? `${l.company(now.r.id, now.r.name)}${l.t("：", ": ")}${x.name} ${x.text(now.r)}${l.t("、", ", ")}${y.name} ${y.text(now.r)}` : l.t(`→ ${x.name}、↑ ${y.name}。点線はこの表の中央値。点を押すと会社名と数値が出ます。`, `→ ${x.name}, ↑ ${y.name}. Dotted lines: medians of this table. Press a dot for the company and its figures.`)}
      </figcaption>
    </figure>
  );
}
const short = (name: string) => { const n = name.replace(/株式会社|Co\., ?Ltd\.|Corporation|, ?Inc\./g, "").trim(); return n.length > 14 ? `${n.slice(0, 13)}…` : n; };
