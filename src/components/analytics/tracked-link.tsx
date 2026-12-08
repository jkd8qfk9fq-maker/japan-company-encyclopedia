"use client";

// A Client Component only to send the click's event name (JCE-056: a name, after consent, nothing else).
import Link from "next/link";
import { trackEvent } from "@/lib/analytics/runtime";
import type { TrackedEvent } from "@/lib/analytics/guard";

export function TrackedLink({ href, event, className, children, external = true }: { href: string; event: TrackedEvent; className?: string; children: React.ReactNode; external?: boolean }) {
  if (!external) {
    return (
      <Link href={href} className={className} onClick={() => trackEvent(event)}>
        {children}
      </Link>
    );
  }
  return (
    <a href={href} className={className} target="_blank" rel="noopener" onClick={() => trackEvent(event)}>
      {children}
    </a>
  );
}
