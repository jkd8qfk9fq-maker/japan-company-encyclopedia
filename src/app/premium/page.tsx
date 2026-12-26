import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BETA_PAYMENT_URL } from "@/components/engagement/beta-offer";
import { ReportPreviewInvite } from "@/components/engagement/report-preview-invite";
import { TrackedLink } from "@/components/analytics/tracked-link";
import { T } from "@/components/i18n/t";
import { SITE_NAME } from "@/lib/site";
import { BTOB_INQUIRY_FORM_URL, DIAGNOSIS_URL } from "@/lib/support";
import { ReportAnalysisImage } from "@/assets/premium/report-analysis";
import { ReportLaptopImage } from "@/assets/premium/report-laptop";
import { ReportPhoneImage } from "@/assets/premium/report-phone";
import { ReportPrintImage } from "@/assets/premium/report-print";

export const metadata: Metadata = {
  title: "プレミアムのご案内",
  description: `${SITE_NAME}のプレミアム（有料β）で開くもの——「この会社の今」の答え、分布・推移・経済指標の分析、印刷・PDF、決算定期便を、実際の画面とあわせて説明します。`,
  alternates: { canonical: "/premium" },
};

/**
 * The premium explainer (JCE-167): what the paid beta opens, shown with the real screens. The operator asked
 * for this page in the header menu (2026-11-29), explained "with the actual screens as reference" — so the
 * visuals are captures of this site's own company report (ミスミグループ本社), framed as a laptop and a
 * phone the way a device mockup presents them. Nothing here promises a feature the free/paid boundary does
 * not have: the copy follows the R8 difference table (the canonical wording) and the analysis gate's own
 * description of what sits inside it. One destination only (the enrolment link), per the UX principles.
 *
 * JCE-171: the company report itself is premium again (it was open under JCE-075 when this page was
 * written), so the table carries the report as its own premium row, and the 「この会社の今」 row no longer
 * promises free readers the questions entrance — that entrance sits inside the report's door now.
 *
 * JCE-189: the door has one free preview — the first chapter of one company per browser — and this
 * page carries its invitation (「まず1社、無料で読む」) and the comparison row that says so.
 */

function LaptopFrame() {
  return (
    <div className="relative">
      <div className="overflow-hidden rounded-t-lg border border-foreground/25 shadow-2xl">
        <Image
          src={ReportLaptopImage}
          alt="企業レポートの実際の画面（ミスミグループ本社）：冒頭の要点と「この会社の今」"
          width={1400}
          height={957}
          className="block w-full"
          priority
        />
      </div>
      <div className="mx-auto h-3 w-[104%] max-w-none -translate-x-[2%] rounded-b-xl bg-foreground/60" aria-hidden />
      <div className="absolute -bottom-16 -right-2 w-24 sm:w-32 md:-right-6 md:w-40">
        <PhoneFrame />
      </div>
    </div>
  );
}

function PhoneFrame() {
  return (
    <div className="overflow-hidden rounded-[1.4rem] border-4 border-foreground/70 bg-foreground/70 shadow-2xl">
      <Image
        src={ReportPhoneImage}
        alt="スマートフォンでの企業レポートの実際の画面（ミスミグループ本社）"
        width={780}
        height={1100}
        className="block w-full rounded-2xl"
      />
    </div>
  );
}

function ScreenFigure({ src, alt, width, height, caption }: { src: string; alt: string; width: number; height: number; caption: string }) {
  return (
    <figure className="mt-6">
      <div className="overflow-hidden rounded-lg border border-foreground/25 shadow-xl">
        <Image src={src} alt={alt} width={width} height={height} className="block w-full" />
      </div>
      <figcaption className="mt-2 text-xs leading-5 text-muted-foreground">{caption}</figcaption>
    </figure>
  );
}

