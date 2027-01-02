#!/usr/bin/env node
/**
 * Can a company's revenue growth be tied to an economic indicator with the years this site holds? Reads the
 * repository only and writes nothing; prints the tables of docs/analysis-system/statistical-models.md.
 *
 *   node --max-old-space-size=4096 scripts/research/sensitivity-study.mjs
 *
 * Every indicator is tried on every company, so some fits pass by luck. The same tests on shuffled years say how many.
 */
import fs from "node:fs";

const NEAR_CHANCE = ["japan-new-loan-rate", "japan-government-bond-10y", "japan-real-wages"];
const IDS = ["japan-import-energy-prices", "japan-private-consumption", "japan-real-gdp", "usd-jpy", "us-wti-crude-oil", "japan-cpi", "japan-machinery-orders", "japan-import-metal-prices", "us-real-gdp", ...NEAR_CHANCE];
const SHUFFLES = 3;
/** Two-sided 5% points of Student's t, by degrees of freedom. */
const T95 = { 5: 2.571, 6: 2.447, 7: 2.365, 8: 2.306, 9: 2.262, 10: 2.228, 11: 2.201, 12: 2.179, 13: 2.16, 14: 2.145 };

const read = (path) => JSON.parse(fs.readFileSync(path, "utf8"));
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;

const series = Object.fromEntries(IDS.map((id) => {
  const s = read(`src/data/indicators/${id}.json`);
  return [id, {
    needed: s.frequency === "quarterly" ? 4 : 12,
    // A rate is compared by difference: 0.1% to 0.2% is not "up 100%".
    difference: /％|%/.test(s.unit) || s.observations.some((o) => o.value <= 0),
    at: new Map(s.observations.map((o) => [o.date.slice(0, 7), o.value])),
  }];
}));

function yearAverage(s, month) {
  let [y, m] = month.split("-").map(Number);
  // A quarter that runs past the closing month is not in the year.
  if (s.needed === 4 && m % 3 !== 0) return null;
  const values = [];
  for (let i = 0; i < 12; i++) {
    const v = s.at.get(`${y}-${String(m).padStart(2, "0")}`);
    if (v !== undefined) values.push(v);
    if (--m === 0) { m = 12; y--; }
  }
  return values.length === s.needed ? mean(values) : null;
}

const known = new Map();
function change(id, month) {
  const key = `${id} ${month}`;
  if (!known.has(key)) {
    const now = yearAverage(series[id], month);
    const before = yearAverage(series[id], `${Number(month.slice(0, 4)) - 1}${month.slice(4)}`);
    known.set(key, now === null || before === null ? null : series[id].difference ? now - before : (now / before - 1) * 100);
  }
  return known.get(key);
}

/** Growth in revenue only between two full years on the same standard, line and scope. */
function growthYears(company) {
  const rows = [...company.financials].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
  return rows.slice(1).flatMap((b, i) => {
    const a = rows[i];
    const days = (Date.parse(b.periodEnd) - Date.parse(a.periodEnd)) / 86_400_000;
    const same = a.accountingStandard === b.accountingStandard && a.revenueLabel === b.revenueLabel && (a.revenueBasis ?? "") === (b.revenueBasis ?? "");
    return a.revenue > 0 && b.revenue > 0 && same && days > 350 && days < 380 ? [{ month: b.periodEnd.slice(0, 7), growth: (b.revenue / a.revenue - 1) * 100 }] : [];
  });
}

function fit(x, y) {
  const [mx, my] = [mean(x), mean(y)];
  let [sxy, sxx, syy] = [0, 0, 0];
  x.forEach((v, i) => { sxy += (v - mx) * (y[i] - my); sxx += (v - mx) ** 2; syy += (y[i] - my) ** 2; });
  return sxx && syy ? { slope: sxy / sxx, intercept: my - (sxy / sxx) * mx, r: sxy / Math.sqrt(sxx * syy), n: x.length } : null;
}
const clear = (f) => f !== null && Math.abs(f.r) * Math.sqrt((f.n - 2) / (1 - f.r ** 2)) > T95[f.n - 2];
const sameSign = (a, b) => a !== null && b !== null && Math.sign(a.slope) === Math.sign(b.slope);
const halves = (x, y) => { const k = Math.ceil(x.length / 2); return [fit(x.slice(0, k), y.slice(0, k)), fit(x.slice(k), y.slice(k))]; };

