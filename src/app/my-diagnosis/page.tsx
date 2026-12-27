import type { Metadata } from "next";
import { MyDiagnosis } from "@/components/account/my-diagnosis";

export const metadata: Metadata = { title: "自分のタイプと最適化データ", robots: { index: false } };

/** The saved 企業タイプ診断 and its interest-optimised data (2026-12-28). */
export default function MyDiagnosisPage() {
  return (
    <div className="mx-auto max-w-2xl px-5 pt-5 pb-16 md:px-8 md:pt-10">
      <p className="eyebrow" aria-hidden>My Diagnosis</p>
      <h1 className="mt-1 font-serif text-[1.625rem] leading-tight font-semibold md:text-[2.25rem]">自分のタイプ</h1>
      <div className="mt-6">
        <MyDiagnosis />
      </div>
    </div>
  );
}
