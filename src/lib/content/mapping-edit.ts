import { filingTopics, topicStands, topicShareOf } from "@/lib/filing-topics";
import type { IndustryId } from "@/types/company";
import type { IndustryIndicatorLink, IndustryIndicators } from "@/types/indicator";
import type { Revision } from "@/types/revision";
import { defaultApprover } from "./approvers";
import { orderLike, tokyoDate } from "./content-edit";
import { industryIndicatorsSchema } from "./schemas";

/**
 * Editing which economic indicators stand beside an industry (JCE-474), with no file system and no git, like
 * content-edit.ts. One industry is edited at a time; the save is the mapping file and a Revision of that industry.
 */

export const MAPPING_FILE = "src/data/industry-indicators.json";

/** What a note may say: that the two are shown side by side. Never that one moves the other. */
const NOTE_END = "を並べて表示する";
const CLAIM = /影響|左右|連動|原因|押し上げ|押し下げ|追い風|逆風|恩恵|有利|不利|伸びる|増える|減る|おすすめ|割安/;
const CLAIM_EN = /\b(affect|impact|drive|cause|boost|benefit|hurt|influence)/i;

export const linksOf = (mapping: IndustryIndicators, industryId: IndustryId) => mapping.links.filter((l) => l.industryId === industryId);

const same = (a: IndustryIndicatorLink, b: IndustryIndicatorLink) => a.note === b.note && a.noteEn === b.noteEn && JSON.stringify(a.basis) === JSON.stringify(b.basis);

export type MappingChange = { kind: "added" | "removed" | "changed"; indicatorId: string };

export type MappingPreview = { ok: true; mapping: IndustryIndicators; changes: MappingChange[] } | { ok: false; errors: string[] };

/** The industry's links replaced by the draft's, in place, with every check a link must pass. */
export function previewMapping(current: IndustryIndicators, industryId: IndustryId, draft: IndustryIndicatorLink[], indicatorIds: Set<string>): MappingPreview {
  const before = linksOf(current, industryId);
  const errors: string[] = [];
  const seen = new Set<string>();
  const knownNotes = new Map(current.links.map((l) => [l.note, l.noteEn]));
  const knownCovers = new Set(current.links.flatMap((l) => (l.basis.kind === "public-statistic" ? [l.basis.covers] : [])));

  const next = draft.map((link) => {
    const say = (why: string) => errors.push(`${link.indicatorId || "（指標なし）"}：${why}`);
    if (!indicatorIds.has(link.indicatorId)) say("載せている系列にありません。");
    if (seen.has(link.indicatorId)) say("同じ指標が2回あります。");
    seen.add(link.indicatorId);
    const was = before.find((l) => l.indicatorId === link.indicatorId);
    // What was already published is not judged again: only what this edit writes.
    if (was && same(was, link)) return was;

    if (link.note !== was?.note || link.noteEn !== was?.noteEn) {
      if (!link.note.endsWith(NOTE_END)) say(`説明は「…${NOTE_END}」で終わる文にしてください。`);
      if (link.note.length > 80) say("説明は80文字以内にしてください。");
      if (CLAIM.test(link.note) || CLAIM_EN.test(link.noteEn ?? "")) say("説明に、因果や良し悪しの言い方があります。並べて示すことだけを書いてください。");
      if (!knownNotes.has(link.note) && !link.noteEn) say("新しい説明には英語も必要です。");
      if (/[ぁ-んァ-ヶ一-龠]/.test(link.noteEn ?? "")) say("英語の欄に日本語があります。");
    }
    if (link.basis.kind === "filing-risk") {
      const topicId = link.basis.topic;
      const topic = filingTopics.topics.find((t) => t.id === topicId);
      const share = topicShareOf(topicId, industryId);
      if (!topic?.indicators.includes(link.indicatorId)) say("この指標は、選んだ語に対応していません。");
      else if (!share || !topicStands(share)) say(`「${topic.term}」と書く会社が足りません（${share?.mentions ?? 0}/${share?.companies ?? 0}社。20社以上の業界で2割以上が必要です）。`);
    }
    if (link.basis.kind === "public-statistic" && !knownCovers.has(link.basis.covers)) say("公的統計の区分は、すでに使っているものから選んでください。");
    const noteEn = link.noteEn ?? knownNotes.get(link.note);
    return (was ? orderLike(was, { ...link, noteEn }) : { indicatorId: link.indicatorId, industryId, note: link.note, ...(noteEn && { noteEn }), basis: link.basis }) as IndustryIndicatorLink;
  });
  if (errors.length > 0) return { ok: false, errors };

  const changes: MappingChange[] = [
    ...before.filter((l) => !seen.has(l.indicatorId)).map((l) => ({ kind: "removed" as const, indicatorId: l.indicatorId })),
    ...next.flatMap((l): MappingChange[] => {
      const was = before.find((b) => b.indicatorId === l.indicatorId);
      return was === undefined ? [{ kind: "added", indicatorId: l.indicatorId }] : same(was, l) ? [] : [{ kind: "changed", indicatorId: l.indicatorId }];
    }),
  ];
  if (changes.length === 0) return { ok: false, errors: ["変更がありません。"] };

  // Kept where they were, so the diff shows the links that changed and nothing else; new ones follow the industry's last.
  const byId = new Map(next.map((l) => [l.indicatorId, l]));
  const added = next.filter((l) => !before.some((b) => b.indicatorId === l.indicatorId));
  const last = current.links.findLastIndex((l) => l.industryId === industryId);
  const links = current.links.flatMap((l, i) => {
    const kept = l.industryId !== industryId ? [l] : byId.has(l.indicatorId) ? [byId.get(l.indicatorId)!] : [];
    return i === last ? [...kept, ...added] : kept;
  });
  const mapping = { links: last === -1 ? [...links, ...added] : links };
  const parsed = industryIndicatorsSchema.safeParse(mapping);
  if (!parsed.success) return { ok: false, errors: parsed.error.issues.map((i) => `${i.path.map(String).join(".")}: ${i.message}`) };
  // Not parsed.data: the schema would put every link's keys in its own order, and the whole file into the diff.
  return { ok: true, mapping, changes };
}

export function buildMappingSave(input: { industryId: IndustryId; current: IndustryIndicators; mapping: IndustryIndicators; summary: string; reason: string; now: Date }): { revisionId: string; files: { path: string; text: string }[] } {
  const random = [...crypto.getRandomValues(new Uint8Array(3))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const revisionId = `${tokyoDate(input.now)}-industry-${input.industryId}-indicators-${random}`;
  const revision: Revision = {
    id: revisionId,
    targetType: "industry",
    targetId: input.industryId,
    changedAt: input.now.toISOString(),
    reason: input.reason,
    summary: input.summary,
    before: { indicators: linksOf(input.current, input.industryId) },
    after: { indicators: linksOf(input.mapping, input.industryId) },
    approval: { approver: defaultApprover(), approvedAt: input.now.toISOString(), fields: ["indicators"] },
  };
  return {
    revisionId,
    files: [
      { path: MAPPING_FILE, text: `${JSON.stringify(input.mapping, null, 2)}\n` },
      { path: `src/data/revisions/${revisionId}.json`, text: `${JSON.stringify(revision, null, 2)}\n` },
    ],
  };
}