// JCE-203 (解決案6): the manual-operation caveats in this table and in the digest section below
// are worded as what they are during the β — something the operator runs by hand, company by
// company, for the readers who came first — without changing the facts (the digest is checked
// and sent company by company; the prediction round is one company a week, β readers first)
// or the ○/△ marks themselves.
const COMPARISON: { label: string; free: string; premium: string }[] = [
  { label: "上場企業の会社ページ（事業・財務・歴史・つながり）を出典つきで読む", free: "○", premium: "○" },
  { label: "決算の読み方を、実在企業の数字で1回3〜5分ずつ学ぶ（分析訓練）", free: "○", premium: "○" },
  { label: "気になる1社について、自分の数字と業界の真ん中の値を見比べる", free: "○", premium: "○" },
  { label: "企業レポート（5期の数字・売上の内訳・業界の中での位置を、印刷できる1枚にまとめたもの）を読む", free: "1社・第1章のみ無料体験", premium: "○" },
  { label: "業界のポジショニングマップ（縦軸と横軸の数値を選んで、業界の中での立ち位置を見る図）を使う", free: "—", premium: "○" },
  { label: "保存した企業（マイ企業図鑑）を、ログインするだけで端末をまたいで一括管理する", free: "×", premium: "○" },
  { label: "出会った会社の記録と実績（マイ企業図鑑のコレクション）を、ログインするだけで端末をまたいで引き継ぐ", free: "×", premium: "○" },
  { label: "学習の進捗（答えた問題・レッスン完了・復習の予定）を、ログインするだけで端末をまたいで引き継ぐ", free: "×", premium: "○" },
  { label: "1社の数字を9つの視点で分解して読み、3つの問い（儲かっているか／何が稼いでいるか／何に力を入れているか）への答えを文章で読む（「この会社の今」）", free: "×", premium: "○" },
  { label: "分解した分析を、印刷・PDFで手元に残す", free: "×", premium: "○" },
  { label: "決算発表のタイミングで、見ている会社の決算に気づける（決算定期便）", free: "×", premium: "○（β期間中は運営者が1社ずつ確認して届けます）" },
  { label: "決算の前に自分の予想を置き、発表後に答え合わせをする", free: "△（週1社の先行体験。β参加者を優先して案内します）", premium: "△（同左）" },
];

