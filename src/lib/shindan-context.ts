/**
 * The diagnosis result carried into the encyclopedia (JCE-278): the reader's type and four axis
 * shares, arriving only in the address fragment —
 * `#from=shindan&type=CMFG&axes=68,61,55,72` — exactly as the diagnosis site writes it
 * (its CTS-056 context fragment). A fragment is never sent to a server, so the answers stay in
 * this browser; the page reads it, keeps it in sessionStorage for the visit (so the report can
 * show the same reading), and clears it from the address so a shared link carries nothing.
 *
 * Validation mirrors the diagnosis side's parseContextFragment: anything malformed, and any
 * type whose letters contradict the axis shares' signs, is refused whole — never guessed at,
 * never partially shown. Axis shares are the share toward the positive pole (C/M/F/G), 50 the
 * middle; the positive letter is taken at 50 and above, as the diagnosis code does.
 */

export type ShindanAxis = {
  /** Axis name as the diagnosis names it. */
  name: string;
  positive: { letter: string; name: string };
  negative: { letter: string; name: string };
};

/** The four axes in fragment order, with the diagnosis site's own pole names. */
export const SHINDAN_AXES: readonly ShindanAxis[] = [
  { name: "動き方", positive: { letter: "C", name: "挑戦" }, negative: { letter: "S", name: "安定" } },
  { name: "価値の生み方", positive: { letter: "M", name: "つくる" }, negative: { letter: "L", name: "つなぐ" } },
  { name: "届ける相手", positive: { letter: "F", name: "表舞台" }, negative: { letter: "B", name: "縁の下" } },
  { name: "活躍の舞台", positive: { letter: "G", name: "世界" }, negative: { letter: "R", name: "地域" } },
];

export type ShindanContext = {
  /** The four-letter type code, e.g. "CMFG". */
  type: string;
  /** Share toward each axis's positive pole, percent, in SHINDAN_AXES order. */
  axes: [number, number, number, number];
};

/**
 * Parses a fragment of the form above; null for anything malformed or self-contradictory.
 * Accepts the fragment with or without its leading "#".
 */
export function parseShindanFragment(fragment: string): ShindanContext | null {
  const params = new URLSearchParams(fragment.replace(/^#/, ""));
  if (params.get("from") !== "shindan") return null;
  const type = params.get("type") ?? "";
  const rawAxes = params.get("axes");
  if (type.length !== SHINDAN_AXES.length || rawAxes === null) return null;
  const parts = rawAxes.split(",");
  if (parts.length !== SHINDAN_AXES.length) return null;
  const axes: number[] = [];
  for (let i = 0; i < SHINDAN_AXES.length; i++) {
    const axis = SHINDAN_AXES[i]!;
    const letter = type[i]!;
    if (letter !== axis.positive.letter && letter !== axis.negative.letter) return null;
    // Digits only: Number("") is 0 and Number(" 68") is 68, and neither is a share the
    // diagnosis wrote — the same strictness the sign check below applies to the value.
    if (!/^\d{1,3}$/.test(parts[i]!)) return null;
    const value = Number(parts[i]);
    if (value > 100) return null;
    // The letter and the share must agree: the positive pole is taken at 50 and above.
    if ((value >= 50) !== (letter === axis.positive.letter)) return null;
    axes.push(value);
  }
  return { type, axes: axes as [number, number, number, number] };
}

/** One axis read both ways: 挑戦68%・安定32%, the reader's own answers read back. */
export type ShindanAxisShare = {
  axisName: string;
  /** The pole the type letter names, with its share. */
  leaning: { letter: string; name: string; percent: number };
  other: { letter: string; name: string; percent: number };
};

export function shindanAxisShares(context: ShindanContext): ShindanAxisShare[] {
  return SHINDAN_AXES.map((axis, i) => {
    const positive = context.axes[i]!;
    const positiveSide = { letter: axis.positive.letter, name: axis.positive.name, percent: positive };
    const negativeSide = { letter: axis.negative.letter, name: axis.negative.name, percent: 100 - positive };
    return positive >= 50
      ? { axisName: axis.name, leaning: positiveSide, other: negativeSide }
      : { axisName: axis.name, leaning: negativeSide, other: positiveSide };
  });
}

/**
 * Which skill perspectives the reader's axes point at first (JCE-278): 世界に寄る人は語学の観点
 * （海外売上高比率）, つくるに寄る人はIT・工学の観点（研究開発費率）. A mark on the reader's
 * side only — it says nothing about the company, and no perspective is hidden by it.
 */
export function shindanFocusKeys(context: ShindanContext): ReadonlySet<string> {
  const keys = new Set<string>();
  if (context.axes[1] >= 50) keys.add("rd-ratio");
  if (context.axes[3] >= 50) keys.add("overseas-sales-ratio");
  return keys;
}

/** sessionStorage key (kebab-case, invariant 6): the visit's context, this tab only. */
export const SHINDAN_CONTEXT_KEY = "shindan-context";

/** The stored form is the fragment itself, re-validated on every read like any untrusted state. */
export function serializeShindanContext(context: ShindanContext): string {
  return `#from=shindan&type=${context.type}&axes=${context.axes.join(",")}`;
}

export function parseStoredShindanContext(raw: string | null): ShindanContext | null {
  return raw === null ? null : parseShindanFragment(raw);
}
