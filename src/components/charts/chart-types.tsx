import { T } from "@/components/i18n/t";
import { distributionStats, jitterOf, logTicks, treemapLayout } from "@/lib/chart-types";

/**
 * The three chart forms of JCE-278, drawn on the server as plain SVG (no
 * chart library, no script): segment treemap, net-margin box plot with dot
 * distribution, revenue (log) × net-margin scatter. Every value is a printed
 * filing figure or a computed value (share, net margin) whose formula the
 * surrounding section states; position and area never imply superiority.
 */

const PALETTE = [
  { fill: "#274b7a", text: "#ffffff" },
  { fill: "#5ea8d8", text: "#10233c" },
  { fill: "#8a6d2f", text: "#ffffff" },
  { fill: "#c9b083", text: "#2b2110" },
  { fill: "#4d7a68", text: "#ffffff" },
  { fill: "#8b93a1", text: "#ffffff" },
  { fill: "#6f87b8", text: "#ffffff" },
  { fill: "#d8cfc0", text: "#2b2110" },
  { fill: "#3d6e8f", text: "#ffffff" },
  { fill: "#a3b8cc", text: "#10233c" },
];

const DOT = "#8aa0c2";
const MARK = "#b3352b";
const pct = (value: number) => `${value < 0 ? "▲" : ""}${Math.abs(value).toFixed(1)}%`;
const oku = (value: number) => `${Math.round(value / 100_000_000).toLocaleString("ja-JP")}億円`;

