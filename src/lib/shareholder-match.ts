/**
 * Which of last year's holders is this year's (JCE-375). Filings write one holder several ways — ㈱ or 株式会社, wide or
 * narrow letters, 證券 or 証券, another custodian (常任代理人) after the name — so those are folded. Anything else that differs, an
 * account number above all, stays a different holder. A folded name standing twice in one list decides nothing: such
 * rows are matched on the whole printed name only.
 */
const whole = (name: string) => name.normalize("NFKC").replace(/\s+/g, "").toLowerCase();

/** The old and the new form of one character. 島 and 嶋 are two characters a person chooses between, so they are not here. */
const OLD = "證會國澤邊邉髙﨑濵濱齋齊櫻廣龍圓寶眞德榮壽萬學實淸𠮷瀨豐藏滿增黑彥禮緖";
const NEW = "証会国沢辺辺高崎浜浜斎斉桜広竜円宝真徳栄寿万学実清吉瀬豊蔵満増黒彦礼緒";
const newForm = new Map([...OLD].map((c, i) => [c, [...NEW][i]!]));

export function holderKey(name: string): string {
  return [...whole(name)].map((c) => newForm.get(c) ?? c).join("")
    .replace(/[(\[]?常任代理人.*$/, "")
    .replace(/\(?注\)?[\d、,]*\)?$/, "")
    .replace(/\(株\)|株式会社/g, "株式会社")
    .replace(/[\s.,・'’‐‑–—―ー-]/g, "");
}

type Row = { name: string };

export function matchHolders<A extends Row, B extends Row>(now: A[], before: B[]): { previousOf: Map<A, B>; gone: B[] } {
  const count = (rows: Row[]) => rows.reduce((m, r) => m.set(holderKey(r.name), (m.get(holderKey(r.name)) ?? 0) + 1), new Map<string, number>());
  const nowCount = count(now);
  const beforeCount = count(before);
  const previousOf = new Map<A, B>();
  const used = new Set<B>();
  for (const row of now) {
    const key = holderKey(row.name);
    const single = key !== "" && nowCount.get(key) === 1 && beforeCount.get(key) === 1;
    const hit = before.find((b) => !used.has(b) && (whole(b.name) === whole(row.name) || (single && holderKey(b.name) === key)));
    if (!hit) continue;
    previousOf.set(row, hit);
    used.add(hit);
  }
  return { previousOf, gone: before.filter((b) => !used.has(b)) };
}
