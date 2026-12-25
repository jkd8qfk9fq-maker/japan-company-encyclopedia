/**
 * A chart as a picture a reader can put in an article, a slide or a post (JCE-398). It is drawn in the browser as SVG
 * from the figures on the screen, so nothing is sent anywhere, and the title, the period, who is in it, the source and
 * the page's address are inside the picture: they travel with it wherever it is pasted.
 * No imports: a pure function of its input, the same input always giving the same picture.
 */
export type FigureSize = "square" | "portrait" | "story" | "wide";
/** `rows`: how many bars stay readable at that size. */
export const FIGURE_SIZES: Record<FigureSize, { width: number; height: number; rows: number; ja: string; en: string }> = {
  square: { width: 1080, height: 1080, rows: 8, ja: "正方形（1:1）", en: "Square (1:1)" },
  portrait: { width: 1080, height: 1350, rows: 10, ja: "縦長（4:5）", en: "Portrait (4:5)" },
  story: { width: 1080, height: 1920, rows: 15, ja: "縦動画（9:16）", en: "Vertical (9:16)" },
  wide: { width: 1920, height: 1080, rows: 8, ja: "横長（16:9）", en: "Wide (16:9)" },
};

export type FigureBar = { label: string; note?: string; value: number | null; text: string };
export type FigureLine = { name: string; unit: string; points: { date: string; value: number }[] };
export type FigureSpec = {
  title: string;
  /** The period, the conditions and who is counted. */
  subtitle: string;
  bars?: FigureBar[];
  /** Each line has its own panel and scale: two scales on one axis would invent a relation. */
  lines?: FigureLine[];
  /** What a reader must know not to misread it, the source, the address. */
  notes: string[];
  site: string;
};

const INK = "#2e1f0f";
const MUTED = "#6b5844";
const RULE = "#e6d9c3";
const PAPER = "#faf6ec";
const NEGATIVE = "#a8442f";
const FONT = "'Hiragino Sans','Hiragino Kaku Gothic ProN','Noto Sans JP','Yu Gothic',Meiryo,sans-serif";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
/** In ems: a full-width character is one, a Latin one a little over half (measured wide, so text never runs out). */
export const widthOf = (s: string) => [...s].reduce((sum, c) => sum + (c.codePointAt(0)! < 0x2e80 ? 0.62 : 1), 0);

/** Breaks at a space or, in Japanese, anywhere but before a mark that must not begin a line. */
export function wrap(text: string, ems: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.match(/[\u0021-\u2e7f]+ ?|\s|[^\u0021-\u2e7f\s][、。）」』・，．％]*/g) ?? []) {
    if (line !== "" && widthOf((line + word).trimEnd()) > ems) {
      lines.push(line.trimEnd());
      line = "";
    }
    // One word longer than the line (an address) is cut.
    for (const c of widthOf(word) > ems ? [...word] : [word]) {
      if (widthOf(line + c) > ems && line !== "") {
        lines.push(line);
        line = "";
      }
      line += c;
    }
  }
  if (line.trim() !== "") lines.push(line.trimEnd());
  return lines;
}

const at = (x: number, y: number, size: number, body: string, more = "") => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${size}" ${more}>${esc(body)}</text>`;

/** The bars that are drawn: companies without the figure are never drawn as zero. */
export const drawnBars = (bars: FigureBar[], size: FigureSize) => bars.filter((b): b is FigureBar & { value: number } => b.value !== null).slice(0, FIGURE_SIZES[size].rows);

