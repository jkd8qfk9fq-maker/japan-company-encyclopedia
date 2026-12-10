import type { ReactNode } from "react";
import styles from "./page-annotations.module.css";

/**
 * Page annotations consolidated at the very bottom of the page (operator
 * instruction 2026-12-08: システム全体で注釈を一番下にまとめてユーザーは
 * 基本見えないところに配置). Source lines, target-period notes, formula
 * definitions and image captions do not sit inside the body or beside the
 * figures they belong to; each page collects them here, grouped under the
 * name of the section they belong to, so the body stays data-first and the
 * verification trail is still on the page, out of the normal reading path.
 *
 * This is the shared building block for that policy: a page builds an
 * AnnotationGroup[] while it renders its sections (one group per section,
 * notes in reading order) and renders <PageAnnotations> once, after all
 * body content. Groups with no notes are dropped; a page with no notes at
 * all renders nothing. Detailed explanations that a reader may want while
 * reading stay where they are (e.g. tap-to-open disclosures) — this block
 * is for annotations, not explanations.
 */
/**
 * Where a section's annotations are drawn. "inline" (the default) keeps them
 * inside the section, as before the consolidation; "collected" hides them
 * there because the page renders the same notes once, at the very bottom,
 * through <PageAnnotations> — the section's builder function supplies them.
 * The wording is the same either way; only the placement moves.
 */
export type AnnotationPlacement = "inline" | "collected";

export type AnnotationGroup = {
  /** Anchor id for the group, e.g. "annotations-human-capital". */
  id: string;
  /** Name of the section the notes belong to, shown as the group heading. */
  title: ReactNode;
  /** The notes themselves, in the order they would have appeared. */
  notes: ReactNode[];
};

export function PageAnnotations({
  groups,
  title,
  titleText = "注釈・出典",
}: {
  groups: AnnotationGroup[];
  title?: ReactNode;
  titleText?: string;
}) {
  const visible = groups.filter((group) => group.notes.length > 0);
  if (visible.length === 0) return null;
  return (
    <section className={styles.annotations} aria-label={titleText}>
      <h2 className={styles.title}>{title ?? titleText}</h2>
      {visible.map((group) => (
        <div key={group.id} id={group.id} className={styles.group}>
          <h3 className={styles.groupTitle}>{group.title}</h3>
          <ul className={styles.notes}>
            {group.notes.map((note, index) => (
              <li key={index} className={styles.note}>
                {note}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
