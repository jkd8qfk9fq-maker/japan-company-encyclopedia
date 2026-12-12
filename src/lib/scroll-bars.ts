/**
 * Top-bar visibility from scroll direction (operator instruction 2026-12-12):
 * scrolling down hides the bars at the top of the page so the reading area
 * grows; scrolling up brings them back. Near the top of the page they are
 * always shown. A short accumulated distance is required before the state
 * flips, so small jitter or a slow drift does not make the bars flicker.
 */

export type BarVisibility = "shown" | "hidden";

export type ScrollBarState = {
  visibility: BarVisibility;
  /** Scroll position where the current run in one direction began. */
  anchorY: number;
  /** Direction of the current run: 1 down, -1 up, 0 not yet moving. */
  direction: 1 | -1 | 0;
};

/** Within this distance of the page top the bars are always shown. */
export const BAR_TOP_ZONE_PX = 72;
/** Accumulated scroll in one direction needed to flip visibility. */
export const BAR_FLIP_DISTANCE_PX = 24;

export function initialScrollBarState(scrollY: number): ScrollBarState {
  return { visibility: "shown", anchorY: Math.max(0, scrollY), direction: 0 };
}

export function nextScrollBarState(state: ScrollBarState, scrollY: number): ScrollBarState {
  const y = Math.max(0, scrollY);
  if (y <= BAR_TOP_ZONE_PX) {
    return { visibility: "shown", anchorY: y, direction: 0 };
  }
  const delta = y - state.anchorY;
  if (delta === 0) return state;
  const direction: 1 | -1 = delta > 0 ? 1 : -1;
  // A reversal starts a new run from here; the bars keep their current
  // visibility until the new direction has travelled far enough.
  if (state.direction !== 0 && direction !== state.direction) {
    return { visibility: state.visibility, anchorY: y, direction };
  }
  if (Math.abs(delta) < BAR_FLIP_DISTANCE_PX) {
    return { visibility: state.visibility, anchorY: state.anchorY, direction };
  }
  return {
    visibility: direction > 0 ? "hidden" : "shown",
    anchorY: y,
    direction,
  };
}
