import { FIELD_IDS, FIELDS, FIELDS_EN, figureOf, type FieldId, type ScreeningRow } from "@/lib/screening";

/**
 * 分析ノート (JCE-395): the reader's own group of companies, the figures and formulas they set beside each other, and
 * what they think of it. Kept in this browser only; the notes never enter a link.
 */
export type Formula = { name: string; text: string };
export const NOTE_KEYS = ["question", "hypothesis", "support", "against", "next"] as const;
export type NoteKey = (typeof NOTE_KEYS)[number];
export type Notebook = {
  id: string;
  name: string;
  companies: string[];
  fields: FieldId[];
  formulas: Formula[];
  notes: Partial<Record<NoteKey, string>>;
  /** Each company's fiscal year when the reader last marked the figures as read: a newer one is pointed out. */
  read: Record<string, string>;
};

export const NOTEBOOK_LIMITS = { notebooks: 10, companies: 20, guestCompanies: 2, fields: 8, formulas: 5, name: 60, formula: 200, note: 4000 } as const;
export const START_FIELDS: FieldId[] = ["revenue", "operatingMargin", "netMargin", "equityRatio"];

// ---- Formulas ------------------------------------------------------------------------------------------------------
// The reader's text is parsed here, never evaluated as code: figures in [ ], numbers, + - * / and parentheses.

type Node = number | { field: FieldId } | { op: "+" | "-" | "*" | "/"; left: Node; right: Node };
export type Parsed = { ok: true; node: Node; fields: FieldId[] } | { ok: false; at: string };

const BY_NAME = new Map<string, FieldId>(
  FIELD_IDS.flatMap((id) => [id, FIELDS[id].short, FIELDS[id].label, FIELDS_EN[id].short, FIELDS_EN[id].label].map((name) => [fold(name), id] as const)).reverse(),
);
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
      const id = BY_NAME.get(fold(token.slice(1, -1)));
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

// ---- The group -----------------------------------------------------------------------------------------------------

export type Middle = { median: number; count: number };
export function middleOf(values: (number | null)[]): Middle | null {
  const v = values.filter((x): x is number => x !== null).sort((a, b) => a - b);
  if (v.length < 3) return null; // the middle of two is only their average
  const half = v.length >> 1;
  return { median: v.length % 2 ? v[half]! : (v[half - 1]! + v[half]!) / 2, count: v.length };
}

/** Share of the population at or below the value, 0–100: where it stands, not how good it is. */
export function percentile(value: number, population: number[]): number | null {
  if (population.length < 20) return null;
  return Math.round((population.filter((v) => v <= value).length / population.length) * 100);
}

/** Companies whose latest year is newer than the one the reader marked as read. */
export const renewed = (n: Notebook, rows: Map<string, ScreeningRow>): string[] =>
  n.companies.filter((id) => n.read[id] !== undefined && rows.get(id)?.fiscalYear != null && rows.get(id)!.fiscalYear !== n.read[id]);

// ---- Reading back what a browser or a link holds ---------------------------------------------------------------------

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const isText = (v: unknown, max: number): v is string => typeof v === "string" && v.length <= max;
const isField = (v: unknown): v is FieldId => FIELD_IDS.includes(v as FieldId);

export function parseNotebook(value: unknown): Notebook | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Partial<Record<keyof Notebook, unknown>>;
  const L = NOTEBOOK_LIMITS;
  if (!isText(v.id, 40) || !ID.test(v.id) || !isText(v.name, L.name) || !Array.isArray(v.companies) || !Array.isArray(v.fields) || !Array.isArray(v.formulas)) return null;
  const pairs = (x: unknown): [string, unknown][] => (typeof x === "object" && x !== null ? Object.entries(x) : []);
  return {
    id: v.id,
    name: v.name,
    companies: [...new Set(v.companies.filter((c): c is string => isText(c, 100) && ID.test(c)))].slice(0, L.companies),
    fields: [...new Set(v.fields.filter(isField))].slice(0, L.fields),
    formulas: v.formulas.filter((f): f is Formula => !!f && isText(f.name, L.name) && isText(f.text, L.formula) && parseFormula(f.text).ok).map(({ name, text }) => ({ name, text })).slice(0, L.formulas),
    notes: Object.fromEntries(pairs(v.notes).filter(([k, t]) => NOTE_KEYS.includes(k as NoteKey) && isText(t, L.note))),
    read: Object.fromEntries(pairs(v.read).filter((e): e is [string, string] => ID.test(e[0]) && isText(e[1], 40))),
  };
}

export const parseNotebooks = (value: unknown): Notebook[] | null =>
  Array.isArray(value) ? value.map(parseNotebook).filter((n): n is Notebook => n !== null).slice(0, NOTEBOOK_LIMITS.notebooks) : null;

/** The table in a link. The notes stay behind: a link is for others, and what the reader wrote is theirs to send. */
export const encodeNotebook = ({ name, companies, fields, formulas }: Pick<Notebook, "name" | "companies" | "fields" | "formulas">): string => `#n=${encodeURIComponent(JSON.stringify({ name, companies, fields, formulas }))}`;

export function decodeNotebook(hash: string, id: string): Notebook | null {
  if (!hash.startsWith("#n=") || hash.length > 12_000) return null;
  try {
    const data: unknown = JSON.parse(decodeURIComponent(hash.slice(3)));
    return typeof data === "object" && data !== null ? parseNotebook({ ...data, id, notes: {}, read: {} }) : null;
  } catch {
    return null;
  }
}
