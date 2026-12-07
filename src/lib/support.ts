/**
 * Where a reader's message goes (JCE-054). The production site is a static export with no server of its own, so the
 * report form of the server build (src/app/report) does not exist there; messages go through the operator's form.
 * One constant, so the contact page, the help page and the footers cannot drift apart.
 */
export const CONTACT_FORM_URL = "https://docs.google.com/forms/d/e/1FAIpQLSfHZH0TYhg8IRYS2edLInWzoCrbm-wyuBLgB3xNhJn6aZyVnQ/viewform";
/**
 * Where a company or a school raises its hand (JCE-228, 解決案9): its own form — name,
 * organisation, a reply address and what the interest is — kept apart from both the general
 * contact form above and the notice-signup form (src/lib/contact-signup.ts, JCE-193), so the
 * monthly count of these inquiries, and the breakdown of the interest choices, can be read
 * straight off this form's answers without mixing into either existing tally. No business
 * page and no product offer stands behind the link; it only counts who is interested.
 */
export const BTOB_INQUIRY_FORM_URL = "https://docs.google.com/forms/d/e/1FAIpQLScnOpumxSv563yAUn_SfwKCFUiIbcmb0GbX4aDyzCA2WQWZ1A/viewform";
export const OPERATOR_SITE_URL = "https://yugenq.kigyo-hyakka.com/";
export const DIAGNOSIS_URL = "https://shindan.kigyo-hyakka.com/";
