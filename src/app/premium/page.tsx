import type { Metadata } from "next";
import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { ArrowRight, BellRing, Check, MegaphoneOff, Minus, MonitorSmartphone, PencilLine, Triangle } from "lucide-react";
import { BETA_PAYMENT_URL } from "@/components/engagement/beta-offer";
import { ReportPreviewInvite } from "@/components/engagement/report-preview-invite";
import { TrackedLink } from "@/components/analytics/tracked-link";
import { T } from "@/components/i18n/t";
import type { Message } from "@/lib/i18n";
import { MAP_PRESETS } from "@/lib/positioning-map";
import { FIELD_IDS } from "@/lib/screening";
import { SITE_NAME } from "@/lib/site";
import { BTOB_INQUIRY_FORM_URL, DIAGNOSIS_URL } from "@/lib/support";
import FiveDesk from "@/assets/premium/five-d.webp";
import FivePhone from "@/assets/premium/five-m.webp";
import MapDesk from "@/assets/premium/map-d.webp";
import MapPhone from "@/assets/premium/map-m.webp";
import NowDesk from "@/assets/premium/now-d.webp";
import NowPhone from "@/assets/premium/now-m.webp";
import OpenPhone from "@/assets/premium/open-m.webp";
import PerformanceDesk from "@/assets/premium/perf-d.webp";
import PerformancePhone from "@/assets/premium/perf-m.webp";
import PositionDesk from "@/assets/premium/pos-d.webp";
import PositionPhone from "@/assets/premium/pos-m.webp";
import StructurePhone from "@/assets/premium/donut-m.webp";

export const metadata: Metadata = {
  title: "プレミアムのご案内",
  description: `${SITE_NAME}のプレミアム（有料β）で開くもの——企業レポート、「この会社の今」の答え、軸を変えられる業界のポジショニングマップ、業界の中での位置、決算定期便を、実際の画面とあわせて説明します。`,
  alternates: { canonical: "/premium" },
};

/**
 * The premium explainer (JCE-167, rebuilt in JCE-429 at the operator's request): what the paid beta opens, in the
 * order the report itself runs, each part shown with its real screen (ミスミグループ本社, captured 2026-12-27; how to
 * capture them again is in src/assets/premium/SOURCES.md). A phone gets the phone's own capture, so its letters are
 * read at their real size rather than as a shrunken desktop.
 *
 * What must hold here: nothing promises a feature the free/paid boundary does not have; one destination only, the
 * enrolment; the free preview of one company (JCE-189) keeps its invitation and its row in the table. Printing is not
 * advertised (operator, 2026-12-27); the report keeps the button.
 */

/** The report's own table of contents; tests/premium-page.test.ts holds the names equal to the report's. */
const CHAPTERS: { title: Message; note: Message }[] = [
  { title: { ja: "企業概要と要点", en: "Company overview and key points" }, note: { ja: "主要な指標と「この会社の今」", en: "Key figures and “This company, now”" } },
  { title: { ja: "業績の推移", en: "Performance trends" }, note: { ja: "5期のグラフと、選んだ年との比較", en: "Five years drawn, and any year against the latest" } },
  { title: { ja: "事業と地域の構成", en: "Business and regional breakdown" }, note: { ja: "売上の内訳と、前期からの変化", en: "Where revenue comes from, and what moved" } },
  { title: { ja: "業界の中での位置", en: "Position within the industry" }, note: { ja: "ROE・ROIC・回転日数などの順位と中央値", en: "ROE, ROIC, turnover days: places and medians" } },
  { title: { ja: "業界のポジショニングマップ", en: "Industry positioning map" }, note: { ja: "縦と横の数値を選んで見る図", en: "A map whose two axes you choose" } },
  { title: { ja: "資格・語学の観点から読む", en: "Reading through skill and language perspectives" }, note: { ja: "語学・会計・ITの知識が結びつく数字", en: "Figures your languages, accounting or IT connect to" } },
  { title: { ja: "5観点の分析", en: "Five-perspective analysis" }, note: { ja: "分布・推移・経済指標とのつながり", en: "Distribution, trend and economic indicators" } },
  { title: { ja: "予測と答え合わせ", en: "Forecasts and results check" }, note: { ja: "次の決算を予想し、発表後に確かめる", en: "Call the next result, then check it" } },
  { title: { ja: "出典とデータの来歴", en: "Sources and data provenance" }, note: { ja: "計算式と、もとの有価証券報告書", en: "Formulas and the filings behind them" } },
];