export function SegmentTreemap({
  items,
  label,
}: {
  items: { name: string; amount: number; sharePercent: number }[];
  label: string;
}) {
  const width = 720;
  const height = 420;
  const rects = treemapLayout(items, width, height);
  if (rects.length < 2) return null;
  const sorted = [...items].filter((i) => i.amount > 0).sort((a, b) => b.amount - a.amount);
  const colourOf = new Map(sorted.map((item, i) => [item.name, PALETTE[i % PALETTE.length]!]));
  return (
    <figure className="m-0">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="block h-auto w-full"
        role="img"
        aria-label={`事業ごとの${label}の大きさ（面積が金額に比例）`}
      >
        {rects.map((rect) => {
          const colour = colourOf.get(rect.name) ?? PALETTE[0]!;
          const showName = rect.width >= 110 && rect.height >= 56;
          const showShare = rect.width >= 64 && rect.height >= 40;
          return (
            <g key={rect.name}>
              <rect x={rect.x + 1} y={rect.y + 1} width={Math.max(rect.width - 2, 0)} height={Math.max(rect.height - 2, 0)} fill={colour.fill} />
              {showName && (
                <text x={rect.x + 12} y={rect.y + 30} fontSize={21} fill={colour.text}>
                  {rect.name.length > 12 ? `${rect.name.slice(0, 12)}…` : rect.name}
                </text>
              )}
              {showShare && (
                <text x={rect.x + 12} y={rect.y + (showName ? 60 : 30)} fontSize={19} fill={colour.text}>
                  {pct(rect.sharePercent)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-1 text-xs text-muted-foreground">
        <T
          m={{
            ja: `面積が${label}に比例します。構成比は計算値（各事業 ÷ 合計）。面積の大小は事業の良し悪しを示しません。`,
            en: `Area is proportional to ${label}. Shares are computed (each segment ÷ total). Area does not show whether a business is good or bad.`,
          }}
        />
      </figcaption>
      <ul className="m-0 mt-3 list-none p-0">
        {sorted.map((item) => (
          <li key={item.name} className="flex items-baseline gap-2 border-b border-border py-1.5 text-sm last:border-b-0">
            <span aria-hidden className="inline-block h-3 w-3 shrink-0 translate-y-0.5" style={{ background: colourOf.get(item.name)?.fill }} />
            <span className="min-w-0 flex-1 truncate">{item.name}</span>
            <span className="figures whitespace-nowrap">{oku(item.amount)}</span>
            <span className="figures w-14 whitespace-nowrap text-right text-muted-foreground">{pct(item.sharePercent)}</span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

export type MarginPoint = { id: string; name: string; marginPercent: number; isSelf?: boolean };

export function MarginDistribution({ points, industryName }: { points: MarginPoint[]; industryName: string }) {
  const stats = distributionStats(points.map((p) => p.marginPercent));
  if (!stats || points.length < 10) return null;
  const width = 720;
  const height = 240;
  const left = 16;
  const right = 16;
  const plotW = width - left - right;
  const x = (value: number) =>
    left + ((Math.min(Math.max(value, stats.axisMin), stats.axisMax) - stats.axisMin) / (stats.axisMax - stats.axisMin)) * plotW;
  const ticks: number[] = [];
  for (let v = stats.axisMin; v <= stats.axisMax; v += 5) ticks.push(v);
  const self = points.find((p) => p.isSelf);
  return (
    <figure className="m-0">
      <svg viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full" role="img" aria-label={`${industryName}の純利益率の分布（${points.length}社）`}>
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={x(tick)} y1={18} x2={x(tick)} y2={168} stroke="currentColor" strokeOpacity={tick === 0 ? 0.35 : 0.12} />
            <text x={x(tick)} y={212} fontSize={17} textAnchor="middle" fill="currentColor" opacity={0.65}>
              {tick}%
            </text>
          </g>
        ))}
        {points
          .filter((p) => !p.isSelf)
          .map((p) => {
            const clipped = p.marginPercent < stats.axisMin || p.marginPercent > stats.axisMax;
            const cx = x(p.marginPercent);
            const cy = 30 + jitterOf(p.id) * 118;
            return clipped ? (
              <path
                key={p.id}
                d={
                  p.marginPercent > stats.axisMax
                    ? `M ${cx - 2} ${cy - 7} L ${cx + 8} ${cy} L ${cx - 2} ${cy + 7} Z`
                    : `M ${cx + 2} ${cy - 7} L ${cx - 8} ${cy} L ${cx + 2} ${cy + 7} Z`
                }
                fill={MARK}
                opacity={0.85}
              />
            ) : (
              <circle key={p.id} cx={cx} cy={cy} r={5} fill={DOT} opacity={0.75} />
            );
          })}
        {self && (
          <g>
            <circle cx={x(self.marginPercent)} cy={30 + jitterOf(self.id) * 118} r={8} fill={MARK} stroke="#ffffff" strokeWidth={2} />
            <text x={x(self.marginPercent)} y={22 + jitterOf(self.id) * 118} fontSize={17} fontWeight={700} textAnchor="middle" fill={MARK}>
              {self.name.length > 10 ? `${self.name.slice(0, 10)}…` : self.name}
            </text>
          </g>
        )}
        <rect x={x(stats.q1)} y={168} width={Math.max(x(stats.q3) - x(stats.q1), 2)} height={26} fill={DOT} fillOpacity={0.25} stroke="currentColor" strokeOpacity={0.55} />
        <line x1={x(stats.median)} y1={164} x2={x(stats.median)} y2={198} stroke={MARK} strokeWidth={3} />
        <text x={x(stats.median)} y={158} fontSize={17} fontWeight={700} textAnchor="middle" fill={MARK}>
          中央値 {pct(stats.median)}
        </text>
        <text x={x(stats.q1)} y={232} fontSize={16} textAnchor="middle" fill="currentColor" opacity={0.75}>
          第1四分位 {pct(stats.q1)}
        </text>
        <text x={x(stats.q3)} y={232} fontSize={16} textAnchor="middle" fill="currentColor" opacity={0.75}>
          第3四分位 {pct(stats.q3)}
        </text>
      </svg>
      <figcaption className="mt-1 text-xs leading-5 text-muted-foreground">
        <T
          m={{
            ja: `点1つ＝1社（${points.length}社、各社の最新期）。純利益率＝純利益 ÷ 売上高（計算値）。箱は真ん中半分の会社が入る範囲（第1〜第3四分位）、赤線は中央値。${
              stats.clippedHigh > 0 ? `軸の上限（${stats.axisMax}%）を超える${stats.clippedHigh}社は右端に▶で示しています（最大${pct(stats.max)}）。` : ""
            }${stats.clippedLow > 0 ? `軸の下限（${stats.axisMin}%）を下回る${stats.clippedLow}社は左端に◀で示しています（最小${pct(stats.min)}）。` : ""}分布の中の位置は優劣を示しません。出典：各社の有価証券報告書。`,
            en: `One dot is one company (${points.length} companies, each company's latest period). Net margin = net income ÷ revenue (computed). The box is where the middle half of companies sit (first to third quartile); the red line is the median.${
              stats.clippedHigh > 0 ? ` ${stats.clippedHigh} companies above the axis limit (${stats.axisMax}%) are shown as ▶ at the right edge (maximum ${pct(stats.max)}).` : ""
            }${stats.clippedLow > 0 ? ` ${stats.clippedLow} companies below the axis limit (${stats.axisMin}%) are shown as ◀ at the left edge (minimum ${pct(stats.min)}).` : ""} Position in the distribution does not show superiority. Source: each company's annual securities report.`,
          }}
        />
      </figcaption>
    </figure>
  );
}

export type ScatterPoint = { id: string; name: string; revenue: number; marginPercent: number };

const revenueTickLabel = (value: number) =>
  value >= 1e12 ? `${value / 1e12}兆円` : value >= 1e8 ? `${(value / 1e8).toLocaleString("ja-JP")}億` : `${value.toLocaleString("ja-JP")}円`;

export function RevenueMarginScatter({ points, industryName }: { points: ScatterPoint[]; industryName: string }) {
  const stats = distributionStats(points.map((p) => p.marginPercent));
  if (!stats || points.length < 10) return null;
  const width = 720;
  const height = 470;
  const left = 64;
  const right = 24;
  const top = 28;
  const bottom = 64;
  const plotW = width - left - right;
  const plotH = height - top - bottom;
  const revenues = points.map((p) => p.revenue).filter((v) => v > 0);
  const logMin = Math.floor(Math.log10(Math.min(...revenues)));
  const logMax = Math.ceil(Math.log10(Math.max(...revenues)));
  const x = (revenue: number) => left + ((Math.log10(Math.max(revenue, 1)) - logMin) / Math.max(logMax - logMin, 1)) * plotW;
  const y = (margin: number) =>
    top + (1 - (Math.min(Math.max(margin, stats.axisMin), stats.axisMax) - stats.axisMin) / (stats.axisMax - stats.axisMin)) * plotH;
  const yTicks: number[] = [];
  for (let v = stats.axisMin; v <= stats.axisMax; v += 5) yTicks.push(v);
  const labelled = [...points].sort((a, b) => b.revenue - a.revenue).slice(0, 3);
  return (
    <figure className="m-0">
      <svg viewBox={`0 0 ${width} ${height}`} className="block h-auto w-full" role="img" aria-label={`${industryName}の売上高の規模と純利益率（${points.length}社）`}>
        {yTicks.map((tick) => (
          <g key={tick}>
            <line x1={left} y1={y(tick)} x2={width - right} y2={y(tick)} stroke="currentColor" strokeOpacity={tick === 0 ? 0.35 : 0.12} />
            <text x={left - 8} y={y(tick) + 6} fontSize={17} textAnchor="end" fill="currentColor" opacity={0.65}>
              {tick}%
            </text>
          </g>
        ))}
        {logTicks(10 ** logMin, 10 ** logMax).map((tick) => (
          <text key={tick} x={x(tick)} y={height - bottom + 28} fontSize={16} textAnchor="middle" fill="currentColor" opacity={0.65}>
            {revenueTickLabel(tick)}
          </text>
        ))}
        <line x1={left} y1={y(stats.median)} x2={width - right} y2={y(stats.median)} stroke={MARK} strokeWidth={2} strokeDasharray="7 6" />
        <text x={left + 4} y={y(stats.median) - 8} fontSize={17} fontWeight={700} fill={MARK}>
          中央値 {pct(stats.median)}
        </text>
        {points.map((p) => {
          const clipped = p.marginPercent < stats.axisMin || p.marginPercent > stats.axisMax;
          const cx = x(p.revenue);
          const cy = y(p.marginPercent);
          return clipped ? (
            <path
              key={p.id}
              d={
                p.marginPercent > stats.axisMax
                  ? `M ${cx - 8} ${cy + 4} L ${cx + 8} ${cy + 4} L ${cx} ${cy - 9} Z`
                  : `M ${cx - 8} ${cy - 4} L ${cx + 8} ${cy - 4} L ${cx} ${cy + 9} Z`
              }
              fill={MARK}
              opacity={0.85}
            />
          ) : (
            <circle key={p.id} cx={cx} cy={cy} r={5} fill={DOT} opacity={0.75} />
          );
        })}
        {labelled.map((p) => (
          <text
            key={p.id}
            x={Math.min(x(p.revenue) + 10, width - right - 4)}
            y={y(p.marginPercent) - 10}
            fontSize={17}
            textAnchor={x(p.revenue) > width - 220 ? "end" : "start"}
            fill="currentColor"
          >
            {p.name.length > 12 ? `${p.name.slice(0, 12)}…` : p.name}
          </text>
        ))}
        <text x={left + plotW / 2} y={height - 8} fontSize={16} textAnchor="middle" fill="currentColor" opacity={0.75}>
          横軸：売上高（対数目盛）　縦軸：純利益率（計算値）
        </text>
      </svg>
      <figcaption className="mt-1 text-xs leading-5 text-muted-foreground">
        <T
          m={{
            ja: `点1つ＝1社（${points.length}社、各社の最新期の印字値から計算）。純利益率＝純利益 ÷ 売上高（計算値）。横軸は対数目盛のため、右へ1目盛で売上高は10倍です。${
              stats.clippedHigh > 0 ? `縦軸の上限（${stats.axisMax}%）を超える${stats.clippedHigh}社は上端に▲で示しています（最大${pct(stats.max)}）。` : ""
            }${stats.clippedLow > 0 ? `縦軸の下限（${stats.axisMin}%）を下回る${stats.clippedLow}社は下端に▼で示しています（最小${pct(stats.min)}）。` : ""}決算期は会社ごとに異なります。位置は優劣を示しません。出典：各社の有価証券報告書。`,
            en: `One dot is one company (${points.length} companies, computed from each company's latest printed figures). Net margin = net income ÷ revenue (computed). The horizontal axis is logarithmic: one tick to the right is ten times the revenue.${
              stats.clippedHigh > 0 ? ` ${stats.clippedHigh} companies above the axis limit (${stats.axisMax}%) are shown as ▲ at the top (maximum ${pct(stats.max)}).` : ""
            }${stats.clippedLow > 0 ? ` ${stats.clippedLow} companies below the axis limit (${stats.axisMin}%) are shown as ▼ at the bottom (minimum ${pct(stats.min)}).` : ""} Fiscal year-ends differ by company. Position does not show superiority. Source: each company's annual securities report.`,
          }}
        />
      </figcaption>
    </figure>
  );
}
