/**
 * Matching a listed company to the 法人番号 register (docs/external-data-phase1.md). Pure functions: the caller supplies
 * the candidates (from the 国税庁 CSV or gBizINFO), nothing here reads a file or the network.
 *
 * A number is filled in only when exactly one corporation has the same normalised name in the same prefecture. Two
 * corporations can share a name in different prefectures, so a name alone never decides; zero or several candidates are
 * recorded with the reason and left for a person, never resolved by guessing (invariant 1).
 */

/** @typedef {{ corporateNumber: string, name: string, address: string }} CorporateNumberCandidate */
/** @typedef {import("../../../src/types/external-data").CorporateNumberMatch} CorporateNumberMatch */

const PREFECTURE = /^(北海道|青森県|岩手県|宮城県|秋田県|山形県|福島県|茨城県|栃木県|群馬県|埼玉県|千葉県|東京都|神奈川県|新潟県|富山県|石川県|福井県|山梨県|長野県|岐阜県|静岡県|愛知県|三重県|滋賀県|京都府|大阪府|兵庫県|奈良県|和歌山県|鳥取県|島根県|岡山県|広島県|山口県|徳島県|香川県|愛媛県|高知県|福岡県|佐賀県|長崎県|熊本県|大分県|宮崎県|鹿児島県|沖縄県)/;

// Legal-form notations, after NFKC (which turns ㈱ into (株)). Longest first so 株式会社 is not left as 会社.
const LEGAL_FORMS = /株式会社|有限会社|合同会社|合資会社|合名会社|\(株\)|\(有\)|\(同\)/g;

/**
 * The form two spellings of one name share: full-width letters and digits to half-width (NFKC), legal-form notation
 * and every space removed, Latin letters upper-cased.
 * @param {string} name
 */
export function normalizeCompanyName(name) {
  return name.normalize("NFKC").replace(LEGAL_FORMS, "").replace(/\s+/g, "").toUpperCase();
}

/**
 * The prefecture an address starts with, or null when it starts with none (an address abroad, a malformed row).
 * @param {string | null | undefined} address
 */
export function prefectureOf(address) {
  return PREFECTURE.exec((address ?? "").normalize("NFKC").replace(/^\s+/, ""))?.[1] ?? null;
}

/**
 * @param {{ name: string, prefecture: string | null | undefined }} company the listed company: its 商号 and the
 *   prefecture of its registered head office
 * @param {CorporateNumberCandidate[]} candidates
 * @returns {CorporateNumberMatch}
 */
export function matchCorporateNumber(company, candidates) {
  const name = normalizeCompanyName(company.name);
  const basis = `商号「${company.name}」（正規化「${name}」）と所在地の都道府県「${company.prefecture ?? "不明"}」で照合`;
  if (!name) return { status: "unmatched", reason: "商号が空のため照合できない", basis };
  if (!company.prefecture || !PREFECTURE.test(company.prefecture)) {
    return { status: "unmatched", reason: "所在地の都道府県が不明のため、商号だけでは確定しない", basis };
  }

  const sameName = candidates.filter((c) => normalizeCompanyName(c.name) === name);
  if (sameName.length === 0) return { status: "unmatched", reason: "同じ商号の候補がない", basis };

  const inPrefecture = sameName.filter((c) => prefectureOf(c.address) === company.prefecture);
  // One corporation can appear more than once (a history row per change); it is one candidate.
  const numbers = [...new Set(inPrefecture.map((c) => c.corporateNumber))];
  if (numbers.length === 0) {
    return { status: "unmatched", reason: `同じ商号の候補 ${sameName.length} 件はいずれも所在地の都道府県が異なる`, basis };
  }
  if (numbers.length > 1) {
    return { status: "multiple-candidates", reason: `同じ商号・同じ都道府県の候補が ${numbers.length} 件ある（${numbers.join("、")}）`, basis };
  }
  if (!/^[0-9]{13}$/.test(numbers[0])) {
    return { status: "unmatched", reason: `唯一の候補の法人番号「${numbers[0]}」が13桁の数字でない`, basis };
  }
  return { status: "matched", corporateNumber: numbers[0], reason: "同じ商号・同じ都道府県の候補が1件だけある", basis };
}