type Mark = "yes" | "no" | "part";
/**
 * JCE-203 (解決案6): the manual-operation caveats are worded as what they are during the β — something the operator
 * runs by hand, company by company, for the readers who came first — without changing the facts or the marks.
 */
const COMPARISON: { group: Message; rows: { label: Message; note?: Message; free: Mark; premium: Mark }[] }[] = [
  {
    group: { ja: "読む・学ぶ", en: "Read and learn" },
    rows: [
      { label: { ja: "上場企業の会社ページ（事業・財務・歴史・つながり）を出典つきで読む", en: "Read listed companies’ pages (business, finances, history, connections) with sources" }, free: "yes", premium: "yes" },
      { label: { ja: "決算の読み方を、実在企業の数字で1回3〜5分ずつ学ぶ（分析訓練）", en: "Learn to read results on real companies’ figures, 3–5 minutes at a time" }, free: "yes", premium: "yes" },
      { label: { ja: "気になる1社について、自分の数字と業界の真ん中の値を見比べる", en: "Set one company’s figures beside its industry’s median" }, free: "yes", premium: "yes" },
    ],
  },
  {
    group: { ja: "分析する", en: "Analyse" },
    rows: [
      { label: { ja: "企業レポート（5期の数字・売上の内訳・業界の中での位置）を読む", en: "Read the company report (five years, revenue breakdown, place in the industry)" }, note: { ja: "無料は1社・第1章のみ無料体験", en: "Free: a preview of chapter 1, for one company" }, free: "part", premium: "yes" },
      { label: { ja: "1社の数字を9つの視点で分解して読み、3つの問い（儲かっているか／何が稼いでいるか／何に力を入れているか）への答えを文章で読む（「この会社の今」）", en: "Read one company through nine views, with three questions answered in prose (“This company, now”)" }, note: { ja: "無料体験の1社では、3つの問いへの答えだけ読めます", en: "In the one-company preview, only the three answers" }, free: "part", premium: "yes" },
      { label: { ja: "業界のポジショニングマップで、縦と横の数値を選んで立ち位置を見る", en: "See where a company stands on a map whose axes you choose" }, free: "no", premium: "yes" },
      { label: { ja: "決算の前に自分の予想を置き、発表後に答え合わせをする", en: "Call a result before it is published, and check it after" }, note: { ja: "週1社の先行体験。β参加者を優先して案内します", en: "An early trial, one company a week; beta members first" }, free: "part", premium: "part" },
    ],
  },
  {
    group: { ja: "続ける", en: "Keep going" },
    rows: [
      { label: { ja: "決算発表のタイミングで、見ている会社の決算に気づける（決算定期便）", en: "Be told when a company you follow publishes results" }, note: { ja: "β期間中は運営者が1社ずつ確認して届けます", en: "During the beta the operator checks and sends each one" }, free: "no", premium: "yes" },
      { label: { ja: "保存した企業（マイ企業図鑑）と実績を、ログインするだけで端末をまたいで引き継ぐ", en: "Carry saved companies and achievements across devices by logging in" }, free: "no", premium: "yes" },
      { label: { ja: "学習の進捗（答えた問題・レッスン完了・復習の予定）を、端末をまたいで引き継ぐ", en: "Carry learning progress across devices" }, free: "no", premium: "yes" },
    ],
  },
];

const EXTRAS: { icon: typeof BellRing; title: Message; text: Message }[] = [
  { icon: BellRing, title: { ja: "決算のタイミングを逃さない", en: "Do not miss a filing" }, text: { ja: "見ている会社の新しい決算を、メールでお知らせします（決算定期便）。β期間中は、運営者が1社ずつ確認してお届けします。", en: "New results of the companies you follow, by email. During the beta the operator checks and sends each one." } },
  { icon: PencilLine, title: { ja: "予想して、答え合わせをする", en: "Call it, then check it" }, text: { ja: "決算の前に自分の予想を置き、発表後に確かめます。現在は週1社の先行体験で、β参加者を優先して案内しています。", en: "Set down your call before the results and check it after. An early trial, one company a week, beta members first." } },
  { icon: MonitorSmartphone, title: { ja: "スマホでもパソコンでも続きから", en: "Pick up on any device" }, text: { ja: "保存した企業、実績、学習の進捗を、ログインするだけで引き継げます。", en: "Saved companies, achievements and learning progress follow your login." } },
  { icon: MegaphoneOff, title: { ja: "広告が表示されません", en: "No advertising" }, text: { ja: "プレミアムの期間中は、広告を表示しません（広告自体は現在準備中です）。", en: "No ads while Premium is live (advertising itself is still being prepared)." } },
];

