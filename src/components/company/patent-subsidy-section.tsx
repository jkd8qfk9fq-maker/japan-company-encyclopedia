import { T } from "@/components/i18n/t";
import type { GbizPatentSubsidy } from "@/lib/content/schemas";
import { formatDateJa } from "@/lib/utils/format";
import { CompanySection } from "./company-section";
import { RegistrationGate } from "./registration-gate";

const URL = "https://info.gbiz.go.jp/";
const num = (n: number) => n.toLocaleString("ja-JP");
// 負の金額（返還・精算等とみられる記録）は日本の開示慣行どおり▲で示し、符号は原データのまま保持する。
const yen = (amount: string) => {
  const value = Number(amount);
  return `${value < 0 ? "▲" : ""}${Math.abs(value).toLocaleString("ja-JP")}円`;
};

/**
 * 特許・補助金 (JCE-446): gBizINFO（経済産業省）の政府公表データ。有報・企業公表とは出典クラスを分ける。
 * 特許は年1回更新・部分収録で保有特許の全件ではない。補助金の記録がないことは受けていない意味ではない。
 * 件数で会社を格付けしない。無料登録の内側（職場の実態と同じ詳細層）。
 */
export function PatentSubsidySection({ data }: { data: GbizPatentSubsidy & { asOf: string } }) {
  const { patent, subsidy } = data;
  const maxYear = patent ? Math.max(1, ...patent.byYear.map((y) => y.count)) : 1;
  return (
    <CompanySection
      id="patent-subsidy"
      eyebrow="Patents & Subsidies"
      title={<T m={{ ja: "特許と補助金", en: "Patents and subsidies" }} />}
      lead={
        <T
          m={{
            ja: "国が公表している、この会社の特許と補助金の記録です。有価証券報告書や会社の発表とは別の出典です。",
            en: "This company’s patents and subsidies as the government publishes them — a different source from its securities report and its own announcements.",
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
            ja: `　取得日：${formatDateJa(data.asOf)}。集計した数値は「Gビズインフォ」（経済産業省）のデータを加工して作成しています。`,
            en: `. Retrieved ${data.asOf}. Aggregated figures are processed from gBizINFO data.`,
          }}
        />
      </p>
      <div className="mt-6 max-w-3xl">
        <RegistrationGate
          title={<T m={{ ja: "特許と補助金", en: "Patents and subsidies" }} />}
          teaser={
            <T
              m={{
                ja: "特許の件数と分野、直近の登録特許、補助金の採択記録",
                en: "Patent counts and fields, the newest registered patents, and subsidy awards",
              }}
            />
          }
        >
          <div className="space-y-10">
            {patent && (
              <div>
                <h3 className="text-xs font-semibold tracking-[0.12em] text-muted-foreground">
                  <T m={{ ja: "特許", en: "Patents" }} />
                </h3>
                <p className="mt-3 text-sm leading-7">
                  <T
                    m={{
                      ja: `収録されている特許は${num(patent.total)}件です${patent.trademark ? `。ほかに商標${num(patent.trademark)}件` : ""}${patent.design ? `${patent.trademark ? "、" : "。ほかに"}意匠${num(patent.design)}件` : ""}${patent.trademark || patent.design ? "の記録があります" : ""}。`,
                      en: `${num(patent.total)} patents are on record${patent.trademark ? `, with ${num(patent.trademark)} trademarks` : ""}${patent.design ? ` and ${num(patent.design)} designs` : ""}.`,
                    }}
                  />
                </p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  <T
                    m={{
                      ja: "特許情報は年1回程度の更新で、保有する特許の全件ではありません。件数の多さが会社の良し悪しを表すものではありません。",
                      en: "Patent data is updated about once a year and is not a complete list of the patents held. A larger count does not make a company better or worse.",
                    }}
                  />
                </p>
                {patent.byYear.length > 1 && (
                  <div className="mt-5">
                    <h4 className="text-xs font-semibold tracking-[0.12em] text-muted-foreground">
                      <T m={{ ja: "出願年別の件数", en: "By application year" }} />
                    </h4>
                    <ul className="mt-3 space-y-1.5">
                      {patent.byYear.map((y) => (
                        <li key={y.year} className="flex items-center gap-3 text-sm">
                          <span className="figures w-14 shrink-0 text-muted-foreground">
                            <T m={{ ja: `${y.year}年`, en: `${y.year}` }} />
                          </span>
                          <span
                            aria-hidden
                            className="h-3.5 rounded-sm bg-navy/80"
                            style={{ width: `${Math.max(2, (y.count / maxYear) * 55)}%` }}
                          />
                          <span className="figures">{num(y.count)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {patent.topClasses.length > 0 && (
                  <div className="mt-5">
                    <h4 className="text-xs font-semibold tracking-[0.12em] text-muted-foreground">
                      <T m={{ ja: "多い分野（FI分類）", en: "Largest fields (FI classification)" }} />
                    </h4>
                    <ul className="mt-3 flex flex-wrap gap-2">
                      {patent.topClasses.map((c) => (
                        <li key={c.code} className="rounded-full border border-border px-3 py-1 text-sm">
                          <span className="figures">{c.code}</span>
                          {c.name && <span> {c.name}</span>}
                          <span className="figures text-muted-foreground"> {num(c.count)}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {patent.recent.length > 0 && (
                  <div className="mt-5">
                    <h4 className="text-xs font-semibold tracking-[0.12em] text-muted-foreground">
                      <T m={{ ja: "直近の登録特許", en: "Newest registered patents" }} />
                    </h4>
                    <ul className="mt-2 divide-y divide-border/60">
                      {patent.recent.map((r) => (
                        <li key={`${r.registrationNumber}-${r.title}`} className="py-2.5 text-sm leading-6">
                          {r.title}
                          <span className="mt-0.5 block text-xs text-muted-foreground">
                            <T
                              m={{
                                ja: `登録番号 ${r.registrationNumber}　出願日 ${r.applicationDate ? formatDateJa(r.applicationDate) : "—"}`,
                                en: `Registration ${r.registrationNumber} · filed ${r.applicationDate || "—"}`,
                              }}
                            />
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
            {subsidy && (
              <div>
                <h3 className="text-xs font-semibold tracking-[0.12em] text-muted-foreground">
                  <T m={{ ja: "補助金", en: "Subsidies" }} />
                </h3>
                <ul className="mt-2 divide-y divide-border/60">
                  {subsidy.map((s) => (
                    <li key={`${s.dateOfApproval}-${s.title}`} className="py-2.5 text-sm leading-6">
                      {s.title}
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        <T
                          m={{
                            ja: `採択日 ${s.dateOfApproval ? formatDateJa(s.dateOfApproval) : "—"}${s.amount ? `　金額 ${yen(s.amount)}` : ""}${s.department ? `　${s.department}` : ""}`,
                            en: `Approved ${s.dateOfApproval || "—"}${s.amount ? ` · ${yen(s.amount)}` : ""}${s.department ? ` · ${s.department}` : ""}`,
                          }}
                        />
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-xs leading-5 text-muted-foreground">
                  <T
                    m={{
                      ja: "金額は採択時点の金額で、実際に受け取った金額とは限りません。▲は原データで金額が負の記録で、返還・精算等とみられます。収録はデータの提供がある府省の分だけです。",
                      en: "Amounts are as approved, not necessarily as received. ▲ marks records whose amount is negative in the source data, apparently repayments or settlements. Coverage is limited to the ministries that provide data.",
                    }}
                  />
                </p>
              </div>
            )}
          </div>
        </RegistrationGate>
      </div>
    </CompanySection>
  );
}
