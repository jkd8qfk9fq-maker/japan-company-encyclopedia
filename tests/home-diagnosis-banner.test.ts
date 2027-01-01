import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// JCE-241: the home diagnosis banner is compressed and de-illustrated — a flat
// navy editorial panel, no generated artwork — while the door and its
// measurement stay exactly as they were (JCE-188, JCE-236).
const read = (path: string) => readFileSync(path, "utf8");

describe("home diagnosis banner (JCE-241)", () => {
  const page = read("src/app/page.tsx");
  const banner = read("src/components/home/diagnosis-banner.tsx");

  it("carries no illustration artwork or tall minimum height", () => {
    expect(banner).not.toContain("min-h-56");
    expect(page).not.toContain("min-h-56");
    expect(page).not.toContain("bg-gradient-to-r from-illustration");
  });

  it("keeps the diagnosis door and its click measurement", () => {
    expect(page).toContain("DiagnosisBanner");
    expect(banner).toContain("CourseStartLink");
    expect(banner).toContain("SHINDAN_URL");
    expect(read("src/components/home/course-start-link.tsx")).toContain('trackEvent("home_to_diagnosis")');
  });

  // JCE-457: one line and its button, so the industry list shares the first screen.
  it("carries a title and a button, no description", () => {
    expect(banner).not.toContain("16の質問");
    expect(banner).not.toContain("<p");
  });
});
