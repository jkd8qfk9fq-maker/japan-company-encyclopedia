import type { StaticImageData } from "next/image";
import tileFinance from "./tile-finance.jpg";
import tileIt from "./tile-it.jpg";
import tileManufacturing from "./tile-manufacturing.jpg";
import tileDistribution from "./tile-distribution.jpg";
import tileInfrastructure from "./tile-infrastructure.jpg";
import tileLife from "./tile-life.jpg";
import tileMedical from "./tile-medical.jpg";
import tileEntertainment from "./tile-entertainment.jpg";

/**
 * The home gateway's parent-tile illustrations, generated with Gemini on the operator's Plus account
 * (2026-12-06; provenance in SOURCES.md beside them). Keyed by the parent ids in src/lib/home-gateway.ts.
 */
export const PARENT_TILE_IMAGES: Record<string, StaticImageData> = {
  finance: tileFinance,
  it: tileIt,
  manufacturing: tileManufacturing,
  distribution: tileDistribution,
  infrastructure: tileInfrastructure,
  life: tileLife,
  medical: tileMedical,
  entertainment: tileEntertainment,
};
