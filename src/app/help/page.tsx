import type { Metadata } from "next";
import Link from "next/link";
import { SITE_NAME, siteUrl } from "@/lib/site";
import { DIAGNOSIS_URL } from "@/lib/support";
import { T } from "@/components/i18n/t";
import type { Message } from "@/lib/i18n";

export const metadata: Metadata = {
  title: "使い方・よくある質問",
  description: `${SITE_NAME}の使い方と、よくある質問。データの出典、更新、保存される情報、プレミアムプラン、困ったときの対処。`,
  alternates: { canonical: "/help" },
};

const STEPS: { title: Message; body: React.ReactNode; bodyEn: React.ReactNode }[] = [
  { title: { ja: "会社を探す", en: "Find a company" }, body: <>名前や証券コードで<Link href="/search" className="link-ink">検索</Link>するか、<Link href="/industries" className="link-ink">業界</Link>・<Link href="/prefectures" className="link-ink">本社所在地</Link>からたどります。</>, bodyEn: <><Link href="/search" className="link-ink">Search</Link> by name or securities code, or start from an <Link href="/industries" className="link-ink">industry</Link> or a <Link href="/prefectures" className="link-ink">head office location</Link>.</> },
  { title: { ja: "3秒で「何の会社か」をつかむ", en: "See what a company does in three seconds" }, body: <>企業ページのいちばん上に、事業の構造を図で置いています。続けて、お金の流れ、5期分の数字、沿革、つながりを読めます。</>, bodyEn: <>At the top of each company page is a diagram of how its business is structured. Below it are how money flows, five years of figures, its history and its connections.</> },
  { title: { ja: "つながりから、次の会社へ", en: "Follow connections to the next company" }, body: <><Link href="/network" className="link-ink">企業ネットワーク</Link>で取引先や競合を立体でたどるか、<Link href="/discover" className="link-ink">発見</Link>で1社ずつスワイプして出会います。</>, bodyEn: <>Follow suppliers, customers and competitors in 3D in the <Link href="/network" className="link-ink">company network</Link>, or swipe through companies one at a time in <Link href="/discover" className="link-ink">Discover</Link>.</> },
  { title: { ja: "気になる会社をフォローする", en: "Follow the companies you care about" }, body: <>企業ページの「フォロー」を押すと、新しい決算が出たときにベルのマークでお知らせします。出会った会社は<Link href="/discover/collection" className="link-ink">マイ企業図鑑</Link>に残ります。</>, bodyEn: <>Press “Follow” on a company page and the bell tells you when new results are out. Companies you have met stay in <Link href="/discover/collection" className="link-ink">My company collection</Link>.</> },
];

