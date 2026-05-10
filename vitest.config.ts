import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}", "scripts/**/*.test.ts"],
    testTimeout: 60_000,
    globals: false,
    // Load .env so tests that import db (and therefore need DATABASE_URL,
    // EMAIL_ENC_KEY, etc.) don't fail at import time. The actual DB-touching
    // tests live in Playwright / integration; Vitest unit tests only need
    // the env vars to satisfy import-time guards.
    setupFiles: ["./scripts/load-env.ts"],
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  esbuild: {
    jsx: "automatic",
  },
});
