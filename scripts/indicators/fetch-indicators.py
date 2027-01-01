#!/usr/bin/env python3
"""Regenerate the economic-indicator snapshots (JCE-078, spec §4) from FRED.

Monthly procedure: run this script, review the diff (values change only by new
observations and the publisher's own revisions), and commit. The site never
fetches at runtime; these JSON files are the snapshot.

Rules kept here, not in prose:
- Source is FRED (fred.stlouisfed.org), the public aggregator the spec allows;
  each series' publisher is named in the JSON's source.name and the URL is the
  FRED series page, where the publisher and units can be re-checked.
- Values are FRED's published values, untransformed. Where a daily series is
  held monthly (DFF, DEXJPUS), the conversion is FRED's own monthly average
  (fq=Monthly&fam=avg) and the unit says 月平均.
- Missing observations ("." in the CSV) are dropped, never filled.
- History starts in January 2000, or where the publisher's series does (JCE-442): long enough to hold three
  recessions and to stand beside fifteen years of a company's results.
- Left out for their terms, not by oversight: ISM and S&P Case-Shiller (licensed), and corporate bond spreads
  (ICE and Moody's own the yields); none may be republished here.
"""

import csv
import io
import json
import sys
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parent))
from provenance import attempted, begin, note_raw, record  # noqa: E402

OUT_DIR = Path(__file__).resolve().parents[2] / "src" / "data" / "indicators"
FRED = "https://fred.stlouisfed.org/graph/fredgraph.csv"

