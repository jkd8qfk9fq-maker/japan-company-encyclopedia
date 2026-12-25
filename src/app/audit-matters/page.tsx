import type { Metadata } from "next";
import { T } from "@/components/i18n/t";
import { AuditMattersSearch } from "@/components/search/audit-matters-search";
import { AUDIT_WORDS, matchMatters } from "@/lib/audit-matters";
import { auditMatters, auditMattersRead } from "@/lib/audit-matters-data";
import { industryRepository } from "@/lib/repositories";

export const metadata: Metadata = {
  title: "監査で重点的に確かめた点を探す（監査上の主要な検討事項）",
  description: "監査法人が各社の決算書でとくに重要と判断して確かめた点（監査上の主要な検討事項）の表題を、言葉と業界で探せます。",
  alternates: { canonical: "/audit-matters" },
  robots: { index: false, follow: true },
};

/** Key audit matters across companies (JCE-415): the page is static; the search runs in the browser on /audit-matters.json. */
export default async function AuditMattersPage() {
  const industries = (await industryRepository.list()).map(({ id, name }) => ({ id, name }));
  const words = AUDIT_WORDS.map((word) => ({ word, companies: matchMatters(auditMatters.companies, word, null).length }));
  const [named, none] = [auditMatters.companies.length, auditMattersRead - auditMatters.companies.length];
  return (
    <div className="mx-auto max-w-4xl px-5 py-10 md:px-8">
      <p className="text-xs font-semibold tracking-widest text-muted-foreground">KEY AUDIT MATTERS</p>
      <h1 className="mt-1 font-serif text-[1.625rem] leading-tight font-semibold md:text-[2.25rem]"><T m={{ ja: "監査で重点的に確かめた点を探す", en: "What auditors looked at most closely" }} /></h1>
      <p className="mt-1.5 max-w-2xl text-sm leading-6 text-muted-foreground"><T m={{ ja: "監査法人は、決算書を点検するとき、とくに重要と判断した点を監査報告書に書きます（監査上の主要な検討事項）。その表題を、会社をまたいで探せます。", en: "An audit report names the points the auditor judged most significant in checking the accounts (key audit matters). Search their titles across companies; the titles are in Japanese, as printed." }} /></p>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground"><T m={{ ja: "見積もりや判断が大きく入る項目が選ばれます。書かれていても、問題があったという意味ではありません。", en: "They are usually items that rest on estimates and judgement. Being named does not mean that something was wrong." }} /></p>
      <div className="mt-8">
        <AuditMattersSearch industries={industries} words={words} named={named} />
      </div>
      <p className="mt-8 text-xs leading-6 text-muted-foreground">
        <T
          m={{
            ja: `各社の最新の有価証券報告書に付いた監査報告書（EDINET）から、表題だけを印字のまま載せています。${named.toLocaleString("ja-JP")}社に検討事項があり、${none.toLocaleString("ja-JP")}社は「報告すべき事項はない」と書かれています。表題を読み取れなかった会社は含みません。内容と監査での対応は、各社の有価証券報告書で確かめてください。`,
            en: `Titles only, as printed in the audit report attached to each company’s newest annual securities report (EDINET). ${named.toLocaleString("en-US")} companies have at least one; for ${none.toLocaleString("en-US")} the report states there is none. Companies whose titles could not be read are not included. See each report for the details and the auditor’s response.`,
          }}
        />
      </p>
    </div>
  );
}
