import { imageBase64 as ArticlePool01 } from "@/assets/magazine/data/article-pool-01";
import { imageBase64 as ArticlePool02 } from "@/assets/magazine/data/article-pool-02";
import { imageBase64 as ArticlePool03 } from "@/assets/magazine/data/article-pool-03";
import { imageBase64 as ArticlePool04 } from "@/assets/magazine/data/article-pool-04";
import { imageBase64 as ArticlePool05 } from "@/assets/magazine/data/article-pool-05";
import { imageBase64 as ArticlePool06 } from "@/assets/magazine/data/article-pool-06";
import { imageBase64 as ArticlePool07 } from "@/assets/magazine/data/article-pool-07";
import { imageBase64 as ArticlePool08 } from "@/assets/magazine/data/article-pool-08";
import { imageBase64 as ArticlePool09 } from "@/assets/magazine/data/article-pool-09";
import { imageBase64 as ArticlePool10 } from "@/assets/magazine/data/article-pool-10";
import { imageBase64 as ArticlePool11 } from "@/assets/magazine/data/article-pool-11";
import { imageBase64 as ArticlePool12 } from "@/assets/magazine/data/article-pool-12";
import { imageBase64 as FeatureAverageSalaryByIndustry } from "@/assets/magazine/data/feature-average-salary-by-industry";
import { imageBase64 as FeatureAverageTenureByIndustry } from "@/assets/magazine/data/feature-average-tenure-by-industry";
import { imageBase64 as FeatureCapitalInvestmentAndDepreciation } from "@/assets/magazine/data/feature-capital-investment-and-depreciation";
import { imageBase64 as FeatureEmployeeScaleDistribution } from "@/assets/magazine/data/feature-employee-scale-distribution";
import { imageBase64 as FeatureEmployeesByIndustry } from "@/assets/magazine/data/feature-employees-by-industry";
import { imageBase64 as FeatureEquityRatioByIndustry } from "@/assets/magazine/data/feature-equity-ratio-by-industry";
import { imageBase64 as FeatureFiveYearEmployeeGrowth } from "@/assets/magazine/data/feature-five-year-employee-growth";
import { imageBase64 as FeatureFiveYearRevenueGrowth } from "@/assets/magazine/data/feature-five-year-revenue-growth";
import { imageBase64 as FeatureFoundingDecades } from "@/assets/magazine/data/feature-founding-decades";
import { imageBase64 as FeatureHeadquartersConcentration } from "@/assets/magazine/data/feature-headquarters-concentration";
import { imageBase64 as FeatureWorkingConditions } from "@/assets/magazine/data/feature-working-conditions";
import { imageBase64 as FeatureHumanCapitalDisclosure } from "@/assets/magazine/data/feature-human-capital-disclosure";
import { imageBase64 as FeatureHowManyCompaniesPayDividends } from "@/assets/magazine/data/feature-how-many-companies-pay-dividends";
import { imageBase64 as FeatureIndustryCompanyCounts } from "@/assets/magazine/data/feature-industry-company-counts";
import { imageBase64 as FeatureNetMarginAndLossMaking } from "@/assets/magazine/data/feature-net-margin-and-loss-making";
import { imageBase64 as FeatureOverseasSalesGeography } from "@/assets/magazine/data/feature-overseas-sales-geography";
import { imageBase64 as FeatureResearchAndDevelopmentIntensity } from "@/assets/magazine/data/feature-research-and-development-intensity";
import { imageBase64 as FeatureRevenuePerEmployeeByIndustry } from "@/assets/magazine/data/feature-revenue-per-employee-by-industry";
import { imageBase64 as FeatureRevenueScaleDistribution } from "@/assets/magazine/data/feature-revenue-scale-distribution";
import { imageBase64 as FeatureSalaryAndTenureByIndustry } from "@/assets/magazine/data/feature-salary-and-tenure-by-industry";
import { imageBase64 as FeatureSegmentConcentration } from "@/assets/magazine/data/feature-segment-concentration";
import { imageBase64 as FeaturesHero } from "@/assets/magazine/data/features-hero";

/**
 * The magazine photographs as files (JCE-263). Each JPEG travels in the repository as a
 * base64 text module (src/assets/magazine/data) because the push path carries UTF-8 text
 * only — the JCE-167 precedent — and this route decodes it back at build time, so a
 * feature's or article's hero and its og:image are ordinary image addresses under
 * /magazine-images/, never data URIs. The assignment of photographs to pieces lives in
 * src/assets/magazine/index.ts; provenance in its SOURCES.md.
 */
export const dynamic = "force-static";
export const dynamicParams = false;

const IMAGES: Record<string, string> = {
  "article-pool-01": ArticlePool01,
  "article-pool-02": ArticlePool02,
  "article-pool-03": ArticlePool03,
  "article-pool-04": ArticlePool04,
  "article-pool-05": ArticlePool05,
  "article-pool-06": ArticlePool06,
  "article-pool-07": ArticlePool07,
  "article-pool-08": ArticlePool08,
  "article-pool-09": ArticlePool09,
  "article-pool-10": ArticlePool10,
  "article-pool-11": ArticlePool11,
  "article-pool-12": ArticlePool12,
  "feature-average-salary-by-industry": FeatureAverageSalaryByIndustry,
  "feature-average-tenure-by-industry": FeatureAverageTenureByIndustry,
  "feature-capital-investment-and-depreciation": FeatureCapitalInvestmentAndDepreciation,
  "feature-employee-scale-distribution": FeatureEmployeeScaleDistribution,
  "feature-employees-by-industry": FeatureEmployeesByIndustry,
  "feature-equity-ratio-by-industry": FeatureEquityRatioByIndustry,
  "feature-five-year-employee-growth": FeatureFiveYearEmployeeGrowth,
  "feature-five-year-revenue-growth": FeatureFiveYearRevenueGrowth,
  "feature-founding-decades": FeatureFoundingDecades,
  "feature-headquarters-concentration": FeatureHeadquartersConcentration,
  "feature-working-conditions": FeatureWorkingConditions,
  "feature-human-capital-disclosure": FeatureHumanCapitalDisclosure,
  "feature-how-many-companies-pay-dividends": FeatureHowManyCompaniesPayDividends,
  "feature-industry-company-counts": FeatureIndustryCompanyCounts,
  "feature-net-margin-and-loss-making": FeatureNetMarginAndLossMaking,
  "feature-overseas-sales-geography": FeatureOverseasSalesGeography,
  "feature-research-and-development-intensity": FeatureResearchAndDevelopmentIntensity,
  "feature-revenue-per-employee-by-industry": FeatureRevenuePerEmployeeByIndustry,
  "feature-revenue-scale-distribution": FeatureRevenueScaleDistribution,
  "feature-salary-and-tenure-by-industry": FeatureSalaryAndTenureByIndustry,
  "feature-segment-concentration": FeatureSegmentConcentration,
  "features-hero": FeaturesHero,
};

export function generateStaticParams() {
  // The .jpg suffix must be part of the param, or the static export writes extensionless
  // files and every image address 404s in production (the compare-shards precedent).
  return Object.keys(IMAGES).map((name) => ({ image: `${name}.jpg` }));
}

export async function GET(_request: Request, { params }: { params: Promise<{ image: string }> }) {
  const name = (await params).image.replace(/\.jpg$/, "");
  const base64 = IMAGES[name];
  if (!base64) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(base64, "base64"), {
    headers: { "content-type": "image/jpeg" },
  });
}
