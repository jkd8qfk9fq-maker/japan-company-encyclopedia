import type { Metadata } from "next";
import Link from "next/link";
import { ADS_ENABLED } from "@/components/ads/ad-slot";
import { GA_MEASUREMENT_ID } from "@/lib/analytics/config";
import { SITE_NAME } from "@/lib/site";
import { L } from "@/components/i18n/label";

export const metadata: Metadata = {
  title: "プライバシーポリシー",
  description: `${SITE_NAME}が、利用者のどの情報をどのように扱うか。`,
  alternates: { canonical: "/privacy" },
};

/**
 * What the site actually collects, and nothing it does not (JCE-036): browser-local state (src/lib/storage), reader
 * reports (src/app/report), and — once the operator sets a token — cookieless page counts (layout.tsx). Any new
 * collection (an ad network above all) must be added here before it goes live.
 */
const SECTIONS: { id: string; title: string; body: React.ReactNode }[] = [
  {
    id: "operator",
    title: "運営者",
    body: <p>{SITE_NAME}（以下「本サイト」）は、YUGENQ が運営しています。</p>,
  },
  {
    id: "browser",
    title: "お使いの端末に保存する情報",
    body: (
      <p>
        フォローした企業と業界、最近見た企業、DISCOVER で出会った企業（マイ企業図鑑）、会社を知った日（連続日数と実績）、今日の1問の答え、お知らせを見た日、つながりをたどった回数、表示の設定（ダークモードなど）は、お使いのブラウザの中（localStorage）に保存します。お知らせは、全員に同じ「最近の決算の一覧」を読み込み、フォロー中の企業との照合をブラウザの中で行います。ブラウザの設定や本サイトの「設定」から、いつでも消せます。ただし、プレミアムに申し込んだ方がログインしている場合は、フォローした企業と図鑑の記録（出会った企業・会社を知った日・今日の1問の答え・つながりをたどった回数）と学習の進捗（答えた問題と選んだ答え・レッスン完了・復習の予定）が、端末をまたいで引き継げるようアカウントにも保存されます（次の「アカウント」の節をご覧ください）。
      </p>
    ),
  },
  {
    id: "diagnosis-context",
    title: "企業タイプ診断の結果の引き継ぎ",
    body: (
      <p>
        企業タイプ診断の結果から企業ページへ来た場合、タイプと軸の比率はアドレスの「#」以降（フラグメント）でブラウザ内だけを移動し、サーバーには送信されません。本サイトはその値をブラウザの中で読み、同じタブでの閲覧の間だけ sessionStorage に保持して、企業ページと企業レポートにあなたの結果として表示します。読み取ったあと、アドレスの「#」以降は消します。タイプ・軸の比率・会社名を計測イベントに載せることはありません（同意した場合の計測でも、送るのは「診断から来た」という操作の名前だけです）。タブを閉じれば保持は終わります。
      </p>
    ),
  },
  {
    id: "reports",
    title: "お問い合わせ・誤りの報告で受け取る情報",
    body: (
      <p>
        <Link href="/contact" className="link-ink">お問い合わせ・誤りの報告</Link>
        は、Google フォームで受け付けています。フォームに入力された内容（対象の企業、本文、ご記入いただいた場合は連絡先）は、掲載内容を確かめて直すこと、およびご連絡への返信のためだけに使います。企業・学校の方へ向けた専用フォームで受け取るお名前・組織名・メールアドレス・関心内容も、同じくご連絡への返信のためだけに使います。フォームでの情報の扱いには、Google のプライバシーポリシーも適用されます。
      </p>
    ),
  },
  {
    id: "analytics",
    title: "アクセスの計測",
    body: (
      <p>
        サービスの改善のため、Cloudflare Web Analytics でページの閲覧数などを計測することがあります。この計測は Cookie を使わず、ブラウザに識別子を保存しません。計測の結果は、どのページがどれだけ読まれたかを知るための統計としてだけ使い、個人を特定するためには使いません。
      </p>
    ),
  },
  // Shown only once Google Analytics is switched on (GA_MEASUREMENT_ID), so the page never says more or less than the
  // site does (JCE-036, JCE-056).
  ...(GA_MEASUREMENT_ID
    ? [
        {
          id: "google-analytics",
          title: "Google アナリティクス（同意した場合のみ）",
          body: (
            <>
              <p>
                利用者が「同意する」を選んだ場合にだけ、Google LLC の「Google アナリティクス」を使って、利用状況（利用者数、閲覧したページ、どこから来たか、使っている端末など）の統計を取ります。目的は、本サイトと関連サイトの改善です。「同意しない」を選んでも、本サイトのすべての機能をお使いいただけます。
              </p>
              <p className="mt-3">
                送信先は Google LLC です。送信される情報は、Cookie（_ga など）に保存されるブラウザごとのランダムなID、閲覧したページのアドレス（パスと、流入元を示す utm_ で始まる値のみ）、参照元、ページの題名、端末・ブラウザの種類、画面の大きさ、言語、IPアドレスから推定されるおおよその地域、操作の名前（「プランの申し込みを始めた」「診断から企業ページへ来た」など、名前だけ）です。検索した言葉や、アドレスの「#」以降は送りません。送る前に本サイトのスクリプトが確かめ、それらが含まれる送信は止めます。広告のための利用（Google シグナル、広告のパーソナライズ）は行いません。
              </p>
              <p className="mt-3">
                同意の選択は、Cookie（yugenq_consent_ga）に1年間保存し、関連サイト（企業タイプ診断、最初の一社）と共有します。ページ下の「閲覧統計の設定」から、いつでも取り消せます（Google アナリティクスの Cookie も消します）。Google が提供する
                <a href="https://tools.google.com/dlpage/gaoptout?hl=ja" className="link-ink" rel="noopener noreferrer">
                  オプトアウト アドオン
                </a>
                でも止められます。Google による情報の扱いは
                <a href="https://policies.google.com/technologies/partner-sites?hl=ja" className="link-ink" rel="noopener noreferrer">
                  Google のサービスを使用するサイトやアプリから収集した情報の Google による使用
                </a>
                をご覧ください。
              </p>
            </>
          ),
        },
      ]
    : []),
  {
    id: "push",
    title: "決算・更新の通知（選んだ場合のみ）",
    body: (
      <>
        <p>
          フォローした会社について「決算・更新の通知を受け取る」を選んだ場合に限り、その会社が新しい決算データを公開したことを、お使いのブラウザに通知します。通知の文面は「〇〇の新しい決算データが公開されました」といった事実だけです。
        </p>
        <p className="mt-3">
          そのために、ブラウザが発行する通知の宛先（ブラウザの提供元のプッシュサービスのアドレス）と、通知の中身を暗号化するための鍵2つ、通知を受け取る会社のIDを、Cloudflare, Inc. のデータベースに保存します。IPアドレス、お名前、メールアドレスなど、どなたかを特定する情報は保存しません。通知はブラウザの提供元（Google、Mozilla、Apple、Microsoft など）のプッシュサービスを通じて届き、中身は暗号化されているため、プッシュサービスは内容を読めません。
        </p>
        <p className="mt-3">
          お知らせのページの「通知をすべて止める」、または会社のフォローを外すと、その場で削除します。ブラウザが宛先を無効にした場合と、180日間ご利用がない場合も削除します。
        </p>
      </>
    ),
  },
  {
    id: "mail",
    title: "メールでのお知らせ（選んだ場合のみ）",
    body: (
      <>
        <p>
          お知らせのページの「メールで受け取る」でメールアドレスを登録した場合に限り、フォロー中の会社の新しい決算や掲載内容の更新を、メールでお知らせします。文面は「〇〇の新しい決算データが公開されました」といった事実と、その会社のページへのリンクだけです。
        </p>
        <p className="mt-3">
          そのために、メールアドレス、フォロー中の会社のID、受け取る内容（決算の公開・掲載内容の更新）を、Cloudflare, Inc. のデータベースに保存します。登録の直後に確認のメールを送り、そのリンクが開かれるまでは何も送りません。24時間以内に開かれなかったメールアドレスは削除します。メールの送信には Resend（Resend, Inc.）を使うため、送信の記録が同社に残ります。
        </p>
        <p className="mt-3">
          どのメールにも配信を止めるリンクがあります。そのリンク、お知らせのページの「メールの配信を止める」、またはすべての会社のフォローを外すと、その場でメールアドレスを削除します。お知らせのメール以外の目的（広告や第三者への提供など）には使いません。
        </p>
      </>
    ),
  },
  {
    id: "contact-signup",
    title: "お知らせの登録（フォームで登録した場合のみ）",
    body: (
      <>
        <p>
          診断の結果の受け取り・予測した会社の決算のお知らせ・学習の続きのお知らせを希望する場合に限り、任意でメールアドレスを登録できます。登録は Google フォームで受け付け、集めるのはメールアドレスだけです（予測した会社の決算のお知らせでは、どの会社の決算か分かるよう、その会社の名前もあわせて受け取ります）。フォームでの情報の扱いには、Google のプライバシーポリシーも適用されます。
        </p>
        <p className="mt-3">
          受け取ったメールアドレスは、登録した目的のお知らせを送るためだけに使います。診断の結果の受け取りは1回だけ、予測した会社の決算のお知らせはその会社の次の決算まで、学習の続きのお知らせは週に1回程度です。宛先の一覧は運営者の手元でのみ管理し、公開リポジトリ（git）には含めません。広告や第三者への提供には使いません。
        </p>
        <p className="mt-3">
          配信を止めたいときは、お知らせのメールへの返信や
          <Link href="/contact" className="link-ink">お問い合わせ</Link>
          でご連絡ください。ご連絡を受けたら、宛先の一覧から外します。
        </p>
      </>
    ),
  },
  {
    id: "sync",
    title: "別の端末への引き継ぎ（使った場合のみ）",
    body: (
      <>
        <p>
          設定の「別の端末で引き継ぐ」を使った場合に限り、この端末のフォロー中の企業・最近見た企業・フォロー中の業界・保存した検索条件を、引き継ぎ先で受け取るまでの間、Cloudflare, Inc. のデータベースに保存します。保存するのは、これらの一覧と、ランダムな鍵から作った値だけです。
        </p>
        <p className="mt-3">
          入力されたメールアドレスは、引き継ぎのリンクを送るためだけに使い、当サイトには保存しません。メールの送信には Resend（Resend, Inc.）を使うため、送信の記録が同社に残ります。
        </p>
        <p className="mt-3">
          保存した内容は、リンクが開かれたとき・30分が過ぎたとき・送った端末で「送ったリンクを取り消す」を押したとき・同じ端末からもう一度送ったときのいずれかで、削除されます。リンクは1回だけ有効です。通知の購読や購入コードは、引き継ぎの対象ではありません。
        </p>
      </>
    ),
  },
  {
    id: "account",
    title: "無料登録・アカウント（登録・ログインした場合のみ）",
    body: (
      <>
        <p>
          無料登録・ログインのためにメールアドレスを入力し、利用規約とプライバシーポリシーに同意した場合に限り、メールアドレスをアカウントの控えとして、Cloudflare, Inc. のデータベースに保存します。あわせて、登録の経路（どの画面から登録したか）、同意の日時と同意した規約の版、登録が完了した日時（メールのリンクまたは6桁コードを確認した時点）、最終ログインの日時を保存します。ログインは、メールアドレスに送る1回だけ有効なリンクと6桁コードで行い、パスワードはありません。リンクとコードの控え、ログイン状態の控えは、元の値を復元できない形（ハッシュ化した値）だけを保存し、リンクとコードは30分、ログイン状態は30日で失効します。ログアウトすると、ログイン状態の控えはその場で削除します。登録は、アカウント画面の「登録を削除する」からいつでも削除でき、削除するとアカウントと、フォローした企業・マイ企業図鑑・学習の控え、購入コードの結びつきが消えます（有料プランの申し込み記録は、購読の記録として残ります）。
        </p>
        <p className="mt-3">
          有料プランの権利を確認するために、申し込みの記録（決済サービス Stripe から届くメールアドレスと購読の状態）と、アカウントに登録した購入コードを、メールアドレスと結びつけて保存します。メールアドレスとこれらの記録は、ログインと権利の確認のためだけに使い、閲覧の記録と結びつけることや、お知らせのメール以外の目的（広告や第三者への提供など）に使うことはしません。ログインしなければ、この保存は行われません。
        </p>
        <p className="mt-3">
          ログインしていて有料プランが有効な間は、端末をまたいで一括管理できるように、フォローした企業の控えと、マイ企業図鑑の記録（DISCOVER で出会った企業、会社を知った日、今日の1問の答え、つながりをたどった回数）の控え、学習の進捗の控え（答えた問題と選んだ答え・レッスン完了の日・復習の予定・読み方の定着の記録）も、メールアドレスと結びつけて同じデータベースに保存します。保存するのは企業・問題・日付・答え・回数の控えだけで、どのページをいつ読んだかといった閲覧の記録は保存しません。学習の答えは選択肢の識別子だけで、自由に書いた文章は含まれません。この控えは、ご本人が別の端末で同じ記録を使うためだけに使い、広告や第三者への提供には使いません。「設定」の「すべて消去」は、アカウント側の図鑑の記録と学習の進捗の控えも空にします。
        </p>
      </>
    ),
  },
  {
    id: "hosting",
    title: "配信の記録",
    body: (
      <p>
        本サイトは外部の配信サービス（Cloudflare など）を通じて表示しています。配信サービスは、安全の確保と障害対応のために、アクセス元のIPアドレスなどを一定期間記録することがあります。
      </p>
    ),
  },
  {
    id: "ads",
    title: "広告",
    // JCE-297: the AdSense disclosure is shown before ads start, not only after ADS_ENABLED
    // flips — the wording states the current state truthfully either way, and the opt-out
    // routes are always visible.
    body: (
      <>
        <p>
          {ADS_ENABLED
            ? "本サイトは、Google LLC の広告配信サービス「Google AdSense」による広告を掲載しています。"
            : "現在、本サイトに広告は掲載しておらず、広告のための Cookie や追跡は行っていません。広告を掲載する場合は、Google LLC の広告配信サービス「Google AdSense」を利用します。"}
          {ADS_ENABLED
            ? "Google などの第三者配信事業者は、Cookie を使って、お使いのブラウザでの本サイトや他のサイトへの過去のアクセス情報にもとづいて広告を配信します。"
            : "掲載開始後は、Google などの第三者配信事業者が、Cookie を使って、お使いのブラウザでの本サイトや他のサイトへの過去のアクセス情報にもとづいて広告を配信します。"}
        </p>
        <p>
          パーソナライズ広告は
          <a href="https://adssettings.google.com/" className="link-ink" target="_blank" rel="noopener">
            Google の広告設定
          </a>
          で無効にできます。第三者配信事業者の Cookie は
          <a href="https://www.aboutads.info/" className="link-ink" target="_blank" rel="noopener">
            www.aboutads.info
          </a>
          で無効にできます。Google による情報の扱いは
          <a href="https://policies.google.com/technologies/ads?hl=ja" className="link-ink" target="_blank" rel="noopener">
            「広告」のページ
          </a>
          をご覧ください。広告の方針は
          <Link href="/about#advertising" className="link-ink">「広告とPR表記について」</Link>
          をご覧ください。
        </p>
      </>
    ),
  },
  {
    id: "third-parties",
    title: "第三者への提供",
    body: <p>法令に基づく場合を除き、受け取った情報を第三者に提供しません。</p>,
  },
  {
    id: "changes",
    title: "改定",
    body: <p>扱う情報が変わる場合は、このページを改定し、改定日を記載します。</p>,
  },
  {
    id: "contact",
    title: "お問い合わせ",
    body: (
      <p>
        このポリシーについてのお問い合わせは、
        <Link href="/contact" className="link-ink">
          お問い合わせ
        </Link>
        からお送りください。
      </p>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-5 pt-5 pb-8 md:px-8 md:pt-10">
      <p className="eyebrow" aria-hidden>
        Privacy
      </p>
      <h1 className="mt-1 font-serif text-[1.625rem] leading-tight font-semibold md:text-[2.25rem]">プライバシーポリシー</h1>
      <p className="mt-6 text-sm text-muted-foreground">制定日：2026年11月8日 / 改定日：2026年12月16日（広告の開示の先行追加）</p>
      <ol className="mt-12 border-t border-foreground">
        {SECTIONS.map((section, i) => (
          <li key={section.id} id={section.id} className="grid gap-3 border-b border-border py-8 md:grid-cols-[4rem_1fr]">
            <span className="wordmark figures text-2xl text-muted-foreground" aria-hidden>
              {String(i + 1).padStart(2, "0")}
            </span>
            <div>
              <h2 className="font-serif text-lg font-semibold"><L s={section.title} /></h2>
              <div className="prose-ja mt-3">{section.body}</div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