// Plain strings as well as the rendered answer: the same text feeds the FAQ structured data below.
const FAQ: { group: string; groupEn: string; items: { q: string; a: string; qEn: string; aEn: string }[] }[] = [
  {
    group: "掲載している内容",
    groupEn: "What is on the site",
    items: [
      { q: "データはどこから来ていますか？", a: "金融庁の EDINET で公開されている有価証券報告書と半期報告書がもとです。第1・第3四半期の数字だけは、EDINET DB が決算短信を構造化したデータを、EDINET の数字と照合したうえで使っています。各ページの下に、出典の書類を載せています。", qEn: "Where does the data come from?", aEn: "From annual and semi-annual securities reports published on EDINET, run by Japan's Financial Services Agency. Only the first- and third-quarter figures use EDINET DB's structured data from earnings releases, after checking it against the EDINET figures. The source documents are listed at the bottom of each page." },
      { q: "どのくらいの頻度で更新されますか？", a: "新しい有価証券報告書・半期報告書が出ていないかを毎日確かめ、出ていれば数字を更新します。更新や訂正は、記録を残したうえで反映します。", qEn: "How often is it updated?", aEn: "We check every day for new annual and semi-annual securities reports and update the figures when one is out. Updates and corrections are published with a record of the change." },
      { q: "文章は誰が書いていますか？", a: "有価証券報告書の記載をもとに、AI が下書きを作成し、出典と照合する検査を通したものを掲載しています。出典で確かめられない事実は載せません。誤りに気づかれたら、お問い合わせからお知らせください。", qEn: "Who writes the text?", aEn: "AI drafts it from what the annual securities report says, and we publish what passes checks against the source. Facts that cannot be confirmed in a source are not included. If you notice a mistake, please tell us through the contact form." },
      { q: "「計算値」と書かれた数字は何ですか？", a: "有価証券報告書に印字された同じ年の数字から、ページ上で計算した比率です（事業ごとの売上の割合、純利益率、海外売上高比率など）。計算式を数字のそばに表示しています。", qEn: "What are figures marked “computed”?", aEn: "Ratios calculated on the page from figures printed in the annual securities report for the same year (such as each business's share of revenue, net profit margin and overseas sales ratio). The formula is shown next to the figure." },
      { q: "投資の参考にしてよいですか？", a: "本サイトは「この会社は何をしているか」を知るための百科事典で、投資の判断材料や推奨を提供するものではありません。いまの株価や投資指標は載せていません（有価証券報告書に印字された年間の最高・最低株価は、業績と分けて載せています）。", qEn: "Can I use this for investing?", aEn: "This site is an encyclopedia for learning what a company does. It does not provide investment advice or recommendations. Current share prices and investment indicators are not included; the yearly high and low printed in the annual securities report are shown apart from business results." },
      { q: "載っていない会社があります。", a: "国内の証券取引所に上場している会社を、順に追加しています。事業の説明まで整った会社と、数字だけを先に載せている会社があります。", qEn: "A company is missing.", aEn: "We are adding companies listed on Japanese stock exchanges one after another. Some already have full descriptions of their business; others have only figures so far." },
    ],
  },
  {
    group: "保存される情報",
    groupEn: "What is stored",
    items: [
      { q: "会員登録は必要ですか？", a: "不要です。無料で読むのに、登録もログインも要りません。有料の機能を使う方のために、メールアドレスに送るリンクでログインする仕組みがあります（パスワードはありません）。", qEn: "Do I need to sign up?", aEn: "No. You can read for free without signing up or logging in. For people who use paid features, there is a login that sends a link to your email address (there is no password)." },
      { q: "フォローや図鑑、連続日数、学習の進捗はどこに保存されますか？", a: "基本的にはお使いのブラウザの中に保存されます。プレミアムに申し込んだ方がログインしている場合は、フォローした企業と図鑑の記録（出会った会社・連続日数・実績のもとになる記録）、学習の進捗（答えた問題・レッスン完了・復習の予定）がアカウントにも保存され、別の端末でも同じメールアドレスでログインすれば引き継げます。ログインしていない、または申し込んでいない場合は、別の端末やブラウザには引き継がれず、ブラウザのデータを消すと記録も消えます。", qEn: "Where are my follows, collection, streaks and learning progress stored?", aEn: "Basically inside your browser. If you have the Premium plan and are logged in, the companies you follow, your collection records (companies met, streaks and the records behind achievements) and your learning progress (questions answered, lessons completed and planned reviews) are also stored in your account, and carry over when you log in with the same email address on another device. If you are not logged in or not subscribed, they do not carry over to other devices or browsers, and clearing your browser data erases them." },
      { q: "記録を消したいときは？", a: "「設定」のページで、閲覧履歴、フォロー、マイ企業図鑑と記録を、それぞれ消せます。", qEn: "How do I erase my records?", aEn: "On the Settings page you can erase your viewing history, your follows, and your company collection and records separately." },
      { q: "通知は届きますか？", a: "フォローした会社に新しい決算が出ると、サイトを開いたときにベルのマークに件数が出て、「お知らせ」にいつまでも並びます。外にいるときにも知りたい場合は、「お知らせ」の「受け取り方」で、メール（ブラウザの許可は不要）か、ブラウザの通知を選べます。", qEn: "Will I get notifications?", aEn: "When a company you follow publishes new results, a count appears on the bell the next time you open the site, and the item stays in Notifications. If you want to know while you are away, choose email (no browser permission needed) or browser notifications under “How to receive” in Notifications." },
      { q: "ブラウザの通知が許可できません", a: "iPhone、通知が止められているブラウザ、会社のパソコンなどでは、ブラウザの通知が使えないことがあります。その場合は「お知らせ」の「メールで受け取る」でメールアドレスを登録してください。確認のメールのリンクを開くと配信が始まり、どのメールからでも配信を止められます。", qEn: "I can't allow browser notifications", aEn: "Browser notifications may be unavailable on iPhone, in browsers where notifications are blocked, or on work computers. In that case, register your email address under “Receive by email” in Notifications. Delivery starts when you open the link in the confirmation email, and you can stop it from any email." },
    ],
  },
  {
    group: "プレミアムプラン",
    groupEn: "Premium plan",
    items: [
      { q: "無料でどこまで使えますか？", a: "企業ページ（事業の構造、お金の流れ、最新期の数字、5期のグラフ、四半期の動き、沿革、つながり）、業界のしくみ、企業ネットワーク、発見、今日の1問は無料です。", qEn: "How much can I use for free?", aEn: "Company pages (business structure, money flow, latest figures, five-year charts, quarterly results, history and connections), how industries work, the company network, Discover and the daily question are free." },
      { q: "プレミアムプランで増えるものは？", a: "企業レポートが開きます（「この会社の今」の答えと分析、5期の数字・売上の内訳・業界の中での位置、レポートの印刷・PDF保存）。それ以外の、このサイトの機能は無料で公開しています（企業ページの「業界比較」と「財務の深掘り」、業界の「数字で見る」、見比べ・スクリーニングの上限も含みます）。プレミアムプランに加入すると、広告が表示されなくなります。企業タイプ診断は、プランに関係なく全機能が無料です。申し込んだ方は、アカウントにログインすると、購入コードを入力しなくてもレポートが開きます。", qEn: "What does the Premium plan add?", aEn: "It opens the company report (answers and analysis for “This company now”, five years of figures, revenue breakdown, position within the industry, and printing or saving the report as a PDF). The site's other features are free, including “Industry comparison” and “Financial deep dive” on company pages, “By the numbers” for industries, and the higher limits for comparison and screening. Premium also removes ads. The Company Type Quiz is free in full, with or without a plan. Once subscribed, logging in to your account opens the report without entering a purchase code." },
      { q: "申し込み・解約はどこでしますか？", a: "申し込みは、プレミアムのページから行います（決済は Stripe の画面）。解約は、特定商取引法に基づく表記にあるメールアドレスへご連絡ください。料金と解約の条件も、同じ表記に掲載しています。", qEn: "Where do I subscribe or cancel?", aEn: "Subscribe from the Premium page (payment is made on the Stripe screen). To cancel, write to the email address in the notice under the Act on Specified Commercial Transactions (in Japanese), which also gives the price and the cancellation terms." },
      { q: "別の端末でもプレミアムを使えますか？", a: "使えます。その端末で、申し込み時のメールアドレスでログインすると使えるようになります。別のメールアドレスで登録した方は、ログインしたあと、アカウントのページで購入コードを入力してください。", qEn: "Can I use Premium on another device?", aEn: "Yes. Log in on that device with the email address you subscribed with. If your account uses a different address, log in and enter your purchase code on the account page." },
    ],
  },
  {
    group: "困ったとき",
    groupEn: "Troubleshooting",
    items: [
      { q: "ページの表示がおかしい、古い内容が出ます。", a: "ページを再読み込みしてください。ホーム画面に追加して使っている場合は、いちど閉じて開き直すと新しい内容に切り替わります。", qEn: "A page looks wrong or shows old content.", aEn: "Reload the page. If you added the site to your home screen, close it once and open it again to switch to the new content." },
      { q: "プレミアムなのに、有料の部分が開きません。", a: "アカウントのページで、申し込み時のメールアドレスでログインしているか確かめてください。プランのページを開くと、購入コードをいちど確かめ直します。それでも開かないときは、同じページの「メールで復元」をお試しください。解約済み・支払いの失敗のときは開きません。", qEn: "I have Premium, but the paid parts don't open.", aEn: "On the account page, check that you are logged in with the email address you subscribed with. Opening the plan page checks your purchase code again. If it still does not open, try “Restore by email” on the same page. It does not open if the plan was canceled or a payment failed." },
      { q: "企業ネットワークが動きません。", a: "図はドラッグで回転、ピンチ（パソコンはホイール）で拡大、タップで会社を選べます。図の下にも同じつながりを一覧で出しているので、そちらからも移動できます。", qEn: "The company network doesn't move.", aEn: "Drag to rotate the map, pinch to zoom (use the wheel on a computer) and tap to choose a company. The same connections are listed below the map, so you can move from there too." },
      { q: "ホーム画面に追加（アプリとして使う）には？", a: "iPhone は Safari の共有ボタンから「ホーム画面に追加」、Android やパソコンの Chrome はメニューの「アプリをインストール」です。「設定」のページにも案内があります。", qEn: "How do I add it to my home screen (use it as an app)?", aEn: "On iPhone, use “Add to Home Screen” from Safari's share button. On Android, or Chrome on a computer, choose “Install app” from the menu. The Settings page has instructions too." },
      { q: "表示言語を切り替えるには？", a: "表示言語は、ヘッダーの JP バッジから切り替えられます。", qEn: "How do I change the display language?", aEn: "Use the language badge (JP / US) in the header." },
    ],
  },
];

