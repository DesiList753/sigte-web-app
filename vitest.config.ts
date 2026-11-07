import { fileURLToPath } from "url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    // Las pruebas contra Postgres real van aparte: pnpm test:integration.
    exclude: ["**/node_modules/**", "src/integration/**"],
  },
});
