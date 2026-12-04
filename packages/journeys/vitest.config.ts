import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/__tests__/**/*.test.ts"],
    // D1 exists only in workerd.
    exclude: ["src/**/__tests__/**/*.workerd.test.ts"],
  },
});
