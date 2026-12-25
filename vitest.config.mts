import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vitest/config";

const data = fileURLToPath(new URL("./src/data/", import.meta.url));

/**
 * The content JSON is read from disk where it is imported. Through Vite's own JSON handling the 260 MB of entries was
 * held as source, as transformed code and as objects at once: 9 to 12 GB for each suite that loads every company, and two
 * of them side by side stopped the CI machine (2026-12-25). The value imported is the same.
 */
const contentFromDisk: Plugin = {
  name: "content-from-disk",
  enforce: "pre",
  async resolveId(source, importer, options) {
    if (!source.endsWith(".json")) return null;
    const found = await this.resolve(source, importer, { ...options, skipSelf: true });
    // No .json at the end of the id, or Vite's JSON plugin would try to parse the module below as JSON.
    return found?.id.startsWith(data) ? `\0content:${found.id.slice(0, -".json".length)}` : null;
  },
  load(id) {
    if (!id.startsWith("\0content:")) return null;
    const file = JSON.stringify(`${id.slice("\0content:".length)}.json`);
    return { code: `import { readFileSync } from "node:fs";\nexport default JSON.parse(readFileSync(${file}, "utf8"));`, map: null };
  },
};

export default defineConfig({
  plugins: [contentFromDisk],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    // The integrity suite holds all 3,970 entries at once and passed Node's 4 GB default when the 14-year
    // history landed; the daily refresh runs it with no NODE_OPTIONS and died there every day (JCE-343).
    // The same ceiling as pr-checks.yml.
    execArgv: ["--max-old-space-size=6144"],
  },
});
