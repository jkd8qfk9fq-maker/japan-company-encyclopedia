import type { Metadata } from "next";
import { ADS_ENABLED } from "@/components/ads/ad-slot";
import Link from "next/link";
import { SITE_NAME } from "@/lib/site";
import { BTOB_INQUIRY_FORM_URL } from "@/lib/support";
import { TrackedLink } from "@/components/analytics/tracked-link";
import { T } from "@/components/i18n/t";
import { L } from "@/components/i18n/label";

export const metadata: Metadata = {
  title: "このサービスについて",
  description: `${SITE_NAME}が何を目指し、どのように情報をつくっているか。`,
  alternates: { canonical: "/about" },
};

const PRINCIPLES = [
  {
    title: "何をしている会社かを、最初に。",
    body: "企業ページは、会社名・一文の説明・事業構造の順に並んでいます。数秒で「何の会社か」がわかることを、いちばん大切にしています。",
  },
  {
    title: "出典のない事実は載せません。",
    body: "事業の説明、売上・利益の数値、歴史は、有価証券報告書や決算短信、各社の公式資料に基づいています。各項目の「出典を見る」から、元の資料を確認できます。確認できなかった情報は、推測で埋めずに空欄のままにしています。",
  },
  {
    title: "AIが作成し、検査を通して公開します。",
    body: "掲載内容はAIが公開資料を読み取って作成しています。数字は原資料の印字値とXBRLの値で突き合わせ、出典のない項目や掲載ルールに反する記述は自動検査で止めます。検査を通らない内容は公開しません。誤りが見つかった場合は資料を確認して訂正し、訂正の記録を残します。編集の体制は下の「編集体制」に書いています。",
  },
  {
    title: "投資の判断材料ではありません。",
    body: "いまの株価や投資指標は扱いません。有価証券報告書に印字された年間の最高・最低株価だけを、業績と分けて「市場」の欄に載せています。売上と利益は、会社の規模と事業を理解するための手がかりとして掲載しています。投資の勧誘や助言を目的としたものではありません。",
  },
];

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-3xl px-5 pt-5 pb-8 md:px-8 md:pt-10">
      <p className="eyebrow" aria-hidden>About</p>
      <h1 className="mt-1 font-serif text-[1.625rem] leading-tight font-semibold md:text-[2.25rem]">このサービスについて</h1>
      <p className="mt-8 text-[1.25rem] leading-[1.9] md:text-[1.5rem]">
        {SITE_NAME}は、日本の上場企業を、会社名ではなく「何をしている会社なのか」から理解するための百科事典です。
      </p>

      <ol className="mt-16 border-t border-foreground">
        {PRINCIPLES.map((p, i) => (
          <li key={p.title} className="grid gap-3 border-b border-border py-10 md:grid-cols-[4rem_1fr]">
            <span className="wordmark figures text-3xl text-muted-foreground" aria-hidden>
              {String(i + 1).padStart(2, "0")}
            </span>
            <div>
              <h2 className="font-serif text-xl font-semibold"><L s={p.title} /></h2>
              <p className="prose-ja mt-3">{p.body}</p>
            </div>
          </li>
        ))}
      </ol>

      {/* 編集体制（JCE-297）。実態どおりに書く: AI作成と機械的照合、人手が担う範囲、責任者の実名。
          全件を人手でレビューしている等の、実態にない体制は書かない。 */}
      <section id="editorial" aria-labelledby="editorial-heading" className="mt-16 scroll-mt-28">
        <h2 id="editorial-heading" className="font-serif text-xl font-semibold">編集体制</h2>
        <div className="prose-ja mt-4 space-y-4">
          <p>
            編集責任者は杉本玲於（LEO SUGIMOTO）です。運営者YUGENQとして掲載方針を決め、誤りの報告への対応と訂正の判断に責任を持ちます。
            <Link href="/tokushoho" className="link-ink">特定商取引法に基づく表記</Link>
            の運営統括責任者と同一人物です。
          </p>
          <p>
            企業ページ・特集・記事の本文は、AIが有価証券報告書などの公開資料を読み取って作成しています。AIが担うのは、資料の読み取り、本文の下書き、数字の転記です。転記した数字は原資料に印字された値とXBRLの値で突き合わせ、出典が示されていない項目、推測で埋めた記述、投資指標にあたる語は、公開前の自動検査で止めます。検査を通らない内容は公開しません。確認できなかった情報は空欄のままにし、要確認として扱います。
          </p>
          <p>
            人手が担うのは、掲載方針と特集のテーマの決定、誤りの報告を受けたときの出典確認と訂正の判断です。訂正した場合は、変更前・変更後と理由を改訂記録として残し、企業のページとレポートの「修正履歴」で公開します。会社が訂正の書類を出した場合も、掲載内容を訂正後の内容に差し替えます。手順の詳細と実例は、下の「検証のしかた」に書いています。
          </p>
          <p>
            誤りを見つけた場合は、<Link href="/contact" className="link-ink">お問い合わせ・誤りの報告</Link>からお知らせください。報告は出典で確認してから訂正し、推測で直すことはしません。
          </p>
        </div>
      </section>

      {/* 検証の手順と訂正の実例（JCE-201）。手順は既存の実装（日次の開示確認、転記と XBRL の突合、
          計算値の式の明示、訂正の適用と修正履歴）に即して書き、実例は改訂記録と原典で確認できたものだけを載せる。 */}
      <section id="verification" aria-labelledby="verification-heading" className="mt-16 scroll-mt-28">
        <h2 id="verification-heading" className="font-serif text-xl font-semibold">検証のしかた</h2>
        <div className="prose-ja mt-4 space-y-4">
          <p>
            掲載した数字が原資料と一致し続けるよう、次の4つの手順で確かめています。
          </p>
          <ol className="list-decimal space-y-2 pl-5">
            <li>
              <strong>検知</strong>：EDINET に出た開示を毎日確認し、新しい有価証券報告書・半期報告書と、訂正の書類（訂正有価証券報告書・訂正半期報告書）を見つけます。
            </li>
            <li>
              <strong>転記</strong>：数字は、有価証券報告書の「主要な経営指標等の推移」などに印字された値をそのまま転記し、XBRL の値と突き合わせてから載せます。
            </li>
            <li>
              <strong>突合</strong>：「計算値」は印字された値だけから計算し、計算の定義（式）を各ページの出典欄に書きます。四半期の数値は、半期報告書・有価証券報告書の数値と照合してから載せます。
            </li>
            <li>
              <strong>訂正適用</strong>：会社が訂正の書類を出したら、掲載内容を訂正後の内容に差し替えます。数字が変わらない訂正でも、出典は訂正の書類に移します。直した内容は、企業のページとレポートの「修正履歴」に残します。
            </li>
          </ol>
          <p>訂正を適用した実例です。</p>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <Link href="/companies/fuji-nihon" className="link-ink">フジ日本</Link>
              の平均年間給与に、8,759,000,000円という値が入っていました。有価証券報告書の印字は8,759千円（8,759,000円）で、掲載値はその1,000倍でした。2026年11月、推測で直すことはせず、いったん空欄にしました。その後、原資料の「従業員の状況」を確認し、8,759,000円を掲載しました。
            </li>
            <li>
              <Link href="/companies/zeria-pharmaceutical" className="link-ink">ゼリア新薬工業</Link>
              は、2026年11月25日に訂正半期報告書を提出しました。半期の数字そのものは変わりませんでしたが、掲載している半期データの出典を、もとの半期報告書から訂正半期報告書に差し替えました（2026年11月29日）。数字が変わらない訂正でも、根拠は新しい書類に移します。
            </li>
          </ul>
        </div>
      </section>

      {/* 公共データ利用規約（PDL 1.0）が求める表示：提供元と URL、規約の名称と原文の URL、編集・加工したことと
          その主体、国が作成したものそのものではないこと。文言は docs/source-terms.md の案A（JCE-036）。 */}
      <section id="data" aria-labelledby="data-heading" className="mt-16 scroll-mt-28">
        <h2 id="data-heading" className="font-serif text-xl font-semibold">データの出典と加工について</h2>
        <div className="prose-ja mt-4 space-y-4">
          <p>
            このサイトの企業データは、金融庁の EDINET（
            <a href="https://disclosure2.edinet-fsa.go.jp/" className="link-ink">EDINET閲覧（提出）サイト</a>
            ）で公開されている有価証券報告書などをもとに、運営者名 YUGENQ が編集・加工して作成したものです。国（金融庁）が作成したものそのものではなく、国が内容を保証するものでもありません。各項目の「出典を見る」から、もとの書類を確認できます。
          </p>
          <p>
            旧社名やブランド名など、有価証券報告書に書かれていない背景の一部は、日本語版ウィキペディアを補助的に参照し、自分の言葉で書いています。参照した項目には、出典としてその記事を示しています。
          </p>
          <p className="text-sm text-muted-foreground">
            出典：<a href="https://disclosure2.edinet-fsa.go.jp/" className="link-ink">EDINET閲覧（提出）サイト</a>、
            <a href="https://www.digital.go.jp/resources/open_data/public_data_license_v1.0" className="link-ink">
              公共データ利用規約（第1.0版）
            </a>
            <br />
            運営者名：YUGENQ
          </p>
        </div>
      </section>

      {/* 広告・PR の扱い（JCE-036）。広告はまだ載せていないが、載せる前に方針を公開しておく。 */}
      <section id="advertising" aria-labelledby="advertising-heading" className="mt-16 scroll-mt-28">
        <h2 id="advertising-heading" className="font-serif text-xl font-semibold">広告とPR表記について</h2>
        <div className="prose-ja mt-4 space-y-4">
          <p>
            {ADS_ENABLED
              ? "このサイトは Google AdSense による広告を掲載しています（扱う情報はプライバシーポリシーをご覧ください）。広告は次の方針に従います。"
              : "現在、このサイトに広告は掲載していません。今後掲載する場合は、次の方針に従います。"}
          </p>
          <ul className="list-disc space-y-2 pl-5">
            <li>広告・アフィリエイトリンク・広告主の依頼による記事には、すべて「広告」または「PR」と明示します。</li>
            <li>企業の一文の説明、事業構造、ビジネスモデル、財務、沿革の中や、記述とその出典の間には広告を置きません。</li>
            <li>広告主の依頼や報酬によって、企業の解説の内容や掲載の順番を変えることはありません。</li>
            <li>証券口座の開設や金融商品の購入を勧める広告・アフィリエイトは掲載しません。</li>
          </ul>
        </div>
      </section>

      {/* 注意書きの集約先（JCE-156）。各ページに散らばっていた免責・注記はここにまとめ、
          ページ側には出典表示と、数値そのものの性質を示す表示（計算値・会社予想など）だけを残す。 */}
      <section id="notes" aria-labelledby="notes-heading" className="mt-16 scroll-mt-28">
        <h2 id="notes-heading" className="font-serif text-xl font-semibold">データと表示についての注意</h2>
        <div className="prose-ja mt-4 space-y-4">
          <p>
            このサイトは、企業が「何をしている会社か」を理解するための百科事典です。投資の勧誘や助言を目的としたものではなく、いまの株価・投資指標・推奨は扱いません。個別銘柄の売買の判断は、ご自身の責任でお願いします。
          </p>
          <p>
            掲載内容は公開資料をもとに運営者が編集・加工して作成しています。正確であるよう努めていますが、誤りや古い情報が含まれることがあり、内容の正確性・完全性・最新性を保証するものではありません。重要な判断の前には、各社が公開している原資料をご確認ください。責任の範囲などの条件は<Link href="/terms-of-use" className="link-ink">利用規約</Link>に定めています。
          </p>
          <p>
            第1・第3四半期の数値には、会社が発表した決算短信を <a href="https://edinetdb.jp/" className="link-ink" rel="noopener">EDINET DB</a> が構造化したデータを使っています。これは公開資料を機械的に処理した情報で、解析の過程で誤差が生じることがあるため、重要な判断には会社の決算短信の原本をご確認ください。当サイトは EDINET DB の数値を、同じ会社の半期報告書・有価証券報告書の数値と照合してから掲載しています。
          </p>
          <p>
            「計算値」と示した数値は、有価証券報告書などに印字された数値から計算したもので、計算の定義は各ページの出典欄に書いています。会社が公表した業績見通しは「会社予想」と示しており、当サイトの見通しではありません。
          </p>
          <p>
            分析訓練（β）は開発中のサービスです。機能の追加・変更があります。
          </p>
        </div>
      </section>

      {/* 企業・学校の受け皿（JCE-228）。法人向けページや商品の説明は作らず、専用フォームへの1行だけを置く。 */}
      <section id="for-organizations" aria-labelledby="for-organizations-heading" className="mt-16 scroll-mt-28">
        <h2 id="for-organizations-heading" className="font-serif text-xl font-semibold">
          <T m={{ ja: "企業・学校の方へ", en: "For companies and schools" }} />
        </h2>
        <p className="prose-ja mt-4">
          <T
            m={{
              ja: "採用や授業など、企業・学校でこの百科事典の活用に関心がある方は、",
              en: "If your company or school is interested in using this encyclopedia, for hiring, classes or anything else, please tell us through ",
            }}
          />
          <TrackedLink href={BTOB_INQUIRY_FORM_URL} event="btob_inquiry_click" className="link-ink">
            <T m={{ ja: "専用のフォーム", en: "the dedicated form" }} />
          </TrackedLink>
          <T m={{ ja: "からお知らせください。授業向けには、", en: ". For classes, see " }} />
          <Link href="/school" className="link-ink">
            <T m={{ ja: "教材パックの目次と1単元の見本", en: "the material pack contents and a sample unit" }} />
          </Link>
          <T m={{ ja: "と、採用向けには", en: ", and for recruiting, " }} />
          <Link href="/recruiting" className="link-ink">
            <T m={{ ja: "企業理解ページの見本", en: "a sample company-understanding page" }} />
          </Link>
          <T m={{ ja: "をそのまま開けます。", en: ", open as-is." }} />
        </p>
      </section>

      {/* 運営と関連サービス（JCE-277）。ブランド名で検索した人と検索エンジンの双方に、百科事典・診断・
          運営者が同一の運営であることを本文でも明示する。 */}
      <section id="operator" aria-labelledby="operator-heading" className="mt-16 scroll-mt-28">
        <h2 id="operator-heading" className="font-serif text-xl font-semibold">運営と関連サービス</h2>
        <p className="prose-ja mt-4">
          {SITE_NAME}（kigyo-hyakka.com）は、YUGENQ が運営しています。同じ運営者の公式診断に、
          <a href="https://shindan.kigyo-hyakka.com/" className="link-ink">日本企業百科事典 企業タイプ診断</a>
          があります。16の質問に答えると、4つの軸で分析した60の産業と上場企業の中から、自分に近い産業と会社を無料で見つけられ、そのままこの百科事典の企業ページで事業と数字を確かめられます。運営者のサイトは
          <a href="https://yugenq.kigyo-hyakka.com/" className="link-ink">YUGENQ</a>です。
        </p>
      </section>

      <p className="mt-16 text-muted-foreground">
        誤りを見つけた場合は、<Link href="/contact" className="link-ink">お問い合わせ・誤りの報告</Link>からお知らせください。
        個人情報の扱いは<Link href="/privacy" className="link-ink">プライバシーポリシー</Link>をご覧ください。
      </p>
    </div>
  );
}
