import Link from "next/link";
import { SourceList } from "@/components/sources/source-list";
import { firstSentence } from "@/lib/rich-text";
import type { Company, RelatedCompany, RelationshipKind } from "@/types/company";
import type { Source } from "@/types/source";
import { L } from "@/components/i18n/label";
import type { AnnotationPlacement } from "@/components/annotations/page-annotations";
import type { ReactNode } from "react";

export const RELATIONSHIP_LABEL: Record<RelationshipKind, string> = {
  "same-industry": "同じ業界",
  competitor: "競合",
  supplier: "仕入先",
  customer: "顧客",
  technology: "技術のつながり",
  "same-business-model": "似たビジネスモデル",
  "business-partner": "取引関係",
  parent: "親会社",
  subsidiary: "子会社",
  affiliate: "関連会社",
  "other-affiliated-company": "その他の関係会社",
  "major-shareholder": "大株主",
};

export type ResolvedRelation = { company: Company; relation: RelatedCompany };

function Row({ company, label, description, sources, sourceIds, from, annotations = "inline" }: {
  company: Company;
  label: string;
  description: string;
  sources: Source[];
  sourceIds: string[];
  /** Set for a tie written in another company's entry: the label is in that company's words. */
  from?: string;
  annotations?: AnnotationPlacement;
}) {
  const short = firstSentence(description);
  return (
    // 2026-11-23 (JCE-099): a dense row — name and kind on one line, the reason in one small paragraph.
    <li className="border-b border-border py-2.5">
      <p className="text-[0.9375rem] leading-6">
        <Link href={`/companies/${company.id}`} className="font-semibold hover:underline">
          <L s={company.name} />
        </Link>
        <span className="ml-2 inline-flex rounded-full border border-border px-2 text-[0.6875rem] leading-5 text-muted-foreground">
          {from ? `${from}から見て「${label}」` : label}
        </span>
      </p>
      <p className="mt-0.5 text-[0.8125rem] leading-6 text-muted-foreground"><L s={short} /></p>
      {short !== description && (
        <details className="group">
          <summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-1.5 text-xs text-muted-foreground select-none hover:text-foreground [&::-webkit-details-marker]:hidden">
            <span data-l="ja"><span aria-hidden className="inline-block transition-transform group-open:rotate-90">›</span>
            続きを読む
          </span><span data-l="en"><span aria-hidden className="inline-block transition-transform group-open:rotate-90">›</span>Read more</span></summary>
          <p className="text-[0.8125rem] leading-6 text-muted-foreground">{description}</p>
        </details>
      )}
      {/* JCE-094: this entry's own ties reference the page's 出典一覧 by number. A tie written in another
          company's entry rests on that company's sources, which are not in this page's index, so it keeps
          the full folded list — the claim is its filing's, and its sources travel with it. */}
      {annotations === "inline" && (
        <SourceList sources={sources} sourceIds={sourceIds} variant={from ? "details" : "refs"} />
      )}
    </li>
  );
}

/**
 * Every tie, one line each, beside the network diagram (after the approved mockup): the company, the kind of tie,
 * and the first sentence of why — the rest opens in place. Ties written in another company's entry come last, in
 * that company's words and with that company's sources, because the claim is its filing's, not this company's.
 */
/**
 * Every tie's source reference, for the page-bottom 注釈・出典 when collected
 * there: own ties by number into the page's 出典一覧, inbound ties as the
 * full folded list of that company's sources, as inline. Each note is headed
 * by the company the tie is with.
 */
export function relatedCompaniesAnnotations(
  relations: ResolvedRelation[],
  inbound: ResolvedRelation[],
  sources: Source[],
): ReactNode[] {
  return [
    ...relations.map(({ company, relation }) => (
      <span key={`${relation.relationship}-${company.id}`}>
        <L s={company.name} />（{RELATIONSHIP_LABEL[relation.relationship]}）：
        <SourceList sources={sources} sourceIds={relation.sourceIds} variant="refs" />
      </span>
    )),
    ...inbound.map(({ company, relation }) => (
      <span key={`inbound-${relation.relationship}-${company.id}`}>
        <L s={company.name} />（{company.name}から見て「{RELATIONSHIP_LABEL[relation.relationship]}」）：
        <SourceList sources={company.sources} sourceIds={relation.sourceIds} variant="details" />
      </span>
    )),
  ];
}

export function RelatedCompanies({
  relations,
  inbound,
  sources,
  annotations = "inline",
}: {
  relations: ResolvedRelation[];
  inbound: ResolvedRelation[];
  sources: Source[];
  annotations?: AnnotationPlacement;
}) {
  return (
    <ul className="border-t border-border">
      {relations.map(({ company, relation }) => (
        <Row
          key={`${relation.relationship}-${company.id}`}
          company={company}
          label={RELATIONSHIP_LABEL[relation.relationship]}
          description={relation.description}
          sources={sources}
          sourceIds={relation.sourceIds}
          annotations={annotations}
        />
      ))}
      {inbound.map(({ company, relation }) => (
        <Row
          key={`inbound-${relation.relationship}-${company.id}`}
          company={company}
          label={RELATIONSHIP_LABEL[relation.relationship]}
          description={relation.description}
          sources={company.sources}
          sourceIds={relation.sourceIds}
          from={company.name}
          annotations={annotations}
        />
      ))}
    </ul>
  );
}
