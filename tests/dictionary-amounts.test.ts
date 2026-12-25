import { describe, expect, it } from "vitest";
import { figureEn } from "@/lib/figure-en";
import * as dictionary from "@/lib/ui-dictionary-en";

/** JCE-390: 「10億円」 stood in English as "¥10 billion" — ten times the amount. */
describe("amounts in the English dictionary", () => {
  const JA: Record<string, number> = { 千: 1e3, 万: 1e4, 百万: 1e6, 千万: 1e7, 億: 1e8, 兆: 1e12 };
  const EN: Record<string, number> = { thousand: 1e3, million: 1e6, billion: 1e9, trillion: 1e12 };
  const number = (s: string) => Number(s.replaceAll(",", ""));
  const entries = Object.values(dictionary).filter((v) => typeof v === "object" && v !== null).flatMap((v) => Object.entries(v as Record<string, unknown>)).filter((e): e is [string, string] => typeof e[1] === "string");

  it("are the same amounts as the Japanese", () => {
    const wrong = entries.flatMap(([ja, en]) => {
      const printed = [
        ...[...en.matchAll(/([\d,.]*\d)(?: (thousand|million|billion|trillion))?/g)].map((m) => number(m[1]) * (EN[m[2]] ?? 1)),
        ...[...en.matchAll(/\b(Thousand|Million|Billion|Trillion)s of/g)].map((m) => EN[m[1].toLowerCase()]),
      ];
      return [...ja.matchAll(/([\d,.]+)(百万|千万|千|万|億|兆)(?=円|ドル|人|〜)/g)]
        .map((m) => number(m[1]) * JA[m[2]])
        .filter((v) => !printed.some((p) => Math.abs(p - v) <= v * 1e-6))
        .map(() => `${ja} → ${en}`);
    });
    expect(entries.length).toBeGreaterThan(100);
    expect(wrong).toEqual([]);
  });

  it("name a calendar quarter by its months", () => {
    expect(figureEn("2026年7〜9月期")).toBe("Jul–Sep 2026");
  });
});
