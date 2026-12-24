import { useCallback, useEffect, useState } from "react";
import { useLocalStore } from "@/hooks/use-local-store";
import { figureEn } from "@/lib/figure-en";
import type { NamesEn } from "@/lib/names-en";
import { settingsStore } from "@/lib/storage/stores";

/**
 * The reader's language for a tool drawn entirely in the browser (JCE-355). Its options, placeholders and aria-labels
 * are plain strings, where <T>'s two spans cannot go, and nothing of it is in the static HTML, so choosing the string
 * here costs no crawler or first paint anything. The names file is downloaded only in English; until it arrives, or if
 * it fails, a name is shown as filed.
 */
export function useEnglish() {
  const en = useLocalStore(settingsStore).language === "en";
  const [names, setNames] = useState<NamesEn | null>(null);
  useEffect(() => {
    if (!en || names) return;
    fetch("/names-en.json")
      .then((r) => (r.ok ? (r.json() as Promise<NamesEn>) : null))
      .then(setNames, () => undefined);
  }, [en, names]);
  // Stable across renders: the network map rebuilds its graph, and its canvas listeners, when these change.
  const company = useCallback((id: string, name: string) => (en && names?.companies[id]) || name, [en, names]);
  const label = useCallback((ja: string) => (en && names?.labels[ja]) || ja, [en, names]);
  return {
    en,
    /** Interface text. */
    t: (ja: string, english: string) => (en ? english : ja),
    /** A figure or period in the printed Japanese notation. */
    f: (text: string) => (en ? figureEn(text) : text),
    company,
    label,
  };
}
