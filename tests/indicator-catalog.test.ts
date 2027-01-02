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

describe("the wage and household tables (JCE-466)", () => {
  const load = `sys.path.insert(0,"scripts/indicators")\ns=importlib.util.spec_from_file_location("f","scripts/indicators/fetch-indicators-primary.py");f=importlib.util.module_from_spec(s);s.loader.exec_module(f)\n`;

  it("takes only the table whose head states every condition, and stops when two do", () => {
    const read = python(`${load}def table(measure,size,deflator="",base="令和２年平均＝１００"):
    months=["年",*["-"]*7,*range(1,13)]
    row=lambda y,v:[y,*[0]*7,*[v]*12]
    return [(1,[f"{measure}(x) 現金給与総額(y) {deflator}"]),(2,[size]),(3,["就業形態計(Total)"]),(4,["調査産業計(z)"]),(6,[base]),(7,months),(8,row(2024,98)),(9,row(2025,99)),(10,row(2024,1))]
def read(*a):
    try: return f.wage_observations(*a)[-1]
    except SystemExit: return None
cpi="消費者物価指数（持家の帰属家賃を除く総合）"
right=table("実質賃金指数","５人以上",cpi)
print(json.dumps([read([right,table("実質賃金指数","３０人以上",cpi),table("実質賃金指数","５人以上","消費者物価指数（総合）")],"実質賃金指数",cpi),
 read([right,table("賃金指数","５人以上")],"賃金指数"),
 read([right],"賃金指数"),read([right,right],"実質賃金指数",cpi),read([table("賃金指数","５人以上",base="令和７年平均＝１００")],"賃金指数")]))`);
    expect(read).toEqual([["2025-12-01", 99], ["2025-12-01", 99], null, null, null]);
  });

  it("reads household spending under its own year and month, and refuses another household or a missing month", () => {
    const read = python(`${load}def rows(head="二人以上の世帯_支出金額[円]",months=("11月","12月"," 1月")):
    return [[head,*[""]*8],[*[""]*6,"2025年","","2026年"],[""]*9,[*[""]*6,*months],["11","1","-","-","-","消費支出","300000","310000","320000"]]
def read(r):
    try: return f.household_observations(r)
    except SystemExit: return None
print(json.dumps([read(rows()),read(rows(head="総世帯_支出金額[円]")),read(rows(months=("10月","12月"," 1月")))]))`);
    expect(read).toEqual([[["2025-11-01", 300000], ["2025-12-01", 310000], ["2026-01-01", 320000]], null, null]);
  });
});

describe("the capacity utilization files (JCE-478)", () => {
  const load = `sys.path.insert(0,"scripts/indicators")\ns=importlib.util.spec_from_file_location("f","scripts/indicators/fetch-indicators-primary.py");f=importlib.util.module_from_spec(s);s.loader.exec_module(f)\n`;

  it("reads the unadjusted operating ratio of all manufacturing by month, never a quarter or a year", () => {
    const read = python(`${load}def rows(kinds=("季節調整済指数","原指数")):
    head=[["","製造工業","製造工業","鉄鋼業"],["","M","M","S"],["","稼働率","稼働率","稼働率"],["","O","O","O"],["",*kinds,"原指数"],["","A","B","B"],["時間軸コード","指数値","指数値","指数値"],["time_code","Index","Index","Index"]]
    body=[["2025000000","***",1,1],[None,None,None,None],["2025000709",9,2,2],*[[f"202500{m:02d}{m:02d}",100,m,50] for m in range(1,13)],["2026000101",100,13.5,50]]
    return [(i+1,r) for i,r in enumerate(head+body)]
def read(r):
    try: return sorted(f.capacity_month_values(r).items())
    except SystemExit: return None
ok=read(rows());print(json.dumps([len(ok),ok[0],ok[-1],read(rows(("原指数","原指数"))),read(rows()[:12])]))`);
    expect(read).toEqual([13, ["2025-01-01", 1], ["2026-01-01", 13.5], null, null]);
  });
});