const MARKS: Record<Mark, { icon: typeof Check; text: Message; tone: string }> = {
  yes: { icon: Check, text: { ja: "使える", en: "Included" }, tone: "text-[var(--ink)]" },
  part: { icon: Triangle, text: { ja: "一部", en: "In part" }, tone: "text-foreground" },
  no: { icon: Minus, text: { ja: "なし", en: "Not included" }, tone: "text-muted-foreground" },
};

function MarkCell({ mark, strong }: { mark: Mark; strong?: boolean }) {
  const { icon: Icon, text, tone } = MARKS[mark];
  return (
    <td className={`w-16 px-1 py-4 text-center align-top md:w-32 ${strong ? "bg-paper" : ""}`}>
      <Icon className={`mx-auto ${mark === "part" ? "size-4" : "size-5"} ${tone}`} strokeWidth={mark === "yes" ? 2.5 : 2} aria-hidden />
      <span className="sr-only"><T m={text} /></span>
    </td>
  );
}

/** The real screen, the phone's own capture on a phone. Lazy, so the one not shown is not downloaded. */
function Screen({ phone, desk, alt, className = "" }: { phone: StaticImageData; desk?: StaticImageData; alt: string; className?: string }) {
  const frame = "overflow-hidden rounded-xl border border-border bg-[#fbf6ec] p-2 shadow-lg md:p-3";
  return (
    <div className={`${frame} ${className}`}>
      <Image src={phone} alt={alt} loading="lazy" className={`mx-auto block h-auto w-full ${desk ? "md:hidden" : "max-w-sm"}`} />
      {desk && <Image src={desk} alt={alt} loading="lazy" className="hidden h-auto w-full md:block" />}
    </div>
  );
}

