"use client";

// Client Components: the button stands in the site header and the field it opens stands in the front page, so they
// share one open/closed state; opening also has to move the focus within the tap itself (see `toggle`).

import { Search } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { T } from "@/components/i18n/t";
import { SearchSuggest } from "@/components/search/search-suggest";
import { cn } from "@/lib/utils";

const BUTTON_ID = "home-search-button";
const PANEL_ID = "home-search-panel";
const FIELD_ID = "home-search-phone";

let open = false;
const listeners = new Set<() => void>();
function setOpen(next: boolean) {
  open = next;
  for (const listener of listeners) listener();
}
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const useOpen = () => useSyncExternalStore(subscribe, () => open, () => false);

function close() {
  setOpen(false);
  document.getElementById(BUTTON_ID)?.focus({ preventScroll: true });
}

function toggle() {
  if (open) return close();
  // iOS opens the keyboard only for a focus made inside the tap, so the field has to stop being inert before it returns.
  flushSync(() => setOpen(true));
  document.getElementById(FIELD_ID)?.focus({ preventScroll: true });
}

/** The round magnifier at the left end of the phone header, on the front page only: that is where its field is. */
export function HomeSearchButton() {
  const expanded = useOpen();
  if (usePathname() !== "/") return null;
  return (
    <button
      id={BUTTON_ID}
      type="button"
      aria-expanded={expanded}
      aria-controls={PANEL_ID}
      onClick={toggle}
      className="-ml-3 flex size-11 shrink-0 items-center justify-center rounded-full md:hidden"
    >
      <span className={cn("flex size-[2.625rem] items-center justify-center rounded-full border transition-colors", expanded ? "border-ink bg-ink text-background" : "border-border")}>
        <Search className="size-[1.15rem]" aria-hidden />
      </span>
      <span className="sr-only"><T m={{ ja: "検索", en: "Search" }} /></span>
    </button>
  );
}

/**
 * The field under the phone header, folded until the button opens it. `data-top-bar` makes it travel with the header,
 * so it is in view wherever on the page the button is tapped. The field itself is the one every page uses.
 */
export function HomeSearchPanel({ children }: { children?: ReactNode }) {
  const expanded = useOpen();

  // Leaving the page folds it: coming back starts from the quiet header again.
  useEffect(() => () => setOpen(false), []);

  useEffect(() => {
    if (!expanded) return;
    const onKeyDown = (event: KeyboardEvent) => {
      // Escape during a kana conversion cancels the conversion, not the search.
      if (event.key === "Escape" && !event.isComposing) close();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [expanded]);

  return (
    <div
      id={PANEL_ID}
      data-top-bar
      className={cn(
        "sticky z-30 grid bg-(--page-ground) transition-[grid-template-rows] duration-250 ease-out motion-reduce:transition-none md:hidden print:hidden",
        expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]",
      )}
    >
      {/* Clipped while it slides, then not: the suggestions hang below the field. */}
      <div
        inert={!expanded}
        className={cn(
          "min-h-0 min-w-0 [transition-behavior:allow-discrete] motion-reduce:transition-none",
          expanded ? "overflow-visible transition-[overflow] delay-250 duration-0" : "overflow-hidden",
        )}
      >
        <div className="px-gutter pt-2 pb-2.5">
          <div className="flex items-center gap-1">
            <div className="min-w-0 flex-1">
              <SearchSuggest id={FIELD_ID} variant="hero" short />
            </div>
            <button type="button" onClick={close} className="-mr-2 min-h-11 shrink-0 px-2 text-sm whitespace-nowrap">
              <T m={{ ja: "閉じる", en: "Close" }} />
            </button>
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}
