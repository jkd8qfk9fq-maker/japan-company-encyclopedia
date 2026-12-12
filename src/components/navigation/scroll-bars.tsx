"use client";

import { useEffect } from "react";
import { initialScrollBarState, nextScrollBarState } from "@/lib/scroll-bars";

/**
 * Publishes the top bars' visibility as `data-bars` on <html>; globals.css
 * slides the site header and the page's sticky top bar (section tabs, the
 * company page's mode bar) away while it is "hidden". Scrolling down hides
 * them, scrolling up shows them, and the top of the page always shows them
 * (operator instruction 2026-12-12). Without JavaScript nothing is hidden.
 */
export function ScrollBars() {
  useEffect(() => {
    let state = initialScrollBarState(window.scrollY);
    let frame = 0;
    const apply = () => {
      frame = 0;
      state = nextScrollBarState(state, window.scrollY);
      document.documentElement.dataset.bars = state.visibility;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(apply);
    };
    apply();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
      delete document.documentElement.dataset.bars;
    };
  }, []);
  return null;
}
