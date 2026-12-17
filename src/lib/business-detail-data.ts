import shard0Json from "@/data/business-detail-0.json";
import shard1Json from "@/data/business-detail-1.json";
import shard2Json from "@/data/business-detail-2.json";
import shard3Json from "@/data/business-detail-3.json";
import type { BusinessDetailData } from "@/types/business-detail";

/**
 * 事業詳細データ（JCE-274）は4ファイルに分割して保存する（JCE-304）。
 * 1ファイルでは1,921社分で約8.4MBになり、GitHubコネクタのpush上限
 * （413）を超えるため。読み込み時に統合し、会社IDの重複はエラーにする。
 * 形の検証は呼び出し側の businessDetailSchema が行う。
 */
const shards = [shard0Json, shard1Json, shard2Json, shard3Json] as unknown as BusinessDetailData[];

export const businessDetailJson: BusinessDetailData = {
  source: shards[0].source,
  generatedAt: shards[0].generatedAt,
  companies: Object.assign({}, ...shards.map((shard) => shard.companies)),
};

if (
  Object.keys(businessDetailJson.companies).length !==
  shards.reduce((sum, shard) => sum + Object.keys(shard.companies).length, 0)
) {
  throw new Error("business-detail shards contain duplicate company ids");
}
