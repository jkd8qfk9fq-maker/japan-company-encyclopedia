import { z } from "zod";
import data from "@/data/filing-topics.json";
import { INDUSTRY_IDS, type IndustryId } from "@/types/company";
import { parseContent } from "@/lib/content/schemas";

/** Who writes about an economic topic in 事業等のリスク (JCE-397): counts made by scripts/filing-text/topics.mjs. */
const counts = z.partialRecord(z.enum(INDUSTRY_IDS), z.number().int().positive());
const schema = z.object({
  companies: z.number().int().positive(),
  /** Companies whose report could be compared with the one a year earlier (JCE-401). */
  compared: z.number().int().nonnegative(),
  periods: z.object({ from: z.string(), to: z.string() }),
  base: counts,
  topics: z.array(z.object({ id: z.string(), term: z.string().min(1), indicators: z.array(z.string()), companies: counts, added: z.array(z.string()), dropped: z.array(z.string()) })).min(1),
});

export const filingTopics = parseContent(schema, data, "src/data/filing-topics.json");

/** English of the words counted; the word searched stays Japanese, because the filings are. */
export const TOPIC_EN: Record<string, string> = {
  "exchange-rate": "Exchange rates", "raw-materials": "Raw materials", "crude-oil": "Crude oil", metals: "Steel", "interest-rates": "Interest rates",
  "labour-costs": "Labour costs", "labour-shortage": "Labour shortage", "logistics-costs": "Logistics costs", tariffs: "Tariffs", semiconductors: "Semiconductors",
  "consumer-spending": "Consumer spending", "public-works": "Public works spending", "housing-starts": "Housing starts", inbound: "Inbound tourism", china: "China",
};

export type TopicShare = { industryId: IndustryId; mentions: number; companies: number };

/** Industries by the share of their companies that mention the topic; the count stands beside every share. */
export function topicShares(topicId: string): TopicShare[] {
  const topic = filingTopics.topics.find((t) => t.id === topicId);
  if (!topic) return [];
  return INDUSTRY_IDS.flatMap((id) => (filingTopics.base[id] ? [{ industryId: id, mentions: topic.companies[id] ?? 0, companies: filingTopics.base[id] }] : [])).sort(
    (a, b) => b.mentions / b.companies - a.mentions / a.companies || b.mentions - a.mentions,
  );
}

export type TopicShareOf = { term: string; mentions: number; companies: number };
export function topicShareOf(topicId: string, industryId: IndustryId): TopicShareOf | null {
  const topic = filingTopics.topics.find((t) => t.id === topicId);
  const companies = filingTopics.base[industryId];
  return topic && companies ? { term: topic.term, mentions: topic.companies[industryId] ?? 0, companies } : null;
}

/** Enough of an industry writes the topic for a link to rest on it: a fifth of its companies, in an industry of twenty or more (JCE-468). */
const MIN_TOPIC_SHARE = 0.2;
const MIN_TOPIC_COMPANIES = 20;
export const topicStands = (share: { mentions: number; companies: number }): boolean =>
  share.companies >= MIN_TOPIC_COMPANIES && share.mentions / share.companies >= MIN_TOPIC_SHARE;

export const topicSearch = (term: string, industryId?: IndustryId): string =>
  `/filing-search#${new URLSearchParams({ q: term, section: "risks", ...(industryId ? { industry: industryId } : {}) })}`;
