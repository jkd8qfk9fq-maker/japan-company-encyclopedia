import { parseContent, statementItemsSchema } from "@/lib/content/schemas";
import type { CompanyStatementItems, StatementItemsData } from "@/types/statement-items";

/**
 * 明細項目データ（JCE-327 仮）の読み込み側。変換器
 * （scripts/research/register-statement-items.mjs）は約1.9MB以下のシャード
 * `statement-items-<n>.json` に分割して出力する（business-detail JCE-304 / 株主 JCE-326 と同じ形。
 * 1ファイルではGitHubコネクタのpush上限を超えるため）。
 *
 * 本登録はまだしていない: シャードは src/data の外（変換出力先）に置き、このモジュールは
 * ファイルを import しない。直列キューの順番が来て src/data へ入れる判断をした時点で、
 * シャードを import して loadStatementItems に渡す形へ接続する。表示接続はその先の別判断
 * （プレビュー承認後）。会社IDの重複はエラー。
 */
export function loadStatementItems(shards: readonly unknown[]): StatementItemsData {
  if (shards.length === 0) throw new Error("statement-items shards are empty");
  const parsed = shards.map((shard, i) =>
    parseContent(statementItemsSchema, shard, `statement-items-${i}.json`),
  );
  const companies: StatementItemsData["companies"] = {};
  for (const shard of parsed) {
    if (shard.source !== parsed[0].source || shard.generatedAt !== parsed[0].generatedAt) {
      throw new Error("statement-items shards disagree on source/generatedAt");
    }
    for (const [id, block] of Object.entries(shard.companies)) {
      if (id in companies) throw new Error(`statement-items shards contain duplicate company id: ${id}`);
      companies[id] = block;
    }
  }
  return { source: parsed[0].source, generatedAt: parsed[0].generatedAt, companies };
}

/** One company's statement-items block, or undefined when the layer has none (never a fabricated empty). */
export function statementItemsOf(
  data: StatementItemsData,
  companyId: string,
): CompanyStatementItems | undefined {
  return data.companies[companyId];
}
