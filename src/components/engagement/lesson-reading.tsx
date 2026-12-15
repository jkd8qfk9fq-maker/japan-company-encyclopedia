import Link from "next/link";
import { L } from "@/components/i18n/label";
import { LEARN } from "@/lib/learning-ui";
import type { QuestionTable } from "@/lib/lesson-questions";
import { findPublicLesson, LESSON_CATALOG } from "@/lib/micro-lessons";

/**
 * The public reading of one lesson, server-rendered on its own crawlable page: the unit's theme and
 * introduction, the stumbling point, the concept prose, the authored diagram of the statement's form
 * and the guided reading's method text. Everything here comes from LESSON_CATALOG — authored prose
 * that states no company fact. The lesson's questions, their answers and explanations, and the real
 * excerpt a question binds stay in the player (and /lessons.json) only: the app is unchanged, and
 * nothing behind an entitlement is published here.
 */

function FormTable({ table }: { table: QuestionTable }) {
  return (
    <figure className="overflow-x-auto rounded-2xl border-2" style={{ borderColor: LEARN.line }}>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr style={{ backgroundColor: LEARN.track }}>
            {table.columns.map((c) => (
              <th key={c} className="px-3 py-2 text-left font-bold" style={{ color: LEARN.navy }}>
                <L s={c} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, ri) => (
            <tr key={ri} className="border-t" style={{ borderColor: LEARN.line }}>
              {row.map((cell, ci) => (
                <td key={ci} className={`px-3 py-2 ${ci === 0 ? "font-medium" : ""}`} style={{ color: LEARN.ink }}>
                  <L s={cell} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {table.caption && (
        <figcaption className="px-3 py-2 text-xs leading-5" style={{ color: LEARN.muted }}>
          <L s={table.caption} />
        </figcaption>
      )}
    </figure>
  );
}

export function LessonReading({ lessonId }: { lessonId: string }) {
  const found = findPublicLesson(lessonId);
  if (!found) return null;
  const { unit, lesson, prev, next } = found;
  return (
    <article className="mt-10">
      <p className="text-xs font-semibold tracking-[0.12em]" style={{ color: LEARN.muted }}>
        <L s={unit.level} /> ・ <L s={unit.title} />
      </p>
      <h1 className="mt-1 text-xl font-bold leading-8" style={{ color: LEARN.navy }}>
        <L s={lesson.title} />
      </h1>
      <p className="mt-1 text-sm" style={{ color: LEARN.muted }}>
        約{lesson.minutes}分 ・ 有報の読み方入門のレッスン
      </p>
      <p className="mt-3 text-sm leading-6" style={{ color: LEARN.ink }}>
        <L s={unit.intro} />
      </p>

      {lesson.stumble && (
        <section aria-label="つまずく場所" className="mt-6">
          <h2 className="font-bold" style={{ color: LEARN.navy }}>つまずく場所</h2>
          <p className="mt-1 text-sm leading-6" style={{ color: LEARN.ink }}>
            <L s={lesson.stumble} />
          </p>
        </section>
      )}

      <section aria-label="読む" className="mt-6">
        <h2 className="font-bold" style={{ color: LEARN.navy }}>読む</h2>
        {lesson.body.map((paragraph) => (
          <p key={paragraph.slice(0, 24)} className="mt-1 text-sm leading-6" style={{ color: LEARN.ink }}>
            <L s={paragraph} />
          </p>
        ))}
      </section>

      {lesson.diagram && (
        <section aria-label="表の形" className="mt-6">
          <h2 className="font-bold" style={{ color: LEARN.navy }}>表の形</h2>
          <div className="mt-2">
            <FormTable table={lesson.diagram} />
          </div>
        </section>
      )}

      {lesson.guide.length > 0 && (
        <section aria-label="実物で、一緒に読む" className="mt-6">
          <h2 className="font-bold" style={{ color: LEARN.navy }}>実物で、一緒に読む</h2>
          {lesson.guide.map((paragraph) => (
            <p key={paragraph.slice(0, 24)} className="mt-1 text-sm leading-6" style={{ color: LEARN.ink }}>
              <L s={paragraph} />
            </p>
          ))}
          {lesson.guideTable && (
            <div className="mt-2">
              <FormTable table={lesson.guideTable} />
            </div>
          )}
          <p className="mt-2 text-sm leading-6" style={{ color: LEARN.muted }}>
            実在の会社の表を使った問題と答え合わせは、上のレッスン（アプリ）で進めます。
          </p>
        </section>
      )}

      <nav aria-label="レッスンの前後" className="mt-8 flex flex-wrap gap-x-4 gap-y-2 border-t pt-4 text-sm" style={{ borderColor: LEARN.line }}>
        {prev && (
          <Link href={`/learn/lesson/${prev.id}`} className="underline underline-offset-2">
            ← 前のレッスン：<L s={prev.title} />
          </Link>
        )}
        <Link href="/learn" className="underline underline-offset-2">
            レッスン一覧へ
          </Link>
        {next && (
          <Link href={`/learn/lesson/${next.id}`} className="underline underline-offset-2">
            次のレッスン：<L s={next.title} /> <span className="arrow-icon" aria-hidden>→</span>
          </Link>
        )}
      </nav>
    </article>
  );
}

/** The whole course as a server-rendered index of reading pages, for readers and crawlers alike. */
export function LessonIndex() {
  return (
    <div className="grid gap-8">
      {LESSON_CATALOG.map((unit, ui) => (
        <section key={unit.id} aria-label={unit.title}>
          <h3 className="font-serif text-lg font-semibold">
            単元{ui + 1}（<L s={unit.level} />） <L s={unit.title} />
          </h3>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            <L s={unit.intro} />
          </p>
          <ul className="mt-3 grid gap-2">
            {unit.lessons.map((lesson) => (
              <li key={lesson.id} className="text-sm">
                <Link href={`/learn/lesson/${lesson.id}`} className="font-medium underline underline-offset-2 hover:text-foreground">
                  <L s={lesson.title} />
                </Link>
                <span className="text-muted-foreground">（約{lesson.minutes}分）</span>
                {lesson.stumble && (
                  <span className="mt-0.5 block leading-6 text-muted-foreground">
                    <L s={lesson.stumble} />
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
