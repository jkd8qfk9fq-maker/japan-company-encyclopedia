"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import {
  initialScrollBarState,
  nextScrollBarState,
  setBarsHidden,
  type ScrollBarState,
} from "@/lib/scroll-bars";

/**
 * Publishes how much of the top bars is hidden as --bar-offset on <html>;
 * globals.css moves the site header up by exactly that amount, and the page's
 * sticky top bar (section tabs, the company page's mode bar) with it once that
 * bar has reached the header; until then it stays in its place (JCE-433).
 *
 * Operator instruction 2026-12-22 (real-device video): 「バーの動きが
 * 連動してしまっているのでバーの下までスクロールしたら上に移動する
 * 方式に変えてください」 — the JCE-319 1:1 proportional following is
 * abolished. The bars stay fully shown until the page scrolls past
 * their bottom edge, then slide up and hide as one piece over
 * SLIDE_DURATION_MS; scrolling back up (SHOW_UP_PX accumulated) slides
 * them back. No partial following while scrolling. Both bars share the
 * one offset, so they stay joined (JCE-305). Without JavaScript
 * --bar-offset is absent and nothing is hidden.
 *
 * It also publishes the sticky top bar's height as --top-bar-height (pages
 * without a top bar get 0). ScrollBars lives in the root layout, so the
 * bars are looked up again on every navigation; the state itself is kept
 * in a ref so it survives navigation.
 */

/** Slide duration for the hide/show move. */
const SLIDE_DURATION_MS = 250;

export function ScrollBars() {
  const pathname = usePathname();
  const stateRef = useRef<ScrollBarState | null>(null);
  const offsetRef = useRef(0);

  useEffect(() => {
    const root = document.documentElement;
    const header = document.querySelector<HTMLElement>("[data-site-header]");
    const bar = document.querySelector<HTMLElement>("[data-top-bar]");
    if (!stateRef.current) stateRef.current = initialScrollBarState(window.scrollY);
    const state = stateRef.current;

    let maxOffset = 0;
    let slideFrame = 0;
    const apply = () => {
      root.style.setProperty("--bar-offset", `${offsetRef.current}px`);
    };
    const cancelSlide = () => {
      if (slideFrame) cancelAnimationFrame(slideFrame);
      slideFrame = 0;
    };
    const slideTo = (target: number) => {
      cancelSlide();
      const from = offsetRef.current;
      if (from === target) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        offsetRef.current = target;
        apply();
        return;
      }
      const startedAt = performance.now();
      const step = (now: number) => {
        const t = Math.min((now - startedAt) / SLIDE_DURATION_MS, 1);
        const eased = 1 - (1 - t) ** 3;
        offsetRef.current = from + (target - from) * eased;
        apply();
        slideFrame = t < 1 ? requestAnimationFrame(step) : 0;
      };
      slideFrame = requestAnimationFrame(step);
    };
    const sync = () => {
      setBarsHidden(state.hidden);
      slideTo(state.hidden ? maxOffset : 0);
    };
    const measure = () => {
      const barHeight = bar?.offsetHeight ?? 0;
      // A floating bar keeps a gap under the header (JCE-438); the same again above it, hidden, clears its shadow.
      const gap = bar ? Number.parseFloat(getComputedStyle(bar).getPropertyValue("--top-bar-gap")) || 0 : 0;
      root.style.setProperty("--top-bar-height", `${barHeight + gap}px`);
      maxOffset = (header?.offsetHeight ?? 0) + barHeight + gap * 2;
      offsetRef.current = Math.min(offsetRef.current, maxOffset);
      apply();
      sync();
    };

    let frame = 0;
    const markScrolled = () => root.toggleAttribute("data-scrolled", window.scrollY > 8);
    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        markScrolled();
        // A focused control inside the bars is never scrolled away.
        const focused = document.activeElement?.closest(
          "[data-site-header], [data-top-bar]",
        );
        const next = nextScrollBarState(state, window.scrollY, maxOffset);
        state.hidden = focused ? false : next.hidden;
        state.lastY = next.lastY;
        state.upAccum = next.upAccum;
        sync();
      });
    };
    const onFocusIn = (event: FocusEvent) => {
      if ((event.target as Element | null)?.closest("[data-site-header], [data-top-bar]")) {
        state.hidden = false;
        sync();
      }
    };

    measure();
    markScrolled();
    const observer = new ResizeObserver(measure);
    if (header) observer.observe(header);
    if (bar) observer.observe(bar);
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("focusin", onFocusIn);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("focusin", onFocusIn);
      if (frame) cancelAnimationFrame(frame);
      cancelSlide();
      root.style.removeProperty("--top-bar-height");
      root.style.removeProperty("--bar-offset");
      root.removeAttribute("data-scrolled");
    };
  }, [pathname]);
  return null;
}
