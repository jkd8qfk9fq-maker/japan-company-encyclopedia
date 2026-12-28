import { describe, expect, it } from "vitest";
import type { QuizQuestion } from "../src/lib/engagement-data";
import type { LessonQuestion, LessonQuestionKind } from "../src/lib/lesson-questions";
import { trackProgress, tracksUnlocked } from "../src/lib/learning-ui";
import { buildReviewPool, buildSectorTracks, SECTOR_TRACK_IDS, type MicroUnit } from "../src/lib/micro-lessons";
import { microProgressStore, type MicroProgress } from "../src/lib/storage/stores";

/**
 * Sector tracks (JCE-229): five lessons of three questions per trial sector, bound from the pools
 * after the main course — sector-filtered, never reusing a course question, companies not repeated
 * while the pool can supply a fresh one, and the capstone on unseen companies. Retail's thin
 * quarterly records are read through the interim substitute the pool generator already makes.
 */

const poolQ = (kind: QuizQuestion["kind"], sector: string, n: number): QuizQuestion => ({
  id: `${kind}-${sector}-${n}`,
  kind,
  prompt: "prompt",
  options: [
    { id: `${sector}-co-${n}`, label: "A" },
    { id: `${sector}-co-${n + 100}`, label: "B" },
  ],
  answer: `${sector}-co-${n}`,
  explain: "explain",
  industry: sector,
  sourceIds: ["yuho-2026"],
  sourceTitle: "有価証券報告書",
  period: "2026年3月期",
});

const lessonQ = (kind: LessonQuestionKind, sector: string, n: number): LessonQuestion => ({
  id: `${kind}-${sector}-${n}`,
  kind,
  companyId: `${sector}-co-${n}`,
  companyName: `会社${n}`,
  industry: sector,
  prompt: "prompt",
  options: [
    { id: "a", label: "A" },
    { id: "b", label: "B" },
  ],
  answer: "a",
  explain: "explain",
  period: "2026年3月期",
  sourceIds: ["yuho-2026"],
  sourceTitle: "有価証券報告書",
});

function pools() {
  const pool: QuizQuestion[] = [];
  const lessonPool: LessonQuestion[] = [];
  for (const sector of ["retail", "it"]) {
    for (let n = 1; n <= 6; n++) pool.push(poolQ("describe", sector, n));
    for (let n = 11; n <= 16; n++) pool.push(poolQ("revenue", sector, n));
    for (let n = 21; n <= 24; n++) pool.push(poolQ("segment", sector, n));
    for (let n = 31; n <= 34; n++) pool.push(poolQ("decompose", sector, n));
    for (let n = 41; n <= 44; n++) pool.push(poolQ("quarterly", sector, n));
    for (let n = 1; n <= 8; n++) lessonPool.push(lessonQ("margin-shift", sector, 100 + n));
    for (let n = 1; n <= 4; n++) lessonPool.push(lessonQ("segment-top", sector, 200 + n));
    for (let n = 1; n <= 4; n++) lessonPool.push(lessonQ("segment-driver", sector, 300 + n));
    for (let n = 1; n <= 4; n++) lessonPool.push(lessonQ("cf-investment", sector, 400 + n));
    for (let n = 1; n <= 4; n++) lessonPool.push(lessonQ("stage-driver", sector, 500 + n));
    for (let n = 1; n <= 4; n++) lessonPool.push(lessonQ("label-reading", sector, 600 + n));
    for (let n = 1; n <= 6; n++) lessonPool.push(lessonQ("relation-stages", sector, 700 + n));
  }
  return { pool, lessonPool };
}

const emptyProgress = (over: Partial<MicroProgress> = {}): MicroProgress => ({
  answers: {},
  lessons: {},
  review: {},
  concepts: {},
  tracks: {},
  ...over,
});

