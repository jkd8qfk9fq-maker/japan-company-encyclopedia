import type { Metadata } from "next";
import Link from "next/link";
import { TrackedLink } from "@/components/analytics/tracked-link";
import { ScopeLine } from "@/components/feature/scope-line";
import { T } from "@/components/i18n/t";
import { LESSON_CATALOG } from "@/lib/micro-lessons";
import { BTOB_INQUIRY_FORM_URL } from "@/lib/support";

export const metadata: Metadata = {
  title: "授業で使う教材パック（見本）",
  description:
    "有価証券報告書の実データで企業を読む授業向け教材パックの目次と、1単元の見本。単元・レッスンは公開中の学習コースそのもので、数字はすべて出典に遡れます。",
  alternates: { canonical: "/school" },
};

/**
 * 授業場面の教材パック目次と1単元見本 (JCE-251, roadmap 64; 66 の導線も含む).
 * 方法5「聞く前に、持ち帰れる物を見せる」: the table of contents is the live learn
 * course itself (LESSON_CATALOG — no separate textbook content is invented), and the
 * sample unit is the first unit with its lessons open as-is. The one destination is
 * the BtoB inquiry form; prices and the free/paid boundary are not stated or changed
 * here. Annotations stay aggregated at the bottom.
 */
export default function SchoolPage() {
  const units = LESSON_CATALOG;
  const lessonCount = units.reduce((sum, unit) => sum + unit.lessons.length, 0);
  const sample = units[0]!;

  return (
    <div className="mx-auto max-w-3xl px-5 py-10 md:px-8">
      <p className="text-xs font-semibold tracking-widest text-muted-foreground">FOR SCHOOLS</p>
      <h1 className="mt-1 font-serif text-[1.625rem] leading-tight font-semibold md:text-[2.25rem]">
        <T m={{ ja: "授業で使う教材パック（見本）", en: "Classroom material pack (sample)" }} />
      </h1>
      <ScopeLine
        period={{
          ja: "公開中の学習コースの単元・レッスンをそのまま目次にしています",
          en: "The contents are the live learning course units and lessons, as they are",
        }}
        coverage={{
          ja: `${units.length}単元・${lessonCount}レッスン`,
          en: `${units.length} units, ${lessonCount} lessons`,
        }}
        source={{ ja: "有価証券報告書（EDINET）の印字値", en: "Printed figures from securities reports (EDINET)" }}
        className="mt-1.5"
      />
      <p className="mt-3 max-w-2xl text-sm leading-6 text-muted-foreground">
        <T
          m={{
            ja: "企業の決算書を、実在企業の数字で読む授業の材料です。生徒は1レッスン数分で「何が儲かっているか」を読み、予測して、開示と照合します。教材の中身は公開中の学習コースそのもので、見本の単元はそのまま開けます。",
            en: "Material for classes that read company filings with real companies' figures. In a few minutes per lesson, students read what earns, make a prediction, and check it against the disclosure. The material is the live learning course itself, and the sample unit opens as-is.",
          }}
        />
      </p>

      <section aria-labelledby="school-sample-heading" className="mt-8 border-y border-border py-5">
        <h2 id="school-sample-heading" className="font-serif text-xl font-semibold">
          <T m={{ ja: "1単元の見本", en: "Sample unit" }} />
        </h2>
        <p className="mt-2 text-sm leading-6">
          <span className="font-semibold">{sample.title}</span>
          {sample.intro ? <span className="text-muted-foreground"> — {sample.intro}</span> : null}
        </p>
        <ol className="mt-3 space-y-1 text-sm leading-6">
          {sample.lessons.map((lesson, index) => (
            <li key={lesson.id}>
              <Link
                href={`/learn/lesson/${lesson.id}`}
                className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-foreground"
              >
                {index + 1}. {lesson.title}（約{lesson.minutes}分）
              </Link>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="school-contents-heading" className="mt-8">
        <h2 id="school-contents-heading" className="font-serif text-xl font-semibold">
          <T m={{ ja: "教材パックの目次", en: "Contents" }} />
        </h2>
        <ol className="mt-3 divide-y divide-border text-sm leading-6">
          {units.map((unit, index) => (
            <li key={unit.id} className="py-3">
              <p>
                <span className="font-semibold">
                  第{index + 1}単元 {unit.title}
                </span>
                <span className="text-muted-foreground">
                  （{unit.lessons.length}レッスン・約{unit.lessons.reduce((sum, lesson) => sum + lesson.minutes, 0)}分）
                </span>
              </p>
              {unit.intro ? <p className="mt-1 text-muted-foreground">{unit.intro}</p> : null}
            </li>
          ))}
        </ol>
      </section>

      <p className="mt-8">
        <TrackedLink
          href={BTOB_INQUIRY_FORM_URL}
          event="school_to_btob"
          className="inline-flex min-h-11 items-center rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90"
        >
          <T m={{ ja: "授業での活用を相談する（専用フォーム）", en: "Ask about classroom use (dedicated form)" }} />
        </TrackedLink>
      </p>

      <div className="mt-10 border-t border-border pt-4 text-xs leading-5 text-muted-foreground">
        <p>
          <T
            m={{
              ja: "注釈・出典: レッスンの数字は有価証券報告書（EDINET）の印字値で、各レッスンに対象期と出典を示しています。模擬店の単元は架空の店で、その旨を各所に明示しています。価格や利用条件はこのページでは示さず、相談の中で決めます。",
              en: "Notes and sources: lesson figures are printed values from securities reports (EDINET), with period and source shown in each lesson. The mock-shop unit is fictional and says so throughout. Prices and terms are not stated here; they are decided in consultation.",
            }}
          />
        </p>
      </div>
    </div>
  );
}
