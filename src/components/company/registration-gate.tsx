"use client";

import Link from "next/link";
import { useRegistration } from "@/lib/plan";
import { T } from "@/components/i18n/t";

/**
 * Wraps a part of the page that opens with the free registration (plan A, JCE-313: 業績推移・
 * セグメント・人的資本・比較・事業詳細). The judgement is PremiumGate's: the static HTML holds
 * the gated card for every reader — crawler and unregistered alike, so there is no cloaking —
 * and the children render only once this browser's account answer says the reader is signed in.
 * The gated content therefore remains in the page payload (a soft gate, like the premium one);
 * the overview and basic figures outside the gate keep their present text. Prices and the paid
 * boundary are not touched by this gate.
 */
export function RegistrationGate({
  title,
  teaser,
  readOn = true,
  children,
}: {
  title: React.ReactNode;
  teaser?: React.ReactNode;
  /** Offers to skip past the gate; only a company page has something below it to go to. */
  readOn?: boolean;
  children: React.ReactNode;
}) {
  const registered = useRegistration();

  if (registered) return <>{children}</>;

  return (
    <div className="gate-surface rounded-2xl p-5 md:p-6">
      <p className="inline-block rounded-full border border-current bg-[var(--signup)] px-3 py-0.5 text-xs font-semibold tracking-[0.12em] text-[var(--signup-foreground)]"><T m={{ ja: "無料登録", en: "FREE SIGN-UP" }} /></p>
      <h3 className="mt-1 font-serif text-lg font-semibold"><T m={{ ja: "続きは無料登録で見られます", en: "Sign up free to see the rest" }} /></h3>
      <p className="mt-2 text-sm font-medium leading-6">{title}</p>
      {teaser && <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">{teaser}</p>}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Link
          href="/account?from=gate"
          className="inline-flex min-h-11 items-center rounded-full bg-foreground px-5 text-sm font-medium text-background"
        >
          <T m={{ ja: "無料で登録して見る", en: "Sign up free to view" }} />
        </Link>
        <Link
          href="/account?from=gate"
          className="inline-flex min-h-11 items-center rounded-full border border-border bg-foreground/5 px-5 text-sm"
        >
          <T m={{ ja: "登録済みの方はログイン", en: "Already registered? Log in" }} />
        </Link>
      </div>
      <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        <Link href="/register/benefits/" className="underline underline-offset-2 hover:text-foreground">
          <T m={{ ja: "登録すると何が見れるか", en: "What you get by signing up" }} />
        </Link>
        {readOn && (
          <a href="#detail-top" className="underline underline-offset-2 hover:text-foreground">
            <T m={{ ja: "登録せずに読み続ける", en: "Keep reading without signing up" }} />
          </a>
        )}
      </p>
      <p className="mt-3 text-xs leading-5 text-muted-foreground">
        <T m={{ ja: "無料・パスワード不要・約1分。メールアドレスと氏名を他企業に共有することはありません。", en: "Free, no password, about a minute. Your e-mail address and name are never shared with other companies." }} />
      </p>
    </div>
  );
}
