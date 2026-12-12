"use client";

// A Client Component: the diagnosis context exists only in this browser — it arrives in the
// address fragment, which no server ever sees, and is kept in sessionStorage for the visit
// (JCE-278). The server renders nothing here; the band appears after hydration, only for a
// reader who came from the diagnosis.

import Link from "next/link";
import { useEffect, useState } from "react";
import { trackEvent } from "@/lib/analytics/runtime";
import {
  parseShindanFragment,
  parseStoredShindanContext,
  serializeShindanContext,
  shindanAxisShares,
  shindanFocusKeys,
  SHINDAN_CONTEXT_KEY,
  type ShindanContext,
} from "@/lib/shindan-context";

const SHINDAN_URL = "https://shindan.kigyo-hyakka.com/";

/** The arrival is counted once per page load, however many pieces of the page read the context. */
let arrivalCounted = false;

/**
 * Reads the context for this visit: a valid fragment in the address wins (and is stored for
 * the visit, counted by name only, then cleared from the address so a shared link carries
 * nothing); otherwise whatever an earlier page of this visit stored. A malformed or
 * self-contradictory fragment shows nothing and stores nothing — it is still cleared, so the
 * reader's result does not travel onward in a copied address.
 */
export function useShindanContext(): ShindanContext | null {
  const [context, setContext] = useState<ShindanContext | null>(null);

  useEffect(() => {
    let found: ShindanContext | null = null;
    const hash = window.location.hash;
    const fromShindan = new URLSearchParams(hash.replace(/^#/, "")).get("from") === "shindan";
    if (fromShindan) {
      found = parseShindanFragment(hash);
      if (found) {
        try {
          window.sessionStorage.setItem(SHINDAN_CONTEXT_KEY, serializeShindanContext(found));
        } catch {
          // Storage can be blocked; the context then lives for this page only.
        }
        if (!arrivalCounted) {
          arrivalCounted = true;
          // Name only, consent-gated inside trackEvent (JCE-056): no type, no axes, no company.
          trackEvent("diagnosis_to_encyclopedia");
        }
      }
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    } else {
      try {
        found = parseStoredShindanContext(window.sessionStorage.getItem(SHINDAN_CONTEXT_KEY));
      } catch {
        found = null;
      }
    }
    // Delivered through a promise callback, as elsewhere: a synchronous setState in the
    // effect body is what the hooks lint forbids.
    let live = true;
    void Promise.resolve(found).then((value) => {
      if (live) setContext(value);
    });
    return () => {
      live = false;
    };
  }, []);

  return context;
}

function axisLine(context: ShindanContext): string {
  return shindanAxisShares(context)
    .map((share) => `${share.leaning.name}${share.leaning.percent}%`)
    .join("・");
}

/**
 * The small band at the top of a company page for a reader who arrived from the diagnosis:
 * their type and axis shares read back, a way into the report's reading section, and a way
 * back to the diagnosis. It makes no claim about the company — why the company is near is
 * the diagnosis result's own reading, not something this page asserts.
 */
export function ShindanContextBand({ companyId }: { companyId: string }) {
  const context = useShindanContext();
  if (!context) return null;
  return (
    <div className="border-b border-border bg-paper print:hidden">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-1 px-5 py-2 md:px-8">
        <p className="text-xs leading-5">
          <span className="font-semibold">企業タイプ診断の結果 {context.type}</span>
          <span className="figures">（{axisLine(context)}）</span>
          から来ました。この会社は、軸の合うところから読めます。
        </p>
        <Link
          href={`/companies/${companyId}/report#skill-perspectives`}
          className="inline-flex min-h-11 items-center text-xs font-medium underline underline-offset-4 hover:text-foreground"
        >
          診断の観点から読む
        </Link>
        <a
          href={SHINDAN_URL}
          className="inline-flex min-h-11 items-center text-xs font-medium underline underline-offset-4 hover:text-foreground"
        >
          診断へ戻る
        </a>
      </div>
    </div>
  );
}

/**
 * The context read back at the head of the report's skill-perspective chapter: the type, both
 * poles of every axis, and which perspectives the axes point at first. Absent whole for an
 * ordinary visit — the chapter then reads as the qualification perspectives alone.
 */
export function ShindanContextSummary() {
  const context = useShindanContext();
  if (!context) return null;
  const shares = shindanAxisShares(context);
  return (
    <div className="mb-5 rounded-xl border border-border bg-paper p-4 md:p-5 print:hidden">
      <p className="text-sm leading-6">
        <span className="font-semibold">企業タイプ診断の結果 {context.type}</span>
        から読んでいます。軸の比率は、あなたの回答を読み返したものです（50%が真ん中）。
      </p>
      <ul className="mt-3 grid gap-2 sm:grid-cols-2">
        {shares.map((share) => (
          <li key={share.axisName} className="rounded-lg border border-border bg-card px-3 py-2">
            <p className="text-xs text-muted-foreground">{share.axisName}</p>
            <p className="figures mt-0.5 text-sm">
              <span className="font-semibold">
                {share.leaning.name} {share.leaning.percent}%
              </span>
              <span className="text-muted-foreground">
                {" "}
                ／ {share.other.name} {share.other.percent}%
              </span>
            </p>
            <div aria-hidden className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-muted">
              <div className="bg-[var(--ink)]" style={{ width: `${share.leaning.percent}%` }} />
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs leading-5 text-muted-foreground">
        あなたの軸から、まず見る観点に「注目」の印を付けています。会社についての判定ではありません。
        <a href={SHINDAN_URL} className="ml-2 inline-flex min-h-11 items-center font-medium underline underline-offset-4 hover:text-foreground">
          診断へ戻る
        </a>
      </p>
    </div>
  );
}

/** The 「注目」 mark on a perspective row the reader's axes point at; nothing otherwise. */
export function ShindanFocusMark({ metricKey }: { metricKey: string }) {
  const context = useShindanContext();
  if (!context || !shindanFocusKeys(context).has(metricKey)) return null;
  return (
    <span className="ml-2 inline-flex items-center rounded-full border border-[var(--ink)] px-2 py-0.5 text-[0.6875rem] font-semibold text-[var(--ink)]">
      注目
    </span>
  );
}
