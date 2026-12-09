import type { Metadata } from "next";
import { TRAINING_APP_METADATA } from "@/lib/site";
import { ReviewPlayer } from "@/components/engagement/lesson-player";
import Link from "next/link";
import { LEARN } from "@/lib/learning-ui";
import { REVIEW_INTERVALS_DAYS } from "@/lib/review-queue";

export const metadata: Metadata = {
  ...TRAINING_APP_METADATA,
  title: "復習キュー",
  description: "以前に答えた問題を、間隔をあけてもう一度。正解すると次の復習は少し先に、間違えると明日また出ます。",
  alternates: { canonical: "/learn/review" },
};

/** The review queue, played with the same one-step player as a lesson (JCE-088). */
export default function ReviewPage() {
  return (
    <div className="mx-auto max-w-2xl px-5 pt-6 pb-16 md:px-8">
      {/* Server-rendered head (JCE-247, roadmap 53): what this page is and how the intervals work,
          readable before the player hydrates and when the queue is empty. */}
      <h1 className="font-serif text-[1.625rem] leading-tight font-semibold">復習キュー</h1>
      <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground">
        以前に答えた問題が、間隔をあけて戻ってきます。正解するたびに次の復習は
        {REVIEW_INTERVALS_DAYS.join("日 → ")}日と遠くなり、間違えた問題は翌日に戻ります。
        遅れても失われるものはありません。期限が来た分だけ、ここで答え直せます。
      </p>
      <p className="mt-2 text-sm">
        <Link href="/learn" className="underline underline-offset-4">学習の棚へ戻る</Link>
      </p>
      <div className="mt-6 rounded-3xl border-2 bg-white p-5 sm:p-7" style={{ borderColor: LEARN.line, color: LEARN.ink }}>
        <ReviewPlayer />
      </div>
    </div>
  );
}
