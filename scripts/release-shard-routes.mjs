/**
 * Free the routes a generated Worker config is about to claim (JCE-079).
 *
 *   node scripts/release-shard-routes.mjs wrangler.generated.shard-1.jsonc
 *
 * Why: partition-static.mjs repacks the company prefixes whenever the released set grows, so a prefix can move
 * from one shard Worker to another. `wrangler deploy` refuses a route that belongs to another Worker — and by then
 * it has already uploaded the new slice, so the old routes point at a Worker without those pages (2026-11-23:
 * /companies/3*, d*, v*, w* answered 404 after 126 companies were released). Before each deploy, every route the
 * config lists that is attached to a different Worker is detached, so the deploy can take it over.
 *
 * Needs CLOUDFLARE_API_TOKEN (Workers Routes: Edit). The zone is the site's own.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const ZONE_ID = "5538b2faa1dda2ff503e0980b31ded37"; // kigyo-hyakka.com
const API = `https://api.cloudflare.com/client/v4/zones/${ZONE_ID}/workers/routes`;
const token = process.env.CLOUDFLARE_API_TOKEN;
const configPath = process.argv[2];
if (!token || !configPath) {
  console.error("release-shard-routes: CLOUDFLARE_API_TOKEN と設定ファイルのパスが必要です。");
  process.exit(1);
}

// The generated configs are JSON with whole-line // comments.
const config = JSON.parse(
  readFileSync(configPath, "utf8")
    .split("\n")
    .filter((line) => !/^\s*\/\//.test(line))
    .join("\n"),
);
const wanted = new Set((config.routes ?? []).map((r) => (typeof r === "string" ? r : r.pattern)));
if (wanted.size === 0) process.exit(0);

const call = async (url, init) => {
  const res = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } });
  const body = await res.json();
  if (!body.success) throw new Error(`${init?.method ?? "GET"} ${url}: ${JSON.stringify(body.errors)}`);
  return body.result;
};

// JCE-285: the deploy step failed 17 seconds in on 2026-12-13 (#262) after the static build had
// succeeded, and the job log is not readable without repository admin rights — only the check
// annotations are. So a failure here names itself as an annotation (the Cloudflare error codes,
// never the token), and success leaves a notice, which together tell the next failure apart:
// annotation from this script = the routes API (token or permissions); notice but a failed step
// = wrangler itself.
const annotate = (level, message) =>
  console.log(`::${level} title=release-shard-routes::${String(message).replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A")}`);

// JCE-286: JCE-285's annotations showed the routes API answering (63 routes, 0 released) while the
// deploy step still failed ~12 seconds in, so the failure is inside `wrangler deploy` itself, whose
// log stays unreadable without repository admin rights. Before the main slice deploys (it goes
// first), probe the same token against the APIs wrangler needs next — token validity, the account
// the workflow names, the Workers Scripts list, and the D1 database the main config binds — and
// leave each result as an annotation. A failed probe names the missing permission; every probe
// passing points at the assets upload or a binding wrangler validates locally. Probes never print
// the token or the account id, and a failed probe does not stop the deploy: wrangler's own result
// stays the verdict, the annotations only explain it.
const probe = async (label, url) => {
  try {
    const result = await call(url);
    annotate("notice", `前段確認 ${label}: OK`);
    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    annotate("error", `前段確認 ${label}: ${message.replaceAll(process.env.CLOUDFLARE_ACCOUNT_ID ?? "\0", "***")}`);
    return null;
  }
};

if ((config.routes ?? []).some((r) => typeof r === "object" && r.custom_domain)) {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  if (!accountId) {
    annotate("error", "前段確認 アカウント: CLOUDFLARE_ACCOUNT_ID が空です");
  } else {
    // The CI token is account-owned: /user/tokens/verify answers "Invalid API Token" for it
    // (measured 2026-12-13, #264) while every account API answers, so verify on the account side.
    await probe(
      "トークン検証",
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/tokens/verify`,
    );
    const accounts = await probe("アカウント一覧", "https://api.cloudflare.com/client/v4/accounts");
    if (accounts) {
      const match = accounts.some((a) => a.id === accountId);
      annotate(match ? "notice" : "error", `前段確認 アカウント照合: ${match ? "一致" : "トークンの届くアカウントに無い"}`);
    }
    const scripts = await probe(
      "Workers Scripts一覧",
      `https://api.cloudflare.com/client/v4/accounts/${accountId}/workers/scripts`,
    );
    if (scripts) {
      const names = scripts.map((s) => s.id).filter((id) => id.startsWith("nihonkigyohyakka"));
      annotate("notice", `前段確認 対象Worker: ${names.length}件（${names.join(", ")}）`);
    }
    for (const db of config.d1_databases ?? []) {
      await probe(
        `D1 ${db.database_name}`,
        `https://api.cloudflare.com/client/v4/accounts/${accountId}/d1/database/${db.database_id}`,
      );
    }
  }
}

try {
  const routes = await call(API);
  let released = 0;
  for (const route of routes) {
    if (wanted.has(route.pattern) && route.script && route.script !== config.name) {
      console.log(`release-shard-routes: ${route.pattern} を ${route.script} から外します（${config.name} が引き継ぎます）`);
      await call(`${API}/${route.id}`, { method: "DELETE" });
      released++;
    }
  }
  annotate("notice", `${config.name}: ルート${routes.length}件を確認し、${released}件を外しました`);
} catch (error) {
  annotate("error", `${config.name}: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}

// JCE-287: the workflow's own `wrangler deploy` is the step that fails (~15 seconds in, #262–#264),
// and its log is unreadable without repository admin rights. The workflow file itself cannot be
// pushed through the GitHub connector (no workflows permission), so until the operator replaces
// the deploy step with scripts/deploy-slices.mjs, this script — which the workflow already calls
// immediately before wrangler — runs the same deploy itself, captured, and replays the error tail
// as an annotation. The workflow then repeats the identical deploy; a second identical deploy is
// a no-op upload, so the repetition costs minutes, not correctness. deploy-slices.mjs sets
// JCE_SKIP_RELEASE_DEPLOY=1 when it calls this script, because it runs wrangler itself.
//
// JCE-301: those minutes are no longer affordable. On 2026-12-17 the deploy hit the workflow's
// 60-minute limit after main + c1–c3, so c4/c5 never deployed; prefixes the repack had moved
// between shards (d*, p*, so*, … — 328 companies including sony-group) lost their routes when
// the old shard deployed without them and answered 404. The captured interim deploy now runs
// for the main slice only (it surfaces token/binding failures first, before any shard moves);
// shards deploy once, in the workflow step, halving the shard deploy time so every slice fits
// inside the limit. Shard-specific failures lose the annotation tail until the workflow step
// is replaced with deploy-slices.mjs, which captures every slice.
const isMainSlice = (config.routes ?? []).some((r) => typeof r === "object" && r.custom_domain);
if (process.env.JCE_SKIP_RELEASE_DEPLOY !== "1" && isMainSlice) {
  const deploy = spawnSync("npx", ["-y", "wrangler@4", "deploy", "--config", configPath], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  process.stdout.write(deploy.stdout ?? "");
  process.stderr.write(deploy.stderr ?? "");
  if (deploy.status !== 0) {
    const redact = (text) =>
      [process.env.CLOUDFLARE_API_TOKEN, process.env.CLOUDFLARE_ACCOUNT_ID]
        .filter(Boolean)
        .reduce((acc, secret) => acc.replaceAll(secret, "***"), text);
    const tail = redact(`${deploy.stdout ?? ""}\n${deploy.stderr ?? ""}`)
      .split("\n")
      .filter((line) => line.trim() !== "")
      .slice(-25)
      .join("\n");
    annotate("error", `${config.name}: wrangler deploy が終了コード${deploy.status}で失敗\n${tail}`);
    process.exit(deploy.status ?? 1);
  }
  annotate("notice", `${config.name}: wrangler deploy 完了（ワークフロー側の同一デプロイが続きます）`);

  // JCE-302: JCE-301 alone was not enough — measured 2026-12-17, each shard deploy still takes
  // ~6–7 minutes (the upload itself, not the repetition), so build (~35 min) + main + five
  // serial shards still exceeded the 60-minute limit and c5 never deployed (p*, z*, sk* …,
  // 141 companies stayed 404). Deploy every shard in parallel here, right after main: the
  // routes and pages are then correct even if the workflow's serial repetition later hits
  // the limit, because redeploying the same slice of the same build drops no route.
  const shardConfigs = [];
  for (let k = 1; ; k++) {
    const shardConfig = `wrangler.generated.shard-${k}.jsonc`;
    if (!existsSync(shardConfig)) break;
    shardConfigs.push(shardConfig);
  }
  const readConfig = (path) =>
    JSON.parse(
      readFileSync(path, "utf8")
        .split("\n")
        .filter((line) => !/^\s*\/\//.test(line))
        .join("\n"),
    );
  // Free every route the shards are about to claim before any of them deploys.
  const shardWanted = new Map();
  for (const shardConfig of shardConfigs) {
    const shard = readConfig(shardConfig);
    for (const r of shard.routes ?? []) shardWanted.set(typeof r === "string" ? r : r.pattern, shard.name);
  }
  const routes = await call(API);
  for (const route of routes) {
    const owner = shardWanted.get(route.pattern);
    if (owner && route.script && route.script !== owner) {
      console.log(`release-shard-routes: ${route.pattern} を ${route.script} から外します（${owner} が引き継ぎます）`);
      await call(`${API}/${route.id}`, { method: "DELETE" });
    }
  }
  const results = await Promise.all(
    shardConfigs.map(
      (shardConfig) =>
        new Promise((resolve) => {
          const child = spawn("npx", ["-y", "wrangler@4", "deploy", "--config", shardConfig], {
            encoding: "utf8",
          });
          let out = "";
          child.stdout.on("data", (d) => (out += d));
          child.stderr.on("data", (d) => (out += d));
          child.on("close", (status) => resolve({ shardConfig, status: status ?? 1, out }));
        }),
    ),
  );
  let failed = false;
  for (const { shardConfig, status, out } of results) {
    process.stdout.write(out);
    if (status !== 0) {
      failed = true;
      const tail = out
        .split("\n")
        .filter((line) => line.trim() !== "")
        .slice(-25)
        .join("\n");
      annotate("error", `${shardConfig}: wrangler deploy が終了コード${status}で失敗\n${tail}`);
    } else {
      annotate("notice", `${shardConfig}: 並行デプロイ完了`);
    }
  }
  if (failed) process.exit(1);
}
