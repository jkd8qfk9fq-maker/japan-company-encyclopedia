import { F } from "@/components/i18n/figure";
import { T } from "@/components/i18n/t";
import type { WorkplaceFacts } from "@/lib/content/schemas";
import { formatDateJa } from "@/lib/utils/format";
import type { Workforce } from "@/types/company";
import { CompanySection } from "./company-section";
import { RegistrationGate } from "./registration-gate";

type Text = { ja: string; en: string };
type Row = { label: Text; value: Text; note?: Text };
const URL = "https://shokuba.mhlw.go.jp";

const CERTIFICATES: Record<NonNullable<WorkplaceFacts["certificates"]>[number], Text> = {
  "platinum-kurumin": { ja: "プラチナくるみん", en: "Platinum Kurumin" },
  kurumin: { ja: "くるみん", en: "Kurumin" },
  "youth-yell": { ja: "ユースエール", en: "Youth Yell" },
  "eruboshi-1": { ja: "えるぼし（1段階目）", en: "Eruboshi (stage 1)" },
  "eruboshi-2": { ja: "えるぼし（2段階目）", en: "Eruboshi (stage 2)" },
  "eruboshi-3": { ja: "えるぼし（3段階目）", en: "Eruboshi (stage 3)" },
};

const both = (s: string): Text => ({ ja: s, en: s });
const percent = (v: string) => both(`${v}%`);
const years = (v: string): Text => ({ ja: `${v}年`, en: `${v} years` });
const allowed = (v: boolean): Text => (v ? { ja: "可", en: "Allowed" } : { ja: "不可", en: "Not allowed" });
const OVER_100: Text = {
  ja: "登録どおりの値です。対象になった人と取った人を数える時期がずれると、100%を超えることがあります。全員が取ったという意味ではありません。",
  en: "As registered. It can pass 100% when those entitled and those who took leave are counted over different periods. It does not mean that everyone took it.",
};

/** The same item in the filing, only where it is another figure: the two differ in period, scope or method. */
function filed(value: string, ratio: number | null | undefined, filing: Workforce | null): Text | undefined {
  if (ratio == null || !filing) return undefined;
  const printed = (ratio * 100).toFixed(1);
  if (Number(printed) === Number(Number(value).toFixed(1))) return undefined;
  return { ja: `有価証券報告書（${filing.fiscalYear}）では${printed}%`, en: `${printed}% in the annual securities report` };
}

const join = (...notes: (Text | undefined)[]): Text | undefined => {
  const there = notes.filter((n) => n !== undefined);
  return there.length > 0 ? { ja: there.map((n) => n.ja.replace(/。?$/, "。")).join(""), en: there.map((n) => n.en.replace(/\.?$/, ".")).join(" ") } : undefined;
};
const over = (value: string) => (Number(value) > 100 ? OVER_100 : undefined);

/** Rows in the order a job seeker asks: hours and leave, childcare, women at work, years of service. No total and no median beside them. */
export function workplaceRows(d: WorkplaceFacts, filing: Workforce | null): { title: Text; rows: Row[] }[] {
  return [
    {
      title: { ja: "働く時間と休み", en: "Hours and leave" },
      rows: [
        ...(d.overtime ? [{ label: { ja: "月平均の残業時間", en: "Average overtime a month" }, value: { ja: `${d.overtime}時間`, en: `${d.overtime} hours` } }] : []),
        ...(d.paidLeave ? [{ label: { ja: "有給休暇の取得率", en: "Paid leave taken" }, value: percent(d.paidLeave), note: Number(d.paidLeave) > 100 ? { ja: "登録どおりの値です。前の年から繰り越した休みを取ると、100%を超えることがあります。", en: "As registered. It can pass 100% when days carried over from the year before are taken." } : undefined }] : []),
        ...(d.paidLeaveDays ? [{ label: { ja: "有給休暇の平均取得日数", en: "Average days of paid leave taken" }, value: { ja: `${d.paidLeaveDays}日`, en: `${d.paidLeaveDays} days` } }] : []),
        ...(d.telework !== undefined ? [{ label: { ja: "テレワーク", en: "Working from home" }, value: allowed(d.telework) }] : []),
        ...(d.sideJob !== undefined ? [{ label: { ja: "副業・兼業", en: "Side jobs" }, value: allowed(d.sideJob) }] : []),
      ],
    },
    {
      title: { ja: "育児休業", en: "Childcare leave" },
      rows: [
        ...(d.childcareMale ? [{ label: { ja: "取得率（男性）", en: "Taken by men" }, value: percent(d.childcareMale), note: join(over(d.childcareMale), filed(d.childcareMale, filing?.maleChildcareLeaveRatio, filing)) }] : []),
        ...(d.childcareFemale ? [{ label: { ja: "取得率（女性）", en: "Taken by women" }, value: percent(d.childcareFemale), note: over(d.childcareFemale) }] : []),
      ],
    },
    {
      title: { ja: "女性の登用と賃金", en: "Women in senior posts, and pay" },
      rows: [
        ...(d.femaleManagers ? [{ label: { ja: "管理職に占める女性の割合", en: "Women among managers" }, value: percent(d.femaleManagers), note: join(filed(d.femaleManagers, filing?.femaleManagerRatio, filing)) }] : []),
        ...(d.femaleOfficers ? [{ label: { ja: "役員に占める女性の割合", en: "Women among officers" }, value: percent(d.femaleOfficers) }] : []),
        ...(d.wageGap ? [{ label: { ja: "男性の賃金を100%としたときの女性の賃金", en: "Women’s pay, with men’s as 100%" }, value: percent(d.wageGap), note: join(filed(d.wageGap, filing?.genderWageGapRatio, filing)) }] : []),
      ],
    },
    {
      title: { ja: "続けて働いた年数と年齢", en: "Years of service and age" },
      rows: [
        ...(d.tenureMale ? [{ label: { ja: "平均継続勤務年数（男性）", en: "Average years of service, men" }, value: years(d.tenureMale) }] : []),
        ...(d.tenureFemale ? [{ label: { ja: "平均継続勤務年数（女性）", en: "Average years of service, women" }, value: years(d.tenureFemale) }] : []),
        ...(d.tenure ? [{ label: { ja: "平均継続勤務年数（正社員）", en: "Average years of service, regular employees" }, value: years(d.tenure) }] : []),
        ...(d.age ? [{ label: { ja: "平均年齢", en: "Average age" }, value: { ja: `${d.age}歳`, en: `${d.age} years` } }] : []),
      ],
    },
  ].filter((group) => group.rows.length > 0);
}

