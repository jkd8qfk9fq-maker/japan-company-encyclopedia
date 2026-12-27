/**
 * Top-bar visibility from the scroll position (operator instruction
 * 2026-12-22, real-device video: 「バーの動きが連動してしまっているので
 * バーの下までスクロールしたら上に移動する方式に変えてください」).
 *
 * This replaces the JCE-319 1:1 proportional offset: the bars no longer
 * follow the finger partway. They stay fully shown while the page is
 * scrolled within the bars' own height, and once the scroll position
 * passes the bars' bottom edge (scrollY > header + top-bar height) they
 * slide up and hide as one piece. Scrolling back up brings them back;
 * a small upward accumulation (SHOW_UP_PX) is required so jitter at the
 * boundary does not flicker them. At or above the threshold the bars are
 * always fully shown.
 */

export type ScrollBarState = {
  /** Whether the bars are currently hidden (slid up out of view). */
  hidden: boolean;
  /** Last scroll position seen, for the next delta. */
  lastY: number;
  /** Upward scroll accumulated since the last downward move. */
  upAccum: number;
};

/** Upward px needed to bring hidden bars back. */
export const SHOW_UP_PX = 8;

export function initialScrollBarState(scrollY: number): ScrollBarState {
  return { hidden: false, lastY: Math.max(0, scrollY), upAccum: 0 };
}

/**
 * Advance the visibility state. `maxOffset` is the bars' combined height
 * and doubles as the hide threshold: the bars hide only after the page
 * has scrolled past their bottom edge.
 */
export function nextScrollBarState(
  state: ScrollBarState,
  scrollY: number,
  maxOffset: number,
): ScrollBarState {
  const y = Math.max(0, scrollY);
  const threshold = Math.max(0, maxOffset);
  if (y <= threshold) return { hidden: false, lastY: y, upAccum: 0 };
  const delta = y - state.lastY;
  if (delta > 0) return { hidden: true, lastY: y, upAccum: 0 };
  if (delta < 0) {
    const upAccum = state.upAccum - delta;
    if (upAccum >= SHOW_UP_PX) return { hidden: false, lastY: y, upAccum: 0 };
    return { hidden: state.hidden, lastY: y, upAccum };
  }
  return { hidden: state.hidden, lastY: y, upAccum: state.upAccum };
}

/**
 * Whether the top bars are hidden, shared with the bottom bar (JCE-434) so that
 * both ends of the screen give way and come back on the same scroll. ScrollBars
 * is the only writer.
 */
let barsHidden = false;
const barsListeners = new Set<() => void>();

export function setBarsHidden(hidden: boolean): void {
  if (hidden === barsHidden) return;
  barsHidden = hidden;
  for (const listener of barsListeners) listener();
}

export function getBarsHidden(): boolean {
  return barsHidden;
}

export function subscribeBarsHidden(listener: () => void): () => void {
  barsListeners.add(listener);
  return () => {
    barsListeners.delete(listener);
  };
}

/** Downward px, after the reader opened the folded bottom bar, at which it folds again. */
export const REFOLD_PX = 24;
