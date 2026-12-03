import type { StaticImageData } from "next/image";
import finance from "./industries/finance.jpg";
import hubFactory from "./industries/hub-factory.jpg";
import realEstate from "./industries/real-estate.jpg";
import stageDesign from "./industries/stage-design.jpg";
import chemicals from "./industries/chemicals.jpg";

/**
 * Photographs for the articles hub (JCE-180). Like the features (JCE-113), the hub reuses the industry
 * pages' own vetted photographs (src/assets/industries, provenance in its SOURCES.md) rather than
 * fetching anew — including the three features the features' own map does not cover. A picture shows
 * the kind of scene a piece is about, never a company, product or brand, and carries no claim.
 */
export const ARTICLE_IMAGES: Record<string, StaticImageData> = {
  "weekly-earnings-2026-11-23": realEstate,
  "indicators-digest-2026-11": finance,
  "capital-investment-and-depreciation": hubFactory,
  "research-and-development-intensity": chemicals,
  "five-year-employee-growth": stageDesign,
};
