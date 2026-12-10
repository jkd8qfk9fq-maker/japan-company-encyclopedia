import { RichText } from "@/components/rich-text/rich-text";
import { SourceList } from "@/components/sources/source-list";
import { firstSentence } from "@/lib/rich-text";
import type { Business } from "@/types/company";
import type { Source } from "@/types/source";
import { SegmentMark, segmentTone, structureBranches } from "./business-structure";
import { T } from "@/components/i18n/t";
import { ContentText } from "@/components/i18n/content-text";
import { L } from "@/components/i18n/label";
import type { AnnotationPlacement } from "@/components/annotations/page-annotations";
import type { ReactNode } from "react";

const MAX_ITEMS = 4;

function Items({ label, items }: { label: React.ReactNode; items?: string[] }) {
  if (!items || items.length === 0) return null;
  return (
    <div className="text-xs leading-6">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-foreground">
        {/* Plain text through RichText so the glossary words in a product name are explained too. */}
        {items.slice(0, MAX_ITEMS).map((item, i) => (
          <span key={i}>
            {i > 0 && " ・ "}
            <RichText text={item} />
          </span>
        ))}
        {items.length > MAX_ITEMS && <span className="figures text-muted-foreground"> <span data-l="ja">ほか{items.length - MAX_ITEMS}件</span><span data-l="en">{`${items.length - MAX_ITEMS} more`}</span></span>}
      </dd>
    </div>
  );
}

function SubBusinesses({ items }: { items: Business[] }) {
  return (
    <ul className="mt-4 space-y-4 border-l border-border pl-4">
      {items.map((child) => (
        <li key={child.id}>
          <p className="font-serif font-semibold"><ContentText text={child.name} /></p>
          <p className="mt-1 text-sm leading-7">
            <RichText text={child.description} />
          </p>
          {child.children && child.children.length > 0 && <SubBusinesses items={child.children} />}
        </li>
      ))}
    </ul>
  );
}

/**
 * "何でできている会社か" below the diagram: one card per business, in the diagram's order and colour, after the
 * approved mockup. The card shows the first sentence of the entry's own description and the products it lists;
 * the full description, the sub-businesses and the sources open under "詳しく読む", so nothing is cut — it is only
 * folded. Cards follow the same level the diagram draws (structureBranches), so marks match.
 */
/**
 * The per-business source references, for the page-bottom 注釈・出典 when the
 * page collects annotations there (AnnotationPlacement "collected"). Each
 * note is headed by the business it belongs to; the reference itself is the
 * same SourceList line the card carries inline.
 */
export function businessListAnnotations(businesses: Business[], sources: Source[]): ReactNode[] {
  const { via, branches } = structureBranches(businesses);
  return [
    ...branches.map((business) => (
      <span key={business.id}>
        <L s={business.name} />：
        <SourceList sources={sources} sourceIds={business.sourceIds} variant="refs" />
      </span>
    )),
    ...(via
      ? [
          <span key={via.id}>
            <L s={via.name} />：
            <SourceList sources={sources} sourceIds={via.sourceIds} variant="refs" />
          </span>,
        ]
      : []),
  ];
}

export function BusinessList({
  businesses,
  sources,
  annotations = "inline",
}: {
  businesses: Business[];
  sources: Source[];
  annotations?: AnnotationPlacement;
}) {
  const { via, branches } = structureBranches(businesses);

  return (
    <div>
      {via && (
        <p className="mb-5 text-sm leading-7 text-muted-foreground">
          <span data-l="ja">報告セグメントは「<L s={via.name} />」の1つです。下はその中の事業です。
        </span><span data-l="en">The reportable segment is one: &quot;<L s={via.name} />&quot;. Below are the businesses within it.</span></p>
      )}
      {/* Four across at most: five or six businesses make two even rows of three rather than four and a straggler. */}
      <ol className={`grid gap-4 sm:grid-cols-2 ${branches.length === 4 ? "lg:grid-cols-4" : branches.length >= 3 ? "lg:grid-cols-3" : ""}`}>
        {branches.map((business, index) => {
          const short = firstSentence(business.description);
          const hasMore = short !== business.description || (business.children?.length ?? 0) > 0;
          return (
            <li key={business.id} className="flex flex-col overflow-hidden rounded-md border border-border bg-card">
              <span aria-hidden className="block h-1.5" style={{ background: segmentTone(index) ?? "var(--border)" }} />
              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-serif text-xl leading-snug font-semibold"><ContentText text={business.name} /></h3>
                  <SegmentMark index={index} />
                </div>
                <p className="mt-3 text-sm leading-7">
                  <RichText text={short} />
                </p>
                <dl className="mt-3 space-y-1">
                  <Items label={<T m={{ ja: "製品・サービス", en: "Products and services" }} />} items={business.products} />
                  <Items label={<T m={{ ja: "顧客", en: "Customers" }} />} items={business.customers} />
                </dl>
                <div className="mt-auto pt-3">
                  {hasMore && (
                    <details className="group">
                      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 text-sm text-muted-foreground select-none hover:text-foreground [&::-webkit-details-marker]:hidden">
                        <span data-l="ja"><span aria-hidden className="inline-block transition-transform group-open:rotate-90">›</span>
                        詳しく読む
                      </span><span data-l="en"><span aria-hidden className="inline-block transition-transform group-open:rotate-90">›</span>Read more</span></summary>
                      <p className="mt-2 text-sm leading-7">
                        <RichText text={business.description} />
                      </p>
                      {business.children && business.children.length > 0 && <SubBusinesses items={business.children} />}
                    </details>
                  )}
                  {annotations === "inline" && (
                    <SourceList sources={sources} sourceIds={business.sourceIds} variant="refs" />
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>
      {via && annotations === "inline" && (
        <SourceList sources={sources} sourceIds={via.sourceIds} variant="refs" className="mt-3" />
      )}
    </div>
  );
}
