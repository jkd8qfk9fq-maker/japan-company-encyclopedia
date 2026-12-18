/**
 * Parser scaffold for the 国税庁法人番号公表サイト「基本3情報」CSV download (公共データ利用規約（第1.0版）; the download
 * needs no registration). Pure: the caller reads the file and passes its text.
 *
 * The column positions have NOT been checked against a real file yet. NTA_DEFAULT_COLUMNS is the layout assumed from
 * the site's resource definition and must be confirmed on a downloaded file before any result is used; pass another
 * map to replace it.
 */

/** @typedef {{ corporateNumber: number, name: number, address: number[] }} NtaColumnMap */

/**
 * 0-based column positions. Unconfirmed — see above.
 * @type {NtaColumnMap}
 */
export const NTA_DEFAULT_COLUMNS = {
  corporateNumber: 1,
  name: 6,
  // 都道府県・市区町村・丁目番地, joined into one address.
  address: [9, 10, 11],
};

/**
 * RFC 4180 rows: quoted fields may hold commas, newlines and doubled quotes.
 * @param {string} text
 * @returns {string[][]}
 */
export function parseCsv(text) {
  /** @type {string[][]} */
  const rows = [];
  /** @type {string[]} */
  let row = [];
  let field = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        field += '"';
        i++;
      }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

/**
 * 商号・所在地・法人番号 of every row. A row whose number is not 13 digits is not guessed at: it is returned in
 * `rejected` with its 1-based line, and left out of `records`.
 * @param {string} text
 * @param {NtaColumnMap} [columns]
 * @returns {{ records: { corporateNumber: string, name: string, address: string }[], rejected: { line: number, reason: string }[] }}
 */
export function parseNtaCorporateCsv(text, columns = NTA_DEFAULT_COLUMNS) {
  /** @type {{ corporateNumber: string, name: string, address: string }[]} */
  const records = [];
  /** @type {{ line: number, reason: string }[]} */
  const rejected = [];
  parseCsv(text).forEach((row, i) => {
    if (row.length === 1 && row[0] === "") return;
    const corporateNumber = (row[columns.corporateNumber] ?? "").trim();
    if (!/^[0-9]{13}$/.test(corporateNumber)) {
      rejected.push({ line: i + 1, reason: `法人番号の列が13桁の数字でない（「${corporateNumber}」）` });
      return;
    }
    records.push({
      corporateNumber,
      name: (row[columns.name] ?? "").trim(),
      address: columns.address.map((c) => (row[c] ?? "").trim()).join(""),
    });
  });
  return { records, rejected };
}
