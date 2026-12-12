"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useLocalStore } from "@/hooks/use-local-store";
import { loadLessons } from "@/components/engagement/load";
import type { MicroUnit } from "@/lib/micro-lessons";
import { reconcileLearning, type AccountLearning } from "@/lib/account-learning";
import { refreshAccount, useAccount } from "@/lib/plan";
import { microProgressStore } from "@/lib/storage/stores";
import { T } from "@/components/i18n/t";

/**
 * 学習の進捗 (JCE-174): the training course's progress, shown on the マイページ from the same two
 * sources /learn itself reads — the built course (/lessons.json) and this browser's record of
 * finished lessons (microProgressStore). Nothing is estimated. Since JCE-276 the record is also
 * the account's, for a reader signed in with an active plan: opening this section reconciles it
 * with the account's (the union merge, as the followed companies' does), so the number shown is
 * the joined one, and the section says which state it is in.
 */

type SyncState = "waiting" | AccountLearning["status"];

export function LearningProgress() {
  const progress = useLocalStore(microProgressStore);
  const account = useAccount();
  const [course, setCourse] = useState<MicroUnit[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [sync, setSync] = useState<SyncState>("waiting");
  const reconciledFor = useRef<string | null>(null);

  useEffect(() => {
    loadLessons().then(setCourse, () => setFailed(true));
    if (!account) void refreshAccount();
  }, [account]);

  useEffect(() => {
    const email = account?.email;
    if (!email || reconciledFor.current === email) return;
    reconciledFor.current = email;
    reconcileLearning().then(
      (result) => setSync(result.status),
      () => setSync("error"),
    );
  }, [account?.email]);

  const units = (course ?? []).map((unit) => {
    const done = unit.lessons.filter((lesson) => progress.lessons[lesson.id]).length;
    return { id: unit.id, title: unit.title, level: unit.level, done, total: unit.lessons.length };
  });
  const total = units.reduce((sum, unit) => sum + unit.total, 0);
  const done = units.reduce((sum, unit) => sum + unit.done, 0);
  const percent = total > 0 ? Math.round((done / total) * 100) : 0;

  return (
    <section aria-labelledby="learning-progress" className="mt-12">
      <h2 id="learning-progress" className="font-serif text-xl font-semibold">
        <T m={{ ja: "学習の進捗", en: "Learning progress" }} />
      </h2>
      {failed ? (
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          <T m={{ ja: "進捗を読み込めませんでした。学習ページでは通常どおり見られます。", en: "Could not load the progress here. The learning page shows it as usual." }} />
        </p>
      ) : course === null ? (
        <p className="mt-3 text-sm leading-6 text-muted-foreground">
          <T m={{ ja: "進捗を用意しています…", en: "Preparing your progress…" }} />
        </p>
      ) : (
        <>
          <p className="mt-3 flex items-baseline gap-2">
            <span className="figures font-serif text-[2rem] leading-none font-semibold">{done}</span>
            <span className="text-sm">
              <T m={{ ja: `/ ${total} レッスン完了（${percent}%）`, en: `/ ${total} lessons done (${percent}%)` }} />
            </span>
          </p>
          <p className="mt-3 h-1.5 max-w-md overflow-hidden rounded-full bg-muted" aria-hidden>
            <span className="block h-full rounded-full bg-foreground" style={{ width: `${percent}%` }} />
          </p>
          <ul className="mt-5 grid gap-2">
            {units.map((unit) => (
              <li key={unit.id} className="flex items-center gap-3 rounded-md border border-border bg-card px-3 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{unit.title}</span>
                  <span className="block text-xs text-muted-foreground">{unit.level}</span>
                </span>
                <span className="figures shrink-0 text-sm">
                  {unit.done}
                  <span className="text-muted-foreground">/{unit.total}</span>
                </span>
                <span className="h-1 w-20 shrink-0 overflow-hidden rounded-full bg-muted" aria-hidden>
                  <span className="block h-full rounded-full bg-foreground" style={{ width: `${unit.total ? (unit.done / unit.total) * 100 : 0}%` }} />
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="mt-4 max-w-2xl text-xs leading-5 text-muted-foreground">
        {account?.email && sync === "ok" ? (
          <T m={{ ja: "進捗（答えた問題・レッスン完了・復習の予定）はアカウントと同期されています。別の端末でも、同じメールアドレスでログインすれば続きから進められます。", en: "Your progress (answers, finished lessons, the review schedule) is synced with your account. Sign in with the same address on another device and continue where you left off." }} />
        ) : account?.email && sync === "plan" ? (
          <>
            <T m={{ ja: "いまの進捗はこの端末の中だけにあります。端末をまたいだ引き継ぎは、プレミアムの機能です。", en: "Your progress currently lives only in this device. Carrying it across devices is a Premium feature." }} />{" "}
            <Link href="/premium" className="underline underline-offset-4">
              <T m={{ ja: "プレミアムで開くものを見る", en: "See what Premium opens" }} />
            </Link>
            <T m={{ ja: "。", en: "." }} />
          </>
        ) : account?.email && sync === "error" ? (
          <T m={{ ja: "アカウントとの同期を確認できませんでした。この端末の進捗はそのまま使えます。", en: "Could not confirm the sync with your account. This device's progress keeps working as it is." }} />
        ) : (
          <T m={{ ja: "進捗は、この端末での記録です。プレミアムに申し込んだ方がログインすると、学習の進捗も端末をまたいで引き継げます。", en: "Progress is this device's record. Subscribers who sign in can carry their learning progress across devices too." }} />
        )}{" "}
        <Link href="/learn" className="underline underline-offset-4">
          <T m={{ ja: "学習をはじめる・つづける", en: "Start or continue learning" }} />
        </Link>
      </p>
    </section>
  );
}
