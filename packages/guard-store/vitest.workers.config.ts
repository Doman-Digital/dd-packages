import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { build } from "tsup";
import { defineConfig } from "vitest/config";

// The store Worker as a site deploys it, beside the one under test, so a binding with `scriptName` is tried for real.
const outDir = "node_modules/.store-worker";
await build({ entry: ["src/__tests__/worker.ts"], format: ["esm"], external: ["cloudflare:workers"], outDir, config: false, silent: true, splitting: false });

const compatibilityDate = "2026-10-01";

// The same test files as vitest.config.ts, run inside workerd, plus the ones that need the real Durable Object.
export default defineConfig({
  plugins: [
    cloudflareTest({
      main: "./src/__tests__/worker.ts",
      miniflare: {
        compatibilityDate,
        durableObjects: {
          GUARD_STORE: { className: "GuardStore", useSQLite: true },
          OTHER_WORKER: { className: "GuardStore", scriptName: "store" },
        },
        workers: [
          { name: "store", modules: true, scriptPath: `${outDir}/worker.js`, compatibilityDate, durableObjects: { GUARD_STORE: { className: "GuardStore", useSQLite: true } } },
        ],
      },
    }),
  ],
  test: {
    include: ["src/**/__tests__/**/*.test.ts"],
  },
});
