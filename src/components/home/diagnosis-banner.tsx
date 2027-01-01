"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { T } from "@/components/i18n/t";
import { CourseStartLink } from "@/components/home/course-start-link";

const SHINDAN_URL = "https://shindan.kigyo-hyakka.com/";

type Diagnosis = { typeCode: string | null; typeName: string | null } | null;

/**
 * The home diagnosis banner (2026-12-28): unchanged for guests and readers with no saved
 * result; a signed-in reader who consented to save their 企業タイプ診断 result sees their
 * own type here, and tapping it opens /my-diagnosis (type on the normal plan, the
 * interest-optimised data behind the premium boundary).
 */
export function DiagnosisBanner() {
  const [diagnosis, setDiagnosis] = useState<Diagnosis>(null);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/account/diagnosis")
      .then(async (r) => (r.ok ? ((await r.json()) as { diagnosis: Diagnosis }) : null))
      .then((data) => {
        if (!cancelled && data?.diagnosis?.typeName) setDiagnosis(data.diagnosis);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const typeIcon =
    diagnosis?.typeCode && /^[CS][ML][FB][GR]$/i.test(diagnosis.typeCode)
      ? `${SHINDAN_URL}type-${diagnosis.typeCode.toLowerCase()}-wide.webp`
      : null;

  return (
    <section data-learning aria-labelledby="home-course" className="relative overflow-hidden rounded-3xl border border-navy bg-navy text-white shadow-[var(--glass-rim)] [--glass-edge:0.35] [--glass-glow:0.12]">
      {typeIcon ? (
        // eslint-disable-next-line @next/next/no-img-element -- the icon lives on the diagnosis site; a plain img keeps it a faint background layer
        <img
          src={typeIcon}
          alt=""
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-0 h-full w-full object-cover object-[70%_32%] opacity-[0.38] [mask-image:linear-gradient(to_right,transparent_0%,black_58%)] select-none sm:right-[150px] sm:w-[62%] sm:object-[88%_30%]"
        />
      ) : null}
      <div className="relative flex items-center justify-between gap-3 py-2 pr-2 pl-4 md:px-5 md:py-3">
        <div className="min-w-0">
          {diagnosis ? (
              <h2 id="home-course" className="font-serif text-[0.9375rem] [word-break:auto-phrase] max-[374px]:text-sm leading-snug font-semibold sm:text-lg md:text-xl">
                あなたのタイプは<span className="whitespace-nowrap">「{diagnosis.typeName}」</span>
                {diagnosis.typeCode ? <span className="ml-2 text-sm text-white/70">{diagnosis.typeCode}</span> : null}
              </h2>
          ) : (
              <h2 id="home-course" className="font-serif text-[0.9375rem] [word-break:auto-phrase] max-[374px]:text-sm leading-snug font-semibold sm:text-lg md:text-xl">
                <T m={{ ja: "あなたに近い会社は？", en: "Which company is close to you?" }} />
              </h2>
          )}
        </div>
        {diagnosis ? (
          <Link
            href="/my-diagnosis"
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full bg-white px-4 text-[0.8125rem] font-bold whitespace-nowrap text-navy transition-transform hover:translate-x-0.5 md:px-5 md:text-sm"
          >
            自分のデータを見る
            <ArrowRight className="arrow-icon size-4" aria-hidden />
          </Link>
        ) : (
          <CourseStartLink
            href={SHINDAN_URL}
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-full bg-white px-4 text-[0.8125rem] font-bold whitespace-nowrap text-navy transition-transform hover:translate-x-0.5 md:px-5 md:text-sm"
          >
            <T m={{ ja: "診断をはじめる", en: "Start the quiz" }} />
            <ArrowRight className="arrow-icon size-4" aria-hidden />
          </CourseStartLink>
        )}
      </div>
    </section>
  );
}
