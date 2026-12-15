import Link from "next/link";
import type { ReactNode } from "react";
import {
  Atom,
  Banknote,
  BatteryCharging,
  BookOpen,
  Briefcase,
  Building2,
  Car,
  CircuitBoard,
  Clapperboard,
  Cpu,
  Droplets,
  Dumbbell,
  Factory,
  Fish,
  FlaskConical,
  Gamepad2,
  GraduationCap,
  Hammer,
  HeartPulse,
  House,
  Landmark,
  Layers,
  Leaf,
  Lightbulb,
  Monitor,
  Package,
  Pill,
  Plane,
  Printer,
  Rocket,
  Shield,
  Ship,
  Shirt,
  ShoppingBag,
  Smartphone,
  Sofa,
  Sprout,
  TrainFront,
  Truck,
  Utensils,
  Warehouse,
  Wheat,
  Zap,
  type LucideIcon,
} from "lucide-react";
import type { CompanyBusinessDetail } from "@/types/business-detail";
import { formatDateJa } from "@/lib/utils/format";
import { businessDetailAnchor } from "@/lib/business-detail-link";
import { F } from "@/components/i18n/figure";

/**
 * 事業の詳細（公式サイト）(JCE-274): the business pages of the company's own
 * website, quoted verbatim. This is 公式サイト記載 — the company's own words,
 * not verified against its filing — so it sits in the official-site band at
 * the bottom of the company page (tiles plus the way in) and on its own
 * noindex page (numbered cards), apart from the filing-verified sections.
 * No photograph is shown; the only marks are generic line icons matched
 * mechanically from the business name, so nothing can be mistaken for the
 * company's own product or site.
 */

const ICON_RULES: [RegExp, LucideIcon][] = [
  [/物流|運輸|配送|倉庫|フォワーディング|引越/, Truck],
  [/食品|食料|飲食|レストラン|外食|惣菜|弁当/, Utensils],
  [/米穀|精米|穀物|小麦|製粉/, Wheat],
  [/水産|漁業|魚|海産/, Fish],
  [/農業|農産|種苗|肥料/, Sprout],
  [/情報|システム|ソフトウェア|IT|デジタル|DX|クラウド|データ/, Monitor],
  [/半導体|電子|回路|基板/, CircuitBoard],
  [/通信|モバイル|スマートフォン|携帯/, Smartphone],
  [/電池|バッテリー|蓄電/, BatteryCharging],
  [/化学|ガス|樹脂|塗料|接着|フィルム|素材|材料/, FlaskConical],
  [/医薬|製薬|薬品|ワクチン/, Pill],
  [/医療|ヘルスケア|病院|介護|福祉/, HeartPulse],
  [/不動産|住宅|マンション|賃貸|ビル|開発事業/, Building2],
  [/建設|土木|建築|工事|施工/, Hammer],
  [/自動車|車両|モビリティ|タイヤ/, Car],
  [/航空|エアライン|宇宙/, Plane],
  [/船舶|造船|海運|港湾/, Ship],
  [/鉄道|交通/, TrainFront],
  [/電力|発電|エネルギー|ガス事業|石油|燃料/, Zap],
  [/環境|リサイクル|再生|脱炭素|サステナ/, Leaf],
  [/水処理|上下水|水道/, Droplets],
  [/金融|銀行|証券|保険|リース|クレジット|決済/, Landmark],
  [/小売|店舗|販売|EC|通販|百貨店|スーパー/, ShoppingBag],
  [/アパレル|衣料|繊維|ファッション/, Shirt],
  [/家具|インテリア|住設|住宅設備|キッチン|バス/, Sofa],
  [/教育|学習|スクール|塾/, GraduationCap],
  [/出版|書籍|メディア|新聞|放送/, BookOpen],
  [/映像|映画|アニメ|エンタメ|コンテンツ/, Clapperboard],
  [/ゲーム/, Gamepad2],
  [/スポーツ|フィットネス|ジム/, Dumbbell],
  [/印刷|プリンター|複写機|紙|パルプ|包装|パッケージ/, Printer],
  [/機械|装置|設備|プラント|製造|生産/, Factory],
  [/ロボット|自動化|FA/, Cpu],
  [/セキュリティ|警備|安全/, Shield],
  [/照明|電気|電機|家電/, Lightbulb],
  [/住宅|住まい|暮らし/, House],
  [/物流施設|保管|アーカイブ/, Warehouse],
  [/宇宙|衛星|ロケット/, Rocket],
  [/原子|核|放射/, Atom],
  [/資産|投資|ファンド/, Banknote],
  [/人材|派遣|採用支援|アウトソーシング/, Briefcase],
  [/包装|梱包|荷役/, Package],
];

/** Mechanical keyword → generic line icon; no match is the generic layers mark. */
export function businessIconFor(title: string, headings: string[] = []): LucideIcon {
  const text = `${title} ${headings.join(" ")}`;
  for (const [pattern, icon] of ICON_RULES) {
    if (pattern.test(text)) return icon;
  }
  return Layers;
}

/** The one-line under a tile title: the page's own first headings, joined. */
function tileSummary(page: CompanyBusinessDetail["pages"][number]): string {
  const parts = page.headings.filter((h) => h !== page.title).slice(0, 3);
  return (parts.length > 0 ? parts : page.headings.slice(0, 3)).join("・");
}

