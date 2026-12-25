import { describe, expect, it } from "vitest";
import { reportsVotes } from "../scripts/pipeline/votes-dump.mjs";

describe("the extraordinary reports on votes (JCE-419)", () => {
  it("takes the clause on votes in either typing, and not its neighbours", () => {
    expect(reportsVotes("企業内容等の開示に関する内閣府令第19条第2項第9号の2")).toBe(true);
    expect(reportsVotes("第１９条第２項第９号の２、第12号")).toBe(true);
    for (const other of ["第19条第2項第9号", "第19条第2項第9号の3", "第19条第2項第2号の2", null]) expect(reportsVotes(other)).toBe(false);
  });
});
