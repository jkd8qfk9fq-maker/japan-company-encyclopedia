import Link from "next/link";
import type { ReactNode } from "react";
import { F } from "@/components/i18n/figure";
import { L } from "@/components/i18n/label";
import { T } from "@/components/i18n/t";
import { entryNamed } from "@/lib/entry-named";
import type { CompanyFilingTables } from "@/lib/filing-tables-data";
import { foldNameEn } from "@/lib/names-en-index";
import { formatDateJa, formatYen } from "@/lib/utils/format";
import type { FilingHolding, OfficerCategory, ShareChangeReason, SharesAndYen } from "@/types/filing-tables";
import { CompanySection } from "./company-section";
import { RegistrationGate } from "./registration-gate";

/*
 * What the newest 有報 prints in its tables (JCE-342, JCE-369, JCE-370, JCE-377): who buys, whose shares it holds, the
 * orders it took, what it has borrowed and when it repays (JCE-388), and the year's highest and lowest share price. The filing's own words and amounts; nothing is estimated, and a table that is
 * not on file is not drawn, so its absence is never shown as zero. Server Components: the layer stays out of the client.
 */

const SHOWN = 10;

type Own = NonNullable<CompanyFilingTables["own"]>;

function Source({ tables: { periodEnd, printedIn } }: { tables: Own }) {
  const pdf = (docId: string, ja: string, en: string) => (
    <a href={`https://disclosure2dl.edinet-fsa.go.jp/searchdocument/pdf/${docId}.pdf`} target="_blank" rel="noopener noreferrer" className="link-ink">
      <T m={{ ja: `${ja}（${docId}）`, en: `${en} (${docId})` }} />
    </a>
  );
  return (
    <p className="mt-3 text-xs leading-5 text-muted-foreground">
      <T m={{ ja: `出典: ${formatDateJa(periodEnd)}期末、EDINET　`, en: `Source: fiscal year ended ${periodEnd}, EDINET. ` }} />
      {printedIn.original && pdf(printedIn.original, "有価証券報告書", "Annual securities report")}
      {printedIn.original && printedIn.correction && "　"}
      {printedIn.correction && pdf(printedIn.correction, "訂正報告書", "Correction report")}
      {printedIn.correction && (
        <T m={{ ja: "。値は訂正報告書のデータ（XBRL）から読みました。訂正報告書のPDFは、訂正した箇所だけを印字していることがあります。", en: ". The values are read from the data (XBRL) of the correction; its PDF may print only the corrected parts." }} />
      )}
    </p>
  );
}

/** The printed name, linked when an entry of the site has exactly this legal name; in English, the entry's own English name. */
function Name({ printed }: { printed: string }) {
  const entry = entryNamed(printed);
  if (!entry) return <L s={printed} />;
  return <Link href={`/companies/${entry.id}`} className="link-ink">{entry.nameEn ? <T m={{ ja: printed, en: foldNameEn(entry.nameEn) }} /> : printed}</Link>;
}

