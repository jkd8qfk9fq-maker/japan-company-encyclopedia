import humanCapitalJson from "@/data/human-capital.json";
import { humanCapitalSchema, parseContent } from "@/lib/content/schemas";
import type { Company } from "@/types/company";

/**
 * JCE-261: 平均年齢・人的資本開示の各比率は、登録済みエントリーでは src/data/human-capital.json
 * （各社の workforce が引用する有報そのものから機械的に読んだ層）に置き、ここで workforce に
 * 重ねる。重ねるのは対象期が workforce と一致するときだけ — 新しい有報で workforce が進んだ
 * 会社に前年の比率を並べないため。エントリー自身が値を持つ会社（JCE-261 以降の登録）は
 * エントリーの値を優先する。企業ページ（repositories）と特集の集計（data/features）が
 * 同じ重ね合わせを読むよう、規則はここ1か所に置く（JCE-299）。
 */
const humanCapital = parseContent(humanCapitalSchema, humanCapitalJson, "src/data/human-capital.json");

export function withHumanCapital(companies: Company[]): Company[] {
  return companies.map((company) => {
    const block = humanCapital.companies[company.id];
    if (!block || !company.workforce || block.fiscalYear !== company.workforce.fiscalYear) return company;
    const w = company.workforce;
    return {
      ...company,
      workforce: {
        ...w,
        averageAgeYears: w.averageAgeYears ?? block.averageAgeYears,
        averageAgeMonths: w.averageAgeMonths ?? block.averageAgeMonths,
        femaleManagerRatio: w.femaleManagerRatio ?? block.femaleManagerRatio,
        maleChildcareLeaveRatio: w.maleChildcareLeaveRatio ?? block.maleChildcareLeaveRatio,
        maleChildcareLeaveMethod: w.maleChildcareLeaveMethod ?? block.maleChildcareLeaveMethod,
        genderWageGapRatio: w.genderWageGapRatio ?? block.genderWageGapRatio,
      },
    };
  });
}
