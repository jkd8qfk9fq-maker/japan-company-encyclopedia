#!/usr/bin/env python3
"""
An independent check of the registered figures (JCE-367). The figures came from EDINET's XBRL; this reads the same
filing's PDF — the page a person would open — by the position of the words on it, and shares no code with the reader.

  pip install pymupdf
  python3 scripts/quality/accuracy-sample.py --pdf-dir <dir> --out <file.json> [--size 300] [--seed 20261226] [--ids a,b] [--write]

A value counts as `match` only when the number, its unit, its year column, its row label and its table (連結 /
提出会社) all agree with the entry. What the layout does not let the script read is `unread`, for a person to open:
never counted as right. Sampled by accounting standard, scope and size, so small groups are not left to luck.
"""
import argparse, collections, datetime, glob, json, os, random, re, sys, time, unicodedata, urllib.request

import pymupdf

FIELDS = [("revenue", "revenueLabel"), ("profit", "profitLabel"), ("netIncome", "netIncomeLabel"), ("totalAssets", "totalAssetsLabel"), ("netAssets", "netAssetsLabel"), ("employees", None)]
norm = lambda s: re.sub(r"[\s（）()・、,]+", "", unicodedata.normalize("NFKC", s))
# The unit stands in brackets, or alone at the end of the label column.
UNIT = re.compile(r"\(?(百万円|千円|円|人|名)(?=[)\[(、,:]|$)")
NUMBER = re.compile(r"^[△▲\-−]?\d[\d,]*$")


def population():
    for f in sorted(glob.glob("src/data/companies/*.json")):
        c = json.load(open(f))
        if c["status"]["state"] == "figures-only" or not c["financials"]:
            continue
        rec = max(c["financials"], key=lambda r: r["periodEnd"])
        cited = [s for s in c["sources"] if s["id"] in rec["sourceIds"] and s.get("docId") and "有価証券報告書" in s["title"]]
        if cited:
            # A partial correction prints only what it changes; the filing it corrects, cited beside it, prints the rest.
            yield c, rec, [cited[0], *(s for s in cited if s["id"] == cited[0]["id"] + "-original")]


