import Link from "next/link";
import { cn } from "@/lib/utils";
import { businessDetailHref } from "@/lib/business-detail-link";
import type { CompanyBusinessDetail } from "@/types/business-detail";
import type { Business, Company } from "@/types/company";
import styles from "./business-structure.module.css";
import { T } from "@/components/i18n/t";
import { ContentText } from "@/components/i18n/content-text";

/**
 * The company-specific business structure — the most important component in
 * the product. Its job is the 3-second answer: one glance should say what the
 * company is made of.
 *
 * The SHAPE comes from the data, never from a template. A company with three
 * segments draws three branches; one with eight draws eight; one that reports a
 * single segment draws the businesses it describes. Nothing here pads a
 * structure to look fuller.
 *
 * Two layouts, chosen by what fits rather than by a fixed rule per company:
 *   columns — a top-down tree like an org chart. Clearest, but only fits 2–4
 *             branches side by side, and only on a wide screen.
 *   spine   — a left-rail tree. Fits any number of branches at any width.
 * With 2–4 businesses, phones get the spine and wider screens get columns.
 * With 5+, everyone gets the spine.
 */

const MAX_COLUMNS = 4;
const MAX_LEAVES = 4;

/** What sits under a node: its sub-businesses if the company describes any, else a few products. */
function leavesOf(business: Business): { items: string[]; kind: "children" | "products" } {
  if (business.children && business.children.length > 0) {
    return { items: business.children.map((c) => c.shortName ?? c.name), kind: "children" };
  }
  return { items: business.products ?? [], kind: "products" };
}

export { SegmentMark, segmentTone, structureBranches } from "./segment-mark";
import { SegmentMark, structureBranches } from "./segment-mark";
import { L } from "@/components/i18n/label";
import type { AnnotationPlacement } from "@/components/annotations/page-annotations";
import type { ReactNode } from "react";

function RootNode({ company, align }: { company: Company; align: "center" | "start" }) {
  return (
    <div
      className={cn(
        "relative z-10 inline-flex flex-col rounded-md bg-foreground px-6 py-4 text-background",
        align === "center" ? "items-center text-center" : "items-start",
      )}
    >
      {company.shortNameEn && (
        <span className="wordmark text-[1.625rem] md:text-[2rem]" aria-hidden>
          {company.shortNameEn}
        </span>
      )}
      <span className={cn("text-sm", company.shortNameEn && "mt-1 opacity-75")}><L s={company.name} /></span>
    </div>
  );
}

function NodeName({
  business,
  index,
  href,
}: {
  business: Business;
  index: number;
  /** JCE-291: into the official-site detail page, when the company has one. */
  href?: string;
}) {
  const label = business.shortName ?? business.name;
  const className =
    "flex min-h-12 flex-wrap items-center justify-center gap-x-2.5 gap-y-1 rounded-md border border-foreground bg-background px-4 py-2 font-serif text-[1.0625rem] leading-snug font-semibold";
  const body = (
    <>
      <SegmentMark index={index} />
      <ContentText text={label} />
      {business.shortName && business.shortName !== business.name && (
        <span className="sr-only">（<L s={business.name} />）</span>
      )}
      {href && (
        <>
          <span className="rounded-full border border-navy/40 px-2 py-0.5 font-sans text-[0.625rem] font-bold whitespace-nowrap text-navy">
            <T m={{ ja: "公式サイト詳細", en: "Official site" }} />
          </span>
          <span aria-hidden className="font-sans text-navy">›</span>
        </>
      )}
    </>
  );
  if (!href) return <span className={className}>{body}</span>;
  return (
    <Link href={href} className={cn(className, "transition-colors hover:bg-muted active:bg-muted")}>
      {body}
    </Link>
  );
}

/** The detail-page href for one branch, or undefined when the company has none. */
function branchHref(
  company: Company,
  business: Business,
  businessDetail: CompanyBusinessDetail | null | undefined,
): string | undefined {
  return businessDetail ? businessDetailHref(company.id, business, businessDetail) : undefined;
}

/** A single reportable segment drawn between the company and its sub-businesses. */
function ViaNode({ business }: { business: Business }) {
  return (
    <span className="relative z-10 inline-flex min-h-10 items-center rounded-full border border-border bg-background px-4 text-sm">
      <span className="mr-2 text-xs text-muted-foreground"><T m={{ ja: "単一セグメント", en: "Single segment" }} /></span>
      <span className="font-medium"><ContentText text={business.name} /></span>
    </span>
  );
}

