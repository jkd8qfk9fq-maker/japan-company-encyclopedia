import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The daily refresh workflow: a read-only `detect` job, and a `propose` job that applies the verified updates on a
 * branch and opens a pull request (JCE-024), which merges itself when every check passed (JCE-448, operator's
 * instruction: no person and no AI between a filing and the site). These checks pin what keeps that safe: the detect job
 * stays read-only; nothing is pushed to main; there is one way to merge, after the gate and every test; changes outside
 * the data a job may write are refused; and the operator can turn merging off.
 * (A static read of the file — there is no YAML parser to depend on.)
 */

const text = readFileSync(join(process.cwd(), ".github/workflows/refresh-financials.yml"), "utf8");
const code = text.split("\n").filter((l) => !l.trim().startsWith("#"));
const body = code.join("\n");
const detect = body.slice(body.indexOf("\n  detect:"), body.indexOf("\n  propose:"));
const propose = body.slice(body.indexOf("\n  propose:"), body.indexOf("\n  backfill:"));
/** One job of the file, from its name to the next one. */
const job = (name: string) => new RegExp(`\\n  ${name}:\\n(?:(?!  [a-z-]+:\\n).*\\n?)*`).exec(body.slice(body.indexOf("\njobs:")))?.[0] ?? "";
const granted = (text: string) => text.match(/\n    permissions:\n((?:[ ]{6}\S.*\n)+)/)?.[1].trim().split("\n").map((l) => l.trim());
const script = (name: string) => readFileSync(join(process.cwd(), "scripts/pipeline", name), "utf8").split("\n").filter((l) => !l.startsWith("#")).join("\n");

