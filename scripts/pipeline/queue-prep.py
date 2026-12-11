#!/usr/bin/env python3
"""Queue prep automation (front stage only) for the EDINET new-filings queue.

Deterministic, offline, read-only with respect to production data:
  inputs : new-filings-queue.jsonl (watcher), repo src/data/companies/*.json,
           pipeline/runs/financials-*.json (refresh-financials lane records),
           pipeline/amendments-index.json (amendment-audit index)
  outputs: candidates.jsonl / holds.jsonl / summary.json / summary.md in --out

It never writes src/data, never approves/publishes, never calls EDINET, and
never invents a figure: the only numbers emitted are copied from the entry's
already-verified financials rows. Extraction/verification itself stays with
the existing lanes (refresh-financials, apply-amendments-auto, intake);
this script reconciles the queue against those lanes' results and classifies
every row so a review batch can be assembled only when all companies are ready
(operator rule: no approval/publish batch until every company is at review).

Classification (prepStatus):
  ready-for-review        figures already reflect the new filing (entry period
                          >= queue period AND new docID cited); next step is
                          the explanation diff plan (diff-filings/start-update,
                          plan only) — no figure work remains.
  ready-for-auto-dryrun   amendment is in the amendments index and not yet
                          cited; apply-amendments-auto dry-run decides
                          record-only / apply / hold under its own gates.
  grouped-chain           earlier amendment in a chain that a later amendment
                          for the same company+base supersedes; the lane works
                          per company on the filing of record, so this row is
                          not a separate candidate.
  pending-lane            too new for the latest lane record / index; the next
                          daily lane run decides. Not a hold.
  ready-for-intake-prep   new company; intake/register-figures can prepare a
                          figures-only candidate, but registration itself is
                          the publish-adjacent step and stays gated.
  hold                    a lane already decided held/failed, or state cannot
                          be determined; reasonClass says why, mechanically.
"""
import argparse, collections, json, pathlib, re, sys

HOLD_PATTERNS = [
    ("restatement", r"別の値になっている|遡及修正"),
    ("irregular-period", r"変則決算"),
    ("accounting-standard-mix", r"会計基準が年度の途中"),
    ("basis-note-needed", r"連結範囲|revenueBasis|basis の要否"),
    ("verify-label-mismatch", r"ラベル「|不一致 \d+ 件"),
    ("extractor-no-element", r"no revenue element|証拠パックを作れない"),
    ("schema-integrity", r"validate-file|checkIndustry|検査に通らない"),
]

def classify_hold(detail):
    classes = [name for name, pat in HOLD_PATTERNS if re.search(pat, detail or "")]
    return classes or ["other-lane-failure"]

def cited_docs(entry):
    docs = set()
    for s in entry.get("sources") or []:
        if s.get("docId"):
            docs.add(s["docId"])
        docs.update(re.findall(r"S100[0-9A-Z]+", s.get("url") or ""))
    return docs

