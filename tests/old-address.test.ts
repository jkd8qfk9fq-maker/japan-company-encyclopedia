import { describe, expect, it } from "vitest";
import { isOldAddress, newAddress } from "@/lib/old-address";

describe("the address before kigyo-hyakka.com (JCE-426)", () => {
  it("is told from today's, local previews and the diagnosis site", () => {
    expect(["nihonkigyohyakka.yugenqjp.workers.dev", "www.kigyo-hyakka.com"].every(isOldAddress)).toBe(true);
    expect(["kigyo-hyakka.com", "shindan.kigyo-hyakka.com", "localhost"].some(isOldAddress)).toBe(false);
  });

  it("leads to the same page, words after the # included", () => {
    expect(newAddress({ pathname: "/filing-search/", search: "", hash: "#q=人手不足" })).toBe("https://kigyo-hyakka.com/filing-search/#q=人手不足");
  });
});
