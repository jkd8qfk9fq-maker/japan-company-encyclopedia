import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PALETTES } from "@/lib/storage/storage";
import { THEME_SCRIPT } from "@/lib/storage/theme-script";

/**
 * The pre-paint theme script (src/lib/storage/theme-script.ts) is the first thing that applies the reader's
 * stored theme, and ThemeSync (root layout) re-applies the same value after hydration. These tests run the
 * script itself against a stubbed DOM/storage, so a change to the stored shape or the script's reading of it
 * fails here rather than as a light first paint for a reader who stored ダーク.
 */
function runScript(stored: string | null, osDark: boolean) {
  const classes = new Set<string>();
  const root = {
    classList: { toggle: (name: string, on: boolean) => (on ? classes.add(name) : classes.delete(name)) },
    style: {} as Record<string, string>,
    attrs: {} as Record<string, string>,
    lang: "ja",
    setAttribute(name: string, value: string) {
      this.attrs[name] = value;
    },
  };
  const localStorage = { getItem: (key: string) => (key === "user-settings" ? stored : null) };
  const matchMedia = () => ({ matches: osDark });
  const document = { documentElement: root };
  new Function("localStorage", "matchMedia", "document", THEME_SCRIPT)(localStorage, matchMedia, document);
  return { dark: classes.has("dark"), colorScheme: root.style.colorScheme, palette: root.attrs["data-palette"], ...("data-pro" in root.attrs ? { pro: true } : {}) };
}

describe("the pre-paint theme script", () => {
  it("applies a stored ダーク on the first paint, whatever the OS setting", () => {
    const stored = JSON.stringify({ theme: "dark", language: "ja" });
    expect(runScript(stored, false)).toEqual({ dark: true, colorScheme: "dark", palette: "kinari" });
    expect(runScript(stored, true)).toEqual({ dark: true, colorScheme: "dark", palette: "kinari" });
  });

  it("applies a stored ライト, and resolves 端末の設定 from the OS", () => {
    expect(runScript(JSON.stringify({ theme: "light", language: "ja" }), true).dark).toBe(false);
    expect(runScript(JSON.stringify({ theme: "system", language: "ja" }), true).dark).toBe(true);
    expect(runScript(JSON.stringify({ theme: "system", language: "ja" }), false).dark).toBe(false);
  });

  it("falls back to the house theme (palette A, light) with nothing stored or an unreadable value", () => {
    expect(runScript(null, false)).toEqual({ dark: false, colorScheme: "light", palette: "kinari" });
    expect(runScript("not-json", false).dark).toBe(false);
    expect(runScript(JSON.stringify({ theme: "neon", palette: "neon" }), false)).toEqual({
      dark: false,
      colorScheme: "light",
      palette: "kinari",
    });
  });

  it("applies a stored palette B on the first paint, keeping the stored theme", () => {
    const stored = JSON.stringify({ theme: "dark", palette: "konshu", language: "ja" });
    expect(runScript(stored, false)).toEqual({ dark: true, colorScheme: "dark", palette: "konshu" });
    // A record stored before palettes existed keeps its theme and reads as palette A.
    expect(runScript(JSON.stringify({ theme: "dark", language: "ja" }), false).palette).toBe("kinari");
  });

  it("marks プロ表示 before the first paint, and only when it was chosen (JCE-444)", () => {
    expect(runScript(JSON.stringify({ professional: true }), false)).toEqual({ dark: false, colorScheme: "light", palette: "kinari", pro: true });
    expect(runScript(JSON.stringify({ professional: "yes" }), false)).not.toHaveProperty("pro");
  });

  it("accepts every palette, and shows 夜の書斎 dark whatever the theme says (JCE-349)", () => {
    for (const palette of PALETTES) {
      const shown = runScript(JSON.stringify({ theme: "light", palette, language: "ja" }), false);
      expect(shown).toEqual({ dark: palette === "yoru", colorScheme: palette === "yoru" ? "dark" : "light", palette });
    }
  });

  it("is re-applied after hydration by a component the root layout mounts on every page", () => {
    const layout = readFileSync("src/app/layout.tsx", "utf8");
    expect(layout).toContain("<ThemeSync />");
    const setting = readFileSync("src/components/settings/theme-setting.tsx", "utf8");
    expect(setting).toContain("export function ThemeSync()");
    // The re-apply reads the same store the script reads, through the same apply function as the setting.
    expect(setting).toContain("useLocalStore(settingsStore)");
    expect(setting).toContain("applyTheme(settings.theme, settings.palette)");
    expect(setting).toContain("applyPalette(settings.palette)");
  });
});
