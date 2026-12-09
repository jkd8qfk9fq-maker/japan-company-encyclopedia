"use client";

import { createContext, useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ANALYSIS_FEATURES_OPEN, analysisEntitled, applyPlan, bindEnteredCode, checkPlan, codeFromCookie, isValidCode, useAccountPending, usePlan } from "@/lib/plan";
import { useLocalStore } from "@/hooks/use-local-store";
import { trackEvent } from "@/lib/analytics/runtime";
import { claimReportPreview, firstCourseStore, reportPreviewStore } from "@/lib/storage/stores";
import { T } from "@/components/i18n/t";
import { TrackedLink } from "@/components/analytics/tracked-link";

/**
 * The gate of the analysis layer (JCE-078), opened by JCE-101 (SaaS Step 2). The free part of
 * the analysis (own values and industry medians) is rendered outside this gate for every reader.
 * What sits inside — the distributions, the multi-period trends, the linked economic indicators,
 * and with them the full printable report — opens only for a reader whose purchase code the
 * billing record says is paid: this site's own entitlements first, the 診断 site's borrowed
 * check as the migration fallback (JCE-100's union check in `checkPlan`). Like PremiumGate this
 * is a view switch on a static page, not a wall: the entitlement is what the code check returns,
 * and a code that is not paid never renders the children in this browser.
 *
 * ANALYSIS_FEATURES_OPEN is the layer's on/off switch: while it is off the layer is "in
 * preparation" again and no code opens it (JCE-078's Phase 1 state).
 */
/** A subscription that never fires: the mount signal below only needs the server/client snapshot split. */
const subscribeNothing = () => () => {};

/** The purchase-code entry both analysis gates share: a paid answer stores the plan, and every gate on the page opens. */
function useCodeEntry() {
  const [code, setCode] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "inactive" | "error">("idle");
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!isValidCode(code)) return;
    setStatus("sending");
    try {
      const result = await checkPlan(code.trim());
      applyPlan(result);
      // JCE-173 stage 2: a code entered while signed in is bound to the account, so it need not be typed again.
      if (result.active) bindEnteredCode(code.trim());
      setStatus(result.active ? "idle" : "inactive");
    } catch {
      setStatus("error");
    }
  };
  return { code, setCode, status, submit };
}

function CodeEntryForm({ id, entry }: { id: string; entry: ReturnType<typeof useCodeEntry> }) {
  return (
    <>
      <form onSubmit={entry.submit} className="mt-4 flex max-w-md flex-wrap items-center gap-2">
        <label htmlFor={id} className="sr-only">
          <T m={{ ja: "購入コード", en: "Purchase code" }} />
        </label>
        <input
          id={id}
          value={entry.code}
          onChange={(e) => entry.setCode(e.target.value)}
          placeholder="購入コード（sub_…）"
          autoComplete="off"
          spellCheck={false}
          className="figures min-w-0 flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={!isValidCode(entry.code) || entry.status === "sending"}
          className="rounded-md bg-foreground px-4 py-2 text-sm text-background disabled:opacity-50"
        >
          {entry.status === "sending" ? <T m={{ ja: "確認中…", en: "Checking…" }} /> : <T m={{ ja: "コードで開く", en: "Open with code" }} />}
        </button>
      </form>
      {entry.status === "inactive" && <p className="mt-2 text-xs text-muted-foreground"><T m={{ ja: "このコードは、いま有効ではありません。", en: "This code is not currently valid." }} /></p>}
      {entry.status === "error" && <p className="mt-2 text-xs text-muted-foreground"><T m={{ ja: "確認できませんでした。しばらくしてからもう一度お試しください。", en: "Could not verify. Please try again later." }} /></p>}
    </>
  );
}

