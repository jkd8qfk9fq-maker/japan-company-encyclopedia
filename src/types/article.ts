/**
 * An article (JCE-180): a dated reading piece in the articles hub, built — never stored — from the
 * encyclopedia's own data, like the features (JCE-074). Every figure in a block is computed by
 * `src/lib/article-articles.ts` from printed figures, the digest's filing events or the indicators'
 * published values; prose templates carry no figure that code did not put there.
 */
export type ArticleKind =
  | "weekly-earnings"
  | "trend"
  | "season-review"
  | "industry-moves"
  | "indicators-digest"
  | "next-week-filings";

export type ArticleBlock =
  /** A section heading in the mockup's two-tier form: an English word in capitals, the Japanese beside it. */
  | { type: "heading"; en: string; jp: string }
  | { type: "paragraph"; text: string }
  /** The mockup's stat band: big computed numbers over small captions. Counts are 計算値 and say so. */
  | { type: "stats"; stats: { value: string; caption: string }[] }
  /** A table whose rows code built from the data; `label` links when `href` is set. */
  | { type: "table"; columns: string[]; rows: { label: string; href?: string; cells: string[] }[]; note?: string; /** Folded behind this line: a list to check the counts against, not to read through. */ folded?: string }
  | { type: "list"; items: { text: string; href?: string }[] }
  /**
   * A column chart (JCE-183): one bar per category, its segments stacked in array order. Every value is
   * the same count the neighbouring table prints; `legend` names the segment kinds in stack order.
   */
  | { type: "bar-chart"; bars: { label: string; segments: { label: string; value: number }[] }[]; legend?: string[]; note?: string }
  /** A horizontal bar chart (JCE-183): one row per category, `valueText` the value as the article prints it. */
  | { type: "row-chart"; rows: { label: string; href?: string; value: number; valueText: string }[]; note?: string }
  /**
   * One time series as a line (JCE-183): the publisher's own observations in date order, never resampled
   * or filled. `valueText` is each point as the article prints it; the note carries the window and source.
   */
  | { type: "line-chart"; title: string; href?: string; unit: string; points: { label: string; value: number; valueText: string }[]; note?: string };

/** Where an article sends its reader next: a feature, another article, or a standing page of the site. */
export type ArticleReadNext =
  | { type: "feature"; id: string }
  | { type: "article"; id: string }
  | { type: "page"; href: string; title: string; tags: string; kindLabel: string };

export type Article = {
  /** kebab-case slug, also the route segment. */
  id: string;
  kind: ArticleKind;
  /** The Japanese kind label shown on the card and above the title （週次・月次・特集 …). */
  kindLabel: string;
  /** English tags in the mockup's form, comma-separated on the card ("Weekly Earnings, Digest"). */
  tags: string;
  title: string;
  /** The lead paragraph under the title, and the card's summary line. */
  lead: string;
  /** YYYY-MM-DD */
  publishedAt: string;
  /** YYYY-MM-DD of the last revision to the body or its charts (JCE-299); never freshened by display alone. */
  updatedAt: string;
  blocks: ArticleBlock[];
  /** The 出典と数え方 note: where every figure came from and which numbers are 計算値. */
  sourceNote: string;
  readNext: ArticleReadNext[];
};
