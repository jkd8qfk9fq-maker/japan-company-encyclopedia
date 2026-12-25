import { companies } from "@/data/companies";
import { entryNamed } from "@/lib/entry-named";
import { isReleased } from "@/lib/release";
import { shareholdersOf } from "@/lib/shareholders-data";
import { tseDelistingOf } from "@/lib/tse-delistings";
import type { Company } from "@/types/company";
import type { Affiliate } from "@/types/shareholders";

/**
 * Which listed company is the parent of which (JCE-409): only what a company's own 関係会社の状況 prints under 「親会社」 or
 * 「その他の関係会社」, and only where the printed name is the whole legal name of a listed entry. Nothing is inferred from
 * the size of a holding. Build time only: the shareholder shards are never loaded in the browser or the Worker (JCE-326).
 */
export type ListedOwner = { company: Company; owner: Company; relation: "parent" | "other-affiliate"; voting: string | null; docId: string; periodEnd: string };

/** 「イオン㈱ （注）１．４」: the name without the note numbers after it. */
export const withoutNote = (name: string): string =>
  name.normalize("NFKC").replace(/^\s*\(注\s*\d*\)\s*/, "").replace(/\s*\(注[\s\d.,、・]*\)[\s\d.,、・]*$/, "").trim();

/**
 * The share of the votes the company says the owner holds in it, as printed. A table with a column for each direction
 * gives the 被所有 one; where no single cell can be told to be it, nothing.
 */
export function votesHeldIn(voting: Affiliate["voting"]): string | null {
  const cells = voting.map((v) => ({ heading: v.header.split("／").at(-1)!, text: v.printed.normalize("NFKC").replace(/\s+/g, " ").trim() }));
  const held = cells.filter((c) => /被所有/.test(c.heading));
  const directions = held.length > 0 && held.length < cells.length;
  const figures = (directions ? held : cells).filter((c) => /\d/.test(c.text));
  const totals = figures.filter((c) => /合計/.test(c.heading));
  const cell = totals.length === 1 ? totals[0] : figures.length === 1 ? figures[0] : null;
  if (!cell) return null;
  // Under 「所有(被所有)割合」 a figure wholly in brackets is the 被所有 one: the brackets are the direction, not a part held indirectly.
  const bracketed = /[(〔\[](又は|または|及び)?被所有[)〕\]]/.test(cell.heading.normalize("NFKC"));
  const text = bracketed ? cell.text.replace(/^[(〔\[]([\d.]+)%?[)〕\]]$/, "$1") : cell.text;
  return text.replace(/^\(?被所有\)?\s*(?=[\d.])/, "").replace(/^([\d.]+)%?$/, "$1%");
}

/** On the exchange now: a company that has left it is no listed subsidiary, and no listed parent. */
const listed = (c: Company) => c.status.state !== "figures-only" && isReleased(c) && !tseDelistingOf(c.id)?.past;

export const listedOwners: ListedOwner[] = companies.filter(listed).flatMap((company) => {
  const seen = new Set<string>();
  const of = shareholdersOf(company.id);
  return (of?.affiliates ?? []).flatMap((a) => {
    if (a.relation !== "parent" && a.relation !== "other-affiliate") return [];
    const owner = entryNamed(withoutNote(a.name));
    // A company whose table repeats a row (直接・間接 on two lines) is still one relation.
    if (!owner || owner.id === company.id || !listed(owner) || seen.has(owner.id)) return [];
    seen.add(owner.id);
    return [{ company, owner, relation: a.relation, voting: votesHeldIn(a.voting), docId: of!.source.docId, periodEnd: of!.source.periodEnd }];
  });
});

/** Owners in the order of their securities codes, each with the companies that name it. No order of size or merit. */
export function byOwner(relation: ListedOwner["relation"]): { owner: Company; held: ListedOwner[] }[] {
  const groups = new Map<Company, ListedOwner[]>();
  for (const o of listedOwners) if (o.relation === relation) groups.set(o.owner, [...(groups.get(o.owner) ?? []), o]);
  const byCode = (a: Company, b: Company) => (a.code ?? "").localeCompare(b.code ?? "");
  return [...groups].map(([owner, held]) => ({ owner, held: held.sort((a, b) => byCode(a.company, b.company)) })).sort((a, b) => byCode(a.owner, b.owner));
}

/** Companies whose 関係会社の状況 was not read: absent from the list, which is not to say they have no parent. */
export const unreadCount = companies.filter((c) => listed(c) && !shareholdersOf(c.id)?.affiliates).length;
