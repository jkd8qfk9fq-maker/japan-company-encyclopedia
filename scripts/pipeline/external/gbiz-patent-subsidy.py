#!/usr/bin/env python3
"""gBizINFO 特許・補助金の段階取得 (JCE-446).

企業ページの「特許」「補助金」節の元データ src/data/gbiz-patent-subsidy.json を作る。
特許は全件を保存せず、件数・出願年別件数・FI分類上位・直近分に集計する
（トヨタ自動車は91,784件あり、生データ全件は持たない）。

取得は法人番号のある公開企業を証券コード順に、未取得分から --limit 社ずつ。
取得済みは data ファイルの checked に残るので、再実行で続きから進む。
403/429 が返ったら全体を止める（再試行しない）。

トークンは環境変数 GBIZINFO_TOKEN があれば直接API、なければ Muse の
custom.gbizinfo コネクタヘルパー経由（--helper）。値はログ・出力に書かない。
"""
import argparse, collections, concurrent.futures, glob, json, os, subprocess, sys, tempfile, time, urllib.request
from datetime import date

ROOT = os.path.join(os.path.dirname(__file__), "..", "..", "..")
DATA = os.path.join(ROOT, "src/data/gbiz-patent-subsidy.json")
HELPER = os.path.expanduser("~/workspace/custom-connectors/custom.gbizinfo/bin/gbizinfo.py")


class StopError(Exception):
    pass


def fetch_direct(corporate_number, category, token):
    url = f"https://api.info.gbiz.go.jp/hojin/v2/hojin/{corporate_number}/{category}"
    req = urllib.request.Request(url, headers={"Accept": "application/json", "X-hojinInfo-api-token": token})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        if e.code in (403, 429):
            raise StopError(f"gBizINFO が {e.code} を返したため停止します")
        raise


def fetch_helper(corporate_number, category, helper):
    with tempfile.NamedTemporaryFile(suffix=".json", delete=False) as f:
        path = f.name
    try:
        r = subprocess.run(
            [sys.executable, helper, "hojin", corporate_number, "--category", category, "--out", path],
            capture_output=True, text=True, timeout=180,
        )
        if r.returncode != 0:
            msg = (r.stderr or r.stdout or "").strip()[-300:]
            if "403" in msg or "429" in msg:
                raise StopError(f"gBizINFO が 403/429 を返したため停止します: {msg}")
            raise RuntimeError(msg or f"helper exit {r.returncode}")
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    finally:
        os.unlink(path)


def items(out, category):
    infos = out.get("hojin-infos") or []
    if not infos:
        return []
    return infos[0].get(category) or []


def aggregate_patent(rows):
    """特許だけを集計し、商標・意匠は件数だけ分ける。同じ登録番号の重複行は1件に数える。"""
    seen = set()
    unique = []
    for r in rows:
        key = (r.get("patent_type"), str(r.get("registration_number") or ""), r.get("title") or "")
        if key[1] and key in seen:
            continue
        seen.add(key)
        unique.append(r)
    rows = unique
    patents = [r for r in rows if r.get("patent_type") == "特許"]
    other = collections.Counter(r.get("patent_type") for r in rows if r.get("patent_type") != "特許")
    if not patents and not other:
        return None
    years = collections.Counter()
    for r in patents:
        d = r.get("application_date") or ""
        if len(d) >= 4 and d[:4].isdigit():
            years[d[:4]] += 1
    classes = collections.Counter()
    class_names = {}
    for r in patents:
        seen = set()
        for cl in r.get("classifications") or []:
            if not isinstance(cl, dict) or cl.get("コード名") != "FI分類":
                continue
            code = (cl.get("コード値") or "")[:4].strip()
            if code and code not in seen:
                seen.add(code)
                classes[code] += 1
                if cl.get("日本語"):
                    class_names[code] = cl["日本語"]
    recent = sorted(patents, key=lambda r: r.get("application_date") or "", reverse=True)[:8]
    return {
        "total": len(patents),
        **({"trademark": other["商標"]} if other.get("商標") else {}),
        **({"design": other["意匠"]} if other.get("意匠") else {}),
        "byYear": [{"year": int(y), "count": years[y]} for y in sorted(years)[-15:]],
        "topClasses": [
            {"code": code, "name": class_names.get(code, ""), "count": count}
            for code, count in classes.most_common(8)
        ],
        "recent": [
            {
                "registrationNumber": str(r.get("registration_number") or ""),
                "applicationDate": r.get("application_date") or "",
                "title": (r.get("title") or "").strip(),
            }
            for r in recent
            if r.get("title")
        ],
    }


