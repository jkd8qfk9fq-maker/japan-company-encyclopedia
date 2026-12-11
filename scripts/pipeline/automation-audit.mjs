/**
 * Freshness audit of every data layer that is regenerated on a schedule (docs/automation-map.md).
 *
 *   node scripts/pipeline/automation-audit.mjs [--today YYYY-MM-DD] [--json]
 *
 * Why this exists: each lane (開示タイムライン, 経済指標, 本社所在地, …) fails silently in its own
 * way — a cron that stops, a workflow snippet never pasted, a manual download nobody did — and the
 * site keeps serving the old layer with no visible sign. This reads only the dates the layers
 * themselves carry (generatedAt / readAt / downloadedAt / updatedAt, the listing ledger's header,
 * the newest pipeline/runs record) and says which lane is past the age its cadence allows.
 * It writes nothing, calls no API and needs no key, so a hook can run it daily and wake an agent
 * only when a lane is stale (exit 1) — deterministic polling stays out of agent crons.
 *
 * A threshold is cadence + slack, not a quality judgement: weekly lanes get 10 days, monthly
 * lanes 45. Changing a lane's cadence means changing its row here and in docs/automation-map.md
 * in the same commit, so the audit never quietly blesses a slower lane.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

/** Lane → where its date lives and how old it may get. Pure data; `read` is injected in tests. */
export const LANES = [
  { id: "disclosures", label: "開示タイムライン", cadence: "週次（月曜08:00 cron）", maxAgeDays: 10, date: (r) => r.json("src/data/disclosures.json")?.generatedAt },
  { id: "announcements", label: "企業発表タイムライン", cadence: "週次再クロール（別担当①）", maxAgeDays: 10, date: (r) => r.json("src/data/announcements.json")?.generatedAt },
  { id: "brand-catalog", label: "ブランドカタログ", cadence: "週次再クロール（別担当①）", maxAgeDays: 10, date: (r) => r.json("src/data/brand-catalog.json")?.generatedAt },
  { id: "indicators", label: "経済指標スナップショット", cadence: "週次（JCE-121、workflow追加待ち）", maxAgeDays: 45, date: (r) => r.indicatorNewest() },
  { id: "headquarters", label: "本社所在地（EDINETコードリスト）", cadence: "月次（手動ダウンロード）", maxAgeDays: 45, date: (r) => r.json("src/data/headquarters.json")?.source?.downloadedAt },
  { id: "listing", label: "上場状況台帳 pipeline/listing.tsv", cadence: "月次（手動ダウンロード）", maxAgeDays: 45, date: (r) => r.listingDate() },
  { id: "websites", label: "公式サイトURL（公告掲載方法）", cadence: "四半期（手動再読）", maxAgeDays: 120, date: (r) => r.json("src/data/websites.json")?.readAt },
  { id: "human-capital", label: "人的資本レイヤー", cadence: "月次 --stale-only", maxAgeDays: 45, date: (r) => r.json("src/data/human-capital.json")?.generatedAt },
  { id: "refresh-runs", label: "refresh-financials 実行記録", cadence: "日次（Actions、候補のある日）", maxAgeDays: 14, date: (r) => r.newestRunDate() },
];

const DAY = 86_400_000;
export const ageDays = (date, today) => Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / DAY);

/** Pure: lanes + a reader + today → one verdict per lane. A missing date is stale, never fresh. */
export function evaluateLanes(reader, today, lanes = LANES) {
  return lanes.map((lane) => {
    let date = null;
    try {
      date = lane.date(reader) ?? null;
    } catch {
      date = null;
    }
    const age = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? ageDays(date, today) : null;
    return { id: lane.id, label: lane.label, cadence: lane.cadence, maxAgeDays: lane.maxAgeDays, date, ageDays: age, stale: age === null || age > lane.maxAgeDays };
  });
}

export function fileReader(root) {
  return {
    json(path) {
      const full = join(root, path);
      return existsSync(full) ? JSON.parse(readFileSync(full, "utf8")) : null;
    },
    indicatorNewest() {
      const dir = join(root, "src/data/indicators");
      const dates = readdirSync(dir)
        .filter((f) => f.endsWith(".json"))
        .map((f) => JSON.parse(readFileSync(join(dir, f), "utf8")).updatedAt)
        .filter(Boolean)
        .sort();
      return dates.at(-1) ?? null;
    },
    listingDate() {
      const head = readFileSync(join(root, "pipeline/listing.tsv"), "utf8").slice(0, 500);
      return /リスト作成日\s*(\d{4}-\d{2}-\d{2})/.exec(head)?.[1] ?? null;
    },
    newestRunDate() {
      const dir = join(root, "pipeline/runs");
      if (!existsSync(dir)) return null;
      const dates = readdirSync(dir)
        .map((f) => /-(\d{4}-\d{2}-\d{2})-/.exec(f)?.[1])
        .filter(Boolean)
        .sort();
      return dates.at(-1) ?? null;
    },
  };
}

function main() {
  const args = process.argv.slice(2);
  const today = args.includes("--today")
    ? args[args.indexOf("--today") + 1]
    : new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(new Date());
  const verdicts = evaluateLanes(fileReader(process.cwd()), today);
  const stale = verdicts.filter((v) => v.stale);
  if (args.includes("--json")) {
    console.log(JSON.stringify({ today, stale: stale.map((v) => v.id), lanes: verdicts }));
  } else {
    for (const v of verdicts) {
      console.log(`${v.stale ? "STALE" : "ok   "} ${v.label}: ${v.date ?? "日付なし"}（${v.ageDays ?? "?"}日、上限${v.maxAgeDays}日、${v.cadence}）`);
    }
    console.log(stale.length ? `期限切れ ${stale.length} レーン: ${stale.map((v) => v.id).join(", ")}` : "全レーン期限内");
  }
  process.exit(stale.length ? 1 : 0);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
