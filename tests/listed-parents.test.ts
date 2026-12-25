import { describe, expect, it } from "vitest";
import { byOwner, listedOwners, votesHeldIn, withoutNote } from "../src/lib/listed-parents";

describe("listed parents (JCE-409)", () => {
  const cell = (header: string, printed: string) => ({ header, printed });

  it("takes the note numbers off a name, and nothing else", () => {
    expect(withoutNote("イオン㈱ （注）１．４")).toBe("イオン(株)");
    expect(withoutNote("(注５) キリンホールディングス(株)")).toBe("キリンホールディングス(株)");
    expect(withoutNote("㈱ＡＤＥＫＡ(注５)")).toBe("(株)ADEKA");
  });

  it("reads the share of the votes held in the company, never the share it holds", () => {
    expect(votesHeldIn([cell("議決権の所有(被所有)割合(％)", "被所有 51.38")])).toBe("51.38%");
    expect(votesHeldIn([cell("議決権の所有(被所有)割合／所有割合(％)", "―"), cell("議決権の所有(被所有)割合／被所有割合(％)", "62.4(62.4)")])).toBe("62.4(62.4)");
    expect(votesHeldIn([cell("議決権の所有(被所有)割合／所有割合(％)", "5.0"), cell("議決権の所有(被所有)割合／被所有割合(％)", "―")])).toBeNull();
    expect(votesHeldIn([cell("議決権の被所有割合／直接所有(％)", "52.5"), cell("議決権の被所有割合／合計(％)", "52.6")])).toBe("52.6%");
    expect(votesHeldIn([cell("議決権の所有割合(％)", "（被所有）")])).toBeNull();
    expect(votesHeldIn([cell("議決権の所有(被所有)割合(％)", "（54.43）")])).toBe("54.43%");
    expect(votesHeldIn([cell("議決権の所有割合(％)", "（54.43）")])).toBe("(54.43)");
  });

  it("lists what the companies' own filings say, each pair once", () => {
    const pair = (company: string, owner: string) => listedOwners.find((o) => o.company.id === company && o.owner.id === owner);
    expect(pair("ly", "softbank")).toMatchObject({ relation: "parent" });
    expect(pair("softbank", "ly")).toBeUndefined();
    expect(pair("toyota-tsusho", "toyota")).toMatchObject({ relation: "other-affiliate", voting: null });
    expect(new Set(listedOwners.map((o) => `${o.company.id} ${o.owner.id}`)).size).toBe(listedOwners.length);
    const codes = byOwner("parent").map((g) => g.owner.code ?? "");
    expect(codes).toEqual([...codes].sort((a, b) => a.localeCompare(b)));
    expect(codes.length).toBeGreaterThan(90);
  });
});