function Enrol({ inverse }: { inverse?: boolean }) {
  return (
    /* JCE-185: the funnel's S5b — the enrolment click sends the begin_checkout name (nothing else). */
    <TrackedLink
      href={BETA_PAYMENT_URL}
      event="begin_checkout"
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold whitespace-nowrap transition-opacity hover:opacity-90 ${inverse ? "bg-white text-navy" : "bg-foreground text-background"}`}
    >
      <T m={{ ja: "申し込む（Stripeの決済ページへ）", en: "Enrol (on Stripe’s payment page)" }} />
      <ArrowRight className="arrow-icon size-4" aria-hidden />
    </TrackedLink>
  );
}

/** A heading broken only between phrases (written with "|"): the browsers that break Japanese by phrase are still few. */
function Phrases({ ja, en }: { ja: string; en: string }) {
  return (
    <>
      <span data-l="ja">{ja.split("|").map((part) => <span key={part} className="inline-block">{part}</span>)}</span>
      <span data-l="en" lang="en" hidden>{en}</span>
    </>
  );
}

const h2 = "font-serif text-[1.5rem] leading-snug font-semibold md:text-[1.75rem] lg:text-[2rem]";
const body = "prose-ja mt-4 text-base leading-8";

export default function PremiumPage() {
  return (
    <div className="pb-12">
      <div className="overflow-hidden bg-navy text-white">
        <div className="mx-auto grid max-w-page gap-10 px-gutter pt-10 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:gap-14 md:pt-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
          <div className="md:pb-16">
            <p className="text-xs font-semibold tracking-[0.12em] text-[oklch(0.82_0.08_80)]"><T m={{ ja: "プレミアム（有料β）", en: "Premium (paid beta)" }} /></p>
            <h1 className="mt-3 font-serif text-[2rem] leading-[1.3] font-semibold md:text-[2.5rem] lg:text-[3.25rem]">
              <Phrases ja="1社の数字を、|業界の中で|読む。" en="Read one company’s figures inside its industry." />
            </h1>
            <p className="prose-ja mt-5 text-base leading-8 text-white/85">
              <T m={{ ja: "会社ページは無料のままです。プレミアムでは、気になる会社の企業レポートがすべて開きます。何で稼ぎ、同業の中でどこに立っているのかを、有価証券報告書の数字で確かめられます。", en: "Company pages stay free. Premium opens the full report on every company: what it earns from, and where it stands among its peers, in the figures of its own filings." }} />
            </p>
            <p className="mt-7 flex flex-wrap items-baseline gap-x-2">
              <span className="font-serif text-[1.75rem] font-semibold"><T m={{ ja: "月額1,100円", en: "¥1,100 a month" }} /></span>
              <span className="text-sm text-white/75"><T m={{ ja: "税込・いつでも解約できます", en: "tax included, cancel any time" }} /></span>
            </p>
            <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <Enrol inverse />
              <a href="#premium-preview" className="inline-flex min-h-12 items-center justify-center rounded-full border border-white/60 px-6 text-sm font-semibold hover:bg-white/10"><T m={{ ja: "まず1社、無料で読む", en: "Read one company free first" }} /></a>
            </div>
          </div>
          <div className="relative md:self-end">
            <div className="hidden overflow-hidden rounded-t-xl bg-[#fbf6ec] p-4 pb-0 shadow-2xl lg:mr-40 lg:block">
              <Image src={MapDesk} alt="業界のポジショニングマップの実際の画面（ミスミグループ本社）" priority className="block h-auto w-full" />
            </div>
            <div className="mx-auto h-88 w-64 overflow-hidden rounded-t-3xl border-4 border-b-0 border-white/25 bg-[#fbf6ec] shadow-2xl md:h-110 md:w-72 lg:absolute lg:right-0 lg:bottom-0 lg:h-96 lg:w-52 lg:border-navy">
              <Image src={OpenPhone} alt="スマートフォンで開いた企業レポートの実際の画面（ミスミグループ本社）" priority className="block h-auto w-full" />
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-page px-gutter">
        <section aria-labelledby="premium-contents" className="py-14 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:gap-14 md:py-20">
          <div>
            <h2 id="premium-contents" className={h2}><Phrases ja="企業レポートの|中身" en="Inside the company report" /></h2>
            <p className={body}>
              <T m={{ ja: "1社につき、最大9章。上場企業の会社ページから、そのまま開けます。数字のない章は出しません。", en: "Up to nine chapters a company, opened straight from its page. A chapter with no figures is left out." }} />
            </p>
          </div>
          <ol className="mt-6 border-t border-foreground/60 md:mt-0 lg:grid lg:grid-cols-2 lg:gap-x-10">
            {CHAPTERS.map((c, i) => (
              <li key={c.title.ja} className="flex gap-4 border-b border-border py-3.5">
                <span className="figures w-6 shrink-0 font-serif text-lg leading-7 text-seal" aria-hidden>{i + 1}</span>
                <span>
                  <span className="block font-serif text-[1.0625rem] leading-7 font-semibold"><T m={c.title} /></span>
                  <span className="block text-sm leading-6 text-muted-foreground"><T m={c.note} /></span>
                </span>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="premium-now" className="grid gap-7 border-t border-border py-14 md:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)] md:items-center md:gap-14 md:py-20">
          <div>
            <h2 id="premium-now" className={h2}><Phrases ja="「この会社の今」が、|文章で読める" en="“This company, now”, answered in prose" /></h2>
            <p className={body}>
              <T m={{ ja: "レポートの冒頭で、3つの問いに答えます。", en: "The report opens by answering three questions." }} />
            </p>
            <ul className="mt-3 space-y-2 font-serif text-lg font-semibold">
              <li className="border-l-2 border-seal pl-3"><T m={{ ja: "儲かっているか・お金の動きはどうか", en: "Is it earning, and how does its cash move?" }} /></li>
              <li className="border-l-2 border-seal pl-3"><T m={{ ja: "何が稼いでいるか", en: "What earns it?" }} /></li>
              <li className="border-l-2 border-seal pl-3"><T m={{ ja: "何に力を入れているか", en: "Where is it putting its effort?" }} /></li>
            </ul>
            <p className="mt-5 text-sm leading-7 text-muted-foreground">
              <T m={{ ja: "文中の数字は、レポート内の表と同じ値です。根拠にした表の名前も添えます。良い・悪いの判断は含みません。", en: "The figures in the text are those of the report’s own tables, and each names the table it rests on. It passes no verdict of good or bad." }} />
            </p>
          </div>
          <Screen phone={NowPhone} desk={NowDesk} alt="企業レポート「この会社の今」の実際の画面（ミスミグループ本社）" />
        </section>
      </div>

      <section aria-labelledby="premium-map" className="border-y border-border bg-paper">
        <div className="mx-auto grid max-w-page gap-7 px-gutter py-14 md:grid-cols-[minmax(0,1fr)_minmax(0,1.8fr)] md:items-center md:gap-14 md:py-20">
          <div>
            <h2 id="premium-map" className={h2}><Phrases ja="軸を変えて、|業界の中の|立ち位置を見る" en="Change the axes, see where it stands" /></h2>
            <p className={body}>
              <T m={{ ja: "同じ業界の会社を、1枚の図に並べます。縦と横に置く数値は自由に選べます。気になる会社の名前を図に出したり、売上の近い会社だけに絞ったりもできます。", en: "The companies of one industry on one map. Choose the figure for each axis, name the companies you care about, or keep only those of similar revenue." }} />
            </p>
            <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-foreground/60 pt-4">
              <div>
                <dt className="text-sm text-muted-foreground"><T m={{ ja: "軸に選べる数値", en: "Figures for the axes" }} /></dt>
                <dd className="figures mt-1 font-serif text-[1.75rem] font-semibold"><T m={{ ja: `${FIELD_IDS.length}種類`, en: String(FIELD_IDS.length) }} /></dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground"><T m={{ ja: "1回押すだけの組み合わせ", en: "Ready-made pairs" }} /></dt>
                <dd className="figures mt-1 font-serif text-[1.75rem] font-semibold"><T m={{ ja: `${MAP_PRESETS.length}通り`, en: String(MAP_PRESETS.length) }} /></dd>
              </div>
            </dl>
            <p className="mt-4 text-sm leading-7 text-muted-foreground">
              <T m={{ ja: "選べる数値は、会社が有価証券報告書で開示している項目によって変わります。", en: "Which of them a company has depends on what its filing discloses." }} />
            </p>
          </div>
          <Screen phone={MapPhone} desk={MapDesk} alt="業界のポジショニングマップの実際の画面：営業利益率と売上高で並べた機械業界の会社" />
        </div>
      </section>

      <div className="mx-auto max-w-page px-gutter">
        <section aria-labelledby="premium-position" className="grid gap-7 py-14 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] md:items-center md:gap-14 md:py-20">
          <div className="md:order-2">
            <h2 id="premium-position" className={h2}><Phrases ja="その数字が、|業界のどこに|あるか" en="Where each figure falls in the industry" /></h2>
            <p className={body}>
              <T m={{ ja: "無料で読めるのは、各社の値と業界の中央値までです。プレミアムでは、ROE・ROIC・フリーキャッシュフロー・回転日数などを、順位と分布の中で読めます。", en: "Free pages give a company’s value and its industry’s median. Premium places ROE, ROIC, free cash flow, turnover days and more by rank and distribution." }} />
            </p>
            <p className="mt-4 text-sm leading-7 text-muted-foreground">
              <T m={{ ja: "帯は業界の真ん中の半分、縦線は中央値、丸がこの会社です。計算式と年度、出典を必ず添えます。", en: "The band is the middle half of the industry, the line its median, the dot this company. Formula, year and source are always given." }} />
            </p>
          </div>
          <Screen phone={PositionPhone} desk={PositionDesk} alt="企業レポート「業界の中での位置」の実際の画面（ミスミグループ本社）" />
        </section>

        <section aria-labelledby="premium-more" className="border-t border-border py-14 md:py-20">
          <h2 id="premium-more" className={h2}><Phrases ja="推移も、|内訳も、|全体の形も" en="The trend, the breakdown, the whole shape" /></h2>
          <div className="mt-8 grid gap-10 md:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)] md:gap-8">
            <figure>
              <Screen phone={PerformancePhone} desk={PerformanceDesk} alt="企業レポート「業績の推移」の実際の画面（ミスミグループ本社）" />
              <figcaption className="mt-3 text-sm leading-7"><T m={{ ja: "業績の推移。登録のある年ならどの年とでも、最新期を比べられます。", en: "Performance over time. Set the latest year against any year on file." }} /></figcaption>
            </figure>
            <figure>
              <Screen phone={StructurePhone} alt="企業レポート「事業と地域の構成」の実際の画面（ミスミグループ本社）" />
              <figcaption className="mt-3 text-sm leading-7"><T m={{ ja: "事業と地域の構成。前期から何が変わったかも並べます。", en: "Businesses and regions, with what changed since last year." }} /></figcaption>
            </figure>
            <figure className="md:col-span-2">
              <Screen phone={FivePhone} desk={FiveDesk} alt="企業レポート「5観点の分析」の実際の画面（ミスミグループ本社）" className="md:mx-auto md:max-w-4xl" />
              <figcaption className="mt-3 text-sm leading-7 md:mx-auto md:max-w-4xl"><T m={{ ja: "5観点の分析。分布の全体像、複数期の推移、業界に対応づけた経済指標まで開きます。5つを足した点数は作りません。", en: "Five perspectives, down to the full distribution, the trend and the economic indicators matched to the industry. They are never added into a score." }} /></figcaption>
            </figure>
          </div>
          <p className="mt-6 text-xs leading-6 text-muted-foreground">
            <T m={{ ja: "このページの画面は、実際の企業レポート（ミスミグループ本社、2026年12月27日時点）です。数字は同社の有価証券報告書に基づきます。順位は、主たる業界が同じ掲載企業の中での位置です。", en: "The screens on this page are the real report on MISUMI Group, as of 27 December 2026, in Japanese. Its figures come from the company’s annual securities reports; places are among the companies listed here with the same main industry." }} />
          </p>
        </section>

        {/* JCE-189: the trial — one company's report head, free, before enrolling. The invitation
            itself (and its spent state) is the client component; this section is its place. */}
        <section aria-labelledby="premium-preview" className="rounded-2xl border border-foreground/25 bg-paper p-6 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] md:gap-12 md:p-10">
          <h2 id="premium-preview" className={`${h2} scroll-mt-28`}><Phrases ja="まず1社、|無料で読む" en="First, read one company free" /></h2>
          <ReportPreviewInvite />
        </section>

        <section aria-labelledby="premium-extras" className="py-14 md:py-20">
          <h2 id="premium-extras" className={h2}><T m={{ ja: "レポートのほかに", en: "Beside the report" }} /></h2>
          <ul className="mt-6 grid gap-x-12 md:mt-8 md:grid-cols-2">
            {EXTRAS.map(({ icon: Icon, title, text }) => (
              <li key={title.ja} className="flex gap-4 border-t border-border py-5">
                <Icon className="mt-1 size-5 shrink-0 text-[var(--ink)]" aria-hidden />
                <div>
                  <h3 className="font-serif text-lg font-semibold"><T m={title} /></h3>
                  <p className="mt-1 text-sm leading-7 text-muted-foreground"><T m={text} /></p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="premium-compare" className="border-t border-border py-14 md:py-20">
          <h2 id="premium-compare" className={h2}><Phrases ja="無料と|プレミアムの違い" en="Free and Premium, side by side" /></h2>
          <table className="mt-6 w-full border-collapse text-sm leading-6 md:mt-8 md:text-base md:leading-7">
            <thead>
              <tr className="border-b border-foreground/60">
                <th scope="col" className="py-3 pr-3 text-left font-semibold"><T m={{ ja: "できること", en: "What you can do" }} /></th>
                <th scope="col" className="w-16 px-1 py-3 text-xs font-semibold md:w-32 md:text-sm"><T m={{ ja: "無料", en: "Free" }} /></th>
                <th scope="col" className="w-16 bg-paper px-1 py-3 text-[0.6875rem] font-semibold whitespace-nowrap md:w-32 md:text-sm"><T m={{ ja: "プレミアム", en: "Premium" }} /></th>
              </tr>
            </thead>
            {COMPARISON.map(({ group, rows }) => (
              <tbody key={group.ja}>
                <tr>
                  <th scope="colgroup" colSpan={2} className="pt-6 pb-1 text-left font-serif text-lg font-semibold"><T m={group} /></th>
                  <td className="bg-paper" />
                </tr>
                {rows.map((row) => (
                  <tr key={row.label.ja} className="border-b border-border">
                    <th scope="row" className="py-3.5 pr-3 text-left font-normal">
                      <T m={row.label} />
                      {row.note && <span className="mt-1 block text-xs leading-5 text-muted-foreground"><T m={row.note} /></span>}
                    </th>
                    <MarkCell mark={row.free} />
                    <MarkCell mark={row.premium} strong />
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </section>

        {/* JCE-234 (不足10): the price ladder made visible — free entrance, the ¥390 diagnosis plan,
            the ¥1,100 premium beta, and the companies-and-schools form — in one place, so a reader
            can see which step opens what before enrolling. Prices, the free/paid boundary and the
            beta measurement terms are unchanged; this section only arranges what already exists.
            The ¥390 plan is a separate plan sold on the diagnosis site and does not open the
            company report (JCE-140); the form step carries no price and no product offer (JCE-228). */}
        <section id="premium-ladder" aria-labelledby="premium-ladder-heading" className="scroll-mt-28 border-t border-border py-14 md:py-20">
          <h2 id="premium-ladder-heading" className={h2}>
            <T m={{ ja: "プランの階段", en: "The plan ladder" }} />
          </h2>
          <p className={body}>
            <T m={{ ja: "入口は無料です。深く知りたい範囲に合わせて、有料の段が2つあります。企業・学校での活用は、価格表ではなく相談の受け皿からどうぞ。", en: "The way in is free. Two paid steps follow, by how deep you want to go. For use in a company or a school, write to us rather than reading a price list." }} />
          </p>
          <ol className="mt-6 grid gap-4 md:mt-8 md:grid-cols-2 xl:grid-cols-4">
            <li className="flex flex-col rounded-2xl border border-border bg-card p-5 md:p-6">
              <p className="flex flex-col gap-1">
                <span className="font-serif text-[1.375rem] font-semibold"><T m={{ ja: "無料", en: "Free" }} /></span>
                <span className="text-sm text-muted-foreground"><T m={{ ja: "まず出会う・読む・学ぶ", en: "Meet, read, learn" }} /></span>
              </p>
              <p className="prose-ja mt-2 text-sm leading-7 text-muted-foreground">
                <T m={{ ja: "企業タイプ診断で自分に近い会社と出会い、百科事典の会社ページを出典つきで読み、決算の読み方をレッスンで学べます。企業レポートは、1社の第1章だけ無料で読めます。", en: "Meet companies close to you through the company-type quiz, read the encyclopedia’s company pages with their sources, and learn to read results in short lessons. Of the company report, chapter 1 is free for one company." }} />
              </p>
              <p className="mt-auto flex flex-wrap gap-x-5 gap-y-2 pt-4 text-sm">
                <a href={DIAGNOSIS_URL} className="underline underline-offset-4"><T m={{ ja: "日本企業百科事典 企業タイプ診断（無料）", en: "Company-type quiz (free, Japanese)" }} /></a>
                <Link href="/learn" className="underline underline-offset-4"><T m={{ ja: "決算の読み方を学ぶ", en: "Learn to read results" }} /></Link>
              </p>
            </li>
            <li className="flex flex-col rounded-2xl border border-border bg-card p-5 md:p-6">
              <p className="flex flex-col gap-1">
                <span className="font-serif text-[1.375rem] font-semibold"><T m={{ ja: "月額390円", en: "¥390 a month" }} /></span>
                <span className="text-sm text-muted-foreground"><T m={{ ja: "企業タイプ診断プレミアム（税込）", en: "Company-type quiz Premium (tax included)" }} /></span>
              </p>
              <p className="prose-ja mt-2 text-sm leading-7 text-muted-foreground">
                <T m={{ ja: "診断サイトのプランで、企業タイプ診断の全機能が使え、広告が表示されなくなります。はじめの7日間は無料で、その間に解約すれば料金はかかりません。企業レポート（分析レイヤー）はこのプランでは開きません——それは次の段です。", en: "The quiz site’s plan: every feature of the quiz, without ads. The first 7 days are free, and cancelling within them costs nothing. It does not open the company report; the next step does." }} />
              </p>
              <p className="mt-auto pt-4 text-sm">
                <a href={`${DIAGNOSIS_URL}plan/`} target="_blank" rel="noopener" className="underline underline-offset-4"><T m={{ ja: "プランの内容と申し込み（診断サイト）", en: "The plan and how to enrol (quiz site, Japanese)" }} /></a>
              </p>
            </li>
            <li className="flex flex-col rounded-2xl border-2 border-[var(--ink)] bg-card p-5 md:p-6">
              <p className="flex flex-col gap-1">
                <span className="font-serif text-[1.375rem] font-semibold"><T m={{ ja: "月額1,100円", en: "¥1,100 a month" }} /></span>
                <span className="text-sm text-muted-foreground"><T m={{ ja: "プレミアム（有料β・税込）", en: "Premium (paid beta, tax included)" }} /></span>
              </p>
              <p className="prose-ja mt-2 text-sm leading-7 text-muted-foreground">
                <T m={{ ja: "このページのプランです。企業レポートと「この会社の今」の答え、業界のポジショニングマップ、分布・推移・経済指標の分析、決算定期便のメール配信と先行案内が開き、広告も表示されません。学習のレッスン自体は無料のままです。決算が出た夜に、気になる会社の数字を分解して読む。就活で、志望企業の事業と給与・勤続を同じ物差しで比べる——そういう場面で開く段です。", en: "The plan on this page. It opens the company report with the answers of “This company, now”, the industry positioning map, distributions, trends and economic indicators, the results digest by email and early invitations, and shows no ads. The lessons themselves stay free. It is the step for the evening results come out, or for setting the business, pay and tenure of employers you are considering against one yardstick." }} />
              </p>
              <p className="mt-auto pt-4 text-sm">
                <a href="#premium-signup" className="underline underline-offset-4"><T m={{ ja: "申し込みへ（このページの下）", en: "To enrolment (below)" }} /></a>
              </p>
            </li>
            <li className="flex flex-col rounded-2xl border border-border bg-card p-5 md:p-6">
              <p className="flex flex-col gap-1">
                <span className="font-serif text-[1.375rem] font-semibold"><T m={{ ja: "企業・学校の方へ", en: "For companies and schools" }} /></span>
                <span className="text-sm text-muted-foreground"><T m={{ ja: "価格表ではなく、相談の受け皿", en: "A conversation, not a price list" }} /></span>
              </p>
              <p className="prose-ja mt-2 text-sm leading-7 text-muted-foreground">
                <T m={{ ja: "採用や授業など、企業・学校でこの百科事典の活用に関心がある方は、専用のフォームからお知らせください。内容を伺ったうえで、できることをご相談します。", en: "If you would like to use the encyclopedia in hiring, teaching or elsewhere in a company or school, tell us through the form. We will hear what you need and discuss what we can do." }} />
              </p>
              <p className="mt-auto pt-4 text-sm">
                <TrackedLink href={BTOB_INQUIRY_FORM_URL} event="btob_inquiry_click" className="underline underline-offset-4"><T m={{ ja: "専用のフォーム", en: "The form (Japanese)" }} /></TrackedLink>
              </p>
            </li>
          </ol>
        </section>

        <section id="premium-signup" aria-labelledby="premium-signup-heading" className="scroll-mt-28 rounded-2xl bg-navy p-6 text-white md:p-10 lg:grid lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-center lg:gap-12 lg:p-12">
          <div>
            <h2 id="premium-signup-heading" className={h2}><Phrases ja="気になる1社から、|読みはじめる" en="Start with one company you wonder about" /></h2>
            <p className="mt-5 flex flex-wrap items-baseline gap-x-2">
              <span className="font-serif text-[2rem] font-semibold"><T m={{ ja: "月額1,100円", en: "¥1,100 a month" }} /></span>
              <span className="text-sm text-white/75"><T m={{ ja: "税込・いつでも解約できます", en: "tax included, cancel any time" }} /></span>
            </p>
            <p className="mt-4 text-sm leading-7 text-white/85">
              <span data-l="ja">すでに申し込んだ方は、<Link href="/account" className="underline underline-offset-4">ログイン</Link>すると、購入コードを入力しなくても企業レポートが開きます（申し込み時のメールアドレスでログインしてください）。</span>
              <span data-l="en" lang="en" hidden>Already enrolled? <Link href="/account" className="underline underline-offset-4">Log in</Link> with the email address you enrolled with, and the reports open without a purchase code.</span>
            </p>
          </div>
          <div className="mt-7 flex flex-col gap-4 lg:mt-0">
            <Enrol inverse />
            <Link href="/tokushoho" className="self-center text-sm underline underline-offset-4"><T m={{ ja: "特定商取引法に基づく表記", en: "Legal notice on sales (Japanese)" }} /></Link>
            <p className="text-xs leading-6 text-white/75">
              <span data-l="ja">※βは開発中のサービスです。機能の追加・変更があります。データと表示についての注意は<Link href="/about" className="underline underline-offset-4">このサービスについて</Link>をご覧ください。</span>
              <span data-l="en" lang="en" hidden>The beta is still being built; features may be added or changed. For notes on the data, see <Link href="/about" className="underline underline-offset-4">About this service</Link>.</span>
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
