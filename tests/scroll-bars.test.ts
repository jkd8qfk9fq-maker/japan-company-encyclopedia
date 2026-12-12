import { describe, expect, it } from "vitest";
import { initialScrollBarState, nextScrollBarState, type ScrollBarState } from "@/lib/scroll-bars";

function run(state: ScrollBarState, positions: number[]): ScrollBarState {
  return positions.reduce(nextScrollBarState, state);
}

describe("scroll-bars", () => {
  it("shows the bars at the top of the page", () => {
    expect(run(initialScrollBarState(0), [40, 72]).visibility).toBe("shown");
  });

  it("hides the bars after scrolling down past the flip distance", () => {
    const state = run(initialScrollBarState(0), [100, 130]);
    expect(state.visibility).toBe("hidden");
  });

  it("does not hide on a short downward drift", () => {
    // Leaves the top zone but travels less than the flip distance from the anchor.
    const state = run(initialScrollBarState(0), [72, 80, 90]);
    expect(state.visibility).toBe("shown");
  });

  it("shows the bars again after scrolling up past the flip distance", () => {
    const hidden = run(initialScrollBarState(0), [100, 200, 300]);
    expect(hidden.visibility).toBe("hidden");
    expect(run(hidden, [290, 260]).visibility).toBe("shown");
  });

  it("keeps the bars hidden on a short upward jitter", () => {
    const hidden = run(initialScrollBarState(0), [100, 300]);
    expect(run(hidden, [295, 288]).visibility).toBe("hidden");
  });

  it("always shows the bars again near the top", () => {
    const hidden = run(initialScrollBarState(0), [100, 300, 500]);
    expect(run(hidden, [60]).visibility).toBe("shown");
  });

  it("accumulates slow scrolling in one direction", () => {
    const positions = Array.from({ length: 20 }, (_, i) => 72 + (i + 1) * 4);
    expect(run(initialScrollBarState(0), positions).visibility).toBe("hidden");
  });
});
