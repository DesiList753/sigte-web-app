import { Prisma } from "@prisma/client";

/** Violación de una restricción única (P2002). */
export function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}