describe("refresh-financials workflow", () => {
  it("runs daily at 07:00 JST (22:00 UTC) and can be started by hand", () => {
    expect(body).toMatch(/schedule:\s*\n\s*-\s*cron:\s*"0 22 \* \* \*"/);
    expect(body).toContain("workflow_dispatch:");
  });

  it("is read-only by default; a job raises its permissions to exactly what its work needs", () => {
    const top = body.match(/^permissions:\n((?:[ ]+\S.*\n)+)/m)?.[1];
    expect(top?.trim()).toBe("contents: read");
    expect(detect).not.toMatch(/permissions:/);
    expect(detect).not.toMatch(/:\s*write\b/);
    // actions: write starts the deploy, which a merge made with a workflow's token does not (JCE-448).
    for (const name of ["propose", "indicators", "layers"]) expect(granted(job(name)), name).toEqual(["contents: write", "pull-requests: write", "actions: write"]);
    expect(granted(job("lanes"))).toEqual(["contents: read", "actions: write"]);
    expect(granted(job("watch"))).toBeUndefined();
  });

  it("detects without writing: no --apply, no git, no credentials kept, and checks that src/data did not change", () => {
    expect(detect).not.toContain("--apply");
    expect(detect).not.toMatch(/\bgit\s+(commit|push|add|config|switch|checkout)\b/);
    expect(detect).not.toMatch(/gh\s+(pr|issue|api|release)\b/);
    expect(detect).toContain("persist-credentials: false");
    expect(detect).toMatch(/Check that the committed data did not change\n\s+if: always\(\)/);
    expect(detect).toContain("src/data changed during a detection-only run");
  });

  it("covers every tier, and writes a report and a summary without swallowing the exit code", () => {
    expect(detect).toContain("scripts/pipeline/refresh-financials.mjs --all --tier all --report out/refresh-report.json --summary out/summary.md");
    expect(detect).toContain('--rehearse "$REHEARSE_ID"');
    expect(detect).not.toMatch(/refresh-financials\.mjs[^\n]*(\|\|\s*true|;\s*true)/);
    expect(body).not.toContain("continue-on-error");
    expect(body).toContain("GITHUB_STEP_SUMMARY");
    expect(body).toContain("actions/upload-artifact@v4");
  });

  it("proposes only when something was found, on the schedule or when asked", () => {
    expect(propose).toContain("needs: detect");
    expect(propose).toMatch(/if: \$\{\{ !cancelled\(\) && needs\.detect\.outputs\.candidates != '0' && needs\.detect\.outputs\.candidates != '' && \(github\.event_name == 'schedule' \|\| inputs\.propose\) \}\}/);
  });

  it("does not let one failed company hold back the rest, and still reports the failure", () => {
    expect(detect).toMatch(/set \+e\n\s+node scripts\/pipeline\/refresh-financials\.mjs --all --tier all[^\n]*\n\s+echo "exit=\$\?" >> "\$GITHUB_OUTPUT"/);
    // Red only for what the last recorded run did not have (JCE-448); everything held stays in the summary.
    expect(detect).toMatch(/- name: Report new problems\n\s+if: always\(\) && steps\.detect\.outputs\.exit != ''\n\s+shell: bash\n/);
    expect(detect).toContain("node scripts/pipeline/new-problems.mjs --reports out;");
    expect(propose).toContain('node scripts/pipeline/new-problems.mjs --reports out --not "$GITHUB_RUN_ID";');
  });

  it("verifies the whole repository and refuses any change outside the data before it proposes", () => {
    const apply = propose.indexOf("--apply");
    const verify = propose.indexOf("npx vitest run tests/data-integrity.test.ts");
    const tsc = propose.indexOf("npx tsc --noEmit");
    const fence = propose.indexOf("changes outside the allowed data");
    const pr = propose.indexOf("gh pr create");
    expect(apply).toBeGreaterThan(-1);
    for (const step of [verify, tsc, fence]) {
      expect(step).toBeGreaterThan(apply);
      expect(step).toBeLessThan(pr);
    }
    expect(propose).toContain("src/data/companies/[a-z0-9-]+\\.json|src/data/revisions/[a-z0-9-]+\\.json|pipeline/amendments-index\\.json");
  });

  it("pushes a branch and opens a pull request — never main, never an approval", () => {
    expect(propose).toMatch(/git push origin "HEAD:refs\/heads\/\$\{branch\}"/);
    expect(propose).toMatch(/branch="auto\/financials-/);
    expect(body).not.toMatch(/git push[^\n]*\bmain\b/);
    expect(body).not.toMatch(/gh pr review/);
    expect(propose).toContain("gh pr create --base main");
  });

  it("merges in one way only: after the gate, after every test, the very commit that was tested — and the operator can stop it (JCE-448)", () => {
    expect(body).not.toContain("gh pr merge");
    const merge = script("merge-verified.sh");
    // the job's EDINET keys and cache must not reach the tests: 20 of them then read the real cache (JCE-450)
    expect(merge).toMatch(/env -u EDINET_API_KEY -u EDINETDB_API_KEY -u RESEARCH_CACHE -u RESEARCH_INDEX_CACHE .*vitest run/);
    expect(merge.match(/gh pr merge/g)).toHaveLength(1);
    expect(merge).toContain("set -euo pipefail");
    const at = merge.indexOf("gh pr merge");
    for (const before of ['if [ "${AUTO_MERGE:-}" = "0" ]; then', "npx tsc --noEmit", "npx vitest run --maxWorkers=2\n"]) {
      expect(merge.indexOf(before), before).toBeGreaterThan(-1);
      expect(merge.indexOf(before), before).toBeLessThan(at);
    }
    expect(merge).toContain('--match-head-commit "$(git rev-parse HEAD)"');
    // The merge never bypasses review rules: no admin override.
    expect(merge).not.toContain("--admin");
    expect(merge.indexOf("gh workflow run deploy-static.yml --ref main")).toBeGreaterThan(at);

    // The financial figures reach it only when the gate's verdict for this pull request is yes.
    expect(propose.match(/merge-verified\.sh/g)).toHaveLength(1);
    const step = propose.slice(propose.lastIndexOf("- name:", propose.indexOf("merge-verified.sh")), propose.indexOf("merge-verified.sh"));
    expect(step).toContain("if: steps.pr.outputs.url != ''");
    expect(step).toContain("AUTO_MERGE: ${{ vars.AUTO_MERGE_FINANCIALS }}");
    expect(step).toContain('require("./out/gate.json").eligible === true');
    // The verdict is computed for every pull request and written into its body before it is opened.
    expect(propose.indexOf("node scripts/pipeline/auto-merge-gate.mjs --base HEAD~1 --reports out --json out/gate.json")).toBeGreaterThan(-1);
    expect(propose.indexOf("cat out/gate.md; } >> out/summary.md")).toBeLessThan(propose.indexOf("gh pr create"));
  });

  it("publishes any other layer only through propose-data.sh: allowed paths, no layer that shrank, then the same merge", () => {
    const script_ = script("propose-data.sh");
    const order = ["changes outside the allowed data", "layer-guard.mjs", 'git push origin "HEAD:refs/heads/${branch}"', "gh pr create --base main", "merge-verified.sh"].map((t) => script_.indexOf(t));
    expect(order).not.toContain(-1);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(script_).toContain("set -euo pipefail");
    expect(script_).not.toMatch(/git push[^\n]*\bmain\b/);
    for (const name of ["indicators", "layers"]) {
      expect(job(name), name).toContain("bash scripts/pipeline/propose-data.sh");
      expect(job(name), name).not.toMatch(/git (push|commit)/);
      expect(job(name), name).toContain("AUTO_MERGE: ${{ vars.AUTO_MERGE_FINANCIALS }}");
    }
  });

  it("rebuilds the layers from other EDINET documents after propose, so EDINET is never asked twice at once", () => {
    const layers = job("layers");
    expect(layers).toContain("needs: [detect, propose]");
    expect(layers).toContain("if: ${{ !cancelled() && (github.event_name == 'schedule' || inputs.refresh_layers != '') }}");
    expect(layers).toContain("- name: Report the layers that failed");
    expect(job("lanes")).toContain("if: github.event_name == 'schedule'");
    expect(job("watch")).toContain("node scripts/pipeline/automation-audit.mjs");
  });

  it("audits new 訂正有価証券報告書 daily, report only — reading each company's filing from its entry", () => {
    const audit = "node scripts/pipeline/amendment-audit.mjs --refresh --from-entries --report out/amendment-report.json --summary out/amendment-summary.md";
    expect(detect).toContain(audit);
    expect(propose).toContain(audit);
    // The single-company apply-amendment.mjs is run by a person, one company at a time — never by the workflow.
    expect(body).not.toMatch(/apply-amendment\.mjs/);
    expect(detect).toContain("cat out/amendment-summary.md >> \"$GITHUB_STEP_SUMMARY\"");
    expect(propose.indexOf("cat out/amendment-summary.md; } >> out/summary.md")).toBeLessThan(propose.indexOf("gh pr create"));
    expect(propose).toContain('steps.audit.outputs.exit }}" != "0"');
  });

  it("applies only the corrections the fixed rule decides (JCE-106), in propose, before the verification, and surfaces what it held", () => {
    const auto = "node scripts/pipeline/apply-amendments-auto.mjs --apply --limit 20 --report out/amendment-auto-report.json --summary out/amendment-auto-summary.md";
    expect(detect).not.toContain("apply-amendments-auto");
    expect(propose).toMatch(/- name: Apply corrections the rule can decide \(JCE-106\)\n\s+id: amendapply\n/);
    const step = propose.indexOf(auto);
    expect(step).toBeGreaterThan(propose.indexOf("amendment-audit.mjs"));
    expect(step).toBeLessThan(propose.indexOf("npx vitest run tests/data-integrity.test.ts"));
    expect(propose.indexOf("cat out/amendment-auto-summary.md; } >> out/summary.md")).toBeLessThan(propose.indexOf("gh pr create"));
  });

  it("refreshes the indicator snapshots weekly or by hand (JCE-121) — no secret", () => {
    const indicators = job("indicators");
    expect(body.indexOf("\n  indicators:")).toBeGreaterThan(body.indexOf("\n  backfill:"));
    expect(body).toMatch(/\n      refresh_indicators:\n[^\n]*\n\s+required: false\n\s+type: boolean\n\s+default: false\n/);
    expect(indicators).toContain("if: github.event_name == 'schedule' || inputs.refresh_indicators");
    expect(indicators).toContain("GH_TOKEN: ${{ github.token }}");
    expect(indicators).not.toMatch(/secrets\./);
    expect(indicators.indexOf("validate-indicator-update.py")).toBeLessThan(indicators.indexOf("propose-data.sh"));
  });

  it("records the run in the repository, with the pull request", () => {
    expect(propose).toContain('cp out/refresh-report.json "pipeline/runs/financials-');
    // ...and the reports the auto-merge gate reads, so its verdict can be re-checked from the repository (JCE-058).
    expect(propose).toContain('for r in interim quarterly amendment amendment-auto; do');
    expect(propose).toContain("git add src/data pipeline/amendments-index.json pipeline/runs");
  });

  it("uses two secrets — EDINET_API_KEY, and EDINETDB_API_KEY for 決算短信 Q1/Q3 (JCE-049) — and never writes a key into the file", () => {
    const secrets = [...body.matchAll(/secrets\.([A-Za-z0-9_]+)/g)].map((m) => m[1]);
    expect([...new Set(secrets)]).toEqual(["EDINET_API_KEY", "EDINETDB_API_KEY"]);
    expect(body).not.toMatch(/EDINET_API_KEY:\s*(?!\$\{\{)\S/);
    expect(body).not.toMatch(/EDINETDB_API_KEY:\s*(?!\$\{\{)\S/);
    expect(body).not.toMatch(/Subscription-Key=/);
  });

  it("pins every action to a version, and passes manual inputs through the environment only", () => {
    const uses = code.filter((l) => l.trim().startsWith("- uses:") || l.trim().startsWith("uses:"));
    expect(uses.length).toBeGreaterThan(0);
    for (const l of uses) expect(l, l).toMatch(/@v\d+/);
    const inputLines = code.filter((l) => l.includes("${{ inputs."));
    expect(inputLines.map((l) => l.trim().split(":")[0])).toEqual(["REHEARSE_ID", "LIMIT", "TIER", "PROBE", "CFX", "SEGP", "Q3", "STMT", "DUMP", "VOTES", "LARGE_HOLDINGS", "LARGE_HOLDINGS_PREVIOUS", "DUMP_PREVIOUS", "PREPARE_NEW", "LIMIT", "LAYERS"]);
  });

  it("keeps everything it downloads outside src/ and pipeline/", () => {
    expect(body).toContain("RESEARCH_CACHE: ${{ github.workspace }}/.cache/edinet");
    expect(body).toContain("RESEARCH_INDEX_CACHE: ${{ github.workspace }}/.cache/edinet/index");
    for (const p of body.match(/path:\s*(\S+)/g) ?? []) expect(["path: .cache/edinet", "path: out/", "path: out/dump", "path: out/dump-previous"]).toContain(p);
  });
});