/** Each of the last four years guessed from the years before it: the mean miss with the indicator and without. */
function misses(x, y) {
  let [own, used, count] = [0, 0, 0];
  for (let t = Math.max(6, y.length - 4); t < y.length; t++) {
    const f = fit(x.slice(0, t), y.slice(0, t));
    if (!f) continue;
    own += Math.abs(y[t] - mean(y.slice(0, t)));
    used += Math.abs(y[t] - (f.intercept + f.slope * x[t]));
    count++;
  }
  return count ? { own: own / count, used: used / count } : null;
}

const without = (a, d) => a.filter((_, i) => i !== d);
function passes(x, y) {
  const whole = fit(x, y);
  if (!clear(whole)) return false;
  for (let d = 0; d < y.length; d++) {
    const rest = fit(without(x, d), without(y, d));
    if (!clear(rest) || !sameSign(rest, whole)) return false;
  }
  if (!sameSign(...halves(x, y))) return false;
  const m = misses(x, y);
  return m !== null && m.used < m.own;
}

// A fixed seed, so the table can be reproduced to the digit.
let seed = 7;
const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
function shuffled(values) {
  const a = [...values];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

const tally = Object.fromEntries(IDS.map((id) => [id, { n: 0, clear: 0, clearShuffled: 0, sign: 0, better: 0, own: 0, used: 0, tried: 0, passed: 0, passedShuffled: 0 }]));
let [long, longer, some] = [0, 0, 0];
for (const file of fs.readdirSync("src/data/companies").filter((f) => f.endsWith(".json"))) {
  const years = growthYears(read(`src/data/companies/${file}`));
  if (years.length < 8) continue;
  long++;
  if (years.length >= 10) longer++;
  const y = years.map((g) => g.growth);
  let any = false;
  for (const id of IDS) {
    const x = years.map((g) => change(id, g.month));
    if (x.includes(null)) continue;
    const t = tally[id];
    const m = misses(x, y);
    t.n++;
    if (clear(fit(x, y))) t.clear++;
    if (clear(fit(x, shuffled(y)))) t.clearShuffled++;
    if (sameSign(...halves(x, y))) t.sign++;
    if (m.used < m.own) t.better++;
    // One company that multiplied its revenue would otherwise decide the mean.
    t.own += Math.min(m.own, 100);
    t.used += Math.min(m.used, 100);
    if (years.length < 10) continue;
    t.tried++;
    if (passes(x, y)) { t.passed++; any ||= !NEAR_CHANCE.includes(id); }
    for (let i = 0; i < SHUFFLES; i++) if (passes(x, shuffled(y))) t.passedShuffled++;
  }
  if (any) some++;
}

const pct = (a, b) => Number(((a / b) * 100).toFixed(1));
console.log(`8年以上 ${long}社、10年以上 ${longer}社、採用する指標で1つ以上通った会社 ${some}社`);
console.table(Object.fromEntries(IDS.map((id) => {
  const t = tally[id];
  return [id, {
    "有意%": pct(t.clear, t.n), "並べ替え%": pct(t.clearShuffled, t.n), "同じ向き%": pct(t.sign, t.n), "平均より良い%": pct(t.better, t.n),
    "外れ(平均)": Number((t.own / t.n).toFixed(2)), "外れ(指標)": Number((t.used / t.n).toFixed(2)),
    "合格社数": t.passed, "合格%": pct(t.passed, t.tried), "偶然%": pct(t.passedShuffled, t.tried * SHUFFLES),
  }];
})));
const used = IDS.filter((id) => !NEAR_CHANCE.includes(id)).map((id) => tally[id]);
console.log(`採用する指標の合格 ${used.reduce((s, t) => s + t.passed, 0)}組、うち偶然の見込み ${Math.round(used.reduce((s, t) => s + t.passedShuffled / SHUFFLES, 0))}組`);
