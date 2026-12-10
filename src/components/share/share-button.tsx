"use client";

// A Client Component only for the browser's own share sheet and clipboard (operator instruction,
// 2026-12-09: 共有ボタンを配置して記事を共有できる形に). On a phone the OS share sheet opens
// (navigator.share); where that is unavailable the page's address is copied instead and the button
// says so for a moment. The shared address is built from the canonical path the page passes in, so
// a query string or fragment the reader arrived with never rides along. The click counts as the
// single event `article_share` — a name only, after consent (JCE-056) — and only when a share or a
// copy actually happened, never when the sheet was dismissed.
import { useEffect, useRef, useState } from "react";
import { Check, Share2 } from "lucide-react";
import { T } from "@/components/i18n/t";
import { trackEvent } from "@/lib/analytics/runtime";

export function ShareButton({
  title,
  text,
  path,
  className = "",
}: {
  /** The page's own title, handed to the share sheet. */
  title: string;
  /** The lead or subtitle, handed to the share sheet as its text where the target app shows one. */
  text?: string;
  /** Canonical path of the page, e.g. `/features/average-salary-by-industry`. */
  path: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  async function share() {
    const url = new URL(path, window.location.origin).toString();
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text, url });
        trackEvent("article_share");
      } catch (error) {
        // Dismissing the sheet is not a share and not an error worth showing; anything else
        // (a target that refuses the payload) falls through to copying the address.
        if (error instanceof DOMException && error.name === "AbortError") return;
        await copy(url);
      }
      return;
    }
    await copy(url);
  }

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Older browsers and non-secure contexts have no clipboard API; the legacy path still works.
      const field = document.createElement("textarea");
      field.value = url;
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.appendChild(field);
      field.select();
      const done = document.execCommand("copy");
      field.remove();
      if (!done) return;
    }
    trackEvent("article_share");
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2400);
  }

  return (
    <button
      type="button"
      onClick={share}
      aria-live="polite"
      className={`inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 px-3 text-[11px] tracking-[0.24em] text-[#595959] uppercase transition-colors hover:text-[#1c1c1c] ${className}`}
    >
      {copied ? <Check className="size-[15px]" aria-hidden /> : <Share2 className="size-[15px]" aria-hidden />}
      {copied ? (
        <T m={{ ja: "リンクをコピーしました", en: "Link copied" }} />
      ) : (
        <T m={{ ja: "共有", en: "Share" }} />
      )}
    </button>
  );
}
