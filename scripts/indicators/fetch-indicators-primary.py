#!/usr/bin/env python3
"""Fetch the Japan-primary-source indicator snapshots from their publishers.

Companion to fetch-indicators.py (which covers the FRED series). The eight
series here are defined by docs/jce-078-analysis-saas-spec.md §4 as coming
from Japanese primary sources, so they are read from the publisher's own
distribution — never from a secondary aggregator:

  japan-cpi                     総務省統計局 消費者物価指数 (長期時系列・接続指数)
  japan-cgpi                    日本銀行 企業物価指数 (時系列統計データ検索 API)
  boj-tankan-di                 日本銀行 短観 業況判断DI (same API)
  japan-current-account         財務省・日本銀行 国際収支統計 (same API)
  japan-industrial-production   経済産業省 鉱工業指数 (e-Stat 長期時系列表)
  japan-capacity-utilization    経済産業省 稼働率指数 (e-Stat 月次の表)
  japan-job-offers-ratio        厚生労働省 一般職業紹介状況 (e-Stat 長期時系列表)
  japan-real-wages              厚生労働省 毎月勤労統計調査 (e-Stat 長期時系列表)
  japan-cash-earnings           厚生労働省 毎月勤労統計調査 (同上)
  japan-household-spending      総務省 家計調査 (e-Stat 長期時系列表)
  japan-exports                 財務省 貿易統計 (e-Stat 主要商品別時系列表)

Added by JCE-424, from the same publishers' files: exports and imports by
product and by region (財務省 貿易統計), retail sales indices (経済産業省
商業動態統計) and housing starts (国土交通省 建築着工統計). The retail series are
the publisher's own link-adjusted indices, not its yen amounts: the amounts
jump where the survey's coverage was changed (2020年3月, 2025年1月).

Values are stored exactly as published: no unit conversion, no aggregation,
no seasonal adjustment of our own. Different base periods are never spliced
here (JCE-107): IIP is stored from the start of its 2020 base, and CPI is the
Statistics Bureau's own linked long series (JCE-442).

e-Stat file ids (statInfId) are stable for a dataset but a new annual file
is a new dataset for the trade statistics, so ids are resolved from the
official listing pages and every downloaded file is verified by its own
contents (sheet titles / monthly rows) before anything is read from it.
A mismatch aborts the run instead of writing a snapshot.

The real-wage source is a legacy .xls; converting it needs LibreOffice
(`soffice`) on PATH. Without it the script stops with an explanation rather
than guessing at the binary format.

Usage: python3 scripts/indicators/fetch-indicators-primary.py
"""

from __future__ import annotations

import csv
import io
import json
import re
import shutil
import subprocess
import sys
import tempfile
import time
import unicodedata
import zipfile
import xml.etree.ElementTree as ET
from datetime import date
from pathlib import Path
from urllib.parse import urljoin

from datetime import datetime

try:
    from zoneinfo import ZoneInfo

    TODAY = datetime.now(ZoneInfo("Asia/Tokyo")).date()
except Exception:
    TODAY = date.today()

sys.path.insert(0, str(Path(__file__).resolve().parent))
from provenance import attempted, begin, note_raw, once, record  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "src" / "data" / "indicators"
UPDATED_AT = TODAY.isoformat()
# JCE-442: from 2000, or where the publisher's own series starts; before, the last ten years.
START_YEAR = 2000
MIN_OBSERVATIONS = 24

# An automated reader that says it is one (JCE-478).
UA = "Mozilla/5.0 (compatible; statistics-reader/1.0)"

BOJ_API = "https://www.stat-search.boj.or.jp/api/v1/getDataCode"
BOJ_SITE = "https://www.stat-search.boj.or.jp/"
# 長期時系列データ 品目別価格指数（1970年1月〜）: the bureau itself links the earlier bases to 2020=100 (JCE-442).
CPI_LONG_ID = "000032103842"
CPI_PAGE = "https://www.stat.go.jp/data/cpi/1.html"
# The ministry files its indices of industrial production on e-Stat too: the same workbooks (JCE-478).
IIP_LISTING = "https://www.e-stat.go.jp/stat-search/files?layout=dataset&page=1&toukei=00550300&tstat=000001022877"
IIP_TITLE = "業種別／月次／季節調整済指数"
CAPACITY_TITLE = re.compile(r"製造工業生産能力指数・稼働率指数(\d{4})年(\d{1,2})月分")
# 2023-04 is the first monthly capacity file on the 2020 base; it reaches back to 2022-02.
CAPACITY_FIRST_FILE = (2023, 4)
ESTAT_DOWNLOAD = "https://www.e-stat.go.jp/stat-search/file-download"
IPPAN_LISTING = "https://www.e-stat.go.jp/stat-search/files?iroha=2&layout=dataset&toukei=00450222"
HOUSEHOLD_LISTING = "https://www.e-stat.go.jp/stat-search/files?page=1&layout=datalist&toukei=00200561&tstat=000000330001&cycle=0&tclass1=000001228280&tclass2val=0"
MAIKIN_LISTING = "https://www.e-stat.go.jp/stat-search/files?iroha=2&layout=dataset&toukei=00450071"
TRADE_LISTING = (
    "https://www.e-stat.go.jp/stat-search/files?iroha=2&layout=dataset&page=1"
    "&toukei=00350300&tstat=000001013137&tclass1=000001013256&tclass2=000001013257&tclass3val=0"
)
TRADE_IMPORT_LISTING = TRADE_LISTING.replace("tclass2=000001013257", "tclass2=000001013258")
TRADE_REGION_LISTING = (
    "https://www.e-stat.go.jp/stat-search/files?iroha=2&layout=dataset&page=1"
    "&toukei=00350300&tstat=000001013137&tclass1=000001013253&tclass2val=0"
)
RETAIL_LISTING = (
    "https://www.e-stat.go.jp/stat-search/files?layout=datalist&page=1"
    "&toukei=00550030&tstat=000001081875&cycle=0&tclass1=000001081879&tclass2val=0"
)
HOUSING_LISTING = (
    "https://www.e-stat.go.jp/stat-search/files?layout=datalist&page=1"
    "&toukei=00600120&tstat=000001016966&cycle=1&tclass1=000001048390&tclass2val=0"
)
# Last verified statInfIds (2026-11-24). Used as the first candidates only;
# the file contents are always verified, and the listing page is the fallback.
IPPAN_KNOWN_ID = ("000040518983", "0")


def fetch(url: str, note: bool = True) -> bytes:
    result = subprocess.run(
        ["curl", "-sS", "--fail", "--max-time", "120", "-H", f"User-Agent: {UA}", url],
        capture_output=True,
    )
    if result.returncode != 0:
        raise SystemExit(f"fetch failed for {url}: {result.stderr.decode(errors='replace')}")
    if note:
        note_raw(result.stdout)
    return result.stdout


# --------------------------------------------------------------------------
# Minimal read-only .xlsx reader (stdlib only), enough for the fixed-layout
# government workbooks used here: shared strings, inline strings, numbers.
# --------------------------------------------------------------------------

_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
_RID = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id"


