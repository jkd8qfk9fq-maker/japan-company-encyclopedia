"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import {
  initialScrollBarState,
  nextScrollBarState,
  snapBarOffset,
  type ScrollBarState,
} from "@/lib/scroll-bars";

/**
 * Publishes how much of the top bars is hidden as --bar-offset on <html>;
 * globals.css translates the site header and the page's sticky top bar
 * (section tabs, the company page's mode bar) up by exactly that amount.
 *
 * The offset follows the scroll 1:1 (operator instruction 2026-12-19:
 * 「バーが上に行くのが早すぎる。しっかりと連動して欲しい」) — no
 * threshold, no timed slide while scrolling. Both bars share the one
 * offset, so they stay joined (JCE-305). When scrolling stops with the
 * bars half-hidden, the remainder snaps gently to the nearest end.
 * Without JavaScript --bar-offset is absent and nothing is hidden.
 *
 * It also publishes the sticky top bar's height as --top-bar-height (pages
 * without a top bar get 0). ScrollBars lives in the root layout, so the
 * bars are looked up again on every navigation; the offset itself is kept
 * in a ref so it survives navigation like the old visibility state did.
 */

/** Idle time after the last scroll before the half-hidden snap starts. */
const SNAP_IDLE_MS = 140;
/** Snap duration — deliberately slower than the old 0.25s full slide. */
const SNAP_DURATION_MS = 340;

export function ScrollBars() {
  const pathname = usePathname();
  const stateRef = useRef<ScrollBarState | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    const header = document.querySelector<HTMLElement>("[data-site-header]");
    const bar = document.querySelector<HTMLElement>("[data-top-bar]");
    if (!stateRef.current) stateRef.current = initialScrollBarState(window.scrollY);
    const state = stateRef.current;

    let maxOffset = 0;
    const apply = () => {
      root.style.setProperty("--bar-offset", `${state.offset}px`);
    };
    const measure = () => {
      const barHeight = bar?.offsetHeight ?? 0;
      root.style.setProperty("--top-bar-height", `${barHeight}px`);
      maxOffset = (header?.offsetHeight ?? 0) + barHeight;
      state.offset = Math.min(state.offset, maxOffset);
      apply();
    };

    let frame = 0;
    let snapTimer = 0;
    let snapFrame = 0;
    const cancelSnap = () => {
      if (snapTimer) window.clearTimeout(snapTimer);
      if (snapFrame) cancelAnimationFrame(snapFrame);
      snapTimer = 0;
      snapFrame = 0;
    };
    const snap = () => {
      snapTimer = 0;
      const from = state.offset;
      const to = snapBarOffset(from, maxOffset);
      if (to === from) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        state.offset = to;
        apply();
        return;
      }
      const startedAt = performance.now();
      const step = (now: number) => {
        const t = Math.min((now - startedAt) / SNAP_DURATION_MS, 1);
        const eased = 1 - (1 - t) ** 3;
        state.offset = from + (to - from) * eased;
        apply();
        snapFrame = t < 1 ? requestAnimationFrame(step) : 0;
      };
      snapFrame = requestAnimationFrame(step);
    };

    const onScroll = () => {
      cancelSnap();
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        // A focused control inside the bars is never scrolled away.
        const focused = document.activeElement?.closest(
          "[data-site-header], [data-top-bar]",
        );
        const next = nextScrollBarState(state, window.scrollY, maxOffset);
        state.offset = focused ? 0 : next.offset;
        state.lastY = next.lastY;
        apply();
        snapTimer = window.setTimeout(snap, SNAP_IDLE_MS);
      });
    };
    const onFocusIn = (event: FocusEvent) => {
      if ((event.target as Element | null)?.closest("[data-site-header], [data-top-bar]")) {
        cancelSnap();
        state.offset = 0;
        apply();
      }
    };

    measure();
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
      cancelSnap();
      root.style.removeProperty("--top-bar-height");
      root.style.removeProperty("--bar-offset");
    };
  }, [pathname]);
  return null;
}
