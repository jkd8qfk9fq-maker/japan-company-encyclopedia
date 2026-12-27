"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { PREMIUM_FEATURES_OPEN, usePlan } from "@/lib/plan";

type DiagnosisRecord = {
  results: { param: string; savedAt: number }[];
  lastParam: string | null;
  typeCode: string | null;
  typeName: string | null;
  axes: number[] | null;
  topIndustries: { id: string; name: string; category: string }[];
  updatedAt: string;
};
type State =
  | { kind: "loading" }
  | { kind: "guest" }
  | { kind: "none" }
  | { kind: "ready"; diagnosis: DiagnosisRecord; personalizationConsent: boolean; premium: boolean }
  | { kind: "error" };

const AXIS_LABELS = ["挑戦", "専門", "顧客", "舞台"];

/**
 * /my-diagnosis (2026-12-28): the saved 企業タイプ診断 on the account. The type itself is
 * the normal plan's; the interest-optimised data (close industries' filings and reading
 * doors) is the premium boundary — open to everyone while PREMIUM_FEATURES_OPEN stands,
 * otherwise a paid plan (premium or analysis) opens it. Optimisation shows only with the
 * separate diagnosis-personalization consent (optional, revocable).
 */
export function MyDiagnosis() {
  const plan = usePlan();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const r = await fetch("/api/account/diagnosis");
      if (r.status === 401) return setState({ kind: "guest" });
      if (!r.ok) return setState({ kind: "error" });
      const data = (await r.json()) as { diagnosis: DiagnosisRecord | null; personalizationConsent: boolean; premium: boolean };
      if (!data.diagnosis) return setState({ kind: "none" });
      setState({ kind: "ready", diagnosis: data.diagnosis, personalizationConsent: data.personalizationConsent, premium: data.premium });
    } catch {
      setState({ kind: "error" });
    }
  };
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void load();
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (state.kind === "loading") return <p className="text-sm text-muted-foreground">読み込み中…</p>;
  if (state.kind === "guest")
    return (
      <div className="glass-card rounded-3xl p-4 md:p-6">
        <p className="text-sm leading-6">ログインすると、企業タイプ診断の結果をアカウントに保存して、ここに自分のタイプが表示されます。</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href="/account" className="inline-flex min-h-11 items-center rounded-full bg-navy px-4 text-sm font-bold text-white">ログインする</Link>
          <a href="https://shindan.kigyo-hyakka.com/" className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm font-bold">診断をはじめる</a>
        </div>
      </div>
    );
  if (state.kind === "none")
    return (
      <div className="glass-card rounded-3xl p-4 md:p-6">
        <p className="text-sm leading-6">保存された診断結果はまだありません。診断を受けて、結果画面で「アカウントに保存」に同意すると、ここに自分のタイプが表示されます。</p>
        <a href="https://shindan.kigyo-hyakka.com/" className="mt-4 inline-flex min-h-11 items-center rounded-full bg-navy px-4 text-sm font-bold text-white">診断をはじめる</a>
      </div>
    );
  if (state.kind === "error") return <p className="text-sm text-muted-foreground">読み込めませんでした。時間をおいて再度お試しください。</p>;

  const { diagnosis, personalizationConsent, premium } = state;
  const premiumOpen = PREMIUM_FEATURES_OPEN || premium || plan !== null;

  const setConsent = async (granted: boolean) => {
    setBusy(true);
    try {
      await fetch("/api/account/consents", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ purpose: "diagnosis-personalization", granted }),
      });
      await load();
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!window.confirm("保存した診断結果を削除しますか？")) return;
    setBusy(true);
    try {
      await fetch("/api/account/diagnosis/delete", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
      await load();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <section className="glass-card rounded-3xl p-4 md:p-6" aria-label="自分のタイプ">
        <p className="text-xs font-semibold tracking-[0.2em] text-muted-foreground">あなたのタイプ</p>
        <h2 className="mt-1 font-serif text-2xl font-semibold">
          {diagnosis.typeName ?? "診断結果"}
          {diagnosis.typeCode ? <span className="ml-2 text-sm text-muted-foreground">{diagnosis.typeCode}</span> : null}
        </h2>
        {diagnosis.axes ? (
          <ul className="mt-4 space-y-2">
            {diagnosis.axes.map((value, i) => (
              <li key={i} className="flex items-center gap-3 text-sm">
                <span className="w-10 shrink-0">{AXIS_LABELS[i] ?? `軸${i + 1}`}</span>
                <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                  <span className="block h-full bg-navy" style={{ width: `${Math.round(((value + 1) / 2) * 100)}%` }} />
                </span>
                <span className="w-12 shrink-0 text-right tabular-nums">{Math.round(((value + 1) / 2) * 100)}%</span>
              </li>
            ))}
          </ul>
        ) : null}
        <p className="mt-4 text-xs text-muted-foreground">
          保存済み {diagnosis.results.length}件 ・ 最終更新 {diagnosis.updatedAt.slice(0, 10)}
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <a href="https://shindan.kigyo-hyakka.com/" className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm font-bold">もう一度診断する</a>
          <button type="button" disabled={busy} onClick={remove} className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm">保存を削除</button>
        </div>
      </section>

      <section className="glass-card rounded-3xl p-4 md:p-6" aria-label="最適化されたデータ">
        <h2 className="font-serif text-xl font-semibold">興味関心に合わせたデータ{PREMIUM_FEATURES_OPEN ? "" : "（プレミアム）"}</h2>
        {!personalizationConsent ? (
          <>
            <p className="mt-2 text-sm leading-6">
              診断結果と興味関心の分野を使って、決算データや読み方をあなた向けに最適化できます。使うのは診断タイプ・軸・近い産業だけで、メールアドレスや氏名は共有しません。同意は任意で、いつでも取り消せます。
            </p>
            <button type="button" disabled={busy} onClick={() => setConsent(true)} className="mt-4 inline-flex min-h-11 items-center rounded-full bg-navy px-4 text-sm font-bold text-white">
              最適化に同意する
            </button>
          </>
        ) : !premiumOpen ? (
          <>
            <p className="mt-2 text-sm leading-6">
              興味関心の分野の決算データや、診断を含めた様々なデータから最適化された有益情報は、プレミアムプランで見られます。タイプ診断の表示は通常プランでも見られます。
            </p>
            <Link href="/premium" className="mt-4 inline-flex min-h-11 items-center rounded-full bg-navy px-4 text-sm font-bold text-white">プレミアムを見る</Link>
          </>
        ) : (
          <>
            <p className="mt-2 text-sm leading-6">あなたのタイプに近い産業の決算データと、次に読む入口です。</p>
            <ul className="mt-4 space-y-2">
              {diagnosis.topIndustries.map((industry) => (
                <li key={industry.id}>
                  <Link href={industry.category ? `/industries/${industry.category}` : "/industries"} className="flex min-h-11 items-center justify-between gap-3 rounded-2xl border border-border px-4 py-2 text-sm font-semibold">
                    <span>{industry.name}</span>
                    <span className="text-xs text-muted-foreground">業界の決算データを見る →</span>
                  </Link>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href="/compare" className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm font-bold">企業を比較する</Link>
              <Link href="/discover" className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm font-bold">今日の3社</Link>
              <Link href="/analysis" className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm font-bold">分析で読む</Link>
            </div>
          </>
        )}
        {personalizationConsent ? (
          <button type="button" disabled={busy} onClick={() => setConsent(false)} className="mt-4 text-xs text-muted-foreground underline underline-offset-4">
            最適化の同意を取り消す
          </button>
        ) : null}
      </section>
    </div>
  );
}
