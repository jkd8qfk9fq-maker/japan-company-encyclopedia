/**
 * Deploy every Worker slice from one static build (JCE-079), main first.
 *
 *   node scripts/deploy-slices.mjs
 *
 * Reads .deploy-manifest.json (partition-static.mjs writes it), frees each slice's routes with
 * release-shard-routes.mjs, then runs `wrangler deploy` for that slice. Main goes first: once it
 * serves both builds' chunks, every page — old shard or new — finds its scripts.
 *
 * JCE-287: the deploy step failed ~12 seconds in on 2026-12-13 (#262–#264) after the build and
 * every preflight probe had succeeded, and the job log is not readable without repository admin
 * rights — only the check annotations are. So a wrangler failure replays the tail of its output
 * as an annotation (the token and account id redacted), which names the actual Cloudflare error
 * instead of leaving the next failure to guesswork.
 */
import { spawnSync } from "node:child_process";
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

const order = [manifest.length - 1, ...manifest.keys()].filter(
  (i, pos, all) => all.indexOf(i) === pos,
);
for (const i of order) {
  const { name, config } = manifest[i];
  console.log(`== Deploying ${name} with ${config}`);
  const release = spawnSync("node", ["scripts/release-shard-routes.mjs", config], {
    stdio: "inherit",
    // This script runs wrangler itself; the release script's interim deploy (JCE-287) stays off.
    env: { ...process.env, JCE_SKIP_RELEASE_DEPLOY: "1" },
  });
  if (release.status !== 0) process.exit(release.status ?? 1);
  const deploy = spawnSync("npx", ["-y", "wrangler@4", "deploy", "--config", config], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  process.stdout.write(deploy.stdout ?? "");
  process.stderr.write(deploy.stderr ?? "");
  if (deploy.status !== 0) {
    const tail = redact(`${deploy.stdout ?? ""}\n${deploy.stderr ?? ""}`)
      .split("\n")
      .filter((line) => line.trim() !== "")
      .slice(-25)
      .join("\n");
    annotate("error", `${name}: wrangler deploy が終了コード${deploy.status}で失敗\n${tail}`);
    process.exit(deploy.status ?? 1);
  }
  annotate("notice", `${name}: デプロイ完了`);
}
