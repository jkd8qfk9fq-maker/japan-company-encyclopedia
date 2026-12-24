#!/usr/bin/env python3
"""
The PDF check of accuracy-sample.py (JCE-367) for the tables beside the five-year figures (JCE-382): 大株主の状況,
従業員の状況 (提出会社) and 地域ごとの売上高. Same companies, same rule: a value is `match` only when what names it and
the number both agree on the page; what the layout does not let the script read is `unread`, never counted as right.

  python3 scripts/quality/accuracy-tables.py --pdf-dir <dir> --out <file.json> [--size 300] [--seed 20261226] [--ids a,b] [--write]
"""
import argparse, collections, datetime, glob, importlib.util, json, os, re, unicodedata
from concurrent.futures import ProcessPoolExecutor

spec = importlib.util.spec_from_file_location("accuracy_sample", os.path.join(os.path.dirname(__file__), "accuracy-sample.py"))
base = importlib.util.module_from_spec(spec)
spec.loader.exec_module(base)

nfkc = lambda s: re.sub(r"\s", "", unicodedata.normalize("NFKC", s))
# Names are printed with either form of a dash, bracket or company mark; what is compared is the letters and digits.
fold = lambda s: re.sub(r"[^\w]", "", nfkc(s).replace("㈱", "株式会社").replace("(株)", "株式会社").replace("ー", "")).lower()
DECIMAL = re.compile(r"^\d{1,3}\.\d+$")
INTEGER = re.compile(r"^\d[\d,]*$")


def lines_of(page):
    rows = []
    for w in sorted(page.get_text("words"), key=lambda w: ((w[1] + w[3]) / 2, w[0])):
        y = (w[1] + w[3]) / 2
        if rows and abs(rows[-1][0] - y) < 3.5:
            rows[-1][1].append(w)
        else:
            rows.append([y, [w]])
    return [(y, sorted(ws, key=lambda w: w[0])) for y, ws in rows]


def section(pdf, start, stop, pages=3):
    """The lines from the heading `start` to the first line matching `stop`, page by page: [(page number, lines)]."""
    out, inside = [], False
    for page in pdf:
        if not inside and not re.search(start.split("}", 1)[-1], nfkc(page.get_text())):
            continue
        kept = []
        for y, ws in lines_of(page):
            t = nfkc("".join(w[4] for w in ws))
            if not inside and re.search(start, t):
                inside = True
            elif inside and re.search(stop, t):
                out.append((page.number + 1, kept))
                return out
            if inside:
                kept.append((y, ws))
        if inside:
            out.append((page.number + 1, kept))
            if len(out) == pages:
                return out
    return out


def shareholders(pdf, block):
    """Each registered holder: its name, its shares in the table's unit and its percentage, on one row of the table."""
    found, scale = [], None
    for page, lines in section(pdf, r"^.{0,4}【大株主の状況】", r"【議決権の状況】|【発行済株式】"):
        if scale is None:
            unit = re.search(r"\((千株|百株|百万株|株)\)", "".join(nfkc("".join(w[4] for w in ws)) for _, ws in lines))
            scale = {"千株": 1000, "百株": 100, "百万株": 1_000_000, "株": 1}.get(unit[1]) if unit else None
        numbers = []
        # Where the address column starts: the first place right of the names where several lines begin a word.
        starts = collections.Counter(round(w[0]) for _, ws in lines for w in ws if w[0] > 110 and re.search(r"[都道府県市区]|\d", w[4]))
        address = min((x for x, n in starts.items() if n >= 3), default=200) - 3
        for y, ws in lines:
            tokens = [(w, unicodedata.normalize("NFKC", w[4]).strip()) for w in ws]
            percent = [(w, t) for w, t in tokens if DECIMAL.match(t)]
            if not percent:
                continue
            shares = [(w, t) for w, t in tokens if INTEGER.match(t) and w[2] <= percent[-1][0][0] and w[0] > 200]
            if shares:
                numbers.append((y, shares[-1][0][0], int(shares[-1][1].replace(",", "")), percent[-1][1]))
        for i, (y, left, shares, percent) in enumerate(numbers):
            # A name and an address wrap above and below their numbers, up to half way to the next row.
            top = (numbers[i - 1][0] + y) / 2 if i else y - 45
            bottom = (numbers[i + 1][0] + y) / 2 if i + 1 < len(numbers) else y + 45
            words = [w for yy, ws in lines if top - 2 < yy < bottom + 2 for w in ws if w[2] < left]
            text = fold("".join(w[4] for w in words if w[0] < address))
            found.append((text, shares, percent, page))
    out = []
    for row in block["majorShareholders"]["rows"]:
        name, shares, percent = fold(row["name"]), int(row["shares"] or 0), (row.get("ratio") or {}).get("percent")
        if percent is None or not name:
            continue
        same_name = [f for f in found if name in f[0]]
        # Counts held back for a unit conflict are not published, so only the name and the percentage are compared.
        held = block["majorShareholders"].get("sharesConflict")
        agrees = lambda f: held or scale and f[1] == shares // scale or scale and f[1] == round(shares / scale)
        hit = [f for f in same_name if agrees(f) and float(f[2]) == float(percent)]
        if hit:
            out.append(("match", hit[0][3], row["name"]))
        # 「（信託口）」 and 「（信託口４）」 contain each other's names: different only when one row alone carries the name.
        elif len(same_name) == 1 and scale and same_name[0][0] == name:
            out.append(("differs", same_name[0], [row["name"], shares, percent]))
        else:
            out.append(("unread", None, row["name"]))
    return out


