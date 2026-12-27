import Link from "next/link";
import { ArrowRight, ChartColumn, Compass, Layers, Network, SlidersHorizontal, Sparkles, type LucideIcon } from "lucide-react";
import { CompanyMark } from "@/components/company/company-mark";
import { CompanyLogoNote } from "@/components/company/company-logo-note";
import { PageAnnotations } from "@/components/annotations/page-annotations";
import { hasCompanyLogo } from "@/lib/company-logos";
import { SearchSuggest } from "@/components/search/search-suggest";
import { T } from "@/components/i18n/t";
import type { Message } from "@/lib/i18n";
import { AdSlot } from "@/components/ads/ad-slot";
import { JapanMap, JapanMapLegend } from "@/components/region/japan-map";
import { ReaderTrail } from "@/components/company/reader-trail";
import { FeaturedCompanyCard } from "@/components/home/featured-company-card";
import { CourseStartLink } from "@/components/home/course-start-link";
import { HomeGateway } from "@/components/home/home-gateway";
import { SaveStarButton } from "@/components/home/save-star-button";
import { buildHomeIndustries } from "@/lib/home-gateway";
import { toCompanySummary } from "@/lib/company-summary";
import { toPlainText } from "@/lib/rich-text";
import { featuredCompanies, recentlyUpdated, shortDate } from "@/lib/home";
import { INDUSTRY_LABELS } from "@/lib/industry-labels";
import { PREFECTURES } from "@/lib/prefectures";
import { companiesByPrefecture } from "@/lib/regions";
import { companyRepository, featureRepository, termRepository } from "@/lib/repositories";
import { MICRO_LESSON_IDS } from "@/lib/micro-lessons";
import { SITE_DESCRIPTION, SITE_NAME, TRAINING_APP_NAME } from "@/lib/site";
import { L } from "@/components/i18n/label";

/** 企業タイプ診断, a separate YUGENQ service (the DISCOVER feed links to it too). */
const SHINDAN_URL = "https://shindan.kigyo-hyakka.com/";

/** The free-trial survey form (YUGENQ account): the 無料の分析体験 entry point, also linked from Instagram. */
const TRIAL_FORM_URL = "https://docs.google.com/forms/d/e/1FAIpQLSei-pGt3NT9g_eH_1ZfABzO418OrbfqSSYo2F5Z8H4HxNT7lQ/viewform";

/** The doors into the services (JCE-087), as a compact icon grid since the 2026-11-23 redesign. */
const SERVICE_DOORS: { label: Message; note: Message; href: string; icon: LucideIcon; external?: boolean }[] = [
  { label: { ja: "業界", en: "Industries" }, note: { ja: "業界から探す", en: "Browse by industry" }, href: "/industries", icon: Layers },
  { label: { ja: "発見", en: "Discover" }, note: { ja: "今日の3社", en: "Today's three" }, href: "/discover", icon: Compass },
  { label: { ja: "分析", en: "Analysis" }, note: { ja: "5観点で読む", en: "Five perspectives" }, href: "/analysis", icon: ChartColumn },
  { label: { ja: "つながり", en: "Network" }, note: { ja: "立体でたどる", en: "Ties in 3D" }, href: "/network", icon: Network },
  { label: { ja: "財務で探す", en: "Screener" }, note: { ja: "条件で絞る", en: "Filter by figures" }, href: "/screening", icon: SlidersHorizontal },
  { label: { ja: "無料体験", en: "Free trial" }, note: { ja: "1社を読み解く", en: "One company, read (JP)" }, href: TRIAL_FORM_URL, icon: Sparkles, external: true },
];

export const metadata = {
  title: { absolute: `${SITE_NAME}｜何をしている会社かがわかる` },
  description: SITE_DESCRIPTION,
  alternates: { canonical: "/" },
};

/** Section title with the 朱 rule (see globals.css .seal-mark). */
function SectionTitle({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <h2 id={id} className="seal-mark text-lg leading-tight font-semibold md:text-[1.375rem]">
      {children}
    </h2>
  );
}

