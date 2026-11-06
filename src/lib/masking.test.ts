import { describe, expect, it } from "vitest";
import { looksLikePlate, maskEmail, maskName, maskPhone, maskPlate, maskRut, normalizePlate } from "./masking";

describe("masking", () => {
  it("maskPlate conserva 2 + 2 caracteres", () => {
    expect(maskPlate("BBCL12")).toBe("BB**12");
    expect(maskPlate("ab-12.34")).toBe("AB**34");
    expect(maskPlate("ABC12")).toBe("AB*12");
  });

  it("maskName: nombre de pila e inicial del apellido paterno (nombres reales del seed)", () => {
    expect(maskName("Juan Pablo González Astudillo")).toBe("Juan G.");
    expect(maskName("Nicolás Sepúlveda Cabello")).toBe("Nicolás S.");
    expect(maskName("Ismael Galindo Acuña")).toBe("Ismael G.");
    expect(maskName("Ana Pérez")).toBe("Ana P.");
    expect(maskName("Madonna")).toBe("Madonna");
  });

  it("maskRut, maskEmail y maskPhone", () => {
    expect(maskRut("12.345.678-5")).toBe("12.***.***-5");
    expect(maskRut("7.654.321-K")).toBe("7.***.***-K");
    expect(maskEmail("juan.perez@usm.cl")).toBe("j***@usm.cl");
    expect(maskPhone("+56 9 6222 3001")).toBe("+56 9 **** **01");
  });

  it("normaliza y reconoce patentes (incluidas motos)", () => {
    expect(normalizePlate(" bb-cl.12 ")).toBe("BBCL12");
    expect(looksLikePlate("BBCL12")).toBe(true);
    expect(looksLikePlate("AB1234")).toBe(true);
    expect(looksLikePlate("ABC12")).toBe(true);
    expect(looksLikePlate("Juan")).toBe(false);
    expect(looksLikePlate("juan@usm.cl")).toBe(false);
  });
});
