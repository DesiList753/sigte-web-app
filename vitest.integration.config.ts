import { fileURLToPath } from "url";
import { defineConfig } from "vitest/config";

/**
 * Suite de integración (Fase 13): Postgres real con las migraciones y
 * prisma/sql/roles.sql aplicados. DATABASE_URL = rol sigte_app (el de la app);
 * DIRECT_URL = propietario (solo para simular el ataque con triggers
 * desactivados). Se niega a correr contra una base que no sea local.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/integration/**/*.int.test.ts"],
    setupFiles: ["src/integration/setup.ts"],
    // Una sola base y una sola cadena global: los archivos corren en serie.
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
