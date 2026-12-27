/**
 * The site lives at kigyo-hyakka.com (JCE-039). This Worker sends the old free address
 * (nihonkigyohyakka.<account>.workers.dev) and www. to it, so links already shared keep working, and answers
 * /api/push/* and a half-hourly schedule for notifications of followed companies (JCE-059), /api/mail/* for the same
 * notifications by e-mail (JCE-069), /api/sync/* for moving a reader's lists to another device (JCE-065), /api/plan and
 * /api/billing/* for this site's own billing record (JCE-100), and /api/account for e-mail sign-in
 * and account-bound entitlements (JCE-173).
 *
 * JCE-176: the redirects below are for pages. An API call is never answered with a 301 — fetch follows
 * one by turning a POST into a GET — and on the old hosts over HTTPS the handlers answer on that host
 * instead (see `redirectFor`).
 *
 * Since JCE-169 the Worker runs first only on the paths listed in `run_worker_first` (wrangler.jsonc):
 * /api/*, /sw.js, paths containing "$" (the %24 rewrite below), the share images (their content type below)
 * and — again since JCE-170 — /companies/*. Every other request — pages, RSC payloads, files, even the
 * 404 page — is served by the assets layer directly at no invocation cost. Company paths are the exception
 * because the assets layer answers a bare company path with a trailing-slash 307 and an RSC
 * (client-navigation) request for the page URL with the full HTML, which left company pages unreachable
 * by tapping; through this Worker the ASSETS binding answers them as it did before JCE-169. The redirects
 * above therefore still fire on the paths this Worker sees, while non-company page paths on www, the old
 * address or plain HTTP are answered by the assets layer itself; the pages carry their canonical URL and
 * the _headers file still sends HSTS, so already-shared links keep working and browsers that have visited
 * once upgrade themselves.
 */
const CANONICAL_HOST = "kigyo-hyakka.com";
/** Switched on 2026-11-10, after kigyo-hyakka.com answered: a failed domain attach must never send everyone to a dead address. */
const REDIRECT_OLD_HOST = true;

import { handlePush, runNotifications, type PushEnv, type Updates } from "./push/api";
import { d1Store } from "./push/store";
import { handleMail, runMailNotifications, type MailEnv } from "./mail/api";
import { d1MailStore } from "./mail/store";
import { handleSync, type SyncEnv } from "./sync/api";
import { d1SyncStore } from "./sync/store";
import { handleBilling, type BillingEnv } from "./billing/api";
import { d1BillingStore } from "./billing/store";
import { handleAccount, handleViews, type AccountEnv } from "./accounts/api";
import { d1NotebookStore, handleNotebooks } from "./accounts/notebooks";
import { d1AccountStore } from "./accounts/store";

type Env = PushEnv & MailEnv & SyncEnv & BillingEnv & AccountEnv & { ASSETS: { fetch(request: Request): Promise<Response> } };

// Notifications for followed companies (JCE-059): D1 when bound (wrangler.jsonc), otherwise the feature reports itself off.
const pushStore = (env: Env) => (env.PUSH_DB ? d1Store(env.PUSH_DB as Parameters<typeof d1Store>[0]) : null);
// Moving lists between devices (JCE-065) keeps its short-lived rows in the same database.
const syncStore = (env: Env) => (env.PUSH_DB ? d1SyncStore(env.PUSH_DB as Parameters<typeof d1SyncStore>[0]) : null);
// E-mail notifications (JCE-069), for readers whose browser will not show web notifications: same database.
const mailStore = (env: Env) => (env.PUSH_DB ? d1MailStore(env.PUSH_DB as Parameters<typeof d1MailStore>[0]) : null);
// Billing entitlements (JCE-100): the plan record this site keeps itself, in the same database.
const billingStore = (env: Env) => (env.PUSH_DB ? d1BillingStore(env.PUSH_DB as Parameters<typeof d1BillingStore>[0]) : null);
// Accounts (JCE-173): e-mail sign-in and the codes bound to an account, in the same database.
const accountStore = (env: Env) => (env.PUSH_DB ? d1AccountStore(env.PUSH_DB as Parameters<typeof d1AccountStore>[0]) : null);
// The notebooks an account holds and the ones its owner shares (JCE-445), in the same database.
const notebookStore = (env: Env) => (env.PUSH_DB ? d1NotebookStore(env.PUSH_DB as Parameters<typeof d1NotebookStore>[0]) : null);