export function AnalysisGate({ children }: { children: React.ReactNode }) {
  const plan = usePlan();
  const entry = useCodeEntry();

  if (!ANALYSIS_FEATURES_OPEN) {
    return (
      <div className="rounded-md border border-border bg-paper p-5 print:hidden md:p-6">
        <p className="text-xs font-semibold tracking-[0.12em] text-muted-foreground">ANALYSIS</p>
        <h3 className="mt-1 font-serif text-lg font-semibold"><T m={{ ja: "分析の詳細（分布・推移・経済指標）", en: "Analysis details (distribution, trends, economic indicators)" }} /></h3>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
          <T m={{ ja: "各観点の要点（自社の値と業界の中央値）は上の表で無料で公開しています。「この会社の今」の答え、分布の全体像（四分位・順位・パーセンタイル）、複数期の推移、業界に対応づけた経済指標との接続は、分析レイヤーとして提供を準備しています。販売の形が決まり次第、この場所で案内します。", en: "The key points for each perspective (the company's value and the industry median) are free in the table above. The answer to \"This Company Now,\" the full distribution (quartiles, rank, percentile), multi-year trends, and links to economic indicators mapped to the industry are being prepared as an analysis layer. We will announce details here once the sales format is decided." }} />
        </p>
        <p className="mt-3 text-sm">
          <Link href="/analysis" className="underline underline-offset-4">
            <T m={{ ja: "分析の考え方と5観点について", en: "About the analysis approach and the 5 perspectives" }} />
          </Link>
        </p>
      </div>
    );
  }

  if (analysisEntitled(plan)) return <>{children}</>;

  return (
    <div className="rounded-md border border-border bg-paper p-5 print:hidden md:p-6">
      <p className="text-xs font-semibold tracking-[0.12em] text-muted-foreground">ANALYSIS</p>
      <h3 className="mt-1 font-serif text-lg font-semibold"><T m={{ ja: "分析の詳細（分布・推移・経済指標）", en: "Analysis details (distribution, trends, economic indicators)" }} /></h3>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
        <T m={{ ja: "各観点の要点（自社の値と業界の中央値）は上の表で無料で公開しています。分布の全体像（四分位・順位・パーセンタイル）、複数期の推移、業界に対応づけた経済指標との接続と、分析を含むレポート全体の印刷・PDF保存は、有効な購入コードをお持ちの方の範囲です。冒頭の「この会社の今」の答えも、同じコードで開きます。コードを入力すると、このブラウザで全分析が開きます。", en: "The key points for each perspective (the company's value and the industry median) are free in the table above. The full distribution (quartiles, rank, percentile), multi-year trends, links to economic indicators mapped to the industry, and printing or saving the entire report, including the analysis, as a PDF are available to those with a valid purchase code. The answer to \"This Company Now\" at the top opens with the same code. Enter the code to open the full analysis in this browser." }} />
      </p>
      <CodeEntryForm id="analysis-plan-code" entry={entry} />
      <p className="mt-3 text-xs leading-5 text-muted-foreground">
        <T m={{ ja: "購入コードは、権利の確認のためだけに送信され、このブラウザに保存されます。氏名や閲覧の記録は送られません。", en: "The purchase code is sent only to verify entitlement and is saved in this browser. Your name and browsing history are not sent." }} />
      </p>
      <p className="mt-3 text-sm">
        <Link href="/analysis" className="underline underline-offset-4">
          <T m={{ ja: "分析の考え方と5観点について", en: "About the analysis approach and the 5 perspectives" }} />
        </Link>
      </p>
    </div>
  );
}

/**
 * The gate of 「この会社の今」 (JCE-120): the meaning layer's answers are the analysis layer's core, so the
 * full sentences render only for an entitled reader — the same entitlement as AnalysisGate, and a code
 * entered in either gate opens both. A reader without the entitlement gets the entrance (`fallback`:
 * the heading and the questions this company answers, no sentence and no figure), with the code entry
 * directly under it. While the layer itself is off, the entrance stands alone and the layer's own
 * preparation note below carries the state.
 */
/**
 * How the report inside ReportGate is being read (JCE-189): in full by a plan holder, or as the free
 * preview of its first chapter. The report's own pieces read this — its later chapters, the meaning
 * layer's gate and its print actions. Outside the report door the default is "full": the company
 * page's meaning gate and every other reader of these components see exactly what they saw before.
 */
