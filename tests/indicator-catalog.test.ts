import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { indicators } from "../src/data/indicators";
import { indicatorCatalog, indicatorFirstSeen, indicatorProvenance } from "../src/lib/indicator-catalog";

const python = (code: string) => JSON.parse(execFileSync("python3", ["-c", `import importlib.util,json,sys\nsys.dont_write_bytecode=True\n${code}`], { encoding: "utf8" }));
const validator = `s=importlib.util.spec_from_file_location("v","scripts/indicators/validate-indicator-update.py");v=importlib.util.module_from_spec(s);s.loader.exec_module(v)\n`;
const baseYear = (unit: string) => Number(/(\d{4})(?:[–-]\d{4})?(?:暦年|年平均|年)(?:=100|連鎖価格)/.exec(unit)?.[1]) || null;

/** JCE-462: where each series comes from, and the day and file its figures were read from. */
describe("indicator catalog", () => {
  it("names the source of every series held, once, and of no other", () => {
    expect(Object.keys(indicatorCatalog).sort()).toEqual(indicators.map((i) => i.id).sort());
    const ids = Object.values(indicatorCatalog).map((s) => `${s.provider} ${s.seriesId}`);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("agrees with the unit shown to the reader", () => {
    for (const { id, unit } of indicators) {
      const entry = indicatorCatalog[id]!;
      expect(entry.baseYear, id).toBe(baseYear(unit));
      if (/季節調整済/.test(unit)) expect(entry.seasonallyAdjusted, id).toBe(true);
      if (/季節調整なし/.test(unit)) expect(entry.seasonallyAdjusted, id).toBe(false);
    }
  });

  it("states a copyright class for every series taken through FRED, and sends FRED series to FRED", () => {
    for (const { id, source } of indicators) {
      const entry = indicatorCatalog[id]!;
      expect(entry.provider === "fred", id).toBe(source.name.includes("FRED"));
      expect(entry.rights !== undefined, id).toBe(entry.provider === "fred");
    }
  });

  it("records only series and readings that are held", () => {
    for (const id of Object.keys(indicatorProvenance)) expect(indicatorCatalog[id], id).toBeDefined();
    for (const [id, days] of Object.entries(indicatorFirstSeen)) {
      const held = new Set(indicators.find((i) => i.id === id)!.observations.map((o) => o.date));
      for (const [day, seen] of Object.entries(days)) {
        expect(held.has(day), `${id} ${day}`).toBe(true);
        expect(seen > day, `${id} ${day} seen ${seen}`).toBe(true);
      }
    }
  });
});

describe("base years", () => {
  it("an index averages 100 over the year its unit names", () => {
    let checked = 0;
    for (const { id, unit, frequency, observations } of indicators) {
      if (!unit.includes("=100")) continue;
      const year = observations.filter((o) => o.date.startsWith(String(baseYear(unit))));
      if (year.length !== (frequency === "monthly" ? 12 : 4)) continue;
      checked++;
      expect(Math.abs(year.reduce((sum, o) => sum + o.value, 0) / year.length - 100), `${id} ${unit}`).toBeLessThan(0.5);
    }
    expect(checked).toBeGreaterThanOrEqual(20);
  });

  it("the weekly check refuses a series whose publisher has moved the base", () => {
    const result = python(`${validator}p=lambda value:{"unit":"指数（2015年=100）","frequency":"monthly","observations":[{"date":f"2015-{m:02d}-01","value":value} for m in range(1,13)]}
print(json.dumps([v.base_year_problem(p(100.2)),v.base_year_problem(p(77.7))]))`);
    expect(result[0]).toBeNull();
    expect(result[1]).toContain("77.70");
  });
});

describe("records written by the fetch", () => {
  it("keep the first day a reading was seen", () => {
    expect(
      python(`${validator}log=v.record_first_seen({},{"a":[("2026-11-01",1)],"b":[]},"2026-12-28")
print(json.dumps(v.record_first_seen(log,{"a":[("2026-11-01",1),("2026-12-01",2)]},"2027-01-04")))`),
    ).toEqual({ a: { "2026-11-01": "2026-12-28", "2026-12-01": "2027-01-04" } });
  });

  it("credit a file shared by several series to each, and never one series' file to the next", () => {
    const log = python(`import tempfile,pathlib
sys.path.insert(0,"scripts/indicators")
import provenance as p
p.PATH=pathlib.Path(tempfile.mkdtemp())/"provenance.json"
@p.once
def shared(name):
    p.note_raw(b"<html>a listing page</html>"); p.note_raw(b"file "+name.encode()); return name
for i,names in {"a":["x"],"b":["x"],"c":["y"],"d":["x","y"]}.items():
    p.begin(); [shared(n) for n in names]; p.record(i,"2026-12-10" if i=="a" else None)
p.begin()
try: p.record("e"); raise AssertionError
except SystemExit: pass
print(p.PATH.read_text())`);
    expect(Object.keys(log)).toEqual(["a", "b", "c", "d"]);
    expect(log.a.sha256).toBe(log.b.sha256);
    expect(log.c.sha256).not.toBe(log.a.sha256);
    expect([log.a.files, log.d.files]).toEqual([1, 2]);
    expect(log.a.publishedOn).toBe("2026-12-10");
    expect(log.b.publishedOn).toBeUndefined();
  });
});

describe("the turn of a month and of a year", () => {
  const load = (name: string) => `sys.path.insert(0,"scripts/indicators")\ns=importlib.util.spec_from_file_location("f","scripts/indicators/${name}.py");f=importlib.util.module_from_spec(s);s.loader.exec_module(f)\nfrom datetime import date\n`;

  it("a monthly average waits until the month's last days are in", () => {
    const kept = python(`${load("fetch-indicators")}o=[{"date":f"2026-{m}-01","value":1} for m in ("10","11","12")]+[{"date":"2027-01-01","value":1}]
print(json.dumps([f.complete_months(o,d)[-1]["date"] for d in (date(2026,12,28),date(2027,1,1),date(2027,1,10),date(2027,1,11))]))`);
    expect(kept).toEqual(["2026-11-01", "2026-11-01", "2026-11-01", "2026-12-01"]);
  });

  it("trade figures do without this year's file until spring, and never without last year's", () => {
    const years = python(`${load("fetch-indicators-primary")}f.estat_download=lambda i,k:b"a"
def read(today,listed):
    f.TODAY=today; f.trade_year_file_ids=lambda u:{y:str(y) for y in listed}
    try: return list(f.trade_files(f"{today}{listed}"))[-1]
    except SystemExit: return None
print(json.dumps([read(date(2027,1,1),range(2000,2027)),read(date(2027,3,1),range(2000,2028)),read(date(2027,4,1),range(2000,2027)),read(date(2027,1,1),range(2000,2026))]))`);
    expect(years).toEqual([2026, 2027, null, null]);
  });
});