export function BusinessTiles({ detail }: { detail: CompanyBusinessDetail }) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-3">
      {detail.pages.map((page) => {
        const Icon = businessIconFor(page.title, page.headings);
        const summary = tileSummary(page);
        return (
          <li
            key={page.url}
            className="rounded-lg border border-border border-t-[3px] border-t-ink bg-card p-3 sm:p-4"
          >
            <Icon className="size-5 text-ink" aria-hidden />
            <p className="mt-1.5 text-sm font-bold leading-6">{page.title}</p>
            {summary && (
              <p className="mt-0.5 text-xs leading-5 text-muted-foreground">{summary}</p>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The 出典 line for the company page's bottom 注釈・出典. The unverified
 * notice itself stays in the band, before the reader meets the names.
 */
export function businessDetailAnnotations(detail: CompanyBusinessDetail): ReactNode[] {
  return [
    <span key="source">
      <span data-l="ja">
        出典: 公式サイトの事業ページ（
        <F s={formatDateJa(detail.fetchedAt)} />
        取得）。事業名・見出し・本文は公式サイトの記載のままの引用で、日本企業百科事典による検証は行っていません。
      </span>
      <span data-l="en">
        Source: the business pages of the company&apos;s official website, retrieved{" "}
        <F s={formatDateJa(detail.fetchedAt)} />. Business names, headings and text are
        quoted as the site prints them and have not been verified by this encyclopedia.
      </span>
    </span>,
  ];
}

/** Tiles plus the way into the detail page, for the official-site band. */
export function BusinessDetailBand({
  companyId,
  companyName,
  detail,
}: {
  companyId: string;
  companyName: string;
  detail: CompanyBusinessDetail;
}) {
  return (
    <div>
      <p className="mb-4 border-l-2 border-border pl-3 text-xs leading-5 text-muted-foreground">
        <span data-l="ja">公式サイトの記載です。検証は行っていません。</span>
        <span data-l="en">
          As printed on the official website. Not verified by this encyclopedia.
        </span>
      </p>
      <BusinessTiles detail={detail} />
      <Link
        href={`/companies/${companyId}/business`}
        className="mt-4 flex min-h-11 items-center justify-center rounded-lg bg-navy px-4 py-3 text-sm font-bold text-white transition-opacity hover:opacity-90"
      >
        <span data-l="ja">
          事業の詳細を見る（{detail.pages.length}件）<span className="arrow-icon" aria-hidden>→</span>
        </span>
        <span data-l="en">
          See {companyName}&apos;s businesses in detail ({detail.pages.length}) <span className="arrow-icon" aria-hidden>→</span>
        </span>
      </Link>
    </div>
  );
}

/** Numbered cards for the detail page: chips, quoted paragraphs, source per card. */
export function BusinessDetailCards({ detail }: { detail: CompanyBusinessDetail }) {
  return (
    <div>
      {detail.pages.map((page, index) => {
        const Icon = businessIconFor(page.title, page.headings);
        return (
          <section
            key={page.url}
            id={businessDetailAnchor(index)}
            className="mb-4 scroll-mt-28 rounded-xl border border-border bg-card p-4 sm:p-5 [&:target]:border-2 [&:target]:border-navy [&:target]:shadow-[0_0_0_4px_var(--muted)]"
          >
            <div className="flex items-center gap-2">
              <span className="figures font-mono text-sm font-bold text-ink">
                {String(index + 1).padStart(2, "0")}
              </span>
              <Icon className="size-5 shrink-0 text-ink" aria-hidden />
              <h3 className="min-w-0 text-[1.0625rem] font-bold leading-6">{page.title}</h3>
            </div>
            {page.headings.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="見出し">
                {page.headings.map((heading) => (
                  <li
                    key={heading}
                    className="rounded-full bg-muted px-2.5 py-1 text-xs leading-4 text-foreground"
                  >
                    {heading}
                  </li>
                ))}
              </ul>
            )}
            {page.paragraphs.map((paragraph, i) => (
              <p key={i} className="mt-3 text-sm leading-8">
                {paragraph}
              </p>
            ))}
            <p className="mt-4 border-t border-dashed border-border pt-3 text-xs leading-6 text-muted-foreground">
              <span data-l="ja">
                出典:{" "}
                <a
                  href={page.url}
                  target="_blank"
                  rel="noreferrer"
                  className="link-ink break-all"
                >
                  {page.url}
                </a>
                （<F s={formatDateJa(detail.fetchedAt)} />
                取得）
                <br />
                <a
                  href={page.url}
                  target="_blank"
                  rel="noreferrer"
                  className="link-ink inline-flex min-h-11 items-center font-bold"
                >
                  公式サイトで詳しく見る <span className="arrow-icon" aria-hidden>→</span>
                </a>
              </span>
              <span data-l="en">
                Source:{" "}
                <a
                  href={page.url}
                  target="_blank"
                  rel="noreferrer"
                  className="link-ink break-all"
                >
                  {page.url}
                </a>{" "}
                (retrieved <F s={formatDateJa(detail.fetchedAt)} />)
                <br />
                <a
                  href={page.url}
                  target="_blank"
                  rel="noreferrer"
                  className="link-ink inline-flex min-h-11 items-center font-bold"
                >
                  Read more on the official website <span className="arrow-icon" aria-hidden>→</span>
                </a>
              </span>
            </p>
          </section>
        );
      })}
    </div>
  );
}

export function BusinessDetailNotice({ companyName }: { companyName: string }) {
  return (
    <p className="rounded-lg border border-border bg-paper px-3 py-2.5 text-xs leading-6 text-muted-foreground">
      <span data-l="ja">
        以下は{companyName}
        の公式サイトに記載された内容の引用です。日本企業百科事典による検証は行っていません。数字は公式サイトの記載であり、有価証券報告書の数値とは分けて読んでください。
      </span>
      <span data-l="en">
        Below is quoted from {companyName}&apos;s official website. It has not been
        verified by this encyclopedia. Figures are as the official site prints them;
        read them apart from the figures in the securities report.
      </span>
    </p>
  );
}

