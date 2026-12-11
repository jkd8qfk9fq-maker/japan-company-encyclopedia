import { describe, expect, it } from "vitest";
import {
  planOfficialSiteUpdate,
  shouldPreserveCache,
} from "../scripts/pipeline/official-site.mjs";
import {
  currentShard,
  selectWeeklyIds,
  shardOf,
} from "../scripts/pipeline/official-site-weekly.mjs";

/**
 * Weekly official-site refresh: displayed companies are re-crawled weekly, the rest
 * rotate through discovery shards, and a regeneration that collapses against the
 * committed data is refused instead of written (the JCE-226 guard, applied to
 * brand-catalog.json / announcements.json).
 */

const brandOf = (ids: string[]) => ({
  companies: Object.fromEntries(
    ids.map((id) => [id, [{ url: `https://${id}.example/`, kind: "brand", title: id }]]),
  ),
});
const announcementsOf = (ids: string[]) => ({
  companies: Object.fromEntries(
    ids.map((id) => [
      id,
      {
        source: "rss",
        items: [{ title: `${id} headline`, date: "2026-12-01", url: `https://${id}.example/n` }],
      },
    ]),
  ),
});
const ids = (n: number) => Array.from({ length: n }, (_, i) => `company-${i}`);

describe("planOfficialSiteUpdate", () => {
  it("writes nothing when both layers are unchanged", () => {
    const plan = planOfficialSiteUpdate(
      brandOf(ids(10)),
      announcementsOf(ids(10)),
      brandOf(ids(10)).companies,
      announcementsOf(ids(10)).companies,
    );
    expect(plan.changed).toBe(false);
    expect(plan.refused).toBeNull();
    expect(plan.writeBrand).toBe(false);
    expect(plan.writeAnnouncements).toBe(false);
  });

  it("refuses a collapse in either layer and writes neither", () => {
    const plan = planOfficialSiteUpdate(
      brandOf(ids(100)),
      announcementsOf(ids(100)),
      brandOf(ids(100)).companies,
      announcementsOf(ids(50)).companies,
    );
    expect(plan.refused).toContain("announcements companies 100 -> 50");
    expect(plan.writeBrand).toBe(false);
    expect(plan.writeAnnouncements).toBe(false);
  });

  it("allows ordinary weekly movement and writes only the changed layer", () => {
    const plan = planOfficialSiteUpdate(
      brandOf(ids(100)),
      announcementsOf(ids(100)),
      brandOf(ids(100)).companies,
      announcementsOf([...ids(99), "company-new"]).companies,
    );
    expect(plan.changed).toBe(true);
    expect(plan.refused).toBeNull();
    expect(plan.writeBrand).toBe(false);
    expect(plan.writeAnnouncements).toBe(true);
    expect(plan.announcements.companiesAdded).toBe(1);
    expect(plan.announcements.companiesRemoved).toBe(1);
  });
});

describe("shouldPreserveCache", () => {
  it("keeps displayable data when the refresh could not read the site", () => {
    expect(
      shouldPreserveCache({ brand: [{}], announcements: [] }, { note: "blocked" }),
    ).toBe(true);
    expect(
      shouldPreserveCache(
        { brand: [], announcements: [{}] },
        { note: "top-unreachable" },
      ),
    ).toBe(true);
  });

  it("lets a successful crawl shrink an entry, and never preserves emptiness", () => {
    expect(shouldPreserveCache({ brand: [{}] }, { note: null })).toBe(false);
    expect(
      shouldPreserveCache({ brand: [], announcements: [] }, { note: "blocked" }),
    ).toBe(false);
    expect(shouldPreserveCache(null, { note: "blocked" })).toBe(false);
  });
});

describe("selectWeeklyIds", () => {
  const websiteIds = ids(40);
  const cachedIds = new Set(websiteIds);

  it("refreshes every displayed company weekly plus one discovery shard", () => {
    const selection = selectWeeklyIds({
      websiteIds,
      brandIds: ["company-0"],
      announcementIds: ["company-1", "company-2"],
      cachedIds,
      shard: 0,
      shards: 4,
    });
    expect(selection.displayed).toBe(3);
    expect(selection.ids).toContain("company-0");
    expect(selection.ids).toContain("company-1");
    expect(selection.ids).toContain("company-2");
    for (const id of selection.ids.filter((id) => !["company-0", "company-1", "company-2"].includes(id))) {
      expect(shardOf(id, 4)).toBe(0);
    }
    // The four shards together cover every non-displayed company exactly once.
    const covered = [0, 1, 2, 3].flatMap(
      (shard) =>
        selectWeeklyIds({
          websiteIds,
          brandIds: ["company-0"],
          announcementIds: ["company-1", "company-2"],
          cachedIds,
          shard,
          shards: 4,
        }).ids,
    );
    expect(new Set(covered).size).toBe(websiteIds.length);
  });

  it("pulls cache-missing companies in out of turn", () => {
    const selection = selectWeeklyIds({
      websiteIds,
      brandIds: [],
      announcementIds: [],
      cachedIds: new Set(websiteIds.filter((id) => id !== "company-39")),
      shard: (shardOf("company-39", 4) + 1) % 4,
      shards: 4,
    });
    expect(selection.uncached).toBe(1);
    expect(selection.ids).toContain("company-39");
  });

  it("rotates the shard week by week", () => {
    const monday = new Date("2026-12-14T00:00:00Z");
    const nextMonday = new Date("2026-12-21T00:00:00Z");
    expect(currentShard(nextMonday, 4)).toBe((currentShard(monday, 4) + 1) % 4);
  });
});
