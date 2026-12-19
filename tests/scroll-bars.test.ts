import { describe, expect, it } from "vitest";
import {
  initialScrollBarState,
  nextScrollBarState,
  snapBarOffset,
  type ScrollBarState,
} from "@/lib/scroll-bars";

// Header 68px + a 44px tab bar, as on the company page.
const MAX = 112;

function run(state: ScrollBarState, positions: number[], max = MAX): ScrollBarState {
  return positions.reduce((s, y) => nextScrollBarState(s, y, max), state);
}

describe("scroll-bars (1:1 proportional offset, JCE-319)", () => {
  it("hides exactly as many px as the page scrolled down", () => {
    expect(run(initialScrollBarState(0), [10]).offset).toBe(10);
    expect(run(initialScrollBarState(0), [10, 25, 60]).offset).toBe(60);
  });

  it("caps the hidden amount at the bars' combined height", () => {
    expect(run(initialScrollBarState(0), [500]).offset).toBe(MAX);
    expect(run(initialScrollBarState(0), [100, 900, 2000]).offset).toBe(MAX);
  });

  it("brings the bars back by exactly the upward scroll amount", () => {
    const hidden = run(initialScrollBarState(0), [500]);
    expect(run(hidden, [470]).offset).toBe(MAX - 30);
    expect(run(hidden, [470, 400]).offset).toBe(MAX - 100);
  });

  it("never goes below fully shown", () => {
    const state = run(initialScrollBarState(0), [50, 20]);
    expect(state.offset).toBe(20);
    expect(run(state, [5]).offset).toBe(5);
  });

  it("reverses direction immediately, with no threshold to re-cross", () => {
    const state = run(initialScrollBarState(0), [80, 75, 90, 85]);
    expect(state.offset).toBe(85);
  });

  it("always shows the bars fully at the very top", () => {
    const hidden = run(initialScrollBarState(0), [500, 900]);
    expect(run(hidden, [0]).offset).toBe(0);
    // Overscroll bounce reports a negative position on some browsers.
    expect(run(hidden, [-20]).offset).toBe(0);
  });

  it("accumulates many small scrolls proportionally", () => {
    const positions = Array.from({ length: 20 }, (_, i) => (i + 1) * 4);
    expect(run(initialScrollBarState(0), positions).offset).toBe(80);
  });

  it("works on pages without a tab bar (header height only)", () => {
    expect(run(initialScrollBarState(0), [100], 68).offset).toBe(68);
    expect(run(initialScrollBarState(0), [30], 68).offset).toBe(30);
  });

  it("snaps a half-hidden bar to the nearest end when scrolling stops", () => {
    expect(snapBarOffset(0, MAX)).toBe(0);
    expect(snapBarOffset(40, MAX)).toBe(0);
    expect(snapBarOffset(MAX / 2, MAX)).toBe(0);
    expect(snapBarOffset(80, MAX)).toBe(MAX);
    expect(snapBarOffset(MAX, MAX)).toBe(MAX);
    expect(snapBarOffset(10, 0)).toBe(0);
  });
});
