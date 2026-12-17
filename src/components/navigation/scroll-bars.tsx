"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { initialScrollBarState, nextScrollBarState } from "@/lib/scroll-bars";

/**
 * Publishes the top bars' visibility as `data-bars` on <html>; globals.css
 * slides the site header and the page's sticky top bar (section tabs, the
 * company page's mode bar) away while it is "hidden". Scrolling down hides
 * them, scrolling up shows them, and the top of the page always shows them
 * (operator instruction 2026-12-12). Without JavaScript nothing is hidden.
 *
 * It also publishes the sticky top bar's height as --top-bar-height so both
 * bars slide the same distance in the same time and stay joined while moving
 * (the header moving 100% of itself and the tab bar moving further drifted
 * apart). Pages without a top bar get 0. ScrollBars lives in the root layout,
 * so the bar is looked up again on every navigation.
 */
export function ScrollBars() {
  const pathname = usePathname();

  useEffect(() => {
    const root = document.documentElement;
    const bar = document.querySelector<HTMLElement>("[data-top-bar]");
    if (!bar) {
      root.style.setProperty("--top-bar-height", "0px");
      return;
    }
    const observer = new ResizeObserver(() => {
      root.style.setProperty("--top-bar-height", `${bar.offsetHeight}px`);
    });
    observer.observe(bar);
    return () => {
      observer.disconnect();
      root.style.removeProperty("--top-bar-height");
    };
  }, [pathname]);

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
