import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  test: {
    include: ["**/*.test.{ts,tsx}"],
    environment: "node",
    unstubEnvs: true,
    restoreMocks: true,
    coverage: {
      provider: "v8",
      thresholds: { lines: 80, functions: 70, branches: 70, statements: 80 },
    },
  },
});
