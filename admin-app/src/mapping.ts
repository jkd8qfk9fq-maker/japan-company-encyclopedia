import { saveInputErrors } from "../../src/lib/content/content-edit";
import { buildMappingSave, linksOf, MAPPING_FILE, previewMapping, type MappingChange } from "../../src/lib/content/mapping-edit";
import { filingTopics, topicShareOf, topicStands } from "../../src/lib/filing-topics";
import { INDUSTRY_LABELS } from "../../src/lib/industry-labels";
import { INDUSTRY_IDS, type IndustryId } from "../../src/types/company";
import type { IndicatorBasis, IndustryIndicatorLink, IndustryIndicators } from "../../src/types/indicator";
import type { GitHub } from "./github";
import { errorList, esc, type PageOptions } from "./html";
import { loadIndicatorStatus } from "./indicators";

/**
 * 業界と経済指標の対応 (JCE-474): one industry's links, edited as a form. A save is a pull request with the mapping and its
 * Revision, like every other edit here. The register of series is shown and not edited: what a series points to has to
 * change together with the fetch that reads it, and the repository's tests hold the two against each other.
 */

type Series = { provider: string; seriesId: string; seasonallyAdjusted: boolean | null; baseYear: number | null };
type Result = { title: string; body: string; status?: number; crumbs: PageOptions["crumbs"] };
type Names = (id: string) => string;

const PROVIDER: Record<string, string> = { boj: "日本銀行", "e-stat": "e-Stat", "cabinet-office": "内閣府", meti: "経済産業省", fred: "FRED" };
const CHANGE: Record<MappingChange["kind"], string> = { added: "追加", removed: "削除", changed: "変更" };
const CATALOG_FILE = "src/data/indicators/catalog.json";

const basisKey = (b: IndicatorBasis) => (b.kind === "filing-risk" ? `topic:${b.topic}` : b.kind === "public-statistic" ? `stat:${b.covers}` : "editorial");
function basisOf(key: string): IndicatorBasis {
  if (key.startsWith("topic:")) return { kind: "filing-risk", topic: key.slice(6) };
  if (key.startsWith("stat:")) return { kind: "public-statistic", covers: key.slice(5) };
  return { kind: "editorial" };
}

/** In words, with the count the public page would show; a link that lost its ground says so. */
function basisText(link: IndustryIndicatorLink): string {
  const b = link.basis;
  if (b.kind === "editorial") return "編集部の選択";
  if (b.kind === "public-statistic") return `公的統計の区分：${esc(b.covers)}`;
  const share = topicShareOf(b.topic, link.industryId);
  return share ? `有報に「${esc(share.term)}」 ${share.mentions}/${share.companies}社${topicStands(share) ? "" : ' <span class="pill warn">根拠が足りず非表示</span>'}` : '<span class="pill warn">根拠がなく非表示</span>';
}

function options(list: [string, string][], chosen: string): string {
  return list.map(([value, label]) => `<option value="${esc(value)}"${value === chosen ? " selected" : ""}>${esc(label)}</option>`).join("");
}

