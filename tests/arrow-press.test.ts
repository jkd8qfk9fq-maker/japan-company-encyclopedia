import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Arrow press UI (JCE-290): navigational arrows slide on hover and press, and
 * the standalone arrow link fills its circle. Diagram arrows stay still.
 */
const css = readFileSync("src/app/globals.css", "utf8");
const gateway = readFileSync("src/components/home/home-gateway.tsx", "utf8");

describe("arrow press UI", () => {
  it("slides arrows 2px on hover and 6px on press in 180ms", () => {
    expect(css).toMatch(/\.arrow-icon \{[^}]*transition:\s*translate 180ms/);
    expect(css).toMatch(/a\[href\]:hover \.arrow-icon/);
    expect(css).toMatch(/a\[href\]:active \.arrow-icon[\s\S]*?translate: 6px 0/);
  });

  it("keeps the standalone arrow link a 44px target with a 36px filling circle", () => {
    expect(css).toMatch(/\.arrow-link \{[^}]*width: 44px;[^}]*height: 44px/);
    expect(css).toMatch(/\.arrow-circle \{[^}]*width: 36px;[^}]*height: 36px/);
    expect(css).toMatch(/\.arrow-link:active \.arrow-circle::before \{[^}]*scale: 1;[^}]*opacity: 1/);
    expect(gateway).toContain('className="arrow-link shrink-0');
    expect(gateway).toContain('className="arrow-circle"');
  });

  it("does not animate diagram arrows", () => {
    for (const file of [
      "src/components/company/connection-map.tsx",
      "src/components/industry/value-chain.tsx",
    ]) {
      expect(readFileSync(file, "utf8"), file).not.toContain("arrow-icon");
    }
  });
});
