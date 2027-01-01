import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { sign } from "../admin-app/src/auth";
import type { AdminEnv } from "../admin-app/src/env";
import worker from "../admin-app/src/index";
import { renderIndicatorStatus, STATUS_BRANCH, STATUS_FILE, type IndicatorStatus, type SeriesStatus } from "../admin-app/src/indicators";

/** JCE-467: a fetch that failed and a figure not yet published leave the same numbers behind, and must not look the same. */
const python = (code: string) => JSON.parse(execFileSync("python3", ["-c", `import importlib.util,json,sys\nsys.dont_write_bytecode=True\nsys.path.insert(0,"scripts/indicators")\n${code}`], { encoding: "utf8" }));
const load = `s=importlib.util.spec_from_file_location("r","scripts/indicators/record-status.py");r=importlib.util.module_from_spec(s);s.loader.exec_module(r)
def p(**v): return {"name":"x","source":{"name":"s"},"frequency":"monthly","observations":[{"date":f"2026-{k[1:]}-01","value":x} for k,x in v.items()]}
old=p(m01=1,m02=2)
ok={"at":"2027-01-04T09:00:00+09:00","ok":True}
bad={"at":"2027-01-04T09:00:00+09:00","ok":False,"reason":"503"}
`;
const cases = `pairs={"new":(old,p(m01=1,m02=2,m03=3)),"revised":(old,p(m01=1,m02=5)),"waiting":(old,old),"failed":(old,old),"unread":(old,old)}
tries={"new":ok,"revised":ok,"waiting":ok,"failed":bad}
`;
const results = (s: IndicatorStatus) => Object.fromEntries(Object.entries(s.series).map(([k, v]) => [k, v.result]));

describe("the record of a run", () => {
  it("tells a failure from a figure not yet published", () => {
    const s: IndicatorStatus = python(`${load}${cases}print(json.dumps(r.status(tries,{"anomalies":[]},{},pairs,{},{},"now",None)))`);
    expect(results(s)).toEqual({ new: "new", revised: "revised", waiting: "unchanged", failed: "failed", unread: "not-read" });
    expect(s.series.failed.reason).toBe("503");
    expect(s.series.waiting.reason).toBeUndefined();
    expect(s.series.new.latest).toBe("2026-03-01");
  });

  it("says an update was held, and describes the figures the site still shows", () => {
    const s: IndicatorStatus = python(`${load}${cases}print(json.dumps(r.status(tries,{"anomalies":["new: new gap"]},{},pairs,{},{},"now",None)))`);
    expect(results(s)).toMatchObject({ new: "held", revised: "held", waiting: "unchanged", failed: "failed" });
    expect(s.series.new.reason).toBe("new gap");
    expect(s.series.new.latest).toBe("2026-02-01");
    // The run ended before the check: nothing that was read may count as published.
    expect(results(python(`${load}${cases}print(json.dumps(r.status(tries,{},{},pairs,{},{},"now",None)))`)).new).toBe("held");
  });

  it("counts failures in a row, and keeps the day it was last read", () => {
    const [second, after] = python(`${load}before={"series":{"a":{"failures":1,"lastReadAt":"2026-12-28"}}}
run=lambda a:r.status({"a":a},{"anomalies":[]},before,{"a":(old,old)},{},{},"now",None)["series"]["a"]
print(json.dumps([run(bad),run(ok)]))`);
    expect([second.failures, second.lastReadAt]).toEqual([2, "2026-12-28"]);
    expect([after.failures, after.lastReadAt]).toEqual([0, "2027-01-04T09:00:00+09:00"]);
  });

  it("lists the periods the publisher skipped, across a year and by quarter", () => {
    expect(python(`${load}print(json.dumps([r.missing_periods(["2025-11-01","2026-02-01"],"monthly"),r.missing_periods(["2025-07-01","2026-01-01"],"quarterly"),r.missing_periods(["2025-11-01","2025-12-01"],"monthly")]))`)).toEqual([["2025-12", "2026-01"], ["2025-10"], []]);
  });

  it("is kept on its own branch, one commit a run, without touching the working tree", () => {
    const dir = mkdtempSync(join(tmpdir(), "status-"));
    const script = join(process.cwd(), "scripts/indicators/publish-status.sh");
    const git = (...args: string[]) => execFileSync("git", args, { cwd: dir, encoding: "utf8" });
    git("init", "-q", "--bare", "remote.git");
    git("init", "-q", "-b", "main", ".");
    git("remote", "add", "origin", join(dir, "remote.git"));
    const run = (mode: string, file: string) => execFileSync("bash", [script, mode, file], { cwd: dir });
    run("fetch", "none.json");
    expect(() => readFileSync(join(dir, "none.json"))).toThrow();
    for (const text of ["one", "two"]) {
      writeFileSync(join(dir, "s.json"), text);
      run("push", "s.json");
    }
    run("fetch", "back.json");
    expect(readFileSync(join(dir, "back.json"), "utf8")).toBe("two");
    expect(git("--git-dir=remote.git", "rev-list", "--count", STATUS_BRANCH).trim()).toBe("2");
    expect(git("--git-dir=remote.git", "ls-tree", "--name-only", STATUS_BRANCH).trim()).toBe(STATUS_FILE);
    expect(git("status", "--porcelain").trim().split("\n").sort()).toEqual(["?? back.json", "?? remote.git/", "?? s.json"]);
  }, 20_000);
});

