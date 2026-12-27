"use client";

// A Client Component: the reader changes both axes, and every company's figures are downloaded only when the map is read (JCE-427).
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeftRight, X } from "lucide-react";
import { FieldOptions, fieldsOf, figure, reasonText } from "@/components/screening/field-text";
import { useEnglish } from "@/hooks/use-english";
import { axisOf, closest, corners, hasFigure, medianOf, nameRows, membersOf, placeOf, pointsOf, presetsFor, type Near, type Point } from "@/lib/positioning-map";
import { reasonOf, withMore, type FieldId, type ScreeningIndex, type ScreeningRow } from "@/lib/screening";
import { cn } from "@/lib/utils";

const MAX_PINS = 5;
const MIN_COMPANIES = 5;
const field = "mt-1 min-h-11 w-full rounded-md border border-border bg-background px-3 text-sm";
const pill = "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-sm";
const fold = (s: string) => s.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
const short = (name: string) => (name.length > 12 ? `${name.slice(0, 11)}…` : name);

export function PositioningMap({ companyId }: { companyId: string }) {
  const { t } = useEnglish();
  const [index, setIndex] = useState<ScreeningIndex | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    fetch("/screening.json")
      .then((r) => (r.ok ? (r.json() as Promise<ScreeningIndex>) : Promise.reject(new Error(String(r.status)))))
      .then((loaded) => { setIndex(withMore(loaded)); setFailed(false); }, () => setFailed(true));
  }, [attempt]);

  if (!index) {
    return failed ? (
      <p className="text-sm">{t("各社の数値を読み込めませんでした。", "The companies’ figures could not be loaded.")} <button type="button" className="link-ink min-h-11" onClick={() => setAttempt(attempt + 1)}>{t("もう一度読み込む", "Try again")}</button></p>
    ) : (
      <p role="status" className="text-sm text-muted-foreground">{t("各社の数値を読み込んでいます…", "Loading the companies’ figures…")}</p>
    );
  }
  const own = index.rows.find((r) => r.id === companyId);
  if (!own || own.industries.length === 0) return <p className="text-sm text-muted-foreground">{t("この会社は業界が未登録のため、地図に置けません。", "This company has no registered industry, so it cannot be placed.")}</p>;
  return <PositioningChart index={index} own={own} />;
}

