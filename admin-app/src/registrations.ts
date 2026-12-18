import { esc } from "./html";

/**
 * 登録者 (JCE-300): the free registration's intake ledger, read from the same D1 the site Worker
 * writes. Read-only here — deleting a registration is the reader's own act on the account page.
 * E-mail addresses are personal data: they live only in D1 and on this Access-guarded screen,
 * never in the repository.
 */

export type RegistrationsDb = {
  prepare(sql: string): {
    bind(...values: unknown[]): {
      all<T>(): Promise<{ results: T[] }>;
      first<T>(): Promise<T | null>;
    };
  };
};

type Row = {
  email: string;
  created_at: string;
  source: string | null;
  consent_at: string | null;
  consent_version: string | null;
  verified_at: string | null;
  last_login_at: string | null;
};

export type RegistrationsView = {
  total: number;
  verified: number;
  bySource: { source: string; count: number }[];
  recent: Row[];
};

export async function loadRegistrations(db: RegistrationsDb | undefined): Promise<RegistrationsView | null> {
  if (!db) return null;
  const totals = await db
    .prepare("SELECT COUNT(*) AS total, SUM(CASE WHEN verified_at IS NOT NULL THEN 1 ELSE 0 END) AS verified FROM accounts")
    .bind()
    .first<{ total: number; verified: number | null }>();
  const { results: bySource } = await db
    .prepare("SELECT COALESCE(source, '（記録なし）') AS source, COUNT(*) AS count FROM accounts GROUP BY source ORDER BY count DESC")
    .bind()
    .all<{ source: string; count: number }>();
  const { results: recent } = await db
    .prepare("SELECT email, created_at, source, consent_at, consent_version, verified_at, last_login_at FROM accounts ORDER BY created_at DESC LIMIT 100")
    .bind()
    .all<Row>();
  return { total: totals?.total ?? 0, verified: totals?.verified ?? 0, bySource, recent };
}

const day = (iso: string | null) => (iso ? esc(iso.slice(0, 10)) : "—");

/**
 * An address as this screen shows it: the first character and the domain (a***@example.com).
 * Enough to tell rows apart and see where readers come from; a screenshot or a shoulder never
 * carries a full address. The row read from D1 is unchanged — only what is drawn is minimized.
 */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at < 1) return "***";
  return `${email.slice(0, 1)}***@${email.slice(at + 1)}`;
}

export function renderRegistrations(view: RegistrationsView | null): string {
  if (!view) {
    return `<h1>登録者</h1><div class="card bad">登録の保存先（D1）がまだ設定されていません。Cloudflare のダッシュボードで、Worker「kigyo-admin」に D1 バインディング「REGISTRATIONS_DB」（kigyo-push）を追加してください。</div>`;
  }
  const sources = view.bySource.map((r) => `<tr><td>${esc(r.source)}</td><td class="num">${r.count}</td></tr>`).join("");
  const rows = view.recent
    .map(
      (r) => `<tr><td>${esc(maskEmail(r.email))}</td><td>${day(r.created_at)}</td><td>${r.verified_at ? `<span class="pill ok">登録完了 ${day(r.verified_at)}</span>` : `<span class="pill warn">未完了</span>`}</td><td>${esc(r.source ?? "—")}</td><td>${day(r.consent_at)}${r.consent_version ? `（${esc(r.consent_version)}）` : ""}</td><td>${day(r.last_login_at)}</td></tr>`,
    )
    .join("");
  return `<h1>登録者</h1>
<div class="grid g4">
<div class="panel"><div class="lb muted">登録の控え</div><div class="v" style="font-size:1.45rem;font-weight:700">${view.total}</div><div class="muted">メール送信を依頼したアドレス</div></div>
<div class="panel"><div class="lb muted">登録完了</div><div class="v" style="font-size:1.45rem;font-weight:700">${view.verified}</div><div class="muted">リンク／コードを確認したアドレス</div></div>
</div>
<div class="panel" style="margin-top:14px"><h2>経路別</h2><div class="tw"><table><thead><tr><th>経路</th><th class="num">件数</th></tr></thead><tbody>${sources || `<tr><td colspan="2" class="muted">まだありません</td></tr>`}</tbody></table></div></div>
<div class="panel" style="margin-top:14px"><h2>最近の登録（100件まで）</h2><div class="tw"><table><thead><tr><th>メールアドレス</th><th>依頼日</th><th>状態</th><th>経路</th><th>同意</th><th>最終ログイン</th></tr></thead><tbody>${rows || `<tr><td colspan="6" class="muted">まだありません</td></tr>`}</tbody></table></div>
<p class="muted">削除は本人がアカウント画面から行います。ここでは読み取りのみです。</p></div>`;
}
