#!/usr/bin/env python3
"""
Which filings print the figures an entry cites a 訂正有価証券報告書 for (JCE-368)? Reads both PDFs and writes
pipeline/original-prints.json, by the correction's docId:

  original   the correction does not print them; `original` — the filing it corrects, or an earlier correction of
             it — does, and none is different there
  correction the correction prints them itself; the filing it corrects may print the figures before the correction
  unread     neither could be read; nothing is concluded

  python3 scripts/quality/original-prints.py --pdf-dir <dir>
"""
import argparse, collections, glob, importlib.util, json, os, re

spec = importlib.util.spec_from_file_location("sample", os.path.join(os.path.dirname(__file__), "accuracy-sample.py"))
sample = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sample)

a = argparse.ArgumentParser()
a.add_argument("--pdf-dir", required=True)
folder = a.parse_args().pdf_dir
os.makedirs(folder, exist_ok=True)
index = json.load(open("pipeline/amendments-index.json"))["byParent"]
parent = {x["docID"]: original for original, amendments in index.items() for x in amendments}
OUT = "pipeline/original-prints.json"
known = json.load(open(OUT)) if os.path.exists(OUT) else {}
for file in sorted(glob.glob("src/data/companies/*.json")):
    c = json.load(open(file))
    for s in c["sources"]:
        doc = s.get("docId")
        if not s["title"].startswith("訂正有価証券報告書") or doc not in parent or known.get(doc, {}).get("prints", "unread") != "unread":
            continue
        if not any(s["id"] in r["sourceIds"] for r in c["financials"]):
            continue
        try:
            read = lambda d: collections.Counter(v["result"] for v in sample.compare(c, s["id"], [sample.cells(sample.open_filing(d, folder))]))
            own = read(doc)
            verdict, printed, before = "correction" if own["match"] else "unread", None, None
            if verdict == "unread":
                # Corrected more than once: the newest earlier document whose figures all agree is the one that prints them.
                chain = [x["docID"] for x in sorted(index[parent[doc]], key=lambda x: x["submitDateTime"])]
                for earlier in [*reversed(chain[: chain.index(doc)]), parent[doc]]:
                    before = read(earlier)
                    if before["match"] and not before["differs"]:
                        verdict, printed = "original", earlier
                        break
                    if before["match"] or before["differs"]:
                        break  # it prints figures, and not these
        except Exception as error:
            print(c["id"], doc, error, flush=True)
            continue
        known[doc] = {"prints": verdict, **({"original": printed} if printed else {})}
        print(c["id"], doc, verdict, dict(own), printed, dict(before or {}), flush=True)
        json.dump(known, open(OUT, "w"), ensure_ascii=False, indent=1, sort_keys=True)
print(collections.Counter(v["prints"] for v in known.values()))
