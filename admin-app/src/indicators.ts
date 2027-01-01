import type { GitHub } from "./github";
import { esc } from "./html";

/**
 * 経済指標の取得の記録 (JCE-467): what the weekly refresh did with each series. Written by
 * scripts/indicators/record-status.py to a branch of its own, because a commit on main deploys the site; read-only here.
 */

export const STATUS_BRANCH = "records/indicators";
export const STATUS_FILE = "indicator-status.json";

export type Result = "new" | "revised" | "unchanged" | "failed" | "held" | "not-read";

export type SeriesStatus = {
  name: string;
  source: string;
  frequency: "monthly" | "quarterly";
  result: Result;
  reason?: string;
  failures: number;
  lastReadAt: string | null;
  latest: string;
  first: string;
  observations: number;
  missing: string[];
  revisions: number;
  publishedOn?: string;
};

export type IndicatorStatus = { checkedAt: string; runUrl?: string; anomalies: string[]; series: Record<string, SeriesStatus> };

/** In the order a person should read them: what needs a look first. */
const RESULTS: [Result, string, "bad" | "warn" | "ok" | "", string][] = [
  ["failed", "取得できなかった", "bad", "取得元を読めませんでした。前の値を残しています"],
  ["held", "検証で止めた", "bad", "読めましたが、検証で異常が出たため載せていません"],
  ["not-read", "読む前に終了", "warn", "この系列の番が来る前に処理が終わりました"],
  ["new", "新しい値あり", "ok", "新しい期の値を読み、検証を通りました"],
  ["revised", "改定あり", "ok", "新しい期はなく、公表済みの値が改定されていました"],
  ["unchanged", "まだ公表なし", "", "取得元は読めました。新しい期の値はまだ出ていません"],
];

export const loadIndicatorStatus = (github: Pick<GitHub, "json">) => github.json<IndicatorStatus>(STATUS_FILE, STATUS_BRANCH);

const time = (iso: string | null) => (iso ? new Date(iso).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", dateStyle: "medium", timeStyle: "short" }) : "記録なし");

function period(date: string, frequency: SeriesStatus["frequency"]): string {
  const [year, month] = date.split("-").map(Number) as [number, number];
  return frequency === "quarterly" ? `${year}年${month}〜${month + 2}月` : `${year}年${month}月`;
}

export function renderIndicatorStatus(status: IndicatorStatus | null): string {
  const title = "<h1>経済指標の取得</h1>";
  if (!status) return `${title}<div class="panel"><p class="muted">まだ記録がありません。次の更新（毎週月曜）のあとに出ます。</p></div>`;

  const rank = new Map(RESULTS.map(([key], i) => [key, i]));
  const rows = Object.entries(status.series).sort(([a, x], [b, y]) => rank.get(x.result)! - rank.get(y.result)! || a.localeCompare(b));
  const counted = RESULTS.map(([key, label, tone, meaning]) => ({ key, label, tone, meaning, n: rows.filter(([, s]) => s.result === key).length }));
  const pill = (result: Result) => {
    const r = counted[rank.get(result)!]!;
    return `<span class="pill ${r.tone}">${r.label}</span>`;
  };

  const summary = `<section class="panel"><h2>この回の結果（${rows.length}系列）</h2><div class="tw"><table><tbody>${counted
    .map((r) => `<tr><td>${pill(r.key)}</td><td class="num">${r.n}</td><td class="muted">${r.meaning}</td></tr>`)
    .join("")}</tbody></table></div>
<p class="muted">確認した日時 ${esc(time(status.checkedAt))}${status.runUrl?.startsWith("https://github.com/") ? ` ・ <a href="${esc(status.runUrl)}">実行の記録</a>` : ""}</p></section>`;

  const look = rows.filter(([, s]) => s.reason);
  const general = status.anomalies.filter((a) => !rows.some(([id]) => a.startsWith(`${id}: `)));
  const reasons = look.length || general.length
    ? `<section class="panel" style="margin-top:14px"><h2>確認がいるもの</h2><ul class="plain">${general.map((a) => `<li>${esc(a)}</li>`).join("")}${look
        .map(([id, s]) => `<li>${pill(s.result)} ${esc(s.name)} <code>${esc(id)}</code>${s.failures > 1 ? ` <span class="bad">${s.failures}回続けて</span>` : ""}<br><span class="muted" style="overflow-wrap:anywhere">${esc(s.reason)}</span></li>`)
        .join("")}</ul></section>`
    : "";

  const table = `<section class="panel" style="margin-top:14px"><h2>系列ごとの記録</h2><div class="tw"><table style="min-width:820px"><thead><tr><th>指標</th><th>結果</th><th>最新の期</th><th class="num">件数</th><th>抜けている期</th><th class="num">改定</th><th>最後に読めた日時</th></tr></thead><tbody>${rows
    .map(
      ([, s]) => `<tr><td>${esc(s.name)}<br><span class="muted">${esc(s.source)}</span></td><td>${pill(s.result)}</td><td>${esc(period(s.latest, s.frequency))}${s.publishedOn ? `<br><span class="muted">${esc(s.publishedOn)} 公表</span>` : ""}</td><td class="num">${s.observations.toLocaleString("ja-JP")}</td><td>${s.missing.length ? esc(s.missing.join("、")) : '<span class="muted">なし</span>'}</td><td class="num">${s.revisions.toLocaleString("ja-JP")}</td><td>${esc(time(s.lastReadAt))}</td></tr>`,
    )
    .join("")}</tbody></table></div>
<p class="muted">件数・最新の期・抜けは、サイトに載せている値のものです。抜けている期は公表機関のデータに無いもので、埋めません。改定は、このサイトが気づいた件数です。</p></section>`;

  return `${title}${summary}${reasons}${table}`;
}
