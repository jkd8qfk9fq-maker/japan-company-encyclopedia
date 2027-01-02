import { describe, expect, it } from "vitest";
import { indicators } from "../src/data/indicators";

/**
 * The Step 5 snapshots (JCE-107): the eight series that
 * docs/jce-078-analysis-saas-spec.md §4 defines as coming from Japanese
 * primary sources. Each must be registered, carry at least the spec's
 * two-year minimum of observations, and name the publisher's own domain as
 * its source — a snapshot silently replaced by a secondary aggregator, or
 * dropped from the registry, fails here even though the generic integrity
 * suite would still pass.
 */
const PRIMARY_SERIES: {
  id: string;
  frequency: "monthly" | "quarterly";
  sourceHost: string;
}[] = [
  { id: "japan-cpi", frequency: "monthly", sourceHost: "www.stat.go.jp" },
  { id: "japan-cgpi", frequency: "monthly", sourceHost: "www.stat-search.boj.or.jp" },
  { id: "japan-industrial-production", frequency: "monthly", sourceHost: "www.e-stat.go.jp" },
  { id: "japan-capacity-utilization", frequency: "monthly", sourceHost: "www.e-stat.go.jp" },
  { id: "japan-job-offers-ratio", frequency: "monthly", sourceHost: "www.e-stat.go.jp" },
  { id: "japan-real-wages", frequency: "monthly", sourceHost: "www.e-stat.go.jp" },
  { id: "japan-cash-earnings", frequency: "monthly", sourceHost: "www.e-stat.go.jp" },
  { id: "japan-household-spending", frequency: "monthly", sourceHost: "www.e-stat.go.jp" },
  { id: "japan-exports", frequency: "monthly", sourceHost: "www.e-stat.go.jp" },
  { id: "japan-current-account", frequency: "monthly", sourceHost: "www.stat-search.boj.or.jp" },
  { id: "boj-tankan-di", frequency: "quarterly", sourceHost: "www.stat-search.boj.or.jp" },
  { id: "japan-real-effective-exchange-rate", frequency: "monthly", sourceHost: "www.stat-search.boj.or.jp" },
  { id: "japan-import-prices", frequency: "monthly", sourceHost: "www.stat-search.boj.or.jp" },
  { id: "japan-import-energy-prices", frequency: "monthly", sourceHost: "www.stat-search.boj.or.jp" },
  { id: "japan-import-metal-prices", frequency: "monthly", sourceHost: "www.stat-search.boj.or.jp" },
  { id: "japan-export-prices", frequency: "monthly", sourceHost: "www.stat-search.boj.or.jp" },
  { id: "japan-services-producer-prices", frequency: "monthly", sourceHost: "www.stat-search.boj.or.jp" },
  { id: "japan-new-loan-rate", frequency: "monthly", sourceHost: "www.stat-search.boj.or.jp" },
  { id: "japan-money-stock", frequency: "monthly", sourceHost: "www.stat-search.boj.or.jp" },
  { id: "boj-tankan-di-nonmanufacturing", frequency: "quarterly", sourceHost: "www.stat-search.boj.or.jp" },
  { id: "boj-tankan-di-small-manufacturing", frequency: "quarterly", sourceHost: "www.stat-search.boj.or.jp" },
  { id: "japan-exports-motor-vehicles", frequency: "monthly", sourceHost: "www.e-stat.go.jp" },
  { id: "japan-exports-vehicle-parts", frequency: "monthly", sourceHost: "www.e-stat.go.jp" },
  { id: "japan-exports-semiconductors", frequency: "monthly", sourceHost: "www.e-stat.go.jp" },
  { id: "japan-exports-semiconductor-machinery", frequency: "monthly", sourceHost: "www.e-stat.go.jp" },
  { id: "japan-exports-steel", frequency: "monthly", sourceHost: "www.e-stat.go.jp" },
  { id: "japan-exports-chemicals", frequency: "monthly", sourceHost: "www.e-stat.go.jp" },
  { id: "japan-exports-asia", frequency: "monthly", sourceHost: "www.e-stat.go.jp" },
  { id: "japan-exports-north-america", frequency: "monthly", sourceHost: "www.e-stat.go.jp" },
  { id: "japan-exports-europe", frequency: "monthly", sourceHost: "www.e-stat.go.jp" },
  { id: "japan-imports", frequency: "monthly", sourceHost: "www.e-stat.go.jp" },
  { id: "japan-imports-mineral-fuels", frequency: "monthly", sourceHost: "www.e-stat.go.jp" },
  { id: "japan-imports-food", frequency: "monthly", sourceHost: "www.e-stat.go.jp" },
  { id: "japan-imports-medical-products", frequency: "monthly", sourceHost: "www.e-stat.go.jp" },
  { id: "japan-retail-sales", frequency: "monthly", sourceHost: "www.e-stat.go.jp" },
  { id: "japan-retail-department-stores", frequency: "monthly", sourceHost: "www.e-stat.go.jp" },
  { id: "japan-retail-supermarkets", frequency: "monthly", sourceHost: "www.e-stat.go.jp" },
  { id: "japan-retail-convenience-stores", frequency: "monthly", sourceHost: "www.e-stat.go.jp" },
  { id: "japan-housing-starts", frequency: "monthly", sourceHost: "www.e-stat.go.jp" },
  { id: "japan-housing-starts-owner", frequency: "monthly", sourceHost: "www.e-stat.go.jp" },
  { id: "japan-housing-starts-rental", frequency: "monthly", sourceHost: "www.e-stat.go.jp" },
  { id: "japan-housing-starts-for-sale", frequency: "monthly", sourceHost: "www.e-stat.go.jp" },
  { id: "japan-bank-lending", frequency: "monthly", sourceHost: "www.stat-search.boj.or.jp" },
  { id: "japan-nominal-gdp", frequency: "quarterly", sourceHost: "www.esri.cao.go.jp" },
  { id: "japan-gdp-deflator", frequency: "quarterly", sourceHost: "www.esri.cao.go.jp" },
  { id: "japan-private-consumption", frequency: "quarterly", sourceHost: "www.esri.cao.go.jp" },
  { id: "japan-business-investment", frequency: "quarterly", sourceHost: "www.esri.cao.go.jp" },
  { id: "japan-public-investment", frequency: "quarterly", sourceHost: "www.esri.cao.go.jp" },
  { id: "japan-machinery-orders", frequency: "monthly", sourceHost: "www.esri.cao.go.jp" },
  { id: "japan-business-conditions-coincident", frequency: "monthly", sourceHost: "www.esri.cao.go.jp" },
  { id: "japan-business-conditions-leading", frequency: "monthly", sourceHost: "www.esri.cao.go.jp" },
  { id: "japan-consumer-confidence", frequency: "monthly", sourceHost: "www.esri.cao.go.jp" },
];

describe("primary-source indicator snapshots (JCE-107)", () => {
  it("registers every series the spec defines, alongside the FRED series", () => {
    const ids = indicators.map((indicator) => indicator.id);
    for (const series of PRIMARY_SERIES) {
      expect(ids).toContain(series.id);
    }
    // The seven series fetch-indicators.py has carried since JCE-081.
    for (const id of [
      "japan-real-gdp",
      "japan-unemployment-rate",
      "us-real-gdp",
      "us-cpi",
      "us-nonfarm-payroll",
      "us-federal-funds-rate",
      "usd-jpy",
    ]) {
      expect(ids).toContain(id);
    }
    expect(ids).toHaveLength(82);
  });

  it.each(PRIMARY_SERIES)(
    "$id is a $frequency series sourced from its publisher",
    (series) => {
      const indicator = indicators.find((entry) => entry.id === series.id);
      expect(indicator).toBeDefined();
      expect(indicator!.frequency).toBe(series.frequency);
      expect(new URL(indicator!.source.url).hostname).toBe(series.sourceHost);
      expect(indicator!.observations.length).toBeGreaterThanOrEqual(24);
    },
  );
});
