import { existsSync, readFileSync, statSync } from "node:fs";
import { mkdir, mkdtemp, readdir, rm, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { auditIndexCache, classifyIndexFailure, documentsOn, ensureIndexCache, findAnnualReports, indexDir, indexProblem, scrubSecrets } from "../scripts/research/edinet.mjs";
import { checkConsistency } from "../scripts/pipeline/jobs.mjs";

/**
 * The EDINET day-index cache is the universe's only source and what newerFiling reads, so a day it
 * holds wrongly looks exactly like a day it holds rightly. Found 2026-10-08: 2026-10-02 sat in the
 * cache as 144 filings produced at 11:57 that morning (the day really had 244), and Windows had
 * cleared ~340 older days from %TEMP% without a trace.
 */

const day = (date: string, processDateTime: string, results: unknown[] = [{ docID: "A" }], extra: object = {}) => ({
  metadata: { status: "200", parameter: { date, type: "2" }, resultset: { count: results.length }, processDateTime, message: "OK", ...extra },
  results,
});

describe("when a day's index may be trusted", () => {
  it("accepts an answer produced after the day ended", () => {
    expect(indexProblem(day("2026-10-01", "2026-10-02 00:03"), "2026-10-01")).toBeNull();
  });

  it("refuses one produced on the day itself — filings made later that day are not in it", () => {
    expect(indexProblem(day("2026-10-02", "2026-10-02 11:57"), "2026-10-02")).toMatchObject({ kind: "not-final" });
    expect(indexProblem(day("2026-10-01", "2026-10-01 23:58"), "2026-10-01")).toMatchObject({ kind: "not-final" });
  });

  it("refuses a non-200 status, a missing list, another day's index and a count that does not match", () => {
    expect(indexProblem({ metadata: { status: "404" }, results: [] }, "2026-10-01")).toMatchObject({ kind: "invalid" });
    expect(indexProblem({ metadata: { status: "200" } }, "2026-10-01")).toMatchObject({ kind: "invalid" });
    expect(indexProblem(day("2026-10-03", "2026-10-04 00:03"), "2026-10-01")).toMatchObject({ kind: "invalid" });
    const short = day("2026-10-01", "2026-10-02 00:03", [{ docID: "A" }]);
    short.metadata.resultset.count = 5;
    expect(indexProblem(short, "2026-10-01")).toMatchObject({ kind: "invalid" });
  });

  it("does not insist on fields EDINET might not send", () => {
    expect(indexProblem({ metadata: { status: "200" }, results: [] }, "2026-10-01")).toBeNull();
  });
});

describe("the cache itself", () => {
  let cache: string;
  const saved = { cache: process.env.RESEARCH_CACHE, key: process.env.EDINET_API_KEY };
  beforeEach(async () => {
    cache = await mkdtemp(join(tmpdir(), "edinet-cache-test-"));
    await mkdir(join(cache, "index"), { recursive: true });
    process.env.RESEARCH_CACHE = cache;
    process.env.EDINET_API_KEY = "test-key";
  });
  afterEach(async () => {
    vi.unstubAllGlobals();
    process.env.RESEARCH_CACHE = saved.cache;
    if (saved.cache === undefined) delete process.env.RESEARCH_CACHE;
    process.env.EDINET_API_KEY = saved.key;
    if (saved.key === undefined) delete process.env.EDINET_API_KEY;
    await rm(cache, { recursive: true, force: true });
  });
  const file = (date: string) => join(cache, "index", `${date}.json`);
  const serve = (body: unknown) => {
    const fetchMock = vi.fn(async () => new Response(typeof body === "string" ? body : JSON.stringify(body), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  };

  it("audits missing, unreadable and too-early days, and nothing else", async () => {
    await writeFile(file("2025-01-06"), JSON.stringify(day("2025-01-06", "2025-01-07 00:03")));
    await writeFile(file("2025-01-07"), "{ truncated");
    await writeFile(file("2025-01-08"), JSON.stringify(day("2025-01-08", "2025-01-08 09:00")));
    expect(auditIndexCache("2025-01-06", "2025-01-09", cache)).toEqual({ missing: ["2025-01-09"], corrupt: ["2025-01-07"], notFinal: ["2025-01-08"] });
  });

  it("does not expect today or the future to be final", () => {
    expect(auditIndexCache("2099-01-01", "2099-01-03", cache)).toEqual({ missing: [], corrupt: [], notFinal: [] });
  });

  it("writes a final answer, atomically, and does not ask again", async () => {
    const fetchMock = serve(day("2025-01-06", "2025-01-07 00:03"));
    await documentsOn("2025-01-06");
    await documentsOn("2025-01-06");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(readFileSync(file("2025-01-06"), "utf8")).results).toHaveLength(1);
    expect((await readdir(join(cache, "index"))).filter((f) => f.includes(".tmp"))).toEqual([]);
  });

  it("returns a not-final answer but never stores it", async () => {
    serve(day("2025-01-06", "2025-01-06 11:57"));
    expect((await documentsOn("2025-01-06")).results).toHaveLength(1);
    expect(existsSync(file("2025-01-06"))).toBe(false);
  });

  it("fetches a cached not-final day again and replaces it with the final one", async () => {
    await writeFile(file("2025-01-06"), JSON.stringify(day("2025-01-06", "2025-01-06 11:57", [{ docID: "A" }])));
    serve(day("2025-01-06", "2025-01-07 00:03", [{ docID: "A" }, { docID: "B" }]));
    expect((await documentsOn("2025-01-06")).results).toHaveLength(2);
    expect(JSON.parse(readFileSync(file("2025-01-06"), "utf8")).results).toHaveLength(2);
  });

  it("keeps the existing file when the new answer is bad, and when the fetch fails", async () => {
    const early = JSON.stringify(day("2025-01-06", "2025-01-06 11:57", [{ docID: "A" }]));
    await writeFile(file("2025-01-06"), early);
    serve({ metadata: { status: "500", message: "busy" } });
    expect((await documentsOn("2025-01-06")).results).toHaveLength(1);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 403 })));
    expect((await documentsOn("2025-01-06")).results).toHaveLength(1);
    expect(readFileSync(file("2025-01-06"), "utf8")).toBe(early);
  });

  it("refuses to use an unreadable file when it cannot be replaced, and leaves it alone", async () => {
    await writeFile(file("2025-01-06"), "{ truncated");
    vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 403 })));
    await expect(documentsOn("2025-01-06")).rejects.toThrow();
    expect(readFileSync(file("2025-01-06"), "utf8")).toBe("{ truncated");
  });

  it("never lets a bad answer replace a good file", async () => {
    const good = JSON.stringify(day("2025-01-06", "2025-01-07 00:03"));
    await writeFile(file("2025-01-06"), good);
    serve({ metadata: { status: "200" } });
    expect((await documentsOn("2025-01-06")).results).toHaveLength(1); // the good cache is final: not even asked
    expect(readFileSync(file("2025-01-06"), "utf8")).toBe(good);
  });
});

