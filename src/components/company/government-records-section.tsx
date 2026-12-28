import { T } from "@/components/i18n/t";
import type { GbizRecords } from "@/lib/content/schemas";
import { formatDateJa } from "@/lib/utils/format";
import { CompanySection } from "./company-section";
import { RegistrationGate } from "./registration-gate";

const URL = "https://info.gbiz.go.jp/";
const num = (n: number) => n.toLocaleString("ja-JP");
const heading = "text-xs font-semibold tracking-[0.12em] text-muted-foreground";
const note = "mt-2 text-xs leading-5 text-muted-foreground";

type Award = NonNullable<GbizRecords["commendation"]>[number];
type Contract = NonNullable<GbizRecords["procurement"]>["recent"][number];

function Awards({ rows }: { rows: Award[] }) {
  return (
    <ul className="mt-2 divide-y divide-border/60">
      {rows.map((r) => (
        <li key={`${r.title}-${r.issuer}-${r.detail ?? ""}`} className="py-2.5 text-sm leading-6">
          {r.title}
          {r.detail && <span>（{r.detail}）</span>}
          <span className="mt-0.5 block text-xs text-muted-foreground">
            {r.years.length > 0 ? <T m={{ ja: `${r.years.join("・")}年`, en: r.years.join(", ") }} /> : <T m={{ ja: "年の記載なし", en: "No year given" }} />}
            {r.issuer && `　${r.issuer}`}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Contracts({ rows }: { rows: Contract[] }) {
  return (
    <ul className="mt-2 divide-y divide-border/60">
      {rows.map((r, i) => (
        <li key={i} className="py-2.5 text-sm leading-6">
          <span className="[overflow-wrap:anywhere]">{r.title}</span>
          <span className="mt-0.5 block text-xs text-muted-foreground">
            <T
              m={{
                ja: `受注日 ${formatDateJa(r.date)}　落札価格 ${r.price === null ? "記載なし" : `${num(r.price)}円`}　${r.buyer}`,
                en: `${r.date} · ${r.price === null ? "price not given" : `¥${num(r.price)}`} · ${r.buyer}`,
              }}
            />
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * 表彰・認定・国の調達 (JCE-447), as gBizINFO publishes them: a source of its own, apart from the filing, the company's
 * announcements and しょくばらぼ. Counts and lists only — no total of prices, no ranking. Behind the free registration
 * like the patents and subsidies beside it (JCE-446).
 */
export function GovernmentRecordsSection({ data }: { data: GbizRecords & { asOf: string } }) {
  const { commendation, certification, procurement } = data;
  const most = procurement ? Math.max(...procurement.byYear.map((y) => y.count)) : 1;
  return (
    <CompanySection
      id="government-records"
      eyebrow="Government records"
      title={<T m={{ ja: "表彰・認定・国の調達", en: "Awards, registrations and government contracts" }} />}
      lead={
        <T
          m={{
            ja: "国が公表している、この会社への表彰、国への届出や認定、国から受けた仕事の記録です。有価証券報告書や会社の発表とは別の出典です。",
            en: "Awards to this company, its registrations with the state, and work the state ordered from it, as the government publishes them — a different source from its securities report and its own announcements.",
          }}
        />
      }
    >
      <p className="text-xs leading-5 text-muted-foreground">
        <T m={{ ja: "出典：「Gビズインフォ」（経済産業省）", en: "Source: gBizINFO (Ministry of Economy, Trade and Industry) " }} />
        <a href={URL} target="_blank" rel="noopener noreferrer" className="link-ink">
          {URL}
        </a>
        <T
          m={{
            ja: `　取得日：${formatDateJa(data.asOf)}。「Gビズインフォ」（経済産業省）のデータを加工して作成しています。`,
            en: `. Retrieved ${data.asOf}. Processed from gBizINFO data; titles are as published, in Japanese.`,
          }}
        />
      </p>
      {data.recordedName && (
        <p className={note}>
          <T m={{ ja: `Gビズインフォでは、同じ法人番号の会社名が「${data.recordedName}」になっています。`, en: `gBizINFO lists the same corporate number under the name “${data.recordedName}”.` }} />
        </p>
      )}
      <div className="mt-6 max-w-3xl">
        <RegistrationGate
          title={<T m={{ ja: "表彰・認定・国の調達", en: "Awards, registrations and government contracts" }} />}
          teaser={<T m={{ ja: "国による表彰と認定、国への届出、国や独立行政法人から受けた仕事", en: "Awards, registrations, and work for ministries and public agencies" }} />}
        >
          <div className="space-y-10">
            {commendation && (
              <div>
                <h3 className={heading}><T m={{ ja: "表彰", en: "Awards" }} /></h3>
                <Awards rows={commendation} />
                <p className={note}>
                  <T
                    m={{
                      ja: "名称・区分・発行元は、元のデータの記載のままです。過去の記録を含み、いまも続いているとは限りません。",
                      en: "Titles, classes and issuers are as recorded. Past records are included and may no longer apply.",
                    }}
                  />
                </p>
              </div>
            )}
            {certification && (
              <div>
                <h3 className={heading}><T m={{ ja: "届出・認定", en: "Registrations and certifications" }} /></h3>
                <Awards rows={certification} />
                <p className={note}>
                  <T
                    m={{
                      ja: "年は届出や認定の日の年です。更新のたびに記録されるものがあり、いまも有効とは限りません。",
                      en: "Years are those of the registration or certification. Some are recorded at each renewal, and they may no longer be in force.",
                    }}
                  />
                </p>
              </div>
            )}
            {procurement && (
              <div>
                <h3 className={heading}><T m={{ ja: "国の調達", en: "Government contracts" }} /></h3>
                <p className="mt-3 text-sm leading-7">
                  <T
                    m={{
                      ja: `国や独立行政法人などから受けた仕事が、${num(procurement.total)}件収録されています。`,
                      en: `${num(procurement.total)} ${procurement.total === 1 ? "contract" : "contracts"} with ministries and public agencies on record.`,
                    }}
                  />
                </p>
                <p className={note}>
                  <T
                    m={{
                      ja: "収録はデータの提供がある機関の分だけで、子会社の受注は含みません。価格は元のデータの記載のままで、単価契約や複数の会社で受けた契約も含まれるため、合計は出していません。",
                      en: "Only agencies that provide data are covered, and subsidiaries’ contracts are not included. Prices are as recorded and include unit-price and joint contracts, so no total is shown.",
                    }}
                  />
                </p>
                {procurement.byYear.length > 1 && (
                  <div className="mt-5">
                    <h4 className={heading}><T m={{ ja: "受注年別の件数", en: "By year of the order" }} /></h4>
                    <ul className="mt-3 space-y-1.5">
                      {procurement.byYear.map((y) => (
                        <li key={y.year} className="flex items-center gap-3 text-sm">
                          <span className="figures w-14 shrink-0 text-muted-foreground"><T m={{ ja: `${y.year}年`, en: `${y.year}` }} /></span>
                          <span aria-hidden className="h-3.5 rounded-sm bg-navy/80" style={{ width: `${Math.max(2, (y.count / most) * 55)}%` }} />
                          <span className="figures">{num(y.count)}</span>
                        </li>
                      ))}
                    </ul>
                    {procurement.byYear.at(-1)!.year === Number(data.asOf.slice(0, 4)) && (
                      <p className={note}><T m={{ ja: `${data.asOf.slice(0, 4)}年は、取得日までに公表された分です。`, en: `${data.asOf.slice(0, 4)} covers what had been published by the retrieval date.` }} /></p>
                    )}
                  </div>
                )}
                {procurement.buyers.length > 1 && (
                  <div className="mt-5">
                    <h4 className={heading}><T m={{ ja: "件数の多い発注元", en: "Buyers with the most contracts" }} /></h4>
                    <ul className="mt-3 flex flex-wrap gap-2">
                      {procurement.buyers.map((b) => (
                        <li key={b.name} className="rounded-2xl border border-border px-3 py-1 text-sm">
                          {b.name}<span className="figures text-muted-foreground"> {num(b.count)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="mt-5">
                  <h4 className={heading}><T m={{ ja: "新しい順", en: "Newest" }} /></h4>
                  <Contracts rows={procurement.recent} />
                </div>
                {procurement.largest.length > 0 && (
                  <div className="mt-5">
                    <h4 className={heading}><T m={{ ja: "落札価格の大きい順", en: "Largest by price" }} /></h4>
                    <Contracts rows={procurement.largest} />
                  </div>
                )}
              </div>
            )}
          </div>
        </RegistrationGate>
      </div>
    </CompanySection>
  );
}