def latest_outcomes(runs_dir):
    """companyId -> (runDate, outcome) from the newest financials run naming it."""
    best = {}
    for p in sorted(pathlib.Path(runs_dir).glob("financials-*.json")):
        try:
            d = json.loads(p.read_text())
        except Exception:
            continue
        for o in d.get("outcomes") or []:
            if o.get("id"):
                best[o["id"]] = (d.get("date"), o)
    return best

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--queue", required=True)
    ap.add_argument("--repo", required=True, help="repo checkout (read-only)")
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    repo = pathlib.Path(args.repo)
    out = pathlib.Path(args.out); out.mkdir(parents=True, exist_ok=True)
    rows = [json.loads(l) for l in pathlib.Path(args.queue).read_text().splitlines() if l.strip()]
    outcomes = latest_outcomes(repo / "pipeline/runs")
    amend_index = ""
    idx_path = repo / "pipeline/amendments-index.json"
    if idx_path.exists():
        amend_index = idx_path.read_text()
    # amendment chains: same company + base, keep only the latest submitDateTime
    chains = collections.defaultdict(list)
    for r in rows:
        if r["kind"].startswith("amendment"):
            chains[(r["companyId"], r.get("baseDocID"))].append(r)
    superseded = set()
    for members in chains.values():
        if len(members) > 1:
            members.sort(key=lambda r: r["submitDateTime"])
            superseded.update(m["docID"] for m in members[:-1])

    results = []
    for r in rows:
        cid = r.get("companyId")
        entry = None
        if cid:
            p = repo / "src/data/companies" / f"{cid}.json"
            if p.exists():
                entry = json.loads(p.read_text())
        rec = {k: r.get(k) for k in ("kind", "companyId", "secCode", "filerName",
               "docID", "baseDocID", "periodEnd", "submitDateTime")}
        rec["entryState"] = (entry.get("status") or {}).get("state") if entry else None
        kind = r["kind"]
        if kind == "new-company":
            rec.update(prepStatus="ready-for-intake-prep", lane="intake+register-figures",
                       nextAction="intake dry-run でid候補と証拠パック要否を確認（登録はしない）",
                       reasonClass="new-listing")
        elif kind == "needs-operator-review":
            if entry:
                rec.update(prepStatus="hold", lane="operator-review",
                           reasonClass="stale-queue-state",
                           nextAction="エントリーは存在する（状態判定不能は解消済み）。キュー行の掃除可否を人が確認")
            else:
                rec.update(prepStatus="hold", lane="operator-review",
                           reasonClass="entry-missing",
                           nextAction="エントリー不在。未登録かid変更かを人が確認")
        elif kind.startswith("amendment"):
            if entry and r["docID"] in cited_docs(entry):
                rec.update(prepStatus="ready-for-review", lane="apply-amendments-auto",
                           reasonClass="amendment-already-cited",
                           nextAction="訂正は出典に反映済み。レビュー対象として数える")
            elif r["docID"] in superseded:
                rec.update(prepStatus="grouped-chain", lane="apply-amendments-auto",
                           reasonClass="superseded-in-chain",
                           nextAction="同一チェーンの後続訂正と一体で処理（有効文書単位）")
            elif r["docID"] in amend_index:
                rec.update(prepStatus="ready-for-auto-dryrun", lane="apply-amendments-auto",
                           reasonClass="in-amendments-index",
                           nextAction="apply-amendments-auto <id>（dry-run）で record-only/apply/hold を判定")
            else:
                rec.update(prepStatus="pending-lane", lane="amendment-audit --refresh",
                           reasonClass="not-yet-indexed",
                           nextAction="次回 amendment-audit --refresh で索引入りを待つ")
        elif kind == "update-candidate":
            fins = (entry or {}).get("financials") or []
            max_pe = max([f.get("periodEnd") or "" for f in fins], default="")
            rec["entryMaxPeriodEnd"] = max_pe or None
            if entry and max_pe >= (r["periodEnd"] or "") and r["docID"] in cited_docs(entry):
                latest = max(fins, key=lambda f: f.get("periodEnd") or "")
                rec.update(prepStatus="ready-for-review", lane="refresh-financials(done)+start-update(plan)",
                           reasonClass="figures-current",
                           nextAction="diff-filings / start-update（planのみ）で解説書換え範囲を判定",
                           candidateDiff={"periodEnd": latest.get("periodEnd"),
                                          "sourceDocID": r["docID"],
                                          "figuresFromEntry": {k: latest.get(k) for k in
                                              ("revenue", "profit", "netIncome",
                                               "totalAssets", "netAssets", "employees")}})
            else:
                run_date, outcome = outcomes.get(cid, (None, None))
                nf = (outcome or {}).get("newFiling") or {}
                if outcome and nf.get("docID") == r["docID"] and outcome.get("result") in ("held", "failed"):
                    rec.update(prepStatus="hold", lane="refresh-financials",
                               reasonClass="+".join(classify_hold(outcome.get("detail"))),
                               laneResult=outcome["result"], laneRunDate=run_date,
                               laneDetail=(outcome.get("detail") or "")[:400],
                               nextAction="保留理由の解消（抽出器修正/注記判断）は人の作業。ゲートは緩めない")
                else:
                    rec.update(prepStatus="pending-lane", lane="refresh-financials",
                               reasonClass="not-yet-in-lane-record",
                               nextAction="次回日次 refresh-financials（detect/propose）の判定を待つ")
        else:
            rec.update(prepStatus="hold", lane="unknown", reasonClass="unknown-kind",
                       nextAction="未知のkind。watcher側の追加を確認")
        results.append(rec)

    # per-company batch readiness: ready only if every row is ready/grouped
    ready_states = {"ready-for-review", "grouped-chain"}
    by_company = collections.defaultdict(list)
    for rec in results:
        by_company[rec["companyId"] or f"sec:{rec['secCode']}"].append(rec)
    company_ready = {c: all(x["prepStatus"] in ready_states for x in v)
                     for c, v in by_company.items()}

    summary = {
        "queueRows": len(results),
        "byKind": dict(collections.Counter(r["kind"] for r in results)),
        "byPrepStatus": dict(collections.Counter(r["prepStatus"] for r in results)),
        "byKindAndStatus": {f"{k}|{s}": n for (k, s), n in
                            sorted(collections.Counter((r["kind"], r["prepStatus"]) for r in results).items())},
        "holdReasonClasses": dict(collections.Counter(
            r["reasonClass"] for r in results if r["prepStatus"] == "hold")),
        "companies": len(by_company),
        "companiesReadyForReviewBatch": sum(company_ready.values()),
        "companiesBlocked": sum(1 for v in company_ready.values() if not v),
        "batchRule": "全社がレビュー段階にそろうまで承認・公開バッチは行わない（現状は未充足）",
    }
    cand = [r for r in results if r["prepStatus"] != "hold"]
    holds = [r for r in results if r["prepStatus"] == "hold"]
    (out / "candidates.jsonl").write_text("\n".join(json.dumps(r, ensure_ascii=False) for r in cand) + "\n")
    (out / "holds.jsonl").write_text("\n".join(json.dumps(r, ensure_ascii=False) for r in holds) + "\n")
    (out / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=1) + "\n")
    lines = ["# queue-prep summary", "",
             f"- queue rows: {summary['queueRows']} / companies: {summary['companies']}",
             f"- ready-for-review-batch companies: {summary['companiesReadyForReviewBatch']}"
             f" / blocked: {summary['companiesBlocked']}", "", "## by kind x prepStatus"]
    lines += [f"- {k}: {v}" for k, v in summary["byKindAndStatus"].items()]
    lines += ["", "## hold reason classes"]
    lines += [f"- {k}: {v}" for k, v in summary["holdReasonClasses"].items()] or ["- (none)"]
    lines += ["", "## holds"]
    lines += [f"- {r['companyId']} ({r['kind']}, {r['docID']}): {r['reasonClass']}" for r in holds]
    (out / "summary.md").write_text("\n".join(lines) + "\n")
    print(json.dumps(summary, ensure_ascii=False))
    return 0

if __name__ == "__main__":
    sys.exit(main())
