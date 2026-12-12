import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// JCE-282: the home industry comparison cards are compact — one phone screen
// holds three cards — in both job and invest modes, while figures, wording
// and the 44px star tap target stay as they were.
const read = (path: string) => readFileSync(path, "utf8");

describe("home industry cards (JCE-282)", () => {
  const gateway = read("src/components/home/home-gateway.tsx");

  it("uses the compact card density, not the old tall one", () => {
    expect(gateway).toContain("grid gap-2 px-3 pt-1.5 pb-2.5");
    expect(gateway).not.toContain("grid gap-3 p-4");
    expect(gateway).not.toContain("figures text-xl font-bold");
  });

  it("keeps the star a 44px tap target with a small visible circle", () => {
    expect(gateway).toContain("inline-flex size-11 shrink-0 items-center justify-center rounded-full");
    expect(gateway).toContain("inline-flex size-8 items-center justify-center rounded-full border");
  });
});
