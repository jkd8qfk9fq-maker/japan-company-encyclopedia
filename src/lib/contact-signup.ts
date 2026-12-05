/**
 * The one contact form the funnel's registration points lead to (JCE-193, 解決案4): a Google Form
 * the reader fills in by choice, with a single field that matters — an email address — and the
 * purpose chosen for them by the point they came from. The site itself collects and stores
 * nothing here: the answer lives in the form, and the operator moves it by hand onto the mailing
 * list kept outside git (the recipients.csv way of the weekly digest, JCE-086). The purposes
 * below are the form's own answer labels, passed verbatim as prefilled values; the company name
 * goes along only for the earnings notice, so the operator can tell which company's filing the
 * reader is waiting for. No diagnosis answer, prediction or progress ever rides along.
 */
export const CONTACT_SIGNUP_FORM_URL =
  "https://docs.google.com/forms/d/e/1FAIpQLScuPV18IGrndD4zB_UnU2Yo3n53ims-AY23Cn5PsE6RUMerCA/viewform";

/** The form's question ids (entry.*), fixed when the form was made. */
const PURPOSE_ENTRY = "entry.1777692072";
const COMPANY_ENTRY = "entry.1567156817";

/** The form's purpose labels, one per registration point. */
export const CONTACT_PURPOSE_EARNINGS = "決算が出たら知らせる";
export const CONTACT_PURPOSE_LEARNING = "学習の続きを知らせる";

/**
 * The prefilled form address for one registration point: the purpose always, the company name
 * only when the point is about one company (the earnings notice after a prediction).
 */
export function contactSignupUrl(purpose: string, companyName?: string): string {
  const params = new URLSearchParams({ usp: "pp_url", [PURPOSE_ENTRY]: purpose });
  if (companyName) params.set(COMPANY_ENTRY, companyName);
  return `${CONTACT_SIGNUP_FORM_URL}?${params.toString()}`;
}
