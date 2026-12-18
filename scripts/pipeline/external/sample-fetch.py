#!/usr/bin/env python3
"""Phase 1 sample acquisition (docs/external-data-phase1.md): prove the external-data
foundation on real data without a bulk fetch.

- gBizINFO (custom.gbizinfo connection, purpose declared at registration: publishing
  法人・補助金・調達・表彰・認定・職場 information with attribution in the encyclopedia):
  25 companies spread evenly over the corporate-number holders by securities code,
  basic + subsidy + procurement + commendation + certification + workplace, plus a
  name search for 5 companies that have no corporate number yet (matching demo).
- e-Stat (custom.estat connection): one getStatsList and one small getStatsData,
  stored with the mandatory credit text.

Sequential, 0.6s between calls, stops immediately on 403/429. Writes
src/data/external-data.json (per-item records) and
pipeline/external-sample-report.json (counts, latency, matching outcomes).
An empty array from gBizINFO means "no record held", never "none received":
no zero records are stored. Runs only in the Muse environment (connector
surrogate credentials); the token/appId never appear here.
"""
import json, sys, time, unicodedata, urllib.request, urllib.error, urllib.parse, glob, os
sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import add_surrogate_to_request, url_with_surrogate_query_param, read_json_response

ROOT = os.path.join(os.path.dirname(__file__), "..", "..", "..")
TODAY = "2026-12-17"
GBIZ = "api.info.gbiz.go.jp"
ESTAT_CREDIT = "このサービスは、政府統計総合窓口(e-Stat)のAPI機能を使用していますが、サービスの内容は国によって保証されたものではありません。"
calls = []

class Stop(Exception):
    pass

def fetch(url, connector, hosts, query_param=False):
    if query_param:
        url = url_with_surrogate_query_param(url, connector, allowed_hosts=hosts)
    req = urllib.request.Request(url, headers={"Accept": "application/json"})
    if not query_param:
        add_surrogate_to_request(req, connector, allowed_hosts=hosts)
    t0 = time.time()
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            body = read_json_response(r)
            calls.append({"url": url.split("?")[0], "status": r.status, "seconds": round(time.time() - t0, 2)})
            return body
    except urllib.error.HTTPError as e:
        calls.append({"url": url.split("?")[0], "status": e.code, "seconds": round(time.time() - t0, 2)})
        if e.code in (403, 429):
            raise Stop(f"{e.code} at {url} — stopping the whole run")
        raise
    finally:
        time.sleep(0.6)

def gbiz(path):
    return fetch(f"https://{GBIZ}/hojin/v2{path}", "custom.gbizinfo", [GBIZ, "info.gbiz.go.jp"])

def record(company, category, item, value, status="officially-verified", period=None,
           published=None, basis=None, source_id="gbizinfo", url=None):
    r = {
        "companyId": company["id"], "corporateNumber": company["corporateNumber"],
        "sourceId": source_id, "sourceUrl": url or "https://info.gbiz.go.jp/",
        "dataCategory": category, "dataItem": item, "value": value,
        "valueKind": "printed", "retrievedAt": TODAY,
        "verificationStatus": status, "licenseClass": "government-standard-2.0",
    }
    if period: r["period"] = str(period)
    if published: r["publishedAt"] = str(published)[:10]
    if basis: r["basisNote"] = basis
    return r

