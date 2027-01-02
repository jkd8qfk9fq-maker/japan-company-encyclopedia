import { describe, expect, it } from "vitest";
import { sign } from "../admin-app/src/auth";
import type { AdminEnv } from "../admin-app/src/env";
import { handleMapping } from "../admin-app/src/mapping";
import worker from "../admin-app/src/index";
import catalog from "../src/data/indicators/catalog.json";
import data from "../src/data/industry-indicators.json";
import { buildMappingSave, linksOf, MAPPING_FILE, previewMapping } from "../src/lib/content/mapping-edit";
import { industryIndicatorsSchema, revisionSchema } from "../src/lib/content/schemas";
import type { IndustryIndicatorLink, IndustryIndicators } from "../src/types/indicator";

/** JCE-474: the industry ↔ indicator mapping, edited in the admin app. */
const mapping = data as IndustryIndicators;
const ids = new Set(Object.keys(catalog as object));
const links: IndustryIndicatorLink[] = linksOf(mapping, "automotive");
const unused = [...ids].find((id) => !links.some((l) => l.indicatorId === id))!;
const fresh: IndustryIndicatorLink = { industryId: "automotive", indicatorId: unused, note: "海外の金利の水準を並べて表示する", noteEn: "Shown side by side with the level of interest rates abroad", basis: { kind: "editorial" } };

describe("an edit of the mapping", () => {
  const refuse = (link: IndustryIndicatorLink) => {
    const r = previewMapping(mapping, "automotive", [...links, link], ids);
    return r.ok ? "" : r.errors.join();
  };

  it("adds, changes and removes links of one industry, and touches no other line", () => {
    const changed = { ...links[1]!, note: links[0]!.note };
    const result = previewMapping(mapping, "automotive", [links[0]!, changed, ...links.slice(3), fresh], ids);
    if (!result.ok) throw new Error(result.errors.join());
    expect(result.changes.map((c) => c.kind).sort()).toEqual(["added", "changed", "removed"]);
    const others = (m: IndustryIndicators) => JSON.stringify(m.links.filter((l) => l.industryId !== "automotive"));
    expect(others(result.mapping)).toBe(others(mapping));
    expect(Object.keys(linksOf(result.mapping, "automotive")[1]!)).toEqual(Object.keys(links[1]!));
    expect(industryIndicatorsSchema.safeParse(result.mapping).success).toBe(true);

    const saved = buildMappingSave({ industryId: "automotive", current: mapping, mapping: result.mapping, summary: "s", reason: "r", now: new Date("2027-01-02T00:00:00Z") });
    expect(saved.files[0]!.path).toBe(MAPPING_FILE);
    const revision = revisionSchema.parse(JSON.parse(saved.files[1]!.text));
    expect([revision.targetType, revision.targetId]).toEqual(["industry", "automotive"]);
    expect(saved.files[1]!.path).toBe(`src/data/revisions/${revision.id}.json`);
  });

  it("can give an industry its first link", () => {
    const empty: IndustryIndicators = { links: mapping.links.filter((l) => l.industryId !== "automotive") };
    const result = previewMapping(empty, "automotive", [fresh], ids);
    expect(result.ok && result.mapping.links.at(-1)).toEqual(fresh);
  });

  it("refuses what the public page must not say or could not stand on", () => {
    expect(refuse(fresh)).toBe("");
    expect(refuse({ ...fresh, note: "業績に影響するため、米国の金利を並べて表示する" })).toContain("因果");
    expect(refuse({ ...fresh, noteEn: "It drives the industry’s results" })).toContain("因果");
    expect(refuse({ ...fresh, note: "米国の金利" })).toContain("並べて表示する");
    expect(refuse({ ...fresh, noteEn: undefined })).toContain("英語");
    expect(refuse({ ...fresh, indicatorId: "no-such-series" })).toContain("系列にありません");
    expect(refuse(links[0]!)).toContain("2回");
    expect(refuse({ ...fresh, basis: { kind: "filing-risk", topic: "public-works" } })).toMatch(/対応していません|足りません/);
    expect(refuse({ ...fresh, basis: { kind: "public-statistic", covers: "新しい区分" } })).toContain("すでに使っているもの");
    expect(previewMapping(mapping, "automotive", links, ids)).toEqual({ ok: false, errors: ["変更がありません。"] });
  });
});

describe("the admin page", () => {
  const proposed: { branch: string; files: { path: string; text: string }[] }[] = [];
  const github = {
    file: async () => ({ text: JSON.stringify(mapping), sha: "abc" }),
    json: async (path: string) => (path.endsWith("catalog.json") ? catalog : null),
    propose: async (input: (typeof proposed)[number]) => (proposed.push(input), { number: 7, url: "" }),
  } as unknown as Parameters<typeof handleMapping>[1];
  const who = { user: "owner@example.com", canEdit: true };
  const post = (over: Record<string, string>, base = "abc") => {
    const form: Record<string, string> = { base, rows: String(links.length + 1), summary: "要約", reason: "理由", action: "save" };
    links.forEach((l, i) => Object.assign(form, { [`i${i}`]: l.indicatorId, [`n${i}`]: l.note, [`b${i}`]: l.basis.kind === "filing-risk" ? `topic:${l.basis.topic}` : l.basis.kind === "public-statistic" ? `stat:${l.basis.covers}` : "editorial" }));
    return handleMapping(new Request("https://admin.kigyo-hyakka.com/mapping/automotive", { method: "POST", body: new URLSearchParams({ ...form, ...over }) }), github, "automotive", who);
  };

  it("lists the industries and the register, and shows a reader without the right to edit no form", async () => {
    const get = new Request("https://admin.kigyo-hyakka.com/mapping");
    expect((await handleMapping(get, github, null, who)).body).toContain(`系列の台帳（${ids.size}系列）`);
    expect((await handleMapping(get, github, "automotive", who)).body).toContain("<form");
    expect((await handleMapping(get, github, "automotive", { ...who, canEdit: false })).body).not.toContain("<form");
    expect((await handleMapping(get, github, "no-such-industry", who)).status).toBe(404);
  });

  it("opens a pull request only for a valid, explained change made from the newest version", async () => {
    expect((await post({})).status).toBe(422);
    expect((await post({ d0: "1" }, "old")).body).toContain("開き直して");
    expect((await post({ d0: "1", reason: "" })).status).toBe(422);
    expect((await post({ d0: "1", action: "preview" })).body).toContain("検査を通りました");
    expect(proposed).toHaveLength(0);
    expect((await post({ d0: "1" })).body).toContain("#7");
    expect(proposed[0]!.branch).toMatch(/^admin\//);
    expect(JSON.parse(proposed[0]!.files[0]!.text).links).toHaveLength(mapping.links.length - 1);
  });

  it("is closed to a viewer's post", async () => {
    const env: AdminEnv = { ADMIN_EMAILS: "editor@example.com", VIEWER_EMAILS: "reader@example.com", GITHUB_TOKEN: "t", RESEND_API_KEY: "r", GITHUB_REPO: "o/r", SITE_ORIGIN: "https://kigyo-hyakka.com" };
    const cookie = `kigyo_admin=${await sign(env, "session", "reader@example.com", Date.now() + 60_000)}`;
    const response = await worker.fetch(new Request("https://admin.kigyo-hyakka.com/mapping/automotive", { method: "POST", headers: { cookie, origin: "https://admin.kigyo-hyakka.com" }, body: new URLSearchParams({}) }), env);
    expect(response.status).toBe(403);
  });
});
