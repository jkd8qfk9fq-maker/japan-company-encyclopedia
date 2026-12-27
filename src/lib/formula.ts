import { FIELD_IDS, FIELDS, FIELDS_EN, figureOf, type FieldId, type ScreeningRow } from "@/lib/screening";

/**
 * A formula over the figures of 「財務で探す」, typed by the reader (JCE-395; its own module since JCE-441, for the notebook and
 * the screener alike). The text is parsed here, never evaluated as code: figures in [ ], numbers, + - * / and parentheses.
 */

type Node = number | { field: FieldId } | { op: "+" | "-" | "*" | "/"; left: Node; right: Node };
export type Parsed = { ok: true; node: Node; fields: FieldId[] } | { ok: false; at: string };

// Made on first use: screening.ts reads this module and this one its field list, so neither may need the other to load.
let byName: Map<string, FieldId> | null = null;
const fieldNamed = (name: string) =>
  (byName ??= new Map(FIELD_IDS.flatMap((id) => [id, FIELDS[id].short, FIELDS[id].label, FIELDS_EN[id].short, FIELDS_EN[id].label].map((n) => [fold(n), id] as const)).reverse())).get(name);
function signs(s: string): string {
  return s.normalize("NFKC").replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-");
}
function fold(s: string): string {
  return signs(s).toLowerCase().replace(/\s+/g, "");
}

export function parseFormula(text: string): Parsed {
  const source = signs(text);
  const tokens = source.match(/\[[^\]]*\]|\d[\d,]*(?:\.\d+)?|[-+*/()]|\S/g) ?? [];
  const fields = new Set<FieldId>();
  let i = 0;
  const fail = (): never => { throw new Error(tokens[i] ?? ""); };
  const atom = (depth: number): Node => {
    if (depth > 30) fail();
    const token = tokens[i];
    if (token === undefined) return fail();
    if (token === "-") { i++; return { op: "-", left: 0, right: atom(depth + 1) }; }
    if (token === "(") {
      i++;
      const inner = sum(depth + 1);
      if (tokens[i] !== ")") fail();
      i++;
      return inner;
    }
    if (token.startsWith("[")) {
      const id = fieldNamed(fold(token.slice(1, -1)));
      if (!id || token.length < 3) return fail();
      fields.add(id);
      i++;
      return { field: id };
    }
    if (/^\d/.test(token)) { i++; return Number(token.replace(/,/g, "")); }
    return fail();
  };
  const product = (depth: number): Node => {
    let left = atom(depth);
    while (tokens[i] === "*" || tokens[i] === "/") { const op = tokens[i++] as "*" | "/"; left = { op, left, right: atom(depth) }; }
    return left;
  };
  const sum = (depth: number): Node => {
    let left = product(depth);
    while (tokens[i] === "+" || tokens[i] === "-") { const op = tokens[i++] as "+" | "-"; left = { op, left, right: product(depth) }; }
    return left;
  };
  try {
    const node = sum(0);
    if (i < tokens.length || fields.size === 0) fail();
    return { ok: true, node, fields: [...fields] };
  } catch (e) {
    return { ok: false, at: e instanceof Error ? e.message : "" };
  }
}

/** Null when any figure it uses is missing, or on a division by zero: a gap never becomes a zero. Units as displayed (億円, %). */
export function evaluate(node: Node, row: ScreeningRow): number | null {
  if (typeof node === "number") return node;
  if ("field" in node) {
    const value = figureOf(row, node.field);
    // A bank's 経常収益 stands in the revenue place under its own name; a formula naming 売上高 does not get it.
    return value === null || (node.field === "revenue" && row.topLine !== null) ? null : value / FIELDS[node.field].scale;
  }
  const [a, b] = [evaluate(node.left, row), evaluate(node.right, row)];
  if (a === null || b === null || (node.op === "/" && b === 0)) return null;
  const out = node.op === "+" ? a + b : node.op === "-" ? a - b : node.op === "*" ? a * b : a / b;
  return Number.isFinite(out) ? out : null;
}

/**
 * The unit a figure has inside a formula: the Japanese table's, in both languages, so that a formula in a shared link
 * gives the same number to every reader. English names it by its size (億円 is ¥100 million, not the ¥ billion shown).
 */
export const formulaUnit = (id: FieldId, en: boolean): string => {
  const { unit } = FIELDS[id];
  return !en ? unit : unit === "億円" ? "¥100 million" : unit === "万円" ? "¥10,000" : FIELDS_EN[id].unit;
};