def main():
    companies = []
    for f in glob.glob(os.path.join(ROOT, "src/data/companies/*.json")):
        d = json.load(open(f))
        companies.append({k: d.get(k) for k in ("id", "code", "officialName", "corporateNumber")})
    with_cn = sorted([c for c in companies if c["corporateNumber"]], key=lambda c: c["code"] or "")
    without = sorted([c for c in companies if not c["corporateNumber"]], key=lambda c: c["code"] or "")
    step = max(1, len(with_cn) // 25)
    sample = with_cn[::step][:25]
    hq = json.load(open(os.path.join(ROOT, "src/data/headquarters.json")))["companies"]

    out, counts = {}, {"subsidy": 0, "procurement": 0, "commendation": 0, "certification": 0, "workplaceFields": 0}
    name_mismatch = []
    for c in sample:
        cn, recs = c["corporateNumber"], []
        basic = gbiz(f"/hojin/{cn}")["hojin-infos"][0]
        recs.append(record(c, "basic", "registered-name", basic.get("name")))
        recs.append(record(c, "basic", "location", basic.get("location")))
        norm = lambda s: unicodedata.normalize("NFKC", s or "").replace(" ", "").replace("　", "")
        if norm(basic.get("name")) != norm(c["officialName"]):
            name_mismatch.append({"id": c["id"], "encyclopedia": c["officialName"], "gbizinfo": basic.get("name")})
        for ep, key in [("subsidy", "subsidy"), ("procurement", "procurement"),
                        ("commendation", "commendation"), ("certification", "certification")]:
            entries = gbiz(f"/hojin/{cn}/{ep}")["hojin-infos"][0].get(key) or []
            counts[key] += len(entries)
            for e in entries:
                title = e.get("title") or e.get("name") or e.get("subsidy_name") or e.get("procurement_name")
                date = e.get("date_of_commendation") or e.get("date_of_certification") or e.get("date") or e.get("order_date")
                dept = e.get("government_departments") or e.get("department")
                if title:
                    recs.append(record(c, key, "title", title, period=e.get("category"),
                                       published=date if date and len(str(date)) >= 10 else None,
                                       basis=f"府省: {dept}" if dept else None))
                amount = e.get("amount") or e.get("subsidy_amount") or e.get("contract_amount")
                if isinstance(amount, (int, float)):
                    recs.append(record(c, key, "amount", amount, basis=f"対象: {title}" if title else None))
        wp = gbiz(f"/hojin/{cn}/workplace")["hojin-infos"][0].get("workplace_info") or {}
        for group in ("base_infos", "women_activity_infos"):
            for k, v in (wp.get(group) or {}).items():
                if isinstance(v, (int, float)):
                    counts["workplaceFields"] += 1
                    recs.append(record(c, "workplace", k.replace("_", "-").lower(), v, status="company-published",
                                       basis="gBizINFO職場情報（企業提出情報）"))
        out[c["id"]] = recs
        print(c["code"], c["id"], "records", len(recs), flush=True)

    # Matching demo: name search for companies without a corporate number.
    matching = []
    for c in without[:5]:
        q = urllib.parse.urlencode({"name": c["officialName"], "page": 1})
        res = gbiz(f"/hojin?{q}")
        infos = res.get("hojin-infos") or []
        norm = lambda s: unicodedata.normalize("NFKC", s or "").replace(" ", "").replace("　", "")
        exact = [i for i in infos if norm(i.get("name")) == norm(c["officialName"])]
        pref = (hq.get(c["id"]) or {}).get("prefecture")
        in_pref = [i for i in exact if pref and (i.get("location") or "").startswith(pref)]
        if len(in_pref) == 1:
            outcome = {"status": "matched", "corporateNumber": in_pref[0]["corporate_number"],
                       "reason": "商号完全一致かつ本店所在地の都道府県一致が1件", "basis": "gBizINFO検索（2026-12-17）"}
        elif len(exact) > 1:
            outcome = {"status": "multiple-candidates", "reason": f"商号完全一致が{len(exact)}件、都道府県で1件に絞れず",
                       "basis": "gBizINFO検索（2026-12-17）"}
        elif len(exact) == 1 and not pref:
            outcome = {"status": "unmatched",
                       "reason": "商号完全一致1件だが、百科事典側の本店所在地（都道府県）が未登録のため所在地照合できず未確定",
                       "basis": "gBizINFO検索（2026-12-17）"}
        else:
            outcome = {"status": "unmatched", "reason": f"商号完全一致{len(exact)}件（検索結果{len(infos)}件）",
                       "basis": "gBizINFO検索（2026-12-17）"}
        matching.append({"id": c["id"], "code": c["code"], "officialName": c["officialName"],
                         "prefecture": pref, **outcome})
        print("match", c["id"], outcome["status"], flush=True)

    # e-Stat sample: wage-structure statistics list + one small data pull.
    estat = {"credit": ESTAT_CREDIT, "retrievedAt": TODAY}
    q = urllib.parse.urlencode({"lang": "J", "limit": 5, "searchWord": "賃金構造基本統計調査"})
    lst = fetch(f"https://api.e-stat.go.jp/rest/3.0/app/json/getStatsList?{q}",
                "custom.estat", ["api.e-stat.go.jp"], query_param=True)
    tables = (((lst.get("GET_STATS_LIST") or {}).get("DATALIST_INF") or {}).get("TABLE_INF")) or []
    if isinstance(tables, dict): tables = [tables]
    estat["statsList"] = [{"id": t.get("@id"), "title": (t.get("TITLE") or {}).get("$") if isinstance(t.get("TITLE"), dict) else t.get("TITLE"),
                           "surveyDate": t.get("SURVEY_DATE")} for t in tables]
    if tables:
        q = urllib.parse.urlencode({"lang": "J", "statsDataId": tables[0]["@id"], "limit": 5})
        data = fetch(f"https://api.e-stat.go.jp/rest/3.0/app/json/getStatsData?{q}",
                     "custom.estat", ["api.e-stat.go.jp"], query_param=True)
        result = (data.get("GET_STATS_DATA") or {}).get("RESULT") or {}
        estat["statsDataSample"] = {"statsDataId": tables[0]["@id"], "status": result.get("STATUS"),
                                    "errorMsg": result.get("ERROR_MSG")}

    data_file = {
        "source": "gBizINFO（経済産業省）REST API v2。政府標準利用規約（第2.0版）。出典：「gBizINFO」（経済産業省）。データを加工して作成。"
                  "Phase 1サンプル取得（証券コード順に均等抽出した25社、2026-12-17）。空配列の分野はレコードを作らない（記録なし≠実績なし）。",
        "generatedAt": TODAY, "companies": out,
    }
    json.dump(data_file, open(os.path.join(ROOT, "src/data/external-data.json"), "w"), ensure_ascii=False, indent=1)
    report = {
        "generatedAt": TODAY,
        "sampleRule": "法人番号保有3,704社を証券コード順に並べ均等抽出25社 + 法人番号未保有5社の商号検索",
        "companiesSampled": len(sample), "recordsStored": sum(len(v) for v in out.values()),
        "entryCounts": counts, "nameMismatches": name_mismatch, "matchingDemo": matching,
        "estat": estat, "apiCalls": len(calls),
        "callSecondsTotal": round(sum(c["seconds"] for c in calls), 1),
        "callSecondsMax": max((c["seconds"] for c in calls), default=None),
        "stopped": None,
    }
    json.dump(report, open(os.path.join(ROOT, "pipeline/external-sample-report.json"), "w"), ensure_ascii=False, indent=1)
    print(json.dumps({k: report[k] for k in ("companiesSampled", "recordsStored", "entryCounts", "apiCalls", "callSecondsTotal")}, ensure_ascii=False))

if __name__ == "__main__":
    try:
        main()
    except Stop as e:
        print("STOPPED:", e); sys.exit(2)