export function figureSvg(spec: FigureSpec, size: FigureSize): string {
  const { width: W, height: H } = FIGURE_SIZES[size];
  const M = size === "wide" ? 96 : 72;
  const inner = W - M * 2;
  const out: string[] = [];
  const titleSize = 52;
  let y = M + titleSize;
  for (const line of wrap(spec.title, inner / titleSize)) {
    out.push(at(M, y, titleSize, line, `font-weight="700" fill="${INK}"`));
    y += titleSize * 1.3;
  }
  y -= 14;
  for (const line of wrap(spec.subtitle, inner / 28)) {
    out.push(at(M, y, 28, line, `fill="${MUTED}"`));
    y += 40;
  }
  const notes = [...spec.notes.flatMap((n) => wrap(n, inner / 23)), spec.site];
  const notesTop = H - M - (notes.length - 1) * 33;
  notes.forEach((n, i) => out.push(at(M, notesTop + i * 33, 23, n, `fill="${i === notes.length - 1 ? INK : MUTED}"${i === notes.length - 1 ? ' font-weight="700"' : ""}`)));
  const top = y + 6;
  const bottom = notesTop - 52;
  out.push(`<line x1="${M}" x2="${W - M}" y1="${bottom + 8}" y2="${bottom + 8}" stroke="${RULE}" stroke-width="2"/>`);

  if (spec.bars) {
    const bars = drawnBars(spec.bars, size);
    const step = Math.min(150, (bottom - top) / Math.max(1, bars.length));
    const values = bars.map((b) => b.value);
    const [low, high] = [Math.min(0, ...values), Math.max(0, ...values)];
    const x = (v: number) => M + ((v - low) / (high - low || 1)) * inner;
    const text = Math.min(30, step * 0.34);
    bars.forEach((b, i) => {
      const base = top + i * step + text + 4;
      const room = inner / text - widthOf(b.text) - 1.5;
      const full = b.note ? `${b.label}（${b.note}）` : b.label;
      const name = widthOf(full) <= room ? full : widthOf(b.label) <= room ? b.label : `${wrap(b.label, room - 1)[0]}…`;
      out.push(at(M, base, text, name, `fill="${INK}"`));
      out.push(at(W - M, base, text, b.text, `text-anchor="end" font-weight="700" fill="${INK}"`));
      const [from, to] = [Math.min(x(0), x(b.value)), Math.max(x(0), x(b.value))];
      out.push(`<rect x="${from.toFixed(1)}" y="${(base + text * 0.4).toFixed(1)}" width="${Math.max(2, to - from).toFixed(1)}" height="${Math.min(22, step * 0.24).toFixed(1)}" rx="4" fill="${b.value < 0 ? NEGATIVE : INK}"/>`);
    });
    // With only negatives zero is the right edge, where the line would touch the figures.
    if (low < 0 && high > 0) out.push(`<line x1="${x(0).toFixed(1)}" x2="${x(0).toFixed(1)}" y1="${top.toFixed(1)}" y2="${(top + step * bars.length).toFixed(1)}" stroke="${MUTED}" stroke-width="2"/>`);
  }

  if (spec.lines) {
    const all = [...new Set(spec.lines.flatMap((l) => l.points.map((p) => p.date)))].sort();
    const time = (d: string) => Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7));
    const [first, last] = [time(all[0] ?? "2000-01"), time(all.at(-1) ?? "2000-02")];
    const left = M + 130;
    const x = (d: string) => left + ((time(d) - first) / (last - first || 1)) * (W - M - left);
    const panel = (bottom - top) / spec.lines.length;
    // The usual step between two points; a longer one means the publisher skipped a period, and the line breaks there.
    const gaps = all.slice(1).map((d, i) => time(d) - time(all[i]!));
    const usual = Math.min(...gaps, 12);
    spec.lines.forEach((l, n) => {
      const head = top + n * panel + 32;
      out.push(at(M, head, 28, `${l.name}（${l.unit}）`, `font-weight="700" fill="${INK}"`));
      const [pt, pb] = [head + 26, top + (n + 1) * panel - 48];
      const values = l.points.map((p) => p.value);
      const [low, high] = [Math.min(...values), Math.max(...values)];
      const py = (v: number) => pt + (1 - (v - low) / (high - low || 1)) * (pb - pt);
      for (const v of [low, (low + high) / 2, high]) {
        out.push(`<line x1="${left}" x2="${W - M}" y1="${py(v).toFixed(1)}" y2="${py(v).toFixed(1)}" stroke="${RULE}" stroke-width="2"/>`);
        out.push(at(left - 12, py(v) + 8, 22, v.toLocaleString("ja-JP", { maximumFractionDigits: Math.abs(v) >= 1000 ? 0 : 1 }), `text-anchor="end" fill="${MUTED}"`));
      }
      if (low < 0 && high > 0) out.push(`<line x1="${left}" x2="${W - M}" y1="${py(0).toFixed(1)}" y2="${py(0).toFixed(1)}" stroke="${MUTED}" stroke-width="2"/>`);
      const years = [...new Set(all.map((d) => Number(d.slice(0, 4))))].filter((y4) => time(`${y4}-01`) >= first);
      const every = Math.max(1, Math.ceil(years.length / 6));
      years.filter((_, i) => i % every === 0).forEach((y4) => out.push(at(x(`${y4}-01`), pb + 34, 22, String(y4), `text-anchor="middle" fill="${MUTED}"`)));
      const path = l.points.map((p, i) => `${i > 0 && time(p.date) - time(l.points[i - 1]!.date) <= usual ? "L" : "M"}${x(p.date).toFixed(1)},${py(p.value).toFixed(1)}`).join("");
      out.push(`<path d="${path}" fill="none" stroke="${INK}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>`);
    });
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${FONT}"><title>${esc(spec.title)}</title><desc>${esc([spec.subtitle, ...notes].join(" "))}</desc><rect width="${W}" height="${H}" fill="${PAPER}"/>${out.join("")}</svg>`;
}
