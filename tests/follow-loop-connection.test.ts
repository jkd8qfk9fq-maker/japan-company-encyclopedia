import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * JCE-248 (roadmap 57): a followed company's new filing reaches the prediction check in one tap.
 * The parts already existed (follow, お知らせ JCE-052, prediction panel JCE-083); what was missing
 * was knowing, on the お知らせ row itself, that this browser holds a prediction for that company.
 */

const read = (path: string) => readFileSync(path, "utf8");

describe("follow loop connection (JCE-248)", () => {
  it("opens the answer check in one tap from an お知らせ row this browser predicted", () => {
    const list = read("src/components/engagement/notifications-list.tsx");
    expect(list).toContain("predictionsStore");
    expect(list).toContain("predictedIds.has(id)");
    expect(list).toContain('event="notifications_to_prediction"');
    expect(list).toContain("href={`/companies/${id}#prediction`}");
    // The existing destination stays: the filing row still opens the financials section.
    expect(list).toContain("ANCHOR[kind]");
  });

  it("opens お知らせ in one tap from the followed-companies list on マイページ", () => {
    const collection = read("src/components/account/my-collection.tsx");
    expect(collection).toContain('href="/notifications"');
  });

  it("counts the new leg by name only", () => {
    expect(read("src/lib/analytics/guard.ts")).toContain('"notifications_to_prediction"');
  });
});
