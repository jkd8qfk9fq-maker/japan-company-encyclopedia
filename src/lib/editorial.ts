/**
 * The editor responsible for the editorial layer (JCE-297/JCE-299): named on /about with the
 * editorial structure, and shown as the byline on every feature and article. One constant so the
 * byline, the structured data and /about can never name different people.
 */
export const EDITOR = {
  nameJa: "杉本玲於",
  nameEn: "LEO SUGIMOTO",
  roleJa: "編集責任者",
  roleEn: "Editor in charge",
} as const;

import { siteUrl } from "@/lib/site";

/** Article structured data for a feature or article (JCE-299): same editor and dates as the byline. */
export function articleJsonLd(piece: {
  title: string;
  description?: string;
  path: string;
  publishedAt: string;
  updatedAt: string;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: piece.title,
    ...(piece.description ? { description: piece.description } : {}),
    author: { "@type": "Person", name: EDITOR.nameJa, alternateName: EDITOR.nameEn },
    editor: { "@type": "Person", name: EDITOR.nameJa, alternateName: EDITOR.nameEn },
    datePublished: piece.publishedAt,
    dateModified: piece.updatedAt,
    mainEntityOfPage: siteUrl(piece.path),
    url: siteUrl(piece.path),
  };
}
