import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { companies } from "@/data/companies";
import { meetingVotes } from "@/lib/meeting-votes-data";
import { proposalTitleEn } from "@/lib/proposal-title-en";
import { readMeeting } from "../scripts/pipeline/meeting-votes.mjs";

const p = (text: string) => ({ type: "paragraph", text });
const HEAD = ["決議事項", "賛成数\n(個)", "反対数\n(個)", "棄権数\n(個)", "可決要件", "決議の結果及び\n賛成割合(％)"];
const report = (texts: string[], rows: unknown[][]) => [p("２【報告内容】"), p("(1) 当該株主総会が開催された年月日"), p("2026年６月26日"), ...texts.map(p), { type: "table", rows: [HEAD, ...rows] }];

describe("reading the votes of a shareholders' meeting (JCE-419)", () => {
  it("puts each candidate under the proposal, and keeps the figures as printed", () => {
    expect(readMeeting(report(["第１号議案　剰余金の処分の件", "第２号議案　取締役２名選任の件"], [["第１号議案", "244,366", "358", "45", "(注) １", "可決　　 99.82"], ["第２号議案", "", "", "", "", ""], ["佐 藤 豪 一", "243,774", "1,105", "－", "(注) ２", "可決　　 99.52"], ["②長沢徳巳", "244,178", "701", "", "", "可決　　 99.68"]]))).toEqual({
      value: {
        date: "2026-06-26",
        proposals: [
          { number: 1, title: "剰余金の処分の件", votes: [{ for: 244366, against: 358, abstain: 45, rate: "99.82", passed: true }] },
          { number: 2, title: "取締役2名選任の件", votes: [{ who: "佐藤豪一", for: 243774, against: 1105, abstain: 0, rate: "99.52", passed: true }, { who: "長沢徳巳", for: 244178, against: 701, abstain: null, rate: "99.68", passed: true }] },
        ],
      },
    });
  });

  it("reads candidates printed on the lines of one cell", () => {
    const read = readMeeting(report([], [["第１号議案\n取締役２名選任の件\n角井　亮一\n花島　晋平", "120,781\n120,518", "478\n745", "0\n0", "(注)", "可決 99.60\n可決 99.38"]]));
    expect("value" in read && read.value?.proposals[0].votes.map((v) => [v.who, v.rate])).toEqual([["角井亮一", "99.60"], ["花島晋平", "99.38"]]);
  });

  it("marks what shareholders proposed, also when the company proposed the same", () => {
    const read = readMeeting(report(["（会社提案及び株主提案）", "第１号議案　定款一部変更の件", "（株主提案）", "第２号議案　自己株式取得の件"], [["（会社提案及び株主提案）\n第１号議案", "90", "10", "0", "", "可決 90.00"], ["第２号議案", "40", "60", "0", "", "否決 40.00"]]));
    expect("value" in read && read.value?.proposals.map((x) => [x.by, x.votes[0].who])).toEqual([["both", undefined], ["shareholders", undefined]]);
  });

  it("is left out when the candidates do not number what the title says, or a proposal number is skipped", () => {
    const row = (who: string) => [who, "90", "10", "0", "", "可決 90.00"];
    expect(readMeeting(report(["第１号議案　取締役３名選任の件"], [["第１号議案", "", "", "", "", ""], row("佐藤豪一"), row("長沢徳巳")]))).toEqual({ reason: "候補者の人数が合わない" });
    expect(readMeeting(report(["第２号議案　剰余金の処分の件"], [["第２号議案", "90", "10", "0", "", "可決 90.00"]]))).toEqual({ reason: "議案の番号がとんでいる" });
  });

  it("is left out rather than shown in part or against itself", () => {
    const texts = ["第１号議案　剰余金の処分の件", "第２号議案　定款一部変更の件"];
    const one = ["第１号議案", "90", "10", "0", "", "可決 90.00"];
    // 第2号議案 has no row; 否決 with 98% in favour (三井物産's misprint); a rate the votes cannot give; no result.
    expect(readMeeting(report(texts, [one]))).toHaveProperty("reason");
    expect(readMeeting(report(texts, [one, ["第２号議案", "98", "2", "0", "", "否決 98.00"]]))).toHaveProperty("reason");
    expect(readMeeting(report(texts, [one, ["第２号議案", "60", "40", "0", "", "可決 99.00"]]))).toHaveProperty("reason");
    expect(readMeeting(report(texts, [one, ["第２号議案", "60", "40", "0", "", "60.00"]]))).toHaveProperty("reason");
  });
});

describe("the votes on file", () => {
  it("belong to entries, newest meeting first, with each candidate once", () => {
    const ids = new Set(companies.map((c) => c.id));
    expect(Object.keys(meetingVotes).length).toBeGreaterThan(3400);
    const bad = Object.entries(meetingVotes).filter(([id, meetings]) => !ids.has(id) || meetings.some((m, i) => (i > 0 && m.date > meetings[i - 1].date) || m.proposals.some((q) => new Set(q.votes.map((v) => v.who)).size !== q.votes.length)));
    expect(bad.map(([id]) => id)).toEqual([]);
  });

  it("never carries the two results their companies corrected", () => {
    const text = [0, 1, 2, 3].map((n) => readFileSync(join(process.cwd(), `src/data/meeting-votes-${n}.json`), "utf8")).join("");
    for (const docId of ["S100YDYY", "S100YM7N"]) expect(text).not.toContain(docId);
  });
});

describe("the English of a proposal's title", () => {
  it("is given only when all of the title is known", () => {
    expect(proposalTitleEn("取締役(監査等委員である取締役を除く。)4名選任の件")).toBe("Election of 4 directors (excluding audit and supervisory committee members)");
    expect(proposalTitleEn("補欠の監査等委員である取締役1名選任の件")).toBe("Election of 1 substitute audit and supervisory committee member");
    expect(proposalTitleEn("監査役の報酬額改定の件")).toBe("Pay limit for corporate auditors");
    expect(proposalTitleEn("取締役(社外取締役を除く。)4名選任の件")).toBeUndefined();
    expect(proposalTitleEn("定款一部変更の件(商号変更)")).toBeUndefined();
  });
});
