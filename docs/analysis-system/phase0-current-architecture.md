# Phase 0：既存システムの調査（2027-01-01、main `7c9bcb73`）

コードは変えていない。数字はこの日に実物を数えたもの。

## 1. 技術構成

| 項目 | 内容 |
|---|---|
| アプリ | Next.js 16.4.6（App Router、静的書き出し）、React 19.2、TypeScript 5（`tsconfig.json` は `extends` だけ）、Tailwind v4、zod 4 |
| 配信 | Cloudflare Workers の静的アセット。会社ページは複数の Worker に分けて置く（`deploy-static.yml`、1回80〜95分） |
| 動的な処理 | `worker/index.ts`：通知、メール、同期、課金の照合、アカウント、分析ノート、閲覧数 |
| DB | Cloudflare D1 `kigyo-push`（読者の情報だけ）。誤りの報告だけ Postgres（`content_reports`） |
| ストレージ | R2 は使っていない。EDINET の書類は GitHub Actions のキャッシュ（約1.9GB）に置く |
| 管理画面 | `admin-app/`（別 Worker、admin.kigyo-hyakka.com）。編集は検査のあとプルリクエストになる |
| テスト | vitest 247ファイル・約62,000件。CI（`pr-checks.yml`）は typegen・tsc・eslint・vitest |
| 定期実行 | GitHub Actions。起点は `refresh-financials.yml` の1日1回（JCE-448） |

## 2. データの置き場所

**公開する内容の正本は、DBではなくリポジトリのJSON**（不変条件9）。読み込み時に `src/lib/content/schemas.ts` で検査する。

| データ | 置き場所 | 量 |
|---|---|---|
| 会社 | `src/data/companies/*.json` | 3,978社・324MB（うち解説あり3,791社） |
| 変更の履歴 | `src/data/revisions/` | 49MB |
| 経済指標 | `src/data/indicators/*.json` | 79系列（日本・米国・ユーロ圏・OECD、多くは2000年から） |
| 指標の改定 | `src/data/indicators/revisions.json` | 2026-12-25 から |
| 業界と指標の対応 | `src/data/industry-indicators.json` | 15業界・41件 |
| 注記・株主・設備など | `filing-tables-*`、`shareholders-*`、`business-detail-*` ほか | 約70MB |

D1 のテーブル（25）：`push_subscriptions` `push_follows` `push_seen` `sync_transfers` `mail_subscriptions` `mail_follows` `mail_seen`
`mail_delivered` `entitlements` `billing_events` `accounts` `login_tokens` `account_sessions` `account_codes` `account_favorites`
`account_collection` `account_learning` `account_profiles` `page_view_daily` `account_consents` `account_passkeys` `passkey_challenges`
`account_notebooks` `notebook_shares` `account_diagnosis`。**会社や経済指標の数値を持つテーブルはない。**

## 3. データの流れ

```
EDINET API ─ refresh-financials.yml ─ 照合（5年表と1円単位）─ PR ─ 全テスト ─ 自動マージ ─ 公開
日銀・e-Stat・内閣府・FRED ─ fetch-indicators*.py ─ validate-indicator-update.py ─ 同じ経路（月曜）
人の訂正 ─ 管理画面 ─ 検査 ─ PR ─ 人の承認 ─ 公開
```

## 4. 依頼書の各フェーズと、いまあるもの