function Columns({ company, branches, via, businessDetail }: { company: Company; branches: Business[]; via: Business | null; businessDetail?: CompanyBusinessDetail | null }) {
  const n = branches.length;
  return (
    <div className="flex flex-col items-center">
      <RootNode company={company} align="center" />
      <div className={styles.stem} aria-hidden />
      {via && (
        <>
          <ViaNode business={via} />
          <div className={styles.stem} aria-hidden />
        </>
      )}
      <ol
        className={cn(styles.branches, "w-full")}
        style={{ "--n": n } as React.CSSProperties}
      >
        {branches.map((business, index) => {
          const { items, kind } = leavesOf(business);
          return (
            <li key={business.id} className={styles.branch}>
              <NodeName business={business} index={index} href={branchHref(company, business, businessDetail)} />
              {items.length > 0 && (
                <ul
                  className={cn(styles.leaves, "space-y-1 text-sm leading-6 text-muted-foreground")}
                  aria-label={kind === "children" ? "主な事業" : "主な製品・サービス"}
                >
                  {items.slice(0, MAX_LEAVES).map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                  {items.length > MAX_LEAVES && (
                    <li className="figures text-xs"><span data-l="ja">ほか{items.length - MAX_LEAVES}件</span><span data-l="en">{`${items.length - MAX_LEAVES} more`}</span></li>
                  )}
                </ul>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function Spine({ company, branches, via, businessDetail }: { company: Company; branches: Business[]; via: Business | null; businessDetail?: CompanyBusinessDetail | null }) {
  return (
    <div>
      <RootNode company={company} align="start" />
      {via && (
        <div className={styles.spineVia}>
          <ViaNode business={via} />
        </div>
      )}
      <ol className={styles.spine}>
        {branches.map((business, index) => {
          const { items, kind } = leavesOf(business);
          return (
            <li key={business.id} className={styles.row}>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-5">
                <div className="shrink-0 sm:w-56">
                  <NodeName business={business} index={index} href={branchHref(company, business, businessDetail)} />
                </div>
                {items.length > 0 && (
                  // Space, not "/" separators: a separator wraps to the start of a line.
                  <ul
                    className="flex flex-wrap gap-x-5 gap-y-0.5 text-sm leading-6 text-muted-foreground sm:pt-3"
                    aria-label={kind === "children" ? "主な事業" : "主な製品・サービス"}
                  >
                    {items.slice(0, MAX_LEAVES).map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                    {items.length > MAX_LEAVES && (
                      <li className="figures text-xs leading-6"><span data-l="ja">ほか{items.length - MAX_LEAVES}件</span><span data-l="en">{`${items.length - MAX_LEAVES} more`}</span></li>
                    )}
                  </ul>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** The diagram caption's source note, for the page-bottom 注釈・出典 when collected there. */
export function businessStructureAnnotations(company: Company): ReactNode[] {
  if (company.businesses.length === 0) return [];
  return [
    <span key="caption">
      <span data-l="ja"><L s={company.name} />の事業構造。区分は同社の開示に基づきます。
    </span><span data-l="en">Business structure of <L s={company.name} />. Categories follow the company&apos;s disclosures.</span>
    </span>,
  ];
}

export function BusinessStructure({
  company,
  annotations = "inline",
  businessDetail,
}: {
  company: Company;
  annotations?: AnnotationPlacement;
  /** JCE-291: when present, every branch node links into the detail page. */
  businessDetail?: CompanyBusinessDetail | null;
}) {
  if (company.businesses.length === 0) return null;

  const { via, branches } = structureBranches(company.businesses);
  const n = branches.length;

  const fitsColumns = n >= 2 && n <= MAX_COLUMNS;

  return (
    <figure
      {...(annotations === "inline"
        ? { "aria-labelledby": `${company.id}-structure-caption` }
        : { "aria-label": `${company.name}の事業構造` })}
    >
      {fitsColumns ? (
        <>
          <div className="hidden md:block">
            <Columns company={company} branches={branches} via={via} businessDetail={businessDetail} />
          </div>
          <div className="md:hidden">
            <Spine company={company} branches={branches} via={via} businessDetail={businessDetail} />
          </div>
        </>
      ) : (
        <div className="mx-auto max-w-3xl">
          <Spine company={company} branches={branches} via={via} businessDetail={businessDetail} />
        </div>
      )}
      {annotations === "inline" && (
        <figcaption
          id={`${company.id}-structure-caption`}
          className="mt-6 text-center text-xs leading-5 text-muted-foreground"
        >
          <span data-l="ja"><L s={company.name} />の事業構造。区分は同社の開示に基づきます。
        </span><span data-l="en">Business structure of <L s={company.name} />. Categories follow the company&apos;s disclosures.</span></figcaption>
      )}
    </figure>
  );
}
