import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// queue-prep.py (JCE-271): front-stage reconciliation of the EDINET new-filings
// queue. It classifies only — never approves, publishes, or writes src/data.
function runPrep(rows: object[], entries: Record<string, object>, runs: object[] = [], amendIndex = "") {
  const root = mkdtempSync(join(tmpdir(), "queue-prep-"));
  const repo = join(root, "repo");
  mkdirSync(join(repo, "src/data/companies"), { recursive: true });
  mkdirSync(join(repo, "pipeline/runs"), { recursive: true });
  for (const [id, entry] of Object.entries(entries)) {
    writeFileSync(join(repo, "src/data/companies", `${id}.json`), JSON.stringify(entry));
  }
  runs.forEach((run, i) =>
    writeFileSync(join(repo, "pipeline/runs", `financials-2026-12-0${i + 1}.json`), JSON.stringify(run)),
  );
  if (amendIndex) writeFileSync(join(repo, "pipeline/amendments-index.json"), amendIndex);
  const queue = join(root, "queue.jsonl");
  writeFileSync(queue, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
  const out = join(root, "out");
  const stdout = execFileSync(
    "python3",
    ["scripts/pipeline/queue-prep.py", "--queue", queue, "--repo", repo, "--out", out],
    { encoding: "utf8" },
  );
  const candidates = readFileSync(join(out, "candidates.jsonl"), "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
  const holds = readFileSync(join(out, "holds.jsonl"), "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l));
  return { summary: JSON.parse(stdout), candidates, holds };
}

const entry = (docId: string) => ({
  status: { state: "published" },
  sources: [{ docId }],
  financials: [{ periodEnd: "2026-03-31", revenue: 100, profit: 10, netIncome: 7, totalAssets: 500, netAssets: 200, employees: 42 }],
});

describe("queue-prep", () => {
  it("marks a reflected update ready-for-review and copies only entry figures", () => {
    const { summary, candidates } = runPrep(
      [{ kind: "update-candidate", companyId: "acme", docID: "S100AAAA", periodEnd: "2026-03-31", submitDateTime: "2026-06-01" }],
      { acme: entry("S100AAAA") },
    );
    expect(summary.byPrepStatus).toEqual({ "ready-for-review": 1 });
    expect(summary.companiesReadyForReviewBatch).toBe(1);
    expect(candidates[0].candidateDiff.figuresFromEntry.revenue).toBe(100);
  });

  it("holds a lane-held update with a mechanical reason class and blocks the batch", () => {
    const { summary, holds } = runPrep(
      [{ kind: "update-candidate", companyId: "acme", docID: "S100BBBB", periodEnd: "2026-03-31", submitDateTime: "2026-06-01" }],
      { acme: entry("S100OLD0") },
      [{ date: "2026-12-01", outcomes: [{ id: "acme", result: "held", detail: "変則決算のため保留", newFiling: { docID: "S100BBBB" } }] }],
    );
    expect(holds[0].reasonClass).toBe("irregular-period");
    expect(summary.companiesBlocked).toBe(1);
  });

  it("classifies amendments: indexed -> dryrun, superseded -> grouped, new company -> intake prep", () => {
    const { summary } = runPrep(
      [
        { kind: "amendment-after-publish", companyId: "acme", docID: "S100CCCC", baseDocID: "S100BASE", submitDateTime: "2026-06-01" },
        { kind: "amendment-after-publish", companyId: "acme", docID: "S100DDDD", baseDocID: "S100BASE", submitDateTime: "2026-06-02" },
        { kind: "new-company", companyId: null, secCode: "9999", docID: "S100EEEE", submitDateTime: "2026-06-03" },
      ],
      { acme: entry("S100BASE") },
      [],
      JSON.stringify({ docs: ["S100DDDD"] }),
    );
    expect(summary.byPrepStatus).toEqual({
      "grouped-chain": 1,
      "ready-for-auto-dryrun": 1,
      "ready-for-intake-prep": 1,
    });
    // dryrun/intake are not review-ready: the batch stays unfulfilled.
    expect(summary.companiesReadyForReviewBatch).toBe(0);
  });
});
