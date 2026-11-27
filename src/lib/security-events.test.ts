import { beforeEach, describe, expect, it, vi } from "vitest";
import { readdirSync, readFileSync, statSync } from "fs";
import { join } from "path";

vi.mock("@/lib/prisma", async () => {
  const { mockPrismaWithAudit } = await import("@/test/prisma");
  return { prisma: mockPrismaWithAudit({ securityEvent: { create: vi.fn(async ({ data }) => ({ id: "7d1f3a2b-4c5e-4f6a-8b7c-9d0e1f2a3b4c", ...data })) } }) };
});

import { prisma } from "@/lib/prisma";
import { recordSecurityEvent, SEVERITY } from "./security-events";

function prodSourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return prodSourceFiles(full);
    if (!/\.(ts|tsx)$/.test(name) || /\.test\.ts$/.test(name) || name === "security-events.ts") return [];
    return [full];
  });
}

describe("recordSecurityEvent", () => {
  beforeEach(() => vi.clearAllMocks());

  it("guarda referencias HMAC y nunca el identificador en claro", async () => {
    await recordSecurityEvent({ type: "AUTH_FAILURE", userId: "u-123", sessionRef: "a".repeat(64), ip: "10.0.0.1", route: "/api/auth/login" });
    const data = vi.mocked(prisma.securityEvent.create).mock.calls[0][0].data;
    expect(data.actorRef).toMatch(/^[0-9a-f]{64}$/);
    expect(data.ipRef).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(data)).not.toContain("u-123");
    expect(JSON.stringify(data)).not.toContain("10.0.0.1");
    expect(data.severity).toBe("LOW");
    expect(prisma.securityAuditLog.createMany).not.toHaveBeenCalled();
  });

  it("los eventos HIGH y CRITICAL también se sellan en la cadena", async () => {
    await recordSecurityEvent({ type: "QR_REPLAY", route: "/api/access" });
    expect(prisma.securityAuditLog.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ eventType: "SECURITY_EVENT", payload: expect.objectContaining({ type: "QR_REPLAY", severity: "HIGH" }) })],
    });
  });

  it("es best-effort: un fallo al registrar no lanza", async () => {
    vi.mocked(prisma.securityEvent.create).mockRejectedValueOnce(new Error("db caída"));
    await expect(recordSecurityEvent({ type: "AUTH_FAILURE", route: "/x" })).resolves.toBeUndefined();
  });

  it("RQ-07: el 100 % de los tipos definidos en SEVERITY tienen al menos un punto de emisión en src/", () => {
    const corpus = prodSourceFiles(join(process.cwd(), "src"))
      .map((f) => readFileSync(f, "utf8"))
      .join("\n");
    const defined = Object.keys(SEVERITY);
    const missing = defined.filter((type) => !corpus.includes(`"${type}"`));
    expect(missing).toEqual([]);
    expect(defined.length).toBe(15);
  });
});
