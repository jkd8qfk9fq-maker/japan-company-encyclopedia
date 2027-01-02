# 自動化マップ — 更新経路の全体像と残ギャップ（2026-12-11 監査）

全ての更新経路を「自動／手動／条件待ち」で棚卸しした正本。レーンの鮮度は
`node scripts/pipeline/automation-audit.mjs`（鍵不要・書き込みなし、期限切れで exit 1）が
機械的に判定し、本番表示は `node scripts/production-health.mjs`（読み取り専用、失敗で exit 1）が
判定する。どちらも決定論的スクリプトであり、定期実行は agent cron ではなく hook
（失敗時のみ agent を起こす）に置く。検証ゲートは一切緩めない。429 では即停止する。

## 2026-12-28 からの姿（JCE-448）— 人もAIも間に入らない経路

起点は `refresh-financials.yml` の1日1回（07:00 JST）だけ。下の表と、これより後の節（2026-12-11 の監査）が食い違うときは、この節が正しい。

| いつ | 何を | どこで | 反映 |
|---|---|---|---|
| 毎日 | 新しい有報・半期報告書・第1/第3四半期・訂正の自動適用・財務諸表の明細 | `refresh-financials.yml` detect → propose | 照合と全テストに通れば自動でマージ・公開 |
| 月曜 | 開示書類の一覧・人的資本・株主総会の議決・大量保有報告書 | 同 `layers` | 同じ |
| 毎月5日 | 有報の全文（株主・関係会社・主要な顧客・設備・借入・配当など）と本文検索 | 同 `layers` → `filing-text.yml` | 同じ |
| 月曜 | 経済指標 | 同 `indicators` | 同じ |
| 火曜 | 企業発表・ブランド・事業詳細（各社の公式サイト） | `official-site.yml`（`lanes` が起動） | 同じ |
| 水曜 | 公開中なのにロゴがない会社の取得（各社の公式サイト、JCE-475） | `company-logos.yml`（`lanes` が起動） | プルリクエストまで。別会社のロゴを拾うことがあるので、人が一覧を見てマージする |
| 毎月3日 | 表彰・届出認定・国の調達（gBizINFO） | `gbizinfo.yml`（`lanes` が起動） | 同じ |
| 毎日 | 各項目の鮮度と本番の応答 | 同 `watch` | 期限切れ・無応答のときだけ失敗として知らせる |

- **止め方**: リポジトリ変数 `AUTO_MERGE_FINANCIALS` を `0` にすると、取得と照合は続き、マージだけが人を待つ。
- **マージの条件**: 型検査と全テストの合格、書いてよいファイルだけの変更、会社数が3%を超えて減っていないこと。財務はさらに `auto-merge-gate.mjs`。
- **赤い実行の意味**: 前回の記録になかった問題だけ（`new-problems.mjs`）。規則で読めない会社は前の値のまま残り、実行の要約に毎回載る。

### システムだけでは完結しないもの

| 項目 | 理由 |
|---|---|
| 上場状況の台帳・本社所在地 | EDINETコードリストは、API以外の機械的な取得を利用規約が認めていない。月に1回、人がファイルを渡す |
| 新しく上場した会社の登録、事業の説明文、産業の判断 | 文章と判断を含む。数字だけを機械で入れても、何の会社かを言えないページになる |
| 英語の参考訳 | 翻訳はAIで作る。検査は機械が行う |
| 規則で決められない食い違い | 当て推量で埋めない（不変条件1） |

## 更新経路の一覧（2026-12-11 実測）

