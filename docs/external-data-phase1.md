# データベース拡張 Phase1 — 外部データの統合基盤

判断記録: JCE-311（`docs/decisions.md`）

有価証券報告書（EDINET）の外にある公的データ（gBizINFO・国税庁法人番号・e-Stat）と企業の自社公表を、各社の項目として
扱うための土台。型・スキーマ・照合ロジック・API クライアント・表示部品に加え、gBizINFO と e-Stat の登録完了を受けて
代表サンプル25社の実データ取得まで実証した（2026-12-17、下記）。全社一括取得はまだ行っていない。

## 設計の核

- **法人番号が共通キー。** 各ソースは法人番号（13桁）で企業 JSON の `corporateNumber` に結び付く。
  照合は `scripts/pipeline/external/corporate-number-match.mjs`: 商号を正規化（NFKC で全角→半角、株式会社等の法人格表記と
  空白を除去）し、商号と本店所在地の都道府県の両方が一致する候補が**1件だけ**のときに限り `matched`。
  0件・複数件・都道府県不明は理由付きで `unmatched` / `multiple-candidates` とし、推測で埋めない（Invariant 1）。
- **項目単位の出典・取得日。** 1値 = 1レコード（`ExternalDataRecord`、`src/types/external-data.ts`）。
  出典 ID・URL・取得日・公表日・対象期間・利用条件区分・確認区分を各レコードが持つ。
- **3分類。** 公式確認済み（officially-verified）/ 企業公表（company-published）/ 推定・分析（estimated-analysis）。
  推定・分析は根拠（`basisNote`）がなければ型でもスキーマでも通らない。
- **利用条件が未確認のものは表示しない。** `licenseClass: "unconfirmed"` は保存できるが
  `isDisplayableExternalRecord` が false を返し、`ExternalDataAttribution` は何も描かない。

## ファイル

| ファイル | 役割 |
|---|---|
| `src/types/external-data.ts` | 型・3分類ラベル・出典/加工明示文 `SOURCE_ATTRIBUTIONS` |
| `src/lib/content/external-data-schemas.ts` | zod スキーマ、`isDisplayableExternalRecord` |
| `src/data/external-data.json` | 分野別データ（`source` / `generatedAt` / `companies`）。Phase1 サンプル25社・344レコード |
| `src/components/external-data-attribution.tsx` | 3分類バッジ＋出典・加工明示（サーバーコンポーネント） |
| `scripts/pipeline/external/corporate-number-match.mjs` | 法人番号照合（純粋関数） |
| `scripts/pipeline/external/gbizinfo-client.mjs` | gBizINFO REST API v2 雛形 |
| `scripts/pipeline/external/estat-client.mjs` | e-Stat API v3.0 URL 構築とクレジット文のみ |
| `scripts/pipeline/external/nta-corporate-number.mjs` | 国税庁「基本3情報」CSV パーサ雛形 |
| `scripts/pipeline/external/corporate-number-coverage.mjs` | 法人番号カバレッジ実測 → `pipeline/corporate-number-coverage.json` |
| `scripts/pipeline/external/gbizinfo-download.mjs` | gBizINFO データダウンロード経路（情報種別対応表・フォーム送信・ストリーミング CSV・法人番号フィルタ・レコード変換・CLI、JCE-324） |
| `scripts/pipeline/external/gbizinfo-download-bench.mjs` | 上記の合成 CSV オフライン実測（実在企業の値・法人番号は使わない） |
| `scripts/pipeline/external/estat-industry.mjs` | e-Stat 業界→統計表候補の対応表と getStatsData→業界統計レコード変換（JCE-324） |
| `tests/external-bulk.test.ts` | ダウンロード経路と e-Stat 変換の単体テスト（合成データのみ） |
| `scripts/pipeline/external/sample-fetch.py` | サンプル実取得（Muse 環境の接続経由。逐次・0.6秒間隔・403/429で即停止） |
| `pipeline/external-sample-report.json` | サンプル取得の件数・所要・照合結果・e-Stat サンプル |
| `tests/external-data.test.ts` | 上記の単体テスト（合成データのみ、実 API は呼ばない。保存済みデータファイルのスキーマ検証を含む） |

## 出典と利用条件

| ソース | 利用条件 | 表示義務 |
|---|---|---|
| gBizINFO（経済産業省） | 政府標準利用規約（第2.0版）。トークン登録時に申告した利用目的の範囲内で使う | 出典の記載。加工した場合はその旨の明示 |
| e-Stat（総務省統計局） | 利用登録＋アプリケーションID（`appId`）が必要。API 機能利用規約に従う | 定められたクレジット表示が必須 |
| 国税庁法人番号公表サイト | 公共データ利用規約（第1.0版、PDL1.0） | 出典の記載。加工した場合はその旨の明示 |

