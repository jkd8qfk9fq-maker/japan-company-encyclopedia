import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { companies } from "@/data/companies";
import { features } from "@/data/features";
import { indicators } from "@/data/indicators";
import industryIndicatorsData from "@/data/industry-indicators.json";
import { industries } from "@/data/industries";
import { terms } from "@/data/terms";
import { filingTopics } from "@/lib/filing-topics";
import { extractReferences, findMalformedMarkup } from "@/lib/rich-text";
import type { Business, Company } from "@/types/company";
import { INDUSTRY_IDS, RELATIONSHIP_KINDS } from "@/types/company";
import { checkCompany, checkIndustry, checkTerm } from "@/lib/content/integrity";
import { approvalSchema, industryIndicatorsSchema, parseContent, revisionSchema } from "@/lib/content/schemas";
import type { Revision } from "@/types/revision";
import type { Source } from "@/types/source";

/**
 * The data integrity suite: the executable form of CLAUDE.md invariants 1, 2,
 * 4 and 6. It runs over the PUBLISHED registries — whatever a reader can see.
 *
 * Do not relax a check to make data pass. If a check is genuinely wrong,
 * change it in its own commit with the reason.
 */

const KEBAB = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const companyIds = new Set(companies.map((c) => c.id));
const industryIds = new Set<string>(INDUSTRY_IDS);
const termIds = new Set(terms.map((t) => t.id));
const featureIds = new Set(features.map((f) => f.id));

const revisionDir = join(process.cwd(), "src/data/revisions");
const revisions: Revision[] = readdirSync(revisionDir)
  .filter((f) => f.endsWith(".json"))
  .map((file) => {
    const revision = parseContent(revisionSchema, JSON.parse(readFileSync(join(revisionDir, file), "utf8")), file) as Revision;
    expect(`${revision.id}.json`, "revision file name must equal its id").toBe(file);
    return revision;
  });

function flattenBusinesses(list: Business[]): Business[] {
  return list.flatMap((b) => [b, ...flattenBusinesses(b.children ?? [])]);
}