| 経路 | 状態 | 頻度・実行者 | 最終実行（実測） | 備考 |
|---|---|---|---|---|
| 新規有報→財務5年表・従業員・配当・セグメント/地域別売上・研究開発費 | 自動（PRまで） | 日次07:00 JST、Actions `refresh-financials.yml` detect/propose | 実行記録 `pipeline/runs` 最新 2026-12-06 | マージは人（`AUTO_MERGE_FINANCIALS` 未設定、JCE-058/106）。本文・つながりは対象外 |
| 半期報告書（160/170） | 自動（PRまで） | 同上 `interim-financials.mjs --all --apply` | 2026-12-06 | published のみ |
| 決算短信 Q1/Q3 | 自動（PRまで） | 同上 `quarterly-earnings.mjs --due --backfill --budget 80` | 2026-12-06 | EDINET DB 日次枠80、照合が閉じない会社は held |
| 訂正有報の検知・監査 | 自動 | 同上 `amendment-audit.mjs`（報告のみ）＋ EDINET watcher 日次07:40 | 2026-12-10（watcher） | — |
| 訂正有報の自動適用 | **条件待ち** | `apply-amendments-auto.mjs` 実装済みだが workflow 未組込み。Step4 実証 cron はドライランのみ | 実証ログ 2026-12-10（漏れ0） | `docs/jce-106-workflow-addition.md` の Web UI 貼り付けで有効化 |
| 財務諸表詳細（明細）の追随 | **条件待ち** | `statement-details.mjs --bulk`（キャッシュ専用）実装済み、定期実行なし | 手動トランシェ（Step 3）以来 | 同じく JCE-106 追加2。明細保有 2,454/3,970社 |
| 経済指標スナップショット | **条件待ち** | 取得2本＋検証ゲート実装済み、定期実行なし | updatedAt 最新 2026-11-24（FRED側 11-21） | `docs/jce-121-workflow-addition.md` の Web UI 貼り付けで週次化 |
| 開示タイムライン | 自動 | 週次 月曜08:00 Hatch cron `jce-disclosure-timeline-weekly` | generatedAt 2026-12-07（3,704社） | 次回 12-14。安全弁90%・冪等・429停止（JCE-226） |
| 企業発表タイムライン／ブランドカタログ／事業詳細 | 自動（JCE-270、PR #337／JCE-274） | 週次再クロール 火曜09:00 cron `jce-official-site-weekly`、差分時のみPR | generatedAt 2026-12-11（発表520社・ブランド254社）、事業詳細は2026-12-12初回取得 | 本監査の対象外。鮮度判定には含めた。事業詳細は表示中毎週＋非表示4分割ローテーションで継続取得 |
| 登録キュー138件の前段 | 自動（JCE-271、`queue-prep.py`＋hook `jce-queue-prep` 6時間） | EDINET watcher 日次07:40 が検知・キュー追記、前段は突合・分類のみ（承認・公開なし） | 2026-12-10、キュー138行 | 本文生成・承認は人（設計どおり） |
| 人的資本レイヤー | 半自動→本監査で月次化可能に | 新規有報分は refresh が entry の workforce に直接入れる。既存層 `human-capital.json` は `backfill-human-capital.mjs --stale-only`（本監査で追加）で月次読み直し | generatedAt 2026-12-09、stale 9社（無行7＋訂正で docId 変化2） | 全社再実行（数十分）不要。90%安全弁つき |
| 本社所在地 | 手動 | EDINETコードリストを人がダウンロード→`sync-headquarters.mjs --file` | downloadedAt 2026-11-02（39日、上限45日） | 利用規約上ダウンロードは運営者手順（sync-listing と同じ）。月次 |
| 上場状況台帳 `pipeline/listing.tsv` | 手動・**期限切れ** | 同じファイル→`sync-listing.mjs --file --write` | リスト作成日 2026-10-16（56日） | 本監査で唯一の STALE。新規上場・上場廃止・業界変更の検知が止まっている |
| 公式サイトURL | 手動 | `sync-websites.py`（有報PDFの公告掲載方法を再読） | readAt 2026-11-17（3,400社） | 四半期で十分。①の再クロール前提データでもある |
| 業界分類・つながり・業界の仕組み本文 | 手動（設計どおり） | 登録時＋`write-industries.mjs`（AI、出典は会員の有報のみ） | industries 最終更新 2026-11-29 | 判断を含むため自動化しない。taxonomy-gaps が語彙判断を集約 |
| 特集・ランキング・業界集計 | 自動（ビルド時生成） | `feature-rankings.ts` / `industry-figures.ts` が会社データから毎ビルド再計算 | デプロイのたび | 静的データではない。定義（特集の切り口）の追加だけ編集作業 |
| sitemap・検索/比較インデックス・updates.json | 自動（ビルド時生成） | `sitemap.ts`（force-static）等 | デプロイのたび | — |
| 診断サイト側データ | 対象外（別サイト） | 診断は別 Worker。本 repo はプラン照会・Checkout 連携のみ（`src/lib/plan.ts`） | — | 会社データの複製は持たない。鮮度は本番ヘルスチェックの対象外 |
| 英訳 | 手動（AI、検証ゲート付き） | `translate.mjs`、hash キーで未訳だけ | 2026-11-29 | 新規登録・本文更新の後に差分実行。自動化はトークン方針と要相談 |
| デプロイ（シャード） | 自動 | push to main → Actions `deploy-static.yml`（1ビルド→分割→全 Worker） | PR #336 マージ後 | デプロイ後確認は従来 one-off cron で手動 → 本監査の health スクリプトで hook 化可能 |
| 本番表示の障害検知 | **本監査で実装** | `scripts/production-health.mjs`（接頭辞ごとに公開企業1社＋トップ/sitemap/updates＋www/http リダイレクト） | 2026-12-11 実走: 33件中2件失敗 | www→apex と http→https が 301 でなく 200（下記） |
| レーン鮮度の障害検知 | **本監査で実装** | `scripts/pipeline/automation-audit.mjs` | 2026-12-11 実走: listing のみ STALE | hook で日次実行し、STALE 時のみ agent 起床 |
| 決算検知通知（TDnet/EDGAR） | 自動 | hooks（30分ポーリング、スクリプト） | 稼働中 | 通知のみ、百科事典データには書かない |
| フォロー通知・メール | 自動 | Worker cron 30分（`wrangler.jsonc` triggers） | 稼働中 | updates.json の新規分を通知 |
| 週次ダイジェスト | 手動（設計どおり） | `send-weekly-digest.mjs` は下書き生成のみ、送信は人 | — | 送信自動化は別途決定が要る |
| Step4 実証（検知漏れ記録） | 自動・期限つき | 日次08:30＋週次 日曜09:30 cron、〜2026-12-23 | 2026-12-10 漏れ0・保留0 | 終了後の移行は下記 |