# id, FRED series, name, source name, unit, frequency, extra query
SERIES = [
    (
        "japan-real-gdp",
        "JPNRGDPEXP",
        "実質GDP（日本）",
        "内閣府 国民経済計算（FRED収録）",
        "10億円（2015年連鎖価格・季節調整済）",
        "quarterly",
        "",
    ),
    # japan-cpi (CPALTT01JPN657N) is NOT in the set: on 2026-11-21 FRED answered
    # 404/timeout for the series on re-check, so its values could not be verified.
    # Add it back only after a fetch verifies end to end.
    (
        "japan-unemployment-rate",
        "LRUNTTTTJPM156S",
        "完全失業率（日本）",
        "OECD（原資料: 総務省統計局、FRED収録）",
        "％（季節調整済）",
        "monthly",
        "",
    ),
    (
        "us-real-gdp",
        "GDPC1",
        "実質GDP（米国）",
        "米国経済分析局 BEA（FRED収録）",
        "10億ドル（2017年連鎖価格・季節調整済年率）",
        "quarterly",
        "",
    ),
    (
        "us-cpi",
        "CPIAUCSL",
        "消費者物価指数（米国）",
        "米国労働統計局 BLS（FRED収録）",
        "指数（1982–1984年=100・季節調整済）",
        "monthly",
        "",
    ),
    (
        "us-nonfarm-payroll",
        "PAYEMS",
        "非農業部門雇用者数（米国）",
        "米国労働統計局 BLS（FRED収録）",
        "千人（季節調整済）",
        "monthly",
        "",
    ),
    (
        "us-federal-funds-rate",
        "DFF",
        "FFレート（米国・実効）",
        "米国連邦準備制度理事会（FRED収録）",
        "％（月平均）",
        "monthly",
        "&fq=Monthly&fam=avg",
    ),
    (
        "usd-jpy",
        "DEXJPUS",
        "ドル円相場",
        "米国連邦準備制度理事会 H.10（FRED収録）",
        "円（1ドルあたり・月平均）",
        "monthly",
        "&fq=Monthly&fam=avg",
    ),
    ("us-treasury-10y", "DGS10", "米国債利回り（10年）", "米国連邦準備制度理事会 H.15（FRED収録）", "％（月平均）", "monthly", "&fq=Monthly&fam=avg"),
    ("us-treasury-2y", "DGS2", "米国債利回り（2年）", "米国連邦準備制度理事会 H.15（FRED収録）", "％（月平均）", "monthly", "&fq=Monthly&fam=avg"),
    ("us-unemployment-rate", "UNRATE", "失業率（米国）", "米国労働統計局 BLS（FRED収録）", "％（季節調整済）", "monthly", ""),
    ("us-industrial-production", "INDPRO", "鉱工業生産指数（米国）", "米国連邦準備制度理事会 G.17（FRED収録）", "指数（2022年=100・季節調整済）", "monthly", ""),
    ("us-retail-sales", "RSAFS", "小売売上高（米国）", "米国商務省センサス局（FRED収録）", "百万ドル（季節調整済）", "monthly", ""),
    ("us-housing-starts", "HOUST", "住宅着工件数（米国）", "米国商務省センサス局・住宅都市開発省（FRED収録）", "千戸（季節調整済年率）", "monthly", ""),
    ("us-core-pce-prices", "PCEPILFE", "コアPCE物価指数（米国）", "米国経済分析局 BEA（FRED収録）", "指数（2017年=100・季節調整済）", "monthly", ""),
    ("us-wti-crude-oil", "DCOILWTICO", "原油価格（WTI・現物）", "米国エネルギー情報局 EIA（FRED収録）", "ドル（1バレルあたり・月平均）", "monthly", "&fq=Monthly&fam=avg"),
    # JCE-442
    ("us-job-openings", "JTSJOL", "求人件数（米国・JOLTS）", "米国労働統計局 BLS（FRED収録）", "千件（季節調整済）", "monthly", ""),
    ("us-initial-jobless-claims", "ICSA", "新規失業保険申請件数（米国）", "米国労働省（FRED収録）", "件（季節調整済・週次の月平均）", "monthly", "&fq=Monthly&fam=avg"),
    ("us-average-hourly-earnings", "CES0500000003", "平均時給（米国・民間）", "米国労働統計局 BLS（FRED収録）", "ドル（季節調整済）", "monthly", ""),
    ("us-capacity-utilization", "TCU", "設備稼働率（米国）", "米国連邦準備制度理事会 G.17（FRED収録）", "％（季節調整済）", "monthly", ""),
    ("us-durable-goods-orders", "DGORDER", "耐久財受注（米国）", "米国商務省センサス局（FRED収録）", "百万ドル（季節調整済）", "monthly", ""),
    ("us-real-consumption", "PCEC96", "実質個人消費支出（米国）", "米国経済分析局 BEA（FRED収録）", "10億ドル（2017年連鎖価格・季節調整済年率）", "monthly", ""),
    ("us-new-home-sales", "HSN1F", "新築住宅販売件数（米国）", "米国商務省センサス局・住宅都市開発省（FRED収録）", "千戸（季節調整済年率）", "monthly", ""),
    ("us-real-yield-10y", "DFII10", "実質金利（米国・10年物価連動国債）", "米国連邦準備制度理事会 H.15（FRED収録）", "％（月平均）", "monthly", "&fq=Monthly&fam=avg"),
    ("us-inflation-expectations-10y", "T10YIE", "期待インフレ率（米国・10年）", "セントルイス連邦準備銀行（FRED収録）", "％（月平均）", "monthly", "&fq=Monthly&fam=avg"),
    ("us-yield-curve", "T10Y2Y", "長短金利差（米国・10年−2年）", "セントルイス連邦準備銀行（FRED収録）", "％ポイント（月平均）", "monthly", "&fq=Monthly&fam=avg"),
    ("japan-government-bond-10y", "IRLTLT01JPM156N", "国債利回り（日本・10年）", "OECD（FRED収録）", "％（月平均）", "monthly", ""),
    ("eurozone-real-gdp", "CLVMEURSCAB1GQEA19", "実質GDP（ユーロ圏）", "Eurostat（FRED収録）", "百万ユーロ（2010年連鎖価格・季節調整済）", "quarterly", ""),
    ("eurozone-consumer-prices", "CP0000EZ19M086NEST", "消費者物価指数・HICP（ユーロ圏）", "Eurostat（FRED収録）", "指数（2025年=100）", "monthly", ""),
    ("oecd-leading-china", "CHNLOLITOAASTSAM", "OECD景気先行指数（中国）", "OECD（FRED収録）", "指数（長期平均=100・振幅調整済）", "monthly", ""),
    ("oecd-leading-g7", "G7LOLITOAASTSAM", "OECD景気先行指数（G7）", "OECD（FRED収録）", "指数（長期平均=100・振幅調整済）", "monthly", ""),
]


