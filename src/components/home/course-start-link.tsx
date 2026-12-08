"use client";

// A Client Component only to stand the first course's marker in this browser before the reader leaves
// for the diagnosis site (JCE-188). The marker holds two timestamps of the reader's own walk and is
// never sent anywhere; the diagnosis answers never pass through this site at all.
import { startFirstCourse } from "@/lib/storage/stores";
import { trackEvent } from "@/lib/analytics/runtime";

export function CourseStartLink({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  return (
    <a href={href} className={className} onClick={() => { trackEvent("home_to_diagnosis"); startFirstCourse(); }}>
      {children}
    </a>
  );
}