describe("queue check on the day indexes", () => {
  const base = { states: [], entries: [], universe: [], reservations: [] };
  it("reports each kind of gap with its days", () => {
    const problems = checkConsistency({ ...base, indexAudit: { from: "2025-01-01", to: "2025-02-01", missing: ["2025-01-05"], corrupt: [], notFinal: ["2025-01-20", "2025-01-21"] } });
    expect(problems.filter((p) => p.rule === "index-cache-gap").map((p) => p.message)).toEqual([
      expect.stringContaining("欠落 1 日（2025-01-05）"),
      expect.stringContaining("確定前に取得 2 日"),
    ]);
    expect(problems.every((p) => p.level === "warn")).toBe(true);
  });
  it("is silent when the cache is complete or not audited", () => {
    expect(checkConsistency({ ...base, indexAudit: { from: "a", to: "b", missing: [], corrupt: [], notFinal: [] } })).toEqual([]);
    expect(checkConsistency(base)).toEqual([]);
  });
});

describe("a promoted entry whose company has filed a later 有報", () => {
  const universe = [{ code: "6156", id: "a-one", docID: "NEW", submitted: "2026-09-28" }];
  const state = (docID: string, submitted: string) => ({ companyId: "a-one", identity: { code: "6156", docID, submitted }, stages: { registration: { status: "completed" } } });
  const rule = (tier: string, s: ReturnType<typeof state>, u = universe) =>
    checkConsistency({ states: [s], entries: [{ id: "a-one", code: "6156", tier }], universe: u, reservations: [] }).filter((p) => p.rule === "entry-built-on-old-filing");

  it("is reported for published and needs-attention entries, never changed", () => {
    expect(rule("published", state("OLD", "2025-09-29"))).toHaveLength(1);
    expect(rule("needs-attention", state("OLD", "2025-09-29"))).toHaveLength(1);
  });
  it("is silent for figures-only (the normal pipeline refreshes those), for the same filing, and for an older universe row", () => {
    expect(rule("figures-only", state("OLD", "2025-09-29"))).toHaveLength(0);
    expect(rule("published", state("NEW", "2026-09-28"))).toHaveLength(0);
    expect(rule("published", state("OLD", "2026-10-01"))).toHaveLength(0);
  });
});

