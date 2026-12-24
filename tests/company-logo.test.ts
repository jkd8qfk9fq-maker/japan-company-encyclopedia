import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CompanyMark } from "@/components/company/company-mark";
import { CompanyLogoNote } from "@/components/company/company-logo-note";
import { hasCompanyLogo } from "@/lib/company-logos";

/**
 * JCE-320: a company's logo, taken from its official site, beside its name in
 * a list — a 64×44 white frame, contained and unmodified — with the
 * initial-letter mark as the fallback in the same frame. Whether a logo
 * exists is decided on the server; the registry never ships to the browser.
 */
describe("company logo mark (JCE-320)", () => {
  it("shows the logo image in a 64×44 white frame when the company has one", () => {
    const html = renderToStaticMarkup(
      createElement(CompanyMark, { name: "キーエンス", companyId: "keyence", hasLogo: true }),
    );
    expect(html).toContain('src="/companies/keyence/logo.webp"');
    expect(html).toContain('alt=""');
    expect(html).toContain('width="64"');
    expect(html).toContain('height="44"');
    expect(html).toContain('loading="lazy"');
    expect(html).toContain("h-11 w-16");
    expect(html).toContain("bg-white");
    expect(html).toContain("object-contain");
    expect(html).toContain("aria-hidden");
    expect(html).not.toContain("キ");
  });

  it("falls back to the initial letter in the same 64×44 frame without a logo", () => {
    const html = renderToStaticMarkup(
      createElement(CompanyMark, { name: "株式会社トヨタ自動車", companyId: "toyota-motor", hasLogo: false }),
    );
    expect(html).not.toContain("<img");
    expect(html).toContain("ト");
    expect(html).toContain("h-11 w-16");
    expect(html).toContain("aria-hidden");
  });

  it("never renders an image without a company id, even if told a logo exists", () => {
    const html = renderToStaticMarkup(createElement(CompanyMark, { name: "任天堂", hasLogo: true }));
    expect(html).not.toContain("<img");
    expect(html).toContain("任");
  });

  it("reads logo presence from the registry on the server", () => {
    // The registry is written by the acquisition pipeline; an id it does not
    // list has no logo. (No assertion on a listed id: the file starts empty
    // and fills in as logos are acquired.)
    expect(hasCompanyLogo("no-such-company")).toBe(false);
  });

  it("keeps the registry out of the browser-rendered card path", () => {
    for (const path of [
      "src/components/company/company-mark.tsx",
      "src/components/company/company-card.tsx",
      "src/components/company/company-directory.tsx",
      "src/components/industry/industry-company-list.tsx",
    ]) {
      expect(readFileSync(path, "utf8"), path).not.toMatch(/from\s+["'][^"']*company-logos["']/);
    }
    // The boolean is decided where summaries are built, on the server.
    expect(readFileSync("src/lib/company-summary.ts", "utf8")).toContain("hasCompanyLogo(company.id)");
  });

  it("puts the logo frame in the company page hero, decided on the server (JCE-320改)", () => {
    const view = readFileSync("src/components/company/company-detail/company-detail.tsx", "utf8");
    // The hero is a client component: the registry must not be imported there, only the boolean used.
    expect(view).not.toMatch(/from\s+["'][^"']*company-logos["']/);
    expect(view).toContain("data.hasLogo");
    expect(view).toContain("/companies/${data.id}/logo.webp");
    expect(view).toContain("companyInitial(data.name)");
    expect(readFileSync("src/components/company/company-detail/detail-data.ts", "utf8")).toContain(
      "hasLogo: hasCompanyLogo(company.id)",
    );
  });

  it("states the identification purpose and the removal route in the annotation line", () => {
    const html = renderToStaticMarkup(createElement(CompanyLogoNote));
    expect(html).toContain("企業ロゴは各社の公式サイトから、企業の識別を目的として表示しています");
    expect(html).toContain('href="/contact"');
    expect(html).toContain("お問い合わせフォーム");
  });
});
