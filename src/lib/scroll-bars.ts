/**
 * Top-bar offset from the scroll position (operator instruction 2026-12-19:
 * 「バーが上に行くのが早すぎる。しっかりと連動して欲しい」).
 *
 * The bars move 1:1 with the scroll: scrolling down by N px hides N px of
 * the bars, scrolling up by N px brings N px back. There is no threshold
 * and no timed slide — the previous design flipped a shown/hidden state
 * after 24px and animated the full height over 0.25s, so the bars flew
 * away faster than the finger moved. At the very top of the page the bars
 * are always fully shown. When scrolling stops half-hidden, the component
 * snaps the remainder to the nearest end (see snapBarOffset).
 */

export type ScrollBarState = {
  /** How many px of the bars are currently hidden, 0..maxOffset. */
  offset: number;
  /** Last scroll position seen, for the next delta. */
  lastY: number;
};

export function initialScrollBarState(scrollY: number): ScrollBarState {
  return { offset: 0, lastY: Math.max(0, scrollY) };
}

/**
 * Advance the hidden offset by exactly the scroll delta, clamped to
 * [0, maxOffset] (the bars' combined height). Direction reversals need no
 * special case: the delta simply changes sign.
 */
export function nextScrollBarState(
  state: ScrollBarState,
  scrollY: number,
  maxOffset: number,
): ScrollBarState {
  const y = Math.max(0, scrollY);
  if (y <= 0) return { offset: 0, lastY: 0 };
  const delta = y - state.lastY;
  const offset = Math.min(Math.max(state.offset + delta, 0), Math.max(0, maxOffset));
  return { offset, lastY: y };
}

/** Where a half-hidden bar settles when scrolling stops: the nearest end. */
export function snapBarOffset(offset: number, maxOffset: number): number {
  if (maxOffset <= 0) return 0;
  return offset <= maxOffset / 2 ? 0 : maxOffset;
}
