import { describe, expect, it } from "vitest";
import { findPublicLesson, LESSON_CATALOG, MICRO_LESSON_IDS } from "../src/lib/micro-lessons";

/**
 * The public reading catalogue: the crawlable form of the course's prose. It must cover exactly the
 * lessons the player serves, carry the reading (theme, intro, stumble, body, guide) for every one, and
 * carry no question material — prompts, answers and explanations stay in the app.
 */
describe("LESSON_CATALOG (public reading pages)", () => {
  it("covers all 44 lessons, in course order, across 10 units", () => {
    expect(LESSON_CATALOG).toHaveLength(10);
    expect(LESSON_CATALOG.flatMap((u) => u.lessons.map((l) => l.id))).toEqual(MICRO_LESSON_IDS);
    expect(MICRO_LESSON_IDS).toHaveLength(44);
  });

  it("carries the full reading for every lesson", () => {
    for (const unit of LESSON_CATALOG) {
      expect(unit.title.length).toBeGreaterThan(0);
      expect(unit.level.length).toBeGreaterThan(0);
      expect(unit.intro.length).toBeGreaterThan(0);
      for (const lesson of unit.lessons) {
        expect(lesson.title.length).toBeGreaterThan(0);
        expect(lesson.minutes).toBeGreaterThan(0);
        expect(lesson.stumble?.length ?? 0).toBeGreaterThan(0);
        expect(lesson.body.length).toBeGreaterThanOrEqual(1);
        expect(lesson.guide.length).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it("publishes no question material", () => {
    for (const unit of LESSON_CATALOG) {
      for (const lesson of unit.lessons) {
        expect(lesson).not.toHaveProperty("questions");
        expect(JSON.stringify(lesson)).not.toContain("explain");
      }
    }
  });

  it("finds a lesson with its unit and neighbours, and misses unknown ids", () => {
    const first = findPublicLesson(MICRO_LESSON_IDS[0]!);
    expect(first?.lesson.id).toBe(MICRO_LESSON_IDS[0]);
    expect(first?.prev).toBeNull();
    expect(first?.next?.id).toBe(MICRO_LESSON_IDS[1]);
    const last = findPublicLesson(MICRO_LESSON_IDS[43]!);
    expect(last?.next).toBeNull();
    expect(last?.prev?.id).toBe(MICRO_LESSON_IDS[42]);
    expect(findPublicLesson("no-such-lesson")).toBeNull();
  });
});
