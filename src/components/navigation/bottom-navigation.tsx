"use client";

// A Client Component: which bar it shows — the encyclopedia's or the training app's (JCE-108) — depends on the path,
// and it folds while the reader scrolls down (JCE-434).

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";
import { T } from "@/components/i18n/t";
import { getBarsHidden, REFOLD_PX, subscribeBarsHidden } from "@/lib/scroll-bars";
import { activeHref, isTrainingPath, mobileNavigation, trainingNavigation } from "./navigation-items";

/**
 * The phone bar, floating above the page (operator instruction 2026-12-27, with a recording of the bar to follow).
 * Scrolling down folds it to one round button at the left, together with the top bars; tapping that button opens it
 * sideways again, and so does scrolling up. Icons always carry a text label: an icon alone is ambiguous for most of
 * these. Without JavaScript it is simply the whole bar.
 */
export function BottomNavigation() {
  const pathname = usePathname();
  const items = isTrainingPath(pathname) ? trainingNavigation : mobileNavigation;
  const current = activeHref(pathname, items);
  const hidden = useSyncExternalStore(subscribeBarsHidden, getBarsHidden, () => false);
  /** Where the reader was when they opened the folded bar; null while it follows the scroll. */
  const [openedAt, setOpenedAt] = useState<number | null>(null);
  const navRef = useRef<HTMLElement>(null);
  const folded = hidden && openedAt === null;

  useEffect(() => {
    if (openedAt === null) return;
    let from = openedAt;
    const onScroll = () => {
      // Back at the top bars' own state, or further down than a twitch: the scroll decides again. A keyboard
      // reader inside the bar keeps it.
      if (navRef.current?.querySelector(":focus-visible")) return;
      from = Math.min(from, window.scrollY);
      if (!getBarsHidden() || window.scrollY > from + REFOLD_PX) setOpenedAt(null);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [openedAt]);

  const FoldedIcon = (items.find((item) => item.href === current) ?? items[0]).icon;

  return (
    <nav
      ref={navRef}
      aria-label="メイン"
      className={cn(
        "fixed bottom-(--bottom-nav-gap) left-3 z-40 h-14 overflow-hidden rounded-full border border-border bg-card/95 shadow-[0_4px_20px_rgb(0_0_0/0.16)] backdrop-blur transition-[width] duration-250 ease-out motion-reduce:transition-none md:hidden print:hidden",
        folded ? "w-14" : "w-[min(calc(100vw-1.5rem),32rem)]",
      )}
    >
      <ul
        inert={folded}
        className={cn(
          "grid h-full w-[calc(min(100vw-1.5rem,32rem)-2px)] grid-cols-5 px-2 transition-opacity duration-200 motion-reduce:transition-none",
          folded && "opacity-0",
        )}
      >
        {items.map(({ href, label, icon: Icon }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={current === href ? "page" : undefined}
              className={cn(
                "relative flex h-full flex-col items-center justify-center gap-0.5 text-[0.6875rem] whitespace-nowrap text-muted-foreground transition-colors",
                current === href && "text-seal font-semibold after:absolute after:inset-x-4 after:bottom-1 after:h-0.5 after:rounded-full after:bg-seal",
              )}
            >
              <Icon className="size-5" aria-hidden strokeWidth={1.75} />
              <span><T m={label} /></span>
            </Link>
          </li>
        ))}
      </ul>
      {folded && (
        <button
          type="button"
          aria-expanded={false}
          onClick={(event) => {
            setOpenedAt(window.scrollY);
            // From a keyboard (no pointer click count) the button is about to go: carry the focus into the bar.
            if (event.detail === 0) {
              const nav = navRef.current;
              requestAnimationFrame(() => (nav?.querySelector<HTMLElement>("[aria-current]") ?? nav?.querySelector("a"))?.focus());
            }
          }}
          className="absolute inset-0 flex items-center justify-center text-seal"
        >
          <FoldedIcon className="size-5" aria-hidden strokeWidth={1.75} />
          <span className="sr-only"><T m={{ ja: "メニューのバーを開く", en: "Open the navigation bar" }} /></span>
        </button>
      )}
    </nav>
  );
}
