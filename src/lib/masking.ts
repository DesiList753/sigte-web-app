/**
 * Minimización y enmascaramiento en vistas (RT-03, Fase 7). Se aplica al
 * construir la respuesta en el servidor, nunca en el cliente. No es
 * seudonimización: el dato completo sigue existiendo (cifrado) y esto solo
 * reduce lo que se expone en una pantalla o mensaje.
 */

/** Mayúsculas, sin espacios, guiones ni puntos. */
export function normalizePlate(plate: string): string {
  return plate.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** ¿El texto, normalizado, tiene forma de patente? (4 a 8 alfanuméricos con al menos un dígito). */
export function looksLikePlate(text: string): boolean {
  const n = normalizePlate(text);
  return /^[A-Z0-9]{4,8}$/.test(n) && /\d/.test(n) && n.length === text.replace(/[\s.\-]/g, "").length;
}

/** "BBCL12" → "BB**12"; conserva los 2 primeros y los 2 últimos caracteres. */
export function maskPlate(plate: string): string {
  const p = normalizePlate(plate);
  if (p.length <= 4) return p.length <= 2 ? "*".repeat(p.length) : `${p[0]}${"*".repeat(p.length - 2)}${p[p.length - 1]}`;
  return `${p.slice(0, 2)}${"*".repeat(p.length - 4)}${p.slice(-2)}`;
}

/**
 * Nombre de pila e inicial del apellido paterno: "Juan Pablo González Astudillo" → "Juan G.".
 *
 * Convención chilena "Nombre1 [Nombre2] Apellido1 [Apellido2]":
 *   - 1 parte: se muestra tal cual.
 *   - 2 partes: Nombre Apellido.
 *   - 3 partes: Nombre Apellido1 Apellido2 (lo más común; p. ej. "Nicolás Sepúlveda Cabello").
 *   - 4 o más: los dos últimos son apellidos.
 */
export function maskName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0];
  const surname = parts.length >= 4 ? parts[parts.length - 2] : parts[1];
  return `${parts[0]} ${surname[0].toUpperCase()}.`;
}

/** "12.345.678-5" → "12.***.***-5". */
export function maskRut(rut: string): string {
  const clean = rut.replace(/[^0-9kK]/g, "").toUpperCase();
  if (clean.length < 2) return "***";
  const body = clean.slice(0, -1);
  const dv = clean.slice(-1);
  return `${body.slice(0, body.length - 6 > 0 ? body.length - 6 : 1)}.***.***-${dv}`;
}

/** "juan.perez@usm.cl" → "j***@usm.cl". */
export function maskEmail(email: string): string {
  const [user, domain] = email.split("@");
  if (!domain) return "***";
  return `${user.slice(0, 1)}***@${domain}`;
}

/** "+56 9 6222 3001" → "+56 9 **** **01". */
export function maskPhone(phone: string): string {
  let seen = 0;
  const digits = phone.replace(/\D/g, "").length;
  return phone.replace(/\d/g, (d) => {
    seen++;
    return seen <= 3 || seen > digits - 2 ? d : "*";
  });
}