function form(industryId: IndustryId, mapping: IndustryIndicators, rows: IndustryIndicatorLink[], base: string, catalog: Record<string, Series>, name: Names, text: { summary: string; reason: string }): string {
  const covers = [...new Set(mapping.links.flatMap((l) => (l.basis.kind === "public-statistic" ? [l.basis.covers] : [])))].sort();
  const bases: [string, string][] = [
    ["editorial", "編集部の選択"],
    ...filingTopics.topics.map((t): [string, string] => {
      const share = topicShareOf(t.id, industryId);
      return [`topic:${t.id}`, `有報に「${t.term}」と書く会社（${share?.mentions ?? 0}/${share?.companies ?? 0}社）`];
    }),
    ...covers.map((c): [string, string] => [`stat:${c}`, `公的統計の区分：${c}`]),
  ];
  const ids: [string, string][] = Object.keys(catalog).sort((a, b) => name(a).localeCompare(name(b), "ja")).map((id) => [id, name(id)]);
  const row = (link: IndustryIndicatorLink | null, i: number) => `<fieldset class="panel" style="margin:0 0 12px;min-width:0"><legend>${link ? esc(name(link.indicatorId)) : "指標を追加する"}</legend>
<label for="i${i}">指標</label><select id="i${i}" name="i${i}" style="width:100%">${options([["", "（選ばない）"], ...ids], link?.indicatorId ?? "")}</select>
<label for="b${i}">対応の根拠</label><select id="b${i}" name="b${i}" style="width:100%">${options(bases, link ? basisKey(link.basis) : "editorial")}</select>
<label for="n${i}">説明（「…を並べて表示する」で終わる1文）</label><input type="text" id="n${i}" name="n${i}" maxlength="80" list="notes" value="${esc(link?.note)}">
<label for="e${i}">説明の英語（新しい説明のときだけ）</label><input type="text" id="e${i}" name="e${i}" maxlength="200" value="${esc(link?.noteEn)}">
${link ? `<label class="row"><input type="checkbox" name="d${i}" value="1"> この対応を外す</label>` : ""}</fieldset>`;
  return `<form method="post" action="/mapping/${industryId}"><input type="hidden" name="base" value="${esc(base)}"><input type="hidden" name="rows" value="${rows.length + 1}">
<datalist id="notes">${[...new Set(mapping.links.map((l) => l.note))].sort().map((n) => `<option value="${esc(n)}"></option>`).join("")}</datalist>
${[...rows, null].map(row).join("")}
<label for="summary">変更の要約（120文字まで）</label><input type="text" id="summary" name="summary" maxlength="120" value="${esc(text.summary)}">
<label for="reason">理由と根拠</label><textarea id="reason" name="reason" style="min-height:6em">${esc(text.reason)}</textarea>
<div class="row" style="margin-top:12px"><button type="submit" name="action" value="preview" class="ghost">確認する</button><button type="submit" name="action" value="save">プルリクエストを作る</button></div>
<p class="muted">「確認する」で検査と変更点を表示します。プルリクエストは、テストが通って承認されるまで公開されません。</p></form>`;
}

function readRows(form: FormData, industryId: IndustryId): IndustryIndicatorLink[] {
  const count = Math.min(Number(form.get("rows")) || 0, 40);
  const value = (key: string) => String(form.get(key) ?? "").trim();
  return Array.from({ length: count }, (_, i) => i).flatMap((i) => {
    if (!value(`i${i}`) || value(`d${i}`) === "1") return [];
    return [{ industryId, indicatorId: value(`i${i}`), note: value(`n${i}`), ...(value(`e${i}`) && { noteEn: value(`e${i}`) }), basis: basisOf(value(`b${i}`)) }];
  });
}

function overview(mapping: IndustryIndicators, catalog: Record<string, Series>, name: Names): string {
  const rows = INDUSTRY_IDS.map((id) => ({ id, links: linksOf(mapping, id) })).sort((a, b) => b.links.length - a.links.length);
  const used = new Map<string, number>();
  for (const l of mapping.links) used.set(l.indicatorId, (used.get(l.indicatorId) ?? 0) + 1);
  return `<h1>業界と指標の対応</h1><p class="muted">企業ページと業界ページに並べる経済指標です。業界を選んで直します。</p>
<section class="panel"><h2>業界（${rows.length}）</h2><div class="tw"><table><thead><tr><th>業界</th><th class="num">指標</th><th>対応している指標</th></tr></thead><tbody>${rows
    .map((r) => `<tr><td><a href="/mapping/${r.id}">${esc(INDUSTRY_LABELS[r.id].name)}</a></td><td class="num">${r.links.length}</td><td class="muted">${r.links.map((l) => esc(name(l.indicatorId))).join("、") || "なし"}</td></tr>`)
    .join("")}</tbody></table></div></section>
<section class="panel" style="margin-top:14px"><h2>系列の台帳（${Object.keys(catalog).length}系列）</h2><p class="muted">ここでは見るだけです。系列の番号や基準年は、取得の処理とテストを一緒に直す必要があるためです。</p><div class="tw"><table style="min-width:720px"><thead><tr><th>指標</th><th>提供元</th><th>系列の番号</th><th>季節調整</th><th class="num">基準年</th><th class="num">使う業界</th></tr></thead><tbody>${Object.entries(catalog)
    .map(([id, s]) => `<tr><td>${esc(name(id))}<br><code>${esc(id)}</code></td><td>${esc(PROVIDER[s.provider] ?? s.provider)}</td><td style="overflow-wrap:anywhere"><code>${esc(s.seriesId)}</code></td><td>${s.seasonallyAdjusted === null ? "提供元に記載なし" : s.seasonallyAdjusted ? "あり" : "なし"}</td><td class="num">${s.baseYear ?? "—"}</td><td class="num">${used.get(id) ?? 0}</td></tr>`)
    .join("")}</tbody></table></div></section>`;
}