export default function PremiumPage() {
  return (
    <div className="mx-auto max-w-3xl px-5 pt-5 pb-8 md:px-8 md:pt-10">
      <p className="eyebrow" aria-hidden>Premium</p>
      <h1 className="mt-1 font-serif text-[1.625rem] leading-tight font-semibold md:text-[2.25rem]">
        <T m={{ ja: "プレミアムで開くもの", en: "What Premium opens" }} />
      </h1>
      <p className="prose-ja mt-6">
        {SITE_NAME}の会社ページは、無料で読めます。プレミアム（有料β）は、企業レポートと、その中にある分析レイヤーを開くプランです。1社の数字を分解して読み、3つの問いへの答えを文章で読む。分析を印刷・PDFで手元に残す。決算のタイミングを逃さない。このページでは、実際の画面とあわせて、プレミアムで何が開くかを説明します。
      </p>

      <div className="mt-10 pb-20 md:pb-24">
        <LaptopFrame />
        <p className="mt-3 text-xs leading-5 text-muted-foreground">
          画面は実際の企業レポート（ミスミグループ本社）です。数字は同社の有価証券報告書に基づきます。
        </p>
      </div>

      <section aria-labelledby="premium-now" className="mt-4">
        <h2 id="premium-now" className="font-serif text-xl font-semibold">
          <T m={{ ja: "「この会社の今」が、文章で読める", en: "“This company, now” — answered in prose" }} />
        </h2>
        <div className="prose-ja mt-4 space-y-4">
          <p>
            企業レポートは、プレミアムで開くレポートです。その冒頭には、3つの問いがあります。「儲かっているか・お金の動きはどうか」「何が稼いでいるか」「何に力を入れているか」。プレミアムでは、その答えが文章で読めます。
          </p>
          <p>
            答えは、1社の数字を9つの視点（売上の中身・利益の質・お金の残り方など）で分解した分析をもとに組み立てた要約で、文中の数字はレポート内の表と同じ値です。良い・悪いの判断は含みません。
          </p>
        </div>
      </section>

      {/* JCE-189: the trial — one company's report head, free, before enrolling. The invitation
          itself (and its spent state) is the client component; this section is its place. */}
      <section aria-labelledby="premium-preview" className="mt-16">
        <h2 id="premium-preview" className="font-serif text-xl font-semibold">
          <T m={{ ja: "まず1社、無料で読む", en: "First, read one company free" }} />
        </h2>
        <ReportPreviewInvite />
      </section>

      <section aria-labelledby="premium-analysis" className="mt-16">
        <h2 id="premium-analysis" className="font-serif text-xl font-semibold">
          <T m={{ ja: "分布・推移・経済指標まで読める", en: "Distributions, trends and economic indicators" }} />
        </h2>
        <div className="prose-ja mt-4 space-y-4">
          <p>
            無料で読めるのは、各社の値と業界の中央値までです。プレミアムでは、分布の全体像（四分位・順位・パーセンタイル）、複数期の推移、業界に対応づけた経済指標との接続まで開きます。「その数字が、業界の中でどこにあるのか」が分かります。
          </p>
        </div>
        <ScreenFigure
          src={ReportAnalysisImage}
          alt="企業レポート「5観点の分析」の実際の画面：業界内の位置を示すレーダーチャートとパーセンタイル"
          width={1400}
          height={1093}
          caption="企業レポートの「5観点の分析」（ミスミグループ本社）。順位とパーセンタイルは、主たる産業が同じ掲載企業の中での位置です。"
        />
      </section>

      <section aria-labelledby="premium-print" className="mt-16">
        <h2 id="premium-print" className="font-serif text-xl font-semibold">
          <T m={{ ja: "分析を、印刷・PDFで手元に残せる", en: "Keep the analysis — print and PDF" }} />
        </h2>
        <div className="prose-ja mt-4 space-y-4">
          <p>
            分析を含むレポート全体を、印刷・PDFで保存できます。畳んである数字の表も、すべて開いた状態で印刷されます。調べた会社を、あとから読み返す資料として手元に残せます。
          </p>
        </div>
        <ScreenFigure
          src={ReportPrintImage}
          alt="印刷用レポートの実際の画面（ミスミグループ本社）"
          width={1300}
          height={1300}
          caption="印刷用ページ（ミスミグループ本社の企業レポート）。この形でPDFに保存できます。"
        />
      </section>

      <section aria-labelledby="premium-digest" className="mt-16">
        <h2 id="premium-digest" className="font-serif text-xl font-semibold">
          <T m={{ ja: "決算のタイミングを逃さない", en: "Do not miss a filing" }} />
        </h2>
        <div className="prose-ja mt-4 space-y-4">
          <p>
            決算定期便は、決算発表のタイミングで、見ている会社の新しい決算に気づける仕組みです。プレミアムでは、定期便をメールでもお届けし、新しい機能やレッスンを先行してご案内します（β期間中は、運営者が1社ずつ確認してお届けします）。
          </p>
          <p>
            決算の前に自分の予想を置き、発表後に答え合わせをする「予測と答え合わせ」は、現在は週1社の先行体験として、β参加者を優先して案内しています。
          </p>
        </div>
      </section>

      <section aria-labelledby="premium-noads" className="mt-16">
        <h2 id="premium-noads" className="font-serif text-xl font-semibold">
          <T m={{ ja: "広告が表示されません", en: "No advertising" }} />
        </h2>
        <div className="prose-ja mt-4 space-y-4">
          <p>
            プレミアムの期間中は、広告を表示しません（広告自体は現在準備中です）。
          </p>
        </div>
      </section>

      <section aria-labelledby="premium-compare" className="mt-16">
        <h2 id="premium-compare" className="font-serif text-xl font-semibold">
          <T m={{ ja: "無料とプレミアムの違い", en: "Free and Premium, side by side" }} />
        </h2>
        <div className="mt-6 overflow-x-auto">
          <table className="w-full border-collapse text-sm leading-6">
            <thead>
              <tr className="border-b border-foreground text-left">
                <th scope="col" className="py-3 pr-4 font-semibold">できること</th>
                <th scope="col" className="w-24 py-3 pr-4 font-semibold">無料</th>
                <th scope="col" className="w-32 py-3 font-semibold">プレミアム</th>
              </tr>
            </thead>
            <tbody>
              {COMPARISON.map((row) => (
                <tr key={row.label} className="border-b border-border align-top">
                  <td className="py-3 pr-4">{row.label}</td>
                  <td className="py-3 pr-4">{row.free}</td>
                  <td className="py-3">{row.premium}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* JCE-234 (不足10): the price ladder made visible — free entrance, the ¥390 diagnosis plan,
          the ¥1,100 premium beta, and the companies-and-schools form — in one place, so a reader
          can see which step opens what before enrolling. Prices, the free/paid boundary and the
          beta measurement terms are unchanged; this section only arranges what already exists.
          The ¥390 plan is a separate plan sold on the diagnosis site and does not open the
          company report (JCE-140); the form step carries no price and no product offer (JCE-228). */}
      <section id="premium-ladder" aria-labelledby="premium-ladder-heading" className="mt-16 scroll-mt-28">
        <h2 id="premium-ladder-heading" className="font-serif text-xl font-semibold">
          <T m={{ ja: "プランの階段", en: "The plan ladder" }} />
        </h2>
        <p className="prose-ja mt-4">
          入口は無料です。深く知りたい範囲に合わせて、有料の段が2つあります。企業・学校での活用は、価格表ではなく相談の受け皿からどうぞ。
        </p>
        <ol className="mt-6 space-y-4">
          <li className="rounded-md border border-border bg-card p-5">
            <p className="flex flex-wrap items-baseline gap-x-3">
              <span className="font-serif text-lg font-semibold">無料</span>
              <span className="text-sm text-muted-foreground">まず出会う・読む・学ぶ</span>
            </p>
            <p className="prose-ja mt-2 text-sm leading-7 text-muted-foreground">
              企業タイプ診断で自分に近い会社と出会い、百科事典の会社ページを出典つきで読み、決算の読み方をレッスンで学べます。企業レポートは、1社の第1章だけ無料で読めます。
            </p>
            <p className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm">
              <a href={DIAGNOSIS_URL} className="underline underline-offset-4">日本企業百科事典 企業タイプ診断（無料）</a>
              <Link href="/learn" className="underline underline-offset-4">決算の読み方を学ぶ</Link>
            </p>
          </li>
          <li className="rounded-md border border-border bg-card p-5">
            <p className="flex flex-wrap items-baseline gap-x-3">
              <span className="font-serif text-lg font-semibold">月額390円</span>
              <span className="text-sm text-muted-foreground">企業タイプ診断プレミアム（税込）</span>
            </p>
            <p className="prose-ja mt-2 text-sm leading-7 text-muted-foreground">
              診断サイトのプランで、企業タイプ診断の全機能が使え、広告が表示されなくなります。はじめの7日間は無料で、その間に解約すれば料金はかかりません。企業レポート（分析レイヤー）はこのプランでは開きません——それは次の段です。
            </p>
            <p className="mt-3 text-sm">
              <a href={`${DIAGNOSIS_URL}plan/`} target="_blank" rel="noopener" className="underline underline-offset-4">プランの内容と申し込み（診断サイト）</a>
            </p>
          </li>
          <li className="rounded-md border border-foreground/25 bg-card p-5">
            <p className="flex flex-wrap items-baseline gap-x-3">
              <span className="font-serif text-lg font-semibold">月額1,100円</span>
              <span className="text-sm text-muted-foreground">プレミアム（有料β・税込）</span>
            </p>
            <p className="prose-ja mt-2 text-sm leading-7 text-muted-foreground">
              このページのプランです。企業レポートと「この会社の今」の答え、分布・推移・経済指標の分析、印刷・PDF保存、決算定期便のメール配信と先行案内が開き、広告も表示されません。学習のレッスン自体は無料のままです。決算が出た夜に、気になる会社の数字を分解して読む。就活で、志望企業の事業と給与・勤続を同じ物差しで比べる——そういう場面で開く段です。
            </p>
            <p className="mt-3 text-sm">
              <a href="#premium-signup" className="underline underline-offset-4">申し込みへ（このページの下）</a>
            </p>
          </li>
          <li className="rounded-md border border-border bg-card p-5">
            <p className="flex flex-wrap items-baseline gap-x-3">
              <span className="font-serif text-lg font-semibold">企業・学校の方へ</span>
              <span className="text-sm text-muted-foreground">価格表ではなく、相談の受け皿</span>
            </p>
            <p className="prose-ja mt-2 text-sm leading-7 text-muted-foreground">
              採用や授業など、企業・学校でこの百科事典の活用に関心がある方は、専用のフォームからお知らせください。内容を伺ったうえで、できることをご相談します。
            </p>
            <p className="mt-3 text-sm">
              <TrackedLink href={BTOB_INQUIRY_FORM_URL} event="btob_inquiry_click" className="underline underline-offset-4">専用のフォーム</TrackedLink>
            </p>
          </li>
        </ol>
      </section>

      <section id="premium-signup" aria-label="申し込み" className="mt-16 rounded-md border border-foreground/25 bg-card p-5 md:p-6">
        <p className="text-xs font-semibold tracking-[0.12em] text-muted-foreground">有料β（先行）</p>
        <h2 className="mt-2 font-serif text-[1.375rem] font-semibold">プレミアム（有料β）の申し込み</h2>
        <p className="mt-4">
          <span className="font-serif text-[1.5rem] font-semibold">月額1,100円</span>
          <span className="ml-2 text-sm text-muted-foreground">（税込）／いつでも解約できます</span>
        </p>
        <p className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-3">
          {/* JCE-185: the funnel's S5b — the enrolment click sends the begin_checkout name (nothing else). */}
          <TrackedLink
            href={BETA_PAYMENT_URL}
            event="begin_checkout"
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-foreground px-5 text-sm font-semibold text-background transition-opacity hover:opacity-90"
          >
            申し込む（Stripeの決済ページへ）
            <ArrowRight className="arrow-icon size-4" aria-hidden />
          </TrackedLink>
          <Link href="/tokushoho" className="text-sm underline underline-offset-4">
            特定商取引法に基づく表記
          </Link>
        </p>
        <p className="mt-4 text-sm leading-6">
          すでに申し込んだ方は、
          <Link href="/account" className="underline underline-offset-4">ログイン</Link>
          すると、購入コードを入力しなくても企業レポートが開きます（申し込み時のメールアドレスでログインしてください）。
        </p>
        <p className="mt-4 text-xs leading-6 text-muted-foreground">
          ※βは開発中のサービスです。機能の追加・変更があります。データと表示についての注意は
          <Link href="/about" className="underline underline-offset-4">このサービスについて</Link>
          をご覧ください。
        </p>
      </section>
    </div>
  );
}
