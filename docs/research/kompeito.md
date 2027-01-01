# KOMPEITO — research log

Registered: 2027-01-01（登録パイプライン。このログはパイプラインの記録から機械的に生成した）

数値・ラベル・会計基準は EDINET の XBRL から機械的に取り出し（`scripts/research/evidence-pack.mjs`）、
`scripts/research/verify-financials.mjs` でタグと突き合わせた。PDF の読み取り、手計算、
比較スクリプトの自作はしていない。判断を要する記述（事業構造・沿革・ビジネスモデル・業界・関連企業）は
evidence pack だけを読むエージェントが書いた。下の警告欄がその判断の記録である。

## Document

| 項目 | 値 |
|---|---|
| 提出者名（EDINET） | 株式会社ＫＯＭＰＥＩＴＯ |
| 証券コード | 618A |
| docID（データを取り出した文書） | `S100ZJLJ` |
| 原本 docID | `S100ZJLJ` |
| 提出日（原本） | 2026-11-24 |
| 決算期 | 2026-08-31 |
| 訂正報告書 | なし（2026-12-30 まで確認） |

entry の `sources`: `yuho-2026` https://disclosure2dl.edinet-fsa.go.jp/searchdocument/pdf/S100ZJLJ.pdf

## Stages

| 工程 | 状態 | 試行 | メモ |
|---|---|---|---|
| identity | completed | 0 | 株式会社ＫＯＭＰＥＩＴＯ / 618A / docID S100ZJLJ（id は英語表記「KOMPEITO Inc.」から） |
| edinet | completed | 0 | pack + draft 作成（warnings 0 件） |
| businessStructure | completed | 0 | businessStructure-agent の成果物あり（警告 0 件） |
| businessModel | completed | 0 | businessModel-agent の成果物あり（警告 0 件） |
| history | completed | 0 | history-agent の成果物あり（警告 0 件） |
| industry | completed | 0 | industry-agent の成果物あり（警告 0 件） |
| relatedCompanies | completed | 0 | relatedCompanies-agent の成果物あり（警告 2 件） |
| terms | completed | 0 | terms-agent の成果物あり（警告 0 件） |
| sourceValidation | completed | 2 | 出典 1 件・数値照合OK（注意 1 件） |
| qualityControl | completed | 2 | スキーマ・整合性ルールともOK |
| registration | running | 1 |  |

## 数値の照合（verify-financials.mjs）

```
kompeito: 6 件の数値を有報XBRLと照合
有報: 株式会社ＫＯＭＰＥＩＴＯ 有価証券報告書－第14期(2025/09/01－2026/08/31) (docID S100ZJLJ)
利益・総資産・純資産・従業員数: 12 件を照合
すべて一致しました。
kompeito: 本文の金額 4 件を照合
すべて有報の印字に一致しました。
```

## 出典の検証

- 正式名称「株式会社KOMPEITO」が EDINET の提出者名「株式会社ＫＯＭＰＥＩＴＯ」と違います

## エージェントの判断記録（fragment warnings）

- relatedCompanies: 鈴与株式会社（2.69％）は掲載がないため結ばない
- relatedCompanies: ベンチャーキャピタルのファンドは純投資のため結ばない

## 要確認（status に反映）

なし。

## 分類の不足（status には反映しない）

データは正しいが、現在の分類（RELATIONSHIP_KINDS / INDUSTRY_IDS）では言い表せないもの。会社を止める理由ではなく、
分類を決めるための記録（全社分は `pipeline/taxonomy-gaps.tsv`）。

- [industry] KOMPEITOの福利厚生サービス事業 → 提案: 給食・福利厚生サービス。オフィス向けの設置型社食で、食品の製造よりも福利厚生サービスに近い
