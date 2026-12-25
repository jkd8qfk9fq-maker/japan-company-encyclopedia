import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { METRIC_CHANGES, versionOf } from "../src/lib/metric-changes";
import { FIELD_IDS, FIELDS } from "../src/lib/screening";

/** The formulas as last published: { field: [version, formula] }. Edited by hand, together with metric-changes.ts. */
const PUBLISHED = "tests/fixtures/metric-formulas.json";
const now = Object.fromEntries(FIELD_IDS.map((f) => [f, [versionOf(f), FIELDS[f].formula ?? "印字のまま"]]));

describe("versions of the definitions (JCE-411)", () => {
  it("change with the formula: a reworded formula needs a line in metric-changes.ts and the new wording in the fixture", () => {
    expect(existsSync(PUBLISHED)).toBe(true);
    expect(now).toEqual(JSON.parse(readFileSync(PUBLISHED, "utf8")));
  });

  it("have a date and both languages", () => {
    for (const c of METRIC_CHANGES) {
      expect(c.on).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(c.fields.length && c.what.ja && c.what.en).toBeTruthy();
    }
    expect(versionOf("receivableDays")).toBe(2);
    expect(versionOf("roe")).toBe(1);
  });
});
