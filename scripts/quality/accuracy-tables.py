#!/usr/bin/env python3
"""
The PDF check of accuracy-sample.py (JCE-367) for the tables beside the five-year figures (JCE-382): 大株主の状況,
従業員の状況 (提出会社), 地域ごとの売上高, the rows of the 損益計算書 and 貸借対照表, and 事業別の売上高 (JCE-387). Same companies, same rule: a value is `match` only when what names it and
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
    # A correction prints the table twice, 訂正前 and 訂正後: only the second counts.
    lines = lines[max((i for i, x in enumerate(lines) if re.fullmatch(r"[（(<＜]?訂正後[）)>＞]?", x[1])), default=0):]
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


NOTE_MARK = re.compile(r"(?:注?[※＊][０-９]+[、,，・ ]*)+|^[（(]注[０-９]*[）)]")
AMOUNT = re.compile(r"^[△▲\-−]?\d[\d,]*$")
# IFRS filers print what is subtracted with △; the entry keeps its size, and its role says it is a cost.
COST = re.compile(r"cost|expense|loss|tax")
STATEMENT_UNIT = re.compile(r"単位:?(百万円|千円|円)")
signed = lambda s: int(re.sub(r"[^\d]", "", s)) * (-1 if s[0] in "△▲-−" else 1)


# 「営業利益又は営業損失(△)」 and 「当期純損失(△)」 are the same row in a year of profit and one of loss.
result = lambda s: re.sub(r"又は.*$", "", s)


def statements(pdf, record, solo, previous):
    """損益計算書 and 貸借対照表 of the newest year on file: each row under its own name, in the last column — or the one
    before it, when the filing is the next year's and prints that year beside its own."""
    title = re.compile(r"【((?:要約)?(?:四半期)?(連結)?[^】]*(?:損益|包括利益|貸借対照表|財政状態)[^】]*)】")
    out, pages = [], []
    unit, inside = None, False
    # A statement ends where the next heading starts; the 提出会社's own statements stand under titles without 連結.
    for page in pdf.pages(len(pdf) // 4):
        kept = []
        for _, ws in lines_of(page):
            s = nfkc("".join(w[4] for w in ws))
            head = title.search(s)
            if head:
                inside = bool(head[2]) != solo
            elif "【" in s:
                inside = False
            unit = m[1] if (m := STATEMENT_UNIT.search(s)) else unit
            if inside:
                kept.append((s, ws))
        if kept:
            pages.append((page.number + 1, unit, kept))
    rows = []
    for number, unit, lines in pages:
        if not unit:
            continue
        for s, ws in lines:
            # A note's number is glued to the amount, ※１47,692,294, and only its full-width digits tell the two apart.
            tokens = [(w, unicodedata.normalize("NFKC", NOTE_MARK.sub("", w[4])).strip()) for w in ws]
            amounts = [(w, x) for w, x in tokens if AMOUNT.match(x) and w[0] > 200]
            if amounts:
                name = "".join(x for w, x in tokens if w[2] <= amounts[0][0][0] and not re.match(r"^[※*]\d*", x))
                rows.append((fold(re.sub(r"[※*]\d*(,\d+)*", "", name)), signed(amounts[-2 if previous and len(amounts) > 1 else -1][1]) * base.FACTOR[unit], number))
    for block in ("incomeStatement", "balanceSheet"):
        for item in record.get(block) or []:
            if item.get("amount") is None:
                continue
            # The breakdown of 販売費及び一般管理費 is printed in a note, not in the statement.
            if item["role"] == "sga-item":
                continue
            name = fold(item["label"])
            # A subtotal is printed as 「…合計」, and 税引前利益 of a group as 税金等調整前.
            names = {name, name + "合計", name.replace("税引前", "税金等調整前", 1)}
            # 「電子記録債権、流動資産」 is one standard name for a row printed 「電子記録債権」 under 流動資産.
            # Without its section the name may be another row's, so it can agree with an amount but never disagree.
            head = fold(re.sub(r"、[^、]+$", "", item["label"]))
            named = [r for r in rows if r[0] in names or result(r[0]) in names]
            hit = [r for r in rows if (r in named or r[0] == head) and ( r[1] == item["amount"] or COST.search(item["role"]) and r[1] == -item["amount"])]
            if hit:
                out.append(("match", hit[0][2], item["label"]))
            # 「その他」 stands in several places: only a name printed on one row alone can disagree.
            elif len(named) == 1:
                out.append(("differs", list(named[0]), [item["label"], item["amount"]]))
            else:
                out.append(("unread", None, item["label"]))
    return out


def segments(pdf, record, names):
    """事業別の売上高: every segment's amount on one row, each under the segment's own name."""
    items = [i for i in record["items"] if i.get("amount") is not None]
    # The table's heading often leaves out the 「事業」 that the prose uses for the same segment.
    plain = lambda s: fold(s).replace("事業", "")
    best = None
    for page in pdf.pages(len(pdf) // 4):
        text = nfkc(page.get_text())
        if "セグメント" not in text or not STATEMENT_UNIT.search(text):
            continue
        factor = base.FACTOR[STATEMENT_UNIT.search(text)[1]]
        lines = lines_of(page)
        want = {f"{i['amount'] // factor:,}": i for i in items if i["amount"] % factor == 0}
        for at, (y, ws) in enumerate(lines):
            here = {nfkc(w[4]): w for w in ws if AMOUNT.match(nfkc(w[4]))}
            hits = [k for k in want if k in here]
            if not hits:
                continue
            centre = lambda w: (w[0] + w[2]) / 2
            numbers = sorted(centre(w) for w in here.values())
            gap = min((b - a for a, b in zip(numbers, numbers[1:]) if b - a > 15), default=70)
            got = 0
            for k in hits:
                name = plain(names.get(want[k]["businessId"], ""))
                above = "".join(w[4] for yy, l in lines[:at] if y - yy < 160 for w in l if abs(centre(w) - centre(here[k])) < gap / 2 and not AMOUNT.match(nfkc(w[4])))
                left = "".join(w[4] for w in ws if w[2] < here[k][0])
                got += bool(name) and (name in plain(above) or name in plain(left))
            if best is None or got > best[0]:
                best = (got, page.number + 1)
    return [("match", best[1], i["businessId"]) for i in items] if best and best[0] == len(items) else [("unread", None, i["businessId"]) for i in items]


TABLES = ("shareholders", "workforce", "regional", "statements", "segments")


def one(args):
    c, folder, holders = args
    out = {"id": c["id"], "shareholders": [], "workforce": [], "regional": [], "statements": [], "segments": []}
    docs = {s["id"]: s.get("docId") for s in c["sources"]}
    jobs = []
    if holders and holders.get("majorShareholders", {}).get("rows"):
        jobs.append(("shareholders", holders["source"]["docId"], lambda p: shareholders(p, holders)))
    if c.get("workforce"):
        jobs.append(("workforce", docs.get(c["workforce"]["sourceIds"][0]), lambda p: workforce(p, c["workforce"])))
    if c.get("regionalRevenue"):
        jobs.append(("regional", docs.get(c["regionalRevenue"]["sourceIds"][0]), lambda p: regions(p, c["regionalRevenue"])))
    if c.get("financialStatements"):
        latest = max(c["financialStatements"], key=lambda f: f["periodEnd"])
        newest = max(r["periodEnd"] for r in c["financials"])
        solo = any(r["periodEnd"] == latest["periodEnd"] and str(r.get("revenueBasis", "")).startswith("提出会社単体") for r in c["financials"])
        jobs.append(("statements", latest.get("docId"), lambda p: statements(p, latest, solo, latest["periodEnd"] < newest)))
    if c.get("segmentRevenue"):
        names = {b["id"]: b["name"] for b in c.get("businesses", [])}
        jobs.append(("segments", docs.get(c["segmentRevenue"]["sourceIds"][0]), lambda p: segments(p, c["segmentRevenue"], names)))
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
        for table in TABLES:
            if f"{e['id']}:{table}" in args.misread.split(","):
                misread += sum(v[0] == "differs" for v in e[table])
                e[table] = [("unread", v[1], v[2]) if v[0] == "differs" else v for v in e[table]]
    counts = {t: dict(collections.Counter(v[0] for e in companies for v in e[t])) for t in TABLES}
    json.dump({"seed": args.seed, "population": total, "counts": counts, "companies": companies}, open(args.out, "w"), ensure_ascii=False, indent=1)
    if args.write:
        shown = {"measuredAt": datetime.date.today().isoformat(), "companies": len(companies), "misread": misread,
                 "tables": {t: {"companies": sum(bool(e[t]) for e in companies), **{k: c.get(k, 0) for k in ("match", "differs", "unread")}} for t, c in counts.items()}}
        open("src/data/data-accuracy-tables.json", "w").write(json.dumps(shown, ensure_ascii=False, indent=2) + "\n")
    print(len(companies), counts, "errors", [x for e in companies for x in e.get("errors", [])][:5])


if __name__ == "__main__":
    main()
