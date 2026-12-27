import { parseFormula } from "@/lib/formula";
import { FIELD_IDS, type FieldId, type ScreeningRow } from "@/lib/screening";

/**
 * 分析ノート (JCE-395): the reader's own group of companies, the figures and formulas they set beside each other, and
 * what they think of it. Kept in this browser, and on the account of a reader who
 * switched that on (JCE-445).
 */
export type Formula = { name: string; text: string };
export const NOTE_KEYS = ["question", "hypothesis", "support", "against", "next"] as const;
export type NoteKey = (typeof NOTE_KEYS)[number];
/**
 * `href` opens the page with the same conditions, so the view can be made again; `detail` is what it showed on `savedOn`,
 * kept as text, so a later reading can be set beside it. `stance` ties it to the hypothesis.
 */
export type Clip = { id: string; kind: "view" | "quote"; title: string; detail: string; href: string; source: string; savedOn: string; stance: "" | "for" | "against"; note: string };
export type Notebook = {
  id: string;
  name: string;
  companies: string[];
  fields: FieldId[];
  formulas: Formula[];
  notes: Partial<Record<NoteKey, string>>;
  /** What the reader kept from other pages (JCE-441): a view with its conditions, or a passage of a filing. */
  clips: Clip[];
  /** Each company's fiscal year when the reader last marked the figures as read: a newer one is pointed out. */
  read: Record<string, string>;
};

/** `notebooks` is how many can be made; `held` how many are kept, since joining two devices' notebooks drops none (JCE-445). */
export const NOTEBOOK_LIMITS = { notebooks: 10, held: 50, companies: 20, guestCompanies: 2, fields: 8, formulas: 5, name: 60, formula: 200, note: 4000, clips: 40, clipTitle: 200, clipDetail: 1500, clipHref: 6000 } as const;
export const START_FIELDS: FieldId[] = ["revenue", "operatingMargin", "netMargin", "equityRatio"];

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

/** `fields`: START_FIELDS, so a notebook made from any page opens with the same table. */
export const newNotebook = (name: string): Notebook => ({ id: `n${Date.now().toString(36)}`, name, companies: [], fields: START_FIELDS, formulas: [], notes: {}, clips: [], read: {} });

const cut = (text: string, length: number) => (text.length > length ? `${text.slice(0, length - 1)}…` : text);
/** What a page hands over, cut to what a notebook holds and dated on the reader's own calendar. */
export function newClip(d: Pick<Clip, "kind" | "title" | "detail" | "href" | "source">, now = new Date()): Clip {
  const savedOn = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  return { ...d, title: cut(d.title, NOTEBOOK_LIMITS.clipTitle), detail: cut(d.detail, NOTEBOOK_LIMITS.clipDetail), source: cut(d.source, 300), id: `c${now.getTime().toString(36)}`, savedOn, stance: "", note: "" };
}

/** A notebook with one more clip, newest first; the same view kept twice replaces the older reading of it. */
export function withClip(n: Notebook, clip: Clip): Notebook | null {
  const rest = n.clips.filter((c) => !(c.href === clip.href && c.detail === clip.detail));
  return rest.length >= NOTEBOOK_LIMITS.clips ? null : { ...n, clips: [clip, ...rest] };
}

// ---- Reading back what a browser or a link holds ---------------------------------------------------------------------

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const isText = (v: unknown, max: number): v is string => typeof v === "string" && v.length <= max;
const isField = (v: unknown): v is FieldId => FIELD_IDS.includes(v as FieldId);

/** This site's own pages and EDINET's documents: a link in a notebook someone sent can lead nowhere else. */
export const isClipHref = (v: unknown): v is string =>
  isText(v, NOTEBOOK_LIMITS.clipHref) && (/^\/(?![/\\])/.test(v) || v.startsWith("https://disclosure2dl.edinet-fsa.go.jp/"));

function parseClip(value: unknown): Clip | null {
  if (typeof value !== "object" || value === null) return null;
  const v = value as Partial<Record<keyof Clip, unknown>>;
  const L = NOTEBOOK_LIMITS;
  if (!isText(v.id, 40) || !ID.test(v.id) || (v.kind !== "view" && v.kind !== "quote") || !isText(v.title, L.clipTitle) || !isText(v.detail, L.clipDetail) || !isClipHref(v.href)) return null;
  return {
    id: v.id, kind: v.kind, title: v.title, detail: v.detail, href: v.href,
    source: isText(v.source, 300) ? v.source : "",
    savedOn: isText(v.savedOn, 10) && /^\d{4}-\d{2}-\d{2}$/.test(v.savedOn) ? v.savedOn : "",
    stance: v.stance === "for" || v.stance === "against" ? v.stance : "",
    note: isText(v.note, L.note) ? v.note : "",
  };
}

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
    clips: (Array.isArray(v.clips) ? v.clips : []).map(parseClip).filter((c): c is Clip => c !== null).slice(0, L.clips),
    read: Object.fromEntries(pairs(v.read).filter((e): e is [string, string] => ID.test(e[0]) && isText(e[1], 40))),
  };
}

export const parseNotebooks = (value: unknown): Notebook[] | null =>
  Array.isArray(value) ? value.map(parseNotebook).filter((n): n is Notebook => n !== null).slice(0, NOTEBOOK_LIMITS.held) : null;

/** The table in a link. The notes stay behind: a link is for others, and what the reader wrote is theirs to send. */
export const encodeNotebook = ({ name, companies, fields, formulas }: Pick<Notebook, "name" | "companies" | "fields" | "formulas">): string => `#n=${encodeURIComponent(JSON.stringify({ name, companies, fields, formulas }))}`;

/** The whole notebook, for a reader who chose to hand over what they wrote too. It goes after the #, which no server is sent. */
export const encodeWhole = ({ name, companies, fields, formulas, notes, clips }: Notebook): string => `#w=${encodeURIComponent(JSON.stringify({ name, companies, fields, formulas, notes, clips }))}`;

export function decodeNotebook(hash: string, id: string): Notebook | null {
  const whole = hash.startsWith("#w=");
  if (whole ? hash.length > 400_000 : !hash.startsWith("#n=") || hash.length > 12_000) return null;
  try {
    const data: unknown = JSON.parse(decodeURIComponent(hash.slice(3)));
    return typeof data === "object" && data !== null ? parseNotebook({ ...data, id, read: {}, ...(whole ? {} : { notes: {}, clips: [] }) }) : null;
  } catch {
    return null;
  }
}
