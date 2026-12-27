"use client";

// A Client Component: the industry, the years and the figures are the reader's choice; nothing chosen is sent (JCE-443).

import Link from "next/link";
import { useEffect, useState } from "react";
import { PositioningMap } from "@/components/company/positioning-map";
import { PremiumGate } from "@/components/company/premium-gate";
import { SaveToNotebook } from "@/components/notebook/save-to-notebook";
import { FieldOptions, fieldsOf } from "@/components/screening/field-text";
import { useEnglish } from "@/hooks/use-english";
import { displayCompanyName } from "@/lib/company-name";
import type { CompanyYears } from "@/lib/company-years";
import { falls, movement, yearsHeld } from "@/lib/industry-years";
import { quantile } from "@/lib/industry-figures";
import { figureOf, withMore, type FieldId, type ScreeningIndex } from "@/lib/screening";
import { saveTable } from "@/lib/tool-csv";
import { formatYen } from "@/lib/utils/format";

type Industry = { id: string; name: string; nameEn: string };
type State = { industry: string; other: string; from: number; to: number; fall: number };
/** 2020年度 is the first full year of the pandemic, the one fall nearly every record here is long enough to hold. */
const START: State = { industry: "automotive", other: "", from: 0, to: 0, fall: 2020 };
const SPREAD: FieldId[] = ["revenue", "revenueChange", "revenueCagr3", "operatingMargin", "netMargin", "roe", "roic", "equityRatio", "fcfMargin", "marginSpread10"];
const FIRST = 20;
/** Fewer than this and a quartile is one company's figure. */
const LEAST = 8;
const field = "mt-1 min-h-11 w-full rounded-md border border-border bg-background px-3 text-sm";
const button = "min-h-11 rounded-full border border-border px-4 text-sm hover:border-foreground";
const head = "py-2 pl-2 text-right font-medium";
const cell = "figures py-1.5 pl-2 text-right whitespace-nowrap";
/** Rounded first, so that a change too small to print carries no sign. */
const signed = (v: number, digits = 1) => { const shown = Math.abs(v).toFixed(digits); return `${Number(shown) === 0 ? "±" : v > 0 ? "+" : "−"}${shown}`; };

const get = <T,>(path: string): Promise<T> => fetch(path).then((r) => (r.ok ? (r.json() as Promise<T>) : Promise.reject(new Error(String(r.status)))));

