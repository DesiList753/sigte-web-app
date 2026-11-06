import { vi } from "vitest";

/**
 * Mock de Prisma con lo que necesita cualquier ruta que audita o encadena:
 * `auditLog`, `securityAuditLog` (cadena vacía), `$executeRaw` (candado
 * transaccional) y `$transaction` en sus dos formas (callback o arreglo).
 * Dentro de la transacción, `tx` es el mismo mock.
 */
export function mockPrismaWithAudit(models: Record<string, unknown>) {
  const prisma: Record<string, unknown> = {
    ...models,
    auditLog: {
      create: vi.fn(async (args: { data: Record<string, unknown> }) => ({
        id: "5b1d3c6e-2a4f-4e8b-9c7d-1f0e3a2b4c5d",
        createdAt: new Date(0),
        ...args.data,
      })),
      createMany: vi.fn().mockResolvedValue({ count: 0 }),
      ...((models.auditLog as object) ?? {}),
    },
    securityAuditLog: {
      findFirst: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([]),
      createMany: vi.fn().mockResolvedValue({ count: 1 }),
      ...((models.securityAuditLog as object) ?? {}),
    },
    $executeRaw: vi.fn().mockResolvedValue(1),
  };
  prisma.$transaction = vi.fn((arg: unknown) =>
    typeof arg === "function" ? (arg as (tx: unknown) => unknown)(prisma) : Promise.all(arg as unknown[])
  );
  return prisma;
}