/** しょくばらぼの登録 (JCE-425). Behind the free registration like the filing's 人的資本, whose items it repeats. */
export function WorkplaceSection({ data, filing }: { data: WorkplaceFacts & { asOf: string }; filing: Workforce | null }) {
  const groups = workplaceRows(data, filing);
  const yearBefore = `${Number(data.asOf.slice(0, 4)) - 1}${data.asOf.slice(4)}`;
  return (
    <CompanySection
      id="workplace"
      eyebrow="Workplace"
      title={<T m={{ ja: "職場の実態", en: "The workplace" }} />}
      lead={<T m={{ ja: "残業や休み、育児休業など、会社が国のサイトに自分で登録した数字です。登録のある項目だけを載せています。", en: "Overtime, leave, childcare leave and more, as the company itself registered them on a government site. Only the items it registered are shown." }} />}
    >
      <p className="text-xs leading-5 text-muted-foreground">
        <T m={{ ja: "出典：職場情報総合サイト（しょくばらぼ）", en: "Source: Shokuba Lab, the government’s workplace information site " }} />
        <a href={URL} target="_blank" rel="noopener noreferrer" className="link-ink">{URL}</a>
        <T m={{ ja: `　この会社の登録の更新日：${formatDateJa(data.updated)}。データを加工して作成しています。`, en: `. Last updated by this company: ${data.updated}. Processed from the published data.` }} />
      </p>
      {data.updated < yearBefore && (
        <p className="mt-2 text-sm leading-6">
          <T m={{ ja: `登録が1年以上更新されていません（${formatDateJa(data.asOf)}時点）。今の状態とは違うことがあります。`, en: `Not updated for over a year (as of ${data.asOf}). Conditions may have changed.` }} />
        </p>
      )}
      <div className="mt-6 max-w-3xl">
        <RegistrationGate
          title={<T m={{ ja: "職場の実態", en: "The workplace" }} />}
          teaser={<T m={{ ja: "残業時間、有給休暇、育児休業、女性の登用、勤続年数、国の認定のうち、この会社が登録した項目", en: "What this company registered of overtime, paid leave, childcare leave, women in senior posts, years of service and certifications" }} />}
        >
          {data.certificates && (
            <div className="mb-6">
              <h3 className="text-xs font-semibold tracking-[0.12em] text-muted-foreground"><T m={{ ja: "国の認定", en: "Government certifications" }} /></h3>
              <ul className="mt-3 flex flex-wrap gap-2">
                {data.certificates.map((c) => <li key={c} className="rounded-full border border-border px-3 py-1 text-sm"><T m={CERTIFICATES[c]} /></li>)}
              </ul>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">
                <T m={{ ja: "くるみんは子育ての支援、えるぼしは女性の活躍、ユースエールは若い人の採用と育成についての認定です。会社が申請して受けるもので、認定がないことは、取り組みがないことを意味しません。", en: "Kurumin is for supporting childcare, Eruboshi for women’s careers, and Youth Yell for hiring and training young people. Companies apply for them; having none does not mean that nothing is done." }} />
              </p>
            </div>
          )}
          <div className="space-y-6">
            {groups.map((group) => (
              <table key={group.title.ja} className="w-full text-sm">
                <caption className="mb-1 text-left text-xs font-semibold tracking-[0.12em] text-muted-foreground"><T m={group.title} /></caption>
                <tbody>
                  {group.rows.map((row) => (
                    <tr key={row.label.ja} className="border-b border-border/60 align-top">
                      <th scope="row" className="py-3 pr-3 text-left font-normal">
                        <T m={row.label} />
                        {row.note && <span className="mt-1 block text-xs leading-5 text-muted-foreground"><T m={row.note} /></span>}
                      </th>
                      <td className="figures py-3 pl-3 text-right whitespace-nowrap"><T m={row.value} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ))}
          </div>
          <p className="mt-4 text-xs leading-5 text-muted-foreground">
            {data.staff !== undefined && <><T m={{ ja: "登録された企業規模は", en: "Size of company as registered: " }} /><F s={`${data.staff.toLocaleString("ja-JP")}人`} /><T m={{ ja: "です。", en: ". " }} /></>}
            <T m={{ ja: "数字は会社が自分で登録したものです。集計の期間や、正社員だけか全員か、1社だけかグループかは会社によって違い、このデータからは見分けられません。ほかの会社と比べるときは、出典のサイトで対象を確かめてください。登録がない項目は載せていません。数字の高い・低いは、よい・悪いを示すものではありません。", en: "The figures are the company’s own. The period, whether they cover regular employees or all staff, and whether one company or its group, differ by company and cannot be told from this data; check the source before comparing companies. Items not registered are not shown. A high or low figure is neither good nor bad." }} />
          </p>
        </RegistrationGate>
      </div>
    </CompanySection>
  );
}