/** Where a request should go instead, or null to serve it. Only known old hosts move: local previews are left alone. */
export function redirectTarget(requestUrl: string): string | null {
  const url = new URL(requestUrl);
  if (!url.hostname.endsWith(".workers.dev") && url.hostname !== `www.${CANONICAL_HOST}`) return null;
  url.protocol = "https:";
  url.hostname = CANONICAL_HOST;
  url.port = "";
  return url.toString();
}

/**
 * Plain HTTP must never serve the site (security audit 2026-11-18): the apex answered 200 over http:// because the
 * Cloudflare "Always Use HTTPS" setting does not cover it, and an HSTS header sent over plain HTTP is ignored by
 * browsers, so a first visit could be intercepted or rewritten. The Worker upgrades every http:// request itself,
 * so the guarantee lives in code, not in a dashboard setting. Local previews stay on HTTP.
 */
export function httpsUpgradeTarget(requestUrl: string): string | null {
  const url = new URL(requestUrl);
  if (url.protocol !== "http:") return null;
  if (url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "[::1]") return null;
  url.protocol = "https:";
  url.port = "";
  return url.toString();
}

/** The paths this Worker answers itself rather than serving from the assets. */
const isApiPath = (pathname: string) => pathname.startsWith("/api/");

/**
 * Where a request should be sent instead — with the status that keeps it intact — or null to serve
 * it here (JCE-176). Pages keep the long-standing moves, both 301: plain HTTP up to HTTPS, and the
 * old hosts to the canonical one. An API call is different in kind. The assets layer serves the
 * pages on www. with a 200, so a reader can land there and read; but a 301 turns a fetch POST into
 * a GET on the way, so every call such a page made — sign-in, plan checks, mail sign-up — arrived
 * as a 405, or was refused for its Origin, before any handler ran: the reader saw only a generic
 * "could not send", and nothing was recorded anywhere. An API call therefore keeps its method:
 * plain HTTP goes up with a 308, and on an old host over HTTPS the handlers answer on that host,
 * where the call's own Origin and the session cookie belong.
 */
export function redirectFor(request: Request): { target: string; status: number } | null {
  const url = new URL(request.url);
  const api = isApiPath(url.pathname);
  const upgrade = httpsUpgradeTarget(request.url);
  if (upgrade) return { target: upgrade, status: api ? 308 : 301 };
  if (api) return null;
  const target = REDIRECT_OLD_HOST ? redirectTarget(request.url) : null;
  return target ? { target, status: 301 } : null;
}

/**
 * The request the API handlers should see (JCE-176). A browser that began a POST over plain HTTP
 * keeps its original Origin header across the 308 upgrade above, so the header still names the
 * http:// origin of this same host while the request itself has arrived over HTTPS. That hop is
 * this Worker's own, so the header is rewritten to the request's origin before the handlers judge
 * it. An Origin naming any other host is left exactly as it was, and the handlers refuse it as
 * before — the cross-site check is not weakened.
 */
export function apiRequest(request: Request): Request {
  const url = new URL(request.url);
  if (url.protocol !== "https:") return request;
  if (request.headers.get("origin") !== `http://${url.host}`) return request;
  const headers = new Headers(request.headers);
  headers.set("origin", url.origin);
  return new Request(request, { headers });
}

const HSTS = "max-age=31536000; includeSubDomains";
const CSP = "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests";
/**
 * The full script policy is not enforced yet: the pages carry Next.js inline scripts and AdSense / Analytics load
 * from several hosts, so an enforced script-src would break them. Report-Only collects what a real policy would
 * have blocked, in the browser console, without breaking anything — the step before enforcing it.
 */
const CSP_REPORT_ONLY =
  "default-src 'self'; script-src 'self' https://www.googletagmanager.com https://www.google-analytics.com https://pagead2.googlesyndication.com https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self' https://www.google-analytics.com https://*.google-analytics.com https://pagead2.googlesyndication.com https://static.cloudflareinsights.com; frame-src https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://www.google.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";

/**
 * Every response this Worker serves carries the security headers itself. The static export's `_headers` file
 * (scripts/build-static.mjs) states the same values, and since JCE-169 it is the only carrier for the pages the
 * assets layer serves directly — the generic rules held there (the /sw.js rules were the exception, lost that
 * way in the audit of 2026-11-18, which is why /sw.js still runs this Worker first). Setting them here covers
 * the /api/* JSON answers and the asset paths that still pass through, company pages among them (JCE-170).
 */
