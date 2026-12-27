"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { useLocalStore } from "@/hooks/use-local-store";
import { firstCourseStore } from "@/lib/storage/stores";
import { T } from "@/components/i18n/t";

/** Where the course's first step lives: the diagnosis site. Only its origin is compared, never a path or a value. */
const SHINDAN_ORIGIN = "https://shindan.kigyo-hyakka.com";

/**
 * The first course's wayfinding band (JCE-188), at the very top of a company page — and only for a
 * reader who is on the course: arrived from the diagnosis site, or carrying the marker the top page's
 * course button stood in this browser, and not finished yet. It says where they are and points at the
 * two steps left: the company's three questions (「この会社の今」, in its report) and one prediction.
 * An ordinary visit sees nothing of it. Browser state only — the server renders no band for anyone.
 */
const noSubscribe = () => () => {};

export function FirstCourseBand({ companyId }: { companyId: string }) {
  const course = useLocalStore(firstCourseStore);
  // The referrer exists only in the browser; the server snapshot is "not from the diagnosis", so the
  // band never renders on the server and appears after hydration for a course reader only.
  const fromDiagnosis = useSyncExternalStore(
    noSubscribe,
    () => document.referrer.startsWith(SHINDAN_ORIGIN),
    () => false,
  );

  if (!fromDiagnosis && (!course || course.completedAt)) return null;

  return (
    <div data-learning className="border-b border-border bg-paper print:hidden">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-1 px-5 py-2.5 text-xs leading-5 md:px-8">
        <p>
          <span className="font-semibold">
            <T m={{ ja: "初回コース（3分）の途中です。", en: "You are on the first course (3 minutes)." }} />
          </span>{" "}
          <T
            m={{
              ja: "あと2歩 — この会社の「3つの問い」を読んで、予測を1つ置くと完走です。",
              en: "Two steps left — read this company's three questions, then place one prediction to finish.",
            }}
          />
        </p>
        <Link href={`/companies/${companyId}/report`} className="inline-flex min-h-9 items-center font-medium underline underline-offset-4 hover:text-foreground">
          <T m={{ ja: "3つの問いを読む", en: "Read the three questions" }} />
        </Link>
        <a href="#prediction" className="inline-flex min-h-9 items-center font-medium underline underline-offset-4 hover:text-foreground">
          <T m={{ ja: "予測を置く", en: "Place a prediction" }} />
        </a>
      </div>
    </div>
  );
}