function expectSourcesWellFormed(sources: Source[], owner: string) {
  const ids = sources.map((s) => s.id);
  expect(new Set(ids).size, `${owner}: duplicate source ids`).toBe(ids.length);
  for (const s of sources) {
    expect(s.id, `${owner}: source id`).toMatch(KEBAB);
    expect(s.url, `${owner}/${s.id}: url`).toMatch(/^https:\/\//);
    expect(s.accessedAt, `${owner}/${s.id}: accessedAt`).toMatch(ISO_DATE);
    if (s.publishedAt) expect(s.publishedAt, `${owner}/${s.id}: publishedAt`).toMatch(ISO_DATE);
    expect(s.title.trim().length, `${owner}/${s.id}: title`).toBeGreaterThan(0);
    expect(s.publisher.trim().length, `${owner}/${s.id}: publisher`).toBeGreaterThan(0);
  }
}

function expectSourced(sourceIds: string[], sources: Source[], where: string) {
  expect(sourceIds.length, `${where}: a factual section must cite at least one source`).toBeGreaterThan(0);
  const known = new Set(sources.map((s) => s.id));
  for (const id of sourceIds) expect(known.has(id), `${where}: unknown source "${id}"`).toBe(true);
}

function expectRichTextValid(text: string, where: string) {
  expect(findMalformedMarkup(text), `${where}: malformed [[...]] markup`).toEqual([]);
  for (const ref of extractReferences(text)) {
    const exists =
      ref.kind === "company"
        ? companyIds.has(ref.id)
        : ref.kind === "industry"
          ? industryIds.has(ref.id)
          : ref.kind === "term"
            ? termIds.has(ref.id)
            : featureIds.has(ref.id);
    expect(exists, `${where}: ${ref.kind} "${ref.id}" does not exist`).toBe(true);
  }
}

/** Every rich-text string on a company, with a path for error messages. */
function companyTexts(c: Company): [string, string][] {
  return [
    ...(c.description ? [[`${c.id}.description`, c.description] as [string, string]] : []),
    ...flattenBusinesses(c.businesses).map((b): [string, string] => [`${c.id}.businesses.${b.id}`, b.description]),
    ...(c.businessModel
      ? [
          [`${c.id}.businessModel`, c.businessModel.description] as [string, string],
          ...c.businessModel.flow.map((s): [string, string] => [`${c.id}.businessModel.flow.${s.kind}`, s.description]),
        ]
      : []),
    ...c.history.flatMap((h): [string, string][] => [
      [`${c.id}.history.${h.year}.description`, h.description],
      [`${c.id}.history.${h.year}.significance`, h.significance],
    ]),
  ];
}

// The official-website links (JCE-055) cite a 有報 by source id. A job that moves an entry to a newer filing and drops
// the old source leaves the link citing nothing — 21 did on 2026-11-19 — so the suite every workflow is gated on checks
// it, not only tests/strategy-and-websites.test.ts, which those jobs do not run.
describe("official websites", () => {
  const sites = (JSON.parse(readFileSync(join(process.cwd(), "src/data/websites.json"), "utf8")) as { companies: Record<string, { sourceId: string }> }).companies;
  const byId = new Map(companies.map((c) => [c.id, c]));
  it("cite a source the company still has", () => {
    const broken = Object.entries(sites)
      .filter(([id, w]) => !byId.get(id)?.sources.some((s) => s.id === w.sourceId))
      .map(([id, w]) => `${id}: ${w.sourceId}`);
    expect(broken).toEqual([]);
  });
});

describe("registries", () => {
  it("has unique, kebab-case ids everywhere", () => {
    for (const [name, items] of [
      ["companies", companies],
      ["industries", industries],
      ["terms", terms],
      ["features", features],
    ] as const) {
      const ids = items.map((i) => i.id);
      expect(new Set(ids).size, `${name}: duplicate ids`).toBe(ids.length);
      for (const id of ids) expect(id, `${name}: id`).toMatch(KEBAB);
    }
  });

  it.each([
    ["companies", companies],
    ["industries", industries],
    ["terms", terms],
  ] as const)("registers every %s JSON file, each named after its id", (dir, items) => {
    // A data file that is not registered is invisible to readers. An edit saved
    // to an unregistered file would look done and publish nothing.
    const files = readdirSync(join(process.cwd(), "src/data", dir))
      .filter((f) => f.endsWith(".json"))
      .map((f) => f.replace(/\.json$/, ""));
    for (const file of files) expect(file, "data file name").toMatch(KEBAB);
    expect([...files].sort()).toEqual(items.map((i) => i.id).sort());
  });
});

describe("identity codes (JCE-093)", () => {
  // An EDINET code names one filer and a corporate number names one corporation. Two
  // entries carrying the same one would make the pipeline join filings to the wrong
  // company, so uniqueness is part of the guarantee, not a nicety.
  it("never gives two companies the same EDINET code", () => {
    const seen = new Map<string, string>();
    const duplicates: string[] = [];
    for (const c of companies) {
      if (!c.edinetCode) continue;
      const first = seen.get(c.edinetCode);
      if (first) duplicates.push(`${c.edinetCode}: ${first}, ${c.id}`);
      else seen.set(c.edinetCode, c.id);
    }
    expect(duplicates).toEqual([]);
  });

  it("never gives two companies the same corporate number", () => {
    const seen = new Map<string, string>();
    const duplicates: string[] = [];
    for (const c of companies) {
      if (!c.corporateNumber) continue;
      const first = seen.get(c.corporateNumber);
      if (first) duplicates.push(`${c.corporateNumber}: ${first}, ${c.id}`);
      else seen.set(c.corporateNumber, c.id);
    }
    expect(duplicates).toEqual([]);
  });
});

describe.each(companies.map((c) => [c.id, c] as const))("company %s", (_, company) => {
  it("has well-formed identity fields", () => {
    expect(company.code).toMatch(/^[0-9][0-9A-Z]{3}$/);
    // JCE-093: the EDINET code and corporate number are optional — a filer the official
    // code list does not carry as listed has neither — but when present they are exact.
    if (company.edinetCode !== undefined) expect(company.edinetCode).toMatch(/^E[0-9]{5}$/);
    if (company.corporateNumber !== undefined) expect(company.corporateNumber).toMatch(/^[0-9]{13}$/);
    expect(company.name.trim()).not.toBe("");
    expect(company.officialName.trim()).not.toBe("");
    expect(company.listings.length).toBeGreaterThan(0);
    expect(company.updatedAt).toMatch(ISO_DATE);
  });

  it("keeps the one-sentence description short enough to read in three seconds", () => {
    // Not a style preference: the description is the 3-second KPI in data form.
    // A figures-only entry has no description at all, which checkCompany is what
    // ties to that status; here there is simply nothing to measure.
    if (company.description === null) {
      expect(company.status.state).toBe("figures-only");
      return;
    }
    expect(company.description.length).toBeLessThanOrEqual(90);
    expect(company.description.split("。").filter(Boolean).length).toBeLessThanOrEqual(1);
  });

  it("has well-formed sources", () => {
    expect(company.sources.length).toBeGreaterThan(0);
    expectSourcesWellFormed(company.sources, company.id);
  });

  it("cites a source for every business, and business ids are unique kebab-case", () => {
    const all = flattenBusinesses(company.businesses);
    const ids = all.map((b) => b.id);
    expect(new Set(ids).size, "duplicate business ids").toBe(ids.length);
    for (const b of all) {
      expect(b.id).toMatch(KEBAB);
      expectSourced(b.sourceIds, company.sources, `${company.id}.businesses.${b.id}`);
    }
  });

  it("has a complete five-step business model, if it has one", () => {
    const model = company.businessModel;
    if (!model) return;
    expect(model.flow.map((s) => s.kind)).toEqual(["company", "offering", "customer", "revenue", "profit"]);
    expectSourced(model.sourceIds, company.sources, `${company.id}.businessModel`);
    for (const half of company.interimFinancials ?? []) expectSourced(half.sourceIds, company.sources, `${company.id}.interimFinancials.${half.periodEnd}`);
    const halves = (company.interimFinancials ?? []).map((h) => `${h.period}:${h.periodEnd}`);
    expect(new Set(halves).size, `${company.id}: an interim period appears twice`).toBe(halves.length);
    // Q1/Q3 (JCE-049): sourced, once each, and always attributed to EDINET DB — the one non-EDINET figure source.
    for (const q of company.quarterlyEarnings ?? []) {
      expectSourced(q.sourceIds, company.sources, `${company.id}.quarterlyEarnings.${q.fiscalYearEnd}.Q${q.quarter}`);
      for (const id of q.sourceIds) expect(company.sources.find((x) => x.id === id)?.publisher ?? "", `${company.id}.quarterlyEarnings: EDINET DB attribution`).toContain("EDINET DB");
    }
    const quarters = (company.quarterlyEarnings ?? []).map((q) => `${q.fiscalYearEnd}:${q.quarter}`);
    expect(new Set(quarters).size, `${company.id}: a quarter appears twice`).toBe(quarters.length);
  });

  it("has sourced, ordered, non-duplicated financial years in JPY", () => {
    const periods = company.financials.map((f) => f.periodEnd);
    expect(new Set(periods).size, "duplicate fiscal years").toBe(periods.length);
    for (const f of company.financials) {
      expect(f.periodEnd).toMatch(ISO_DATE);
      expect(f.currency).toBe("JPY");
      expect(f.revenueLabel.trim()).not.toBe("");
      expect(f.netIncomeLabel.trim()).not.toBe("");
      if (f.revenue !== null) expect(Number.isSafeInteger(f.revenue), `${f.fiscalYear} revenue`).toBe(true);
      if (f.netIncome !== null) expect(Number.isSafeInteger(f.netIncome), `${f.fiscalYear} netIncome`).toBe(true);
      // Filings print 百万円; a value that is not a whole number of millions was mis-converted.
      // Math.abs: a loss gives -0, which toBe (Object.is) does not equal to 0.
      // 千円 granularity: smaller filers print their five-year table in 千円 and
      // are exact to it. See the same rule in src/lib/content/integrity.ts.
      if (f.revenue !== null) expect(Math.abs(f.revenue % 1_000), `${f.fiscalYear} revenue unit`).toBe(0);
      if (f.netIncome !== null) expect(Math.abs(f.netIncome % 1_000), `${f.fiscalYear} netIncome unit`).toBe(0);
      expectSourced(f.sourceIds, company.sources, `${company.id}.financials.${f.fiscalYear}`);
      // Invariant 3 (JCE-030): Wikipedia may supplement the prose, but the figures rest on the filing only.
      for (const id of f.sourceIds) expect(company.sources.find((s) => s.id === id)?.url ?? "", `${company.id}.financials.${f.fiscalYear}: Wikipedia`).not.toMatch(/wikipedia\.org/i);
    }
  });

  it("states the revenue scope on every year or on none", () => {
    // A scope on some years only would draw a break against "undefined", which says nothing.
    const withBasis = company.financials.filter((f) => f.revenueBasis !== undefined).length;
    expect([0, company.financials.length]).toContain(withBasis);
    // Without the net-income scope, a reader cannot tell whether the two columns are comparable.
    const withNetIncomeBasis = company.financials.filter((f) => f.netIncomeBasis !== undefined).length;
    expect(withNetIncomeBasis, "netIncomeBasis must accompany revenueBasis on every year").toBe(withBasis);
  });

  it("marks an entry with a missing figure as needs-attention", () => {
    // Invariant 1: a null is an explicit, reviewed absence — and it must be visible in admin.
    const hasNull = company.financials.some((f) => f.revenue === null || f.netIncome === null);
    if (hasNull) expect(company.status.state).toBe("needs-attention");
  });

  it("cites a source for every history event", () => {
    for (const h of company.history) {
      expect(Number.isInteger(h.year)).toBe(true);
      expect(h.significance.trim(), `${h.year}: significance is the point of the row`).not.toBe("");
      expectSourced(h.sourceIds, company.sources, `${company.id}.history.${h.year}`);
    }
  });

  it("uses known industries with exactly one primary", () => {
    // A figures-only entry carries no industry: classifying a company is a
    // judgement nobody has made for it yet, and guessing one would put it on an
    // industry page under a claim the entry itself does not make.
    if (company.status.state === "figures-only") {
      expect(company.industries).toEqual([]);
      return;
    }
    expect(company.industries.length).toBeGreaterThan(0);
    for (const ref of company.industries) expect(industryIds.has(ref.industryId)).toBe(true);
    expect(company.industries.filter((r) => r.primary)).toHaveLength(1);
  });

  it("relates only to published companies, with a sourced reason", () => {
    for (const r of company.relatedCompanies) {
      expect(r.companyId, "a company cannot relate to itself").not.toBe(company.id);
      expect(companyIds.has(r.companyId), `related company "${r.companyId}" is not published`).toBe(true);
      expect(RELATIONSHIP_KINDS).toContain(r.relationship);
      expect(r.description.trim()).not.toBe("");
      expectSourced(r.sourceIds, company.sources, `${company.id}.related.${r.companyId}`);
    }
  });

  it("has valid rich-text references", () => {
    for (const [where, text] of companyTexts(company)) expectRichTextValid(text, where);
  });

  it("has a revision history", () => {
    expect(revisions.filter((r) => r.targetType === "company" && r.targetId === company.id).length).toBeGreaterThan(0);
  });

  it("never mentions investment metrics (invariant 4)", () => {
    const text = JSON.stringify(company);
    for (const banned of [
      "株価", "PER", "PBR", "ROE", "ROA", "EPS", "配当利回り", "目標株価", "買い推奨", "売り推奨",
      // Rows printed beside revenue and net income in 主要な経営指標等の推移 (review P3-7).
      "自己資本利益率", "時価総額", "配当性向", "1株当たり", "１株当たり",
    ]) {
      // Word boundary for the Latin acronyms, matching the rule in
      // src/lib/content/integrity.ts. A plain substring test rejected
      // 「ANA SUPER VALUEセール」 because SU-PER- contains PER, and a researcher
      // dropped a brand name the filing prints. Japanese terms have no boundary
      // to anchor to and stay substring matches.
      const hit = /^[A-Za-z]+$/.test(banned)
        ? new RegExp(`(^|[^A-Za-z])${banned}([^A-Za-z]|$)`).test(text)
        : text.includes(banned);
      expect(hit, `contains "${banned}"`).toBe(false);
    }
  });
});

describe.each(industries.map((i) => [i.id, i] as const))("industry %s", (_, industry) => {
  it("is sourced and places only companies that point back at it", () => {
    expectSourcesWellFormed(industry.sources, industry.id);
    expectSourced(industry.sourceIds, industry.sources, `${industry.id}.description`);
    expectRichTextValid(industry.description, `${industry.id}.description`);
    for (const category of industry.categories) {
      expect(category.id).toMatch(KEBAB);
      expectRichTextValid(category.description, `${industry.id}.${category.id}.description`);
      if (category.role === "input") expect(industry.structure, "input categories only exist beside a chain").toBe("chain");
      expectSourced(category.sourceIds, industry.sources, `${industry.id}.${category.id}`);
      // A stage that places no company renders as an empty frame and reads as missing data
      // (operator report, 2026-11-29). Fill it from the registered data or leave the stage out.
      expect(category.companyIds.length, `${industry.id}.${category.id} places no companies`).toBeGreaterThan(0);
      for (const companyId of category.companyIds) {
        const company = companies.find((c) => c.id === companyId);
        expect(company, `${industry.id}.${category.id}: "${companyId}" is not published`).toBeDefined();
        // Company → Industry and Industry → Company must agree.
        expect(
          company!.industries.some((r) => r.industryId === industry.id),
          `${companyId} is placed in ${industry.id} but does not list it`,
        ).toBe(true);
      }
    }
  });
});

describe.each(terms.map((t) => [t.id, t] as const))("term %s", (_, term) => {
  it("is short, sourced and links only to existing terms", () => {
    expect(term.description.length, "inline definitions must stay short").toBeLessThanOrEqual(160);
    expect(term.sources.length).toBeGreaterThan(0);
    expectSourcesWellFormed(term.sources, term.id);
    for (const id of term.relatedTermIds ?? []) expect(termIds.has(id), `unknown related term ${id}`).toBe(true);
  });
});

describe.each(features.map((f) => [f.id, f] as const))("feature %s", (_, feature) => {
  it("links only to things that exist and cites its sources", () => {
    expectSourcesWellFormed(feature.sources, feature.id);
    for (const id of feature.relatedCompanies) expect(companyIds.has(id), `company ${id}`).toBe(true);
    for (const id of feature.relatedIndustries) expect(industryIds.has(id), `industry ${id}`).toBe(true);
    for (const id of feature.relatedTerms) expect(termIds.has(id), `term ${id}`).toBe(true);
    for (const block of feature.body) {
      if (block.type === "paragraph" || block.type === "quote") {
        expectRichTextValid(block.text, `${feature.id}.body`);
        for (const id of block.sourceIds ?? []) {
          expect(feature.sources.some((s) => s.id === id), `${feature.id}: unknown source ${id}`).toBe(true);
        }
      }
      if (block.type === "company-callout") expect(companyIds.has(block.companyId)).toBe(true);
    }
  });
});

describe("revisions", () => {
  it("point only at content that exists", () => {
    const exists = { company: companyIds, industry: new Set<string>(industries.map((i) => i.id)), term: termIds, feature: featureIds };
    for (const r of revisions) expect(exists[r.targetType].has(r.targetId), `${r.id} → ${r.targetType} ${r.targetId}`).toBe(true);
  });

  it("exist for every industry and term too", () => {
    for (const i of industries) expect(revisions.some((r) => r.targetType === "industry" && r.targetId === i.id), i.id).toBe(true);
    for (const t of terms) expect(revisions.some((r) => r.targetType === "term" && r.targetId === t.id), t.id).toBe(true);
  });

  it("have unique ids", () => {
    expect(new Set(revisions.map((r) => r.id)).size).toBe(revisions.length);
  });

  it("correct only an earlier revision of the same content, and say what the record should read", () => {
    const byId = new Map(revisions.map((r) => [r.id, r]));
    for (const r of revisions.filter((x) => x.corrects)) {
      const target = byId.get(r.corrects!);
      expect(target, `${r.id} corrects ${r.corrects}`).toBeDefined();
      expect([target!.targetType, target!.targetId], r.id).toEqual([r.targetType, r.targetId]);
      expect(target!.changedAt <= r.changedAt, `${r.id} is later than what it corrects`).toBe(true);
      const after = (r.after ?? {}) as { approval?: unknown };
      if (after.approval !== undefined) expect(approvalSchema.safeParse(after.approval).success, r.id).toBe(true);
    }
  });
});

describe("indicators (JCE-078)", () => {
  it("have unique ids and a real history behind every snapshot", () => {
    expect(new Set(indicators.map((i) => i.id)).size).toBe(indicators.length);
    for (const indicator of indicators) {
      // Ten years of monthly or quarterly observations, as the data book holds them.
      expect(indicator.observations.length, indicator.id).toBeGreaterThanOrEqual(24);
    }
  });

  it("hold observations in strictly ascending, unduplicated date order", () => {
    for (const indicator of indicators) {
      const dates = indicator.observations.map((o) => o.date);
      expect(new Set(dates).size, indicator.id).toBe(dates.length);
      expect([...dates].sort(), indicator.id).toEqual(dates);
      // The snapshot was taken no earlier than its latest observation.
      expect(indicator.updatedAt >= dates.at(-1)!, indicator.id).toBe(true);
      for (const o of indicator.observations) expect(Number.isFinite(o.value), `${indicator.id} ${o.date}`).toBe(true);
    }
  });

  it("map industries only to indicators that exist, at most once per pair", () => {
    const parsed = industryIndicatorsSchema.parse(industryIndicatorsData);
    const ids = new Set(indicators.map((i) => i.id));
    const pairs = new Set<string>();
    for (const link of parsed.links) {
      expect(ids.has(link.indicatorId), `${link.industryId} → ${link.indicatorId}`).toBe(true);
      const pair = `${link.industryId}:${link.indicatorId}`;
      expect(pairs.has(pair), pair).toBe(false);
      pairs.add(pair);
      // A mapping note explains the structure of the link; it never asserts causality.
      expect(link.note, pair).not.toMatch(/上がれば|下がれば|押し上げ|押し下げ/);
      // What it rests on (JCE-468): a topic the filings are counted for, about the same thing as the indicator.
      const { basis } = link;
      if (basis.kind === "filing-risk") expect(filingTopics.topics.find((t) => t.id === basis.topic)?.indicators, pair).toContain(link.indicatorId);
    }
  });
});

describe("shared integrity rules (the ones the local editor enforces on save)", () => {
  const context = { companyIds, termIds, featureIds };

  it.each(companies.map((c) => [c.id, c] as const))("company %s passes", (_, company) => {
    expect(checkCompany(company, context)).toEqual([]);
  });

  it.each(industries.map((i) => [i.id, i] as const))("industry %s passes", (_, industry) => {
    expect(checkIndustry(industry, { ...context, companies })).toEqual([]);
  });

  it.each(terms.map((t) => [t.id, t] as const))("term %s passes", (_, term) => {
    expect(checkTerm(term, context)).toEqual([]);
  });
});
