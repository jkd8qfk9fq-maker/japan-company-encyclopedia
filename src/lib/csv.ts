/**
 * One CSV writer for every download (JCE-356). The BOM keeps Excel from reading the file as Shift_JIS. A text cell that
 * would start a formula in a spreadsheet is quoted with an apostrophe; numbers are written as they are, minus included.
 */
export type CsvCell = string | number | null | undefined;

const cell = (value: CsvCell) => {
  if (value == null) return "";
  const text = typeof value === "string" && /^[=+\-@\t\r]/.test(value) ? `'${value}` : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

/** The same table for a program: line 1 is the note, line 2 the column names, then one object per line. Numbers stay numbers. */
export function toJson([note, header, ...rows]: CsvCell[][]): string {
  return `${JSON.stringify({ note: note[0], rows: rows.map((r) => Object.fromEntries(header.map((h, i) => [String(h), r[i] ?? null]))) }, null, 2)}\n`;
}

export function toCsv(lines: CsvCell[][]): string {
  return `\uFEFF${lines.map((line) => line.map(cell).join(",")).join("\r\n")}\r\n`;
}