def fetch(series_id: str, extra: str, since: str) -> list[dict]:
    url = f"{FRED}?id={series_id}&cosd={since}{extra}"
    text = None
    last_error: Exception | None = None
    # curl rather than urllib: FRED's CSV generation can take well over a minute for a
    # ten-year daily-derived series, and curl rides out the stall that urllib's read
    # timeout does not (observed 2026-11-21, when this script was first run).
    import subprocess
    import time

    for attempt in range(3):
        try:
            result = subprocess.run(
                # curl names itself: FRED resets connections that claim to be a browser (observed 2026-12-24).
                ["curl", "-sS", "--fail", "--max-time", "60", url],
                capture_output=True,
                text=True,
                timeout=80,
            )
            if result.returncode != 0:
                raise RuntimeError(f"curl exited {result.returncode}: {result.stderr.strip()[:200]}")
            text = result.stdout
            break
        except Exception as error:  # FRED occasionally stalls or bot-checks; retry before giving up.
            last_error = error
            time.sleep(5 * (attempt + 1))
    if text is None:
        raise SystemExit(f"{series_id}: fetch failed after retries: {last_error}")
    if "<html" in text[:200].lower():
        raise SystemExit(f"{series_id}: FRED returned an HTML challenge instead of CSV — retry later")
    note_raw(text.encode())
    rows = list(csv.reader(io.StringIO(text)))
    observations = []
    for row in rows[1:]:
        if len(row) != 2 or row[1].strip() in ("", "."):
            continue
        observations.append({"date": row[0].strip(), "value": float(row[1])})
    observations.sort(key=lambda o: o["date"])
    if len(observations) < 24:
        raise SystemExit(f"{series_id}: only {len(observations)} observations — refusing to write")
    return observations


def complete_months(observations: list[dict], today: date) -> list[dict]:
    """A daily or weekly series averaged by month: a month counts once its last days are in. Until then FRED's figure is
    the average of the days so far. The slowest publisher here posts a week at a time, so ten days are enough."""
    return [o for o in observations if o["date"] < (today - timedelta(days=10)).replace(day=1).isoformat()]


def main() -> None:

    today = datetime.now(ZoneInfo("Asia/Tokyo")).date()
    since = "2000-01-01"
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    failed = []
    for indicator_id, series_id, name, source_name, unit, frequency, extra in SERIES:
        begin()
        try:
            observations = fetch(series_id, extra, since)
        except SystemExit as error:
            # One publisher's trouble must not hold back the rest: this series keeps its committed snapshot and date.
            failed.append(f"{indicator_id}: {error}")
            attempted(indicator_id, error)
            print(f"::warning::{indicator_id} not refreshed: {error}")
            continue
        if extra:
            observations = complete_months(observations, today)
        payload = {
            "id": indicator_id,
            "name": name,
            "source": {"name": source_name, "url": f"https://fred.stlouisfed.org/series/{series_id}"},
            "unit": unit,
            "frequency": frequency,
            "observations": observations,
            "updatedAt": today.isoformat(),
        }
        path = OUT_DIR / f"{indicator_id}.json"
        path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        record(indicator_id)
        attempted(indicator_id)
        print(f"{indicator_id}: {len(observations)} observations, latest {observations[-1]['date']} = {observations[-1]['value']}")
    if len(failed) == len(SERIES):
        raise SystemExit("no series could be fetched")


if __name__ == "__main__":
    sys.exit(main())
