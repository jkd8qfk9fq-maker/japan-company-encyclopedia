import type { Metadata } from "next";
import { AccountPanel } from "@/components/account/account-panel";
import { LearningProgress } from "@/components/account/learning-progress";
import { MyCollection } from "@/components/account/my-collection";
import { ProfileConsents } from "@/components/account/profile-consents";
import { MyDiagnosis } from "@/components/account/my-diagnosis";

export const metadata: Metadata = { title: "マイページ", robots: { index: false } };

/**
 * The マイページ (JCE-173's account page, extended by JCE-174): the mailed sign-in links land here
 * (the token rides in the fragment), a signed-in reader sees their plan, binds a purchase code and
 * signs out — and the page also carries the reader's own shelves: the マイ企業図鑑 (the followed
 * companies, reconciled with the account for readers whose plan is active, so the same list meets
 * them on every device) and the learning progress, read from this browser's record. Static; the
 * state is the Worker's answers and the browser's stores, read in the browser.
 */
export default function AccountPage() {
  return (
    <div className="mx-auto max-w-2xl px-5 pt-5 pb-16 md:px-8 md:pt-10">
      <p className="eyebrow" aria-hidden>My Page</p>
      <h1 className="mt-1 font-serif text-[1.625rem] leading-tight font-semibold md:text-[2.25rem]">マイページ</h1>
      <section aria-labelledby="account" className="mt-8">
        <h2 id="account" className="font-serif text-xl font-semibold">アカウント</h2>
        <div className="mt-4 glass-card rounded-3xl p-4 md:p-6">
          <AccountPanel />
        </div>
      </section>
      <section aria-labelledby="my-diagnosis" className="mt-8">
        <h2 id="my-diagnosis" className="font-serif text-xl font-semibold">企業タイプ診断</h2>
        <div className="mt-4"><MyDiagnosis /></div>
      </section>
      <ProfileConsents />
      <MyCollection />
      <LearningProgress />
    </div>
  );
}