export default function HelpPage() {
  const structured = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ.flatMap((g) => g.items).map((item) => ({ "@type": "Question", name: item.q, acceptedAnswer: { "@type": "Answer", text: item.a } })),
    url: siteUrl("/help"),
  };
  return (
    <div className="mx-auto max-w-3xl px-5 pt-5 pb-8 md:px-8 md:pt-10">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structured).replace(/</g, "\\u003c") }} />
      <p className="eyebrow" aria-hidden>Help</p>
      <h1 className="mt-1 font-serif text-[1.625rem] leading-tight font-semibold md:text-[2.25rem]"><T m={{ ja: "使い方・よくある質問", en: "Help and FAQ" }} /></h1>
      <p className="prose-ja mt-4 text-muted-foreground"><T m={{ ja: "はじめての方へ、4つの使い方と、よくいただく質問をまとめました。", en: "For first-time readers: four ways to use the site, and answers to common questions." }} /></p>

      <h2 className="mt-12 font-serif text-xl font-semibold"><T m={{ ja: "使い方", en: "How to use the site" }} /></h2>
      <ol className="mt-4 border-t border-foreground">
        {STEPS.map((step, i) => (
          <li key={step.title.ja} className="grid gap-2 border-b border-border py-6 md:grid-cols-[3rem_1fr]">
            <span className="figures font-display text-2xl text-seal" aria-hidden>{String(i + 1).padStart(2, "0")}</span>
            <div>
              <p className="font-medium"><T m={step.title} /></p>
              <p className="mt-1 text-sm leading-7 text-muted-foreground"><span data-l="ja">{step.body}</span><span data-l="en" lang="en" hidden>{step.bodyEn}</span></p>
            </div>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-sm text-muted-foreground">
        <T m={{ ja: "自分に近い会社から探したいときは、公式診断の", en: "To start from companies close to you, there is also the free " }} /><a href={DIAGNOSIS_URL} className="link-ink"><T m={{ ja: "日本企業百科事典 企業タイプ診断", en: "Company Type Quiz" }} /></a><T m={{ ja: "（無料）もあります。", en: " (in Japanese)." }} />
      </p>

      {FAQ.map((group) => (
        <section key={group.group} className="mt-14" aria-labelledby={`faq-${group.group}`}>
          <h2 id={`faq-${group.group}`} className="font-serif text-xl font-semibold"><T m={{ ja: group.group, en: group.groupEn }} /></h2>
          <div className="mt-4 border-t border-foreground">
            {group.items.map((item) => (
              <details key={item.q} className="group border-b border-border">
                <summary className="flex min-h-14 cursor-pointer items-center justify-between gap-4 py-3 font-medium">
                  <T m={{ ja: item.q, en: item.qEn }} />
                  <span aria-hidden className="text-muted-foreground transition-transform group-open:rotate-45">＋</span>
                </summary>
                <p className="pb-5 text-sm leading-7 text-muted-foreground"><T m={{ ja: item.a, en: item.aEn }} /></p>
              </details>
            ))}
          </div>
        </section>
      ))}

      <p className="mt-14 text-sm">
        <T m={{ ja: "解決しないときは、", en: "If this does not solve it, please tell us through " }} /><Link href="/contact" className="link-ink"><T m={{ ja: "お問い合わせ", en: "the contact form" }} /></Link><T m={{ ja: "からお知らせください。", en: "." }} />
      </p>
    </div>
  );
}