const ReportModeContext = createContext<"full" | "preview">("full");

export function useReportMode(): "full" | "preview" {
  return useContext(ReportModeContext);
}

/**
 * A chapter past the first, while the preview is read (JCE-189): the chapter's place keeps a notice
 * saying the rest opens with Premium. The chapter shell itself — its number, title and place in the
 * table of contents — is rendered by CompanyReport either way; only the body is held back.
 */
export function ReportChapterGate({ children }: { children: React.ReactNode }) {
  if (useReportMode() !== "preview") return <>{children}</>;
  return (
    <div className="rounded-md border border-border bg-paper p-5">
      <p className="max-w-2xl text-sm leading-6 text-muted-foreground">
        <T m={{ ja: "この先はプレミアムで開きます。無料体験では、冒頭の「企業概要と要点」だけを表示しています。", en: "What follows opens with Premium. The free preview shows only the first chapter, “Company overview and key points”." }} />
      </p>
      <p className="mt-3 text-sm">
        {/* JCE-253: the preview-to-premium step of the report funnel, name only. */}
        <TrackedLink external={false} event="report_preview_to_premium" href="/premium" className="underline underline-offset-4">
          <T m={{ ja: "プレミアムで開くものを見る", en: "See what Premium opens" }} />
        </TrackedLink>
      </p>
    </div>
  );
}

/** The report's print actions and their links: part of a full read only, never of the preview (JCE-189). */
export function ReportFullOnly({ children }: { children: React.ReactNode }) {
  if (useReportMode() === "preview") return null;
  return <>{children}</>;
}

/**
 * The door of the company report as a whole (JCE-171): the report is a premium page again — the operator
 * closed the report alone out of what JCE-075 had opened, leaving the other opened features as they are.
 * The entitlement is the analysis layer's own (`analysisEntitled`: the real ¥1,100 plan, server-checked;
 * never PREMIUM_FEATURES_OPEN). A reader without it never sees the report: once this browser's plan state
 * has settled, the gate sends them to /premium, the page that explains what the plan opens. While a plan
 * may still be arriving — the 診断 site left a code in a cookie and the check `usePlan` runs on mount has
 * not stored its answer yet — the gate shows this notice with the code entry instead of redirecting, so a
 * subscriber is never sent away by mistake. The static HTML is this notice: the free view of the report's
 * URL, as with every gate on this site.
 *
 * JCE-173: the plan state now also carries the signed-in account's subscriptions (`usePlan` merges
 * them in), and the door waits for the account's first answer the same way — the judgement and the
 * destination are exactly JCE-171's; only the material the judgement reads has widened.
 *
 * JCE-189: one explicit exception to the door, decided by the operator — the free preview of the
 * report's head. A reader without the plan who arrives with an intent to try (the first course's
 * marker, a visit from the diagnosis site or from /premium, the `preview` URL parameter, or the
 * intent the /premium page's own link stood) may read the first chapter of one company's report —
 * one company per browser, recorded in this browser only (`report-preview`), on the same
 * view-switch premise as every gate here. Later chapters show a notice in the body's place, the
 * forecasts chapter stays as free as it already was, and no print action is offered. The company
 * is read from this page's own path; the print page's path never matches, so the sheet itself is
 * never a preview. A browser whose one company is another company gets JCE-171's answer, with a
 * line saying the preview is one company only.
 */
/**
 * The report page's own company id, from its path; the print page's path never matches (JCE-189).
 * This site runs with `trailingSlash: true`, so `usePathname` hands the path with its trailing
 * slash (`/companies/<id>/report/`) — the slash is optional here, or the id never matches and the
 * preview reads "closed" for every visit (the JCE-189 fix recorded in decisions.md). Exported for
 * the regression test in tests/report-gate.test.ts.
 */
export function previewCompanyIdFromPath(pathname: string | null): string | null {
  const match = pathname?.match(/^\/companies\/([a-z0-9]+(?:-[a-z0-9]+)*)\/report\/?$/);
  return match ? match[1] : null;
}

