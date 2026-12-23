import Link from "next/link";
import { T } from "@/components/i18n/t";

/**
 * The one line about company logos (JCE-320), for the annotations collected
 * at the bottom of a page that lists companies with their marks — never
 * inside a card. The removal route is the existing contact form, and a
 * request is honoured by deleting the registry entry and the file.
 */
export function CompanyLogoNote() {
  return (
    <span>
      <T
        m={{
          ja: "企業ロゴは各社の公式サイトから、企業の識別を目的として表示しています。削除のご要請は",
          en: "Company logos are shown from each company's official website, for identification only. To request removal, please contact us through ",
        }}
      />
      <Link href="/contact" className="underline underline-offset-2 hover:text-foreground">
        <T m={{ ja: "お問い合わせフォーム", en: "the contact form" }} />
      </Link>
      <T m={{ ja: "からご連絡ください。", en: "." }} />
    </span>
  );
}
