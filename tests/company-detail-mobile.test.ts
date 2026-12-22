import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// JCE-235: the operator's real-device phone check (2026-12-08) found a blank
// strip on the right, a hard-to-tap investor mode tab, and the company page's
// bottom tabs overlapping the site bottom navigation. These guards pin the
// CSS/source shape of the fixes so a later restyle cannot silently undo them.

const root = join(__dirname, "..");
const read = (path: string) => readFileSync(join(root, path), "utf8");

const globals = read("src/app/globals.css");
const detailCss = read("src/components/company/company-detail/company-detail.module.css");
const companyView = read("src/components/company/company-view.tsx");
const companyDetail = read("src/components/company/company-detail/company-detail.tsx");
const reportCta = read("src/components/company/report-cta.tsx");

// Assertions read only the override block they pin, so earlier rules it
// overrides do not confuse the checks.
const fixBlock = detailCss.slice(detailCss.indexOf("Phone fixes from the operator"));
// The seven-tab bar (JCE-337仮) is appended after the JCE-235 block and
// overrides its phone shape; its assertions read from there.
const sevenTabBlock = detailCss.slice(detailCss.indexOf("Seven-tab integration"));

describe("JCE-235 phone fixes", () => {
  it("clips horizontal overflow site-wide without breaking sticky", () => {
    expect(globals).toMatch(/html,\s*body\s*\{\s*overflow-x:\s*clip;/);
  });

  it("lets nowrap lines wrap on a phone", () => {
    for (const selector of [".metaLine", ".sectionTitle", ".profileValue"]) {
      const rule = new RegExp(`\\${selector}\\s*\\{[^}]*white-space:\\s*normal;`);
      expect(fixBlock).toMatch(rule);
    }
  });

  // JCE-337仮 supersedes the JCE-235 two-row phone bar: the mode switch sits
  // small at the tab bar's right end in the same row. It must keep its
  // natural width there — the JCE-235 width: 100% surviving into the nowrap
  // bar crushed the chip scroller to nothing at 390px — and the 44px tap
  // height JCE-235 won stays.
  it("keeps the mode switch at the tab bar's right end on a phone, 44px tall", () => {
    expect(sevenTabBlock).toMatch(/\.stickyBar\s*\{[^}]*flex-wrap:\s*nowrap;/);
    expect(sevenTabBlock).toMatch(
      /@media \(max-width: 767px\) \{[\s\S]*\.stickyBar \.modeTabs\s*\{[^}]*width:\s*auto;/,
    );
    expect(sevenTabBlock).toMatch(
      /@media \(max-width: 767px\) \{[\s\S]*\.stickyBar \.modeTab\s*\{[^}]*flex:\s*none;[^}]*min-height:\s*2\.75rem;/,
    );
    expect(sevenTabBlock).toMatch(
      /@media \(max-width: 767px\) \{[\s\S]*\.chipNav\s*\{[^}]*flex:\s*1 1 auto;/,
    );
  });

  // JCE-337仮 abolished the company bottom tab bar (it duplicated the top
  // tab bar), so nothing stacks above the site bottom navigation any more
  // and the page pads only for that navigation (3.5rem, min-h-14).
  it("has no company bottom tabs and pads only for the site navigation", () => {
    expect(detailCss).not.toMatch(/\.bottomTabs?\s*\{/);
    expect(companyDetail).not.toContain("bottomTabs");
    expect(sevenTabBlock).toMatch(
      /\.page\s*\{[^}]*padding-bottom:\s*calc\(3\.5rem \+ 1\.5rem \+ env\(safe-area-inset-bottom\)\);/,
    );
  });

  // JCE-259 (operator 2026-12-09) supersedes the JCE-235 placement: the report
  // entrance is one thin line directly under the hero image, so the company
  // name leads the page.
  it("places the premium report entrance under the hero image, compact", () => {
    // The caller passes it into CompanyDetail's slot; nothing renders above it.
    expect(companyView).toContain("reportCta={");
    expect(companyView.indexOf("<ReportCta")).toBeGreaterThan(companyView.indexOf("<CompanyDetail"));
    // One entrance only.
    expect(companyView.match(/<ReportCta/g)).toHaveLength(1);
    // Inside the detail, the slot renders after the hero and before the
    // basic-information strip.
    const heroAt = companyDetail.indexOf("styles.heroContent");
    const slotAt = companyDetail.indexOf("{reportCta}");
    const profileAt = companyDetail.indexOf("data.profile.length");
    expect(heroAt).toBeGreaterThan(-1);
    expect(slotAt).toBeGreaterThan(heroAt);
    expect(slotAt).toBeLessThan(profileAt);
    // Compact: a 44px line, not the old navy card.
    expect(reportCta).toContain("min-h-11");
    expect(reportCta).not.toContain("bg-navy");
    // The plan routing (JCE-171) is unchanged.
    expect(reportCta).toContain("analysisEntitled(plan)");
  });
});