TENURE = re.compile(r"^(\d+)(?:年|ヶ年|か年)(?:(\d+)(?:か月|ヶ月|ヵ月|カ月|ケ月|箇月|月))?$")


def workforce(pdf, record):
    """提出会社の状況: 従業員数, 平均勤続年数 and 平均年間給与, each number under its own heading."""
    want = {k: record.get(k) for k in ("employees", "averageAnnualSalary", "averageTenureYears") if record.get(k) is not None}
    unread = [("unread", None, k) for k in want]
    lines, at_company = [], False
    for page, ls in section(pdf, r"^.{0,6}【従業員の状況】", r"【事業の状況】|【経営方針"):
        for _, ws in ls:
            t = nfkc("".join(w[4] for w in ws))
            at_company = at_company or bool(re.search(r"提出会社の(状況|従業員)", t))
            if at_company:
                lines.append((page, t, ws))
    centre = lambda w: (w[0] + w[2]) / 2
    for i, (page, t, ws) in enumerate(lines):
        around = [w for _, _, row in lines[max(0, i - 1): i + 2] for w in row]
        if not re.search("平均年[齢令]", t) or not any("平均勤続" in nfkc(w[4]) for w in around):
            continue
        head = {}
        for key, name in (("employees", "従業員数"), ("age", "平均年[齢令]"), ("averageTenureYears", "平均勤続"), ("averageAnnualSalary", "平均年間給与(?!の)")):
            hit = [w for w in around if re.search(name, nfkc(w[4]))]
            if hit:
                head[key] = centre(hit[0])
        near = "".join(x[1] for x in lines[i: i + 3])
        unit = re.search(r"\((百万円|千円|円)\)", near)
        if len(head) < 4:
            return unread
        for _, _, row in lines[i + 1: i + 6]:
            cells = collections.defaultdict(str)
            columns = sorted(head.items(), key=lambda h: h[1])
            for w in row:
                # The column after 平均年間給与 (its change on the year) lies further right than half a column.
                if centre(w) > head["averageAnnualSalary"] + 50:
                    continue
                cells[min(columns, key=lambda h: abs(h[1] - centre(w)))[0]] += nfkc(w[4])
            # 陸上従業員 and 海上従業員 have a row each: the row wanted is the company's own.
            if cells["employees"] and not re.match(r"^\d", cells["employees"]):
                continue
            if not re.match(r"^\d", cells["age"]) or not re.match(r"^\d", cells["averageAnnualSalary"]):
                continue
            got = {}
            m = re.match(r"^([\d,]+)(?:人|名)?(?:$|[\[(〔<{])", cells["employees"])
            got["employees"] = int(m[1].replace(",", "")) if m else None
            m = re.match(r"^([\d,]+)(百万円|千円|円)?$", cells["averageAnnualSalary"])
            factor = base.FACTOR.get((m and m[2]) or (unit and unit[1]) or "", 0)
            got["averageAnnualSalary"] = int(m[1].replace(",", "")) * factor if m and factor else None
            m = TENURE.match(cells["averageTenureYears"])
            if m:
                got["averageTenureYears"] = int(m[1]) if (record.get("averageTenureMonths") or 0) == int(m[2] or 0) else None
            else:
                m = re.match(r"^(\d+(?:\.\d+)?)年?$", cells["averageTenureYears"])
                got["averageTenureYears"] = float(m[1]) if m else None
            return [("unread", None, k) if got[k] is None else ("match", page, k) if got[k] == v else ("differs", [got[k], dict(cells), page], [k, v]) for k, v in want.items()]
        return unread
    return unread


