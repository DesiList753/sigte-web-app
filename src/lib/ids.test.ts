import { describe, expect, it } from "vitest";
import { idParam, invalidIdParam, isUuid } from "./ids";

describe("ids", () => {
  it("acepta UUID v4 y rechaza cuid y textos arbitrarios", () => {
    expect(isUuid("3f2b8c1e-9d4a-4b7e-8c21-0a6f5e9d1b34")).toBe(true);
    expect(isUuid("cl9x0abc0000qwerty")).toBe(false);
    expect(isUuid("1' OR '1'='1")).toBe(false);
    expect(isUuid(undefined)).toBe(false);
  });

  it("idParam falla con un id mal formado", () => {
    expect(idParam.safeParse("no-es-uuid").success).toBe(false);
    expect(idParam.safeParse("3f2b8c1e-9d4a-4b7e-8c21-0a6f5e9d1b34").success).toBe(true);
  });

  it("solo revisa parámetros con forma de id", () => {
    expect(invalidIdParam({ slug: "usm-vina" })).toBeNull();
    expect(invalidIdParam({ id: "3f2b8c1e-9d4a-4b7e-8c21-0a6f5e9d1b34", blockId: "x" })).toBe("blockId");
  });
});
