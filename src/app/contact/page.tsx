import { ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ContactCompanyNote } from "@/components/settings/contact-company-note";
import { companyRepository } from "@/lib/repositories";
import type { Message } from "@/lib/i18n";
import { SITE_NAME } from "@/lib/site";
import { CONTACT_FORM_URL } from "@/lib/support";
import { T } from "@/components/i18n/t";

export const metadata: Metadata = {
  title: "お問い合わせ・誤りの報告",
  description: `${SITE_NAME}へのお問い合わせ、掲載内容の誤りの報告、ご意見の送り先。`,
  alternates: { canonical: "/contact" },
};

const TOPICS: { title: Message; body: Message }[] = [
  { title: { ja: "掲載内容の誤り", en: "Errors in an entry" }, body: { ja: "数字・社名・事業の説明・つながりなどの誤りや、古くなった情報。どの企業のどの部分か、正しい内容が分かる資料（有価証券報告書のページなど）があれば、あわせてお知らせください。", en: "Mistakes or outdated information in figures, company names, business descriptions, connections and so on. Please tell us which company and which part, with a document that shows the correct information (such as a page of the annual securities report) if you have one." } },
  { title: { ja: "使い方・不具合", en: "Using the site, or something not working" }, body: { ja: "ページが表示されない、ボタンが動かない、プレミアムプランが反映されない、など。お使いの端末とブラウザ、起きた画面のアドレスを書いていただけると、早く確かめられます。", en: "A page does not appear, a button does not work, the Premium plan is not reflected, and so on. Telling us your device, your browser and the address of the page helps us check sooner." } },
  { title: { ja: "ご意見・ご要望", en: "Comments and requests" }, body: { ja: "載せてほしい企業や業界、分かりにくかった説明、あったら便利な機能。", en: "Companies or industries you would like added, explanations that were hard to follow, features you would find useful." } },
  { title: { ja: "掲載・取材・広告について", en: "Listings, press and advertising" }, body: { ja: "企業のご担当者さまからの掲載内容についてのご連絡、取材、広告のご相談。", en: "Messages from companies about their own entries, interview requests and advertising inquiries." } },
];

/**
 * The one place a reader can reach the operator (JCE-054). Before this, 「情報の誤りを報告」 pointed at /report, which
 * exists only in the server build — a 404 on the production site, from the footer and from every company page.
 */
export default async function ContactPage() {
  const companies = (await companyRepository.list()).map((c) => ({ id: c.id, name: c.name }));
  return (
    <div className="mx-auto max-w-3xl px-5 pt-5 pb-8 md:px-8 md:pt-10">
      <p className="eyebrow" aria-hidden>Contact</p>
      <h1 className="mt-1 font-serif text-[1.625rem] leading-tight font-semibold md:text-[2.25rem]"><T m={{ ja: "お問い合わせ・誤りの報告", en: "Contact and error reports" }} /></h1>
      <p className="prose-ja mt-4 text-muted-foreground">
        <T m={{ ja: "掲載内容は公開資料にもとづいていますが、誤りや古い情報が含まれることがあります。お気づきの点やご意見は、運営者 YUGENQ のフォームからお送りください。", en: "The entries are based on public documents, but they may contain errors or outdated information. Please send corrections and comments through the form of YUGENQ, which runs this site." }} />
      </p>

      <div className="mt-8">
        <ContactCompanyNote companies={companies} />
      </div>

      <p className="mt-8">
        <a href={CONTACT_FORM_URL} target="_blank" rel="noopener" className="inline-flex min-h-12 items-center gap-2 rounded-full bg-foreground px-6 text-sm font-medium text-background">
          <T m={{ ja: "お問い合わせフォームを開く", en: "Open the contact form" }} />
          <ExternalLink className="size-4" aria-hidden />
        </a>
      </p>
      <p className="mt-3 text-xs leading-5 text-muted-foreground">
        <T m={{ ja: "Google フォームが別のタブで開きます。フォームに入力した内容は、YUGENQ が確認と返信のためだけに使います（", en: "A Google Form (in Japanese) opens in another tab. YUGENQ uses what you enter only to check it and reply (" }} /><Link href="/privacy" className="link-ink"><T m={{ ja: "プライバシーポリシー", en: "Privacy policy" }} /></Link><T m={{ ja: "）。", en: ")." }} />
      </p>

      <h2 className="mt-14 font-serif text-xl font-semibold"><T m={{ ja: "こんなときにお使いください", en: "When to use this form" }} /></h2>
      <ul className="mt-4 border-t border-foreground">
        {TOPICS.map((t) => (
          <li key={t.title.ja} className="border-b border-border py-5">
            <p className="font-medium"><T m={t.title} /></p>
            <p className="mt-1 text-sm leading-7 text-muted-foreground"><T m={t.body} /></p>
          </li>
        ))}
      </ul>

      <h2 className="mt-14 font-serif text-xl font-semibold"><T m={{ ja: "送る前に", en: "Before you send" }} /></h2>
      <ul className="prose-ja mt-4 list-disc space-y-2 pl-5 text-sm text-muted-foreground">
        <li><T m={{ ja: "よくある質問と使い方は ", en: "Common questions and how to use the site are in " }} /><Link href="/help" className="link-ink"><T m={{ ja: "使い方・よくある質問", en: "Help and FAQ" }} /></Link><T m={{ ja: " にまとめています。", en: "." }} /></li>
        <li><T m={{ ja: "誤りの報告は、確かめたうえで修正し、修正の記録を残します。すべての報告に個別の返信をお約束するものではありません。", en: "We check each error report, correct the entry and keep a record of the correction. We cannot promise an individual reply to every report." }} /></li>
        <li><T m={{ ja: "個別の企業への投資や就職についてのご相談には、お答えできません。", en: "We cannot advise on investing in, or applying to, particular companies." }} /></li>
      </ul>
    </div>
  );
}
