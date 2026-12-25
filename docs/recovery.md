# 復旧の手順と実測（提案書 G10・G11）

何が壊れたら、どこから、どれくらいで戻せるか。**実際に試したことと、試していないことを分けて書く。**

## どこに何があるか

| もの | 置き場所 | 失ったとき |
|---|---|---|
| 掲載内容・画面・翻訳・改訂記録 | GitHub の `main`（公開リポジトリ） | git から作り直せる。手元やCIの複製もある |
| 本番のページ | Cloudflare Workers 7つ（`nihonkigyohyakka` と `-c1`〜`-c6`） | `main` から作り直す |
| 有報の本文検索 | Worker `kigyo-filing-text` | `refresh-financials.yml`（dump_filings）→ `filing-text.yml` で作り直す |
| アカウント・通知・購入の控え・同期 | D1 `kigyo-push` | 構造は `migrations/` から、**中身は Cloudflare の Time Travel からだけ**戻せる |
| 購入の原本 | Stripe | 当サイトの外にある。`entitlements` を失っても原本は残る |
| 鍵 | Cloudflare の各 Worker と GitHub のシークレット | 値はどこにも控えていない。発行元で作り直す |

## 実測（2026-12-25）

| 試したこと | 結果 |
|---|---|
| `main` から本番のページ全部を作り直して公開する（通常の公開と同じ経路） | 約60分。12月24〜25日の公開の実績 |
| `migrations/` の14ファイルを空のデータベースに順に当てる | 1秒未満。表と索引30件が本番 `kigyo-push` と**すべて一致**（列・型・主キー・索引） |
| 6日前の時点への復元点（Time Travel の bookmark）を問い合わせる | `kigyo-push`・`shindan-stats` とも取得できた |

**試していないこと**: Time Travel による本番の巻き戻し（巻き戻した時点より後の登録・購入の控えが消えるため）、Cloudflare アカウントごと失った場合、鍵を全部作り直す場合。目標時間（RTO・RPO）は運営者が決めるもので、まだ無い。

## 手順

### 1. 公開した内容に誤りがある
戻すコミットを PR で `main` に入れる → 自動で公開される（約60分）。急ぐときは Cloudflare のダッシュボードで各 Worker の Deployments から前の版に戻す。**7つを同じ版にそろえる**（1つだけ戻すと、企業ページだけ別の版になる）。

### 2. データベースの中身を誤って消した・書き換えた
1. 書き込みを止めるか、起きた時刻を控える
2. `npx wrangler d1 time-travel info kigyo-push --timestamp=<直前の時刻>` で復元点を確かめる
3. 今の状態の bookmark も控える（やり直せるようにする）
4. `npx wrangler d1 time-travel restore kigyo-push --bookmark=<復元点>`
5. 復元点より後の購入は Stripe の記録と突き合わせる

戻せる期間は契約プランで決まる（無料プランは7日、有料プランは30日）。

### 3. データベースを新しく作る
空の D1 を作り、`wrangler.jsonc` と `admin-app/wrangler.jsonc` の `database_id` を差し替え、`npx wrangler d1 migrations apply <名前> --remote` を実行する。

> **今の本番に `migrations apply` をそのまま実行しないこと。** 0005・0008・0011 は本番に反映済みだが、適用の記録（`d1_migrations`）に無い。実行するともう一度当てようとし、0005 と 0011 は「列がすでにある」で失敗しうる。新しいデータベースでは起きない。

### 4. 鍵が漏れた・失った
発行元で無効にして作り直し、同じ名前で入れ直す。

- `nihonkigyohyakka`: `RESEND_API_KEY`、`STRIPE_WEBHOOK_SECRET`、`VAPID_PUBLIC_KEY`・`VAPID_PRIVATE_KEY`（**通知の鍵を変えると、登録済みの通知は届かなくなり、利用者の再登録が要る**）
- `kigyo-admin`: `docs/admin-app.md` の表
- `company-type-shindan`: `RESEND_API_KEY`、`STRIPE_SECRET_KEY`、`STRIPE_PRICE_ID`
- GitHub Actions: `CLOUDFLARE_API_TOKEN`、`CLOUDFLARE_ACCOUNT_ID`、EDINET の鍵