## 優先順位つき残ギャップ

1. **workflow 貼り付け2件（JCE-106＋JCE-121）を1回の Web UI 作業で済ませる** — 訂正自動適用・
   明細追随・経済指標週次が同時に有効化する。スクリプト側は全て実装・検証済みで、残りは
   貼り付けだけ。経済指標は既に17日止まっており、月次系列の次回公表で陳腐化が目に見える。
2. **コードリストの月次ダウンロード** — listing 台帳が56日止まり、本社所在地も45日期限が近い。
   1ファイルで両レーンが更新できる（手順は下記）。自動ダウンロードは利用規約の解釈が
   運営者判断のため、決定があるまで手動のまま鮮度監査で期限を可視化する。
3. **www→apex / http→https の 301** — Worker コード（`worker/index.ts` redirectFor）は正しいが
   本番は両方 200 を返す。アセット層が Worker より先に応答している形で、コード修正では
   直らない。Cloudflare の Redirect Rule で直す（手順は下記）。SEO の正規化と
   「http で配信しない」保証（2026-11-18 監査）の両方に関わる。
4. **マージ滞留の可視化** — refresh の実行記録が 2026-12-06 で止まっているのは「候補なし」か
   「PR 未マージ」のどちらかで、repo からは判別できない。`AUTO_MERGE_FINANCIALS` の有効化判断
   （JCE-058、運営者事項）と合わせ、Step4 終了判定で扱う。
5. ~~hook 2本の登録~~ — 2026-12-11 登録済み（`jce-automation-audit`／`jce-production-health`、日次、異常時のみ起床）。
6. 英訳の差分実行、公式サイトURLの四半期再読 — 頻度が低く、鮮度監査の期限で十分。

## Step4 実証終了後（12/24以降）の常時運用への移行設計

