/**
 * Deploy every Worker slice from one static build (JCE-079): main first, then the shards in parallel.
 *
 *   node scripts/deploy-slices.mjs
 *
 * Reads .deploy-manifest.json (partition-static.mjs writes it: the shards, then main last). Main
 * deploys first — its routes freed by release-shard-routes.mjs, then `wrangler deploy` — because
 * once it serves both builds' chunks, every page, old shard or new, finds its scripts, and a token
 * or binding failure surfaces there before any shard moves. Then every shard's routes are freed
 * (a repack can move a prefix between shards), all before any shard deploys, and the shards deploy
 * in parallel.
 *
 * JCE-287: the job log is not readable without repository admin rights — only the check
 * annotations are. So every wrangler failure replays the tail of its output as an annotation (the
 * token and account id redacted), which names the actual Cloudflare error.
 *
 * JCE-302/306: one shard deploy takes ~6–7 minutes, so build + main + five serial shards passed the
 * workflow's 60-minute limit on 2026-12-17 and the last shard never deployed (141 companies lost
 * their routes). The parallel shard deploy, first written as an interim step inside
 * release-shard-routes.mjs, is now the permanent form: the workflow calls this script, and this
 * script sets JCE_SKIP_RELEASE_DEPLOY=1 so the release script's interim deploy stays off.
 */
import { spawn, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const manifest = JSON.parse(readFileSync(".deploy-manifest.json", "utf8"));
const annotate = (level, message) =>
  console.log(
    `::${level} title=deploy-slices::${String(message).replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A")}`,
  );
const redact = (text) =>
  [process.env.CLOUDFLARE_API_TOKEN, process.env.CLOUDFLARE_ACCOUNT_ID]
    .filter(Boolean)
    .reduce((acc, secret) => acc.replaceAll(secret, "***"), text);
const tailOf = (out) =>
  redact(out)
    .split("\n")
    .filter((line) => line.trim() !== "")
    .slice(-25)
    .join("\n");
// This script runs wrangler itself; the release script's interim deploy (JCE-287/302) stays off.
const releaseEnv = { ...process.env, JCE_SKIP_RELEASE_DEPLOY: "1" };
const release = (config) =>
  spawnSync("node", ["scripts/release-shard-routes.mjs", config], { stdio: "inherit", env: releaseEnv }).status;
const wranglerArgs = (config) => ["-y", "wrangler@4", "deploy", "--config", config];

const main = manifest[manifest.length - 1];
const shards = manifest.slice(0, -1);

console.log(`== Deploying ${main.name} with ${main.config}`);
const mainRelease = release(main.config);
if (mainRelease !== 0) process.exit(mainRelease ?? 1);
const deploy = spawnSync("npx", wranglerArgs(main.config), { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
process.stdout.write(deploy.stdout ?? "");
process.stderr.write(deploy.stderr ?? "");
if (deploy.status !== 0) {
  annotate(
    "error",
    `${main.name}: wrangler deploy が終了コード${deploy.status}で失敗\n${tailOf(`${deploy.stdout ?? ""}\n${deploy.stderr ?? ""}`)}`,
  );
  process.exit(deploy.status ?? 1);
}
annotate("notice", `${main.name}: デプロイ完了`);

// Free every route the shards are about to claim before any of them deploys: a shard deploying
// while another still holds its moved prefix would be refused the route.
for (const { name, config } of shards) {
  console.log(`== Releasing routes for ${name} with ${config}`);
  const status = release(config);
  if (status !== 0) process.exit(status ?? 1);
}

const results = await Promise.all(
  shards.map(
    ({ name, config }) =>
      new Promise((resolve) => {
        console.log(`== Deploying ${name} with ${config} (parallel)`);
        const child = spawn("npx", wranglerArgs(config), { stdio: ["ignore", "pipe", "pipe"] });
        let out = "";
        child.stdout.on("data", (d) => (out += d));
        child.stderr.on("data", (d) => (out += d));
        child.on("error", (error) => (out += `\n${error.message}`));
        child.on("close", (status) => resolve({ name, status: status ?? 1, out }));
      }),
  ),
);
let failed = false;
for (const { name, status, out } of results) {
  console.log(`== Output of ${name}`);
  process.stdout.write(out);
  if (status !== 0) {
    failed = true;
    annotate("error", `${name}: wrangler deploy が終了コード${status}で失敗\n${tailOf(out)}`);
  } else {
    annotate("notice", `${name}: デプロイ完了`);
  }
}
if (failed) process.exit(1);
