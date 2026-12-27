"use client";

import { Check, Clock, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useLocalStore } from "@/hooks/use-local-store";
import { courseFraction, LEARN, lessonDone, nextLessonId, POINTS, pointsBreakdown, trackProgress, tracksUnlocked, unitFraction, unitStyle, type UnitStyle } from "@/lib/learning-ui";
import type { QuestionTable } from "@/lib/lesson-questions";
import type { MicroLesson, MicroQuestion, MicroUnit, SectorTrack } from "@/lib/micro-lessons";
import { verifyPrediction, type PredictionData } from "@/lib/predictions";
import { hintsForQuestion } from "@/lib/review-hints";
import { dueReviewIds } from "@/lib/review-queue";
import { buildReviewSession, pickEasyVariation, REVIEW_SESSION_LIMIT } from "@/lib/review-session";
import { pushLearningIfEntitled, reconcileLearning } from "@/lib/account-learning";
import { jstToday, markReviewSubstituted, microProgressStore, predictionsStore, recordMicroAnswer, recordMicroLessonDone, recordTrackCompleted, recordTrackStarted } from "@/lib/storage/stores";
import { trackEvent } from "@/lib/analytics/runtime";
import { TrackedLink } from "@/components/analytics/tracked-link";
import { CONTACT_PURPOSE_LEARNING, contactSignupUrl } from "@/lib/contact-signup";
import { loadLessons, loadPredictions, loadReviewPool, loadSectorTracks } from "./load";
import { LearnButton, ProgressRing } from "./learn-ui";
import { F } from "@/components/i18n/figure";
import { T } from "@/components/i18n/t";

/**
 * The lesson player (JCE-088): one step on one screen — read, predict, immediate feedback — instead of the
 * old page where a whole lesson and its questions were read by scrolling. Since JCE-091 the read steps
 * are the lesson's learn block: the stumbling point, the concept and its diagram, and a guided reading
 * of the real excerpt, and only then the questions. The top bar fills by step; the
 * answer check is a fixed button at the foot; the verdict arrives as a sheet over the foot with the reason
 * and the filing's figures again, because the explanation is the lesson. Progress is the same store the
 * path reads (JCE-082), so leaving halfway costs nothing: the answered questions stay answered, and the
 * node on the path shows the lesson in progress.
 */

/**
 * A read step of the learn block (JCE-091): the stumbling point first, then the concept, its diagram of
 * the statement's form, and the guided reading of the real thing — its excerpt table and citation ride
 * along when the lesson has one. The questions come only after all of it.
 */
type ReadStep = {
  kind: "read";
  part: "stumble" | "concept" | "diagram" | "walkthrough";
  text?: string;
  table?: QuestionTable;
  cite?: { period: string; sourceTitle: string };
};
type Step = ReadStep | { kind: "question"; q: MicroQuestion };

const READ_HEADINGS: Record<ReadStep["part"], string> = {
  stumble: "つまずく場所",
  concept: "読む",
  diagram: "表の形",
  walkthrough: "実物で、一緒に読む",
};

/** The predict-first kinds (JCE-082): the step is headed 予測して、確かめる only for these; the structure
 *  questions of JCE-090 practise a reading, and the ordering questions an arrangement. */
const PREDICT_KINDS = new Set(["growth-revenue", "growth-profit", "growth-employees", "quarterly-direction"]);

const lessonSteps = (lesson: MicroLesson): Step[] => [
  ...(lesson.stumble ? [{ kind: "read", part: "stumble", text: lesson.stumble } as Step] : []),
  ...lesson.body.map((text): Step => ({ kind: "read", part: "concept", text })),
  ...(lesson.diagram ? [{ kind: "read", part: "diagram", table: lesson.diagram } as Step] : []),
  ...(lesson.guide ?? []).map(
    (text, i): Step => ({
      kind: "read",
      part: "walkthrough",
      text,
      ...(i === 0 && lesson.guideTable ? { table: lesson.guideTable, cite: lesson.guideCite } : {}),
    }),
  ),
  ...lesson.questions.map((q): Step => ({ kind: "question", q })),
];

/** An excerpt of a table — a company's own, printed as filed, or an authored diagram of the form.
 *  `figures` right-aligns the amount columns, as the question steps have always shown them. */