export function PositioningChart({ index, own }: { index: ScreeningIndex; own: ScreeningRow }) {
  const l = useEnglish();
  const { t, company } = l;
  const fields = fieldsOf(l);
  const presets = presetsFor(own);
  const [[x, y], setAxes] = useState<[FieldId, FieldId]>(presets[0] ? [presets[0].x, presets[0].y] : ["employees", "equityRatio"]);
  const [industry, setIndustry] = useState(own.industries[0]!);
  const [near, setNear] = useState<Near>("all");
  const [pins, setPins] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [on, setOn] = useState<string | null>(null);

  const members = useMemo(() => membersOf(index.rows, own, industry, near), [index, own, industry, near]);
  const points = useMemo(() => pointsOf(members, x, y), [members, x, y]);
  const me = points.find((p) => p.row.id === own.id) ?? null;
  const neighbours = useMemo(() => (me ? closest(points, me, 5) : []), [points, me]);
  const nameOf = (r: ScreeningRow) => company(r.id, r.name);
  const industryName = (id: string) => l.label(index.industries.find((i) => i.id === id)?.name ?? id);
  // One figure on both axes is a straight line; picking the other axis's figure trades the two instead.
  const pick = (axis: 0 | 1, id: FieldId) => setAxes(axis === 0 ? (id === y ? [y, x] : [id, y]) : id === x ? [y, x] : [x, id]);
  const optionText = (id: FieldId) => `${fields[id].label}${hasFigure(own, id) ? "" : t("（この会社は数値なし）", " (no figure for this company)")}`;
  const found = query.trim() === "" ? [] : points.filter((p) => p.row.id !== own.id && !pins.includes(p.row.id) && fold(`${p.row.name}${nameOf(p.row)}`).includes(fold(query))).slice(0, 6);
  const pin = (id: string) => { setPins(pins.includes(id) ? pins.filter((p) => p !== id) : [...pins, id].slice(-MAX_PINS)); setQuery(""); };
  const listed = [...(me ? [me] : []), ...pins.flatMap((id) => points.filter((p) => p.row.id === id)), ...neighbours.filter((p) => !pins.includes(p.row.id))];

  return (
    <div>
      <div className="print:hidden">
        {presets.length > 0 && (
          <div role="group" aria-label={t("見る角度", "Angles")} className="flex flex-wrap gap-2">
            {presets.map((p) => {
              const active = p.x === x && p.y === y;
              return <button key={p.id} type="button" aria-pressed={active} onClick={() => setAxes([p.x, p.y])} className={cn(pill, active ? "border-foreground bg-foreground text-background" : "glass-button hover:border-foreground")}>{t(p.ja, p.en)}</button>;
            })}
          </div>
        )}
        <div className="mt-4 grid grid-cols-2 items-end gap-3">
          <label className="block text-sm"><span className="text-xs text-muted-foreground">{t("縦軸", "Vertical axis")}</span><select className={field} value={y} onChange={(e) => pick(1, e.target.value as FieldId)}><FieldOptions text={optionText} l={l} /></select></label>
          <label className="block text-sm"><span className="text-xs text-muted-foreground">{t("横軸", "Horizontal axis")}</span><select className={field} value={x} onChange={(e) => pick(0, e.target.value as FieldId)}><FieldOptions text={optionText} l={l} /></select></label>
          {own.industries.length > 1 && (
            <label className="block text-sm"><span className="text-xs text-muted-foreground">{t("業界", "Industry")}</span><select className={field} value={industry} onChange={(e) => setIndustry(e.target.value)}>{own.industries.map((id) => <option key={id} value={id}>{industryName(id)}</option>)}</select></label>
          )}
          {hasFigure(own, "revenue") && (
            <label className="block text-sm"><span className="text-xs text-muted-foreground">{t("比べる会社", "Companies to compare")}</span><select className={field} value={near} onChange={(e) => setNear(e.target.value as Near)}><option value="all">{t("業界のすべての掲載企業", "All listed here in the industry")}</option><option value="size">{t("売上高が3分の1から3倍の会社", "Revenue from one third to three times")}</option></select></label>
          )}
          <button type="button" onClick={() => setAxes([y, x])} className={cn(pill, "justify-center border-border hover:border-foreground")}><ArrowLeftRight className="size-4" aria-hidden />{t("縦横を入れ替え", "Swap axes")}</button>
        </div>
      </div>

      {points.length < MIN_COMPANIES ? (
        <p className="mt-5 text-sm text-muted-foreground">{t(`両方の数値がある会社が${MIN_COMPANIES}社に満たないため、図にできません。別の数値を選んでください。`, `Fewer than ${MIN_COMPANIES} companies have both figures, so there is no map. Please choose another figure.`)}</p>
      ) : (
        <Plot points={points} me={me} pins={pins} on={on} setOn={setOn} x={x} y={y} l={l} members={members.length} industryName={industryName(industry)} />
      )}
      {!me && (
        <p className="mt-3 rounded-md border border-border bg-paper px-4 py-3 text-sm leading-6">
          {t("この会社は図にありません。", "This company is not on the map. ")}
          {[y, x].filter((f) => !hasFigure(own, f)).map((f) => `${fields[f].label}${t("：", ": ")}${reasonText(reasonOf(own, f), t)}`).join(t("、", "; "))}
        </p>
      )}

      {points.length >= MIN_COMPANIES && (
        <>
          <div className="mt-5 max-w-md print:hidden">
            <label className="block text-sm"><span className="text-xs text-muted-foreground">{t(`会社を探して図に名前を出す（${MAX_PINS}社まで）`, `Find a company and name it on the map (up to ${MAX_PINS})`)}</span><input type="search" className={field} value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("会社名", "Company name")} /></label>
            {query.trim() !== "" && (
              <ul className="mt-1 rounded-md border border-border bg-card">
                {found.map((p) => <li key={p.row.id}><button type="button" onClick={() => pin(p.row.id)} className="min-h-11 w-full px-3 text-left text-sm hover:bg-muted">{nameOf(p.row)}</button></li>)}
                {found.length === 0 && <li className="px-3 py-3 text-sm text-muted-foreground">{t("図の中に、その名前の会社はありません。", "No company of that name is on the map.")}</li>}
              </ul>
            )}
            {pins.length > 0 && (
              <ul className="mt-2 flex flex-wrap gap-2">
                {pins.map((id) => { const r = members.find((m) => m.id === id); return r && <li key={id}><button type="button" onClick={() => pin(id)} aria-label={t(`${nameOf(r)}の名前を消す`, `Remove ${nameOf(r)}`)} className={cn(pill, "border-border hover:border-foreground")}>{nameOf(r)}<X className="size-3.5" aria-hidden /></button></li>; })}
              </ul>
            )}
          </div>

          {listed.length > 0 && (
            <div className="mt-6">
              <h3 className="text-sm font-semibold">{t("図の中で近くにある会社", "Companies standing close by")}</h3>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="border-b border-border text-left text-xs text-muted-foreground"><th className="py-2 pr-3 font-normal">{t("会社", "Company")}</th>{[y, x].map((f) => <th key={f} className="py-2 pl-3 text-right font-normal">{fields[f].short}</th>)}</tr></thead>
                  <tbody>
                    {listed.map((p) => (
                      <tr key={p.row.id} className={cn("border-b border-border/60", p.row.id === own.id && "font-semibold")}>
                        <th scope="row" className="py-2.5 pr-3 text-left font-[inherit]">
                          {p.row.id === own.id ? nameOf(p.row) : <Link href={`/companies/${p.row.id}`} className="link-ink">{nameOf(p.row)}</Link>}
                          <span className="block text-xs font-normal text-muted-foreground">{p.row.fiscalYear && l.f(p.row.fiscalYear)}{pins.includes(p.row.id) && t("・自分で選んだ会社", " · chosen by you")}</span>
                        </th>
                        {[y, x].map((f) => <td key={f} className="figures py-2.5 pl-3 text-right align-top whitespace-nowrap">{figure(p.row, f, l)}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">{t("2つの数値それぞれの順番が近い会社を5社並べています。事業の中身が似ているという意味ではありません。", "The five companies whose places on both figures are nearest. It does not mean that their businesses are alike.")}</p>
            </div>
          )}
        </>
      )}

      <dl className="mt-5 space-y-1 text-xs leading-5 text-muted-foreground">
        {[y, x].map((f) => <div key={f}><dt className="inline font-medium">{fields[f].label}</dt><dd className="inline">{t("：", ": ")}{fields[f].formula ? `${fields[f].formula}${t("（計算値）", " (computed)")}` : t("有価証券報告書の印字値", "as printed in the annual securities report")}</dd></div>)}
      </dl>
      <p className="mt-2 text-xs leading-5 text-muted-foreground">
        {t(`数値は各社の有価証券報告書の最新期によります（${index.asOf} 時点の掲載データ）。決算期や会計基準（日本基準・IFRSなど）が違う会社も一緒に並ぶため、差のすべてが事業の違いとは限りません。図の位置は、会社の良し悪しや投資の判断を示すものではありません。`, `Figures are from each company’s latest annual securities report (as listed on ${index.asOf}). Companies with different fiscal years and accounting standards (Japanese GAAP, IFRS and others) stand together, so not every gap comes from the business. A place on the map is not a judgment of a company or investment advice.`)}
      </p>
    </div>
  );
}

function Plot({ points, me, pins, on, setOn, x, y, l, members, industryName }: { points: Point[]; me: Point | null; pins: string[]; on: string | null; setOn: (id: string | null) => void; x: FieldId; y: FieldId; l: ReturnType<typeof useEnglish>; members: number; industryName: string }) {
  const { t, company } = l;
  const fields = fieldsOf(l);
  const box = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(350);
  // Drawn at the width it is shown at, so its letters stay one size on a phone and on a desk.
  useEffect(() => {
    if (!box.current) return;
    const watch = new ResizeObserver(([e]) => { if (e!.contentRect.width > 0) setW(Math.round(e!.contentRect.width)); });
    watch.observe(box.current);
    return () => watch.disconnect();
  }, []);
  const H = Math.min(480, Math.round(W * 0.95));
  const pad = { left: 50, right: 12, top: 12, bottom: 28 };
  const [ax, ay] = useMemo(() => [axisOf(x, points.map((p) => p.x), fields[x].scale), axisOf(y, points.map((p) => p.y), fields[y].scale)], [points, x, y, fields]);
  const px = (v: number) => pad.left + ax.at(v) * (W - pad.left - pad.right);
  const py = (v: number) => H - pad.bottom - ay.at(v) * (H - pad.top - pad.bottom);
  const [xs, ys] = [points.map((p) => p.x), points.map((p) => p.y)];
  const [mx, my] = [medianOf(xs), medianOf(ys)];
  const [upLeft, upRight, lowLeft, lowRight] = corners(points, mx, my);
  const beyond = points.filter((p) => ax.beyond(p.x) || ay.beyond(p.y)).length;
  const tick = (f: FieldId, v: number) => (v / fields[f].scale).toLocaleString("ja-JP", { maximumFractionDigits: 2 });
  const middle = (f: FieldId, v: number) => { const n = v / fields[f].scale; const { unit } = fields[f]; const text = n.toLocaleString("ja-JP", { maximumFractionDigits: Math.abs(n) >= 100 ? 0 : 2 }); return unit.startsWith("¥ ") ? `¥${text} ${unit.slice(2)}` : `${text}${l.en && /^[a-z]/.test(unit) ? " " : ""}${unit}`; };
  const named = [...(me ? [me] : []), ...points.filter((p) => pins.includes(p.row.id))];
  const now = points.find((p) => p.row.id === on) ?? me;
  const hovered = on !== null && now && !named.includes(now) ? now : null;
  // Hundreds of dots overlap: a press anywhere takes the nearest one, so none needs a finger-wide target of its own.
  const seek = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const [cx, cy] = [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H];
    let best: Point | null = null;
    let distance = 32;
    for (const p of points) { const d = Math.hypot(px(p.x) - cx, py(p.y) - cy); if (d < distance) [best, distance] = [p, d]; }
    setOn(best?.row.id ?? null);
  };
  const side = (v: number, m: number) => (v > m ? t("中央値より大きい", "above the median") : v < m ? t("中央値より小さい", "below the median") : t("中央値と同じ", "at the median"));
  const textOf = (p: Point) => short(company(p.row.id, p.row.name));
  const flipped = (p: Point) => px(p.x) > W * 0.6;
  const shown = [...named, ...(hovered ? [hovered] : [])];
  const rows = nameRows(
    shown.map((p) => {
      // A Japanese letter is as wide as its size; a Latin one about 0.62 of it.
      const width = [...textOf(p)].reduce((w, c) => w + (c.charCodeAt(0) < 256 ? 7.5 : 12), 0);
      const x = px(p.x) + (flipped(p) ? -11 : 11);
      return { left: flipped(p) ? x - width : x, right: flipped(p) ? x : x + width, y: py(p.y) };
    }),
    15, pad.top, H - pad.bottom,
  );
  const label = (p: Point, i: number) => (
    <text key={p.row.id} x={px(p.x) + (flipped(p) ? -11 : 11)} y={rows[i]! + 4} textAnchor={flipped(p) ? "end" : "start"} fontSize={12} fontWeight={p === me ? 700 : 500} className="fill-foreground" stroke="var(--card)" strokeWidth={3} paintOrder="stroke">{textOf(p)}</text>
  );
  return (
    <figure className="mt-5">
      <p className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5"><span className="size-3 rounded-full bg-[var(--ink)]" />{t("この会社", "This company")}</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: "var(--chart-revenue)" }} />{t(`同じ業界（${industryName}）の会社`, `Companies in the industry (${industryName})`)}</span>
        <span className="inline-flex items-center gap-1.5"><span className="w-4 border-t border-dashed border-foreground/60" />{t("中央値", "Median")}</span>
      </p>
      <div ref={box} className="rounded-xl border border-border bg-card p-2">
        <p className="text-xs font-medium">↑ {fields[y].label}（{fields[y].unit}）</p>
        <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={t(`${fields[x].label}と${fields[y].label}で並べた${industryName}の${points.length}社の図`, `Map of ${points.length} companies in ${industryName} by ${fields[x].label} and ${fields[y].label}`)} onPointerMove={(e) => { if (e.pointerType === "mouse") seek(e); }} onPointerDown={seek} onPointerLeave={(e) => { if (e.pointerType === "mouse") setOn(null); }}>
          {ax.ticks.map((v) => <g key={v}><line x1={px(v)} x2={px(v)} y1={pad.top} y2={H - pad.bottom} stroke="var(--border)" /><text x={px(v)} y={H - 10} textAnchor="middle" fontSize={11} className="figures fill-muted-foreground">{tick(x, v)}</text></g>)}
          {ay.ticks.map((v) => <g key={v}><line x1={pad.left} x2={W - pad.right} y1={py(v)} y2={py(v)} stroke="var(--border)" /><text x={pad.left - 6} y={py(v) + 4} textAnchor="end" fontSize={11} className="figures fill-muted-foreground">{tick(y, v)}</text></g>)}
          <line x1={px(mx)} x2={px(mx)} y1={pad.top} y2={H - pad.bottom} stroke="var(--foreground)" strokeOpacity={0.6} strokeDasharray="4 3" />
          <line x1={pad.left} x2={W - pad.right} y1={py(my)} y2={py(my)} stroke="var(--foreground)" strokeOpacity={0.6} strokeDasharray="4 3" />
          {points.map((p) => p !== me && <circle key={p.row.id} cx={px(p.x)} cy={py(p.y)} r={3.5} fill="var(--chart-revenue)" fillOpacity={0.45} />)}
          {named.map((p) => p !== me && <circle key={p.row.id} cx={px(p.x)} cy={py(p.y)} r={6} fill="var(--card)" stroke="var(--ink)" strokeWidth={2} />)}
          {me && <circle cx={px(me.x)} cy={py(me.y)} r={7.5} fill="var(--ink)" stroke="var(--card)" strokeWidth={2} />}
          {hovered && <circle cx={px(hovered.x)} cy={py(hovered.y)} r={6} fill="var(--chart-revenue)" stroke="var(--foreground)" strokeWidth={1.5} />}
          {shown.map(label)}
        </svg>
        <p className="text-right text-xs font-medium">→ {fields[x].label}（{fields[x].unit}）</p>
      </div>
      <figcaption>
        {now && (
          <p className="mt-3 min-h-12 glass-card rounded-2xl px-4 py-2 text-sm leading-6" aria-live="polite">
            <span className="font-semibold">{company(now.row.id, now.row.name)}</span>{t("：", ": ")}
            {([[y, now.y, my, ys], [x, now.x, mx, xs]] as const).map(([f, v, m, all], i) => (
              <span key={f}>{i > 0 && t("、", "; ")}{fields[f].short} <span className="figures font-semibold">{figure(now.row, f, l)}</span>{t(`（大きい順で${placeOf(v, all)}番目／${all.length}社、${side(v, m)}）`, ` (No. ${placeOf(v, all)} of ${all.length} from the largest, ${side(v, m)})`)}</span>
            ))}
          </p>
        )}
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          {t(
            `中央値は、${fields[y].short}が${middle(y, my)}、${fields[x].short}が${middle(x, mx)}。中央値の線で分けると、左上${upLeft}社・右上${upRight}社・左下${lowLeft}社・右下${lowRight}社です。対象${members}社のうち、両方の数値がある${points.length}社を置いています。`,
            `Medians: ${fields[y].short} ${middle(y, my)}, ${fields[x].short} ${middle(x, mx)}. The median lines leave ${upLeft} companies upper left, ${upRight} upper right, ${lowLeft} lower left and ${lowRight} lower right. Of ${members} companies, the ${points.length} with both figures are placed.`,
          )}
          {beyond > 0 && t(`値が大きく離れた${beyond}社は、図の端に置いています（数値はそのままです）。`, ` ${beyond} with far-off values stand at the edge; their figures are unchanged.`)}
          {(ax.log || ay.log) && t(`${[ay.log ? "縦軸" : "", ax.log ? "横軸" : ""].filter(Boolean).join("と")}は、1目盛りで10倍になる目盛りです。`, ` Each step on the ${[ay.log ? "vertical" : "", ax.log ? "horizontal" : ""].filter(Boolean).join(" and ")} axis is ten times the last.`)}
          <span className="print:hidden">{t("点を押すと、その会社の数値が出ます。", " Press a dot for that company’s figures.")}</span>
        </p>
      </figcaption>
    </figure>
  );
}