def _cell_value(cell: ET.Element, strings: list[str]):
    kind = cell.get("t")
    if kind == "inlineStr":
        node = cell.find(f"{{{_NS}}}is")
        if node is None:
            return None
        return "".join(t.text or "" for t in node.iter(f"{{{_NS}}}t"))
    node = cell.find(f"{{{_NS}}}v")
    if node is None or node.text is None:
        return None
    if kind == "s":
        return strings[int(node.text)]
    if kind == "str":
        return node.text
    try:
        number = float(node.text)
    except ValueError:
        return node.text
    return int(number) if number == int(number) and abs(number) < 1e15 else number


def read_xlsx(data: bytes, sheet_name: str) -> list[tuple[int, list]]:
    """Return [(row_number_1_based, [cell, ...]), ...] for one sheet."""
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        names = set(archive.namelist())
        strings: list[str] = []
        if "xl/sharedStrings.xml" in names:
            root = ET.fromstring(archive.read("xl/sharedStrings.xml"))
            for item in root.findall(f"{{{_NS}}}si"):
                # Join the text runs only; phonetic (ruby) runs in <rPh> are
                # readings, not cell text (e-Stat workbooks carry them).
                parts = []
                for child in item:
                    if child.tag == f"{{{_NS}}}t":
                        parts.append(child.text or "")
                    elif child.tag == f"{{{_NS}}}r":
                        parts.extend(t.text or "" for t in child.findall(f"{{{_NS}}}t"))
                strings.append("".join(parts))
        workbook = ET.fromstring(archive.read("xl/workbook.xml"))
        rels = ET.fromstring(archive.read("xl/_rels/workbook.xml.rels"))
        targets = {rel.get("Id"): rel.get("Target") for rel in rels}
        target = None
        sheets = workbook.find(f"{{{_NS}}}sheets")
        for sheet in sheets:
            if sheet.get("name") == sheet_name:
                target = targets[sheet.get(_RID)]
        if target is None:
            raise KeyError(f"sheet {sheet_name!r} not found")
        path = target if target.startswith("xl/") else f"xl/{target.lstrip('/')}"
        root = ET.fromstring(archive.read(path))
    rows: dict[int, dict[int, object]] = {}
    width = 0
    for cell in root.iter(f"{{{_NS}}}c"):
        ref = cell.get("r")
        letters = "".join(ch for ch in ref if ch.isalpha())
        digits = "".join(ch for ch in ref if ch.isdigit())
        col = 0
        for ch in letters:
            col = col * 26 + (ord(ch) - 64)
        row_no = int(digits)
        rows.setdefault(row_no, {})[col - 1] = _cell_value(cell, strings)
        width = max(width, col)
    return [
        (row_no, [rows[row_no].get(col) for col in range(width)])
        for row_no in sorted(rows)
    ]


def sheet_titles(data: bytes) -> list[str]:
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        workbook = ET.fromstring(archive.read("xl/workbook.xml"))
        sheets = workbook.find(f"{{{_NS}}}sheets")
        return [sheet.get("name") for sheet in sheets]


# --------------------------------------------------------------------------
# Bank of Japan time-series API (no key required)
# --------------------------------------------------------------------------


def boj_observations(db: str, code: str, quarterly: bool) -> tuple[dict, list[tuple[str, float]]]:
    url = f"{BOJ_API}?format=json&lang=jp&db={db}&startDate={START_YEAR}01&code={code}"
    # The answer carries the time it was asked for; only the series itself is noted.
    doc = json.loads(fetch(url, note=False))
    if doc.get("NEXTPOSITION") not in (None, ""):
        raise SystemExit(f"BOJ response truncated for {code}; refusing partial data")
    result = doc["RESULTSET"][0]
    note_raw(json.dumps(result, ensure_ascii=False, sort_keys=True).encode())
    dates = result["VALUES"]["SURVEY_DATES"]
    values = result["VALUES"]["VALUES"]
    observations = []
    for raw_date, value in zip(dates, values):
        if value is None:
            continue
        text = str(raw_date)
        year = int(text[:4])
        if quarterly:
            month = (int(text[4:6]) - 1) * 3 + 1
        else:
            month = int(text[4:6])
        observations.append((f"{year:04d}-{month:02d}-01", value))
    return result, observations


def boj_published(result: dict) -> str | None:
    """The day the bank last updated the series, as it states it (YYYYMMDD)."""
    day = str(result.get("LAST_UPDATE") or "")
    return f"{day[:4]}-{day[4:6]}-{day[6:]}" if re.fullmatch(r"20\d{6}", day) else None


# --------------------------------------------------------------------------
# Statistics Bureau CPI (the bureau's own linked long series, headline index is the first column)
# --------------------------------------------------------------------------


def cpi_observations() -> list[tuple[str, float]]:
    rows = list(csv.reader(io.StringIO(estat_download(CPI_LONG_ID, "1").decode("cp932"))))
    if rows[0][:2] != ["類・品目", "総合"] or rows[1][:2] != ["Group/Item", "All items"]:
        raise SystemExit("CPI long series layout changed: 総合 is not the first column")
    observations = []
    for row in rows:
        if not row or not re.fullmatch(r"\d{6}", row[0] or ""):
            continue
        year, month = int(row[0][:4]), int(row[0][4:6])
        if not 1 <= month <= 12 or year < START_YEAR:
            continue
        observations.append((f"{year:04d}-{month:02d}-01", float(row[1])))
    if not observations or observations[0][0] != f"{START_YEAR}-01-01":
        raise SystemExit("CPI long series does not start where expected")
    base = [value for day, value in observations if day.startswith("2020-")]
    if len(base) != 12 or abs(sum(base) / 12 - 100) > 0.06:
        raise SystemExit("CPI long series is no longer on the 2020 base")
    return observations


# --------------------------------------------------------------------------
# METI indices of industrial production (official workbook, 生産 sheet)
# --------------------------------------------------------------------------


def estat_dataset_titles(listing_url: str) -> list[tuple[str, str]]:
    """[(title without spaces, statInfId)] of an e-Stat dataset listing, newest first."""
    html = fetch(listing_url).decode("utf-8", errors="replace")
    links = re.findall(r'href="[^"]*stat_infid=(\d+)[^"]*"[^>]*>(.*?)</a>', html, re.S)
    return [(re.sub(r"<[^>]+>|\s+", "", text), stat_inf_id) for stat_inf_id, text in links]


