import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { documentsOn, downloadDocument, isBusyAnswer } from "../scripts/research/edinet.mjs";

/** JCE-453: EDINET's 「too many requests」 comes as a 200, and one refused layer does not hold back the others. */

const BUSY = '{"statusCode":"429","message":"Too many requests"}';
let dir = "";
beforeEach(() => { dir = mkdtempSync(join(tmpdir(), "busy-")); });
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); rmSync(dir, { recursive: true, force: true }); });

describe("a busy EDINET", () => {
  it("is told from a document and from a form EDINET does not have", () => {
    expect(isBusyAnswer(Buffer.from(BUSY))).toBe(true);
    expect(isBusyAnswer(Buffer.from('{"metadata":{"status":"404"}}'))).toBe(false);
    expect(isBusyAnswer(Buffer.from("PK\u0003\u0004"))).toBe(false);
  });

  it("is waited out, also when an earlier run kept the answer as the document", async () => {
    vi.stubEnv("RESEARCH_CACHE", dir);
    vi.stubEnv("EDINET_API_KEY", "test-key");
    vi.stubEnv("EDINET_BUSY_WAIT_MS", "0");
    vi.stubEnv("EDINET_MIN_INTERVAL_MS", "0");
    mkdirSync(join(dir, "documents"));
    writeFileSync(join(dir, "documents/S100TEST-1.zip"), BUSY);
    const answers = [BUSY, "PK-the-document"];
    const fetched = vi.fn(async () => new Response(answers.shift()));
    vi.stubGlobal("fetch", fetched);
    expect(readFileSync((await downloadDocument("S100TEST", 1)) as string, "utf8")).toBe("PK-the-document");
    expect(fetched).toHaveBeenCalledTimes(2);
  });

  // JCE-458: a walk over five years of day indexes stopped for good on one busy answer.
  it("is waited out for a day index as well, and a day that stays busy is an error, never an empty day", async () => {
    vi.stubEnv("RESEARCH_CACHE", dir);
    vi.stubEnv("EDINET_API_KEY", "test-key");
    vi.stubEnv("EDINET_BUSY_WAIT_MS", "0");
    vi.stubEnv("EDINET_MIN_INTERVAL_MS", "0");
    const day = JSON.stringify({ metadata: { status: "200", parameter: { date: "2021-06-28" }, resultset: { count: 1 }, processDateTime: "2021-06-29 00:03" }, results: [{ docID: "S100TEST" }] });
    const answers = [BUSY, BUSY, day];
    vi.stubGlobal("fetch", vi.fn(async () => new Response(answers.shift())));
    expect((await documentsOn("2021-06-28")).results).toHaveLength(1);
    vi.stubGlobal("fetch", vi.fn(async () => new Response(BUSY)));
    await expect(documentsOn("2021-06-29")).rejects.toThrow(/2021-06-29/);
  });
});

describe("layer-guard --restore", () => {
  it("puts back the layer that lost companies and leaves the others updated", () => {
    const git = (...a: string[]) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...a], { cwd: dir });
    const layer = (n: number, mark: string) => JSON.stringify({ mark, companies: Object.fromEntries(Array.from({ length: n }, (_, i) => [`c${i}`, 1])) });
    const at = (f: string) => join(dir, "src/data", f);
    mkdirSync(join(dir, "src/data"), { recursive: true });
    writeFileSync(at("meeting-votes-0.json"), layer(100, "old"));
    writeFileSync(at("disclosures.json"), layer(100, "old"));
    git("init", "-q"); git("add", "."); git("commit", "-qm", "x");
    writeFileSync(at("meeting-votes-0.json"), layer(50, "new"));
    writeFileSync(at("meeting-votes-1.json"), layer(10, "new"));
    writeFileSync(at("disclosures.json"), layer(101, "new"));
    let status = 0;
    try { execFileSync(process.execPath, [resolve("scripts/pipeline/layer-guard.mjs"), "--restore"], { cwd: dir, stdio: "pipe" }); } catch (e) { status = (e as { status: number }).status; }
    expect(status).toBe(3);
    expect(JSON.parse(readFileSync(at("meeting-votes-0.json"), "utf8")).mark).toBe("old");
    expect(existsSync(at("meeting-votes-1.json"))).toBe(false);
    expect(JSON.parse(readFileSync(at("disclosures.json"), "utf8")).mark).toBe("new");
  });
});
