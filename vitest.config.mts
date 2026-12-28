import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  test: {
    include: ["**/*.test.{ts,tsx}"],
    environment: "node",
    setupFiles: ["./test-support/setup.ts"],
    unstubEnvs: true,
    restoreMocks: true,
    coverage: {
      provider: "v8",
      // Versioned photo data (base64), not logic.
      exclude: ["lib/instagram-navidad-photo.ts"],
      thresholds: { lines: 80, functions: 70, branches: 70, statements: 80 },
    },
  },
});
