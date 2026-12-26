import type { Message } from "@/lib/i18n";

/**
 * 「ほかの読み方と、この特集で言えないこと」(JCE-404): beside each feature's findings, another explanation the same
 * figures allow, and a conclusion they do not. Reasoning about the measure only — never a fact about a company.
 */
export type FeatureReading = { other: Message; cannot: Message };

export const FEATURE_READINGS: Record<string, FeatureReading> = {
  "overseas-sales-geography": {
    other: { ja: "比率が上がったとき、海外で売れた量が増えたとは限りません。円安で海外の売上が円に直すと大きくなった場合や、国内の売上が減った場合にも上がります。", en: "A higher ratio does not have to mean more was sold abroad. It also rises when a weaker yen makes overseas revenue larger in yen, or when domestic revenue falls." },
    cannot: { ja: "海外で利益が出ているかは分かりません。地域の区切りも会社ごとに違います。", en: "It does not show whether the overseas business is profitable, and companies draw their regions differently." },
  },
  "average-salary-by-industry": {
    other: { ja: "差は仕事の内容だけでなく、平均年齢、本社に残る人の職種、持株会社かどうかでも生まれます。", en: "The gaps come not only from the work itself but also from average age, which jobs sit at the filing company, and whether it is a holding company." },
    cannot: { ja: "その会社に入ったときに受け取る給与は分かりません。グループ会社の社員の給与も含みません。", en: "It does not tell you what you would be paid on joining, and it leaves out employees of group companies." },
  },
  "five-year-revenue-growth": {
    other: { ja: "伸びの中には、販売量、値上げ、為替、買収、会計基準の変更が混ざっています。", en: "Growth mixes volumes, price rises, exchange rates, acquisitions and changes of accounting standard." },
    cannot: { ja: "これからも同じ速さで伸びるかは分かりません。始まりの期がたまたま落ち込んでいた会社は、倍率が大きく出ます。", en: "It does not say growth will continue at the same pace. A company whose first year happened to be weak shows a larger multiple." },
  },
  "employees-by-industry": {
    other: { ja: "合計の大きさは、上場している会社の数と、一部の大きな会社の人数で決まることがあります。", en: "A large total may come from the number of listed companies, or from a few very large ones." },
    cannot: { ja: "その業界で働く人の総数は分かりません。上場していない会社は入っておらず、臨時の従業員の数え方も別です。", en: "It is not the number of people working in the industry: unlisted companies are not included, and temporary staff are counted separately." },
  },
  "how-many-companies-pay-dividends": {
    other: { ja: "配当が0円の理由は一つではありません。赤字のこともあれば、利益を事業への投資に回していることもあります。", en: "There is more than one reason for a dividend of zero: a loss, or profit being put back into the business." },
    cannot: { ja: "次の期も配当が出るかは分かりません。1株当たりの額は株式の数で変わるため、会社どうしの大小は比べられません。", en: "It does not say a dividend will be paid next year. Amounts per share depend on the number of shares, so they cannot be compared between companies." },
  },
  "revenue-per-employee-by-industry": {
    other: { ja: "仕入れた商品をそのまま売る事業では、売上高が大きくなります。外部への委託が多い会社も、人数が少ないぶん大きく出ます。", en: "Revenue is large where goods are bought and resold. Companies that outsource much of their work also show a higher figure, because they employ fewer people." },
    cannot: { ja: "一人ひとりの仕事の速さや、生み出した価値の大きさは分かりません。", en: "It does not measure how productively individuals work or how much value they add." },
  },
  "equity-ratio-by-industry": {
    other: { ja: "比率が低い理由には、借入のほか、預金や前受金のように事業の仕組みから生まれる負債もあります。自社株買いや配当でも下がります。", en: "A low ratio can come from borrowing, but also from liabilities that are part of the business, such as deposits or advances received. Buybacks and dividends lower it too." },
    cannot: { ja: "資金繰りが続くかは分かりません。返済の期限や手元の現金は、別の表で確かめる必要があります。", en: "It does not show whether a company can meet its payments. Repayment dates and cash on hand have to be checked elsewhere." },
  },
  "net-margin-and-loss-making": {
    other: { ja: "赤字には、本業の不振だけでなく、減損などの一度きりの損失や、成長のための先行支出によるものもあります。", en: "A loss may come from weak operations, but also from a one-off charge such as an impairment, or from spending ahead of growth." },
    cannot: { ja: "赤字が続くかは、1期の数字では分かりません。", en: "One year’s figure does not show whether the losses will continue." },
  },
  "average-tenure-by-industry": {
    other: { ja: "設立や上場から日が浅い会社、採用を増やしている会社、合併や会社分割があった会社では短く出ます。", en: "It is shorter at companies that are young, that are hiring more people, or that have been through a merger or split." },
    cannot: { ja: "働きやすさや辞める人の割合は分かりません。", en: "It does not show how good a workplace is or how many people leave." },
  },
  "segment-concentration": {
    other: { ja: "割合の高さは、事業の実態だけでなく、会社が事業をいくつに分けて報告しているかにも左右されます。", en: "The share depends not only on the business itself but also on how many segments the company chooses to report." },
    cannot: { ja: "集中と分散のどちらが安全かは分かりません。同じ景気の影響を受ける事業どうしなら、数が多くても分散になりません。", en: "It does not say whether focus or spread is safer. Several businesses exposed to the same cycle are not spread at all." },
  },
  "capital-investment-and-depreciation": {
    other: { ja: "倍率が高い理由には、生産能力の拡大のほか、古い設備の更新、物価の上昇、大きな工事が一つの期に重なったことがあります。", en: "A high multiple may mean expansion, but also replacement of old equipment, rising prices, or one large project falling in the year." },
    cannot: { ja: "その投資が利益につながるかは分かりません。借りて使う設備は、支出に表れないことがあります。", en: "It does not show whether the investment will pay off. Leased equipment may not appear in the spending." },
  },
  "research-and-development-intensity": {
    other: { ja: "売上高がまだ小さい会社では、研究開発費が同じでも割合が大きくなります。何を研究開発費に含めるかも会社によって違います。", en: "Where revenue is still small, the same spending gives a larger share. Companies also differ in what they count as R&D." },
    cannot: { ja: "研究の成果や、製品になる見込みは分かりません。", en: "It does not show what the research has achieved or whether it will become a product." },
  },
  "five-year-employee-growth": {
    other: { ja: "人数は、採用のほか、買収や事業の売却、契約社員を数えるかどうかの変更でも動きます。", en: "Headcount moves with hiring, but also with acquisitions, disposals and changes in who is counted." },
    cannot: { ja: "減った会社で人員削減があったとは言えません。理由は、各社の有価証券報告書で確かめる必要があります。", en: "A fall does not mean there were layoffs. The reason has to be checked in each company’s report." },
  },
  "revenue-scale-distribution": {
    other: { ja: "売上高は事業の形で大きさが変わります。商品を仕入れて売る会社と、手数料を受け取る会社では、同じ規模の取引でも桁が違うことがあります。", en: "Revenue depends on the form of business. A company that buys and resells goods and one that earns commission can report very different figures for the same volume of trade." },
    cannot: { ja: "会社の価値や利益の大きさは分かりません。上場していない大きな会社も入っていません。", en: "It does not show a company’s value or profit, and large unlisted companies are not included." },
  },
  "employee-scale-distribution": {
    other: { ja: "人数が少ない会社には、小さな会社のほか、製造や販売を外部に任せている会社もあります。", en: "Few employees may mean a small company, or one that leaves production or sales to others." },
    cannot: { ja: "自分が働く職場の人数は分かりません。配属先の人数は、会社全体の人数とは別です。", en: "It does not tell you how many people you would work with: a workplace is not the whole company." },
  },
  "salary-and-tenure-by-industry": {
    other: { ja: "給与と勤続年数の両方に、平均年齢が影響します。年齢の高い会社では、どちらも大きく出やすくなります。", en: "Average age affects both pay and tenure: where staff are older, both tend to be higher." },
    cannot: { ja: "長く勤めれば給与が上がるとも、給与が高ければ長く勤めるとも言えません。業界の中央値を並べただけで、原因は調べていません。", en: "It does not show that staying longer raises pay, or that higher pay makes people stay. It sets medians side by side and does not examine causes." },
  },
  "headquarters-concentration": {
    other: { ja: "本社の場所には、登記上の住所と、実際に本社の仕事をしている場所が違う会社があります。持株会社になって本社を移した会社もあります。", en: "Some companies’ registered address differs from where head-office work is done, and some moved when they became holding companies." },
    cannot: { ja: "その地域でどれだけの人が働き、どれだけの売上が生まれているかは分かりません。", en: "It does not show how many people work in a region or how much revenue arises there." },
  },
  "founding-decades": {
    other: { ja: "設立年は法人ができた年です。合併や持株会社化で新しい法人ができると、事業の歴史より新しい年になります。", en: "The founding year is when the legal entity was formed. After a merger or a move to a holding company it can be later than the start of the business." },
    cannot: { ja: "古い会社ほど長く続きやすいとは言えません。途中でなくなった会社や、上場をやめた会社は、この集計に入っていません。", en: "It does not show that older companies last longer: those that disappeared or delisted along the way are not counted." },
  },
  "industry-company-counts": {
    other: { ja: "会社の数は、産業の大きさだけでなく、上場する会社が多い産業かどうかでも変わります。", en: "The number of companies depends on how often companies in an industry list, not only on the industry’s size." },
    cannot: { ja: "産業全体の市場規模は分かりません。複数の事業を持つ会社も、売上高のすべてを主たる業界の一つに数えています。", en: "It is not the size of the market. A company with several businesses has all its revenue counted in its one primary industry." },
  },
  "working-conditions": {
    other: { ja: "残業の短さは、仕事の少なさや、管理職・契約社員を数えるかどうかでも変わります。登録する会社は、国の認定を目指す会社や採用に力を入れる会社に偏っているかもしれません。", en: "Short overtime can also come from less work, or from whether managers and contract staff are counted. Companies that register may lean towards those seeking certification or hiring actively." },
    cannot: { ja: "働きやすさや、辞める人の多さは分かりません。産業や規模の違いが残業の原因だとも言えません。", en: "It does not show how good a place is to work or how many people leave, nor that industry or size causes the difference in overtime." },
  },
  "human-capital-disclosure": {
    other: { ja: "男女の賃金の差は、同じ仕事での差とは限りません。役職、勤続年数、雇用の形の構成が違うことでも生まれます。", en: "The pay gap between men and women is not necessarily a gap for the same work. It also reflects differences in position, tenure and type of employment." },
    cannot: { ja: "制度の使いやすさや職場の雰囲気は分かりません。算出方法が違う数値どうしも比べられません。", en: "It does not show how easy the schemes are to use or what a workplace is like, and figures worked out by different methods cannot be compared." },
  },
};
