"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { bindCodeToAccount, deleteAccount, isValidCode, logoutAccount, refreshAccount, requestLoginLink, useAccount, verifyLoginCode, verifyLoginToken } from "@/lib/plan";
import { isInstalled } from "@/lib/push";
import { T } from "@/components/i18n/t";
import { PasskeyLoginButton, PasskeySection } from "./passkey-section";

/**
 * The account panel (JCE-173): sign in by a mailed one-time link (no password), see what the
 * account's subscriptions give it, bind a purchase code to the account (stage 2), and sign out.
 * The session itself is the Worker's httpOnly cookie; this panel only renders /api/account's
 * answers and sends the requests. Signing in is for the paid features — nothing here is
 * needed to read the free site.
 *
 * JCE-177: the mail also carries a six-digit code, entered on this very screen. A link signs in
 * only the browser that opens it, and a home-screen app shares no storage with any browser, so
 * in the app the code is the front door: standalone shows it first, a browser keeps the link
 * first and offers the code alongside.
 */

const EMAIL_PATTERN = /^[^\s@"<>,;]{1,64}@[A-Za-z0-9.-]{1,190}\.[A-Za-z]{2,24}$/;

function untilText(paidUntil: number): string {
  return new Date(paidUntil).toLocaleDateString("ja-JP", { year: "numeric", month: "long", day: "numeric" });
}

export function AccountPanel() {
  const account = useAccount();
  const [verifyState, setVerifyState] = useState<"none" | "verifying" | "gone" | "error">("none");
  const [email, setEmail] = useState("");
  const [loginStatus, setLoginStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [loginCode, setLoginCode] = useState("");
  const [codeStatus, setCodeStatus] = useState<"idle" | "sending" | "gone" | "error">("idle");
  // Read in the effect like the clock: the server cannot know this screen is a home-screen app.
  const [standalone, setStandalone] = useState(false);
  const [consent, setConsent] = useState(false);
  const [deleteState, setDeleteState] = useState<"idle" | "confirm" | "deleting" | "error">("idle");
  const [code, setCode] = useState("");
  const [bindStatus, setBindStatus] = useState<"idle" | "sending" | "done" | "inactive" | "error">("idle");
  // The clock is read in the effect, never in render (the codebase's rule): until it lands, a stored
  // plan renders as it was last answered.
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    queueMicrotask(() => {
      setNow(Date.now());
      setStandalone(isInstalled());
    });
    const params = new URLSearchParams(window.location.hash.slice(1));
    const token = params.get("t");
    if (token) {
      // The token leaves the address at once, so it is not kept in history or shown on screen.
      window.history.replaceState(window.history.state, "", window.location.pathname);
      queueMicrotask(() => setVerifyState("verifying"));
      verifyLoginToken(token).then(
        () => setVerifyState("none"),
        (error: Error & { status?: number }) => setVerifyState(error.status === 410 ? "gone" : "error"),
      );
      return;
    }
    void refreshAccount();
  }, []);

  const submitLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!EMAIL_PATTERN.test(email.trim()) || !consent) return;
    setLoginStatus("sending");
    try {
      const from = new URLSearchParams(window.location.search).get("from") ?? "account";
      await requestLoginLink(email.trim(), from);
      setLoginStatus("sent");
    } catch {
      setLoginStatus("error");
    }
  };

  const submitCode = async (event: React.FormEvent) => {
    event.preventDefault();
    if (loginCode.length !== 6) return;
    setCodeStatus("sending");
    try {
      await verifyLoginCode(email.trim(), loginCode);
      setCodeStatus("idle");
    } catch (error) {
      setCodeStatus((error as { status?: number }).status === 410 ? "gone" : "error");
    }
  };

  const resetLogin = () => {
    setLoginStatus("idle");
    setLoginCode("");
    setCodeStatus("idle");
  };

  const submitBind = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!isValidCode(code)) return;
    setBindStatus("sending");
    try {
      const state = await bindCodeToAccount(code.trim());
      setBindStatus(state.plan ? "done" : "inactive");
    } catch {
      setBindStatus("error");
    }
  };

  if (verifyState === "verifying") {
    return <p className="text-sm text-muted-foreground"><T m={{ ja: "ログインを確認しています…", en: "Confirming your sign-in…" }} /></p>;
  }

  if (account?.email) {
    const plan = account.plan && (now === null || account.plan.paidUntil > now) ? account.plan : null;
    return (
      <div>
        <p role="status" className="text-sm leading-7">
          <T m={{ ja: "ログイン中：", en: "Signed in: " }} />
          <span className="figures">{account.email}</span>
        </p>
        {plan ? (
          <p className="mt-3 text-sm leading-7">
            {plan.kind === "analysis" ? (
              <T m={{ ja: `プレミアム（有料β）が有効です（${untilText(plan.paidUntil)}まで）。企業レポートは、コードを入力しなくてもこのまま開けます。`, en: `Premium (paid beta) is active until ${untilText(plan.paidUntil)}. Company reports open as they are, with no code to enter.` }} />
            ) : (
              <T m={{ ja: `以前の企業タイプ診断のプランが登録されています（${untilText(plan.paidUntil)}まで）。診断はいま全機能が無料です。企業レポートを開くプレミアム（有料β）とは別のプランです。`, en: `An earlier company-type quiz plan is registered until ${untilText(plan.paidUntil)}. The quiz is now free in full. That plan is a separate plan from the Premium (paid beta) that opens company reports.` }} />
            )}
          </p>
        ) : (
          <p className="mt-3 text-sm leading-7">
            <T m={{ ja: "このアカウントに、有料プランは登録されていません。", en: "No paid plan is registered to this account." }} />{" "}
            <Link href="/premium" className="underline underline-offset-4">
              <T m={{ ja: "プレミアムで開くものを見る", en: "See what Premium opens" }} />
            </Link>
          </p>
        )}

        <form onSubmit={submitBind} className="mt-8 flex max-w-md flex-wrap items-center gap-2">
          <label htmlFor="account-bind-code" className="sr-only">
            <T m={{ ja: "購入コード", en: "Purchase code" }} />
          </label>
          <input
            id="account-bind-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="購入コード（sub_…）"
            autoComplete="off"
            spellCheck={false}
            className="figures min-w-0 flex-1 rounded-full border border-input bg-background px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={!isValidCode(code) || bindStatus === "sending"}
            data-status={bindStatus === "sending" ? "sending" : bindStatus === "done" ? "success" : bindStatus === "error" ? "error" : undefined}
            className="rounded-full bg-foreground px-4 py-2 text-sm text-background disabled:opacity-50"
          >
            {bindStatus === "sending" ? <T m={{ ja: "登録中…", en: "Binding…" }} /> : <T m={{ ja: "コードをアカウントに登録", en: "Bind the code" }} />}
          </button>
        </form>
        <p className="mt-2 max-w-2xl text-xs leading-5 text-muted-foreground">
          <T m={{ ja: "購入コードをすでにお持ちの方は、ここで登録すると、次からコードの入力なしで使えます。申し込み時のメールアドレスでログインした場合は、登録しなくても自動で結びついています。", en: "If you already hold a purchase code, bind it here and you will not need to enter it again. If you signed in with the address you subscribed with, the plan is already tied to this account." }} />
        </p>
        {bindStatus === "done" && <p role="status" className="mt-2 text-xs"><T m={{ ja: "登録しました。", en: "Bound." }} /></p>}
        {bindStatus === "inactive" && <p className="mt-2 text-xs text-muted-foreground"><T m={{ ja: "このコードは、いま有効ではありません。", en: "This code is not currently valid." }} /></p>}
        {bindStatus === "error" && <p className="mt-2 text-xs text-muted-foreground"><T m={{ ja: "登録できませんでした。しばらくしてからもう一度お試しください。", en: "Could not bind. Please try again later." }} /></p>}

        {account.registeredAt && (
          <p className="mt-3 text-xs text-muted-foreground">
            <T m={{ ja: `無料登録：${new Date(account.registeredAt).toLocaleDateString("ja-JP", { year: "numeric", month: "long", day: "numeric" })}`, en: `Free registration: ${new Date(account.registeredAt).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}` }} />
          </p>
        )}
        <PasskeySection />
        <p className="mt-10">
          <button
            type="button"
            onClick={() => void logoutAccount()}
            className="rounded-full glass-button px-4 py-2 text-sm"
          >
            <T m={{ ja: "ログアウト", en: "Sign out" }} />
          </button>
        </p>
        <div className="mt-8 border-t border-border pt-6">
          {deleteState === "confirm" || deleteState === "deleting" ? (
            <div>
              <p className="max-w-2xl text-sm leading-6">
                <T m={{ ja: "登録を削除すると、アカウントと、プロフィール・同意の記録、フォローした企業・図鑑・学習・分析ノートの控えと共有中のノート、登録した購入コードの結びつきが消えます。有料プランの申し込み記録は残ります。元に戻せません。", en: "Deleting the registration removes the account, its followed companies, collection and learning records, its notebooks and shared links, and the purchase-code binding. The paid-plan subscription record remains. This cannot be undone." }} />
              </p>
              <p className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={deleteState === "deleting"}
                  onClick={() => {
                    setDeleteState("deleting");
                    deleteAccount().then(() => setDeleteState("idle"), () => setDeleteState("error"));
                  }}
                  className="min-h-11 rounded-full bg-foreground px-4 py-2 text-sm text-background disabled:opacity-50"
                >
                  <T m={{ ja: "削除する", en: "Delete" }} />
                </button>
                <button type="button" onClick={() => setDeleteState("idle")} className="min-h-11 rounded-full glass-button px-4 py-2 text-sm">
                  <T m={{ ja: "やめる", en: "Cancel" }} />
                </button>
              </p>
            </div>
          ) : (
            <button type="button" onClick={() => setDeleteState("confirm")} className="min-h-11 rounded-full glass-button px-4 py-2 text-sm">
              <T m={{ ja: "登録を削除する", en: "Delete the registration" }} />
            </button>
          )}
          {deleteState === "error" && <p className="mt-2 text-xs text-muted-foreground"><T m={{ ja: "削除できませんでした。しばらくしてからもう一度お試しください。", en: "Could not delete. Please try again later." }} /></p>}
        </div>
      </div>
    );
  }

  return (
    <div>
      {verifyState === "gone" && (
        <p className="text-sm leading-7">
          <T m={{ ja: "このリンクは、使用済みか期限切れ（30分）です。下から、もう一度リンクを送ってください。", en: "This link has already been used or has expired (30 minutes). Send yourself a fresh one below." }} />
        </p>
      )}
      {verifyState === "error" && (
        <p className="text-sm leading-7">
          <T m={{ ja: "ログインを確認できませんでした。通信状態を確かめて、メールのリンクをもう一度開くか、下から送り直してください。", en: "Could not confirm the sign-in. Check your connection and open the link again, or send a fresh one below." }} />
        </p>
      )}
      <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
        <T m={{ ja: "メールアドレスに、ログインリンクと6桁のログインコードを送ります。パスワードはありません。ブラウザではリンクを押すだけ、ホーム画面のアプリでは届いたコードをこの画面に入力するとログインできます。プレミアムに申し込んだ方は、申し込み時のメールアドレスでログインすると、購入コードを入力しなくても企業レポートが開きます。登録は無料です。今後、一部の機能は無料登録した方だけが使える形にしていきます。", en: "We mail you a sign-in link and a six-digit sign-in code — there is no password. In a browser, follow the link; in the home-screen app, enter the code on this screen to sign in. If you subscribed to Premium, sign in with the address you subscribed with and company reports open with no purchase code to enter. Registration is free. Some features will become available only to registered readers." }} />
      </p>
      <PasskeyLoginButton />
      {loginStatus === "sent" ? (
        <div className="mt-5">
          <p role="status" className="text-sm leading-7">
            {standalone ? (
              <T m={{ ja: "ログイン用のメールを送りました。メールに書かれた6桁のコードを、下に入力してください（30分以内・1回だけ有効）。このアプリの中では、リンクではなくコードでログインします。", en: "The sign-in mail is on its way. Enter the six-digit code from the mail below (valid once, for 30 minutes). Inside this app, the code — not the link — is how you sign in." }} />
            ) : (
              <T m={{ ja: "ログイン用のメールを送りました。メールを開いて、リンクを押すとログインできます（30分以内・1回だけ有効）。ホーム画面のアプリで開いている方は、メールに書かれた6桁のコードを下に入力してください。", en: "The sign-in mail is on its way. Open the mail and follow the link to sign in (valid once, for 30 minutes). If you are reading in the home-screen app, enter the six-digit code from the mail below instead." }} />
            )}
          </p>
          <form onSubmit={submitCode} className="mt-4 flex max-w-md flex-wrap items-center gap-2">
            <label htmlFor="account-login-code" className="sr-only">
              <T m={{ ja: "ログインコード（6桁）", en: "Sign-in code (6 digits)" }} />
            </label>
            <input
              id="account-login-code"
              value={loginCode}
              onChange={(e) => setLoginCode(e.target.value.replace(/[^\d]/g, "").slice(0, 6))}
              placeholder="6桁のコード"
              inputMode="numeric"
              autoComplete="one-time-code"
              spellCheck={false}
              className="figures min-w-0 flex-1 rounded-full border border-input bg-background px-3 py-2 text-base tracking-[0.3em]"
            />
            <button
              type="submit"
              disabled={loginCode.length !== 6 || codeStatus === "sending"}
              data-status={codeStatus === "sending" ? "sending" : codeStatus === "error" || codeStatus === "gone" ? "error" : undefined}
              className="rounded-full bg-foreground px-4 py-2 text-sm text-background disabled:opacity-50"
            >
              {codeStatus === "sending" ? <T m={{ ja: "確認中…", en: "Checking…" }} /> : <T m={{ ja: "コードでログイン", en: "Sign in with the code" }} />}
            </button>
          </form>
          {codeStatus === "gone" && (
            <p className="mt-2 max-w-2xl text-xs leading-5 text-muted-foreground">
              <T m={{ ja: "コードが違うか、期限切れ（30分）です。5回間違えると、そのコードは使えなくなります（同じメールのリンクは使えます）。", en: "The code does not match, or it has expired (30 minutes). After five wrong tries the code stops working — the link in the same mail still works." }} />
            </p>
          )}
          {codeStatus === "error" && (
            <p className="mt-2 text-xs text-muted-foreground">
              <T m={{ ja: "確認できませんでした。通信状態を確かめて、もう一度お試しください。", en: "Could not check the code. Check your connection and try again." }} />
            </p>
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            <button type="button" onClick={resetLogin} className="underline underline-offset-4">
              <T m={{ ja: "メールを送り直す", en: "Send the mail again" }} />
            </button>
          </p>
        </div>
      ) : (
        <form onSubmit={submitLogin} className="mt-5 flex max-w-md flex-wrap items-center gap-2">
          <label htmlFor="account-login-email" className="sr-only">
            <T m={{ ja: "メールアドレス", en: "E-mail address" }} />
          </label>
          <input
            id="account-login-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="メールアドレス"
            autoComplete="email"
            spellCheck={false}
            className="figures min-w-0 flex-1 rounded-full border border-input bg-background px-3 py-2 text-base"
          />
          <label className="flex min-h-11 w-full items-center gap-2 text-sm leading-6">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="h-5 w-5 shrink-0" />
            <span>
              <Link href="/terms-of-use" className="underline underline-offset-4"><T m={{ ja: "利用規約", en: "Terms" }} /></Link>
              <T m={{ ja: "と", en: " and " }} />
              <Link href="/privacy" className="underline underline-offset-4"><T m={{ ja: "プライバシーポリシー", en: "Privacy policy" }} /></Link>
              <T m={{ ja: "に同意して、無料登録・ログインする", en: " — I agree and register / sign in for free" }} />
            </span>
          </label>
          <p className="w-full text-xs leading-5 text-muted-foreground">
            <T m={{ ja: "上の同意は①登録・ログインに必要な利用のみです（必須）。②プロフィールの保存と集計、③他企業への共有は任意で、初期状態は未同意です。同意しなくても登録・閲覧はでき、登録後にアカウント画面で選べます。メールアドレスと氏名を他企業に共有することはありません。", en: "The consent above is only 1. registration and sign-in (required). 2. profile storage and aggregation and 3. sharing with other companies are optional and start ungranted; you can register and read without them and choose later on this page. Your e-mail address and name are never shared with other companies." }} />{" "}
            <Link href="/register/benefits" className="underline underline-offset-4">
              <T m={{ ja: "登録すると何が見れるか・同意の詳細", en: "What registration opens, and consent details" }} />
            </Link>
          </p>
          <button
            type="submit"
            disabled={!EMAIL_PATTERN.test(email.trim()) || !consent || loginStatus === "sending"}
            data-status={loginStatus === "sending" ? "sending" : loginStatus === "error" ? "error" : undefined}
            className="rounded-full bg-foreground px-4 py-2 text-sm text-background disabled:opacity-50"
          >
            {loginStatus === "sending" ? <T m={{ ja: "送信中…", en: "Sending…" }} /> : <T m={{ ja: "ログイン用のメールを送る", en: "Send the sign-in mail" }} />}
          </button>
        </form>
      )}
      {loginStatus === "error" && <p className="mt-2 text-xs text-muted-foreground"><T m={{ ja: "送れませんでした。しばらくしてからもう一度お試しください。", en: "Could not send. Please try again later." }} /></p>}
      <p className="mt-3 max-w-2xl text-xs leading-5 text-muted-foreground">
        <T m={{ ja: "メールアドレスは、ログインと権利の確認のためだけに使います。閲覧の記録と結びつけることはしません。", en: "The address is used only to sign you in and to check your entitlement. It is never tied to what you read." }} />
      </p>
    </div>
  );
}