/**
 * Whether this visit itself carries an intent to try the report's head (JCE-189), from what only
 * the browser can see: the first course's marker, an arrival from the diagnosis site or from
 * /premium (origins and paths only, never a value), or the `preview` parameter on the URL. The
 * intent the /premium page's link stored is read with the preview record itself, in the gate.
 * Client snapshot only — the server snapshot is "no intent", so the static HTML is unchanged.
 */
function visitHasPreviewIntent(): boolean {
  if (firstCourseStore.get()) return true;
  const referrer = document.referrer;
  if (referrer.startsWith("https://shindan.kigyo-hyakka.com")) return true;
  if (referrer.startsWith(`${window.location.origin}/premium`)) return true;
  return new URLSearchParams(window.location.search).has("preview");
}

export function ReportGate({ children }: { children: React.ReactNode }) {
  const plan = usePlan();
  const entry = useCodeEntry();
  const router = useRouter();
  const pathname = usePathname();
  const entitled = analysisEntitled(plan);
  const awaitingCheck = plan === null && codeFromCookie() !== null;
  // JCE-173: the account's first answer is another check that may still be arriving — while it is,
  // a signed-in subscriber is in the same position as the unchecked code cookie above, so the door
  // waits for it too. The judgement and the destination are unchanged; only the material widened.
  const accountPending = useAccountPending();
  // False through the server render and the first client paint (the static HTML is the free view,
  // as everywhere on this site), true from then on — the codebase's usual mount signal.
  const mounted = useSyncExternalStore(subscribeNothing, () => true, () => false);
  // JCE-189: the preview's judgement, derived once the plan's checks have settled — "pending"
  // until then (the notice below stands, as it does for the checks), then "open" for the one free
  // company, "spent" when another company already holds this browser's one preview, "claimable"
  // for an intent-carrying visit that has not taken the slot yet, and "closed" for a visit with
  // no intent to try.
  const previewCompanyId = previewCompanyIdFromPath(pathname);
  const previewRecord = useLocalStore(reportPreviewStore);
  const visitIntent = useSyncExternalStore(subscribeNothing, visitHasPreviewIntent, () => false);
  const settled = mounted && !awaitingCheck && !accountPending;
  let preview: "pending" | "open" | "spent" | "claimable" | "closed" = "pending";
  if (settled && !entitled) {
    if (!previewCompanyId) preview = "closed";
    else if (previewRecord?.companyId === previewCompanyId) preview = "open";
    else if (previewRecord?.companyId) preview = "spent";
    else if (visitIntent || previewRecord?.intentAt) preview = "claimable";
    else preview = "closed";
  }
  // Taking the slot is a write to the browser's own record (and the one counted event), not state:
  // the record's change re-renders the gate through the store, and the judgement above turns "open".
  useEffect(() => {
    if (preview !== "claimable" || !previewCompanyId) return;
    if (claimReportPreview(previewCompanyId) === "claimed") trackEvent("report_preview_open");
  }, [preview, previewCompanyId]);
  useEffect(() => {
    if (settled && !entitled && (preview === "closed" || preview === "spent")) router.replace("/premium");
  }, [settled, entitled, preview, router]);
  // JCE-253: count each visit that actually reads the preview (report_preview_open counts only
  // the one claim), once per page mount — a name only, after consent, as every event here.
  const previewViewCounted = useRef(false);
  useEffect(() => {
    if (preview !== "open" || previewViewCounted.current) return;
    previewViewCounted.current = true;
    trackEvent("report_preview_view");
  }, [preview]);

  if (entitled) return <>{children}</>;

  if (preview === "open") {
    return (
      <ReportModeContext.Provider value="preview">
        <div className="border-b border-border bg-paper print:hidden">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-1 px-5 py-2.5 text-xs leading-5 md:px-8">
            <p>
              <span className="font-semibold">
                <T m={{ ja: "無料体験で読んでいます。", en: "You are reading the free preview." }} />
              </span>{" "}
              <T m={{ ja: "このレポートの冒頭（企業概要と要点）だけを、1社分だけ無料で表示しています。この先の章はプレミアムで開きます。", en: "Only the head of this report — its first chapter — is shown, free for one company. The chapters after it open with Premium." }} />
            </p>
            <TrackedLink external={false} event="report_preview_to_premium" href="/premium" className="inline-flex min-h-9 items-center font-medium underline underline-offset-4 hover:text-foreground">
              <T m={{ ja: "プレミアムで開くものを見る", en: "See what Premium opens" }} />
            </TrackedLink>
          </div>
        </div>
        {children}
      </ReportModeContext.Provider>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-5 pt-10 pb-16 md:px-8">
      <p className="text-xs font-semibold tracking-[0.12em] text-muted-foreground">PREMIUM</p>
      <h1 className="mt-1 font-serif text-xl font-semibold"><T m={{ ja: "企業レポートは、プレミアムで開きます", en: "Company reports open with Premium" }} /></h1>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
        <T m={{ ja: "企業レポート（「この会社の今」の答えと分析、5期の数字・売上の内訳・業界の中での位置、印刷・PDF保存）は、プレミアム（有料β・月額1,100円）の範囲です。プレミアムの案内へ移動します。すでに申し込んだ方は、申し込み時のメールアドレスでログインすると、購入コードなしで開きます。購入コードを入力しても、このブラウザで開きます。", en: "Company reports (the answer to \"This Company Now\" and the analysis, five fiscal years of figures, the revenue breakdown, the position within the industry, and printing / PDF saving) are part of Premium (paid beta, ¥1,100 per month). You are being taken to the Premium page. If you have already subscribed, sign in with the address you subscribed with and the report opens with no code to enter; entering your purchase code also opens it in this browser." }} />
      </p>
      {preview === "spent" && (
        <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
          <T m={{ ja: "無料体験は1社まで使えます。このブラウザでは、すでに別の会社で体験を使っています。続きはプレミアムで開きます。", en: "The free preview is for one company only, and this browser has already used it on another company. The rest opens with Premium." }} />
        </p>
      )}
      <p className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm">
        <Link href="/premium" className="underline underline-offset-4">
          <T m={{ ja: "プレミアムで開くものを見る", en: "See what Premium opens" }} />
        </Link>
        <Link href="/account" className="underline underline-offset-4">
          <T m={{ ja: "ログインする", en: "Sign in" }} />
        </Link>
      </p>
      <CodeEntryForm id="report-plan-code" entry={entry} />
      <p className="mt-3 text-xs leading-5 text-muted-foreground">
        <T m={{ ja: "購入コードは、権利の確認のためだけに送信され、このブラウザに保存されます。氏名や閲覧の記録は送られません。", en: "The purchase code is sent only to verify entitlement and is saved in this browser. Your name and browsing history are not sent." }} />
      </p>
    </div>
  );
}

export function MeaningGate({ children, fallback }: { children: React.ReactNode; fallback: React.ReactNode }) {
  const plan = usePlan();
  const entry = useCodeEntry();
  const reportMode = useReportMode();

  if (analysisEntitled(plan)) return <>{children}</>;
  if (!ANALYSIS_FEATURES_OPEN) return <>{fallback}</>;
  // JCE-189: inside the report's free preview, the first chapter — these sentences included — is
  // the trial itself, so the answers render. On the company page there is no preview around this
  // gate (the context's default), and nothing changes there.
  if (reportMode === "preview") return <>{children}</>;

  return (
    <div className="print:hidden">
      {fallback}
      <CodeEntryForm id="meaning-plan-code" entry={entry} />
      <p className="mt-3 text-xs leading-5 text-muted-foreground">
        <T m={{ ja: "購入コードは、権利の確認のためだけに送信され、このブラウザに保存されます。氏名や閲覧の記録は送られません。", en: "The purchase code is sent only to verify entitlement and is saved in this browser. Your name and browsing history are not sent." }} />
      </p>
    </div>
  );
}
