import shard0Json from "@/data/shareholders-0.json";
import shard1Json from "@/data/shareholders-1.json";
import shard2Json from "@/data/shareholders-2.json";
import shard3Json from "@/data/shareholders-3.json";
import shard4Json from "@/data/shareholders-4.json";
import shard5Json from "@/data/shareholders-5.json";
import shard6Json from "@/data/shareholders-6.json";
import shard7Json from "@/data/shareholders-7.json";
import shard8Json from "@/data/shareholders-8.json";
import shard9Json from "@/data/shareholders-9.json";
import shard10Json from "@/data/shareholders-10.json";
import shard11Json from "@/data/shareholders-11.json";
import shard12Json from "@/data/shareholders-12.json";
import shard13Json from "@/data/shareholders-13.json";
import shard14Json from "@/data/shareholders-14.json";
import { parseContent, shareholdersSchema } from "@/lib/content/schemas";
import type { CompanyShareholders, ShareholdersData } from "@/types/shareholders";

/**
 * 株主・グループ会社データ（JCE-326）は複数のファイルに分割して保存する。1ファイルでは約3,900社分で
 * 25MBを超え、GitHubコネクタのpush上限（413）を超えるため、business-detail（JCE-304）と同じく
 * 約1.9MB以下のシャードに分け、読み込み時に統合する。会社IDの重複はエラー。登録は公開済み会社のみ
 * （scripts/pipeline/shareholders/register-shareholders.mjs が src/lib/release.ts の公開判定で絞る）。
 * 表示は会社ページの「株主とグループ会社」（shareholders-section.tsx）が静的生成時にサーバー側で読む。
 * Worker・クライアントへは import しない（gzipで約2.47MB増え Worker 上限に迫るため、JCE-326）。
 */
const shards = [
  shard0Json, shard1Json, shard2Json, shard3Json, shard4Json, shard5Json, shard6Json,
  shard7Json, shard8Json, shard9Json, shard10Json, shard11Json, shard12Json, shard13Json, shard14Json,
] as unknown as ShareholdersData[];

/** シャード数。src/data/shareholders-<n>.json の実ファイル数と一致することをテストが確認する。 */
export const shareholdersShardCount = shards.length;

const merged: ShareholdersData = {
  source: shards[0].source,
  generatedAt: shards[0].generatedAt,
  companies: Object.assign({}, ...shards.map((shard) => shard.companies)),
};

if (
  Object.keys(merged.companies).length !==
  shards.reduce((sum, shard) => sum + Object.keys(shard.companies).length, 0)
) {
  throw new Error("shareholders shards contain duplicate company ids");
}

/** 全件スキーマ検証済みの株主・グループ会社データ。形が崩れていれば読み込み時に落ちる。 */
export const shareholdersData: ShareholdersData = parseContent(
  shareholdersSchema,
  merged,
  "src/data/shareholders-<n>.json",
);

/** One company's shareholder block, or undefined when the layer has none for it (never a fabricated empty). */
export function shareholdersOf(companyId: string): CompanyShareholders | undefined {
  return shareholdersData.companies[companyId];
}
