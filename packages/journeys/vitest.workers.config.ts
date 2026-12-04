import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

// The same test files as vitest.config.ts, run inside workerd (the proof that
// the package runs in a Worker), plus the ones that need a real D1.
export default defineConfig({
  plugins: [
    cloudflareTest({
      miniflare: { compatibilityDate: "2026-10-01", d1Databases: ["JOURNEYS"] },
    }),
  ],
  test: {
    include: ["src/**/__tests__/**/*.test.ts"],
  },
});
