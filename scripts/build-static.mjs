/**
 * Build the PUBLIC pages as a static site in ./out — what Cloudflare (Workers static assets or Pages) serves.
 *
 *   npm run build:static          (SITE_URL = the public origin, e.g. https://nihonkigyohyakka.<account>.workers.dev)
 *
 * A static export cannot contain a page that needs a server, so the admin and the report form are left out. They are left
 * out of a COPY of the project: this script never deletes or edits anything in the working tree (the admin is real
 * code, and some of it may not be committed yet). The copy is built with `PAGES_EXPORT=1` (next.config.ts), the result is
 * moved to ./out, and the copy is removed.
 *
 * The normal server build (`npm run build`) is not affected and is the one that has the admin and the report form.
 */
import { cpSync, existsSync, mkdtempSync, renameSync, rmSync, rmdirSync, statfsSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, relative, sep } from "node:path";

const root = process.cwd();
const norm = (/** @type {string} */ p) => relative(root, p).split(sep).join("/");

// Everything the build needs, and nothing it must not take (no secrets, no working files, no history).
// tsconfig.base.json travels with tsconfig.json: since JCE-076 the root tsconfig only extends the base file,
// so a copy without it cannot load its compiler options at all.
const TOP = ["src", "public", "package.json", "package-lock.json", "tsconfig.json", "tsconfig.base.json", "next.config.ts", "next-env.d.ts", "postcss.config.mjs", "postcss.config.js", "components.json"];
// What a static export cannot hold: pages and actions that need a server.
const LEFT_OUT = ["src/app/admin", "src/app/report", "src/components/admin", "src/components/settings/report-form.tsx"];

let siteUrl = process.env.SITE_URL || process.env.CF_PAGES_URL;
if (!siteUrl) {
  siteUrl = "https://nihonkigyohyakka.workers.dev";
  console.warn(`注意: SITE_URL が未設定のため ${siteUrl} を仮に使います。正規の URL・サイトマップ・共有リンクの元になるので、公開後の URL を SITE_URL に設定してください`);
}

const work = mkdtempSync(join(tmpdir(), "jce-static-"));
let failed = false;