表示文は `SOURCE_ATTRIBUTIONS` に置いた。**最初の項目を公開する前に、各規約の原文で文言を再確認すること**
（e-Stat の `licenseClass` を government-standard-2.0 としたのも同様に要確認）。

## 申請・接続の状態（2026-12-17 時点）

| ソース | 状態 |
|---|---|
| gBizINFO | 登録済み（申告目的: 百科事典で法人・補助金・調達・表彰・認定・職場情報を出典付き公開、商用含む）。基本情報＋補助金・調達・表彰・届出認定・職場の6エンドポイントすべて 200 確認（2026-12-17）。トークンはコードに書かない |
| e-Stat | 登録済み（2026-12-17）。`getStatsList`（賃金構造基本統計調査）と `getStatsData` 1件（statsDataId 0003030997、STATUS 0）で疎通確認。クレジット文は `SOURCE_ATTRIBUTIONS.estat.credit` と取得レポートに組み込み済み |
| 国税庁法人番号 | Web-API は申請中（発行2週間〜1か月）。全件・差分データのダウンロードは登録不要。CSV の列定義は実ファイル未確認（`NTA_DEFAULT_COLUMNS` は想定で、差し替え可能） |

gBizINFO の 403 / 429 は `GbizinfoStopError` で即停止し、再試行も次の会社への移行もしない。

## 法人番号カバレッジ

`node scripts/pipeline/external/corporate-number-coverage.mjs` が `src/data/companies/*.json` を読み、
`pipeline/corporate-number-coverage.json` に総数・保有数・未保有の会社 id（理由「EDINETコードリスト未収録または未照合（要確認）」）
を書く。企業 JSON は書き換えない。既存の `corporateNumber`（JCE-093、EDINET コードリスト由来）は 3970 社中 3704 社。

## サンプル実取得（2026-12-17、`pipeline/external-sample-report.json`）

法人番号保有3,704社を証券コード順に並べ均等抽出した25社について、基本・補助金・調達・表彰・届出認定・職場の6系統を取得し、
344レコードを `src/data/external-data.json` に項目単位（出典・取得日・利用条件・3分類付き）で保存した。
内訳: 基本50、調達190（95件×名称/金額）、表彰24、届出認定28、補助金3、職場49項目。
職場情報は企業提出情報のため「企業公表」に分類した。空配列の分野はレコードを作らない（記録なし≠実績なし）。
25社中24社は gBizINFO 商号と百科事典の正式名称が一致。1社（g-three-holdings）は商号不一致
（百科事典「株式会社ジー・スリーホールディングス」/ gBizINFO「株式会社アスリナ」）で、社名変更の要確認として記録した。

法人番号未保有5社の商号検索では全件「商号完全一致1件」だったが、百科事典側の本店所在地（都道府県）が未登録のため
所在地照合ができず未確定とした。未保有266社中、本社所在地の都道府県が登録済みなのは12社のみで、
**照合の律速は候補側ではなく百科事典側の所在地データ**である。

所要の実測: API 157回（サンプル150＋検索5＋e-Stat 2）で応答時間合計579秒、1回平均約3.7秒（最大19.7秒）、
403/429 は発生しなかった。全社（3,704社×6系統＝22,224回）を同じ逐次方式で取ると単純計算で約23時間かかるため、
全社展開は gBizINFO のデータダウンロード経路、または取得系統の絞り込みと日次差分の組み合わせを先に検討すること。
レート上限の公式値は未確認（申告目的の範囲内・逐次・間隔確保を維持する）。

## Phase1 の残作業

1. **全社照合の実行。** 未保有266社の本店所在地を補い、国税庁 CSV（列定義の確認後）または gBizINFO 検索と
   `matchCorporateNumber` で照合し、`matched` だけを人の確認を経て反映する。
   **2026-12-28 追記（JCE-447）**: 表彰・届出認定・調達は、実物を受け取って列名を確認し、`gbizinfo-records.mjs` と手動で実行する Actions（`gbizinfo.yml`）で運用に入れた。以下の「未確認」は、残りの種別についてだけ当てはまる。