export function IndustryCompare({ industries }: { industries: Industry[] }) {
  const l = useEnglish();
  const { t, f, company } = l;
  const text = fieldsOf(l);
  const [state, setState] = useState<State | null>(null);
  const [index, setIndex] = useState<ScreeningIndex | null>(null);
  const [years, setYears] = useState<Record<string, CompanyYears[]>>({});
  const [failed, setFailed] = useState(false);
  const [extra, setExtra] = useState<FieldId>("grossMargin");
  const [open, setOpen] = useState({ movers: false, falls: false });

  useEffect(() => {
    // The address is known only in the browser.
    void Promise.resolve(window.location.hash).then((hash) => {
      const [industry, other, from, to, fall] = hash.startsWith("#c=") ? decodeURIComponent(hash.slice(3)).split(",") : [];
      const known = (id?: string) => industries.some((i) => i.id === id);
      setState(known(industry) ? { industry: industry!, other: known(other) ? other! : "", from: Number(from) || 0, to: Number(to) || 0, fall: Number(fall) || START.fall } : START);
    });
    get<ScreeningIndex>("/screening.json").then((x) => setIndex(withMore(x)), () => setFailed(true));
  }, [industries]);

  const id = state?.industry;
  useEffect(() => {
    if (!id || years[id]) return;
    let live = true;
    get<CompanyYears[]>(`/industry-years/${id}.json`).then((x) => live && setYears((s) => ({ ...s, [id]: x })), () => live && setFailed(true));
    return () => { live = false; };
  }, [id, years]);

  const held = id ? years[id] : undefined;
  const spans = held ? yearsHeld(held) : [];
  const to = state && spans.includes(state.to) ? state.to : (spans.at(-1) ?? 0);
  const from = state && spans.includes(state.from) && state.from < to ? state.from : (spans.filter((y) => y < to).slice(-5)[0] ?? 0);
  const falling = spans.slice(1);
  const fall = state && falling.includes(state.fall) ? state.fall : (falling.at(-1) ?? 0);
  const moved = held && from > 0 && to > from ? movement(held, from, to) : null;
  const fell = held && fall > 0 ? falls(held, fall) : null;

  if (failed) return <p className="text-sm text-muted-foreground">{t("データを読み込めませんでした。通信状態を確かめて、もう一度開いてください。", "The data could not be loaded. Check your connection and open the page again.")}</p>;
  if (!state || !index || !held) return <p className="text-sm text-muted-foreground">{t("読み込んでいます…", "Loading…")}</p>;

  const set = (part: Partial<State>) => {
    const next = { ...state, ...part };
    setState(next);
    window.history.replaceState(window.history.state, "", `#c=${[next.industry, next.other, next.from, next.to, next.fall].join(",")}`);
  };
  const nameOf = (r: { id: string; name: string }) => company(r.id, displayCompanyName(r.name));
  const labelOf = (x: string) => { const i = industries.find((n) => n.id === x)!; return t(i.name, i.nameEn); };
  const yearText = (y: number) => t(`${y}年度`, `FY${y}`);
  const chosen = [state.industry, ...(state.other && state.other !== state.industry ? [state.other] : [])];
  const members = (x: string) => index.rows.filter((r) => r.industries[0] === x);
  const fields = SPREAD.includes(extra) ? SPREAD : [...SPREAD, extra];
  const show = (id: FieldId, v: number) => (id === "revenue" || text[id].unit === "円" || text[id].scale >= 1e6 ? f(formatYen(v)) : `${v.toLocaleString("ja-JP", { maximumFractionDigits: 1 }).replace("-", "−")}${text[id].unit === "%" ? "%" : ""}`);
  const spread = fields.map((id) => ({ id, by: chosen.map((x) => {
    const all = members(x);
    const values = all.map((r) => figureOf(r, id)).filter((v): v is number => v !== null);
    return { industry: x, of: all.length, n: values.length, q: values.length < LEAST ? null : ([0.25, 0.5, 0.75] as const).map((q) => quantile(values, q)!) };
  }) }));
  const note = t("有価証券報告書（EDINET）。計算は日本企業百科事典", "Annual securities reports (EDINET). Calculations by 日本企業百科事典");
  const href = `/industries/compare/#c=${[state.industry, state.other, from, to, fall].join(",")}`;
  const largest = [...members(state.industry)].sort((a, b) => (b.revenue ?? 0) - (a.revenue ?? 0))[0];
  const backText = (r: { back: number | null; known: boolean }) => (r.back !== null ? t(`${r.back}年後`, `${r.back} yr`) : r.known ? t("まだ", "Not yet") : t("不明", "Unknown"));
  const recovered = (n: number) => fell!.rows.filter((r) => r.back !== null && r.back <= n).length;

  const save = (name: string, format: "csv" | "xlsx", rows: (string | number | null)[][]) => saveTable(`${state.industry}-${name}`, format, [[t("日本企業百科事典 業界の中で会社を比べる", "Japan Company Encyclopedia, companies within an industry"), labelOf(state.industry)], [t("出典", "Source"), note], ...rows]);
  const outputs = (name: string, title: string, rows: () => (string | number | null)[][], detail: () => string) => (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      <button type="button" className={button} onClick={() => save(name, "csv", rows())}>CSV</button>
      <button type="button" className={button} onClick={() => save(name, "xlsx", rows())}>Excel</button>
      <SaveToNotebook make={() => ({ kind: "view", title, href, detail: detail(), source: note })} />
    </div>
  );

  return (
    <div className="space-y-12">
      <section aria-label={t("業界", "Industry")} className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm"><span className="font-medium">{t("業界", "Industry")}</span><select className={field} value={state.industry} onChange={(e) => set({ industry: e.target.value })}>{industries.map((i) => <option key={i.id} value={i.id}>{t(i.name, i.nameEn)}</option>)}</select></label>
        <label className="block text-sm"><span className="font-medium">{t("並べる業界（なくてもよい）", "Beside another industry (optional)")}</span><select className={field} value={state.other} onChange={(e) => set({ other: e.target.value })}><option value="">{t("並べない", "None")}</option>{industries.filter((i) => i.id !== state.industry).map((i) => <option key={i.id} value={i.id}>{t(i.name, i.nameEn)}</option>)}</select></label>
      </section>

      <section>
        <h2 className="font-serif text-xl font-semibold">{t("数字の散らばり", "How the figures are spread")}</h2>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">{t("会社を数字の小さい順に並べたとき、下から4分の1、真ん中、4分の3にあたる会社の値です。主業種がこの業界の会社の最新期だけを使います。", "The values a quarter, half and three quarters of the way up when companies are lined up from smallest to largest, using the latest year of companies whose main industry this is.")}</p>
        <label className="mt-3 block max-w-sm text-sm"><span className="font-medium">{t("数字を1つ足す", "Add a figure")}</span><select className={field} value={extra} onChange={(e) => setExtra(e.target.value as FieldId)}><FieldOptions text={(x) => text[x].label} l={l} /></select></label>
        <table className="mt-4 w-full text-sm">
          <thead><tr className="border-b border-foreground/40 text-xs"><th scope="col" className="py-2 text-left font-medium">{t("数字", "Figure")}</th><th scope="col" className={head}>{t("4分の1", "25%")}</th><th scope="col" className={head}>{t("中央値", "Median")}</th><th scope="col" className={head}>{t("4分の3", "75%")}</th></tr></thead>
          {spread.map((s) => (
            <tbody key={s.id} className="border-b border-border/70">
              {s.by.map((b, i) => (
                <tr key={b.industry}>
                  <th scope="row" className={`py-1.5 pr-1 text-left font-normal leading-5 ${i > 0 ? "text-xs text-muted-foreground" : ""}`}>
                    {i === 0 && <span className="block">{text[s.id].short}</span>}
                    <span className="block text-xs text-muted-foreground">{chosen.length > 1 && `${labelOf(b.industry)} `}{t(`${b.n}社／${b.of}社`, `${b.n}/${b.of}`)}</span>
                  </th>
                  {b.q ? b.q.map((v, k) => <td key={k} className={`${cell} align-bottom ${k === 1 ? "font-semibold" : ""}`}>{show(s.id, v)}</td>) : <td colSpan={3} className="py-1.5 text-right align-bottom text-xs text-muted-foreground">{t(`数字のある会社が${LEAST}社未満`, `Fewer than ${LEAST} companies have it`)}</td>}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
        <p className="mt-2 text-xs leading-5 text-muted-foreground">{t("「70社／84社」は、その数字がある会社の数と、この業界の会社の数です。数字のない会社を0として数えていません。", "“70/84” is how many of the industry’s companies have the figure. A missing figure is not counted as zero.")}</p>
        {outputs("spread", t(`${labelOf(state.industry)}：数字の散らばり`, `${labelOf(state.industry)}: spread of figures`), () => [[t("数字", "Figure"), t("計算式", "Formula"), t("業界", "Industry"), t("数字のある会社", "With the figure"), t("会社数", "Companies"), "25%", "50%", "75%"], ...spread.flatMap((s) => s.by.map((b) => [text[s.id].label, text[s.id].formula ?? t("印字のまま", "As printed"), labelOf(b.industry), b.n, b.of, ...(b.q ?? [null, null, null])]))], () => spread.flatMap((s) => s.by.filter((b) => b.q).map((b) => `${text[s.id].short}${chosen.length > 1 ? ` ${labelOf(b.industry)}` : ""} ${b.q!.map((v) => show(s.id, v)).join(" / ")} (${b.n}/${b.of})`)).join("\n"))}
      </section>

      {moved && (
        <section>
          <h2 className="font-serif text-xl font-semibold">{t("売上高の順位と構成比の変化", "Ranks and shares by revenue")}</h2>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:max-w-md">
            <label className="block text-sm"><span className="font-medium">{t("前", "From")}</span><select className={field} value={from} onChange={(e) => set({ from: Number(e.target.value), to })}>{spans.filter((y) => y < to).map((y) => <option key={y} value={y}>{yearText(y)}</option>)}</select></label>
            <label className="block text-sm"><span className="font-medium">{t("後", "To")}</span><select className={field} value={to} onChange={(e) => set({ to: Number(e.target.value), from: Math.min(from, spans[spans.indexOf(Number(e.target.value)) - 1]!) })}>{spans.slice(1).map((y) => <option key={y} value={y}>{yearText(y)}</option>)}</select></label>
          </div>
          <p className="mt-3 text-sm leading-7">{t(`比べられる${moved.rows.length}社の売上高の合計は、${formatYen(moved.before)}から${formatYen(moved.after)}へ${signed(moved.growth)}%変わりました。ほかの${moved.left}社は、どちらかの年の数字がないか、途中で会計基準・集計範囲・決算期が変わったため入れていません。`, `The combined revenue of the ${moved.rows.length} comparable companies went from ${f(formatYen(moved.before))} to ${f(formatYen(moved.after))} (${signed(moved.growth)}%). The other ${moved.left} are left out: a year is missing, or the accounting standard, scope or year-end changed in between.`)}{moved.leftLargest.length > 0 && ` ${t(`入れていない会社のうち売上高の大きい順：${moved.leftLargest.map(nameOf).join("、")}。`, `The largest left out: ${moved.leftLargest.map(nameOf).join(", ")}.`)}`}</p>
          <table className="mt-3 w-full text-sm">
            <thead><tr className="border-b border-foreground/40 align-bottom text-xs"><th scope="col" className="py-2 text-left font-medium">{t("会社", "Company")}</th><th scope="col" className={head}>{t("順位", "Rank")}</th><th scope="col" className={head}>{t("構成比", "Share")}<span className="block font-normal text-muted-foreground">{t("（増減）", "(change)")}</span></th><th scope="col" className={head}>{t("寄与", "Contrib.")}<span className="block font-normal text-muted-foreground">{t("ポイント", "points")}</span></th></tr></thead>
            <tbody>{(open.movers ? moved.rows : moved.rows.slice(0, FIRST)).map((r) => <tr key={r.id} className="border-b border-border/70"><th scope="row" className="py-1.5 text-left leading-5 font-normal"><Link href={`/companies/${r.id}`} className="link-ink">{nameOf(r)}</Link></th><td className={cell}>{r.rankBefore}→{r.rankAfter}</td><td className={cell}>{r.shareAfter.toFixed(1)}%<span className="block text-xs text-muted-foreground">{signed(r.shareAfter - r.shareBefore)}</span></td><td className={cell}>{signed(r.contribution)}</td></tr>)}</tbody>
          </table>
          {moved.rows.length > FIRST && <button type="button" className={`${button} mt-3`} onClick={() => setOpen((o) => ({ ...o, movers: !o.movers }))}>{open.movers ? t("上位20社だけにする", "Show the top 20 only") : t(`全${moved.rows.length}社を見る`, `Show all ${moved.rows.length}`)}</button>}
          <p className="mt-2 text-xs leading-5 text-muted-foreground">{t("構成比と順位は、ここで比べられる会社の中でのもので、市場シェアではありません。売上高には、この業界以外の事業や海外の分も入ります。寄与＝その会社の売上高の増減 ÷ 前の年度の合計。全社の寄与を足すと、合計の伸びになります。年度は、4月から翌年3月までに終わる決算です。", "Shares and ranks are among the companies compared here, not market shares; revenue includes other businesses and overseas sales. Contribution = the company’s change in revenue ÷ the total in the earlier year; together they add up to the total’s growth. A fiscal year covers closings from April to the following March.")}</p>
          {outputs("movement", t(`${labelOf(state.industry)}：${yearText(from)}から${yearText(to)}の順位と構成比`, `${labelOf(state.industry)}: ranks and shares, ${yearText(from)} to ${yearText(to)}`), () => [[t("会社", "Company"), t(`${from}年度の売上高（円）`, `Revenue FY${from} (yen)`), t(`${to}年度の売上高（円）`, `Revenue FY${to} (yen)`), t("前の順位", "Rank before"), t("後の順位", "Rank after"), t("前の構成比（%）", "Share before (%)"), t("後の構成比（%）", "Share after (%)"), t("寄与（ポイント）", "Contribution (points)")], ...moved.rows.map((r) => [nameOf(r), r.before, r.after, r.rankBefore, r.rankAfter, r.shareBefore, r.shareAfter, r.contribution])], () => [t(`比べた会社 ${moved.rows.length}社、合計の伸び ${signed(moved.growth)}%`, `${moved.rows.length} companies compared, total ${signed(moved.growth)}%`), ...moved.rows.slice(0, 10).map((r) => `${nameOf(r)} ${r.rankBefore}→${r.rankAfter} ${r.shareAfter.toFixed(1)}% (${signed(r.shareAfter - r.shareBefore)})`)].join("\n"))}
        </section>
      )}

      {fell && (
        <section>
          <h2 className="font-serif text-xl font-semibold">{t("減収からの回復", "Recovering from a fall in revenue")}</h2>
          <label className="mt-3 block max-w-[12rem] text-sm"><span className="font-medium">{t("減収の年度", "Year of the fall")}</span><select className={field} value={fall} onChange={(e) => set({ fall: Number(e.target.value) })}>{falling.map((y) => <option key={y} value={y}>{yearText(y)}</option>)}</select></label>
          <p className="mt-3 text-sm leading-7">{t(`${yearText(fall)}に前の年度と比べられる${fell.compared}社のうち、減収は${fell.rows.length}社です。`, `Of the ${fell.compared} companies comparable with the year before, ${fell.rows.length} had lower revenue in ${yearText(fall)}.`)}{fell.rows.length > 0 && ` ${t(`減収幅の中央値は${signed(quantile(fell.rows.map((r) => r.change), 0.5)!)}%。前の年度の売上高に戻ったのは、1年後までに${recovered(1)}社、2年後までに${recovered(2)}社、3年後までに${recovered(3)}社です。`, `The median fall was ${signed(quantile(fell.rows.map((r) => r.change), 0.5)!)}%. Back at the earlier level: ${recovered(1)} within one year, ${recovered(2)} within two, ${recovered(3)} within three.`)}`}</p>
          {fell.rows.length > 0 && (
            <table className="mt-3 w-full text-sm">
              <thead><tr className="border-b border-foreground/40 align-bottom text-xs"><th scope="col" className="py-2 text-left font-medium">{t("会社（前の年度の売上高順）", "Company (by revenue the year before)")}</th><th scope="col" className={head}>{t("前期比", "Change")}</th><th scope="col" className={head}>{t("元の水準に戻った年", "Back at that level")}</th></tr></thead>
              <tbody>{(open.falls ? fell.rows : fell.rows.slice(0, FIRST)).map((r) => <tr key={r.id} className="border-b border-border/70"><th scope="row" className="py-1.5 text-left leading-5 font-normal"><Link href={`/companies/${r.id}`} className="link-ink">{nameOf(r)}</Link></th><td className={cell}>{signed(r.change)}%</td><td className={cell}>{backText(r)}</td></tr>)}</tbody>
            </table>
          )}
          {fell.rows.length > FIRST && <button type="button" className={`${button} mt-3`} onClick={() => setOpen((o) => ({ ...o, falls: !o.falls }))}>{open.falls ? t("上位20社だけにする", "Show the top 20 only") : t(`全${fell.rows.length}社を見る`, `Show all ${fell.rows.length}`)}</button>}
          <p className="mt-2 text-xs leading-5 text-muted-foreground">{t("「不明」は、戻る前に会計基準・集計範囲・決算期が変わったか、数字が途切れている会社です。買収や値上げによる増収も「戻った」に入ります。掲載している会社だけの集計なので、上場をやめた会社は入っていません。", "“Unknown”: the accounting standard, scope or year-end changed, or the figures stop, before it was back. Growth through acquisitions or higher prices also counts. Companies since delisted are not here.")}</p>
          {fell.rows.length > 0 && outputs("recovery", t(`${labelOf(state.industry)}：${yearText(fall)}の減収からの回復`, `${labelOf(state.industry)}: recovery from ${yearText(fall)}`), () => [[t("会社", "Company"), t(`${fall - 1}年度の売上高（円）`, `Revenue FY${fall - 1} (yen)`), t("前期比（%）", "Change (%)"), t("元の水準に戻るまで", "Back at that level")], ...fell.rows.map((r) => [nameOf(r), r.revenue, r.change, backText(r)])], () => t(`比べた${fell.compared}社のうち減収${fell.rows.length}社。2年後までに戻ったのは${recovered(2)}社。`, `${fell.rows.length} of ${fell.compared} fell; ${recovered(2)} were back within two years.`))}
        </section>
      )}

      {largest && (
        <section id="map" className="scroll-mt-28">
          <h2 className="font-serif text-xl font-semibold">{t("2つの数字で会社を並べる", "Companies on two figures")}</h2>
          <div className="mt-3"><PremiumGate returnAnchor="map" title={t("ポジショニングマップ", "Positioning map")} teaser={t("成長と利益率、ROICと成長率など、2つの数字を選んで業界の会社を図に並べます。分析レポートと同じ図です。", "Pick two figures, such as growth and margin or ROIC and growth, and see the industry’s companies on one chart. It is the same chart as in the analysis report.")}><PositioningMap key={largest.id} companyId={largest.id} /></PremiumGate></div>
        </section>
      )}
    </div>
  );
}
