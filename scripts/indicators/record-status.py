#!/usr/bin/env python3
"""What happened to each indicator series in this run (JCE-467), for the admin app's 経済指標 page.

"The fetch failed" and "the publisher has nothing newer yet" both leave the figures as they were. Here they are told
apart, because only the first needs a person. Run after validate-indicator-update.py, before its changes are put back
or proposed; publish-status.sh then keeps the result on a branch of its own, since a commit on main deploys the site.

  python3 scripts/indicators/record-status.py --report out/indicators-report.json --previous out/previous-status.json \
      --out out/indicator-status.json [--run-url URL]

Results: new / revised / unchanged (read; nothing newer published) / failed (could not be read) /
held (read, but the check stopped the update) / not-read (the run ended before this series).
"""

from __future__ import annotations

import argparse
import importlib.util
import json
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

from provenance import ATTEMPTS

_spec = importlib.util.spec_from_file_location("validator", Path(__file__).with_name("validate-indicator-update.py"))
validator = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(validator)


def read_json(path: str | Path | None) -> dict:
    return json.loads(Path(path).read_text(encoding="utf-8")) if path and Path(path).exists() else {}


def missing_periods(dates: list[str], frequency: str) -> list[str]:
    """Periods between the first and the last that the publisher's series does not have. Never filled, only listed."""
    step, held = validator.step_months(frequency), {validator.month_index(d) for d in dates}
    return [f"{(m - 1) // 12:04d}-{(m - 1) % 12 + 1:02d}" for m in range(min(held), max(held), step) if m not in held]


def result_of(attempt: dict | None, old: dict, new: dict, own: list[str], any_anomaly: bool, validated: bool) -> tuple[str, str | None]:
    """The result and, when a person has to look, the reason."""
    if attempt is None:
        return "not-read", "この系列を読む前に処理が終わりました"
    if not attempt["ok"]:
        return "failed", attempt["reason"]
    if own:
        return "held", " / ".join(own)
    before, after = ({o["date"]: o["value"] for o in p["observations"]} for p in (old, new))
    if before == after:
        return "unchanged", None
    if any_anomaly or not validated:
        return "held", "ほかの系列の異常で、更新全体を見送りました" if any_anomaly else "検証が終わっていません"
    return ("new" if max(after) > max(before) else "revised"), None


def status(attempts: dict, report: dict, previous: dict, pairs: dict[str, tuple[dict, dict]], revisions: dict, provenance: dict, now: str, run_url: str | None) -> dict:
    anomalies = report.get("anomalies", [])
    series = {}
    for indicator_id, (old, new) in pairs.items():
        attempt, before = attempts.get(indicator_id), previous.get("series", {}).get(indicator_id, {})
        own = [a.removeprefix(f"{indicator_id}: ") for a in anomalies if a.startswith(f"{indicator_id}: ")]
        result, reason = result_of(attempt, old, new, own, bool(anomalies), "anomalies" in report)
        # Counts describe what the site holds: an update that was held back is not in it.
        shown = new if result in ("new", "revised") else old
        dates = [o["date"] for o in shown["observations"]]
        source = provenance.get(indicator_id, {})
        read = bool(attempt and attempt["ok"])
        series[indicator_id] = {
            "name": shown["name"],
            "source": shown["source"]["name"],
            "frequency": shown["frequency"],
            "result": result,
            **({"reason": reason} if reason else {}),
            # How many runs in a row it could not be read: one is a busy server, several are a page that moved.
            "failures": 0 if read else before.get("failures", 0) + 1,
            "lastReadAt": attempt["at"] if read else before.get("lastReadAt") or source.get("fetchedAt"),
            "latest": dates[-1],
            "first": dates[0],
            "observations": len(dates),
            "missing": missing_periods(dates, shown["frequency"]),
            "revisions": len(revisions.get(indicator_id, [])),
            **({"publishedOn": source["publishedOn"]} if source.get("publishedOn") else {}),
        }
    return {"checkedAt": now, **({"runUrl": run_url} if run_url else {}), "anomalies": anomalies, "series": series}


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="HEAD")
    for name in ("--report", "--previous", "--run-url"):
        parser.add_argument(name)
    parser.add_argument("--out", required=True)
    args = parser.parse_args()

    pairs = {}
    for indicator_id in validator.PRIMARY_IDS + validator.FRED_IDS:
        old = validator.load_base(args.base, indicator_id)
        if old:
            pairs[indicator_id] = (old, read_json(validator.DATA_DIR / f"{indicator_id}.json") or old)
    record = status(
        read_json(ATTEMPTS), read_json(args.report), read_json(args.previous), pairs,
        read_json(validator.REVISIONS), read_json(validator.PROVENANCE),
        datetime.now(ZoneInfo("Asia/Tokyo")).isoformat(timespec="seconds"), args.run_url,
    )
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(record, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    counts: dict[str, int] = {}
    for entry in record["series"].values():
        counts[entry["result"]] = counts.get(entry["result"], 0) + 1
    print(" / ".join(f"{k} {v}" for k, v in sorted(counts.items())))


if __name__ == "__main__":
    main()