前提: 実証は 2026-11-24〜12-23、判定は週次再照合が正式（JCE-106）。移行は「実証を止める」のではなく
「実証の記録を常時監視に格下げし、適用レーンを workflow に移す」こと。

1. **12-23 週次再照合で最終集計**（漏れ・保留の残件）を decisions に記録する。漏れゼロなら
   下記2へ、漏れがあれば原因レーンを直して実証を2週間延長する（延長も記録する）。
2. **訂正自動適用を workflow に入れる**（JCE-106 追加1）。これで訂正は
   検知（Actions 日次）→適用（同 PR）→マージ（人 or AUTO_MERGE）まで一本化し、
   ローカルのドライラン cron は役目を終える。
3. **日次実証 cron は週次監視に格下げ**: `unattended-proof.mjs --from <7日前> --to <昨日>` を
   日曜09:30 のみ実行し、漏れ・保留があるときだけ報告する（現在の週次 cron をそのまま残し、
   日次 cron を止める）。記録先は step4-proof から通常の監視ログへ移し、実証ログは凍結する。
4. **AUTO_MERGE_FINANCIALS の判断**をこの時点で一度行う。有効化するなら無人の範囲が
   マージまで広がるため、監視（3）の漏れ定義に「未マージ PR の滞留日数」を足す。
   有効化しないなら、鮮度監査の refresh-runs 上限14日が滞留の警報になる。
5. 明細追随（JCE-106 追加2）と経済指標（JCE-121）は実証と独立に、貼り付け次第で常時運用。

## Sugimoto の操作が必要なもの（手順）

### A. GitHub Web UI: refresh-financials.yml への貼り付け（JCE-106＋JCE-121、約15分）

1. github.com/jkd8qfk9fq-maker/japan-company-encyclopedia → `.github/workflows/refresh-financials.yml` → 鉛筆アイコン。
2. `docs/jce-106-workflow-addition.md` の追加1（訂正自動適用ステップ＋レポートコピーの1語＋
   PR 本文への要約＋保留の失敗表面化）と追加2（明細追随ステップ）を指定位置に貼る。
3. `docs/jce-121-workflow-addition.md` の追加1（`refresh_indicators` 入力、probe の直後）と
   追加2（indicators ジョブ、ファイル末尾）を貼る。
4. main へ直接コミット（例: `JCE-106/JCE-121: 訂正自動適用・明細追随・経済指標週次を有効化`）。
5. Actions → refresh-financials → Run workflow で `propose: true` と `refresh_indicators: true`
   を付けて手動実行し、PR 本文に訂正自動適用の要約と経済指標の差分が載ることを確認する。
   保留があればジョブが失敗として表面化するのが正常。
6. `tests/refresh-workflow.test.ts` が落ちる場合は、その期待を実態に合わせて別 PR で直す
   （貼り付けと同じコミットでなくてよいが、CI が赤いまま放置しない）。

### B. Cloudflare: www→apex 301 と http→https（2026-12-28 に設定済み）

現状実測（2026-12-11）: `https://www.kigyo-hyakka.com/` と `http://kigyo-hyakka.com/` が
どちらも 200。Worker の redirectFor は届いていない（アセット層が先に応答）。

1. Cloudflare ダッシュボード → kigyo-hyakka.com → Rules → Redirect Rules → Create rule。
2. 条件: Hostname equals `www.kigyo-hyakka.com`。転送先: Dynamic、
   `concat("https://kigyo-hyakka.com", http.request.uri.path)`、ステータス 301、
   Preserve query string を有効化。
3. SSL/TLS → Edge Certificates → Always Use HTTPS を有効化（http→https 301）。
   HSTS は Worker が付けているため二重設定しない。
