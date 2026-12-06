import { describe, expect, it } from "vitest";
import { currentSectionIndex } from "@/lib/scrollspy";

/**
 * The sticky tab highlight on the company page. The regression case is the measured Toyota landing:
 * clicking the 開示 tab puts 開示's top at 236px of a 700px viewport (line = 35% = 245px) with the
 * 財務 tail still above it; the highlight must be 開示, not 財務 (JCE-225 follow-up).
 */
describe("currentSectionIndex", () => {
  const line = 245; // 35% of a 700px viewport

  it("keeps the first section current while the hero is on screen", () => {
    expect(currentSectionIndex([1155, 13110, 13834], line)).toBe(0);
  });

  it("follows the scroll down through the sections", () => {
    // 財務 top above the line, 開示 still below it.
    expect(currentSectionIndex([-16000, -3000, 900, 1600], line)).toBe(1);
    // 開示 has crossed the line.
    expect(currentSectionIndex([-16000, -3700, 200, 968], line)).toBe(2);
  });

  it("highlights the section landed on by its tab, not the previous section's tail", () => {
    // Measured landing: 財務 spans up to 236px, 開示 top at 236px, 歴史 below the fold.
    expect(currentSectionIndex([-20000, -3523, 236, 1004], line)).toBe(2);
  });

  it("follows the scroll back up", () => {
    expect(currentSectionIndex([-20000, -1000, 2600, 3300], line)).toBe(1);
  });

  it("keeps the last section current at the bottom of the page", () => {
    expect(currentSectionIndex([-24000, -4000, -3200, -2500], line)).toBe(3);
  });
});