def regions(pdf, record):
    """関連情報の地域ごとの売上高: every registered region, its amount under its own heading in the table's unit."""
    items = [i for i in record["items"] if i.get("amount") is not None]
    best = None
    for page in pdf.pages(len(pdf) // 3):
        t = nfkc(page.get_text())
        if "地域ごとの情報" not in t:
            continue
        lines = lines_of(page)
        for start, (_, ws) in enumerate(lines):
            if "地域ごとの情報" not in nfkc("".join(w[4] for w in ws)):
                continue
            block = lines[start: start + 24]
            unit = re.search(r"単位:?(百万円|千円|円)", nfkc("".join(w[4] for _, l in block for w in l)))
            if not unit:
                continue
            factor = base.FACTOR[unit[1]]
            words = [(w, nfkc(w[4]), y) for y, l in block for w in l]
            got = 0
            for item in items:
                name = fold(item["region"])
                want = f"{item['amount'] // factor:,}" if item["amount"] % factor == 0 else None
                numbers = [(w, y) for w, s, y in words if s == want]
                heads = [(w, y) for w, s, y in words if s and (fold(s) == name or name.startswith(fold(s)) and len(fold(s)) >= 2)]
                centre = lambda w: (w[0] + w[2]) / 2
                got += any(hy < y and abs(centre(h) - centre(w)) < 45 or abs(hy - y) < 4 and h[0] < w[0] for w, y in numbers for h, hy in heads)
            if best is None or got > best[0]:
                best = (got, page.number + 1)
    return [("match", best[1], i["region"]) for i in items] if best and best[0] == len(items) else [("unread", None, i["region"]) for i in items]


HOLDERS = {}


def one(args):
    c, folder, holders = args
    out = {"id": c["id"], "shareholders": [], "workforce": [], "regional": []}
    docs = {s["id"]: s.get("docId") for s in c["sources"]}
    jobs = []
    if holders and holders.get("majorShareholders", {}).get("rows"):
        jobs.append(("shareholders", holders["source"]["docId"], lambda p: shareholders(p, holders)))
    if c.get("workforce"):
        jobs.append(("workforce", docs.get(c["workforce"]["sourceIds"][0]), lambda p: workforce(p, c["workforce"])))
    if c.get("regionalRevenue"):
        jobs.append(("regional", docs.get(c["regionalRevenue"]["sourceIds"][0]), lambda p: regions(p, c["regionalRevenue"])))
    for name, doc, read in jobs:
        if not doc:
            continue
        try:
            out[name] = read(base.open_filing(doc, folder))
            # A partial correction prints only what it changes: the filing it corrects prints the rest (JCE-368).
            original = next((s["docId"] for s in c["sources"] if s["id"].endswith("-original") and docs.get(s["id"][: -len("-original")]) == doc), None)
            if original and all(v[0] == "unread" for v in out[name]):
                out[name] = read(base.open_filing(original, folder))
        except Exception as error:  # one unreadable file must not end the sample
            out.setdefault("errors", []).append(f"{name} {doc}: {error}")
    return out


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--pdf-dir", required=True); a.add_argument("--out", required=True)
    a.add_argument("--size", type=int, default=300); a.add_argument("--seed", type=int, default=20261226); a.add_argument("--ids")
    a.add_argument("--misread", default="", help="id:table pairs whose `differs` a person opened and found printed as registered")
    a.add_argument("--write", action="store_true")
    args = a.parse_args()
    chosen, total = base.sample(args.size, args.seed)
    if args.ids:
        chosen = [(("",), *x) for x in base.population() if x[0]["id"] in args.ids.split(",")]
    holders = {}
    for f in glob.glob("src/data/shareholders-*.json"):
        holders.update(json.load(open(f))["companies"])
    with ProcessPoolExecutor(4) as pool:
        companies = list(pool.map(one, [(x[1], args.pdf_dir, holders.get(x[1]["id"])) for x in chosen], chunksize=4))
    misread = 0
    for e in companies:
        for table in ("shareholders", "workforce", "regional"):
            if f"{e['id']}:{table}" in args.misread.split(","):
                misread += sum(v[0] == "differs" for v in e[table])
                e[table] = [("unread", v[1], v[2]) if v[0] == "differs" else v for v in e[table]]
    counts = {t: dict(collections.Counter(v[0] for e in companies for v in e[t])) for t in ("shareholders", "workforce", "regional")}
    json.dump({"seed": args.seed, "population": total, "counts": counts, "companies": companies}, open(args.out, "w"), ensure_ascii=False, indent=1)
    if args.write:
        shown = {"measuredAt": datetime.date.today().isoformat(), "companies": len(companies), "misread": misread,
                 "tables": {t: {"companies": sum(bool(e[t]) for e in companies), **{k: c.get(k, 0) for k in ("match", "differs", "unread")}} for t, c in counts.items()}}
        open("src/data/data-accuracy-tables.json", "w").write(json.dumps(shown, ensure_ascii=False, indent=2) + "\n")
    print(len(companies), counts, "errors", [x for e in companies for x in e.get("errors", [])][:5])


if __name__ == "__main__":
    main()
