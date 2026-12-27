import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { toTsv } from "../src/lib/tool-csv";
import { toXlsx } from "../src/lib/xlsx";

/** JCE-441: the file must open in Excel, so it is read back by another program's zip and XML readers, not by ours. */
const READ = `
import sys, zipfile, json, xml.etree.ElementTree as E
z = zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None
n = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
for f in z.namelist(): E.fromstring(z.read(f))
names = [s.get("name") for s in E.fromstring(z.read("xl/workbook.xml")).iter(n + "sheet")]
rows = [[(c.findtext(n + "v") and float(c.findtext(n + "v"))) or "".join(t.text or "" for t in c.iter(n + "t")) for c in r] for r in E.fromstring(z.read("xl/worksheets/sheet1.xml")).iter(n + "row")]
print(json.dumps([names, rows]))
`;

describe("an Excel file made in the browser", () => {
  it("opens, keeps figures as numbers and text as text, and names its sheets as Excel allows", () => {
    const dir = mkdtempSync(join(tmpdir(), "xlsx-"));
    try {
      const file = join(dir, "a.xlsx");
      writeFileSync(file, toXlsx([{ name: "表", rows: [["売上高 <億円> & \u0001", 1234.5, null], ["=1+1", -3, "二行\n目"]] }, { name: "表", rows: [] }, { name: "a/b:c".repeat(10), rows: [] }]));
      const [names, rows] = JSON.parse(execFileSync("python3", ["-c", READ, file], { encoding: "utf8" })) as [string[], unknown[][]];
      expect(rows).toEqual([["売上高 <億円> & ", 1234.5, ""], ["=1+1", -3, "二行\n目"]]);
      expect(new Set(names).size).toBe(3);
      for (const n of names) expect(n).toMatch(/^[^[\]:*?/\\]{1,31}$/);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it("copies a table one cell to a tab, and never a formula", () => {
    expect(toTsv([["a\tb", 1, null], ["=SUM(A1)", -2, "x\ny"]])).toBe("a b\t1\t\n'=SUM(A1)\t-2\tx y");
  });
});
