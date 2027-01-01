import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { homeIndustryTabStore } from "../src/lib/storage/stores";

// JCE-457: the phone's search is a button in the header, and the industries are tabs. The behaviour itself was checked
// in a browser; this keeps what assistive technology and a returning reader rely on.
const read = (path: string) => readFileSync(path, "utf8");

describe("home search and industry tabs (JCE-457)", () => {
  const search = read("src/components/home/home-search.tsx");
  const gateway = read("src/components/home/home-gateway.tsx");

  it("names the panel the button opens, and keeps a 44px target", () => {
    expect(search).toContain("aria-expanded={expanded}");
    expect(search).toContain("aria-controls={PANEL_ID}");
    expect(search).toContain("size-11");
    expect(search).toContain("inert={!expanded}");
  });

  it("leaves Escape to a kana conversion, and moves without animation when asked", () => {
    expect(search).toContain("!event.isComposing");
    expect(search).toContain("motion-reduce:transition-none");
    expect(gateway).toContain("prefers-reduced-motion: reduce");
  });

  it("is a tablist over one panel", () => {
    for (const part of ['role="tablist"', 'role="tab"', "aria-selected={selected}", 'role="tabpanel"', "ArrowRight", "ArrowLeft"]) expect(gateway).toContain(part);
  });

  it("starts on 製造 and refuses a stored value that is not an id", () => {
    expect(homeIndustryTabStore.fromRaw(null)).toBe("manufacturing");
    expect(homeIndustryTabStore.fromRaw('"all"')).toBe("all");
    expect(homeIndustryTabStore.fromRaw('"<b>"')).toBe("manufacturing");
    expect(homeIndustryTabStore.fromRaw("{")).toBe("manufacturing");
  });
});