4. 確認: `node scripts/production-health.mjs` が全件正常になること。
   API（/api/*）は www 上でもメソッドを保つ設計（JCE-176）だが、Redirect Rule は
   POST も 301 で GET 化する。www 上のページから API を呼ぶ経路自体が消えるため問題ないが、
   念のため www のブックマーク経由でログインが apex に寄ることを確認する。

### C. EDINETコードリストの月次ダウンロード（約5分/月）

1. EDINET のコードリスト（Edinetcode.zip）をダウンロードし、所定の場所に置く。
2. agent に「コードリスト更新して」と渡せば、`sync-listing.mjs --file … --write` と
   `sync-headquarters.mjs --file … --downloaded <日付> --write` を実行し、差分
   （新規上場・上場廃止・本社移転）を報告して PR にする。
3. 自動ダウンロード（`sync-listing.mjs --download`、20時間ガード付き実装済み）を
   定期実行してよいかは利用規約の解釈判断。許可する場合は月次 hook に移し、この手順は消える。

### D. 判断事項（操作は各1分）

- `AUTO_MERGE_FINANCIALS=1`（Settings → Secrets and variables → Actions → Variables）を
  有効化するか。Step4 最終集計（12-23週）で判断するのが筋。
- Workers Builds の自動ビルドが止まっていることの確認（JCE-079 の運営者作業。
  二重デプロイ防止。ダッシュボード → Workers & Pages → 各プロジェクト → Settings → Build）。

## hook（登録済み、JCE-272）

どちらも「スクリプトが異常のときだけ agent を起こす」形。ポーリング間隔は日次（86400秒）。
実行基盤は main 追随専用worktree `~/workspace/jce-main-sync`（jce-live は未コミット作業を持つため使わない）。
本番ヘルスは既知の www/http リダイレクト不具合のみの失敗では起床せずログに残す（Cloudflare設定待ちの間、毎日起こさない）。

- `jce-automation-audit`: 日次、worktree を origin/main に合わせて
  `node scripts/pipeline/automation-audit.mjs --json`。exit 1 のときだけ起床し、
  STALE レーンと対処（上表の実行者）を報告する。データは書かない。
- `jce-production-health`: 日次、`node scripts/production-health.mjs --json`。
  exit 1 のときだけ起床し、失敗チェックと URL を報告する。再試行で緑にしない。

月次レーン（人的資本 --stale-only、コードリスト）は鮮度監査の STALE が起点になるため、
専用 cron は作らない。人的資本の実行は EDINET キー（サロゲート経由）で
`backfill-human-capital.mjs --stale-only --write` → 差分確認 → PR。

## decisions 記録（JCE-272 として記録済み）

> ## JCE-272 — 2026-12-11: 自動化の全体像を棚卸しし、鮮度と本番表示の障害検知を決定論的スクリプトにする
>
> 運営者指示による自動化監査。全更新経路を `docs/automation-map.md` に
> 自動／手動／条件待ちで記録した。決めること:
> 1. レーン鮮度は `scripts/pipeline/automation-audit.mjs` が各層の持つ日付だけで判定し、
>    期限切れで exit 1。定期実行は hook（失敗時のみ起床）とし、agent cron にしない。
> 2. 本番表示は `scripts/production-health.mjs` が接頭辞ごとの公開企業ページ＋
>    トップ/sitemap/updates＋www/http リダイレクトを読み取り専用で確認する。
>    2026-12-11 実測で www→apex と http→https が 200（301 でない）ことを確認した。
>    Worker コードは正しくアセット層が先に応答するため、Cloudflare Redirect Rule と
>    Always Use HTTPS で直す（手順は automation-map.md）。
> 3. 人的資本レイヤーの追随は `backfill-human-capital.mjs --stale-only` で月次行う。
>    全社再実行はしない。90%安全弁と既存の検証ゲートは不変。
> 4. 上場状況台帳は 2026-10-16 で止まっており期限切れ。コードリストの取得は
>    利用規約の解釈が運営者判断のため手動のまま月次化し、鮮度監査で可視化する。
> 5. Step4 実証終了（12-23）後は、訂正自動適用を workflow に移し、日次実証 cron を
>    週次監視に格下げする（移行設計は automation-map.md）。
>
> やらないこと: 検証ゲートの緩和、AUTO_MERGE_FINANCIALS の有効化（判断は12-23週）、
> 学習β計測条件・価格・無料有料境界の変更、コードリストの自動ダウンロード。