describe("where the day indexes live", () => {
  const saved = { cache: process.env.RESEARCH_CACHE, index: process.env.RESEARCH_INDEX_CACHE };
  afterEach(() => {
    for (const [key, value] of [["RESEARCH_CACHE", saved.cache], ["RESEARCH_INDEX_CACHE", saved.index]] as const) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  it("stays inside an explicit cache root, so a test or a one-off run is self-contained", async () => {
    const root = await mkdtemp(join(tmpdir(), "index-dir-"));
    delete process.env.RESEARCH_INDEX_CACHE;
    process.env.RESEARCH_CACHE = root;
    expect(indexDir()).toBe(join(root, "index"));
    await rm(root, { recursive: true, force: true });
  });
  it("can be pointed anywhere with RESEARCH_INDEX_CACHE", async () => {
    const dir = await mkdtemp(join(tmpdir(), "index-override-"));
    process.env.RESEARCH_INDEX_CACHE = dir;
    expect(indexDir()).toBe(dir);
    await rm(dir, { recursive: true, force: true });
  });
  it("by default is outside %TEMP% on Windows, where Storage Sense clears old files", () => {
    delete process.env.RESEARCH_CACHE;
    delete process.env.RESEARCH_INDEX_CACHE;
    if (process.platform !== "win32" || !process.env.LOCALAPPDATA) return;
    const dir = indexDir();
    expect(dir.startsWith(process.env.LOCALAPPDATA)).toBe(true);
    expect(dir.toLowerCase().startsWith((process.env.TEMP ?? "\0").toLowerCase())).toBe(false);
  });
});

describe("ensureIndexCache: waiting for a day that is not final yet, and saying why a day failed", () => {
  let cache: string;
  const saved = { cache: process.env.RESEARCH_CACHE, key: process.env.EDINET_API_KEY, gap: process.env.EDINET_MIN_INTERVAL_MS };
  const KEY = "k-1234567890-secret";
  const DAY = "2025-01-06";
  const file = (date: string) => join(cache, "index", `${date}.json`);
  beforeEach(async () => {
    cache = await mkdtemp(join(tmpdir(), "edinet-ensure-test-"));
    await mkdir(join(cache, "index"), { recursive: true });
    process.env.RESEARCH_CACHE = cache;
    process.env.EDINET_API_KEY = KEY;
    process.env.EDINET_MIN_INTERVAL_MS = "0";
  });
  afterEach(async () => {
    vi.unstubAllGlobals();
    for (const [name, value] of [["RESEARCH_CACHE", saved.cache], ["EDINET_API_KEY", saved.key], ["EDINET_MIN_INTERVAL_MS", saved.gap]] as const) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    await rm(cache, { recursive: true, force: true });
  });
  const notFinal = day(DAY, "2025-01-06 00:02");
  const final = day(DAY, "2025-01-07 00:03");
  const serve = (...answers: Array<object | Response>) => {
    let i = 0;
    const mock = vi.fn(async () => {
      const a = answers[Math.min(i++, answers.length - 1)];
      return a instanceof Response ? a.clone() : new Response(JSON.stringify(a), { status: 200 });
    });
    vi.stubGlobal("fetch", mock);
    return mock;
  };

  it("waits for the nightly batch and then resolves a day that was not final when the run started", async () => {
    const fetchMock = serve(notFinal, final);
    const sleep = vi.fn(async () => {});
    const result = await ensureIndexCache(DAY, DAY, { waitForFinalMs: 120_000, pollMs: 60_000, sleep });
    expect(result.unresolved).toEqual([]);
    expect(result.reasons).toEqual([]);
    expect(sleep).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(existsSync(file(DAY))).toBe(true); // the final answer is cached; the not-final one never was
  });

  it("gives up after the allowed waiting and says the day was not final, and when EDINET made the answer", async () => {
    const fetchMock = serve(notFinal);
    const sleep = vi.fn(async () => {});
    const result = await ensureIndexCache(DAY, DAY, { waitForFinalMs: 180_000, pollMs: 60_000, sleep });
    expect(result.unresolved).toEqual([DAY]);
    expect(result.reasons[0]).toMatchObject({ date: DAY, kind: "not-final", retryable: true });
    expect(result.reasons[0].detail).toContain("2025-01-06 00:02");
    expect(sleep).toHaveBeenCalledTimes(3);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(existsSync(file(DAY))).toBe(false);
  });

  it("does not wait unless asked to, so existing callers behave as before", async () => {
    const fetchMock = serve(notFinal);
    const sleep = vi.fn(async () => {});
    const result = await ensureIndexCache(DAY, DAY, { sleep });
    expect(result.unresolved).toEqual([DAY]);
    expect(sleep).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("fails at once, without waiting or asking, when the key was not passed", async () => {
    delete process.env.EDINET_API_KEY;
    const fetchMock = serve(final);
    const sleep = vi.fn(async () => {});
    const result = await ensureIndexCache(DAY, DAY, { waitForFinalMs: 600_000, sleep });
    expect(result.reasons[0]).toMatchObject({ kind: "key-missing", retryable: false });
    expect(sleep).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fails at once when EDINET refuses the key (HTTP 403), without waiting", async () => {
    const fetchMock = serve(new Response("denied", { status: 403 }));
    const sleep = vi.fn(async () => {});
    const result = await ensureIndexCache(DAY, DAY, { waitForFinalMs: 600_000, sleep });
    expect(result.reasons[0]).toMatchObject({ kind: "key-rejected", retryable: false });
    expect(result.reasons[0].detail).toContain("403");
    expect(sleep).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("stops asking after the first refused key and gives every remaining day the same reason", async () => {
    const fetchMock = serve(new Response("denied", { status: 403 }));
    const result = await ensureIndexCache("2025-01-06", "2025-01-08");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(result.unresolved).toEqual(["2025-01-06", "2025-01-07", "2025-01-08"]);
    expect(result.reasons.map((r) => r.kind)).toEqual(["key-rejected", "key-rejected", "key-rejected"]);
  });

  it("reports EDINET's own status and message when it answers something invalid, and does not retry that", async () => {
    serve({ metadata: { status: "401", message: "Access denied" }, results: [] });
    const sleep = vi.fn(async () => {});
    const result = await ensureIndexCache(DAY, DAY, { waitForFinalMs: 600_000, sleep });
    expect(result.reasons[0]).toMatchObject({ kind: "invalid", retryable: false });
    expect(result.reasons[0].detail).toContain("401");
    expect(result.reasons[0].detail).toContain("Access denied");
    expect(sleep).not.toHaveBeenCalled();
  });

  it("names a refused key correctly although EDINET answers it as HTTP 200 with a StatusCode body, and does not wait", async () => {
    serve({ StatusCode: 401, message: "Access denied due to invalid subscription key. Make sure to provide a valid key for an active subscription." });
    const sleep = vi.fn(async () => {});
    const result = await ensureIndexCache(DAY, DAY, { waitForFinalMs: 600_000, sleep });
    expect(result.reasons[0]).toMatchObject({ kind: "key-rejected", retryable: false });
    expect(result.reasons[0].detail).toContain("HTTP 401");
    expect(result.reasons[0].detail).toContain("Access denied due to invalid subscription key");
    expect(sleep).not.toHaveBeenCalled();
  });

  it("never lets the key into a reason, even when EDINET's own message repeats it", async () => {
    serve({ metadata: { status: "400", message: `bad request Subscription-Key=${KEY} and ${KEY}` }, results: [] });
    const result = await ensureIndexCache(DAY, DAY);
    const text = JSON.stringify(result);
    expect(text).not.toContain(KEY);
    expect(result.reasons[0].detail).toContain("***");
  });
});

describe("findAnnualReports: the per-secCode derived index", () => {
  let cache: string;
  const saved = { cache: process.env.RESEARCH_CACHE, key: process.env.EDINET_API_KEY, gap: process.env.EDINET_MIN_INTERVAL_MS };
  const dir = () => join(cache, "index");
  const file = (date: string) => join(dir(), `${date}.json`);
  const derived = () => join(dir(), "annual-reports-by-sec-code.cache");
  const report = (docID: string, secCode = "12340", docTypeCode = "120", submitDateTime = "2025-06-25 15:00") => ({
    docID, secCode, docTypeCode, submitDateTime, filerName: "テスト株式会社", edinetCode: "E00001", periodStart: "2024-04-01", periodEnd: "2025-03-31", docDescription: "有価証券報告書",
  });
  const rows = [report("S100AAAA"), report("S100OTHR", "99990"), report("S100QQQQ", "12340", "140"), { ...report("S100CORR", "12340", "130", "2025-06-26 09:00"), parentDocID: "S100AAAA" }];
  const noFetch = () => {
    const mock = vi.fn(async () => {
      throw new Error("must not fetch");
    });
    vi.stubGlobal("fetch", mock);
    return mock;
  };
  beforeEach(async () => {
    cache = await mkdtemp(join(tmpdir(), "edinet-annual-test-"));
    await mkdir(dir(), { recursive: true });
    process.env.RESEARCH_CACHE = cache;
    process.env.EDINET_API_KEY = "test-key";
    process.env.EDINET_MIN_INTERVAL_MS = "0";
    await writeFile(file("2025-06-25"), JSON.stringify(day("2025-06-25", "2025-06-26 00:03", rows)));
    await writeFile(file("2025-06-26"), JSON.stringify(day("2025-06-26", "2025-06-27 00:03", [])));
  });
  afterEach(async () => {
    vi.unstubAllGlobals();
    for (const [name, value] of [["RESEARCH_CACHE", saved.cache], ["EDINET_API_KEY", saved.key], ["EDINET_MIN_INTERVAL_MS", saved.gap]] as const) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    await rm(cache, { recursive: true, force: true });
  });
  // The expected answer, written out as the reader before the derived index produced it.
  const expected = [
    { docID: "S100CORR", parentDocID: "S100AAAA", docTypeCode: "130", filerName: "テスト株式会社", secCode: "12340", edinetCode: "E00001", periodStart: "2024-04-01", periodEnd: "2025-03-31", submitDateTime: "2025-06-26 09:00", docDescription: "有価証券報告書" },
    { docID: "S100AAAA", parentDocID: null, docTypeCode: "120", filerName: "テスト株式会社", secCode: "12340", edinetCode: "E00001", periodStart: "2024-04-01", periodEnd: "2025-03-31", submitDateTime: "2025-06-25 15:00", docDescription: "有価証券報告書" },
  ];

  it("builds the derived index on the first call, answers exactly as before, and writes it atomically under a non-.json name", async () => {
    noFetch();
    expect(await findAnnualReports("1234", "2025-06-25", "2025-06-26")).toEqual(expected);
    const stored = JSON.parse(readFileSync(derived(), "utf8"));
    expect(Object.keys(stored.manifest).sort()).toEqual(["2025-06-25", "2025-06-26"]);
    expect(Object.keys(stored.bySecCode).sort()).toEqual(["12340", "99990"]); // 120/130 rows only
    expect((await readdir(dir())).filter((f) => f.includes(".tmp"))).toEqual([]);
    expect((await readdir(dir())).filter((f) => f.endsWith(".json")).sort()).toEqual(["2025-06-25.json", "2025-06-26.json"]);
    expect(await findAnnualReports("9999", "2025-06-25", "2025-06-26")).toEqual([expect.objectContaining({ docID: "S100OTHR" })]);
  });

  it("does not read a day file again while its size and mtime are unchanged", async () => {
    noFetch();
    // A whole-second mtime, so setting it again below restores it exactly (a Date carries no sub-millisecond part).
    const pinned = new Date("2025-06-26T00:10:00Z");
    await utimes(file("2025-06-25"), pinned, pinned);
    await findAnnualReports("1234", "2025-06-25", "2025-06-26");
    // Same length, same mtime, different content: only a re-read would see it.
    const size = statSync(file("2025-06-25")).size;
    await writeFile(file("2025-06-25"), readFileSync(file("2025-06-25"), "utf8").replace("S100AAAA", "S100ZZZZ"));
    await utimes(file("2025-06-25"), pinned, pinned);
    expect(statSync(file("2025-06-25")).size).toBe(size);
    expect((await findAnnualReports("1234", "2025-06-25", "2025-06-26")).map((r) => r.docID)).toEqual(["S100CORR", "S100AAAA"]);
  });

  it("re-reads only a day whose file changed, and a day that is new", async () => {
    noFetch();
    await findAnnualReports("1234", "2025-06-25", "2025-06-26");
    await writeFile(file("2025-06-25"), JSON.stringify(day("2025-06-25", "2025-06-26 00:03", [report("S100NEW1")])));
    await utimes(file("2025-06-25"), new Date(), new Date(Date.now() + 5_000));
    await writeFile(file("2025-06-27"), JSON.stringify(day("2025-06-27", "2025-06-28 00:03", [report("S100NEW2", "12340", "120", "2025-06-27 10:00")])));
    expect((await findAnnualReports("1234", "2025-06-25", "2025-06-27")).map((r) => r.docID)).toEqual(["S100NEW2", "S100NEW1"]);
    const stored = JSON.parse(readFileSync(derived(), "utf8"));
    expect(Object.keys(stored.bySecCode["12340"]).sort()).toEqual(["2025-06-25", "2025-06-27"]);
  });

  it("never fixes a not-final day or a future day in place: they are read directly every time", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(day("2025-06-27", "2025-06-27 11:57", [report("S100EARL", "12340", "120", "2025-06-27 10:00")])), { status: 200 })));
    expect((await findAnnualReports("1234", "2025-06-25", "2025-06-27")).map((r) => r.docID)).toEqual(["S100EARL", "S100CORR", "S100AAAA"]);
    expect(existsSync(file("2025-06-27"))).toBe(false);
    expect(await findAnnualReports("1234", "2099-01-01", "2099-01-02")).toEqual([]);
    const stored = JSON.parse(readFileSync(derived(), "utf8"));
    expect(stored.manifest).not.toHaveProperty("2025-06-27");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(day("2025-06-27", "2025-06-28 00:03", [report("S100EARL", "12340", "120", "2025-06-27 10:00"), report("S100LATE", "12340", "120", "2025-06-27 18:00")])), { status: 200 })));
    expect((await findAnnualReports("1234", "2025-06-27", "2025-06-27")).map((r) => r.docID)).toEqual(["S100LATE", "S100EARL"]);
    expect(JSON.parse(readFileSync(derived(), "utf8")).manifest).toHaveProperty("2025-06-27");
  });

  it("throws away a corrupt derived index and rebuilds it from the day files", async () => {
    noFetch();
    await findAnnualReports("1234", "2025-06-25", "2025-06-26");
    await writeFile(derived(), "{ truncated");
    expect(await findAnnualReports("1234", "2025-06-25", "2025-06-26")).toEqual(expected);
    expect(JSON.parse(readFileSync(derived(), "utf8")).manifest).toHaveProperty("2025-06-25");
    await writeFile(derived(), JSON.stringify({ version: 1, manifest: { "2025-06-25": { size: "x" } }, bySecCode: {} }));
    expect(await findAnnualReports("1234", "2025-06-25", "2025-06-26")).toEqual(expected);
  });
});

