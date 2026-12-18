"use client";

import { useEffect } from "react";
import { recordView } from "@/lib/storage/stores";

/**
 * Adds the company to the reader's recently-viewed list, and counts the view in the daily
 * aggregate (JCE-313): POST /api/views with the company id only. The Worker keeps day, company
 * and reader segment (a profile's segment, or guest) as a count — no e-mail, IP or session is
 * stored. Best-effort: a failed beacon changes nothing the reader sees. Renders nothing.
 */
export function RecordView({ companyId }: { companyId: string }) {
  useEffect(() => {
    recordView(companyId);
    void fetch("/api/views", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ companyId }),
      keepalive: true,
    }).catch(() => {
      // The count is a signal, not a ledger; the page does not wait on it.
    });
  }, [companyId]);
  return null;
}
