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

// The JCE-235 override block is appended last; assertions read only it, so
// earlier rules it overrides do not confuse the checks.
const fixBlock = detailCss.slice(detailCss.lastIndexOf("JCE-235"));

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

  it("gives both mode tabs an equal, 44px tap target on a phone", () => {
    expect(fixBlock).toMatch(/\.stickyBar \.modeTabs\s*\{[^}]*width:\s*100%;/);
    expect(fixBlock).toMatch(/\.stickyBar \.modeTab\s*\{[^}]*flex:\s*1 1 0;[^}]*min-height:\s*2\.75rem;/);
    expect(fixBlock).toMatch(/\.chipNav\s*\{[^}]*flex:\s*1 1 100%;/);
  });

  it("stacks the company bottom tabs above the site bottom navigation", () => {
    // Site navigation is 3.5rem tall (min-h-14) plus the safe-area inset.
    expect(fixBlock).toMatch(
      /\.bottomTabs\s*\{[^}]*bottom:\s*calc\(3\.5rem \+ env\(safe-area-inset-bottom\)\);/,
    );
    expect(fixBlock).toMatch(/\.bottomTab\s*\{[^}]*min-height:\s*2\.5rem;/);
    // Solid background: the two tiers must not show through each other.
    expect(fixBlock).toMatch(/\.bottomTabs\s*\{[^}]*background:\s*var\(--card\);/);
    expect(fixBlock).toMatch(
      /\.page\s*\{[^}]*padding-bottom:\s*calc\(3\.5rem \+ 2\.5rem \+ 1\.5rem \+ env\(safe-area-inset-bottom\)\);/,
    );
  });

  it("places the premium report entrance at the very top of the company page", () => {
    const reportAt = companyView.indexOf("<ReportCta");
    const detailAt = companyView.indexOf("<CompanyDetail");
    expect(reportAt).toBeGreaterThan(-1);
    expect(detailAt).toBeGreaterThan(-1);
    expect(reportAt).toBeLessThan(detailAt);
    // One entrance only.
    expect(companyView.match(/<ReportCta/g)).toHaveLength(1);
  });
});