function ExcerptTable({ table, figures = false }: { table: QuestionTable; figures?: boolean }) {
  return (
    <figure className="overflow-x-auto rounded-2xl border-2" style={{ borderColor: LEARN.line }}>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr style={{ backgroundColor: LEARN.track }}>
            {table.columns.map((c) => (
              <th key={c} className="px-3 py-2 text-left font-bold" style={{ color: LEARN.navy }}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, ri) => (
            <tr key={ri} className="border-t" style={{ borderColor: LEARN.line }}>
              {row.map((cell, ci) => (
                <td key={ci} className={`px-3 py-2 ${ci === 0 ? "font-medium" : figures ? "figures text-right" : ""}`} style={{ color: LEARN.ink }}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {table.caption && <figcaption className="px-3 py-2 text-xs leading-5" style={{ color: LEARN.muted }}>{table.caption}</figcaption>}
    </figure>
  );
}

/** What a session can add after a question is left (JCE-192): questions inserted right here, and questions appended at the end. */
type FollowUps = { insert?: MicroQuestion[]; append?: MicroQuestion[] };

function PlayerRun({
  steps: initialSteps,
  accent,
  backHref,
  prefilled,
  onSessionAnswer,
  renderComplete,
  followUps,
}: {
  steps: Step[];
  accent: UnitStyle;
  backHref: string;
  /** Lesson mode: a question already answered in the store opens with its verdict shown. Review mode: not. */
  prefilled: boolean;
  onSessionAnswer: () => void;
  renderComplete: (session: { answered: number }) => React.ReactNode;
  /**
   * Review mode only (JCE-192): after a question step is left, the session may grow — an easier
   * variation of the same reading inserted next, the missed question itself re-asked at the end.
   * Lesson steps are fixed, so lessons never pass this.
   */
  followUps?: (q: MicroQuestion, correct: boolean, sessionIds: ReadonlySet<string>) => FollowUps | null;
}) {
  const progress = useLocalStore(microProgressStore);
  const [steps, setSteps] = useState<Step[]>(initialSteps);
  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [orderSel, setOrderSel] = useState<string[]>([]);
  const [checkedHere, setCheckedHere] = useState<Record<string, boolean>>({});
  const [hintLevels, setHintLevels] = useState<Record<string, number>>({});
  const [followUpKeys, setFollowUpKeys] = useState<ReadonlySet<string>>(new Set());
  const [sessionAnswered, setSessionAnswered] = useState(0);
  const [finished, setFinished] = useState(false);
  // The verdict panel sits in the flow under the question (major 6): as a sticky overlay it covered
  // the very table and options the explanation refers back to. When a verdict appears, bring it into
  // view instead — the question stays scrollable above it, uncovered.
  const feedbackRef = useRef<HTMLDivElement>(null);

  const step = steps[idx];
  const q = step?.kind === "question" ? step.q : null;
  // A step's own key: the retry loop re-asks a question inside the same session, so the question's id
  // alone cannot key the per-step state — the re-ask carries `retryOf` and keys apart from the first ask.
  const stepKey = q ? (q.retryOf ? `${q.id}#retry` : q.id) : null;
  const stored = q && !q.retryOf ? progress.answers[q.id] : undefined;
  const checked = q ? (checkedHere[stepKey!] ?? (prefilled ? Boolean(stored) : false)) : false;
  // An order question (JCE-090) is answered by arranging every option: the choice, in the store and in
  // the verdict alike, is the arranged ids joined by "," — the same string shape a single choice uses.
  const isOrder = q?.format === "order";
  const orderShown: string[] = q && isOrder ? (checkedHere[stepKey!] ? orderSel : prefilled && checked ? (stored?.choice ? stored.choice.split(",") : []) : orderSel) : [];
  const shownChoice = q ? (isOrder ? (orderShown.length ? orderShown.join(",") : null) : checkedHere[stepKey!] ? selected : prefilled && checked ? (stored?.choice ?? null) : selected) : null;
  const correct = q ? shownChoice !== null && shownChoice === q.answer : false;

  useEffect(() => {
    if (checked) feedbackRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [checked, idx]);

  if (finished) return <>{renderComplete({ answered: sessionAnswered })}</>;
  if (!step) return null;

  const check = () => {
    if (!q || !stepKey) return;
    const choice = isOrder ? (orderSel.length === q.options.length ? orderSel.join(",") : null) : selected;
    if (choice === null) return;
    // A retry step (the loop's re-ask) records against the question it re-asks, frozen: the schedule
    // the miss set stands, and the concept tallies do not count the same session twice (JCE-192).
    const { masteredNow } = recordMicroAnswer(q.id, { choice, correct: choice === q.answer }, {
      kind: q.kind,
      companyId: q.companyId,
      hintUsed: (hintLevels[stepKey] ?? 0) > 0,
      freeze: Boolean(q.retryOf),
    });
    if (masteredNow.length > 0) trackEvent("concept_mastered");
    setCheckedHere((m) => ({ ...m, [stepKey]: true }));
    setSessionAnswered((n) => n + 1);
    onSessionAnswer();
    // JCE-276: the answer (and any lesson/track completion onSessionAnswer just recorded) goes
    // up to the account, for a reader entitled to the sync; silent for everyone else.
    void pushLearningIfEntitled();
  };

  const next = () => {
    setSelected(null);
    setOrderSel([]);
    // The retry loop (JCE-192): leaving a question the session can still teach from grows the session —
    // never for a follow-up step itself, and never for the re-ask, so a miss cannot cascade.
    let grew = false;
    if (q && stepKey && followUps && checked && !q.retryOf && !followUpKeys.has(stepKey)) {
      const sessionIds = new Set(steps.flatMap((s) => (s.kind === "question" ? [s.q.id] : [])));
      const extra = followUps(q, correct, sessionIds);
      if (extra && ((extra.insert?.length ?? 0) > 0 || (extra.append?.length ?? 0) > 0)) {
        grew = true;
        const insertSteps: Step[] = (extra.insert ?? []).map((x) => ({ kind: "question", q: x }));
        const appendSteps: Step[] = (extra.append ?? []).map((x) => ({ kind: "question", q: x }));
        setFollowUpKeys((keys) => new Set([...keys, ...(extra.insert ?? []).map((x) => x.id)]));
        setSteps((current) => [...current.slice(0, idx + 1), ...insertSteps, ...current.slice(idx + 1), ...appendSteps]);
      }
    }
    if (!grew && idx + 1 >= steps.length) setFinished(true);
    else setIdx(idx + 1);
  };

  return (
    <div className="flex min-h-[70svh] flex-col">
      <div className="flex items-center gap-3">
        <Link href={backHref} aria-label="学習ホームに戻る" className="grid size-10 shrink-0 place-items-center rounded-full" style={{ backgroundColor: LEARN.track, color: LEARN.muted }}>
          <X className="size-5" />
        </Link>
        <div className="h-4 flex-1 overflow-hidden rounded-full shadow-[inset_0_1px_3px_rgb(0_0_0/0.18)]" style={{ backgroundColor: LEARN.track }} role="progressbar" aria-valuenow={idx + 1} aria-valuemin={1} aria-valuemax={steps.length} aria-label="レッスンの進み具合">
          <div className="h-full rounded-full shadow-[inset_0_2px_1px_rgb(255_255_255/0.45),inset_0_-1px_1px_rgb(0_0_0/0.12)] transition-all duration-300" style={{ width: `${((idx + 1) / steps.length) * 100}%`, backgroundColor: LEARN.cta }} />
        </div>
        <span className="figures text-sm font-bold" style={{ color: LEARN.muted }}>
          {idx + 1} / {steps.length}
        </span>
      </div>

      <div className="flex-1 py-8">
        {step.kind === "read" && (
          <div>
            <p className="text-xs font-bold tracking-[0.14em]" style={{ color: accent.main }}>{READ_HEADINGS[step.part]}</p>
            {step.text && <p className="mt-3 text-lg leading-9" style={{ color: LEARN.ink }}>{step.text}</p>}
            {step.table && (
              <div className="mt-4">
                <ExcerptTable table={step.table} figures={Boolean(step.cite)} />
                {step.cite && (
                  <p className="figures mt-2 text-xs leading-5" style={{ color: LEARN.muted }}>
                    {step.cite.period && <>対象期間：<F s={step.cite.period} />　</>}
                    {step.cite.sourceTitle && <>出典：{step.cite.sourceTitle}</>}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
        {q && (
          <div>
            <p className="text-xs font-bold tracking-[0.14em]" style={{ color: accent.main }}>{isOrder ? "並べ替えて、確かめる" : PREDICT_KINDS.has(q.kind) ? "予測して、確かめる" : "読み方を確かめる"}</p>
            <p className="mt-3 text-xl font-bold leading-8" style={{ color: LEARN.ink }}>{q.promptEn ? <T m={{ ja: q.prompt, en: q.promptEn }} /> : q.prompt}</p>
            {q.period && <p className="figures mt-2 text-sm" style={{ color: LEARN.muted }}>対象期間：<F s={q.period} /></p>}
            {q.clue && (
              <p className="mt-3 rounded-2xl px-4 py-3 text-sm leading-6" style={{ backgroundColor: accent.soft, color: LEARN.ink }}>「{q.clue}」</p>
            )}
            {q.table && (
              <div className="mt-4">
                <ExcerptTable table={q.table} figures />
              </div>
            )}
            {/* Staged hints (JCE-192): where to look, then what to compare — the reading's method, never
                the answer. Opening one is not marked down anywhere a reader can see; it only brings the
                question's next review closer (src/lib/review-queue.ts). */}
            {!checked && stepKey && (() => {
              const hints = hintsForQuestion(q);
              const level = hintLevels[stepKey] ?? 0;
              if (hints.length === 0) return null;
              return (
                <div className="mt-4">
                  {hints.slice(0, level).map((hint, i) => (
                    <p key={i} className="mt-2 rounded-2xl px-4 py-3 text-sm leading-6" style={{ backgroundColor: LEARN.track, color: LEARN.ink }}>
                      <span className="font-bold" style={{ color: LEARN.navy }}>ヒント{i + 1}：</span>{hint}
                    </p>
                  ))}
                  {level < hints.length && (
                    <button
                      type="button"
                      onClick={() => setHintLevels((m) => ({ ...m, [stepKey]: level + 1 }))}
                      className="mt-2 min-h-11 rounded-full border-2 px-4 text-sm font-bold"
                      style={{ borderColor: LEARN.line, color: LEARN.navy }}
                    >
                      {level === 0 ? "ヒントを見る" : "もう一段ヒントを見る"}
                    </button>
                  )}
                </div>
              );
            })()}
            {isOrder ? (
              <div className="mt-5 grid gap-4">
                <div>
                  <p className="text-sm font-bold" style={{ color: LEARN.muted }}>あなたの並び（{orderShown.length}／{q.options.length}）</p>
                  <ol className="mt-2 grid gap-2">
                    {orderShown.map((id, i) => {
                      const o = q.options.find((x) => x.id === id);
                      if (!o) return null;
                      return (
                        <li key={id}>
                          <button
                            type="button"
                            disabled={checked}
                            onClick={() => setOrderSel((s) => s.filter((x) => x !== id))}
                            className="flex min-h-12 w-full items-center gap-3 rounded-2xl border-2 glass-rim px-4 py-3 text-left text-base font-medium"
                            style={{ borderColor: checked ? (correct ? LEARN.cta : LEARN.wrong) : LEARN.select, backgroundColor: LEARN.selectSoft, color: LEARN.ink }}
                          >
                            <span className="figures grid size-7 shrink-0 place-items-center rounded-full text-sm font-bold text-white" style={{ backgroundColor: accent.main }}>{i + 1}</span>
                            <span>{o.labelEn ? <T m={{ ja: o.label, en: o.labelEn }} /> : o.label}</span>
                          </button>
                        </li>
                      );
                    })}
                    {orderShown.length === 0 && <li className="text-sm" style={{ color: LEARN.muted }}>下の項目を、表に出てくる順にタップしてください。</li>}
                  </ol>
                </div>
                <ul className="grid gap-2">
                  {q.options.filter((o) => !orderShown.includes(o.id)).map((o) => (
                    <li key={o.id}>
                      <button
                        type="button"
                        disabled={checked}
                        onClick={() => setOrderSel((s) => [...s, o.id])}
                        className="flex min-h-12 w-full items-center rounded-2xl border-2 glass-rim px-4 py-3 text-left text-base font-medium"
                        style={{ borderColor: LEARN.line, backgroundColor: "#ffffff", color: LEARN.ink }}
                      >
                        {o.labelEn ? <T m={{ ja: o.label, en: o.labelEn }} /> : o.label}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
            <ul className="mt-5 grid gap-3">
              {q.options.map((o) => {
                const isChosen = shownChoice === o.id;
                const isRight = o.id === q.answer;
                const border = !checked ? (isChosen ? LEARN.select : LEARN.line) : isRight ? LEARN.cta : isChosen ? LEARN.wrong : LEARN.line;
                const bg = !checked ? (isChosen ? LEARN.selectSoft : "#ffffff") : isRight ? LEARN.ctaSoft : isChosen ? LEARN.wrongSoft : "#ffffff";
                return (
                  <li key={o.id}>
                    <button
                      type="button"
                      disabled={checked}
                      onClick={() => setSelected(o.id)}
                      className="flex min-h-12 w-full items-center justify-between gap-2 rounded-2xl border-2 glass-rim px-4 py-3 text-left text-base font-medium"
                      style={{ borderColor: border, backgroundColor: bg, color: LEARN.ink }}
                    >
                      <span>{o.labelEn ? <T m={{ ja: o.label, en: o.labelEn }} /> : o.label}</span>
                      {checked && isRight && <Check className="size-5 shrink-0" style={{ color: LEARN.cta }} aria-label="正解" />}
                      {checked && isChosen && !isRight && <X className="size-5 shrink-0" style={{ color: LEARN.wrong }} aria-label="あなたの答え" />}
                    </button>
                  </li>
                );
              })}
            </ul>
            )}
          </div>
        )}
      </div>

      {q && checked ? (
        <div ref={feedbackRef} className="-mx-1 scroll-mt-4 px-1 pb-1">
          <div className="rounded-3xl p-5" style={{ backgroundColor: correct ? LEARN.ctaSoft : LEARN.wrongSoft }}>
            <p className="flex items-center gap-2 text-lg font-bold" style={{ color: correct ? LEARN.ctaDark : LEARN.wrong }}>
              {correct ? <Check className="size-6" /> : <X className="size-6" />}
              {correct ? "正解です" : "正解はこちらでした"}
            </p>
            <p className="mt-2 text-sm leading-6" style={{ color: LEARN.ink }}>{q.explain}</p>
            <p className="figures mt-2 text-xs leading-5" style={{ color: LEARN.muted }}>
              {q.period && <>対象期間：<F s={q.period} />　</>}
              {q.sourceTitle && <>出典：{q.sourceTitle}</>}
            </p>
            {q.companyId && (
              <p className="mt-1 text-sm">
                <Link href={`/companies/${q.companyId}`} className="font-bold underline underline-offset-2" style={{ color: LEARN.navy }}>
                  {q.companyName ? `${q.companyName}のページで確かめる` : "企業ページで確かめる"}
                </Link>
              </p>
            )}
            <div className="mt-4">
              <LearnButton onClick={next} color={correct ? LEARN.cta : LEARN.wrong} dark={correct ? LEARN.ctaDark : "#b92f35"}>
                {idx + 1 >= steps.length ? "結果を見る" : "つぎへ"}
              </LearnButton>
            </div>
          </div>
        </div>
      ) : (
        <div className="sticky bottom-0 pb-1">
          {q ? (
            isOrder ? (
              <LearnButton onClick={check} disabled={orderSel.length !== q.options.length}>
                {orderSel.length !== q.options.length ? "すべて並べてください" : "こたえあわせ"}
              </LearnButton>
            ) : (
              <LearnButton onClick={check} disabled={selected === null}>
                {selected === null ? "選択肢を選んでください" : "こたえあわせ"}
              </LearnButton>
            )
          ) : (
            <LearnButton onClick={next}>{idx + 1 >= steps.length ? "結果を見る" : "つぎへ"}</LearnButton>
          )}
        </div>
      )}
    </div>
  );
}

function CompleteShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="py-6 text-center">
      <div className="mx-auto grid size-20 place-items-center rounded-full" style={{ backgroundColor: LEARN.ctaSoft }}>
        <Check className="size-10" style={{ color: LEARN.cta }} />
      </div>
      <h2 className="mt-4 text-2xl font-bold" style={{ color: LEARN.navy }}>{title}</h2>
      <div className="mt-6 grid gap-4 text-left">{children}</div>
    </div>
  );
}

function PointsCard({ rows, total }: { rows: { label: string; points: number }[]; total: number }) {
  return (
    <div className="rounded-3xl border-2 p-5" style={{ borderColor: LEARN.line }}>
      <p className="text-sm font-bold" style={{ color: LEARN.muted }}>ポイントの内訳</p>
      <ul className="figures mt-2 grid gap-1.5">
        {rows.map((r) => (
          <li key={r.label} className="flex items-baseline justify-between text-sm" style={{ color: LEARN.ink }}>
            <span>{r.label}</span>
            <span className="font-bold">+{r.points}</span>
          </li>
        ))}
      </ul>
      <p className="figures mt-3 flex items-baseline justify-between border-t pt-3 text-base font-bold" style={{ borderColor: LEARN.line, color: LEARN.navy }}>
        <span>分析ポイント（通算）</span>
        <span>{total}</span>
      </p>
      <p className="mt-2 text-xs leading-5" style={{ color: LEARN.muted }}>
        ポイントは正解の数ではなく、答えて解説を読む・レッスンを終える・復習を重ねる・予測を検証まで終える、という行動につきます。
      </p>
    </div>
  );
}

const nextActionClass = "grid min-h-12 w-full place-items-center rounded-2xl px-5 text-base font-bold text-white active:translate-y-[3px]";

export function LessonPlayer({ lessonId }: { lessonId: string }) {
  const [units, setUnits] = useState<MicroUnit[] | null>(null);
  const [predData, setPredData] = useState<PredictionData | null>(null);
  const [failed, setFailed] = useState(false);
  const progress = useLocalStore(microProgressStore);
  const predictions = useLocalStore(predictionsStore);

  useEffect(() => {
    // JCE-276: join the account's progress before the answered questions prefill from the store.
    void reconcileLearning();
    loadLessons().then(setUnits, () => setFailed(true));
    loadPredictions().then(setPredData, () => setPredData(null));
  }, []);

  if (failed) return <p className="text-sm" style={{ color: LEARN.muted }}>レッスンを読み込めませんでした。</p>;
  if (!units) return <div aria-hidden className="h-40 animate-pulse rounded-2xl" style={{ backgroundColor: LEARN.track }} />;

  const foundUnit = units
    .map((unit, unitIndex) => ({ unit, unitIndex, lesson: unit.lessons.find((l) => l.id === lessonId) }))
    .find((x) => x.lesson);
  if (!foundUnit || !foundUnit.lesson) return <p className="text-sm" style={{ color: LEARN.muted }}>そのレッスンは見つかりませんでした。</p>;
  const { lesson, unit, unitIndex } = { lesson: foundUnit.lesson, unit: foundUnit.unit, unitIndex: foundUnit.unitIndex };
  const accent = unitStyle(unitIndex);
  const wasDone = lessonDone(lesson, progress);

  const verifiedCount = predData ? predictions.filter((p) => predData[p.companyId] && verifyPrediction(p, predData[p.companyId]).status === "verified").length : 0;

  return (
    <PlayerRun
      steps={lessonSteps(lesson)}
      accent={accent}
      backHref="/learn"
      prefilled
      onSessionAnswer={() => {
        const answers = microProgressStore.get().answers;
        if (lesson.questions.every((x) => answers[x.id])) {
          // JCE-185: the funnel's S4 — a name only, fired at the moment the lesson's completion
          // first stands in the progress record (recordMicroLessonDone itself is idempotent).
          const firstCompletion = !microProgressStore.get().lessons[lesson.id];
          recordMicroLessonDone(lesson.id);
          if (firstCompletion) trackEvent("learn_complete");
        }
      }}
      renderComplete={() => {
        const now = microProgressStore.get();
        const answeredHere = lesson.questions.filter((x) => now.answers[x.id]);
        const correctHere = answeredHere.filter((x) => now.answers[x.id]?.correct).length;
        const points = pointsBreakdown(now, verifiedCount, units);
        const course = courseFraction(units, now);
        const unitProg = unitFraction(unit, now);
        const nextId = nextLessonId(units, now);
        const praise =
          answeredHere.length > 0 && correctHere === answeredHere.length
            ? "全問、正しく読めました。"
            : correctHere > 0
              ? `${answeredHere.length}問中 ${correctHere}問が正解でした。`
              : "答え合わせまで終えました。外れた問題は復習キューに入り、間隔をあけて戻ってきます。";
        return (
          <CompleteShell title="レッスン完了">
            <p className="text-center text-sm leading-6" style={{ color: LEARN.ink }}>{praise}</p>
            <PointsCard
              total={points.total}
              rows={[
                { label: `問題に答えた（${answeredHere.length}問 × ${POINTS.answer}）`, points: answeredHere.length * POINTS.answer },
                ...(wasDone || lessonDone(lesson, now) ? [{ label: `レッスン完了（+${POINTS.lessonDone}）`, points: POINTS.lessonDone }] : []),
              ]}
            />
            <div className="flex items-center gap-4 rounded-3xl border-2 p-5" style={{ borderColor: LEARN.line }}>
              <ProgressRing fraction={course.total ? course.done / course.total : 0} size={64}>
                <span className="figures text-sm font-bold" style={{ color: LEARN.navy }}>{course.done}/{course.total}</span>
              </ProgressRing>
              <p className="figures text-sm leading-6" style={{ color: LEARN.ink }}>
                単元「{unit.title}」は {unitProg.done}／{unitProg.total} レッスン完了。全体では {course.done}／{course.total} です。
              </p>
            </div>
            {nextId && nextId !== lesson.id ? (
              <Link href={`/learn/lesson/${nextId}`} className={nextActionClass} style={{ backgroundColor: LEARN.cta, boxShadow: `0 4px 0 ${LEARN.ctaDark}` }}>
                次のレッスンへ
              </Link>
            ) : (
              <Link href="/learn" className={nextActionClass} style={{ backgroundColor: LEARN.cta, boxShadow: `0 4px 0 ${LEARN.ctaDark}` }}>
                学習ホームへ戻る
              </Link>
            )}
            <p className="text-center text-sm">
              <Link href="/learn" className="underline underline-offset-2" style={{ color: LEARN.muted }}>学習ホームで記録を見る</Link>
            </p>
            {/* JCE-193 (解決案4, point ③): on the completion screen only, the reader may leave an
                email address to be told about the next lessons and review timing. A small link
                out to the one contact form, the purpose prefilled; the player asks for and
                stores nothing itself. The click is counted by name only. */}
            <p className="text-center text-sm leading-6" style={{ color: LEARN.muted }}>
              続きのレッスンと復習のタイミングを、メールで知らせることもできます（任意・メールアドレスだけ）。
              <TrackedLink href={contactSignupUrl(CONTACT_PURPOSE_LEARNING)} event="contact_given" className="underline underline-offset-2">
                学習の続きをメールで知らせる
              </TrackedLink>
            </p>
          </CompleteShell>
        );
      }}
    />
  );
}

export function ReviewPlayer() {
  const [units, setUnits] = useState<MicroUnit[] | null>(null);
  const [predData, setPredData] = useState<PredictionData | null>(null);
  const [failed, setFailed] = useState(false);
  const predictions = useLocalStore(predictionsStore);
  const [today] = useState(() => jstToday());
  const [session, setSession] = useState<{ items: MicroQuestion[]; universe: MicroQuestion[]; dueTotal: number } | null>(null);
  const firedRef = useRef(false);

  useEffect(() => {
    // JCE-276: the account's queue joins this browser's before the session is built, so a question
    // that came due on another device is in today's session here too. A failed sync answers
    // "error" and the session builds from this browser's record as before.
    Promise.all([loadLessons(), loadReviewPool().catch(() => [] as MicroQuestion[]), reconcileLearning()]).then(
      ([loaded, pool]) => {
        setUnits(loaded);
        // The session is frozen at entry: answering a question reschedules it, and the run should not
        // shrink under the reader while they work through it. The universe the builder draws from is
        // the course's questions plus the review pool's variations (JCE-192).
        const byId = new Map<string, MicroQuestion>();
        for (const unit of loaded) for (const lesson of unit.lessons) for (const q of lesson.questions) byId.set(q.id, q);
        for (const q of pool) if (!byId.has(q.id)) byId.set(q.id, q);
        const universe = [...byId.values()];
        const built = buildReviewSession(microProgressStore.get(), today, universe);
        // A substitution is recorded as it is served: the due question will not be substituted again
        // until it has been answered itself, and the variation's serving is counted (a name only).
        if (!firedRef.current) {
          firedRef.current = true;
          for (const item of built.items) {
            if (item.substitutedFor) {
              markReviewSubstituted(item.substitutedFor);
              trackEvent("variation_served");
            }
          }
          void pushLearningIfEntitled();
        }
        setSession({ items: built.items.map((item) => item.q), universe, dueTotal: built.dueTotal });
      },
      () => setFailed(true),
    );
    loadPredictions().then(setPredData, () => setPredData(null));
  }, [today]);

  if (failed) return <p className="text-sm" style={{ color: LEARN.muted }}>復習を読み込めませんでした。</p>;
  if (!units || !session) return <div aria-hidden className="h-40 animate-pulse rounded-2xl" style={{ backgroundColor: LEARN.track }} />;

  const verifiedCount = predData ? predictions.filter((p) => predData[p.companyId] && verifyPrediction(p, predData[p.companyId]).status === "verified").length : 0;

  if (session.dueTotal === 0) {
    return (
      <CompleteShell title="いまの復習はありません">
        <p className="text-center text-sm leading-6" style={{ color: LEARN.ink }}>
          復習キューは空です。レッスンで答えた問題が、間隔をあけて戻ってきます。
        </p>
        <Link href="/learn" className={nextActionClass} style={{ backgroundColor: LEARN.cta, boxShadow: `0 4px 0 ${LEARN.ctaDark}` }}>
          学習ホームへ戻る
        </Link>
      </CompleteShell>
    );
  }

  const steps: Step[] = session.items.map((q) => ({ kind: "question", q }));
  return (
    <div>
      <p className="mb-4 flex items-center gap-2 text-sm font-bold" style={{ color: LEARN.muted }}>
        <Clock className="size-4" /> 今日の復習（{session.items.length}問）
        {session.dueTotal > session.items.length && <span>・時期が来ている問題は {session.dueTotal} 問あります</span>}
      </p>
      <PlayerRun
        steps={steps}
        accent={{ main: LEARN.cta, dark: LEARN.ctaDark, soft: LEARN.ctaSoft }}
        backHref="/learn"
        prefilled={false}
        onSessionAnswer={() => {}}
        followUps={(q, correct, sessionIds) => {
          if (correct) return null;
          // The retry loop (design §1.5): an easier variation of the same reading next, and the missed
          // question itself once more at the end of the session. Its schedule stands as the miss set it.
          const easy = pickEasyVariation(q, session.universe, sessionIds);
          return { insert: easy ? [easy] : [], append: [{ ...q, retryOf: q.id }] };
        }}
        renderComplete={({ answered }) => (
          <ReviewComplete answered={answered} units={units} verifiedCount={verifiedCount} universe={session.universe} today={today} />
        )}
      />
    </div>
  );
}

function ReviewComplete({ answered, units, verifiedCount, universe, today }: { answered: number; units: MicroUnit[]; verifiedCount: number; universe: MicroQuestion[]; today: string }) {
  const fired = useRef(false);
  useEffect(() => {
    if (fired.current) return;
    fired.current = true;
    trackEvent("review_session_complete");
  }, []);
  const now = microProgressStore.get();
  const universeIds = new Set(universe.map((q) => q.id));
  const remaining = dueReviewIds(now.review, today).filter((id) => universeIds.has(id)).length;
  return (
    <CompleteShell title="復習が終わりました">
      <PointsCard total={pointsBreakdown(now, verifiedCount, units).total} rows={[{ label: `復習で答えた（${answered}問 × ${POINTS.answer}）`, points: answered * POINTS.answer }]} />
      {remaining > 0 && (
        <>
          <p className="figures text-center text-sm leading-6" style={{ color: LEARN.ink }}>
            時期が来ている問題は、あと {remaining} 問あります。1セッションは {REVIEW_SESSION_LIMIT} 問までで、残りは次に回ります。
          </p>
          <a href="/learn/review" className={nextActionClass} style={{ backgroundColor: LEARN.cta, boxShadow: `0 4px 0 ${LEARN.ctaDark}` }}>
            続けて復習する
          </a>
        </>
      )}
      <Link href="/learn" className={nextActionClass} style={{ backgroundColor: LEARN.cta, boxShadow: `0 4px 0 ${LEARN.ctaDark}` }}>
        学習ホームへ戻る
      </Link>
    </CompleteShell>
  );
}

/**
 * One sector track (JCE-229): the overview — five lessons, the graduation conditions as fact counts —
 * and the same player the main course uses, lesson by lesson. The track opens once the entry unit is
 * finished (design §2.3); before that the page says so and points back to the path, rather than
 * letting a first-time reader start mid-air. track_start fires at the first lesson start and
 * track_complete at the moment the graduation conditions first stand (design §5.2, names only — the
 * sector is in the page path the analytics guard already cleans, never in a value).
 */
export function SectorTrackPlayer({ sectorId }: { sectorId: string }) {
  const [units, setUnits] = useState<MicroUnit[] | null>(null);
  const [tracks, setTracks] = useState<SectorTrack[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const progress = useLocalStore(microProgressStore);

  useEffect(() => {
    // JCE-276: join the account's progress first, so a graduation settled on another device stands.
    Promise.all([loadLessons(), loadSectorTracks(), reconcileLearning()]).then(
      ([loadedUnits, loadedTracks]) => {
        setUnits(loadedUnits);
        setTracks(loadedTracks);
        // Graduation can be settled outside the track — a concept mastered in the review session —
        // so it is checked on arrival as well as after each track answer, and recorded once.
        const track = loadedTracks.find((t) => t.id === sectorId);
        if (track && trackProgress(track, microProgressStore.get()).graduated && recordTrackCompleted(track.id)) {
          trackEvent("track_complete");
          void pushLearningIfEntitled();
        }
      },
      () => setFailed(true),
    );
  }, [sectorId]);

  if (failed) return <p className="text-sm" style={{ color: LEARN.muted }}>トラックを読み込めませんでした。</p>;
  if (!units || !tracks) return <div aria-hidden className="h-40 animate-pulse rounded-2xl" style={{ backgroundColor: LEARN.track }} />;

  const trackIndex = tracks.findIndex((t) => t.id === sectorId);
  const track = tracks[trackIndex];
  if (!track) return <p className="text-sm" style={{ color: LEARN.muted }}>そのトラックは見つかりませんでした。</p>;
  const accent = unitStyle(trackIndex);
  const state = trackProgress(track, progress);
  const completedDay = progress.tracks[track.id]?.completed;

  if (!tracksUnlocked(units, progress)) {
    return (
      <div>
        <h2 className="text-2xl font-bold" style={{ color: LEARN.navy }}>{track.title}</h2>
        <p className="mt-3 text-sm leading-6" style={{ color: LEARN.ink }}>{track.intro}</p>
        <p className="mt-4 rounded-2xl px-4 py-3 text-sm leading-6" style={{ backgroundColor: LEARN.track, color: LEARN.ink }}>
          このトラックは、単元「会社と出会う：何を売っている会社か」を終えると開きます。まず会社と出会うところから始めてください。
        </p>
        <Link href="/learn" className={`${nextActionClass} mt-4`} style={{ backgroundColor: LEARN.cta, boxShadow: `0 4px 0 ${LEARN.ctaDark}` }}>
          学習ホームへ
        </Link>
      </div>
    );
  }

  const selected = track.lessons.find((l) => l.id === selectedId) ?? null;
  if (selected) {
    const at = track.lessons.findIndex((l) => l.id === selected.id);
    const nextLesson = track.lessons[at + 1] ?? null;
    return (
      <PlayerRun
        key={selected.id}
        steps={lessonSteps(selected)}
        accent={accent}
        backHref={`/learn/track/${track.id}`}
        prefilled
        onSessionAnswer={() => {
          const answers = microProgressStore.get().answers;
          if (selected.questions.every((x) => answers[x.id])) recordMicroLessonDone(selected.id);
          if (trackProgress(track, microProgressStore.get()).graduated && recordTrackCompleted(track.id)) {
            trackEvent("track_complete");
          }
        }}
        renderComplete={() => {
          const now = microProgressStore.get();
          const answeredHere = selected.questions.filter((x) => now.answers[x.id]);
          const correctHere = answeredHere.filter((x) => now.answers[x.id]?.correct).length;
          const after = trackProgress(track, now);
          return (
            <CompleteShell title={after.graduated ? "トラック卒業" : "レッスン完了"}>
              <p className="text-center text-sm leading-6" style={{ color: LEARN.ink }}>
                {answeredHere.length > 0 && correctHere === answeredHere.length
                  ? "全問、正しく読めました。"
                  : correctHere > 0
                    ? `${answeredHere.length}問中 ${correctHere}問が正解でした。`
                    : "答え合わせまで終えました。外れた問題は復習キューに入り、間隔をあけて戻ってきます。"}
              </p>
              <p className="figures text-center text-sm leading-6" style={{ color: LEARN.muted }}>
                {track.title}：レッスン {after.doneLessons}／{after.totalLessons} 完了 ・ 読み方の定着 {after.conceptsMastered}／{after.conceptsTotal} ・ 卒業演習 {after.capstoneCorrect}／{after.capstoneTotal} 正解
                {after.graduated ? "。卒業の条件を満たしました。" : "。卒業には、読み方の定着と卒業演習の2問以上の正解が必要です。"}
              </p>
              {nextLesson ? (
                <button
                  type="button"
                  onClick={() => setSelectedId(nextLesson.id)}
                  className={nextActionClass}
                  style={{ backgroundColor: LEARN.cta, boxShadow: `0 4px 0 ${LEARN.ctaDark}` }}
                >
                  次のレッスンへ：{nextLesson.title}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className={nextActionClass}
                  style={{ backgroundColor: LEARN.cta, boxShadow: `0 4px 0 ${LEARN.ctaDark}` }}
                >
                  トラックの記録を見る
                </button>
              )}
              <p className="text-center text-sm">
                <Link href="/learn" className="underline underline-offset-2" style={{ color: LEARN.muted }}>学習ホームへ戻る</Link>
              </p>
            </CompleteShell>
          );
        }}
      />
    );
  }

  return (
    <div>
      <div className="rounded-3xl p-5 text-white" style={{ backgroundColor: accent.main }}>
        <p className="text-xs font-bold tracking-[0.14em] text-white/85">
          セクター別トラック ・ レッスン {state.doneLessons}／{state.totalLessons} 完了
          {completedDay ? ` ・ ${completedDay} に卒業` : ""}
        </p>
        <h2 className="mt-1 text-xl font-bold leading-7">{track.title}</h2>
        <p className="mt-1 text-sm leading-6 text-white/90">{track.intro}</p>
        <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-black/20">
          <div className="h-full rounded-full bg-white transition-all" style={{ width: `${state.totalLessons ? (state.doneLessons / state.totalLessons) * 100 : 0}%` }} />
        </div>
      </div>
      <p className="figures mt-4 text-sm leading-6" style={{ color: LEARN.muted }}>
        卒業の条件：トラックで使う読み方の定着（現在 {state.conceptsMastered}／{state.conceptsTotal}）と、卒業演習で3問中2問以上の正解（現在 {state.capstoneCorrect}／{state.capstoneTotal}）。
        定着は、復習で間隔をあけて正解を重ねると進みます。
      </p>
      <ol className="mt-4 grid gap-2.5">
        {track.lessons.map((lesson, i) => {
          const done = lessonDone(lesson, progress);
          const doing = !done && lesson.questions.some((q) => progress.answers[q.id]);
          return (
            <li key={lesson.id}>
              <button
                type="button"
                onClick={() => {
                  if (recordTrackStarted(track.id)) {
                    trackEvent("track_start");
                    void pushLearningIfEntitled();
                  }
                  setSelectedId(lesson.id);
                }}
                className="flex min-h-14 w-full items-center gap-3 rounded-2xl border-2 glass-rim px-4 py-3 text-left"
                style={{ borderColor: done ? LEARN.line : LEARN.cta, backgroundColor: done ? "#fff" : LEARN.ctaSoft }}
              >
                <span
                  className="grid size-9 shrink-0 place-items-center rounded-full text-sm font-bold text-white"
                  style={{ backgroundColor: done ? accent.main : LEARN.cta }}
                  aria-hidden
                >
                  {done ? <Check className="size-5" /> : i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold" style={{ color: LEARN.navy }}>{lesson.title}</span>
                  <span className="figures block text-xs leading-5" style={{ color: LEARN.muted }}>
                    約{lesson.minutes}分 ・ 問題{lesson.questions.length}問{done ? " ・ 完了" : doing ? " ・ 途中まで進んでいます" : ""}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="mt-5 text-sm">
        <Link href="/learn" className="underline underline-offset-2" style={{ color: LEARN.muted }}>学習ホームへ戻る</Link>
      </p>
    </div>
  );
}
