import { TrackedLink } from "@/components/analytics/tracked-link";

/**
 * The one quiet destination at the end of every article (JCE-185) and every feature (JCE-204):
 * the company-type quiz. One component, one wording, one event — `article_to_diagnosis` — so the
 * funnel's article step counts articles and features together, and the two page designs never
 * grow separate copies of the wording. The click sends the event name only (JCE-056's consent
 * guard); nothing about the reader or the page they came from leaves the browser.
 */
export function DiagnosisCta() {
  return (
    <div className="mt-14 border-t border-[#e6e6e6] pt-8 text-center">
      <p className="text-[11px] tracking-[0.3em] uppercase text-[#8f8f8f]">Company Type Quiz</p>
      <p className="mx-auto mt-4 max-w-[520px] text-[14.5px] leading-[1.95]">
        自分に近いのは、どんなタイプの会社か。企業タイプ診断（無料）では、16の質問から近い産業と会社が分かります。回答はブラウザの外に送られません。
      </p>
      <p className="mt-5">
        <TrackedLink
          href="https://shindan.kigyo-hyakka.com/"
          event="article_to_diagnosis"
          className="text-[12px] tracking-[0.18em] text-[#1c1c1c] underline decoration-[#c9c9c9] underline-offset-8 hover:decoration-[#1c1c1c]"
        >
          企業タイプ診断を受ける
        </TrackedLink>
      </p>
    </div>
  );
}