2. **全社取得の経路決定。** ダウンロード経路と API 逐次の比較（所要・鮮度・申告目的との整合）を決めてから全社取得する。

   **ダウンロード経路の実装とオフライン実測（JCE-324、2026-12-19）。** 実ダウンロードは未実施（トークンは監視役側にあり、
   接続拡張後に行う）。
   - 経路: `node scripts/pipeline/external/gbizinfo-download.mjs --kind <種別> --input <csv> --retrieved-at <取得日> --out <json> [--dry-run]`。
     `--download` のときだけ環境変数 `GBIZINFO_API_TOKEN` を読み、`https://info.gbiz.go.jp/hojin/Download` へフォーム送信
     （`downfile`・`downenc=UTF-8`・`downtype=zip`・`apiToken`）して ZIP を保存・展開する。トークンは送信本文にだけ入り、URL・ログ・出力に出ない。
     403/429 は `GbizinfoStopError` で即停止、HTML が返ったら保存せずエラー。
   - **フォームの項目名は公開ページ（DownloadTop）の HTML から読んだもので、応答は未観測**（`GBIZINFO_DOWNLOAD_FORM.responseVerifiedAt: null`）。
     セッション Cookie が要るかも未確認。
   - **CSV の列名は未確認（想定）**。変換は想定した列が無いファイルを拒否し、実際の列名を表示して止まる（列を推測しない）。
     実ファイル受領後に `GBIZINFO_DOWNLOAD_KINDS[*].columns` を確認し `verifiedAt` を入れる。
   - 合成 CSV 実測（補助金情報の想定列、引用符・改行・空欄入り、ダミー法人番号、対象集合は同数3,704件の合成、25行に1行が一致、Node 24）:

     | 行数 | ファイル | CSV 処理 | 速度 | 最大 RSS | 一致行→レコード |
     |---|---|---|---|---|---|
     | 10万 | 12.7 MB | 1.1〜1.2 秒 | 約11〜12 MB/秒・約8.4〜9.4万行/秒 | 157〜164 MB | 4,000行→7,636件（空欄364件は作らず） |
     | 100万 | 131.3 MB | 11.7 秒 | 約11 MB/秒 | 210 MB | 40,000行→76,363件 |

     別に、対象集合の読み込み（`src/data/companies/*.json` 3,970ファイル・約220 MB から法人番号3,704件）が1回5〜15秒（キャッシュ状態による）。
     メモリは一致行のレコード分だけ増え、ファイル規模には比例しない。
   - **全社所要の見積もり（推定）**: 公開ページの `fileSizes`（2026-12-19 閲覧、UTF-8・メタデータなし）は
     基本 1,668.2 MB（ZIP 286.6 MB）・届出認定 25.9 MB（3.7 MB）・表彰 3.6 MB（0.6 MB）・補助金 110.2 MB（12.0 MB）・
     調達 70.7 MB（9.5 MB）・職場 24.1 MB（5.0 MB）、6種別計 CSV 約1,903 MB・ZIP 約317 MB。
     実測速度 約11 MB/秒を当てると CSV 処理は約3分（基本情報が約2.5分）。ダウンロードは未実測のため回線速度次第
     （仮に10 MB/秒なら約30秒、1 MB/秒なら約5分）、展開時間も未実測。API 逐次の約23時間に対し、全体で数分〜十数分程度と推定する。
     実ファイルの列構成・引用符の頻度で速度は変わるため、初回ダウンロード時に実測で置き換える。
3. **e-Stat 統計表の選定。** 業界ページの文脈に使う統計表（賃金構造等）を選び、クレジット表示付きで取り込む。

   **土台（JCE-324）**: `scripts/pipeline/external/estat-industry.mjs` に業界→統計表候補の対応表と、getStatsData 応答を
   値・単位・対象期間・分類・出典 URL・取得日・クレジット付きのレコードに変える純関数 `convertStatsData` を置いた（取得・表示はしない）。
   秘匿・該当なし等の記号は数値でないためレコードを作らない。クレジットが規定文言でなければ変換を拒否する。

   | 候補 | statsDataId | 業界 | 状態 |
   |---|---|---|---|
   | 商業動態統計調査 確報 業種別商業販売額及び前年比増減率（月次） | 0003395211 | 小売・商社 | 監視役実測で表を確認。卸売・小売の分類コードは未確認 |
   | 賃金構造基本統計調査 臨時労働者の年齢階級別１時間当たりきまって支給する現金給与額 | 0003030997 | （業界未割当） | Phase1 疎通済み。産業別の表ではない |
   | 賃金構造基本統計調査（産業別の表） | null（要確認） | 人材サービス | 統計名のみ |
   | 工業統計調査 | null（要確認） | 自動車・半導体・電機・化学・医薬品・機械・食品 | 661表あることのみ確認、使う表は未選定 |
4. **企業ページへの節の追加。** 既存の節（人的資本・本社所在地等）と重複する項目は削り、ページ内の順序を調整したうえで
   `ExternalDataAttribution` を付けて表示する。AdSense 審査中の重複削減と順序を調整する。