| フェーズ | いまあるもの | 足りないもの |
|---|---|---|
| 1 データ基盤 | 79系列、取得2本、検証ゲート、改定の記録、自動マージ | 系列ID・公表日・原データのハッシュ・季節調整・基準年を項目として持つこと。政策金利、鉄鋼・非鉄・電力の物価、稼働率、名目賃金、家計消費。管理画面での確認 |
| 2 接続 | 業界↔指標41件、有報のリスク記載からの接続（`/indicators/industries`） | 対応の根拠の区分、会社の開示エクスポージャー（海外売上・想定為替など）、電子部品・保険・物流の区分 |
| 3 計算 | 約45指標（`statement-metrics.ts`）。式・単位・会計基準の条件・出典つき、版の履歴（JCE-411） | ネットD/E、配当性向、ROIC−WACC、分析結果の識別番号 |
| 4 要因分析 | 20の分解（売上×利益率、3要因、事業別、100円あたり、DuPont、CFの型） | 会社が開示した要因（価格・数量・為替）の読み取り |
| 5 感応度 | 2系列の相関・時差・回帰・動く窓（読者が選ぶ）、業界の見通し（過去に戻って検証） | 会社ごとの推定と、その合否の判定 |
| 6 評価・試算 | 試算ツールの設計と試作（`design/scenario-tool`、未公開） | DCF・シナリオの画面。株価を使う倍率は材料がない |
| 7 画面 | 企業ページ（業績・事業など5タブ、就活／投資の切り替え）、分析レポート | マクロ感応度、監視指標、計算条件の章 |
| 8 PDF | レポートの印刷（A4、端末の印刷機能） | 結果ID・基準日・モデルの版の記載 |
| 9 管理 | 会社の編集、承認、実行の状態 | 指標・対応表・モデルの画面 |
| 10 テスト | 計算・取り込み・表示の検査 | 感応度・DCF・再現性の検査 |

## 5. 分析の材料の充足（3,978社）

| 材料 | 社数 |
|---|---|
| 財務諸表5期以上 | 3,236 |
| 同じ基準で続く売上高の伸びが10年以上 | 2,286 |
| 有利子負債（明細表） | 2,986 |
| 事業別の売上／利益／前年 | 1,789／1,586／1,689 |
| 地域別の売上 | 1,031 |
| 研究開発費 | 2,053 |
| 第1・第3四半期／半期 | 1,154／2,199（多くは2年分。時系列の推定には足りない） |
| 1株当たり配当 | 3,294 |

## 6. 依頼書と、いまの決まりとの衝突

| # | 依頼 | 衝突 | 設計での扱い |
|---|---|---|---|
| 1 | 経済指標・分析結果のDBテーブル | 公開内容の正本はJSON。D1は読者の情報だけで、静的配信 | DBを増やさず、JSONとビルド時の計算で同じ項目を満たす（`database-schema.md`） |
| 2 | PER・PBR・PSR・EV倍率・利回り・PEG | 不変条件4。再配信できる株価の契約がない | 作らない。契約ができたときに別に決める |
| 3 | WACC | 株主資本コストと時価の比率に株価が要る | 負債コストは有報から計算し、株主資本コストと比率は読者が入力する |
| 4 | DCF | 「目標株価を作らない」 | 事業価値の試算まで。1株当たりの価値、株価との比較、割安・割高は出さない |
| 5 | 会社ごとの感応度 | 不変条件4の「会社の見積もりはしない」（JCE-449） | 依頼書の明示の指示として例外を足す。判定に通った会社だけ（`statistical-models.md`） |
| 6 | 数量・価格・ミックス・物流費の推定 | 有報に様式がなく、推計は捏造になる（不変条件1） | 会社が書いた要因だけ。残りは「未説明の差額」 |
| 7 | 「分析」タブを新設 | 分析レポートと内容が重なる | レポートを拡張し、企業ページから入口を出す |

## 7. 未確認・リスク

- 有報の本文に、要因別の増減額を表で書いている会社は7社だった（2027-01-02に実測、JCE-471）。
- 銅の国際価格は、FRED の元データが IMF で、再配布の条件を確認していない。確認できるまで日銀の物価指数で代える。
- 経済指標の値は取得した時点のもので、過去に公表されていた値を再現できない。今日から記録を始めても、過去の分は戻らない。
- 会社ページのHTMLは1.2〜2.1MBある。分析の結果を埋め込まず、別のファイルで読む。
- 公開1回に80〜95分かかる。細かいPRを続けると、途中の公開は次に畳まれる。
