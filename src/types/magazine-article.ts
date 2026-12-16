import type { StaticImageData } from "next/image";
import type { FeatureScope } from "./feature";

/**
 * The one shape every reading piece is dressed from (operator instruction, 2026-12-09: 特集と
 * 今後の記事デザインは VOGUE デザインを採用し、記事のテンプレートを作成する). Features
 * (src/lib/feature-articles.ts) and articles (src/lib/article-articles.ts) keep their own data
 * types — their bodies differ — but both resolve into this header model, and
 * src/components/magazine/magazine-article.tsx renders it in the VOGUE JAPAN article design
 * language first adopted for articles in JCE-182. A new piece is new data in one of the two
 * builders; the design, the share button and the closing sections come from the template.
 */

/** One headline figure in the ruled stat band under the hero. Computed like the tables, never typed. */
export type MagazineStat = {
  value: string;
  caption: string;
};

export type MagazineArticleData = {
  /** kebab-case slug, also the route segment under /features or /articles. */
  id: string;
  /** The piece's own kind, shown in the meta line （特集 / 週次 / 月次 …). */
  kindLabel: string;
  /** The English eyebrow above the headline ("Feature, Salary" / "Weekly Earnings, Digest"). */
  eyebrow: string;
  title: string;
  /** The lead under the headline — a feature's subtitle, an article's lead. Also the share text. */
  lead?: string;
  /** YYYY-MM-DD */
  publishedAt: string;
  /** YYYY-MM-DD of the last substantive revision (JCE-299), shown beside the editor's name. */
  updatedAt: string;
  /**
   * 対象期・対象（母数）・出典の最小1行 (JCE-237). Features always carry it; an article whose
   * figures have a period and a coverage states them here too, and one without omits it rather
   * than labelling anything undisclosed.
   */
  scope?: FeatureScope;
  /** Headline figures for the stat band. A feature's keyFigures; articles carry stats as body blocks. */
  stats?: MagazineStat[];
  /** The 出典と数え方 credit at the foot of the body, where the piece states it in one note. */
  sourceNote?: string;
  /**
   * The piece's own photograph (operator instruction, 2026-12-09: 画像は毎回違うものを使って
   * 欲しい). Every piece carries a different one — features by fixed assignment, recurring
   * articles from a separate pool by id, both in src/assets/magazine — and the same image is
   * also the page's og:image, so a shared link shows this piece's picture. `credit` is the
   * small line under the hero where the licence asks for one; Pexels photographs need none
   * and their provenance sits in src/assets/magazine/SOURCES.md instead.
   */
  image?: { src: StaticImageData | string; alt: string; credit?: string };
};
