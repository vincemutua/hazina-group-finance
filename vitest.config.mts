import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  test: {
    include: ["lib/**/*.test.ts", "tests/**/*.test.ts"],
    environment: "node",
    // Each service test opens its own in-memory Postgres (PGlite), which takes a moment.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
