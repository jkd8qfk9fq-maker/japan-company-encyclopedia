import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TRAINING_APP_METADATA } from "@/lib/site";
import { LessonPlayer } from "@/components/engagement/lesson-player";
import { LessonReading } from "@/components/engagement/lesson-reading";
import { LEARN } from "@/lib/learning-ui";
import { findPublicLesson, MICRO_LESSON_IDS } from "@/lib/micro-lessons";

export const dynamicParams = false;

export function generateStaticParams() {
  return MICRO_LESSON_IDS.map((id) => ({ "lesson-id": id }));
}

export async function generateMetadata({ params }: { params: Promise<{ "lesson-id": string }> }): Promise<Metadata> {
  const { "lesson-id": lessonId } = await params;
  const found = findPublicLesson(lessonId);
  if (!found) return {};
  const description = (found.lesson.stumble ?? found.lesson.body[0] ?? "").slice(0, 140);
  return {
    ...TRAINING_APP_METADATA,
    title: `${found.lesson.title}｜有報の読み方入門`,
    description,
    alternates: { canonical: `/learn/lesson/${found.lesson.id}` },
  };
}

/**
 * One lesson, played one step at a time (JCE-088). The lesson's content — its reading and its questions,
 * each with its source and period — is the same bound course the path on /learn points at; only the
 * presentation changed, from a scrolling page to a player.
 *
 * The reading is also published on this page as server-rendered prose (the public catalogue in
 * src/lib/micro-lessons.ts): theme, introduction, stumbling point, concept, the form's diagram and the
 * guided reading's method. The questions themselves — prompts, answers, explanations and the real
 * excerpts they bind — stay in the player only, so the app and its entitlement boundaries are unchanged
 * while the reading stands as a crawlable page in its own right, listed in the sitemap.
 */
export default async function LessonPage({ params }: { params: Promise<{ "lesson-id": string }> }) {
  const { "lesson-id": lessonId } = await params;
  if (!findPublicLesson(lessonId)) notFound();
  return (
    <div className="mx-auto max-w-2xl px-5 pt-6 pb-16 md:px-8">
      <div className="rounded-3xl border-2 bg-white p-5 sm:p-7" style={{ borderColor: LEARN.line, color: LEARN.ink }}>
        <LessonPlayer lessonId={lessonId} />
        <LessonReading lessonId={lessonId} />
      </div>
    </div>
  );
}