export async function handleMapping(request: Request, github: Pick<GitHub, "file" | "json" | "propose">, industry: string | null, who: { user: string; canEdit: boolean }): Promise<Result> {
  const [file, catalog, status] = await Promise.all([github.file(MAPPING_FILE), github.json<Record<string, Series>>(CATALOG_FILE), loadIndicatorStatus(github).catch(() => null)]);
  const root: Result = { title: "業界と指標の対応", body: "", crumbs: [["業界と指標の対応"]] };
  if (!file || !catalog) return { ...root, status: 502, body: errorList(["対応表か系列の台帳を GitHub から読めませんでした。"]) };
  const mapping = JSON.parse(file.text) as IndustryIndicators;
  const name: Names = (id) => status?.series[id]?.name ?? id;
  if (industry === null) return { ...root, body: overview(mapping, catalog, name) };

  const industryId = INDUSTRY_IDS.find((id) => id === industry);
  if (!industryId) return { ...root, status: 404, body: "<p>その業界はありません。</p>" };
  const label = INDUSTRY_LABELS[industryId].name;
  const here: Result = { title: `${label}の指標`, body: "", crumbs: [["業界と指標の対応", "/mapping"], [label]] };
  const links = linksOf(mapping, industryId);
  const heading = `<h1>${esc(label)}の指標</h1>`;
  const current = `<section class="panel" style="margin-bottom:14px"><h2>いまの対応（${links.length}）</h2>${links.length ? `<div class="tw"><table><thead><tr><th>指標</th><th>根拠</th><th>説明</th></tr></thead><tbody>${links.map((l) => `<tr><td>${esc(name(l.indicatorId))}</td><td>${basisText(l)}</td><td>${esc(l.note)}</td></tr>`).join("")}</tbody></table></div>` : `<p class="muted">対応している指標はありません。</p>`}</section>`;
  const edit = (rows: IndustryIndicatorLink[], base: string, text = { summary: "", reason: "" }) => form(industryId, mapping, rows, base, catalog, name, text);

  if (request.method !== "POST") return { ...here, body: `${heading}${current}${who.canEdit ? edit(links, file.sha) : ""}` };

  const data = await request.formData();
  const text = { summary: String(data.get("summary") ?? "").trim(), reason: String(data.get("reason") ?? "").trim() };
  const base = String(data.get("base") ?? "");
  const draft = readRows(data, industryId);
  const refused = (errors: string[], note = ""): Result => ({ ...here, status: 422, body: `${heading}${errorList(errors)}${note}${edit(draft, base, text)}` });
  if (base !== file.sha) return refused(["編集を始めた後に、対応表が main で変更されました。ページを開き直して、最新の内容から編集してください。"]);

  const preview = previewMapping(mapping, industryId, draft, new Set(Object.keys(catalog)));
  if (!preview.ok) return refused(preview.errors);
  const list = preview.changes.map((c) => `${CHANGE[c.kind]}：${name(c.indicatorId)}`);
  const changes = `<div class="card"><h2 style="margin-top:0">変更点（${list.length}）</h2><ul>${list.map((c) => `<li>${esc(c)}</li>`).join("")}</ul></div>`;
  if (data.get("action") !== "save") return { ...here, body: `${heading}<div class="card ok">検査を通りました。</div>${changes}${edit(draft, base, text)}` };

  const missing = saveInputErrors({ removedSources: [] }, text.summary, text.reason, true);
  if (missing.length) return refused(missing, changes);
  const saved = buildMappingSave({ industryId, current: mapping, mapping: preview.mapping, summary: text.summary, reason: text.reason, now: new Date() });
  const pr = await github.propose({
    branch: `admin/${saved.revisionId}`,
    message: `業界「${label}」の経済指標：${text.summary}\n\n${text.reason}\n\n管理画面から作成（${who.user.replace(/@.*/, "@…")}）。Revision ${saved.revisionId}`,
    title: `業界「${label}」の経済指標：${text.summary}`,
    body: `## 変更の要約\n${text.summary}\n\n## 理由と根拠\n${text.reason}\n\n## 変わる対応\n${list.map((c) => `- ${c}`).join("\n")}\n\n変更記録: \`src/data/revisions/${saved.revisionId}.json\`\n\n管理画面（admin.kigyo-hyakka.com）から作成。テストが通ったらマージしてください。`,
    files: saved.files,
  });
  return { ...here, title: "作成しました", body: `<h1>プルリクエストを作りました</h1><div class="card ok"><a href="/approvals/${pr.number}">#${pr.number}</a> のテストが通ったら、承認管理でマージしてください。マージするまで公開されません。</div><p><a href="/mapping">対応表へ戻る</a></p>` };
}