def aggregate_subsidy(rows):
    out = []
    for r in rows:
        out.append(
            {
                "dateOfApproval": r.get("date_of_approval") or "",
                "title": (r.get("title") or "").strip(),
                "amount": str(r.get("amount")) if r.get("amount") not in (None, "") else None,
                "department": (r.get("government_departments") or "").strip(),
            }
        )
    out.sort(key=lambda r: r["dateOfApproval"], reverse=True)
    return out or None


def targets():
    rows = []
    for path in glob.glob(os.path.join(ROOT, "src/data/companies/*.json")):
        with open(path, encoding="utf-8") as f:
            d = json.load(f)
        if d.get("corporateNumber") and (d.get("status") or {}).get("state") == "published":
            rows.append((d.get("code") or "", d["id"], d["corporateNumber"]))
    return sorted(rows)


def load_data():
    if os.path.exists(DATA):
        with open(DATA, encoding="utf-8") as f:
            return json.load(f)
    return {"asOf": str(date.today()), "checked": [], "companies": {}}


def save_data(data):
    data["asOf"] = str(date.today())
    data["checked"] = sorted(set(data["checked"]))
    tmp = DATA + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    os.replace(tmp, DATA)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=100, help="今回取得する社数")
    ap.add_argument("--workers", type=int, default=3)
    ap.add_argument("--helper", default=HELPER)
    ap.add_argument("--refresh", action="store_true", help="取得済みも取り直す")
    args = ap.parse_args()

    token = os.environ.get("GBIZINFO_TOKEN")
    data = load_data()
    checked = set() if args.refresh else set(data["checked"])
    todo = [t for t in targets() if t[1] not in checked][: args.limit]
    print(f"対象 {len(todo)} 社（取得済み {len(checked)} 社）", flush=True)

    def work(t):
        code, company_id, corporate_number = t
        if token:
            patent = items(fetch_direct(corporate_number, "patent", token), "patent")
            subsidy = items(fetch_direct(corporate_number, "subsidy", token), "subsidy")
        else:
            patent = items(fetch_helper(corporate_number, "patent", args.helper), "patent")
            subsidy = items(fetch_helper(corporate_number, "subsidy", args.helper), "subsidy")
        entry = {}
        p = aggregate_patent(patent)
        s = aggregate_subsidy(subsidy)
        if p:
            entry["patent"] = p
        if s:
            entry["subsidy"] = s
        return company_id, entry

    done = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as ex:
        futures = {ex.submit(work, t): t for t in todo}
        for fut in concurrent.futures.as_completed(futures):
            try:
                company_id, entry = fut.result()
            except StopError as e:
                print(str(e), flush=True)
                save_data(data)
                for f in futures:
                    f.cancel()
                return 1
            except Exception as e:  # 1社の失敗で全体を止めない。checked に入れず次回再試行
                print(f"失敗 {futures[fut][1]}: {e}", flush=True)
                continue
            if entry:
                data["companies"][company_id] = entry
            else:
                data["companies"].pop(company_id, None)
            data["checked"].append(company_id)
            done += 1
            if done % 10 == 0:
                save_data(data)
                print(f"{done}/{len(todo)} 社", flush=True)
            time.sleep(0.2)
    save_data(data)
    print(f"完了 {done} 社、データのある会社 {len(data['companies'])} 社、取得済み計 {len(set(data['checked']))} 社")
    return 0


if __name__ == "__main__":
    sys.exit(main())
