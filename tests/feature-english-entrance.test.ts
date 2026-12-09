import { describe, expect, it } from "vitest";
import { features } from "@/data/features";
import { FEATURE_RANKING_DEFS } from "@/lib/feature-rankings";
import { INDUSTRY_LABELS } from "@/lib/industry-labels";
import { UI_DICTIONARY_EN } from "@/lib/ui-dictionary-en";

/**
 * JCE-255 (roadmap 81): features and rankings read bilingually on one URL, so
 * their search metadata must carry English. The metadata is built from the UI
 * dictionary; this keeps every feature title, subtitle, ranking metric and
 * industry name present in it, so a new feature cannot silently lose its
 * English entrance. The one subtitle built from a computed figure
 * (revenue-per-employee) is excluded: it is not a fixed string.
 */
describe("feature English entrance (JCE-255)", () => {
  it("has English for every feature title", () => {
    for (const f of features) expect(UI_DICTIONARY_EN[f.title], f.id).toBeTruthy();
  });

  it("has English for every fixed feature subtitle", () => {
    for (const f of features) {
      if (f.id === "revenue-per-employee-by-industry" || !f.subtitle) continue;
      expect(UI_DICTIONARY_EN[f.subtitle], f.id).toBeTruthy();
    }
  });

  it("has English for every ranking metric and industry name", () => {
    for (const def of Object.values(FEATURE_RANKING_DEFS)) {
      expect(UI_DICTIONARY_EN[def.metric], def.metric).toBeTruthy();
    }
    for (const label of Object.values(INDUSTRY_LABELS)) {
      expect(label.nameEn, label.name).toBeTruthy();
    }
  });
});
