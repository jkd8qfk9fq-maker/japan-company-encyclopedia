import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  initialScrollBarState,
  nextScrollBarState,
  SHOW_UP_PX,
  type ScrollBarState,
  getBarsHidden,
  setBarsHidden,
  subscribeBarsHidden,
} from "@/lib/scroll-bars";

// Header 68px + a 44px tab bar, as on the company page.
const MAX = 112;

function run(state: ScrollBarState, positions: number[], max = MAX): ScrollBarState {
  return positions.reduce((s, y) => nextScrollBarState(s, y, max), state);
}

describe("scroll-bars (hide past the bars' bottom edge, JCE-319改)", () => {
  it("stays shown while scrolling within the bars' own height", () => {
    expect(run(initialScrollBarState(0), [10, 50, MAX]).hidden).toBe(false);
  });

  it("hides once the scroll passes the bars' bottom edge", () => {
    expect(run(initialScrollBarState(0), [MAX + 1]).hidden).toBe(true);
    expect(run(initialScrollBarState(0), [50, 200, 900]).hidden).toBe(true);
  });

  it("does not partially follow: state is binary", () => {
    const state = run(initialScrollBarState(0), [30, 60, 90]);
    expect(state.hidden).toBe(false);
  });

  it("comes back after scrolling up SHOW_UP_PX", () => {
    const hidden = run(initialScrollBarState(0), [500]);
    expect(run(hidden, [500 - SHOW_UP_PX + 1]).hidden).toBe(true);
    expect(run(hidden, [500 - SHOW_UP_PX]).hidden).toBe(false);
  });

  it("accumulates small upward scrolls", () => {
    const hidden = run(initialScrollBarState(0), [500]);
    expect(run(hidden, [497, 494, 491]).hidden).toBe(false);
  });

  it("resets the upward accumulation on a downward move", () => {
    const hidden = run(initialScrollBarState(0), [500]);
    const state = run(hidden, [494, 510, 504]);
    expect(state.hidden).toBe(true);
  });

  it("always shows at or above the threshold", () => {
    const hidden = run(initialScrollBarState(0), [500, 900]);
    expect(run(hidden, [MAX]).hidden).toBe(false);
    expect(run(hidden, [0]).hidden).toBe(false);
    expect(run(hidden, [-20]).hidden).toBe(false);
  });

  it("works on pages without a tab bar (header height only)", () => {
    expect(run(initialScrollBarState(0), [68], 68).hidden).toBe(false);
    expect(run(initialScrollBarState(0), [69], 68).hidden).toBe(true);
  });
});

describe("the tab bar keeps its place until it reaches the header (JCE-433)", () => {
  const css = readFileSync("src/app/globals.css", "utf8");

  it("moves by its sticky top, never by a transform", () => {
    expect(css).toMatch(/html \[data-top-bar\]\s*\{\s*top:\s*calc\(var\(--header-height\) \+ var\(--top-bar-gap, 0px\) - var\(--bar-offset, 0px\)\);/);
    for (const [, selector, body] of css.matchAll(/([^{}]*)\{([^{}]*)\}/g)) {
      if (selector.includes("[data-top-bar]")) expect(body).not.toContain("transform");
    }
  });
});

describe("the phone bar folds with the top bars (JCE-434)", () => {
  it("tells its listeners once per change", () => {
    const seen: boolean[] = [];
    const stop = subscribeBarsHidden(() => seen.push(getBarsHidden()));
    setBarsHidden(true);
    setBarsHidden(true);
    setBarsHidden(false);
    stop();
    setBarsHidden(true);
    setBarsHidden(false);
    expect(seen).toEqual([true, false]);
  });

  it("keeps the folded links out of reach and gives the button a name", () => {
    const nav = readFileSync("src/components/navigation/bottom-navigation.tsx", "utf8");
    expect(nav).toContain("inert={folded}");
    expect(nav).toContain("メニューのバーを開く");
    expect(nav).toContain("motion-reduce:transition-none");
  });
});
