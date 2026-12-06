/**
 * Which section the reader is in, for the company page's sticky tab bar (SectionTabs, wide screen).
 *
 * The current section is the last one whose top has reached the activation line in the upper part of
 * the viewport. It is recomputed from every section's position on each scroll signal, never picked
 * from the IntersectionObserver's changed entries alone: landing on a section by its tab leaves the
 * previous section's tail above the line, and choosing the topmost changed entry kept the highlight
 * on 財務 while 開示 filled the screen (JCE-225 follow-up, measured on the Toyota page: 開示 top at
 * 236px of a 700px viewport, 財務 tail still intersecting the observer band).
 *
 * `tops` are the sections' viewport-relative tops in document order. Before the first section
 * reaches the line (the hero), the first section is current, as it was on load.
 */
export function currentSectionIndex(tops: readonly number[], line: number): number {
  let current = 0;
  for (let i = 0; i < tops.length; i++) {
    if (tops[i] <= line) current = i;
  }
  return current;
}
