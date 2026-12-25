import type { Metadata } from "next";
import Link from "next/link";
import { COMPARE_LIMITS } from "@/lib/compare";

export const metadata: Metadata = {
  title: "無料登録すると何が見れるか",
  alternates: { canonical: "/register/benefits" },
};

const ROWS: { label: string; free: boolean; guestText?: string; registeredText?: string }[] = [
  { label: "企業名・概要・業界一覧・検索", free: true },
  { label: "売上高・利益など基本数値", free: true },
  { label: "業績推移", free: false },
  { label: "セグメント（何が儲かっているか）", free: false },
  { label: "人的資本（平均年齢・給与など）", free: false },
  { label: "同業他社との比較", free: false },
  { label: "企業を見比べる（一度に並べる数）", free: true, guestText: `${COMPARE_LIMITS.guest}社`, registeredText: `${COMPARE_LIMITS.registered}社` },
  { label: "事業詳細（公式サイト情報）", free: false },
  { label: "企業診断・学習・特集", free: true },
];

/** What the free registration opens (the 無料登録 gate). Static; the account itself is /account. */
export default function RegisterBenefitsPage() {
  return (
    <div className="mx-auto max-w-2xl px-5 pt-5 pb-16 md:px-8 md:pt-10">
      <p className="eyebrow" aria-hidden>Free Sign-up</p>
      <h1 className="mt-1 font-serif text-[1.625rem] leading-tight font-semibold md:text-[2.25rem]">無料登録すると、何が見れるようになりますか</h1>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">
        登録しなくても、企業名・概要・基本数値はそのまま読めます。登録すると、深く読むための情報が全社分開きます。
      </p>

      <div className="mt-6 overflow-x-auto">
        <table className="w-full min-w-[20rem] border-collapse text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th scope="col" className="py-2 pr-3 font-medium">見られるもの</th>
              <th scope="col" className="px-3 py-2 text-center font-medium">登録なし</th>
              <th scope="col" className="px-3 py-2 text-center font-medium">無料登録</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map((row) => (
              <tr key={row.label} className="border-b border-border">
                <th scope="row" className="py-2.5 pr-3 text-left font-normal">{row.label}</th>
                <td className="px-3 py-2.5 text-center">
                  {row.guestText ?? (row.free ? <span aria-label="見られる">○</span> : <span aria-label="見られない" className="text-muted-foreground">―</span>)}
                </td>
                <td className="px-3 py-2.5 text-center">{row.registeredText ?? <span aria-label="見られる">○</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <section aria-labelledby="easy" className="mt-8 rounded-md border border-border bg-paper p-5 md:p-6">
        <h2 id="easy" className="font-serif text-lg font-semibold">登録はメールアドレスだけ</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6">
          <li>無料です。料金が発生することはありません</li>
          <li>パスワードは作りません。メールに届くリンクか6桁コードで完了</li>
          <li>所要時間は約1分</li>
          <li>氏名・電話番号・住所・クレジットカードは求めません</li>
        </ul>
      </section>

      <section aria-labelledby="privacy" className="mt-4 rounded-md border border-border bg-paper p-5 md:p-6">
        <h2 id="privacy" className="font-serif text-lg font-semibold">個人情報の扱い</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6">
          <li>メールアドレスはログインと重要なお知らせだけに使います。他企業に共有することはありません</li>
          <li>学生・社会人の属性は任意で、統計として使います</li>
          <li>属性や閲覧の傾向を他企業に共有するのは、別途同意した場合だけです。同意しなくても登録・閲覧はできます</li>
          <li>アカウント画面から同意の撤回と登録の削除がいつでもできます</li>
        </ul>
      </section>


      <section aria-labelledby="consent" className="mt-4 rounded-md border border-border bg-paper p-5 md:p-6">
        <h2 id="consent" className="font-serif text-lg font-semibold">同意は目的ごとに分かれています</h2>
        <p className="mt-2 text-sm leading-6">
          ①だけで無料登録でき、②③に同意しなくても閲覧できます。②③は初期状態では未同意で、登録後にアカウント画面で選べます。
        </p>
        <dl className="mt-3 space-y-3 text-sm leading-6">
          <div>
            <dt className="font-medium">① 登録・ログインに必要な利用（必須）</dt>
            <dd className="text-muted-foreground">メールアドレス等を運営者だけが、ログインと重要なお知らせに使います。他企業に共有しません。保持は登録削除まで（未完了の控えは30日で自動削除）。撤回は登録の削除によります。</dd>
          </div>
          <div>
            <dt className="font-medium">② プロフィール情報の保存と集計分析（任意）</dt>
            <dd className="text-muted-foreground">区分・大学・学部・学年・卒業予定年・志望／関心業界、業種・職種・年代を、読者に合った企業情報の改善と統計的な把握に使います。氏名・電話・住所は集めません。統計は個人を特定しない形のみ（母数5未満の区分は表示しません）。アカウント画面でいつでも撤回でき、撤回するとプロフィールも削除されます。</dd>
          </div>
          <div>
            <dt className="font-medium">③ 他企業への共有（任意）</dt>
            <dd className="text-muted-foreground">プロフィール属性と閲覧傾向の集計を、共有先の企業と目的を明示した範囲でのみ共有します。メールアドレスと氏名は共有しません（氏名は集めていません）。集計・匿名化が原則で、母数5未満の区分は出しません。共有先が決まるまでは提供しません。アカウント画面でいつでも撤回でき、撤回後の共有は止まります。</dd>
          </div>
        </dl>
        <p className="mt-3 text-sm leading-6">
          詳しくは<Link href="/privacy" className="underline underline-offset-4">プライバシーポリシー</Link>をご覧ください。同意の日時と規約の版を記録します。
        </p>
      </section>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Link href="/account?from=gate" className="inline-flex min-h-11 items-center rounded-md bg-foreground px-5 text-sm font-medium text-background">
          無料で登録する
        </Link>
        <Link href="/companies" className="inline-flex min-h-11 items-center rounded-md border border-border px-5 text-sm">
          登録せずに読み続ける
        </Link>
      </div>

      <p className="mt-6 text-xs leading-5 text-muted-foreground">
        数値はすべて有価証券報告書など出典のある開示情報です。出典は各企業ページの下部に表示します。
      </p>
    </div>
  );
}
