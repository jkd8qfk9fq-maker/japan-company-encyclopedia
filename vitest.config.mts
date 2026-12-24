import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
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
