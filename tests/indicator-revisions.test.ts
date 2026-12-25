import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import data from "../src/data/indicators/revisions.json";
import { changeFromPrevious, getIndicator, indicators, observationPeriodLabelEn, revisionsOf } from "../src/lib/indicators";
import type { Indicator } from "../src/types/indicator";

/** JCE-402: what a publisher changed after the fact, and changes stated in the unit that means something. */
const indicator = (unit: string, values: number[], frequency: "monthly" | "quarterly" = "monthly") =>
  ({ id: "x", name: "x", unit, frequency, observations: values.map((value, i) => ({ date: `2026-0${i + 1}-01`, value })) }) as Indicator;

describe("indicator revisions", () => {
  it("belong to a known series, and the last one leads to the value shown now", () => {
    for (const id of Object.keys(data as object)) {
      const now = new Map(getIndicator(id)!.observations.map((o) => [o.date, o.value]));
      const seen = new Set<string>();
      for (const r of revisionsOf(id)) {
        expect(r.before).not.toBe(r.after);
        if (!seen.has(r.date) && now.has(r.date)) expect(now.get(r.date), `${id} ${r.date}`).toBe(r.after);
        seen.add(r.date);
      }
    }
  });

  it("are added once per run by the validator", () => {
    const code = `import importlib.util,json
s=importlib.util.spec_from_file_location("v","scripts/indicators/validate-indicator-update.py");v=importlib.util.module_from_spec(s);s.loader.exec_module(v)
log=v.record_revisions({}, {"a":[("2026-01-01",1,2)]}, "2026-02-01")
log=v.record_revisions(log, {"a":[("2026-01-01",1,2)]}, "2026-02-01")
print(json.dumps(v.record_revisions(log, {"a":[("2026-01-01",2,3)],"b":[]}, "2026-03-01")))`;
    const log = JSON.parse(execFileSync("python3", ["-c", code], { encoding: "utf8" }));
    expect(log).toEqual({ a: [{ date: "2026-01-01", before: 1, after: 2, seenOn: "2026-02-01" }, { date: "2026-01-01", before: 2, after: 3, seenOn: "2026-03-01" }] });
  });
});

describe("change from the previous reading", () => {
  it("is points for a rate or a DI, a difference for a balance that crosses zero, a percentage otherwise", () => {
    expect(changeFromPrevious(indicator("％（季節調整済）", [2, 2.5]))).toEqual({ kind: "points", value: 0.5 });
    expect(changeFromPrevious(indicator("億円", [-100, 50]))).toEqual({ kind: "difference", value: 150 });
    expect(changeFromPrevious(indicator("指数", [100, 110]))!.value).toBeCloseTo(10);
    expect(changeFromPrevious(indicator("指数", [100]))).toBeNull();
    for (const i of indicators) if (i.id.startsWith("boj-tankan")) expect(changeFromPrevious(i)!.kind).toBe("points");
  });
  it("names a quarter in English by its months", () => expect(observationPeriodLabelEn(indicator("x", [], "quarterly"), "2026-10-01")).toBe("Oct–Dec 2026"));
});