/**
 * The front page. Since the operator's 2026-12-06 spec the first screen is visual: a compact search, the
 * diagnosis banner (JCE-188's one first walk), then the gateway — eight parent tiles over the twenty
 * industries, a 就活生 / 投資・NISA mode switch, three comparison cards, a VS pair and theme cards, with
 * ★ saving to the followed lists. Cards carry short headings and figures only; sources and formulas sit
 * behind the ⓘ line. Below stand the service doors, 分析訓練, DISCOVER, the map and reading. Everything
 * shown is something the site has, computed from printed filing figures; no stock data, no dividend
 * yield, no pay breakdown the filings do not print (CLAUDE.md invariants 1 and 4).
 */
export default async function HomePage() {
  const [companies, features, terms, regions] = await Promise.all([
    companyRepository.list(),
    featureRepository.list(),
    termRepository.list(),
    companiesByPrefecture(),
  ]);
  const summaries = companies.map(toCompanySummary);
  const featured = featuredCompanies(companies);
  const recent = recentlyUpdated(companies);
  const homeIndustries = buildHomeIndustries(companies);
  const prefecturesWithCompanies = PREFECTURES.filter((p) => regions.counts[p.id] > 0);
  const topPrefectures = [...prefecturesWithCompanies].sort((a, b) => regions.counts[b.id] - regions.counts[a.id]).slice(0, 6);

  // Search examples are companies with a written page, so a click always lands on something worth reading.
  const examples = featured.length > 0 ? featured : recent;
  // The swiped row: the largest written companies (featuredCompanies orders by revenue as printed).
  const spotlight = featuredCompanies(companies, 8);
  // What to read next: features when there are any, otherwise the glossary.
  const reading =
    features.length > 0
      ? { heading: { ja: "特集を読む", en: "Features" } as Message, href: "/features", all: { ja: "特集をすべて見る", en: "All features" } as Message, items: features.slice(0, 3).map((f) => ({ key: f.id, href: `/features/${f.id}`, title: f.title, text: f.subtitle ?? "" })) }
      : terms.length > 0
        ? { heading: { ja: "用語を知る", en: "Glossary" } as Message, href: "/terms", all: { ja: "用語集を見る", en: "Open the glossary" } as Message, items: terms.slice(0, 3).map((t) => ({ key: t.id, href: `/terms#${t.id}`, title: t.term, text: t.description })) }
        : null;

  return (
    <>
      {/* The page opens on search by design, with no visible title: this names it for screen readers and crawlers (JCE-390). */}
      <h1 className="sr-only"><T m={{ ja: "日本企業百科事典：上場企業が何をしている会社かを調べる", en: "Japan Company Encyclopedia: what each listed company does" }} /></h1>
      {/* OPENING (operator spec 2026-12-06): search, then the diagnosis banner, then the visual gateway —
          parent tiles, the job/invest mode switch, comparison cards, VS and theme cards. The counts strip
          and the source line left the home page; what each figure is sits behind the gateway's ⓘ line. */}
      <section aria-label="検索 / Search">
        <div className="mx-auto max-w-page px-gutter pt-4 md:pt-6">
          <div className="max-w-2xl">
            <SearchSuggest id="home-search" variant="hero" />
          </div>
          {examples.length > 0 && (
            <div className="-mx-4 mt-3 flex items-center gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:px-0">
              <span className="shrink-0 text-xs text-muted-foreground"><T m={{ ja: "検索例", en: "Try" }} /></span>
              {examples.slice(0, 6).map((c) => (
                <Link
                  key={c.id}
                  href={`/companies/${c.id}`}
                  className="inline-flex min-h-9 shrink-0 items-center rounded-full glass-button px-3.5 text-xs hover:border-foreground"
                >
                  <L s={c.name} />
                </Link>
              ))}
            </div>
          )}

          {/* The one first walk (JCE-188) as the diagnosis banner, compressed and de-illustrated
              (JCE-241): a flat navy panel in the editorial voice of the company pages — serif
              headline, thin rules, no artwork — so search, the banner and the industry tiles
              share the first screen. The course button stands its marker in the reader's browser,
              so the company page it leads to can show the way (FirstCourseBand). */}
          <section data-learning aria-labelledby="home-course" className="mt-4 overflow-hidden rounded-3xl border border-navy bg-navy text-white shadow-[var(--glass-rim)] [--glass-edge:0.35] [--glass-glow:0.12]">
            <div className="flex items-center justify-between gap-3 p-4 md:px-6 md:py-5">
              <div className="min-w-0">
                <p className="flex items-center gap-2 text-[0.6875rem] font-semibold tracking-[0.2em] text-white/60">
                  <span className="inline-block h-3 w-0.5 bg-white/50" aria-hidden />
                  <T m={{ ja: "日本企業百科事典 企業タイプ診断 ・ 3分", en: "COMPANY TYPE QUIZ · 3 MINUTES" }} />
                </p>
                <h2 id="home-course" className="mt-1 font-serif text-lg leading-snug font-semibold break-keep sm:text-xl md:text-2xl">
                  <T m={{ ja: "あなたに近い会社は？", en: "Which company is close to you?" }} />
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-white/75 md:text-sm">
                  <T m={{ ja: "16の質問 → 近い会社を1社 → 3つの問いと予測まで。", en: "16 questions → one company close to you → its three questions and a prediction." }} />
                </p>
              </div>
              <CourseStartLink
                href={SHINDAN_URL}
                className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-white px-4 text-[0.8125rem] font-bold whitespace-nowrap text-navy transition-transform hover:translate-x-0.5 md:px-5 md:text-sm"
              >
                <T m={{ ja: "診断をはじめる", en: "Start the quiz" }} />
                <ArrowRight className="arrow-icon size-4" aria-hidden />
              </CourseStartLink>
            </div>
          </section>
        </div>
      </section>

      <HomeGateway industries={homeIndustries} />

      {/* The largest written companies, swiped sideways: a dense card each — mark, name, code, industry, one line. */}
      {examples.length > 0 && (
        <section aria-labelledby="home-companies" className="border-b border-border">
          <div className="mx-auto max-w-7xl px-4 py-5 md:px-8">
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="home-companies" className="seal-mark text-base font-semibold"><T m={{ ja: "解説つきの主な企業", en: "Major companies with profiles" }} /></h2>
              <Link href="/companies" className="inline-flex min-h-11 items-center gap-1 text-xs text-ink">
                <T m={{ ja: "すべて見る", en: "See all" }} />
                <ArrowRight className="arrow-icon size-3.5" aria-hidden />
              </Link>
            </div>
            <ul className="-mx-4 mt-2 flex snap-x snap-mandatory gap-2.5 overflow-x-auto scroll-px-4 px-4 pb-1 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-3 md:px-0">
              {spotlight.map((c) => {
                const primary = c.industries.find((i) => i.primary) ?? c.industries[0];
                return (
                  <li key={c.id} className="relative w-[82%] shrink-0 snap-start md:w-auto">
                    <Link href={`/companies/${c.id}`} className="flex h-full gap-3 rounded-2xl glass-card p-3 pr-12 transition-colors hover:border-foreground/40">
                      <CompanyMark name={c.name} companyId={c.id} hasLogo={hasCompanyLogo(c.id)} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline gap-2">
                          <span className="truncate font-semibold"><L s={c.name} /></span>
                          <span className="figures shrink-0 rounded bg-muted px-1.5 text-[0.625rem] text-muted-foreground">
                            {c.code}
                            {primary && <T m={{ ja: `・${INDUSTRY_LABELS[primary.industryId].name}`, en: ` · ${INDUSTRY_LABELS[primary.industryId].nameEn}` }} />}
                          </span>
                        </span>
                        <span className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">{c.description ? toPlainText(c.description) : ""}</span>
                      </span>
                    </Link>
                    <span className="absolute top-2 right-2">
                      <SaveStarButton companyId={c.id} companyName={c.name} />
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      )}

      {/* The doors into the services as one compact grid (JCE-087's cards, condensed): icon, name, what it is. */}
      <nav aria-label="サービスへの入口 / Services" className="border-b border-border">
        <ul className="mx-auto grid max-w-7xl grid-cols-3 gap-2 px-4 py-4 md:grid-cols-6 md:gap-3 md:px-8">
          {SERVICE_DOORS.map(({ href, label, note, icon: Icon, external }) => (
            <li key={href}>
              {external ? (
                <a href={href} target="_blank" rel="noopener noreferrer" className="flex min-h-20 flex-col items-center justify-center gap-1 rounded-2xl glass-card px-1 py-3 text-center">
                  <Icon className="size-5 text-ink" aria-hidden strokeWidth={1.75} />
                  <span className="text-xs font-semibold"><T m={label} /></span>
                  <span className="text-[0.625rem] leading-3 text-muted-foreground"><T m={note} /></span>
                  <span className="sr-only"><T m={{ ja: "（新しいタブで開きます）", en: "(opens in a new tab)" }} /></span>
                </a>
              ) : (
                <Link href={href} className="flex min-h-20 flex-col items-center justify-center gap-1 rounded-2xl glass-card px-1 py-3 text-center">
                  <Icon className="size-5 text-ink" aria-hidden strokeWidth={1.75} />
                  <span className="text-xs font-semibold"><T m={label} /></span>
                  <span className="text-[0.625rem] leading-3 text-muted-foreground"><T m={note} /></span>
                </Link>
              )}
            </li>
          ))}
        </ul>
      </nav>

      {/* The second pillar (JCE-108): 分析訓練, the training app — the course, the daily question, the week's
          filings and the review queue in one place, instead of four separate rows here. */}
      <section data-learning aria-labelledby="home-training" className="border-b border-border">
        <Link href="/learn" className="group mx-auto flex max-w-7xl items-center gap-4 px-4 py-5 md:px-8 md:py-6">
          <div className="min-w-0 flex-1">
            <p className="text-[0.6875rem] font-semibold tracking-[0.2em] text-growth"><T m={{ ja: `${TRAINING_APP_NAME} ・ 学習アプリ`, en: "TRAINING · LEARNING APP" }} /></p>
            <h2 id="home-training" className="mt-1 text-[1.0625rem] leading-snug font-semibold md:text-[1.25rem]">
              <T m={{ ja: "決算を、予想してから読む。有報が読めるようになる、1日5分。", en: "Predict the results, then read them. Five minutes a day to read a filing (in Japanese)." }} />
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              <T
                m={{
                  ja: `レッスン${MICRO_LESSON_IDS.length}本・今日の1問・決算定期便・復習。進み具合はこのブラウザに残り、ログインしたプレミアムの方は端末をまたいで引き継げます。`,
                  en: `${MICRO_LESSON_IDS.length} lessons, a daily question, a filings digest and review. Progress stays in this browser, and signed-in Premium readers carry it across devices.`,
                }}
              />
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-growth px-4 py-2 text-sm font-semibold text-white transition-transform group-hover:translate-x-0.5">
            <T m={{ ja: "はじめる", en: "Start" }} />
            <ArrowRight className="arrow-icon size-4" aria-hidden />
          </span>
        </Link>
      </section>

      {/* DISCOVER (JCE-046): for the reader with nothing to look up yet. */}
      <section aria-labelledby="home-discover" className="border-b border-border px-4 py-4 md:px-8">
        <Link href="/discover" className="group mx-auto flex max-w-[76rem] items-center gap-4 rounded-3xl glass-card px-4 py-4 [--glass-tint:color-mix(in_srgb,var(--seal)_12%,var(--card))] md:px-6">
          <div className="min-w-0 flex-1">
            <p className="text-[0.6875rem] font-semibold tracking-[0.2em] text-seal">DISCOVER</p>
            <h2 id="home-discover" className="mt-0.5 text-base leading-snug font-semibold">
              <T m={{ ja: "調べたい会社がなくても。スワイプで、知らなかった会社に出会う。", en: "Nothing to look up? Swipe to meet companies you did not know." }} />
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground"><T m={{ ja: "今日の3社・つながる会社をたどる・マイ企業図鑑", en: "Today's three · follow the ties · your collection" }} /></p>
          </div>
          <ArrowRight className="arrow-icon size-5 shrink-0 text-seal" aria-hidden />
        </Link>
      </section>

      {/* The old 企業タイプ診断 row that stood here is the course section above since JCE-188 — one door,
          not two rows saying the same thing. */}

      <ReaderTrail companies={summaries.map(({ id, name }) => ({ id, name }))} />

      {/* WHERE: head offices on the map. Every prefecture is a link; the list beside it is the same data in words. */}
      <section aria-labelledby="home-map" className="border-b border-border">
        <div className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)] gap-6 px-4 py-10 md:px-8 md:py-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-center lg:gap-16">
          <div>
            <SectionTitle id="home-map"><T m={{ ja: "本社所在地から探す", en: "Browse by head office" }} /></SectionTitle>
            <p className="mt-4 max-w-md text-sm leading-7 text-muted-foreground">
              <T m={{ ja: "掲載企業の本社がある都道府県を、地図に色の濃さで示しました。都道府県を選ぶと、そこに本社がある企業を市区町村ごとに一覧できます。", en: "The map shades each prefecture by how many listed companies have their head office there. Choose one to list its companies by city." }} />
            </p>
            <ol className="mt-6 grid max-w-md grid-cols-2 gap-x-6 border-t border-border">
              {topPrefectures.map((p) => (
                <li key={p.id} className="border-b border-border">
                  <Link href={`/prefectures/${p.id}`} className="group flex min-h-11 items-baseline justify-between gap-3 py-2 text-sm">
                    <span className="group-hover:underline group-hover:underline-offset-4"><L s={p.name} /></span>
                    <span className="figures text-xs text-muted-foreground">{regions.counts[p.id].toLocaleString("ja-JP")}<T m={{ ja: "社", en: "" }} /></span>
                  </Link>
                </li>
              ))}
            </ol>
            <Link
              href="/prefectures"
              className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-full border border-foreground px-5 text-sm hover:bg-foreground hover:text-background"
            >
              <T m={{ ja: "47都道府県の一覧と地図を見る", en: "All 47 prefectures and the map" }} />
              <ArrowRight className="arrow-icon size-4" aria-hidden />
            </Link>
          </div>
          <figure className="m-0">
            <JapanMap counts={regions.counts} className="mx-auto max-w-[30rem]" />
            <figcaption className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <JapanMapLegend />
              <span className="text-[0.6875rem] text-muted-foreground"><T m={{ ja: "出典：金融庁 EDINETコードリスト（加工）", en: "Source: EDINET code list, Financial Services Agency (processed)" }} /></span>
            </figcaption>
          </figure>
        </div>
      </section>

      {/* WHO: companies with their numbers, and what to read next. */}
      <div className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)] gap-10 px-4 py-10 md:px-8 md:py-20 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-12">
        {/* COMPANIES */}
        <section aria-labelledby="home-featured" className="min-w-0">
          <div className="flex items-baseline justify-between gap-4">
            <SectionTitle id="home-featured"><T m={{ ja: "解説つきの企業", en: "Companies with profiles" }} /></SectionTitle>
            <Link href="/companies" className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-sm text-ink">
              <T m={{ ja: "すべての企業を見る", en: "All companies" }} />
              <ArrowRight className="arrow-icon size-4" aria-hidden />
            </Link>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">
            <T m={{ ja: "事業の構造・ビジネスモデル・沿革までを、有価証券報告書に基づいて書いた企業です。", en: "Companies whose business structure, model and history are written up from their annual securities reports (in Japanese)." }} />
          </p>
          <div className="mt-6 grid gap-5">
            {featured.map((company) => (
              <FeaturedCompanyCard key={company.id} company={company} />
            ))}
          </div>
        </section>

        {/* WHAT TO READ NEXT */}
        <aside aria-label="読みもの / Reading" className="grid content-start gap-10">
          {reading && (
            <section aria-labelledby="home-reading">
              <SectionTitle id="home-reading"><T m={reading.heading} /></SectionTitle>
              <ul className="mt-5 border-t border-border">
                {reading.items.map((item) => (
                  <li key={item.key} className="border-b border-border">
                    <Link href={item.href} className="group block py-4">
                      <span className="flex items-start justify-between gap-3 font-serif text-base leading-snug font-semibold">
                        <span className="group-hover:underline group-hover:underline-offset-4"><L s={item.title} /></span>
                        <ArrowRight className="arrow-icon mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden />
                      </span>
                      {item.text && <span className="mt-1.5 line-clamp-2 block text-xs leading-5 text-muted-foreground"><L s={item.text} /></span>}
                    </Link>
                  </li>
                ))}
              </ul>
              <Link href={reading.href} className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm text-ink">
                <T m={reading.all} />
                <ArrowRight className="arrow-icon size-4" aria-hidden />
              </Link>
            </section>
          )}

          <section aria-labelledby="home-recent">
            <SectionTitle id="home-recent"><T m={{ ja: "最近更新された企業", en: "Recently updated" }} /></SectionTitle>
            <ul className="mt-5 border-t border-border">
              {recent.map((company) => {
                const primary = company.industries.find((i) => i.primary) ?? company.industries[0];
                return (
                  <li key={company.id} className="border-b border-border">
                    <Link href={`/companies/${company.id}`} className="group flex items-start justify-between gap-3 py-3.5">
                      <span className="min-w-0">
                        <span className="block truncate font-serif text-[0.9375rem] font-semibold group-hover:underline group-hover:underline-offset-4">
                          <L s={company.name} />
                        </span>
                        <span className="figures mt-0.5 block text-xs text-muted-foreground">
                          {company.code}
                          {primary && <T m={{ ja: ` ｜ ${INDUSTRY_LABELS[primary.industryId].name}`, en: ` | ${INDUSTRY_LABELS[primary.industryId].nameEn}` }} />}
                        </span>
                      </span>
                      <time dateTime={company.updatedAt} className="figures shrink-0 pt-0.5 text-xs text-muted-foreground">
                        {shortDate(company.updatedAt)}
                      </time>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        </aside>
      </div>

      {/* The editorial layer in words (JCE-297): features, articles, the lessons, the diagnosis and
          the operator page, linked from body text — the nav and cards above are visual doors, and a
          reader (or reviewer) landing here should meet the reading matter as prose too. */}
      <section aria-labelledby="home-editorial" className="border-t border-border">
        <div className="mx-auto max-w-7xl px-4 py-10 md:px-8">
          <SectionTitle id="home-editorial"><T m={{ ja: "読む・学ぶ", en: "Read and learn" }} /></SectionTitle>
          <p className="prose-ja mt-4 max-w-3xl text-sm leading-7 text-muted-foreground">
            <T
              m={{
                ja: "会社を1社ずつ読むだけでなく、業界をまたいで比べる読みものも用意しています。給与と勤続、海外売上、設立年代などを掲載企業の印字値から集計した",
                en: "Beyond reading one company at a time, there is reading that compares across industries: ",
              }}
            />
            <Link href="/features" className="link-ink"><T m={{ ja: "特集", en: "features" }} /></Link>
            <T m={{ ja: "、決算の読み方を実際の開示でたどる", en: " aggregating printed figures on pay, tenure, overseas sales and founding eras, " }} />
            <Link href="/articles" className="link-ink"><T m={{ ja: "記事", en: "articles" }} /></Link>
            <T m={{ ja: "、有価証券報告書の読み方を短いレッスンで身につける", en: " following real filings, and " }} />
            <Link href="/learn" className="link-ink"><T m={{ ja: "有報の読み方入門", en: "an introduction to reading securities reports" }} /></Link>
            <T
              m={{
                ja: "があります。どの会社から読めばよいか迷ったら、16の質問で近い産業と会社を見つける",
                en: " in short lessons. If you do not know where to start, the ",
              }}
            />
            <a href={SHINDAN_URL} className="link-ink"><T m={{ ja: "企業タイプ診断", en: "company type quiz" }} /></a>
            <T
              m={{
                ja: "からどうぞ。この百科事典の作り方、出典の扱い、編集体制は",
                en: " finds a close industry and company from 16 questions. How this encyclopedia is made, sourced and edited is on ",
              }}
            />
            <Link href="/about" className="link-ink"><T m={{ ja: "このサービスについて", en: "the about page" }} /></Link>
            <T m={{ ja: "に書いています。", en: "." }} />
          </p>
        </div>
      </section>

      <AdSlot placement="home-feature" />

      {/* JCE-320: the logo line, collected at the very bottom like every other annotation. */}
      <div className="mx-auto max-w-7xl px-4 pb-10 md:px-8">
        <PageAnnotations
          title={<T m={{ ja: "注釈・出典", en: "Notes and sources" }} />}
          groups={[
            {
              id: "annotations-company-logos",
              title: <T m={{ ja: "企業ロゴ", en: "Company logos" }} />,
              notes: [<CompanyLogoNote key="company-logos" />],
            },
          ]}
        />
      </div>
    </>
  );
}