describe("buildSectorTracks (JCE-229)", () => {
  it("binds two tracks of five lessons, three sector questions each", () => {
    const { pool, lessonPool } = pools();
    const tracks = buildSectorTracks(pool, lessonPool, []);
    expect(tracks.map((t) => t.id)).toEqual(SECTOR_TRACK_IDS);
    for (const track of tracks) {
      expect(track.lessons).toHaveLength(5);
      for (const lesson of track.lessons) {
        expect(lesson.questions).toHaveLength(3);
        for (const q of lesson.questions) {
          expect(q.industry).toBe(track.id);
          expect(q.sourceIds.length).toBeGreaterThan(0);
          expect(q.period.length).toBeGreaterThan(0);
        }
      }
    }
    const ids = tracks.flatMap((t) => t.lessons.flatMap((l) => l.questions.map((q) => q.id)));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("never reuses a question the main course bound, and the capstone's companies are unseen", () => {
    const { pool, lessonPool } = pools();
    const course = [
      {
        id: "meeting-companies",
        title: "t",
        level: "l",
        intro: "i",
        plannedLessons: [],
        lessons: [
          {
            id: "what-they-sell",
            title: "t",
            minutes: 5,
            body: [],
            guide: [],
            questions: [{ id: "describe-retail-1" }, { id: "margin-shift-retail-101" }],
          },
        ],
      },
    ] as unknown as MicroUnit[];
    const tracks = buildSectorTracks(pool, lessonPool, course);
    const ids = tracks.flatMap((t) => t.lessons.flatMap((l) => l.questions.map((q) => q.id)));
    expect(ids).not.toContain("describe-retail-1");
    expect(ids).not.toContain("margin-shift-retail-101");
    for (const track of tracks) {
      const earlier = new Set(track.lessons.slice(0, 4).flatMap((l) => l.questions.map((q) => q.companyId)));
      for (const q of track.lessons[4]!.questions) expect(earlier.has(q.companyId)).toBe(false);
    }
  });

  it("reads retail's year movement through the quarterly (interim-substitute) question", () => {
    const { pool, lessonPool } = pools();
    const retail = buildSectorTracks(pool, lessonPool, []).find((t) => t.id === "retail")!;
    expect(retail.lessons[1]!.questions.map((q) => q.kind)).toContain("quarterly");
    expect(retail.lessons[1]!.body.join("")).toContain("中間期");
  });

  it("falls to the named fallback kinds when a kind is thin in the sector", () => {
    const { pool, lessonPool } = pools();
    const thin = lessonPool.filter((q) => !(q.industry === "retail" && q.kind === "margin-shift"));
    const retail = buildSectorTracks(pool, thin, []).find((t) => t.id === "retail")!;
    expect(retail.lessons[2]!.questions).toHaveLength(3);
    expect(retail.lessons[2]!.questions.every((q) => q.kind === "relation-stages")).toBe(true);
  });

  it("gives the capstone an unseen company under a fallback kind before a seen one under the named kind (JCE-450)", () => {
    const { pool, lessonPool } = pools();
    const before = buildSectorTracks(pool, lessonPool, []).find((t) => t.id === "retail")!;
    const seen = new Set(before.lessons.slice(0, 4).flatMap((l) => l.questions.map((q) => q.companyId)));
    const thin = lessonPool.filter((q) => !(q.industry === "retail" && q.kind === "segment-driver") || seen.has(q.companyId));
    const track = buildSectorTracks(pool, thin, []).find((t) => t.id === "retail")!;
    const earlier = new Set(track.lessons.slice(0, 4).flatMap((l) => l.questions.map((q) => q.companyId)));
    expect(track.lessons[4]!.questions).toHaveLength(3);
    for (const q of track.lessons[4]!.questions) expect(earlier.has(q.companyId)).toBe(false);
  });

  it("puts the track questions whole into the review pool, once each", () => {
    const { pool, lessonPool } = pools();
    const tracks = buildSectorTracks(pool, lessonPool, []);
    const reviewPool = buildReviewPool(pool, lessonPool, [], tracks);
    const ids = reviewPool.map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const track of tracks)
      for (const lesson of track.lessons) for (const q of lesson.questions) expect(ids).toContain(q.id);
  });
});

describe("track progress and graduation (JCE-229)", () => {
  it("graduates only with every practised concept settled and 2+ capstone answers correct", () => {
    const { pool, lessonPool } = pools();
    const retail = buildSectorTracks(pool, lessonPool, []).find((t) => t.id === "retail")!;
    const capstone = retail.lessons[4]!;
    const answers: MicroProgress["answers"] = {};
    for (const q of capstone.questions.slice(0, 2)) answers[q.id] = { choice: q.answer, correct: true, day: "2026-12-07" };

    const notYet = trackProgress(retail, emptyProgress({ answers }));
    expect(notYet.capstoneCorrect).toBe(2);
    expect(notYet.graduated).toBe(false);

    const concepts: MicroProgress["concepts"] = {};
    // Every concept the track practises, settled — the ids the derivation counts.
    for (const id of ["compare", "segments", "margin", "cash-invest", "stage-driver"]) {
      concepts[id] = { companies: [], authored: [], days: [], totalCorrect: 5, totalWrong: 0, streak: 3, bestStage: 3, mastered: true };
    }
    const done = trackProgress(retail, emptyProgress({ answers, concepts }));
    expect(done.conceptsMastered).toBe(done.conceptsTotal);
    expect(done.graduated).toBe(true);
  });

  it("opens only after the entry unit is finished", () => {
    const unit = {
      id: "meeting-companies",
      title: "t",
      level: "l",
      intro: "i",
      plannedLessons: [],
      lessons: [{ id: "what-they-sell", title: "t", minutes: 5, body: [], guide: [], questions: [{ id: "q1" }] }],
    } as unknown as MicroUnit;
    expect(tracksUnlocked([unit], emptyProgress())).toBe(false);
    expect(
      tracksUnlocked([unit], emptyProgress({ answers: { q1: { choice: "a", correct: true, day: "2026-12-07" } } })),
    ).toBe(true);
  });

  it("reads a pre-JCE-229 record with an empty track layer, and keeps track days through a parse", () => {
    const before = JSON.stringify({ answers: {}, lessons: {}, review: {}, concepts: {} });
    expect(microProgressStore.fromRaw(before).tracks).toEqual({});
    const after = JSON.stringify({
      answers: {},
      lessons: {},
      review: {},
      concepts: {},
      tracks: { retail: { started: "2026-12-07", completed: "2027-01-20" }, it: { started: "bad" } },
    });
    expect(microProgressStore.fromRaw(after).tracks).toEqual({ retail: { started: "2026-12-07", completed: "2027-01-20" } });
  });
});

describe("sector tracks on the real entries (JCE-229)", () => {
  it("fills five lessons of three in both trial sectors, capstone companies unseen", async () => {
    const { buildQuizPool } = await import("../src/lib/engagement-data");
    const { buildLessonQuestions } = await import("../src/lib/lesson-questions");
    const { buildMicroCourse } = await import("../src/lib/micro-lessons");
    const { companyRepository } = await import("../src/lib/repositories");
    const companies = await companyRepository.list();
    const pool = buildQuizPool(companies);
    const lessonPool = buildLessonQuestions(companies);
    const course = buildMicroCourse(pool, lessonPool);
    const tracks = buildSectorTracks(pool, lessonPool, course);
    const courseIds = new Set(course.flatMap((u) => u.lessons.flatMap((l) => l.questions.map((q) => q.id))));
    for (const track of tracks) {
      expect(track.lessons).toHaveLength(5);
      for (const lesson of track.lessons) {
        expect(lesson.questions, `${track.id}/${lesson.id}`).toHaveLength(3);
        for (const q of lesson.questions) {
          expect(q.industry).toBe(track.id);
          expect(courseIds.has(q.id)).toBe(false);
          expect(q.sourceIds.length).toBeGreaterThan(0);
          expect(q.sourceTitle.length).toBeGreaterThan(0);
          expect(q.period.length).toBeGreaterThan(0);
        }
      }
      const earlier = new Set(track.lessons.slice(0, 4).flatMap((l) => l.questions.map((q) => q.companyId)));
      for (const q of track.lessons[4]!.questions) expect(earlier.has(q.companyId)).toBe(false);
    }
  }, 300_000);
});
