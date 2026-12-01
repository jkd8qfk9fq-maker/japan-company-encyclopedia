"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { bindCodeToAccount, isValidCode, logoutAccount, refreshAccount, requestLoginLink, useAccount, verifyLoginToken } from "@/lib/plan";
import { T } from "@/components/i18n/t";

/**
 * The account panel (JCE-173): sign in by a mailed one-time link (no password), see what the
 * account's subscriptions give it, bind a purchase code to the account (stage 2), and sign out.
 * The session itself is the Worker's httpOnly cookie; this panel only renders /api/account's
 * answers and sends the three requests. Signing in is for the paid features — nothing here is
 * needed to read the free site.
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
  const [code, setCode] = useState("");
  const [bindStatus, setBindStatus] = useState<"idle" | "sending" | "done" | "inactive" | "error">("idle");
  // The clock is read in the effect, never in render (the codebase's rule): until it lands, a stored
  // plan renders as it was last answered.
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    queueMicrotask(() => setNow(Date.now()));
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
    if (!EMAIL_PATTERN.test(email.trim())) return;
    setLoginStatus("sending");
    try {
      await requestLoginLink(email.trim());
      setLoginStatus("sent");
    } catch {
      setLoginStatus("error");
    }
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
              <T m={{ ja: `企業タイプ診断のプレミアムが有効です（${untilText(plan.paidUntil)}まで）。企業レポートを開くプレミアム（有料β）とは別のプランです。`, en: `The company-type diagnosis Premium is active until ${untilText(plan.paidUntil)}. It is a separate plan from the Premium (paid beta) that opens company reports.` }} />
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
            className="figures min-w-0 flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={!isValidCode(code) || bindStatus === "sending"}
            className="rounded-md bg-foreground px-4 py-2 text-sm text-background disabled:opacity-50"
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

        <p className="mt-10">
          <button
            type="button"
            onClick={() => void logoutAccount()}
            className="rounded-md border border-border px-4 py-2 text-sm"
          >
            <T m={{ ja: "ログアウト", en: "Sign out" }} />
          </button>
        </p>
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
        <T m={{ ja: "メールアドレスにログインリンクを送ります。パスワードはありません。プレミアムに申し込んだ方は、申し込み時のメールアドレスでログインすると、購入コードを入力しなくても企業レポートが開きます。ログインは有料の機能を使うときだけで、無料で読むのにログインは要りません。", en: "We mail you a sign-in link — there is no password. If you subscribed to Premium, sign in with the address you subscribed with and company reports open with no purchase code to enter. Signing in is only for the paid features; reading the free site never needs it." }} />
      </p>
      {loginStatus === "sent" ? (
        <p role="status" className="mt-5 text-sm leading-7">
          <T m={{ ja: "ログインリンクを送りました。メールを開いて、リンクを押してください（30分以内・1回だけ有効）。", en: "The sign-in link is on its way. Open the mail and follow the link (valid once, for 30 minutes)." }} />
        </p>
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
            className="figures min-w-0 flex-1 rounded-md border border-border bg-background px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={!EMAIL_PATTERN.test(email.trim()) || loginStatus === "sending"}
            className="rounded-md bg-foreground px-4 py-2 text-sm text-background disabled:opacity-50"
          >
            {loginStatus === "sending" ? <T m={{ ja: "送信中…", en: "Sending…" }} /> : <T m={{ ja: "ログインリンクを送る", en: "Send the sign-in link" }} />}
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