def iip_observations() -> list[tuple[str, float]]:
    # The listing also holds the same tables on older bases; the first one is the current base.
    current = next((i for title, i in estat_dataset_titles(IIP_LISTING) if title == IIP_TITLE), None)
    if current is None:
        raise SystemExit(f"IIP listing has no file titled {IIP_TITLE}")
    rows = read_xlsx(estat_download(current, "0"), "生産")
    if not any("2020＝100.0" in str(v) and "季節調整済指数" in str(v) for _no, values in rows[:3] for v in values):
        raise SystemExit("IIP workbook is not the seasonally adjusted index on the 2020 base")
    if not any("時系列コード" in values for _no, values in rows):
        raise SystemExit("IIP workbook layout changed: 時系列コード row not found")
    header = None
    for _no, values in rows:
        if values and values[0] == "品目番号":
            header = values
            break
    if header is None:
        raise SystemExit("IIP workbook layout changed: 品目番号 row not found")
    month_cols = {
        col: (int(v) // 100, int(v) % 100)
        for col, v in enumerate(header)
        if isinstance(v, (int, float)) and 190001 <= int(v) <= 219912 and 1 <= int(v) % 100 <= 12
    }
    for _no, values in rows:
        if values and isinstance(values[0], (int, float)) and int(values[0]) == 1000000000:
            observations = []
            for col, (year, month) in sorted(month_cols.items(), key=lambda kv: kv[1]):
                value = values[col] if col < len(values) else None
                if isinstance(value, (int, float)):
                    observations.append((f"{year:04d}-{month:02d}-01", value))
            if not observations or observations[0][0] != "2018-01-01":
                raise SystemExit("IIP series does not start at 2018-01 as expected")
            return observations
    raise SystemExit("IIP workbook layout changed: 鉱工業 row (1000000000) not found")


def capacity_month_values(rows: list[tuple[int, list]]) -> dict[str, float]:
    """{day: 稼働率の原指数} of all manufacturing in one monthly file (the last 15 months)."""
    by_no = dict(rows)
    industry, measure, kind, figure = (by_no.get(n, []) for n in (1, 3, 5, 7))
    cols = [
        c for c in range(min(map(len, (industry, measure, kind, figure)), default=0))
        if (industry[c], measure[c], kind[c], figure[c]) == ("製造工業", "稼働率", "原指数", "指数値")
    ]
    if len(cols) != 1:
        raise SystemExit("capacity workbook layout changed: the 製造工業・稼働率・原指数 column is not unique")
    values = {}
    for _no, row in rows:
        # 2026001010 is October 2026; 2026000709 is a quarter and 2026000000 a year.
        code = re.fullmatch(r"(\d{4})00(\d\d)\2", str(row[0] if row else ""))
        if code and code.group(2) != "00" and isinstance(row[cols[0]], (int, float)):
            values[f"{code.group(1)}-{code.group(2)}-01"] = row[cols[0]]
    if len(values) < 12:
        raise SystemExit("capacity workbook layout changed: fewer than 12 monthly rows")
    return values


def capacity_observations() -> list[tuple[str, float]]:
    """Each month as the publisher last printed it. One file holds 15 months, so the earlier ones are kept from the
    committed snapshot; without one, every file since the 2020 base began is read."""
    path = OUT_DIR / "japan-capacity-utilization.json"
    kept = {o["date"]: o["value"] for o in json.loads(path.read_text(encoding="utf-8"))["observations"]} if path.exists() else {}
    files: dict[tuple[int, int], str] = {}
    for page in range(1, 2 if kept else 9):
        found = [(CAPACITY_TITLE.fullmatch(title), i) for title, i in estat_dataset_titles(IIP_LISTING.replace("page=1", f"page={page}"))]
        months = {(int(m.group(1)), int(m.group(2))): i for m, i in found if m}
        files.update({k: v for k, v in months.items() if k not in files})
        if CAPACITY_FIRST_FILE in files:
            break
    if not files or (not kept and CAPACITY_FIRST_FILE not in files):
        raise SystemExit("IIP listing does not hold the monthly capacity files")
    wanted = sorted(k for k in files if k >= CAPACITY_FIRST_FILE)
    for key in wanted[-1:] if kept else wanted:
        kept.update(capacity_month_values(read_xlsx(estat_download(files[key], "0"), "時系列")))
    return sorted(kept.items())


# --------------------------------------------------------------------------
# e-Stat published files. Ids are resolved from the official listing page
# and every file is verified by content before use.
# --------------------------------------------------------------------------


def estat_listing_ids(listing_url: str) -> list[tuple[str, str]]:
    html = fetch(listing_url).decode("utf-8", errors="replace")
    pairs = re.findall(r"file-download\?statInfId=(\d+)&(?:amp;)?fileKind=(\d+)", html)
    seen: list[tuple[str, str]] = []
    for pair in pairs:
        if pair not in seen:
            seen.append(pair)
    return seen


def estat_download(stat_inf_id: str, file_kind: str) -> bytes:
    return fetch(f"{ESTAT_DOWNLOAD}?statInfId={stat_inf_id}&fileKind={file_kind}")


def job_ratio_observations() -> list[tuple[str, float]]:
    candidates = [IPPAN_KNOWN_ID] + [
        pair for pair in estat_listing_ids(IPPAN_LISTING) if pair != IPPAN_KNOWN_ID
    ]
    sheet = "第３表ー１（パート含む）"
    for stat_inf_id, file_kind in candidates[:40]:
        try:
            data = estat_download(stat_inf_id, file_kind)
            if not zipfile.is_zipfile(io.BytesIO(data)) or sheet not in sheet_titles(data):
                continue
            rows = read_xlsx(data, sheet)
        except (Exception, SystemExit):  # e-Stat replaces the file (and its id) at every release; the old id then answers 404
            continue
        if not rows or "有効求人倍率" not in str(rows[0][1][0] or ""):
            continue
        header_no = None
        sa_col = None
        for row_no, values in rows:
            if "季節調整値" in values:
                header_no, sa_col = row_no, values.index("季節調整値")
                break
        if header_no is None:
            continue
        observations = []
        for row_no, values in rows:
            if row_no <= header_no + 1 or not values:
                continue
            label = values[0]
            year = None
            if isinstance(label, str) and re.fullmatch(r"\d{4}年", label):
                year = int(label[:4])
            elif isinstance(label, (int, float)) and 1900 <= int(label) <= 2199:
                year = int(label)
            if year is None:
                continue
            for offset in range(12):
                value = values[sa_col + offset] if sa_col + offset < len(values) else None
                if isinstance(value, (int, float)):
                    observations.append((f"{year:04d}-{offset + 1:02d}-01", value))
        observations = [obs for obs in observations if int(obs[0][:4]) >= START_YEAR]
        if len(observations) >= MIN_OBSERVATIONS:
            return observations
    raise SystemExit("job-offers-ratio file could not be located/verified on e-Stat")


def converted_xls(data: bytes) -> bytes:
    """A legacy .xls as .xlsx, by LibreOffice."""
    soffice = shutil.which("soffice") or shutil.which("libreoffice")
    if soffice is None:
        raise SystemExit(
            "the source is a legacy .xls and LibreOffice (soffice) is not on PATH; "
            "cannot convert it without guessing at the binary format"
        )
    with tempfile.TemporaryDirectory() as tmp:
        src = Path(tmp) / "source.xls"
        src.write_bytes(data)
        result = subprocess.run(
            [soffice, "--headless", "--convert-to", "xlsx", "--outdir", tmp, str(src)],
            capture_output=True,
        )
        converted = Path(tmp) / "source.xlsx"
        if result.returncode != 0 or not converted.exists():
            raise SystemExit("LibreOffice could not convert the .xls")
        return converted.read_bytes()


@once
def wage_tables() -> list[list[tuple[int, list]]]:
    """The 調査産業計 sheets of the long tables for 就業形態計（５人以上）. On this listing a file's title follows its link."""
    page = fetch(MAIKIN_LISTING).decode("utf-8", errors="replace")
    links = list(re.finditer(r"file-download\?statInfId=(\d+)&(?:amp;)?fileKind=(\d+)", page))
    tables = []
    for link, following in zip(links, [*links[1:], None]):
        title = page[link.end() : following.start() if following else link.end() + 3000]
        if "就業形態計（５人以上）" not in title or not re.search("現金給与総額|実質賃金", title):
            continue
        data = estat_download(link.group(1), link.group(2))
        tables.append(read_xlsx(data if data[:2] == b"PK" else converted_xls(data), "TL"))
    return tables


# What the head of the sheet must print besides the measure: the same table exists for larger establishments, for
# part-time workers and for each industry, and a wrong one would look just as plausible.
WAGE_COVERAGE = ["現金給与総額", "５人以上", "就業形態計", "調査産業計", "令和２年平均＝１００"]


def wage_observations(tables: list[list[tuple[int, list]]], measure: str, deflator: str | None = None) -> list[tuple[str, float]]:
    def head(rows: list[tuple[int, list]]) -> str:
        return " ".join(str(cell) for number, values in rows if number <= 6 for cell in values if cell is not None)

    wanted = [*WAGE_COVERAGE, *([deflator] if deflator else [])]
    found = [rows for rows in tables if re.search(rf"(?<!実質){measure}\(", head(rows)) and all(text in head(rows) for text in wanted)]
    if len(found) != 1:
        raise SystemExit(f"{len(found)} wage tables for {measure} under {wanted}")
    rows = found[0]
    start = next((i for i, (_n, v) in enumerate(rows) if v and v[0] == "年" and v[8:20] == list(range(1, 13))), None)
    if start is None:
        raise SystemExit(f"wage table for {measure} has no row of months")
    observations: list[tuple[str, float]] = []
    previous = 0
    for _number, values in rows[start + 1 :]:
        if not values or not isinstance(values[0], (int, float)):
            continue
        year = int(values[0])
        if year <= previous:
            break  # the growth-rate section repeats the years
        previous = year
        if year >= START_YEAR:
            observations += [(f"{year:04d}-{m:02d}-01", v) for m, v in enumerate(values[8:20], 1) if isinstance(v, (int, float))]
    require_every_month(measure, [(int(d[:4]), int(d[5:7])) for d, _ in observations])
    return observations


def household_observations(rows: list[list[str]]) -> list[tuple[str, float]]:
    """消費支出 of two-or-more-person households. The year stands over January only, the months under it."""
    if rows[0][0] != "二人以上の世帯_支出金額[円]":
        raise SystemExit(f"household file is headed {rows[0][0]!r}")
    found = [row for row in rows if row[1:6] == ["1", "-", "-", "-", "消費支出"]]
    if len(found) != 1:
        raise SystemExit(f"household file has {len(found)} rows of 消費支出")
    observations, year = [], None
    for column in range(6, len(rows[3])):
        printed = re.fullmatch(r"(\d{4})年", rows[1][column].strip())
        year = int(printed.group(1)) if printed else year
        month = re.fullmatch(r"(\d{1,2})月", rows[3][column].strip())
        if year is None or not month:
            raise SystemExit(f"household file column {column + 1} has no month")
        observations.append(((year, int(month.group(1))), int(found[0][column])))
    require_every_month("household spending", [key for key, _ in observations])
    return [(f"{y:04d}-{m:02d}-01", value) for (y, m), value in observations if y >= START_YEAR]


def household_rows() -> list[list[str]]:
    return list(csv.reader(io.StringIO(titled_file(HOUSEHOLD_LISTING, r"支出金額（2000年1月～）\s+調査年月").decode("cp932"))))


# --------------------------------------------------------------------------
# MOF trade statistics (customs): one annual CSV per year on e-Stat.
# Each annual file also carries the previous December; the overlap is
# asserted equal before the years are joined.
# --------------------------------------------------------------------------

TRADE_MONTH = re.compile(r"(\d{4}) (Jan\.|Feb\.|Mar\.|Apr\.|May\.|Jun\.|Jul\.|Aug\.|Sep\.|Oct\.|Nov\.|Dec\.)")
MONTH_ABBR = {
    "Jan.": 1, "Feb.": 2, "Mar.": 3, "Apr.": 4, "May.": 5, "Jun.": 6,
    "Jul.": 7, "Aug.": 8, "Sep.": 9, "Oct.": 10, "Nov.": 11, "Dec.": 12,
}


def estat_titled_files(listing_url: str) -> list[tuple[str, str, str]]:
    """[(text before the link, statInfId, fileKind)] of an e-Stat listing page."""
    html = fetch(listing_url).decode("utf-8", errors="replace")
    files, prev = [], 0
    for match in re.finditer(r"file-download\?statInfId=(\d+)&(?:amp;)?fileKind=(\d+)", html):
        segment = re.sub(r"<[^>]+>", " ", html[prev : match.start()]).replace("&nbsp;", " ")
        files.append((segment, match.group(1), match.group(2)))
        prev = match.end()
    return files


def trade_year_file_ids(listing_url: str) -> dict[int, str]:
    mapping: dict[int, str] = {}
    for segment, stat_inf_id, file_kind in estat_titled_files(listing_url):
        years = re.findall(r"調査年月\s*(\d{4})年", segment)
        if years and file_kind == "1":
            mapping.setdefault(int(years[-1]), stat_inf_id)
    return mapping


@once
def trade_files(listing_url: str) -> dict[int, list[list[str]]]:
    """The annual files of one trade table, read once however many series come from it."""
    mapping = trade_year_file_ids(listing_url)
    files = {}
    for year in range(max(START_YEAR, min(mapping)), TODAY.year + 1):
        if year not in mapping:
            # January's figures come out at the end of February; until then the new year has no file.
            if year == TODAY.year and TODAY.month <= 3:
                continue
            raise SystemExit(f"trade listing has no annual file for {year}")
        text = estat_download(mapping[year], "1").decode("shift_jis", errors="replace")
        files[year] = [row for row in csv.reader(io.StringIO(text)) if row]
    return files


def trade_months(rows: list[list[str]], heading: str, flow: str) -> dict[tuple[int, int], int]:
    """One column's months. `flow` is what the second header row prints over it: Value, Exports or Imports."""
    columns = [i for i, name in enumerate(rows[0]) if name.strip() == heading]
    if len(columns) != 1:
        raise SystemExit(f"trade file has {len(columns)} columns named {heading}")
    column = columns[0]
    second = [name.strip() for name in rows[1]]
    # The grand total of the product tables stands alone, without a second heading.
    if not (heading == "Grand Total" and second[column] in ("", "Value")):
        if flow not in second[column : column + 2]:
            raise SystemExit(f"trade file has no {flow} under {heading}")
        column += second[column : column + 2].index(flow)
    months: dict[tuple[int, int], int] = {}
    for row in rows[2:]:
        label = next((m for m in (TRADE_MONTH.fullmatch(cell.strip()) for cell in row[:2]) if m), None)
        # A blank is a month from before the product was printed on its own; one in the middle stops at the gap check.
        if label and column < len(row) and row[column].strip():
            months[(int(label.group(1)), MONTH_ABBR[label.group(2)])] = int(row[column])
    return months


def trade_observations(listing_url: str, heading: str, flow: str = "Value") -> list[tuple[str, float]]:
    series: dict[tuple[int, int], int] = {}
    for year, rows in trade_files(listing_url).items():
        # A product the ministry began to print on its own later (半導体等製造装置, 2017年) starts there.
        if not series and heading not in [name.strip() for name in rows[0]]:
            continue
        months = trade_months(rows, heading, flow)
        own = {key: value for key, value in months.items() if key[0] == year}
        if not own:
            raise SystemExit(f"trade file for {year} contains no monthly rows for that year")
        prev_dec = months.get((year - 1, 12))
        if prev_dec is not None and (year - 1, 12) in series and series[(year - 1, 12)] != prev_dec:
            raise SystemExit(f"trade December {year - 1} differs between annual files")
        series.update(own)
    require_every_month("trade series", sorted(series))
    return [(f"{y:04d}-{m:02d}-01", series[(y, m)]) for y, m in sorted(series)]


def require_every_month(name: str, keys: list[tuple[int, int]]) -> None:
    for (year, month), following in zip(keys, keys[1:]):
        if following != ((year + 1, 1) if month == 12 else (year, month + 1)):
            raise SystemExit(f"{name} has a gap after {year}-{month:02d}")


# --------------------------------------------------------------------------
# METI retail sales indices and MLIT housing starts, both on e-Stat.
# --------------------------------------------------------------------------


def titled_file(listing_url: str, title: str) -> bytes:
    found = [(i, k) for segment, i, k in estat_titled_files(listing_url) if re.search(title, segment)]
    if len(found) != 1:
        raise SystemExit(f"e-Stat listing has {len(found)} files titled {title}")
    return estat_download(*found[0])


@once
def retail_index_rows(title: str) -> list[tuple[int, list]]:
    data = titled_file(RETAIL_LISTING, title)
    sheets = [name for name in sheet_titles(data) if "原指数" in name and "Monthly" in name]
    if len(sheets) != 1:
        raise SystemExit(f"retail file {title} has {len(sheets)} monthly sheets of original indices")
    return read_xlsx(data, sheets[0])


def retail_index_observations(title: str, heading: list[str]) -> list[tuple[str, float]]:
    """`heading`: what the column prints in consecutive header rows, from the top."""
    rows = retail_index_rows(title)
    header = [values for number, values in rows if number <= 9 and not re.fullmatch(r"\d{10}", str(values[0]))]
    japanese = [values for values in header if any(isinstance(v, str) and re.search(r"計$", v) for v in values[2:])]
    width = max(len(values) for values in japanese)
    columns = [i for i in range(2, width) if [v[i] if i < len(v) else None for v in japanese] == heading]
    if len(columns) != 1:
        raise SystemExit(f"retail file {title} has {len(columns)} columns under {heading}")
    column = columns[0]
    if not any(column < len(v) and v[column] == "2020年=100" for v in header):
        raise SystemExit(f"retail file {title} is no longer on the 2020 base")
    observations = []
    for _number, values in rows:
        month = re.fullmatch(r"(\d{4})年(\d{1,2})月", str(values[1] if len(values) > 1 else ""))
        if month and int(month.group(1)) >= START_YEAR and isinstance(values[column], (int, float)):
            # The workbook prints one decimal and stores 35.699999999999996 for 35.7.
            observations.append(((int(month.group(1)), int(month.group(2))), round(values[column], 1)))
    require_every_month(f"retail {heading}", [key for key, _ in observations])
    return [(f"{y:04d}-{m:02d}-01", value) for (y, m), value in observations]


@once
def housing_rows() -> list[tuple[int, list]]:
    return read_xlsx(converted_xls(titled_file(HOUSING_LISTING, "利用関係別\\s+戸数")), "jyuu")


def housing_observations(heading: str) -> list[tuple[str, float]]:
    rows = housing_rows()
    header = {number: values for number, values in rows if number <= 7}
    # The right half repeats every heading over 【参考：修正前データ】, the figures before the ministry's correction.
    end = next((i for i, v in enumerate(header[2]) if "修正前" in str(v or "")), None)
    top = [str(v or "").strip() for v in header[3 if heading == "総計" else 4]][:end]
    if top.count(heading) != 1 or "戸数" != str(header[7][top.index(heading)]).strip():
        raise SystemExit(f"housing file has no 戸数 under {heading}")
    column = top.index(heading)
    observations, year = [], None
    for _number, values in rows:
        # H31年 1月, R1年 7月 — months print the era as a letter, fiscal years as 平成 / 令和.
        # Older years print the era in January only, and the bare month number below it.
        month = re.fullmatch(r"(?:([HR])(\d+|元)年\s*)?(\d{1,2})(月?)", unicodedata.normalize("NFKC", str(values[0] or "")).strip()) if values else None
        if not month:
            continue
        if month.group(1):
            year = (1 if month.group(2) == "元" else int(month.group(2))) + {"H": 1988, "R": 2018}[month.group(1)]
        if year is not None and year >= START_YEAR and isinstance(values[column], (int, float)):
            observations.append(((year, int(month.group(3))), values[column]))
    require_every_month(f"housing {heading}", [key for key, _ in observations])
    return [(f"{y:04d}-{m:02d}-01", value) for (y, m), value in observations]


# --------------------------------------------------------------------------


def validate(indicator_id: str, observations: list[tuple[str, float]]) -> None:
    if len(observations) < MIN_OBSERVATIONS:
        raise SystemExit(f"{indicator_id}: only {len(observations)} observations")
    dates = [d for d, _ in observations]
    if dates != sorted(dates) or len(set(dates)) != len(dates):
        raise SystemExit(f"{indicator_id}: dates are not strictly increasing")
    if any(not isinstance(v, (int, float)) for _, v in observations):
        raise SystemExit(f"{indicator_id}: non-numeric value present")


def write_snapshot(payload: dict, observations: list[tuple[str, float]], published_on: str | None = None) -> None:
    validate(payload["id"], observations)
    payload["observations"] = [
        {"date": day, "value": value} for day, value in observations
    ]
    payload["updatedAt"] = UPDATED_AT
    path = OUT_DIR / f"{payload['id']}.json"
    path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    record(payload["id"], published_on)
    print(
        f"{payload['id']}: {len(observations)} observations "
        f"({observations[0][0]} .. {observations[-1][0]})"
    )


def japan_cpi() -> None:
    write_snapshot(
        {
            "id": "japan-cpi",
            "name": "消費者物価指数（日本）",
            "source": {"name": "総務省統計局 消費者物価指数", "url": CPI_PAGE},
            "unit": "指数（2020年=100）",
            "frequency": "monthly",
        },
        cpi_observations(),
    )


def japan_cgpi() -> None:
    result, observations = boj_observations("PR01", "PRCG20_2200000000", quarterly=False)
    if "企業物価" not in str(result.get("NAME_OF_TIME_SERIES_J", "")):
        raise SystemExit("BOJ PR01 series name mismatch")
    write_snapshot(
        {
            "id": "japan-cgpi",
            "name": "企業物価指数（日本）",
            "source": {"name": "日本銀行 企業物価指数", "url": BOJ_SITE},
            "unit": "指数（2020年=100）",
            "frequency": "monthly",
        },
        observations,
        boj_published(result),
    )


def japan_industrial_production() -> None:
    write_snapshot(
        {
            "id": "japan-industrial-production",
            "name": "鉱工業生産指数（日本）",
            "source": {"name": "経済産業省 鉱工業指数", "url": IIP_LISTING},
            "unit": "指数（2020年=100・季節調整済）",
            "frequency": "monthly",
        },
        iip_observations(),
    )


def japan_capacity_utilization() -> None:
    write_snapshot(
        {
            "id": "japan-capacity-utilization",
            "name": "製造工業 稼働率指数（日本）",
            "source": {"name": "経済産業省 製造工業生産能力指数・稼働率指数", "url": IIP_LISTING},
            "unit": "指数（2020年=100・原指数）",
            "frequency": "monthly",
        },
        capacity_observations(),
    )


def japan_job_offers_ratio() -> None:
    write_snapshot(
        {
            "id": "japan-job-offers-ratio",
            "name": "有効求人倍率（日本）",
            "source": {"name": "厚生労働省 一般職業紹介状況（職業安定業務統計）", "url": IPPAN_LISTING},
            "unit": "倍（季節調整済）",
            "frequency": "monthly",
        },
        job_ratio_observations(),
    )


def japan_exports() -> None:
    write_snapshot(
        {
            "id": "japan-exports",
            "name": "輸出額（通関）",
            "source": {"name": "財務省 貿易統計", "url": TRADE_LISTING},
            "unit": "千円",
            "frequency": "monthly",
        },
        trade_observations(TRADE_LISTING, "Grand Total"),
    )


def japan_current_account() -> None:
    result, observations = boj_observations("BP01", "BPBP6JYNCB", quarterly=False)
    if result.get("NAME_OF_TIME_SERIES_J") != "経常収支":
        raise SystemExit("BOJ BP01 series name mismatch")
    write_snapshot(
        {
            "id": "japan-current-account",
            "name": "経常収支（日本）",
            "source": {"name": "財務省・日本銀行 国際収支統計", "url": BOJ_SITE},
            "unit": "億円",
            "frequency": "monthly",
        },
        observations,
        boj_published(result),
    )


def boj_tankan_di() -> None:
    result, observations = boj_observations("CO", "TK99F1000601GCQ01000", quarterly=True)
    series_name = str(result.get("NAME_OF_TIME_SERIES_J", ""))
    if not ("業況" in series_name and "大企業" in series_name and "製造業" in series_name):
        raise SystemExit("BOJ CO series name mismatch")
    write_snapshot(
        {
            "id": "boj-tankan-di",
            "name": "業況判断DI（日銀短観・大企業製造業）",
            "source": {"name": "日本銀行 短観（全国企業短期経済観測調査）", "url": BOJ_SITE},
            "unit": "％ポイント",
            "frequency": "quarterly",
        },
        observations,
        boj_published(result),
    )


# The central bank's other series (JCE-394), one row each: id, database, series code, quarterly, words the
# publisher's own series name must contain, name, source, unit.
BOJ_SERIES = [
    ("japan-real-effective-exchange-rate", "FM09", "FX180110002", False, "実質実効為替レート指数", "実質実効為替レート（円）", "日本銀行 実効為替レート", "指数（2020年=100）"),
    ("japan-import-prices", "PR01", "PRCG20_2600000000", False, "総平均", "輸入物価指数（日本・円ベース）", "日本銀行 企業物価指数", "指数（2020年=100）"),
    ("japan-import-energy-prices", "PR01", "PRCG20_2600520001", False, "石油・石炭・天然ガス", "輸入物価指数・石油・石炭・天然ガス（日本・円ベース）", "日本銀行 企業物価指数", "指数（2020年=100）"),
    ("japan-import-metal-prices", "PR01", "PRCG20_2600320001", False, "金属・同製品", "輸入物価指数・金属・同製品（日本・円ベース）", "日本銀行 企業物価指数", "指数（2020年=100）"),
    ("japan-export-prices", "PR01", "PRCG20_2400000000", False, "総平均", "輸出物価指数（日本・円ベース）", "日本銀行 企業物価指数", "指数（2020年=100）"),
    ("japan-services-producer-prices", "PR02", "PRCS20_5200000000", False, "総平均", "企業向けサービス価格指数（日本）", "日本銀行 企業向けサービス価格指数", "指数（2020年=100）"),
    ("japan-new-loan-rate", "IR04", "DLLR2CIDBNL1", False, "新規/総合/国内銀行", "貸出約定平均金利（新規・国内銀行）", "日本銀行 貸出約定平均金利", "％（年率）"),
    ("japan-bank-lending", "MD13", "FAAPOBAL1", False, "総貸出平残（銀行計）", "貸出残高（日本・銀行計・平均残高）", "日本銀行 貸出・預金動向", "億円"),
    ("japan-money-stock", "MD02", "MAM1NAM2M2MO", False, "Ｍ２", "マネーストック・M2（日本・平均残高）", "日本銀行 マネーストック", "億円"),
    ("boj-tankan-di-nonmanufacturing", "CO", "TK99F2000601GCQ01000", True, "業況/大企業/非製造業", "業況判断DI（日銀短観・大企業非製造業）", "日本銀行 短観（全国企業短期経済観測調査）", "％ポイント"),
    ("boj-tankan-di-small-manufacturing", "CO", "TK99F1000601GCQ03000", True, "業況/中小企業/製造業", "業況判断DI（日銀短観・中小企業製造業）", "日本銀行 短観（全国企業短期経済観測調査）", "％ポイント"),
]


MOF, METI, MLIT, MHLW = "財務省 貿易統計", "経済産業省 商業動態統計", "国土交通省 建築着工統計", "厚生労働省 毎月勤労統計調査"
RETAIL_UNIT = "指数（2020年=100・季節調整なし）"
# JCE-424, one row each: id, name, source, listing page, unit, and how to read it.
ESTAT_SERIES = [
    ("japan-real-wages", "実質賃金指数（日本）", MHLW, MAIKIN_LISTING, "指数（2020年平均=100）", lambda: wage_observations(wage_tables(), "実質賃金指数", "消費者物価指数（持家の帰属家賃を除く総合）")),
    ("japan-cash-earnings", "賃金指数・現金給与総額（日本・名目）", MHLW, MAIKIN_LISTING, "指数（2020年平均=100）", lambda: wage_observations(wage_tables(), "賃金指数")),
    ("japan-household-spending", "家計の消費支出（日本・二人以上の世帯）", "総務省 家計調査", HOUSEHOLD_LISTING, "円（1世帯あたり・1か月・名目）", lambda: household_observations(household_rows())),
    ("japan-exports-motor-vehicles", "輸出額・自動車（通関）", MOF, TRADE_LISTING, "千円", lambda: trade_observations(TRADE_LISTING, "MOTOR VEHICLES")),
    ("japan-exports-vehicle-parts", "輸出額・自動車の部分品（通関）", MOF, TRADE_LISTING, "千円", lambda: trade_observations(TRADE_LISTING, "PARTS OF MOTOR VEHICLES")),
    ("japan-exports-semiconductors", "輸出額・半導体等電子部品（通関）", MOF, TRADE_LISTING, "千円", lambda: trade_observations(TRADE_LISTING, "SEMICONDUCTORS ETC")),
    ("japan-exports-semiconductor-machinery", "輸出額・半導体等製造装置（通関）", MOF, TRADE_LISTING, "千円", lambda: trade_observations(TRADE_LISTING, "SEMICON MACHINERY ETC")),
    ("japan-exports-steel", "輸出額・鉄鋼（通関）", MOF, TRADE_LISTING, "千円", lambda: trade_observations(TRADE_LISTING, "IRON AND STEEL PRODUCTS")),
    ("japan-exports-chemicals", "輸出額・化学製品（通関）", MOF, TRADE_LISTING, "千円", lambda: trade_observations(TRADE_LISTING, "CHEMICALS")),
    ("japan-exports-asia", "輸出額・アジア向け（通関）", MOF, TRADE_REGION_LISTING, "千円", lambda: trade_observations(TRADE_REGION_LISTING, "ASIA CONTINENT", "Exports")),
    ("japan-exports-north-america", "輸出額・北米向け（通関）", MOF, TRADE_REGION_LISTING, "千円", lambda: trade_observations(TRADE_REGION_LISTING, "NORTH AMERICA CONTINENT", "Exports")),
    ("japan-exports-europe", "輸出額・ヨーロッパ向け（通関）", MOF, TRADE_REGION_LISTING, "千円", lambda: trade_observations(TRADE_REGION_LISTING, "EUROPE CONTINENT", "Exports")),
    ("japan-imports", "輸入額（通関）", MOF, TRADE_IMPORT_LISTING, "千円", lambda: trade_observations(TRADE_IMPORT_LISTING, "Grand Total")),
    ("japan-imports-mineral-fuels", "輸入額・鉱物性燃料（通関）", MOF, TRADE_IMPORT_LISTING, "千円", lambda: trade_observations(TRADE_IMPORT_LISTING, "MINERAL FUELS")),
    ("japan-imports-food", "輸入額・食料品（通関）", MOF, TRADE_IMPORT_LISTING, "千円", lambda: trade_observations(TRADE_IMPORT_LISTING, "FOODSTUFF")),
    ("japan-imports-medical-products", "輸入額・医薬品（通関）", MOF, TRADE_IMPORT_LISTING, "千円", lambda: trade_observations(TRADE_IMPORT_LISTING, "MEDICAL PRODUCTS")),
    ("japan-retail-sales", "小売業販売額指数（日本）", METI, RETAIL_LISTING, RETAIL_UNIT, lambda: retail_index_observations("業種別商業販売額指数", ["小売業計"])),
    ("japan-retail-department-stores", "百貨店販売額指数（日本）", METI, RETAIL_LISTING, RETAIL_UNIT, lambda: retail_index_observations("百貨店・スーパー商品別販売額指数", ["合計", "百貨店"])),
    ("japan-retail-supermarkets", "スーパー販売額指数（日本）", METI, RETAIL_LISTING, RETAIL_UNIT, lambda: retail_index_observations("百貨店・スーパー商品別販売額指数", ["合計", "スーパー"])),
    ("japan-retail-convenience-stores", "コンビニエンスストア販売額指数（日本）", METI, RETAIL_LISTING, RETAIL_UNIT, lambda: retail_index_observations("コンビニエンスストア商品別販売額指数", ["合計"])),
    ("japan-housing-starts", "新設住宅着工戸数（日本）", MLIT, HOUSING_LISTING, "戸（季節調整なし）", lambda: housing_observations("総計")),
    ("japan-housing-starts-owner", "新設住宅着工戸数・持家（日本）", MLIT, HOUSING_LISTING, "戸（季節調整なし）", lambda: housing_observations("持家")),
    ("japan-housing-starts-rental", "新設住宅着工戸数・貸家（日本）", MLIT, HOUSING_LISTING, "戸（季節調整なし）", lambda: housing_observations("貸家")),
    ("japan-housing-starts-for-sale", "新設住宅着工戸数・分譲住宅（日本）", MLIT, HOUSING_LISTING, "戸（季節調整なし）", lambda: housing_observations("分譲住宅")),
]


# --------------------------------------------------------------------------
# Cabinet Office (ESRI): the quarterly national accounts, machinery orders and the composite indexes (JCE-442).
# File names carry the release, so each is found on its own page and then checked by the headings inside.
# --------------------------------------------------------------------------

ESRI = "https://www.esri.cao.go.jp"
GDP_PAGE = f"{ESRI}/jp/sna/sokuhou/sokuhou_top.html"
ORDERS_PAGE = f"{ESRI}/jp/stat/juchu/juchu.html"
CYCLE_PAGE = f"{ESRI}/jp/stat/di/di.html"


@once
def linked(page: str, pattern: str) -> str:
    """The one address on the page whose link matches; two would mean the page has changed."""
    found = sorted({urljoin(page, h) for h in re.findall(r'href="([^"]+)"', fetch(page).decode("utf-8", errors="replace")) if re.search(pattern, h)})
    if len(found) != 1:
        raise SystemExit(f"{page} has {len(found)} links matching {pattern}")
    return found[0]


@once
def gdp_rows(table: str) -> list[list[str]]:
    return list(csv.reader(io.StringIO(fetch(linked(linked(GDP_PAGE, r"/gdemenuja\.html$"), rf"/{table}\d{{4}}\.csv$")).decode("cp932"))))


def gdp_observations(table: str, title: str, heading: str) -> list[tuple[str, float]]:
    rows = gdp_rows(table)
    if title not in rows[0][0] or rows[2].count(heading) != 1:
        raise SystemExit(f"GDP table {table} is not {title} with one column {heading}")
    column, year, observations = rows[2].index(heading), None, []
    for row in rows[6:]:
        quarter = re.fullmatch(r"(?:(\d{4})/)?\s*(\d{1,2})-\s*\d{1,2}\.", row[0].strip()) if row else None
        if not quarter:
            continue
        year = int(quarter.group(1)) if quarter.group(1) else year
        if year is not None and year >= START_YEAR:
            observations.append((f"{year:04d}-{int(quarter.group(2)):02d}-01", float(row[column].replace(",", ""))))
    for (before, _), (after, _) in zip(observations, observations[1:]):
        if (int(after[:4]) * 12 + int(after[5:7])) - (int(before[:4]) * 12 + int(before[5:7])) != 3:
            raise SystemExit(f"GDP table {table} has a gap after {before}")
    return observations


def orders_observations() -> list[tuple[str, float]]:
    data = fetch(linked(ORDERS_PAGE, r"chouki-1\.xlsx$"))
    rows = [values for _number, values in read_xlsx(data, next(s for s in sheet_titles(data) if s.startswith("季調・月次")))]
    # 民需（船舶・電力を除く）: the heading runs over three rows, and the same words stand under 非製造業 further right.
    top = [i for i, v in enumerate(rows[3]) if re.sub(r"\s", "", str(v or "")) == "民需"]
    under = [i for i, v in enumerate(rows[4]) if "船舶・電力" in str(v or "")]
    maker = next((i for i, v in enumerate(rows[3]) if re.sub(r"\s", "", str(v or "")) == "製造業"), None)
    if len(top) != 1 or maker is None or [i for i in under if top[0] < i < maker] != under[:1]:
        raise SystemExit("machinery orders: the column 民需（船舶・電力を除く） is not where it was")
    return monthly_rows(rows, 1, 2, under[0], "machinery orders", 0)


def cycle_observations(pattern: str, heading: str) -> list[tuple[str, float]]:
    data = fetch(linked(CYCLE_PAGE, pattern))
    rows = [values for _number, values in read_xlsx(data, sheet_titles(data)[0])]
    header = next((r for r in rows[:6] if str(r[0] or "").startswith("時間軸コード")), None) or []
    columns = [i for i, v in enumerate(header) if str(v or "").strip() == heading]
    # 一致指数 stands three times: ＣＩ, ＣＩ without the outlier treatment, and ＤＩ. The first is the headline.
    if not columns or (len(columns) > 1 and "ＣＩ指数" not in str(rows[0][columns[0]])):
        raise SystemExit(f"business conditions file has no {heading}")
    return monthly_rows(rows, 1, 2, columns[0], heading, 1)


def monthly_rows(rows: list[list], year: int, month: int, column: int, name: str, digits: int) -> list[tuple[str, float]]:
    found = []
    for values in rows:
        if len(values) <= column or not re.fullmatch(r"\d{4}", str(values[year] or "").split(".")[0]) or not isinstance(values[column], (int, float)):
            continue
        key = (int(float(values[year])), int(float(values[month])))
        if key[0] >= START_YEAR:
            found.append((key, round(values[column], digits)))
    require_every_month(name, [key for key, _ in found])
    return [(f"{y:04d}-{m:02d}-01", int(v) if digits == 0 else v) for (y, m), v in found]


SNA, SNA_REAL = "内閣府 国民経済計算（四半期別GDP速報）", "10億円（2020暦年連鎖価格・季節調整済年率）"
CYCLE = "内閣府 景気動向指数"
# id, name, source, page, unit, frequency, how to read it
CABINET_SERIES = [
    ("japan-nominal-gdp", "名目GDP（日本）", SNA, GDP_PAGE, "10億円（季節調整済年率）", "quarterly", lambda: gdp_observations("gaku-mk", "名目季節調整系列", "国内総生産(支出側)")),
    ("japan-gdp-deflator", "GDPデフレーター（日本）", SNA, GDP_PAGE, "指数（2020暦年=100・季節調整済）", "quarterly", lambda: gdp_observations("def-qk", "デフレーター季節調整系列", "国内総生産(支出側)")),
    ("japan-private-consumption", "民間最終消費支出（日本・実質）", SNA, GDP_PAGE, SNA_REAL, "quarterly", lambda: gdp_observations("gaku-jk", "実質季節調整系列", "民間最終消費支出")),
    ("japan-business-investment", "民間企業設備投資（日本・実質）", SNA, GDP_PAGE, SNA_REAL, "quarterly", lambda: gdp_observations("gaku-jk", "実質季節調整系列", "民間企業設備")),
    ("japan-public-investment", "公的固定資本形成・公共投資（日本・実質）", SNA, GDP_PAGE, SNA_REAL, "quarterly", lambda: gdp_observations("gaku-jk", "実質季節調整系列", "公的固定資本形成")),
    ("japan-machinery-orders", "機械受注（日本・船舶と電力を除く民需）", "内閣府 機械受注統計調査", ORDERS_PAGE, "百万円（季節調整済）", "monthly", orders_observations),
    ("japan-business-conditions-coincident", "景気動向指数・CI一致指数（日本）", CYCLE, CYCLE_PAGE, "指数（2020年=100）", "monthly", lambda: cycle_observations(r"/?\d{4}ci\.xlsx$", "一致指数")),
    ("japan-business-conditions-leading", "景気動向指数・CI先行指数（日本）", CYCLE, CYCLE_PAGE, "指数（2020年=100）", "monthly", lambda: cycle_observations(r"/?\d{4}ci\.xlsx$", "先行指数")),
    ("japan-consumer-confidence", "消費者態度指数（日本）", "内閣府 消費動向調査（景気動向指数の採用系列）", CYCLE_PAGE, "指数（0〜100・季節調整済）", "monthly", lambda: cycle_observations(r"/?\d{4}ci1\.xlsx$", "消費者態度指数")),
]


def cabinet_series(row: tuple):
    indicator_id, name, source, url, unit, frequency, observations = row

    def series() -> None:
        write_snapshot({"id": indicator_id, "name": name, "source": {"name": source, "url": url}, "unit": unit, "frequency": frequency}, observations())

    series.__name__ = indicator_id
    return series


def estat_series(row: tuple):
    indicator_id, name, source, url, unit, observations = row

    def series() -> None:
        write_snapshot({"id": indicator_id, "name": name, "source": {"name": source, "url": url}, "unit": unit, "frequency": "monthly"}, observations())

    series.__name__ = indicator_id
    return series


def boj_series(row: tuple):
    indicator_id, db, code, quarterly, expected, name, source, unit = row

    def series() -> None:
        time.sleep(1)  # the API asks callers not to come in bursts
        result, observations = boj_observations(db, code, quarterly)
        if result.get("SERIES_CODE") != code or expected not in str(result.get("NAME_OF_TIME_SERIES_J", "")):
            raise SystemExit(f"BOJ {db} {code}: series name mismatch")
        write_snapshot(
            {"id": indicator_id, "name": name, "source": {"name": source, "url": BOJ_SITE}, "unit": unit, "frequency": "quarterly" if quarterly else "monthly"},
            observations,
            boj_published(result),
        )

    series.__name__ = indicator_id
    return series


SERIES = [japan_cpi, japan_cgpi, japan_industrial_production, japan_capacity_utilization, japan_job_offers_ratio, japan_exports, japan_current_account, boj_tankan_di, *map(boj_series, BOJ_SERIES), *map(estat_series, ESTAT_SERIES), *map(cabinet_series, CABINET_SERIES)]


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    failed = 0
    # A hand run may name the series it wants; the schedule names none and reads them all.
    chosen = [s for s in SERIES if not sys.argv[1:] or s.__name__.replace("_", "-") in sys.argv[1:]]
    for series in chosen:
        indicator_id = series.__name__.replace("_", "-")
        begin()
        try:
            series()
            attempted(indicator_id)
        except (Exception, SystemExit) as error:
            # One publisher's trouble must not hold back the rest: this series keeps its committed snapshot and date.
            failed += 1
            attempted(indicator_id, error)
            print(f"::warning::{series.__name__} not refreshed: {error}")
    return 1 if failed == len(chosen) else 0


if __name__ == "__main__":
    sys.exit(main())
