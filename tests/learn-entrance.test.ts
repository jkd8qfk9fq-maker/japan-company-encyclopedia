import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LESSON_CATALOG } from "../src/lib/micro-lessons";
import { REVIEW_INTERVALS_DAYS } from "../src/lib/review-queue";

/**
 * JCE-247 (roadmap 53–55): the learning entrance, review queue and sector tracks keep their
 * existing mechanics; what was missing was a server-rendered first screen — /learn answered
 * "where do I begin" only after hydration, /learn/review declared the wrong canonical and
 * rendered no explanation at all, and a track page opened on a loading line. These checks pin
 * the server-rendered heads and the one-step start.
 */

const read = (path: string) => readFileSync(path, "utf8");

describe("learning entrance (JCE-247)", () => {
  it("opens /learn with a server-rendered one-step start to the first lesson", () => {
    const page = read("src/app/learn/page.tsx");
    expect(page).toContain("LESSON_CATALOG[0]!.lessons[0]!");
    expect(page).toContain("はじめての方は、最初のレッスン");
    expect(LESSON_CATALOG[0]!.lessons[0]!.id).toBe("shop-sales");
  });

  it("gives /learn/review its own canonical and a server-rendered interval explanation", () => {
    const page = read("src/app/learn/review/page.tsx");
    expect(page).toContain('canonical: "/learn/review"');
    expect(page).toContain("REVIEW_INTERVALS_DAYS.join");
    expect(page).toContain("間違えた問題は翌日に戻ります");
    expect([...REVIEW_INTERVALS_DAYS]).toEqual([1, 3, 7, 21, 45, 90]);
  });

  it("heads each sector track with its name, size and the way back to the shelf", () => {
    const page = read("src/app/learn/track/[sector-id]/page.tsx");
    expect(page).toContain("{track.title}");
    expect(page).toContain("track.lessons.reduce");
    expect(page).toContain('href="/learn"');
  });
});