describe("the workflow", () => {
  const text = readFileSync(".github/workflows/refresh-financials.yml", "utf8");
  const job = text.slice(text.indexOf("\n  indicators:"), text.indexOf("\n  layers:"));
  it("records before the changes are put back, and keeps the record even when the run failed", () => {
    const at = ["--json out/indicators-report.json", "record-status.py", "git checkout -- src/data/indicators", "propose-data.sh indicators", "publish-status.sh push"].map((s) => job.indexOf(s));
    expect(at).not.toContain(-1);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(job.match(/if: \$\{\{ !cancelled\(\) && steps\.gate\.outputs\.run == 'true' \}\}/g)).toHaveLength(2);
  });
});

describe("the admin page", () => {
  const entry: Omit<SeriesStatus, "result"> = { name: "系列", source: "公表機関", frequency: "monthly", failures: 0, lastReadAt: null, latest: "2026-11-01", first: "2000-01-01", observations: 322, missing: ["2025-10"], revisions: 0 };
  const status: IndicatorStatus = {
    checkedAt: "2027-01-04T09:00:00+09:00",
    runUrl: "javascript:alert(1)",
    anomalies: [],
    series: { "a-waiting": { ...entry, result: "unchanged" }, "b-failed": { ...entry, result: "failed", reason: "<b>503</b>", failures: 3 } },
  };
  const env: AdminEnv = { ADMIN_EMAILS: "owner@example.com", GITHUB_TOKEN: "t", RESEND_API_KEY: "r", GITHUB_REPO: "owner/repo", SITE_ORIGIN: "https://kigyo-hyakka.com" };

  it("puts the failure first with its reason, and does not ask for a look at what is only waiting", () => {
    const html = renderIndicatorStatus(status);
    const look = html.slice(html.indexOf("確認がいるもの"), html.indexOf("系列ごとの記録"));
    expect(look).toContain("&lt;b&gt;503&lt;/b&gt;");
    expect(look).toContain("3回続けて");
    expect(look).not.toContain("a-waiting");
    const table = html.slice(html.indexOf("系列ごとの記録"));
    expect(table.indexOf("取得できなかった")).toBeLessThan(table.indexOf("まだ公表なし"));
    expect(html).not.toContain("javascript:");
    expect(renderIndicatorStatus(null)).toContain("まだ記録がありません");
  });

  it("reads the record branch, and only for someone signed in", async () => {
    const asked: string[] = [];
    const original = globalThis.fetch;
    globalThis.fetch = (async (url: string) => {
      asked.push(String(url));
      return Response.json({ sha: "s", size: 1, encoding: "base64", content: Buffer.from(JSON.stringify(status)).toString("base64") });
    }) as typeof fetch;
    try {
      const url = "https://admin.kigyo-hyakka.com/indicators";
      expect((await worker.fetch(new Request(url), env)).headers.get("location")).toBe("/login");
      expect(asked).toEqual([]);
      const cookie = `${(await import("../admin-app/src/auth")).SESSION_COOKIE}=${await sign(env, "session", "owner@example.com", Date.now() + 60_000)}`;
      const response = await worker.fetch(new Request(url, { headers: { cookie } }), env);
      expect(response.status).toBe(200);
      expect(await response.text()).toContain("経済指標の取得");
      expect(asked).toEqual(["https://api.github.com/repos/owner/repo/contents/indicator-status.json?ref=records%2Findicators"]);
    } finally {
      globalThis.fetch = original;
    }
  });
});