// The export is about 22 GB (JCE-129) and the deploy runner's disk is the tightest resource in the
// pipeline: the build step started failing on 2026-12-12 while the same tree had deployed hours
// earlier, the pattern of a peak-usage limit crossed by growth (JCE-284). Log the free space at
// each phase so a future failure names its phase, and never hold two copies of the export at once.
const logFree = (/** @type {string} */ phase) => {
  try {
    const { bavail, bsize } = statfsSync(work);
    console.log(`build-static: ${phase} — 空き ${((bavail * bsize) / 1e9).toFixed(1)} GB`);
  } catch {
    /* the log line is a courtesy, never a reason to fail the build */
  }
};
try {
  for (const name of TOP) {
    const from = join(root, name);
    if (!existsSync(from)) continue;
    cpSync(from, join(work, name), { recursive: true, filter: (src) => !LEFT_OUT.includes(norm(src)) });
  }
  // node_modules is shared, not copied (a junction on Windows, a symlink elsewhere).
  symlinkSync(join(root, "node_modules"), join(work, "node_modules"), "junction");
  logFree("ビルド開始前");

  const result = spawnSync(process.execPath, ["node_modules/next/dist/bin/next", "build", "--webpack"], {
    cwd: work,
    stdio: "inherit",
    env: {
      ...process.env,
      PAGES_EXPORT: "1",
      NEXT_PUBLIC_BASE_PATH: "",
      SITE_URL: siteUrl,
      NODE_ENV: "production",
      // The data outgrew Node's default heap (about 2 GB) on 2026-11-18, when shareFacts and the segment tables reached
      // every entry: the Cloudflare build died with "JavaScript heap out of memory" and nothing deployed for hours.
      // The 6 GB sized for Workers Builds (8 GB) ran out in turn on 2026-12-23 in the deploy workflow. The build now runs
      // only on the deploy workflow's ubuntu-latest runner (16 GB, JCE-079). Next strips this flag from its two
      // static-generation workers (isolatedMemory, cpus: 2 in next.config.ts), which keep Node's default heap of up
      // to 4 GB each — so 10 GB for the main process still leaves the OS its share of 16 GB rather than inviting the
      // kernel's OOM killer. A heap size set by the caller wins.
      NODE_OPTIONS: /max-old-space-size/.test(process.env.NODE_OPTIONS ?? "")
        ? process.env.NODE_OPTIONS
        : `${process.env.NODE_OPTIONS ?? ""} --max-old-space-size=10240`.trim(),
      // The Google Fonts in src/assets/fonts/google instead of a download during the build (JCE-040): Google's answer
      // sometimes broke next/font on Cloudflare. next/font reads local files only from a path starting with "/", so
      // a Windows build keeps downloading.
      ...(process.platform === "win32" ? {} : { NEXT_FONT_GOOGLE_MOCKED_RESPONSES: join(work, "src", "assets", "fonts", "google", "responses.cjs") }),
    },
  });
  if (result.status !== 0 || !existsSync(join(work, "out"))) throw new Error(`next build が失敗しました（終了コード ${result.status}）`);

  // next.config.ts headers() is not applied to a static export; Cloudflare reads these from a _headers file.
  writeFileSync(
    join(work, "out", "_headers"),
    [
      "/*",
      "  X-Content-Type-Options: nosniff",
      "  X-Frame-Options: DENY",
      "  Referrer-Policy: strict-origin-when-cross-origin",
      "  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()",
      "  Strict-Transport-Security: max-age=31536000; includeSubDomains",
      // Same policy as next.config.ts (see the reason there).
      "  Content-Security-Policy: object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests",
      // The full policy in report-only mode, as in next.config.ts / worker/index.ts (audit 2026-11-18).
      "  Content-Security-Policy-Report-Only: default-src 'self'; script-src 'self' https://www.googletagmanager.com https://www.google-analytics.com https://pagead2.googlesyndication.com https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self' https://www.google-analytics.com https://*.google-analytics.com https://pagead2.googlesyndication.com https://static.cloudflareinsights.com; frame-src https://googleads.g.doubleclick.net https://tpc.googlesyndication.com https://www.google.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
      // The service worker's own rules (next.config.ts has the same block): without this section the live sw.js was
      // served cacheable under the generic policy — the audit of 2026-11-18 found exactly that. worker/index.ts sets
      // these on the response as well, so they no longer depend on _headers alone.
      "/sw.js",
      "  Content-Type: application/javascript; charset=utf-8",
      "  Cache-Control: no-cache, no-store, must-revalidate",
      "  Content-Security-Policy: default-src 'self'; script-src 'self'",
      "",
    ].join("\n"),
  );

  logFree("ビルド完了直後");
  // Free the build cache before the export moves: .next holds a second copy of every page, and the
  // copy this replaces held a third — together they were the peak that outgrew the runner (JCE-284).
  rmSync(join(work, ".next"), { recursive: true, force: true });
  rmSync(join(root, "out"), { recursive: true, force: true });
  try {
    // A rename on the same filesystem (the deploy runner, and most local setups) moves the export
    // without ever duplicating it.
    renameSync(join(work, "out"), join(root, "out"));
  } catch {
    // Across filesystems (a Windows temp drive, say) a rename cannot work; .next is already gone,
    // so the copy's peak is the two exports alone.
    cpSync(join(work, "out"), join(root, "out"), { recursive: true });
  }
  logFree("書き出し移動後");
  console.log(`\n静的サイトを ./out に書き出しました（SITE_URL = ${siteUrl}）`);
} catch (error) {
  failed = true;
  console.error(String(/** @type {Error} */ (error).message ?? error));
} finally {
  try {
    // Unlink the shared node_modules FIRST and never recurse into it: a symlink is unlinked, a Windows junction is
    // removed with rmdir (which only ever removes the junction itself, not what it points to).
    const link = join(work, "node_modules");
    try {
      unlinkSync(link);
    } catch {
      try {
        rmdirSync(link);
      } catch {
        /* not there */
      }
    }
    if (!existsSync(link)) rmSync(work, { recursive: true, force: true });
  } catch {
    /* a temp folder that cannot be removed is harmless */
  }
}
process.exit(failed ? 1 : 0);