def sample(size, seed):
    groups = collections.defaultdict(list)
    everyone = list(population())
    cuts = sorted(r["totalAssets"] or 0 for _, r, _ in everyone)
    third = [cuts[len(cuts) // 3], cuts[2 * len(cuts) // 3]]
    for item in everyone:
        r = item[1]
        solo = str(r.get("revenueBasis", "")).startswith("提出会社単体")
        band = sum((r["totalAssets"] or 0) >= t for t in third)
        groups[(r["accountingStandard"], "単体" if solo else "連結", ["小", "中", "大"][band])].append(item)
    rng = random.Random(seed)
    chosen = []
    for key in sorted(groups):
        members = groups[key]
        n = min(len(members), max(5, round(size * len(members) / len(everyone))))
        chosen += [(key, *m) for m in rng.sample(members, n)]
    return chosen, len(everyone)


PRINTED_MONTH = re.compile(r"\(?(20\d\d|令和\d+)年(\d{1,2})月\)?")
PERIOD_END = re.compile(r"至(20\d\d|令和\d+)年(\d{1,2})月\d+日")


def period_columns(words, pattern):
    """Where each year stands on its header line: (x centre, "2026-03"). The line's words may split a date anywhere."""
    chars = [(ch, w[0] + (w[2] - w[0]) * (k + 0.5) / len(w[4])) for w in words for k, ch in enumerate(w[4])]
    flat = [(c, x) for ch, x in chars for c in unicodedata.normalize("NFKC", ch) if not c.isspace()]
    out = []
    for m in pattern.finditer("".join(c for c, _ in flat).replace("令和元年", "令和1年")):
        year = int(m[1]) if m[1].isdigit() else 2018 + int(m[1][2:])
        out.append(((flat[m.start()][1] + flat[m.end() - 1][1]) / 2, f"{year}-{int(m[2] or 0):02d}"))
    return out


def cells(pdf):
    """Every number in the 主要な経営指標等の推移 tables: value, year column, unit, row label, table."""
    out = []
    scope, columns, unit = None, [], None
    seen_section = False
    for page in pdf.pages(0, min(len(pdf), 14)):
        words = sorted(page.get_text("words"), key=lambda w: ((w[1] + w[3]) / 2, w[0]))
        rows = []
        for w in words:
            y = (w[1] + w[3]) / 2
            if rows and abs(rows[-1][0] - y) < 3.5:
                rows[-1][1].append(w)
            else:
                rows.append([y, [w]])
        lines = [(y, sorted(ws, key=lambda w: w[0])) for y, ws in rows]
        texts = [unicodedata.normalize("NFKC", "".join(w[4] for w in ws)) for _, ws in lines]
        for i, ((y, ws), text) in enumerate(zip(lines, texts)):
            t = re.sub(r"\s", "", text)
            if "主要な経営指標等の推移" in t:
                seen_section = True
            if not seen_section:
                continue
            if re.search(r"^2【?沿革", t):
                return out
            if re.search(r"提出会社の(経営指標|状況)|当事業年度に係る(次に掲げる)?主要な経営指標", t):
                scope, columns = "単体", []
            elif re.search(r"連結経営指標|当連結会計年度に係る(次に掲げる)?主要な経営指標", t) and "作成して" not in t:
                scope, columns = "連結", []
            if t.startswith("決算年月"):
                columns = period_columns(ws, PRINTED_MONTH)
                continue
            # Banks print each column's period in place of 決算年月: 至2026年 on one line, ３月31日 on the next.
            if not columns and re.search(r"至(20|令和)", t):
                columns = period_columns(ws, PERIOD_END)
                if not columns and i + 1 < len(lines):
                    years = period_columns(ws, re.compile(r"至(20\d\d|令和\d+)年()"))
                    months = [m[1] for w in lines[i + 1][1] for m in [re.match(r"(\d{1,2})月\d+日", unicodedata.normalize("NFKC", w[4]))] if m]
                    if len(months) == len(years):
                        columns = [(x, year[:5] + f"{int(month):02d}") for (x, year), month in zip(years, months)]
                continue
            if not columns:
                continue
            left = columns[0][0] - (columns[1][0] - columns[0][0]) / 2 if len(columns) > 1 else columns[0][0] - 40
            # A long label wraps above and below its own numbers, so the lines next to it belong to it.
            # The unit is a word of its own; a wide first column (IFRS 移行日) can reach over it.
            names = lambda w: w[2] <= left + 6 or re.fullmatch(r"\((百万円|千円|円|人|名)\)", unicodedata.normalize("NFKC", w[4]).strip())
            near = [w for yy, other in lines if abs(yy - y) < 13 for w in other if names(w)]
            own = [w for w in ws if names(w)]
            label = skeleton("".join(w[4] for w in near))
            flat = lambda ws: re.sub(r"\s", "", unicodedata.normalize("NFKC", "".join(w[4] for w in ws)))
            u = UNIT.search(flat(own)) or UNIT.search(flat(near))
            # 〃 repeats the unit printed above it.
            if u:
                unit = u[1]
            elif any(NUMBER.match(unicodedata.normalize("NFKC", w[4]).strip()) for w in ws if w[0] >= left) and not re.search("[〃″\"]", flat(near)):
                unit = None
            for w in ws:
                token = unicodedata.normalize("NFKC", w[4]).strip()
                token = re.sub(r"^\(.*\)$", "", token)
                if w[0] < left - 2 or not NUMBER.match(token):
                    continue
                centre = (w[0] + w[2]) / 2
                year = min(columns, key=lambda c: abs(c[0] - centre))[1]
                n = int(re.sub(r"[^\d]", "", token)) * (-1 if token[0] in "△▲-−" else 1)
                out.append({"n": n, "year": year, "unit": unit, "label": label, "scope": scope, "page": page.number + 1})
    return out


FACTOR = {"百万円": 1_000_000, "千円": 1000, "円": 1, "人": 1, "名": 1}


def skeleton(label):
    """A row's name without what changes from year to year or line to line: 利益又は損失(△), the unit, a wrap."""
    name = re.sub(r"百万円|千円|[△▲〃\[\]]|又は|または|及び|および", "", norm(label)).replace("損失", "利益")
    return re.sub(r"((?:税引前|経常|当期純|当期|純)?利益)(?:\1)+", r"\1", name)


def check(value, label, year, scope, found):
    want = skeleton(label) if label else "従業員数"
    here = [c for c in found if c["year"] == year and (c["scope"] or scope) == scope]
    # A row counts as different only under its full name. The label as the entry keeps it may be the filing's words without the wrap; half of it is enough to name the row.
    row = [c for c in here if want in c["label"] or c["label"] and c["label"].find(want[: max(3, len(want) // 2)]) >= 0]
    exact = [c for c in row if c["n"] * FACTOR.get(c["unit"] or ("人" if label is None else ""), 0) == value]
    if exact:
        return "match", exact[0]["page"]
    row = [c for c in here if want in c["label"] and (c["unit"] or label is None)]
    return ("differs", [(c["n"], c["unit"], c["label"][:24], c["page"]) for c in row][:3]) if row else ("unread", None)


def open_filing(doc_id, folder):
    path = os.path.join(folder, doc_id + ".pdf")
    if not os.path.exists(path):
        urllib.request.urlretrieve(f"https://disclosure2dl.edinet-fsa.go.jp/searchdocument/pdf/{doc_id}.pdf", path + ".part")
        os.replace(path + ".part", path)
        time.sleep(1.5)
    return pymupdf.open(path)


def compare(c, source_id, read):
    """Every value the entry rests on `source_id`, checked in the first of the read documents that prints it."""
    values = []
    for r in c["financials"]:
        if source_id not in r["sourceIds"]:
            continue
        scope = "単体" if str(r.get("revenueBasis", "")).startswith("提出会社単体") else "連結"
        for field, name in FIELDS:
            if r.get(field) is None:
                continue
            for found in read:
                result, detail = check(r[field], r.get(name) if name else None, r["periodEnd"][:7], scope, found)
                if result != "unread":
                    break
            values.append({"field": field, "periodEnd": r["periodEnd"], "value": r[field], "result": result, "detail": detail})
    return values


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--pdf-dir", required=True); a.add_argument("--out", required=True)
    a.add_argument("--size", type=int, default=300); a.add_argument("--seed", type=int, default=20261226); a.add_argument("--ids"); a.add_argument("--write", action="store_true")
    # Companies whose `differs` a person opened and found printed as registered: a misreading, so `unread` — never `match`.
    a.add_argument("--misread", default="")
    args = a.parse_args()
    chosen, total = sample(args.size, args.seed)
    if args.ids:
        chosen = [(("", "", ""), *x) for x in population() if x[0]["id"] in args.ids.split(",")]
    os.makedirs(args.pdf_dir, exist_ok=True)
    companies = []
    for key, c, rec, docs in chosen:
        entry = {"id": c["id"], "docId": docs[0]["docId"], "group": "・".join(key), "values": []}
        companies.append(entry)
        try:
            read = [cells(open_filing(s["docId"], args.pdf_dir)) for s in docs]
        except Exception as error:  # one unreadable file must not end the sample
            entry["error"] = str(error)
            continue
        entry["values"] = compare(c, docs[0]["id"], read)
    misread = [v for e in companies if e["id"] in args.misread.split(",") for v in e["values"] if v["result"] == "differs"]
    for v in misread:
        v["result"] = "unread"
    counts = collections.Counter(v["result"] for e in companies for v in e["values"])
    json.dump({"seed": args.seed, "population": total, "companies": companies, "counts": counts}, open(args.out, "w"), ensure_ascii=False, indent=1)
    if args.write:
        # What the public page shows (src/app/data-quality).
        shown = {"measuredAt": datetime.date.today().isoformat(), "population": total, "companies": len(companies), "counts": {k: counts[k] for k in ("match", "differs", "unread")}, "misread": len(misread)}
        open("src/data/data-accuracy.json", "w").write(json.dumps(shown, ensure_ascii=False, indent=2) + "\n")
    print(len(companies), "companies", dict(counts), "errors", sum("error" in e for e in companies))


if __name__ == "__main__":
    main()