describe("classifyIndexFailure and scrubSecrets", () => {
  const saved = process.env.EDINET_API_KEY;
  afterEach(() => {
    if (saved === undefined) delete process.env.EDINET_API_KEY;
    else process.env.EDINET_API_KEY = saved;
  });

  it("separates what waiting can fix from what it cannot", () => {
    expect(classifyIndexFailure({ httpStatus: 503, message: "HTTP 503" })).toMatchObject({ kind: "server-error", retryable: true });
    expect(classifyIndexFailure({ httpStatus: 429, message: "HTTP 429" })).toMatchObject({ kind: "rate-limited", retryable: true });
    expect(classifyIndexFailure({ networkCode: "ECONNRESET", message: "fetch failed" })).toMatchObject({ kind: "network", retryable: true });
    expect(classifyIndexFailure({ httpStatus: 401, message: "HTTP 401" })).toMatchObject({ kind: "key-rejected", retryable: false });
    expect(classifyIndexFailure({ httpStatus: 400, message: "HTTP 400" })).toMatchObject({ kind: "http", retryable: false });
    expect(classifyIndexFailure(new Error("EDINET_API_KEY is not set (put it in .env.local)"))).toMatchObject({ kind: "key-missing", retryable: false });
    expect(classifyIndexFailure(new Error("something unexpected"))).toMatchObject({ kind: "other", retryable: false });
  });

  it("takes the key and any Subscription-Key value out of text, and leaves other text alone", () => {
    process.env.EDINET_API_KEY = "abcdef-123456";
    expect(scrubSecrets("GET /x?date=2026-01-01&Subscription-Key=abcdef-123456 failed")).toBe("GET /x?date=2026-01-01&Subscription-Key=*** failed");
    expect(scrubSecrets("raw abcdef-123456 here")).toBe("raw *** here");
    expect(scrubSecrets("Subscription-Key=otherkey&x=1")).toBe("Subscription-Key=***&x=1");
    expect(scrubSecrets("nothing to hide")).toBe("nothing to hide");
  });
});