export function withSecurityHeaders(pathname: string, response: Response): Response {
  const out = new Response(response.body, response);
  if (pathname === "/sw.js") {
    // The service worker must never be served from an HTTP cache, or a broken worker could outlive its fix.
    out.headers.set("Content-Type", "application/javascript; charset=utf-8");
    out.headers.set("Cache-Control", "no-cache, no-store, must-revalidate");
    out.headers.set("Content-Security-Policy", "default-src 'self'; script-src 'self'");
    return out;
  }
  out.headers.set("Strict-Transport-Security", HSTS);
  out.headers.set("X-Content-Type-Options", "nosniff");
  out.headers.set("X-Frame-Options", "DENY");
  out.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  out.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()");
  out.headers.set("Content-Security-Policy", CSP);
  out.headers.set("Content-Security-Policy-Report-Only", CSP_REPORT_ONLY);
  return out;
}

/** A redirect that itself carries HSTS, so even a redirect answer starts the browser's HTTPS-only memory. */
function redirectResponse(target: string, status = 301): Response {
  return new Response(null, { status, headers: { Location: target, "Strict-Transport-Security": HSTS } });
}

/**
 * The request to hand the assets binding, with any `$` in the path written as `%24`.
 *
 * Next.js names the prefetch files of dynamic routes after the segment (`__next.companies.$d$company-id.__PAGE__.txt`).
 * Asked for the `$` spelling, the assets server answers with a redirect to `%24`; browsers that put `$` back on the
 * wire then loop until they give up (ERR_TOO_MANY_REDIRECTS), so every prefetch of a company or industry page failed
 * and navigation fell back to full page loads. Asking for the encoded name directly returns the file.
 */
export function assetRequest(request: Request): Request {
  const url = new URL(request.url);
  if (!url.pathname.includes("$")) return request;
  url.pathname = url.pathname.replaceAll("$", "%24");
  return new Request(url.toString(), request);
}

/**
 * The share images of JCE-062 are exported as `…/opengraph-image`, with no extension, so the assets server cannot tell
 * they are PNG; a crawler that trusts the header would not show them. Only a successful answer is relabelled.
 */
export function withShareImageType(pathname: string, response: Response): Response {
  if (!pathname.endsWith("/opengraph-image") || !response.ok) return response;
  const out = new Response(response.body, response);
  out.headers.set("content-type", "image/png");
  return out;
}

const worker = {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    const redirect = redirectFor(request);
    if (redirect) return redirectResponse(redirect.target, redirect.status);
    // API calls are served on the host they were made to (JCE-176); the handlers see the request
    // with any Origin left by this Worker's own HTTP upgrade rewritten (see `apiRequest`).
    const api = isApiPath(pathname) ? apiRequest(request) : request;
    if (pathname.startsWith("/api/push/")) return withSecurityHeaders(pathname, await handlePush(api, env, pushStore(env)));
    if (pathname.startsWith("/api/mail/")) return withSecurityHeaders(pathname, await handleMail(api, env, mailStore(env)));
    if (pathname.startsWith("/api/sync/")) return withSecurityHeaders(pathname, await handleSync(api, env, syncStore(env)));
    if (pathname === "/api/plan" || pathname.startsWith("/api/billing/")) return withSecurityHeaders(pathname, await handleBilling(api, env, billingStore(env)));
    if (pathname === "/api/account/notebooks" || pathname.startsWith("/api/account/notebooks/") || pathname.startsWith("/api/notebooks/shared/"))
      return withSecurityHeaders(pathname, await handleNotebooks(api, env, accountStore(env), billingStore(env), notebookStore(env)));
    if (pathname === "/api/account" || pathname.startsWith("/api/account/")) return withSecurityHeaders(pathname, await handleAccount(api, env, accountStore(env), billingStore(env)));
    if (pathname === "/api/views") return withSecurityHeaders(pathname, await handleViews(api, env, accountStore(env)));
    return withSecurityHeaders(pathname, withShareImageType(pathname, await env.ASSETS.fetch(assetRequest(request))));
  },
  // Every 30 minutes (wrangler.jsonc › triggers): announce what /updates.json — the live site — newly lists, by push and by e-mail.
  async scheduled(_controller: unknown, env: Env): Promise<void> {
    await syncStore(env)?.prune(Date.now());
    // Login requests prune too, but a quiet week has none; the schedule keeps the 30-day retention honest.
    await accountStore(env)?.prune(Date.now());
    // Read once for both channels, so push and e-mail announce the same list.
    let updates: Promise<Updates> | null = null;
    const load = () =>
      (updates ??= env.ASSETS.fetch(new Request(`https://${CANONICAL_HOST}/updates.json`)).then((r) => r.json() as Promise<Updates>));
    await runNotifications(env, pushStore(env), load);
    await runMailNotifications(env, mailStore(env), load);
  },
};

export default worker;
