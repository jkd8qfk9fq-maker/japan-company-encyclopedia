import type { Metadata } from "next";
import { AccountPanel } from "@/components/account/account-panel";

export const metadata: Metadata = { title: "アカウント", robots: { index: false } };

/**
 * The account page (JCE-173): the mailed sign-in links land here (the token rides in the fragment),
 * and a signed-in reader sees their plan, binds a purchase code, and signs out. Static; the state is
 * the Worker's answer, read in the browser.
 */
export default function AccountPage() {
  return (
    <div className="mx-auto max-w-2xl px-5 pt-5 pb-16 md:px-8 md:pt-10">
      <p className="eyebrow" aria-hidden>Account</p>
      <h1 className="mt-1 font-serif text-[1.625rem] leading-tight font-semibold md:text-[2.25rem]">アカウント</h1>
      <div className="mt-8">
        <AccountPanel />
      </div>
    </div>
  );
}
