import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { T } from "@/components/i18n/t";
import { MENU_ITEMS, desktopNavigation, mobileNavigation, trainingNavigation } from "@/components/navigation/navigation-items";
import { DEFAULT_LOCALE, LOCALE_META, LOCALES, isLocale, localeCss } from "@/lib/i18n";
import { THEME_SCRIPT } from "@/lib/storage/theme-script";
import { settingsStore } from "@/lib/storage/stores";

/** JCE-123: the interface languages — every label in every language, shown by CSS, chosen before first paint. */
describe("interface languages", () => {
  it("names every locale with a badge and a native name", () => {
    expect(LOCALES).toContain(DEFAULT_LOCALE);
    for (const l of LOCALES) {
      expect(LOCALE_META[l].badge).toMatch(/^[A-Z]{2}$/);
      expect(LOCALE_META[l].name.length).toBeGreaterThan(0);
    }
    expect(LOCALE_META.ja.badge).toBe("JP");
    expect(LOCALE_META.en.badge).toBe("US");
  });

  it("gives every navigation label text in every language", () => {
    const labels = [...desktopNavigation, ...mobileNavigation, ...trainingNavigation].map((i) => i.label);
    for (const item of MENU_ITEMS) labels.push(item.label, item.note);
    for (const m of labels) for (const l of LOCALES) expect(m[l].trim(), JSON.stringify(m)).not.toBe("");
  });

  it("renders each language in its own marked span", () => {
    const html = renderToStaticMarkup(createElement(T, { m: { ja: "ホーム", en: "Home" } }));
    expect(html).toBe('<span data-l="ja">ホーム</span><span data-l="en" lang="en" hidden="">Home</span>');
    // An empty translation is left out rather than drawn as an empty span.
    expect(renderToStaticMarkup(createElement(T, { m: { ja: "社", en: "" } }))).toBe('<span data-l="ja">社</span>');
  });

  it("hides every language but Japanese by default, and switches on <html data-lang>", () => {
    const css = localeCss();
    expect(css).toContain('[data-l]:not([data-l="ja"]){display:none}');
    for (const l of LOCALES.filter((x) => x !== DEFAULT_LOCALE)) {
      expect(css).toContain(`html[data-lang="${l}"] [data-l="ja"]{display:none}`);
    }
  });

  it("shows the chosen language over Tailwind's [hidden] rule (JCE-314)", () => {
    // Preflight, in `@layer base`: [hidden]:where(:not([hidden='until-found'])){display:none !important}, specificity
    // (0,1,0). <T> marks every non-default language `hidden` (JCE-303), so the rule that shows it must be !important
    // (a plain declaration loses to any !important) and inside a layer (an unlayered !important loses to a layered
    // one); inside `base` the cascade then compares specificity, and html[data-lang] [data-l] is (0,2,1).
    const css = localeCss();
    const layered = css.match(/@layer base\{(.*)\}$/)?.[1] ?? "";
    for (const l of LOCALES.filter((x) => x !== DEFAULT_LOCALE)) {
      const rule = `html[data-lang="${l}"] [data-l="${l}"]{display:contents !important}`;
      expect(layered).toContain(rule);
      // Only inside the layer: an unlayered copy would be the version that loses.
      expect(css.replace(`@layer base{${layered}}`, "")).not.toContain(`[data-l="${l}"]{display:contents`);
    }
    // The default language is never `hidden`, and an !important on it would override hiding it for other languages.
    expect(css).not.toContain(`[data-l="${DEFAULT_LOCALE}"]{display:contents !important}`);
  });

  it("sets the language before first paint, accepting only known locales", () => {
    expect(THEME_SCRIPT).toContain('["en"].indexOf(l)>=0');
    expect(THEME_SCRIPT).toContain('r.setAttribute("data-lang",l)');
    // The script must still parse as JavaScript.
    expect(() => new Function(THEME_SCRIPT)).not.toThrow();
  });

  it("keeps the language in settings and drops an unknown one", () => {
    expect(settingsStore.fromRaw(JSON.stringify({ theme: "light", language: "en" }))).toEqual({ theme: "light", palette: "kinari", language: "en", professional: false });
    expect(settingsStore.fromRaw(JSON.stringify({ theme: "light", language: "xx" })).language).toBe("ja");
    expect(settingsStore.fromRaw(JSON.stringify({ theme: "dark" })).language).toBe("ja");
    expect(isLocale("en")).toBe(true);
    expect(isLocale("<script>")).toBe(false);
  });
});
