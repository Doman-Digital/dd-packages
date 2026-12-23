import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

// The same test files as vitest.config.ts, run inside workerd, plus the ones that need the real Durable Object.
export default defineConfig({
  plugins: [
    cloudflareTest({
      main: "./src/__tests__/worker.ts",
      miniflare: { compatibilityDate: "2026-10-01", durableObjects: { GUARD_STORE: { className: "GuardStore", useSQLite: true } } },
    }),
  ],
  test: {
    include: ["src/**/__tests__/**/*.test.ts"],
  },
});