function Rows({ caption, heads, rows, note }: { caption: ReactNode; heads: ReactNode[]; rows: { key: string; cells: ReactNode[] }[]; note?: ReactNode }) {
  const table = (part: typeof rows, first: boolean) => (
    <table className="w-full text-sm">
      {first && <caption className="mb-2 text-left text-xs font-semibold tracking-[0.12em] text-muted-foreground">{caption}</caption>}
      <thead className={first ? "text-xs text-muted-foreground" : "sr-only"}>
        <tr className="border-b border-border">
          {heads.map((h, i) => <th key={i} scope="col" className={`py-2 font-normal ${i === 0 ? "pr-3 text-left" : "pl-3 text-right whitespace-nowrap"}`}>{h}</th>)}
        </tr>
      </thead>
      <tbody>
        {part.map((r) => (
          <tr key={r.key} className="border-b border-border/60 align-top">
            {r.cells.map((c, i) => <td key={i} className={`py-2 ${i === 0 ? "pr-3 break-words" : "figures pl-3 text-right whitespace-nowrap"}`}>{c}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
  return (
    <div>
      {table(rows.slice(0, SHOWN), true)}
      {rows.length > SHOWN && (
        <details>
          <summary className="min-h-11 cursor-pointer py-3 text-sm text-muted-foreground hover:text-foreground">
            <T m={{ ja: `残り${rows.length - SHOWN}件を見る`, en: `Show the other ${rows.length - SHOWN}` }} />
          </summary>
          {table(rows.slice(SHOWN), false)}
        </details>
      )}
      {note && <p className="mt-2 text-xs leading-5 text-muted-foreground">{note}</p>}
    </div>
  );
}

const yen = (amount: number | null) => (amount === null ? "－" : <F s={formatYen(amount)} />);
const LINK_NOTE = {
  ja: "リンクは、このサイトの掲載企業と正式な社名が完全に一致したものだけに付けています。",
  en: "A name is linked only when it is exactly the legal name of a company on this site.",
};

export function TradingSection({ tables }: { tables: CompanyFilingTables }) {
  const { own, sellers } = tables;
  const customers = own?.customers;
  if (!customers && sellers.length === 0) return null;
  return (
    <CompanySection
      id="trading"
      eyebrow="Main customers"
      title={<T m={{ ja: "主要な顧客と金額", en: "Main customers, with amounts" }} />}
      lead={<T m={{ ja: "会社は、売上高の10%以上を占める顧客を有価証券報告書に名前と金額で書きます。ここにある以外の取引先がないという意味ではありません。", en: "A company names in its annual securities report each customer that accounts for 10% or more of revenue, with the amount. It does not mean there are no others." }} />}
    >
      <div className="grid gap-10 md:grid-cols-2">
        {customers && own && (
          <div>
            {customers.length > 0 ? (
              <Rows
                caption={<T m={{ ja: "この会社の主要な顧客", en: "This company’s main customers" }} />}
                heads={[<T key="n" m={{ ja: "顧客", en: "Customer" }} />, <T key="a" m={{ ja: "この顧客への売上高", en: "Revenue from it" }} />]}
                rows={customers.map((c, i) => ({
                  key: `${i}`,
                  cells: [<><Name printed={c.name} />{c.segment && <span className="block text-xs leading-5 text-muted-foreground"><L s={c.segment} /></span>}</>, yen(c.amount)],
                }))}
                note={<T m={LINK_NOTE} />}
              />
            ) : (
              <p className="text-sm leading-7"><T m={{ ja: "売上高の10%以上を占める顧客はない、と有価証券報告書に書かれています。", en: "The annual securities report states that no customer accounts for 10% or more of revenue." }} /></p>
            )}
            <Source tables={own} />
          </div>
        )}
        {sellers.length > 0 && (
          <Rows
            caption={<T m={{ ja: "この会社を主要な顧客に挙げている会社", en: "Companies naming this one as a main customer" }} />}
            heads={[<T key="n" m={{ ja: "会社", en: "Company" }} />, <T key="a" m={{ ja: "この会社への売上高", en: "Revenue from this company" }} />]}
            rows={sellers.map((s) => ({
              key: s.company.id,
              cells: [<><Link href={`/companies/${s.company.id}`} className="link-ink"><L s={s.company.name} /></Link><span className="block text-xs text-muted-foreground"><F s={formatDateJa(s.periodEnd)} /><T m={{ ja: "期末", en: " year-end" }} /></span></>, yen(s.amount)],
            }))}
            note={<T m={{ ja: "それぞれの会社の有価証券報告書に書かれた金額です。グループ名で書かれたものは含みません。", en: "Amounts as each company’s own report states them. Mentions by group name are not included." }} />}
          />
        )}
      </div>
    </CompanySection>
  );
}

const holdingCells = (name: ReactNode, h: FilingHolding) => [name, yen(h.amount), yen(h.priorAmount), h.mutual === null ? "－" : h.mutual ? <T key="m" m={{ ja: "有", en: "Yes" }} /> : <T key="m" m={{ ja: "無", en: "No" }} />];
const HOLDING_HEADS = [
  <T key="a" m={{ ja: "当期末", en: "This year" }} />,
  <T key="p" m={{ ja: "前期末", en: "Last year" }} />,
  <T key="m" m={{ ja: "相互", en: "Mutual" }} />,
];

export function HoldingsSection({ tables }: { tables: CompanyFilingTables }) {
  const { own, holders } = tables;
  if (!own?.holdings && holders.length === 0) return null;
  return (
    <CompanySection
      id="holdings"
      eyebrow="Strategic shareholdings"
      title={<T m={{ ja: "政策保有株", en: "Strategic shareholdings" }} />}
      lead={<T m={{ ja: "値上がりや配当ではなく、取引関係などを理由に持っている上場株式です（有価証券報告書の「特定投資株式」）。金額は貸借対照表に載っている額です。", en: "Listed shares held for reasons such as business ties rather than for gains or dividends (“specified investment shares” in the annual securities report). Amounts are those on the balance sheet." }} />}
    >
      <RegistrationGate
        title={<T m={{ ja: "政策保有株の一覧", en: "Strategic shareholdings in detail" }} />}
        teaser={<T m={{ ja: "この会社が持つ株式と、この会社の株式を持つ会社。銘柄ごとの金額、前期末の金額、相互保有の有無", en: "Shares this company holds and companies that hold its shares: amounts this year and last, and whether the holding is mutual" }} />}
      >
        <div className="space-y-10">
          {own?.holdings && (
            <div>
              <Rows
                caption={<T m={{ ja: "この会社が持っている株式", en: "Shares this company holds" }} />}
                heads={[<T key="n" m={{ ja: "銘柄", en: "Issuer" }} />, ...HOLDING_HEADS]}
                rows={own.holdings.map((h, i) => ({ key: `${i}`, cells: holdingCells(<Name printed={h.name} />, h) }))}
                note={<><T m={{ ja: "提出会社が持つ分だけです（子会社が持つ分は含みません）。「－」は有報に「－」と印字された項目です。「相互」は、相手がこの会社の株式を持っているかどうかです。", en: "Held by the filing company itself, not its subsidiaries. “－” is as printed. Mutual: whether the issuer holds this company’s shares." }} /> <T m={LINK_NOTE} /></>}
              />
              <Source tables={own} />
            </div>
          )}
          {holders.length > 0 && (
            <Rows
              caption={<T m={{ ja: "この会社の株式を政策保有している会社", en: "Companies holding this one’s shares" }} />}
              heads={[<T key="n" m={{ ja: "会社", en: "Holder" }} />, ...HOLDING_HEADS]}
              rows={holders.map((x) => ({ key: x.company.id, cells: holdingCells(<Link href={`/companies/${x.company.id}`} className="link-ink"><L s={x.company.name} /></Link>, x.holding) }))}
              note={<T m={{ ja: "掲載企業の有価証券報告書に書かれた金額です。各社の決算日は異なります。", en: "From the annual securities reports of companies on this site; their year-ends differ." }} />}
            />
          )}
        </div>
      </RegistrationGate>
    </CompanySection>
  );
}

export function MarketSection({ tables }: { tables: CompanyFilingTables }) {
  const own = tables.own;
  if (!own?.price) return null;
  return (
    <CompanySection
      id="market"
      eyebrow="Market"
      title={<T m={{ ja: "市場：株価の年間の高値と安値", en: "Market: the year’s high and low share price" }} />}
      lead={<T m={{ ja: "有価証券報告書に印字された、事業年度ごとの最高株価と最低株価です。業績の数値とは別の種類の情報なので、分けて載せています。いまの株価や、株価を使った指標、値動きの見通しは扱いません。", en: "The highest and lowest share price of each fiscal year, as printed in the annual securities report. It is a different kind of information from business results, so it stands apart. Current prices, price-based ratios and outlooks are not covered." }} />}
    >
      <div className="max-w-xl">
        <Rows
          caption={<T m={{ ja: "最高株価と最低株価（円）", en: "High and low (yen)" }} />}
          heads={[<T key="p" m={{ ja: "決算年月", en: "Fiscal year end" }} />, <T key="h" m={{ ja: "最高", en: "High" }} />, <T key="l" m={{ ja: "最低", en: "Low" }} />]}
          rows={own.price.map((y) => ({ key: y.period, cells: [<F key="p" s={`${Number(y.period.slice(0, 4))}年${Number(y.period.slice(5))}月`} />, y.high, y.low] }))}
          note={<T m={{ ja: "数字と記号は印字のままです。1つの欄に2つの数字があるのは、株式分割の前後や市場の変更などで会社が書き分けたものです。株式分割の調整はしていないので、年度どうしをそのまま比べられないことがあります。意味は有報の注記で確かめてください。", en: "Figures and marks are as printed. Two figures in one cell are the company’s own, for example before and after a stock split or a change of market. No adjustment is made for splits, so years may not be directly comparable; the report’s notes explain each mark." }} />}
        />
        <Source tables={own} />
      </div>
    </CompanySection>
  );
}

export function OrdersSection({ tables }: { tables: CompanyFilingTables }) {
  const own = tables.own;
  if (!own?.orders) return null;
  const { segments, total, work } = own.orders;
  const rows = [...segments, ...(total ? [{ name: "合計", ...total }] : [])];
  return (
    <CompanySection
      id="orders"
      eyebrow="Orders"
      title={work ? <T m={{ ja: "受注工事高と繰越工事高", en: "Construction orders and work in hand" }} /> : <T m={{ ja: "受注高と受注残高", en: "Orders and order backlog" }} />}
      lead={work ? <T m={{ ja: "受注工事高は1年間に受注した工事の額、次期繰越工事高は受注した工事のうち期末にまだ完成していない分の額です（会社によって「受注高」「繰越高」とも書きます）。工事にかかわる事業の数字で、会社全体の売上高とは範囲が違うことがあります。", en: "Orders are the contracts won in the year; work in hand is the part of them not yet completed at the year-end. They cover only the construction businesses, so the scope can differ from total revenue." }} /> : <T m={{ ja: "受注高は1年間に受けた注文の額、受注残高は受けた注文のうち期末にまだ売上になっていない額です。注文を受けてから作る事業だけの数字で、会社全体の売上高とは範囲が違うことがあります。", en: "Orders are what customers ordered in the year; the backlog is the part not yet recognised as revenue at the year-end. They cover only businesses that work to order, so the scope can differ from total revenue." }} />}
    >
      <div className="max-w-2xl">
        <Rows
          caption={work === "company" ? <T m={{ ja: "提出会社だけの数字（子会社を含みません）", en: "The filing company alone, without its subsidiaries" }} /> : work ? <T m={{ ja: "有価証券報告書の「受注工事高・次期繰越工事高」", en: "Construction orders and work carried over, in the annual securities report" }} /> : <T m={{ ja: "有価証券報告書の「受注実績」", en: "“Orders received” in the annual securities report" }} />}
          heads={[<T key="n" m={{ ja: "区分", en: "Business" }} />, work ? <T key="o" m={{ ja: "受注工事高", en: "Orders" }} /> : <T key="o" m={{ ja: "受注高", en: "Orders" }} />, work ? <T key="b" m={{ ja: "次期繰越工事高", en: "Work in hand" }} /> : <T key="b" m={{ ja: "受注残高", en: "Backlog" }} />]}
          rows={rows.map((r, i) => ({ key: `${i}`, cells: [i === segments.length ? <T key="t" m={{ ja: "合計", en: "Total" }} /> : <L key="n" s={r.name} />, yen(r.orders), yen(r.backlog)] }))}
          note={
            <>
              {segments.length > 1 && !total && <T m={{ ja: "有報に合計の印字がないため、合計は載せていません。", en: "The report prints no total, so none is shown. " }} />}
              {segments.length === 0 && <T m={{ ja: "区分ごとの内訳は、出典の有報で確かめてください。", en: "See the report for the breakdown. " }} />}
              <T m={{ ja: "「－」は有報に「－」と印字された項目です。", en: "“－” is as printed." }} />
            </>
          }
        />
        <Source tables={own} />
      </div>
    </CompanySection>
  );
}

/** The rows the form prescribes, in English; a row a company worded itself stays as printed. */
function debtNameEn(name: string): string | null {
  const s = name.normalize("NFKC");
  const current = /^1年以?内/.test(s);
  if (/リース(債務|負債)/.test(s)) return current ? "Lease obligations due within a year" : "Lease obligations (excluding those due within a year)";
  if (/^短期借入金/.test(s)) return "Short-term borrowings";
  if (/^1年以?内.*長期借入金/.test(s)) return "Long-term borrowings due within a year";
  if (/^長期借入金/.test(s)) return "Long-term borrowings (excluding those due within a year)";
  if (/コマーシャル・?ペーパー/.test(s)) return "Commercial paper";
  if (/^その他(の)?有利子負債$/.test(s)) return "Other interest-bearing debt";
  return null;
}
/** 「長期借入金（１年以内に返済予定のものを除く。）」 heads a narrow column; the table beside it prints the whole name. */
const withoutScope = (name: string) => name.replace(/\s*[(（].*$/, "");
const DebtName = ({ name }: { name: string }) => <T m={{ ja: name, en: debtNameEn(name) ?? name }} />;

const REPAID_AFTER = [
  { ja: "1年超2年以内", en: "1–2 years" },
  { ja: "2年超3年以内", en: "2–3 years" },
  { ja: "3年超4年以内", en: "3–4 years" },
  { ja: "4年超5年以内", en: "4–5 years" },
];

/** 借入金等明細表 (JCE-388): balances, interest and due dates as printed. No ratio, no judgment of how heavy the debt is. */
export function BorrowingsSection({ tables, bonds }: { tables: CompanyFilingTables; bonds?: { opening: number; closing: number } }) {
  const own = tables.own;
  if (!own?.borrowings) return null;
  const { items, total, repayments } = own.borrowings;
  // A row printed 「－」 in both years says only that the form has such a line.
  const rows = items.filter((r) => r.opening !== null || r.closing !== null);
  return (
    <CompanySection
      id="borrowings"
      eyebrow="Borrowings"
      title={<T m={{ ja: "借入金と返済の予定", en: "Borrowings and when they fall due" }} />}
      lead={<T m={{ ja: "銀行などから借りているお金の残高と利率、返す時期です（有価証券報告書の「借入金等明細表」）。社債は別の表に書かれるので、合計には含みません。", en: "What the company owes to banks and other lenders, the interest rate and when it is due (the “schedule of borrowings” in the annual securities report). Bonds are listed in a separate schedule and are not in the total." }} />}
    >
      <div className="grid gap-10 md:grid-cols-2 [&>*]:min-w-0">
        <Rows
          caption={<T m={{ ja: "期末の残高", en: "Balance at year-end" }} />}
          heads={[<T key="n" m={{ ja: "区分", en: "Kind" }} />, <T key="c" m={{ ja: "当期末", en: "This year" }} />, <T key="o" m={{ ja: "前期末", en: "Last year" }} />]}
          rows={[
            ...rows.map((r, i) => ({
              key: `${i}`,
              cells: [
                <>
                  <DebtName name={r.name} />
                  {(r.rate || r.due) && (
                    <span className="figures block text-xs leading-5 text-muted-foreground">
                      {r.rate && <T m={{ ja: `平均利率 ${r.rate}%`, en: `Average rate ${r.rate}%` }} />}
                      {r.rate && r.due && " / "}
                      {r.due && <><T m={{ ja: "返済期限 ", en: "Due " }} />{r.due.normalize("NFKC").split(/\s*~\s*/).map((d, i) => <span key={i}>{i > 0 && "～"}<F s={d} /></span>)}</>}
                    </span>
                  )}
                </>,
                yen(r.closing),
                yen(r.opening),
              ],
            })),
            { key: "total", cells: [<T key="t" m={{ ja: "合計", en: "Total" }} />, yen(total.closing), yen(total.opening)] },
            // From the schedule of bonds (JCE-407): outside the total above, and said so in the lead.
            ...(bonds && bonds.opening + bonds.closing > 0 ? [{ key: "bonds", cells: [<T key="b" m={{ ja: "（別の表）社債", en: "Bonds (separate schedule)" }} />, yen(bonds.closing), yen(bonds.opening)] }] : []),
          ]}
          note={<T m={{ ja: "平均利率は、会社が期末の残高などをもとに計算して印字した値です。「－」は有報に「－」と印字された項目です。", en: "The average rate is the company’s own figure, based on balances such as those at year-end. “－” is as printed." }} />}
        />
        {repayments && (
          <Rows
            caption={<T m={{ ja: "返済の予定（期末から数えた年数）", en: "Repayments due, counted from the year-end" }} />}
            heads={[<T key="y" m={{ ja: "時期", en: "When" }} />, ...repayments.map((r, i) => <span key={i} className="whitespace-normal"><T m={{ ja: withoutScope(r.name), en: withoutScope(debtNameEn(r.name) ?? r.name) }} /></span>)]}
            rows={REPAID_AFTER.map((y, i) => ({ key: `${i}`, cells: [<T key="y" m={y} />, ...repayments.map((r) => yen(r.amounts[i]))] }))}
            note={<T m={{ ja: "1年以内に返す分と、5年を超えて返す分は、この表にはありません。", en: "Amounts due within a year or after five years are not in this table." }} />}
          />
        )}
      </div>
      <Source tables={own} />
    </CompanySection>
  );
}

/** 有形固定資産の所在地 (JCE-414): the regions as the company divides them, in its own order. */
export function RegionalAssetsSection({ tables }: { tables: CompanyFilingTables }) {
  const own = tables.own;
  const assets = own?.regionalAssets;
  if (!own || !assets) return null;
  return (
    <CompanySection
      id="regional-assets"
      eyebrow="Where assets stand"
      title={<T m={{ ja: "工場・店舗・設備がある地域", en: "Where its plants, shops and equipment stand" }} />}
      lead={<T m={{ ja: "土地・建物・機械など、形のある長く使う資産（有形固定資産）を、ある場所で分けた金額です。売上を地域で分けた金額とは別のものです。", en: "Property, plant and equipment — land, buildings, machines — divided by where it stands. This is not the same as sales by region." }} />}
    >
      {assets.state === "listed" ? (
        <div className="max-w-xl">
          <Rows
            caption={<T m={{ ja: "地域別の有形固定資産", en: "Property, plant and equipment by region" }} />}
            heads={[<T key="r" m={{ ja: "地域（会社の区分のまま）", en: "Region, as the company divides them" }} />, <T key="a" m={{ ja: "金額", en: "Amount" }} />]}
            rows={[
              ...assets.items.map((i) => ({ key: i.name, cells: [i.name.split("／").map((n, k) => <span key={n}>{k > 0 && "／"}<L s={n} /></span>), yen(i.amount)] })),
              { key: "total", cells: [<T key="t" m={{ ja: "合計", en: "Total" }} />, yen(assets.total)] },
            ]}
          />
        </div>
      ) : (
        <p className="text-sm leading-7">
          {assets.state === "mostly-japan"
            ? <T m={{ ja: "有形固定資産の90％超が日本にあるため、地域別の金額は有報に載っていません。", en: "More than 90% stands in Japan, so the report leaves out the amounts by region." }} />
            : <T m={{ ja: "日本の外に有形固定資産はないと、有報に書かれています。", en: "The report says that none of it stands outside Japan." }} />}
        </p>
      )}
      <Source tables={own} />
    </CompanySection>
  );
}

/**
 * 配当に関する事項 (JCE-417): the dividends of the year and when they take effect, and 配当性向 as the filing prints it (JCE-469).
 * No yield, and no view of the amount.
 */
export function DividendsSection({ tables }: { tables: CompanyFilingTables }) {
  const own = tables.own;
  const { dividends, payout } = own ?? {};
  if (!own || (!dividends && !payout)) return null;
  const kinds = new Set(dividends?.map((d) => d.kind)).size > 1;
  return (
    <CompanySection
      id="dividends"
      eyebrow="Dividends"
      title={dividends ? <T m={{ ja: "この1年の配当と、その総額", en: "Dividends for the year, and their total" }} /> : <T m={{ ja: "利益のうち配当にあてた割合", en: "Share of profit paid as dividends" }} />}
      lead={dividends
        ? <T m={{ ja: "配当は、会社が利益などから株主に配るお金です。基準日に株主だった人が受け取ります。ここには、基準日がこの事業年度に入る配当を載せています。", en: "A dividend is money a company distributes to its shareholders. It goes to those who held shares on the record date. These are the dividends whose record date falls in this fiscal year." }} />
        : <T m={{ ja: "配当は、会社が利益などから株主に配るお金です。", en: "A dividend is money a company distributes to its shareholders." }} />}
    >
      <div className="grid max-w-5xl gap-10 md:grid-cols-2 [&>*]:min-w-0">
        {dividends && <Rows
          caption={<T m={{ ja: "配当の基準日・1株あたりの額・総額", en: "Record date, amount per share and total" }} />}
          heads={[<T key="r" m={{ ja: "基準日", en: "Record date" }} />, <T key="p" m={{ ja: "1株あたり", en: "Per share" }} />, <T key="t" m={{ ja: "総額", en: "Total" }} />]}
          rows={dividends.map((d, i) => ({
            key: `${i}`,
            cells: [
              <>
                <F s={formatDateJa(d.record)} />
                {kinds && d.kind && <span className="block text-xs leading-5"><L s={d.kind} /></span>}
                <span className="block text-xs leading-5 text-muted-foreground"><T m={{ ja: "効力発生日 ", en: "Effective " }} /><F s={formatDateJa(d.effective)} /></span>
              </>,
              <T key="p" m={{ ja: `${d.perShare}円`, en: `¥${d.perShare}` }} />,
              yen(d.total),
            ],
          }))}
          note={<T m={{ ja: "効力発生日は、配当が払われ始める日です。有報の提出後の株主総会で決める予定の配当を含むことがあります。", en: "The effective date is when payment starts. Some may still have been awaiting a shareholders’ vote when the report was filed." }} />}
        />}
        {payout && <Rows
          caption={<T m={{ ja: "配当性向（印字のまま・新しい順）", en: "Payout ratio, as printed, newest first" }} />}
          heads={[<T key="y" m={{ ja: "事業年度の末日", en: "Year-end" }} />, <T key="r" m={{ ja: "配当性向", en: "Payout ratio" }} />]}
          rows={payout.map((y) => ({ key: y.period, cells: [<F key="p" s={formatDateJa(y.period)} />, y.ratio === null ? "－" : `${y.ratio.replace("-", "▲")}%`] }))}
          note={<T m={{ ja: "配当性向は、1株あたりの配当が1株あたりの純利益の何%にあたるかです。提出会社（単体）の欄の値で、グループ全体（連結）の利益に対する割合ではありません。「－」は有報の印字のままです。", en: "The dividend per share as a percentage of net income per share. It is the figure for the filing company alone, not a share of the group’s profit. “－” is as printed." }} />}
        />}
      </div>
      <Source tables={own} />
    </CompanySection>
  );
}

const SHARE_REASONS: Record<ShareChangeReason, { ja: string; en: string }> = {
  split: { ja: "株式分割", en: "Stock split" },
  consolidation: { ja: "株式併合", en: "Share consolidation" },
  cancellation: { ja: "自社株の消却", en: "Cancellation of own shares" },
  warrants: { ja: "新株予約権の行使", en: "Exercise of share options" },
  "third-party": { ja: "第三者割当", en: "Allotment to a third party" },
  "public-offering": { ja: "公募", en: "Public offering" },
  "restricted-stock": { ja: "役員・従業員への株式報酬", en: "Stock compensation" },
  exchange: { ja: "株式交換・株式交付", en: "Share exchange" },
  merger: { ja: "合併", en: "Merger" },
  "class-conversion": { ja: "種類株式の取得・転換", en: "Conversion of class shares" },
};

/** 発行済株式総数の推移 (JCE-418): newest first. The reason is what the company's own note names. */
export function ShareCountSection({ tables }: { tables: CompanyFilingTables }) {
  const own = tables.own;
  const history = own?.shareHistory;
  if (!own || !history) return null;
  const shares = (n: number) => <T m={{ ja: `${n.toLocaleString("ja-JP")}株`, en: n.toLocaleString("en-US") }} />;
  return (
    <CompanySection
      id="share-count"
      eyebrow="Share count"
      title={<T m={{ ja: "株式の数はどう変わったか", en: "How the number of shares has changed" }} />}
      lead={<T m={{ ja: "会社が発行した株式の総数の増減です。株式分割では、1株が何株かに分かれるだけで、株主が持つ会社の割合は変わりません。新しい株式を発行すると、もとの株主の割合は下がります。", en: "Changes in the total number of shares issued. A split only divides each share, so each holder’s part of the company stays the same. Issuing new shares lowers the part that existing holders have." }} />}
    >
      {history.items.length === 0 ? (
        <p className="text-sm leading-7"><T m={{ ja: `発行済株式の総数は${history.total.toLocaleString("ja-JP")}株です。有価証券報告書の表に、株式数の増減は書かれていません。`, en: `${history.total.toLocaleString("en-US")} shares are issued. The report’s table shows no change in the number.` }} /></p>
      ) : (
        <div className="max-w-3xl">
          <Rows
            caption={<T m={{ ja: "発行済株式の総数の増減（新しい順）", en: "Changes in shares issued, newest first" }} />}
            heads={[<T key="w" m={{ ja: "時期と理由", en: "When and why" }} />, <T key="c" m={{ ja: "増減", en: "Change" }} />, <T key="t" m={{ ja: "変わった後の総数", en: "Total after" }} />]}
            rows={[...history.items].reverse().map((i, n) => ({
              key: `${n}`,
              cells: [
                <>
                  <F s={i.when} />
                  {i.reasons && <span className="block text-xs leading-5 text-muted-foreground">{i.reasons.map((r, k) => <span key={r}>{k > 0 && <T m={{ ja: "・", en: ", " }} />}<T m={SHARE_REASONS[r]} /></span>)}</span>}
                </>,
                <span key="c">{i.change > 0 ? "+" : "−"}{shares(Math.abs(i.change))}</span>,
                shares(i.total),
              ],
            }))}
            note={<T m={{ ja: "理由は、会社が表の注記に書いた言葉から分けています。理由のない行は、有価証券報告書の注記で確かめてください。期末の後の増減は含みません。", en: "Reasons are taken from the company’s own notes to the table. For a row without one, see the report. Changes after the year-end are not included." }} />}
          />
        </div>
      )}
      <Source tables={own} />
    </CompanySection>
  );
}

/** 決議による自己株式の取得 (JCE-420), newest decision first. Shares and yen as printed: no price per share is worked out from them. */
export function BuybacksSection({ tables }: { tables: CompanyFilingTables }) {
  const own = tables.own;
  const buybacks = own?.buybacks;
  if (!own || !buybacks) return null;
  const earlier = buybacks.some((b) => b.before.shares > 0);
  const amount = ({ shares, yen: paid }: SharesAndYen) =>
    shares === 0 ? <T m={{ ja: "なし", en: "None" }} /> : (
      <>
        {yen(paid)}
        <span className="block text-xs leading-5 text-muted-foreground"><T m={{ ja: `${shares.toLocaleString("ja-JP")}株`, en: `${shares.toLocaleString("en-US")} shares` }} /></span>
      </>
    );
  return (
    <CompanySection
      id="buybacks"
      eyebrow="Share buybacks"
      title={<T m={{ ja: "自社株買い：決めた上限と、買った分", en: "Share buybacks: the limit set and what was bought" }} />}
      lead={<T m={{ ja: "自社株買いは、会社が自分の会社の株式を株主から買い取ることです。会社は先に、買う株数と金額の上限、買う期間を決めます。上限まで買うとは限りません。", en: "In a buyback, a company buys its own shares from its shareholders. It first sets a limit on the number and amount, and a period. It need not buy up to the limit." }} />}
    >
      <div className="max-w-3xl">
        <Rows
          caption={<T m={{ ja: "決議ごとの上限と取得（新しい順）", en: "Limit and purchases by decision, newest first" }} />}
          heads={[<T key="d" m={{ ja: "決めた日と買う期間", en: "Decided, and period" }} />, <T key="l" m={{ ja: "上限", en: "Limit" }} />, <T key="y" m={{ ja: "この年度に買った分", en: "Bought in the year" }} />]}
          rows={[...buybacks].reverse().map((b, n) => ({
            key: `${n}`,
            cells: [
              <>
                <F s={formatDateJa(b.decided)} />
                <span className="block text-xs leading-5 text-muted-foreground"><F s={formatDateJa(b.from)} />{b.to !== b.from && <><T m={{ ja: "から", en: " to " }} /><F s={formatDateJa(b.to)} /></>}</span>
                {b.before.shares > 0 && <span className="block text-xs leading-5 text-muted-foreground"><T m={{ ja: `前の年度までに${b.before.shares.toLocaleString("ja-JP")}株、`, en: `${b.before.shares.toLocaleString("en-US")} shares in earlier years, ` }} />{yen(b.before.yen)}</span>}
              </>,
              <span key="l">{amount(b.limit)}</span>,
              b.decided > own.periodEnd ? <T key="y" m={{ ja: "期末の後に決議", en: "Decided after year-end" }} /> : <span key="y">{amount(b.year)}</span>,
            ],
          }))}
          note={<T m={{ ja: `取締役会などの決議で買う分だけを載せています。単元未満株の買い取りなどは含みません。期末の後に買った分も含みません。${earlier ? "同じ決議で前の年度に買った分は、日付の下に書いています。" : ""}`, en: `Only purchases made under a decision of the board or a shareholders’ meeting. Odd-lot purchases and purchases after the year-end are not included.${earlier ? " What was bought in earlier years under the same decision is written below the date." : ""}` }} />}
        />
      </div>
      <Source tables={own} />
    </CompanySection>
  );
}

/** 主要な設備の状況 (JCE-421), largest book value first. */
export function FacilitiesSection({ tables }: { tables: CompanyFilingTables }) {
  const own = tables.own;
  const facilities = own?.facilities;
  if (!own || !facilities) return null;
  const { items, count } = facilities;
  const staffed = items.some((f) => f.employees !== null);
  return (
    <CompanySection
      id="facilities"
      eyebrow="Main sites"
      title={<T m={{ ja: "主な設備と拠点", en: "Main sites and facilities" }} />}
      lead={<T m={{ ja: "本社・工場・店舗など、会社が主な設備として有価証券報告書に書いたものです。帳簿価額は、買った値段から、使って減った価値を引いた会計上の金額です。今売れる値段ではありません。", en: "Head offices, plants, shops and other sites the company lists as its main facilities. Book value is the purchase cost less the value used up so far. It is not what the site would sell for today." }} />}
    >
      <div className="max-w-3xl">
        <Rows
          caption={<T m={{ ja: "帳簿価額の大きい順", en: "Largest book value first" }} />}
          heads={[<T key="w" m={{ ja: "拠点と設備", en: "Site and facility" }} />, <T key="b" m={{ ja: "帳簿価額", en: "Book value" }} />, ...(staffed ? [<T key="e" m={{ ja: "従業員", en: "Employees" }} />] : [])]}
          rows={items.map((f, i) => ({
            key: `${i}`,
            cells: [
              <>
                <L s={f.where} />
                {f.what && <span className="block text-xs leading-5 text-muted-foreground"><L s={f.what} /></span>}
                {f.company && <span className="block text-xs leading-5 text-muted-foreground"><L s={f.company} /></span>}
              </>,
              yen(f.book),
              ...(staffed ? [f.employees === null ? "－" : <T key="e" m={{ ja: `${f.employees.toLocaleString("ja-JP")}人`, en: f.employees.toLocaleString("en-US") }} />] : []),
            ],
          }))}
          note={<T m={{ ja: `${count > items.length ? `有価証券報告書の表にある${count}件のうち、大きい${items.length}件です。` : ""}帳簿価額が書かれていない設備（借りているものなど）は含まないことがあります。名前と場所は有報の表記のままです。「－」は従業員数が書かれていない拠点です。`, en: `${count > items.length ? `The ${items.length} largest of ${count} in the report’s tables. ` : ""}Facilities without a book value, such as rented ones, may not be included. Names and places are as printed, in Japanese. “－” means the report gives no number of employees.` }} />}
        />
      </div>
      <Source tables={own} />
    </CompanySection>
  );
}

const LOAN_CLASSES = [
  { key: "bankrupt", ja: "破産更生債権など", en: "Bankrupt or in effect bankrupt", noteJa: "倒産した、または実質的に倒産している相手への貸出", noteEn: "Borrowers that have failed or are in effect failed" },
  { key: "doubtful", ja: "危険債権", en: "Doubtful", noteJa: "倒産はしていないが、元本や利息を受け取れない可能性が高い貸出", noteEn: "Not failed, but full repayment is unlikely" },
  { key: "special", ja: "要管理債権", en: "Needs special attention", noteJa: "3か月以上の延滞や、返済条件をゆるめた貸出", noteEn: "Three months or more overdue, or with eased terms" },
  { key: "normal", ja: "正常債権", en: "Normal", noteJa: "上の3つに当たらない貸出", noteEn: "None of the above" },
] as const;

/** 銀行の自己資本比率と資産の査定 (JCE-422): figures only a bank's filing has. Never ranked, and never called safe or unsafe. */
export function BankFiguresSection({ tables }: { tables: CompanyFilingTables }) {
  const own = tables.own;
  const capital = own?.capitalRatio;
  const loans = own?.loanClasses;
  if (!own || (!capital && !loans)) return null;
  const ratios = [
    { key: "ratio" as const, m: capital?.basis === "国際統一基準" ? { ja: "総自己資本比率", en: "Total capital ratio" } : { ja: "自己資本比率", en: "Capital ratio" } },
    { key: "tier1" as const, m: { ja: "Tier1比率", en: "Tier 1 ratio" } },
    { key: "cet1" as const, m: { ja: "普通株式等Tier1比率", en: "Common equity Tier 1 ratio" } },
  ].filter(({ key }) => capital?.periods.some((p) => p[key] !== undefined));
  const on = (date: string) => <F key={date} s={formatDateJa(date)} />;
  return (
    <CompanySection
      id="bank-figures"
      eyebrow="Bank figures"
      title={<T m={{ ja: "銀行ならではの数字", en: "Figures specific to a bank" }} />}
      lead={<T m={{ ja: "銀行は、預かったお金を貸して利息を得ます。貸したお金が返らないときの備えがどれだけあるか（自己資本比率）と、貸したお金がどんな状態か（資産の査定）を、国の決まりにそって公表しています。", en: "A bank lends the money it takes in and earns interest. Under Japanese rules it reports how much capital it holds against losses (the capital ratio) and what condition its loans are in (loan classification)." }} />}
    >
      <div className="max-w-3xl space-y-8">
        {capital && (
          <Rows
            caption={<T m={{ ja: `${capital.scope}・${capital.basis}`, en: `${capital.scope === "連結" ? "Consolidated" : "Bank alone"}, ${capital.basis === "国内基準" ? "domestic standard" : "international standard"}` }} />}
            heads={[<T key="i" m={{ ja: "比率", en: "Ratio" }} />, ...capital.periods.map((p) => on(p.date))]}
            rows={ratios.map(({ key, m }) => ({ key, cells: [<T key="m" m={m} />, ...capital.periods.map((p) => (p[key] === undefined ? "－" : `${p[key]}%`))] }))}
            note={<T m={{ ja: `銀行の決まりで計算する比率で、貸借対照表から計算する「自己資本比率」とは別のものです。最低の水準は、${capital.basis === "国内基準" ? "主に国内だけで営業する銀行の「国内基準」で4%" : "主に海外にも営業拠点を持つ銀行の「国際統一基準」で8%（総自己資本比率）"}です。基準が違う銀行とは、そのまま比べられません。`, en: `Calculated under banking rules; it differs from the equity ratio taken from the balance sheet. The minimum is ${capital.basis === "国内基準" ? "4% under the domestic standard, mainly for banks operating only in Japan" : "8% (total capital ratio) under the international standard, mainly for banks with overseas branches"}. Ratios under different standards are not directly comparable.` }} />}
          />
        )}
        {loans?.map((bank, i) => (
          <Rows
            key={bank.bank ?? i}
            caption={<>{bank.bank && <><L s={bank.bank} /><T m={{ ja: "　", en: ": " }} /></>}<T m={{ ja: "貸出などの状態（銀行単体）", en: "Condition of loans (bank alone)" }} /></>}
            heads={[<T key="c" m={{ ja: "区分", en: "Class" }} />, ...bank.periods.map((p) => on(p.date))]}
            rows={LOAN_CLASSES.map((c) => ({ key: c.key, cells: [<><T m={{ ja: c.ja, en: c.en }} /><span className="block text-xs leading-5 text-muted-foreground"><T m={{ ja: c.noteJa, en: c.noteEn }} /></span></>, ...bank.periods.map((p) => yen(p[c.key]))] }))}
            note={i === loans.length - 1 ? <T m={{ ja: "金額は、会社が書いた単位（億円や百万円）で丸められています。0は、その単位に満たない場合も含みます。", en: "Amounts are rounded to the unit the company uses (¥100 million or ¥1 million). Zero includes amounts smaller than that unit." }} /> : undefined}
          />
        ))}
      </div>
      <Source tables={own} />
    </CompanySection>
  );
}

/** 設備の新設計画 (JCE-415): what the company says it will build or buy, in its own rows. No sum and no progress rate. */
export function FacilityPlansSection({ tables }: { tables: CompanyFilingTables }) {
  const own = tables.own;
  const plans = own?.facilityPlans;
  if (!own || !plans) return null;
  const paid = plans.some((p) => p.paid !== null);
  return (
    <CompanySection
      id="facility-plans"
      eyebrow="Planned investment"
      title={<T m={{ ja: "これからつくる・買う設備", en: "What it plans to build or buy" }} />}
      lead={<T m={{ ja: "工場・店舗・システムなど、会社が有価証券報告書に書いた設備投資の計画です。書いた時点の予定なので、金額や時期は後から変わることがあります。", en: "Planned investment in plants, shops, systems and other equipment, as the company wrote it in its annual securities report. Amounts and dates were plans at that time and can change." }} />}
    >
      <div className="max-w-3xl">
        <Rows
          caption={<T m={{ ja: "設備の新設計画", en: "New facilities planned" }} />}
          heads={[<T key="w" m={{ ja: "設備と場所", en: "Facility and place" }} />, <T key="t" m={{ ja: "予定の総額", en: "Planned total" }} />, ...(paid ? [<T key="p" m={{ ja: "支払済み", en: "Paid so far" }} />] : [])]}
          rows={plans.map((p, i) => ({
            key: `${i}`,
            cells: [
              <>
                <L s={p.what ?? p.where ?? "－"} />
                {p.what && p.where && <span className="block text-xs leading-5 text-muted-foreground"><L s={p.where} /></span>}
                {(p.start || p.end) && (
                  <span className="block text-xs leading-5 text-muted-foreground">
                    {p.start && <><T m={{ ja: "着手 ", en: "Start: " }} /><F s={p.start} /></>}
                    {p.start && p.end && "　"}
                    {p.end && <><T m={{ ja: "完了予定 ", en: "Due: " }} /><F s={p.end} /></>}
                  </span>
                )}
              </>,
              yen(p.total),
              ...(paid ? [yen(p.paid)] : []),
            ],
          }))}
          note={<T m={{ ja: "「－」は、有報に「－」や「未定」と印字された項目です。設備の名前と場所は有報の表記のままです。", en: "“－” is where the report prints “－” or “undecided”. Names and places are as printed, in Japanese." }} />}
        />
      </div>
      <Source tables={own} />
    </CompanySection>
  );
}

const OFFICERS: Record<OfficerCategory, { ja: string; en: string }> = {
  DirectorsExcludingOutsideDirectorsMember: { ja: "取締役（社外取締役を除く）", en: "Directors (excluding outside directors)" },
  DirectorsExcludingAuditAndSupervisoryCommitteeMembersAndOutsideDirectorsMember: { ja: "取締役（監査等委員・社外取締役を除く）", en: "Directors (excluding audit and supervisory committee members and outside directors)" },
  DirectorsAppointedAsAuditAndSupervisoryCommitteeMembersExcludingOutsideDirectorsMember: { ja: "監査等委員である取締役（社外取締役を除く）", en: "Audit and supervisory committee members (excluding outside directors)" },
  CorporateAuditorsExcludingOutsideCorporateAuditorsMember: { ja: "監査役（社外監査役を除く）", en: "Corporate auditors (excluding outside auditors)" },
  ExecutiveOfficersMember: { ja: "執行役", en: "Executive officers" },
  OutsideDirectorsMember: { ja: "社外取締役", en: "Outside directors" },
  OutsideCorporateAuditorsMember: { ja: "社外監査役", en: "Outside corporate auditors" },
  OutsideDirectorsAndOtherOfficersMember: { ja: "社外役員", en: "Outside officers" },
};

/** 役員と監査 (JCE-410): counts and amounts as filed. No average per person, no comparison, no view of whether they are right. */
export function GovernanceSection({ tables }: { tables: CompanyFilingTables }) {
  const own = tables.own;
  if (!own?.governance && !own?.auditMatters) return null;
  const { officers, pay, audit } = own.governance ?? {};
  const people = (n: number | null) => (n === null ? "－" : <T m={{ ja: `${n}人`, en: `${n}` }} />);
  return (
    <CompanySection
      id="governance"
      eyebrow="Officers and audit"
      title={<T m={{ ja: "役員の人数・報酬と監査の費用", en: "Officers, their pay and the cost of the audit" }} />}
      lead={<T m={{ ja: "会社を経営する役員と、決算書を外から点検する監査法人（公認会計士）についての数字です。有価証券報告書の記載を写しています。", en: "Figures on the officers who run the company and on the audit firm that checks its accounts, copied from the annual securities report." }} />}
    >
      <div className="grid gap-10 md:grid-cols-2 [&>*]:min-w-0">
        {pay && (
          <Rows
            caption={<T m={{ ja: "役員の報酬（区分ごとの総額）", en: "Officers’ pay, total for each group" }} />}
            heads={[<T key="c" m={{ ja: "区分", en: "Group" }} />, <T key="n" m={{ ja: "人数", en: "People" }} />, <T key="a" m={{ ja: "総額", en: "Total" }} />]}
            rows={pay.map((p) => ({ key: p.category, cells: [<T key="c" m={OFFICERS[p.category]} />, people(p.people), yen(p.amount)] }))}
            note={<T m={{ ja: "人数は、その期に報酬を受けた役員の数です。期の途中で退いた人を含むことがあります。社外役員は、会社の外から選ばれた取締役と監査役です。", en: "The number of officers paid during the year, which can include those who left during it. Outside officers are directors and auditors chosen from outside the company." }} />}
          />
        )}
        <div>
          {officers && (
            <Rows
              caption={<T m={{ ja: "役員の男女別の人数（有報の提出日時点）", en: "Officers by gender, on the day the report was filed" }} />}
              heads={[<span key="g" className="sr-only"><T m={{ ja: "性別", en: "Gender" }} /></span>, <T key="n" m={{ ja: "人数", en: "People" }} />]}
              rows={[
                { key: "men", cells: [<T key="m" m={{ ja: "男性", en: "Men" }} />, people(officers.men)] },
                { key: "women", cells: [<T key="w" m={{ ja: "女性", en: "Women" }} />, people(officers.women)] },
              ]}
            />
          )}
          {audit && (
            <div className={officers ? "mt-10" : undefined}>
              <Rows
                caption={<T m={{ ja: "監査法人に払った報酬（連結子会社の分を含む）", en: "Fees paid to the audit firm, consolidated subsidiaries included" }} />}
                heads={[<T key="k" m={{ ja: "種類", en: "Kind" }} />, <T key="c" m={{ ja: "当期", en: "This year" }} />, ...(audit.previous ? [<T key="p" m={{ ja: "前期", en: "Last year" }} />] : [])]}
                rows={[
                  { key: "audit", cells: [<T key="a" m={{ ja: "監査の仕事", en: "Audit" }} />, yen(audit.audit), ...(audit.previous ? [yen(audit.previous.audit)] : [])] },
                  { key: "other", cells: [<T key="o" m={{ ja: "監査以外の仕事", en: "Other work" }} />, yen(audit.other), ...(audit.previous ? [yen(audit.previous.other)] : [])] },
                ]}
                note={<T m={{ ja: "「－」は有報に「－」と印字された項目です。", en: "“－” is as printed." }} />}
              />
            </div>
          )}
        </div>
      </div>
      {own.auditMatters && (
        <div className="mt-10 max-w-3xl">
          <h3 className="text-xs font-semibold tracking-[0.12em] text-muted-foreground"><T m={{ ja: "監査法人がとくに重要と判断して確かめた点（監査上の主要な検討事項）", en: "What the audit firm judged most significant to check (key audit matters)" }} /></h3>
          {own.auditMatters.length > 0 ? (
            <ul className="mt-2 divide-y divide-border border-y border-border text-sm">
              {own.auditMatters.map((m) => <li key={m} lang="ja" className="py-2 leading-6">{m}</li>)}
            </ul>
          ) : (
            <p className="mt-2 text-sm leading-7"><T m={{ ja: "監査報告書に、書くべき点はないと記載されています。", en: "The audit report states that there is none to report." }} /></p>
          )}
          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            <T m={{ ja: "見積もりや判断が大きく入る項目が選ばれます。問題があったという意味ではありません。", en: "These are usually items that rest on estimates and judgement. Being listed does not mean that something was wrong. Titles are shown in Japanese, as printed." }} />{" "}
            <Link href="/audit-matters" className="link-ink"><T m={{ ja: "ほかの会社の検討事項を探す", en: "Search other companies’ matters" }} /></Link>
          </p>
        </div>
      )}
      {own.governance && !pay && <p className="mt-4 text-xs leading-5 text-muted-foreground"><T m={{ ja: "役員の報酬の表は、この会社の分をデータとして読み取れていません。下の有報で確かめられます。", en: "This company’s table of officers’ pay could not be read as data; it is in the report below." }} /></p>}
      <Source tables={own} />
    </CompanySection>
  );
}

/** 会社が掲げた目標と実績 (JCE-377): the company's own table, uninterpreted — no achievement rate is computed and none is judged. */
export function PlansSection({ tables }: { tables: CompanyFilingTables }) {
  const own = tables.own;
  if (!own?.plans) return null;
  const table = ({ lead, rows: [head, ...rows], omitted }: NonNullable<Own["plans"]>[number], key: number) => (
    <div key={key} className="mt-6 first:mt-0">
      {lead.map((t, i) => <p key={i} lang="ja" className="text-sm leading-6 text-muted-foreground">{t}</p>)}
      {head.length > 3 && <p className="mt-2 text-xs text-muted-foreground sm:hidden"><T m={{ ja: "表は横に動かせます。", en: "The table scrolls sideways." }} /></p>}
      {/* As wide as the company printed it: on a phone the table scrolls, the page does not. */}
      <div className="mt-2 overflow-x-auto" tabIndex={0} role="region" aria-label="有価証券報告書の目標と実績の表">
        <table className="w-full text-sm" style={{ minWidth: `${8 + (head.length - 1) * 6}rem` }}>
          <thead className="text-xs text-muted-foreground">
            <tr className="border-b border-border">
              {head.map((h, i) => <th key={i} scope="col" className={`py-2 align-bottom font-normal ${i === 0 ? "w-32 pr-3 text-left" : "pl-3 text-right"}`}><L s={h} /></th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, n) => (
              <tr key={n} className="border-b border-border/60 align-top">
                {r.map((c, i) => i === 0
                  ? <th key={i} scope="row" className="py-2 pr-3 text-left font-normal"><L s={c} /></th>
                  : <td key={i} className="figures py-2 pl-3 text-right"><F s={c} /></td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {omitted && <p className="mt-2 text-xs leading-5 text-muted-foreground"><T m={{ ja: `ほかに${omitted}行あります（ROE・ROAや株価を使う指標など、この欄に載せない項目）。出典の有報で確かめられます。`, en: `The report prints ${omitted} more row(s): measures this section does not carry, such as ROE, ROA or share-price measures.` }} /></p>}
    </div>
  );
  return (
    <CompanySection
      id="plans"
      eyebrow="Targets and results"
      title={<T m={{ ja: "会社が掲げた目標と実績", en: "The company’s own targets and results" }} />}
      lead={<T m={{ ja: "有価証券報告書で、会社が目標や計画を実績と並べて示している表です。数値も書き方も有報のままで、達成したかどうかの判定はしていません。", en: "Tables in which the company sets its targets or plans beside its results. Figures and wording are as printed; this site does not judge whether a target was met." }} />}
    >
      <div className="max-w-3xl">
        {own.plans.slice(0, 2).map(table)}
        {own.plans.length > 2 && (
          <details className="mt-4">
            <summary className="min-h-11 cursor-pointer py-3 text-sm text-muted-foreground hover:text-foreground"><T m={{ ja: `残り${own.plans.length - 2}つの表を見る`, en: `Show the other ${own.plans.length - 2} tables` }} /></summary>
            {own.plans.slice(2).map(table)}
          </details>
        )}
        <p className="mt-3 text-xs leading-5 text-muted-foreground"><T m={{ ja: "目標や計画は会社が決めたもので、将来の結果を約束するものではありません。", en: "Targets and plans are the company’s own and do not promise future results." }} /></p>
        <Source tables={own} />
      </div>
    </CompanySection>
  );
}
