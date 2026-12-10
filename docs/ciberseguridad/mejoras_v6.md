# Auditoría de Inconsistencias y Mejoras — `ciberseguridad_v6.pdf`

> **Documento auditado:** `docs/ciberseguridad/ciberseguridad_v6.pdf` (78 páginas, 3 figuras, 17 tablas).
> **Fuentes de contraste:**
> 1. Estado del repositorio `sigte-web-app` (rama `feat/seguridad`, auditoría base sobre `HEAD` `2b4faf7` y **actualizada tras aplicar las 15 mejoras de código `CODE-01` a `CODE-15`**).
> 2. Estado base previo a ciberseguridad (`b51ab5b`, 02-nov-2026) para verificar las descripciones de la arquitectura preliminar en los Capítulos 1–3.
> 3. Pauta oficial: `docs/ciberseguridad/estructura_ciberseguridad.pdf` y evidencias de `docs/ciberseguridad/capitulo_resultados.md` / `resultados.md`.
>
> **Criterio aplicado:** Se prioriza el estado real del proyecto por sobre el documento. Todas las correcciones textuales propuestas (*Debe decir*) están redactadas de forma breve (igual o menor extensión que el texto original) para mantener el informe corregido dentro del tope de **80 páginas**.
> **Estado de implementación de código:** **15 / 15 mejoras de código (`CODE-01` a `CODE-15`) aplicadas y verificadas (0 pendientes de código).** Solo permanece pendiente **`OPS-01`** (activar `CSP_ENFORCE="true"` en las variables de entorno de Vercel).

---

## Resumen Ejecutivo

- **Estado del proyecto:** El núcleo del marco de ciberseguridad (`RT-01` a `RT-09` y `RQ-01` a `RQ-10`) **se encuentra completamente implementado y respaldado por pruebas automatizadas**, y **las 15 mejoras de código detectadas (`CODE-01` a `CODE-15`) ya fueron aplicadas y verificadas** (**64 archivos / 614 pruebas unitarias** —100 % verde en Windows y Linux, incluida la matriz RBAC de 142 casos—, 5 suites / 22 pruebas de integración, `tsc --noEmit`, `eslint` sin errores, `pnpm audit --audit-level high` con 0 vulnerabilidades altas/críticas y `pnpm build` exitoso). **No quedan mejoras de código pendientes**; el único ítem operativo pendiente es **`OPS-01`** (activar `CSP_ENFORCE="true"` en el panel de Vercel).
- **Presupuesto de páginas (crítico):** `ciberseguridad_v6.pdf` ocupa actualmente **78 páginas**, pero la p. 78 tiene vacías las secciones **7. Referencias**, **8. Anexos** (citados como Anexos A–E y G en el cuerpo) y **9. Matriz mínima de trazabilidad sugerida**. En la Sección 5 se detalla cómo cerrar el documento sin superar las 80 páginas.

| Categoría | Cantidad | Síntesis |
|---|---:|---|
| **Inconsistencias críticas del documento (`DOC-CRÍT`)** | **8** *(2 cerradas por código, 2 acotadas, 4 pendientes en PDF)* | `DOC-CRÍT-04` (`withLprDevice` + cuota LPR) y `DOC-CRÍT-05` (`view=guard` en `/api/access/lookup`) quedaron **alineadas al aplicarse `CODE-08` y `CODE-09`**; `DOC-CRÍT-03` (p. 6) y `DOC-CRÍT-07` (`JWT_SECRET ≥ 32 bytes`) quedaron **parcialmente cerradas por `CODE-06` y `CODE-05`**. Siguen requiriendo edición en el PDF: `NextAuth.js` / `Server Actions` / `Turbopack` / Docker (§1.1.3, p. 6), `DELETE /api/users/[id]` (p. 44), matiz menor de Tabla 1 (p. 4) y hex/base64 (p. 51), título duplicado en Tabla 15 (p. 68), secciones vacías (pp. 1, 78) y `Resumen` con 212 palabras (> 200). |
| **Inconsistencias técnicas medias del documento (`DOC-MED`)** | **11** | `prisma/seed.ts` no crea dispositivos LPR (p. 61); `"bitácoras georreferenciadas"` residual (p. 59); `"datos sensibles"` en Cap. 4 (pp. 44, 59); aparente contradicción `520`/`480` y `1 262`/`1 162` en Tablas 13–14 (pp. 63–64, 67); `onDelete: Restrict` en `AuditLog.organization` (p. 45); umbral global `≥ 30` vs. `"superan 30"` (pp. 22, 68); búsqueda por nombre en caseta no retorna 400 (p. 41); precisiones de Tabla 11 (pp. 46–48); `UUID v1–v8` en regex `isUuid` (pp. 38, 41, 44); `b51ab5b` ya tenía `withTenant`/`withPlatform` (p. 8); cita cruzada errónea a §2.2.3 (p. 27) y `feat(sec-13)` por `test(sec-13)` (p. 50). |
| **Erratas, formato y pauta (`DOC-FMT`)** | **11** | `vsiivo` (p. 65), `Fuente:` ausente en 17 tablas y 3 figuras, encabezado partido `ms ms` y `P95` con `n = 3` en Tabla 14 (pp. 66–67), títulos huérfanos, solapamientos en Figura 2 (p. 40), `/` en Figura 3 (p. 49) y signos de puntuación (`FMT-05` y `FMT-06` ya no tienen discrepancia técnica tras `CODE-08` y `CODE-03`). |
| **Mejoras de código del proyecto (`CODE`)** | **15 / 15 ✅** *(0 pendientes)* | **Todas aplicadas y verificadas:** 4 en configuración/CI/pruebas (`CODE-01`..`04`), 8 endurecimientos en backend (`CODE-05`..`12`) y 3 mejoras en frontend/PWA (`CODE-13`..`15`). Solo queda pendiente `OPS-01` (variable `CSP_ENFORCE="true"` en Vercel). |

---

## 1. Contraste con la Arquitectura Base (`b51ab5b`) vs. Implementación Actual (`HEAD`)

Para evitar falsos positivos en los Capítulos 1–3, se verificó el estado del repositorio en el commit previo a ciberseguridad (`b51ab5b`, 02-nov-2026):

- **Correctamente alineado con `b51ab5b` (no requiere corrección):**
  - El QR preliminar (`b51ab5b:src/lib/qr.ts`) era `sigte:v1:<vehicleId>:<issuedAt>:<sig>` (HMAC-SHA256, TTL 5 min, sin `jti`, reutilizable y no revalidado en `POST /api/access`).
  - `GET /api/access/lookup` y `GET /api/vehicles` devolvían nombre completo, correo, credencial, rol e `openInfractions`, y permitían buscar por nombre, correo y RUT.
  - `prisma/schema.prisma` tenía `Vehicle.plate` y `User.rut` en texto claro, `onDelete: Cascade` en `AccessLog.vehicle`, `Infraction.vehicle` y `Vehicle.owner`, y bloqueo de cuenta tras 5 intentos (`src/lib/loginPolicy.ts`).
  - `qa-tests/` contenía `api-tests.json` (`httpbin.org`), `run_api_tests.py` y `test_lpr_benchmark.py`, junto a `.github/workflows/qa-quality-gate.yml` (`--suppress-exit-code`).
- **Incorrecto incluso frente a `b51ab5b`:**
  - **Ni `b51ab5b` ni `HEAD`** han usado `NextAuth.js`, `Server Actions` (`"use server"`) ni despliegue en contenedores Docker (`Dockerfile` inexistente). En ambos commits las sesiones usan JWT HS256 con **`jose`** (`src/lib/jwt.ts`) y la API son **Route Handlers** REST.

---

## 2. Errores e Inconsistencias en `ciberseguridad_v6.pdf` (Priorizando el Proyecto)

### 2.1 Portada, Resumen y Agradecimientos (p. 1)

#### `[DOC-CRÍT-01]` `Resumen` supera las 200 palabras y tiene redacción reiterativa; `Agradecimientos` está vacío
- **Ubicación:** Página 1, `Resumen` y `Agradecimientos`.
- **Qué está mal redactado (*Dice*):**
  > `Este trabajo que contempla diagnóstico, diseño de arquitectura segura, hardening e implementación de controles diseña, formaliza y evalúa un marco de ciberseguridad y privacidad por diseño...` *(total del resumen: **212 palabras**)*
  > `Agradecimientos` → `-`
- **Por qué es incorrecto:** `estructura_ciberseguridad.pdf` (p. 1) exige **máximo 200 palabras** en el resumen y un párrafo breve (máx. 10 líneas) en agradecimientos. Además, la frase carece de comas explicativas y repite *"diseño ... diseña"*.
- **Cómo se debe corregir (*Debe decir* — 184 palabras):**
  > `La plataforma S.I.G.T.E. automatiza el control de acceso vehicular en la UTFSM (LPR, QR y credencial); sin embargo, su versión base centraliza patentes, RUT y accesos sin salvaguardas formales, exponiéndose a ataques replay, sobreexposición de datos personales en caseta, alteración de bitácoras, fallas de autorización e incumplimiento de la Ley N.° 21.719. Este trabajo —que abarca diagnóstico, arquitectura segura, hardening, implementación de controles y validación en entorno controlado— formaliza y evalúa un marco de ciberseguridad y privacidad por diseño alineado con ISO/IEC 27001/27701, NIST CSF 2.0, OWASP API Top 10 y la normativa chilena. Mediante modelado STRIDE y PIA, se implementaron en Next.js 16 y PostgreSQL 16 tokens QR de un solo uso (JWT HS256), RBAC multi-organización, minimización en caseta, cifrado AES-256-GCM con índice ciego HMAC-SHA256, bitácoras encadenadas append-only, limitación de tasa sin IP, depuración automática y compuertas CI/CD. La validación con datos sintéticos (pruebas automatizadas, k6, OWASP ZAP, SSL Labs y Playwright) confirmó 100 % de bloqueo ante replay y accesos indebidos, 0 % de exposición de PII en caseta, detección determinista de alteraciones, ciclo en barrera de 358 ms y eliminación de riesgos residuales críticos y altos.`
  - En **Agradecimientos**, reemplazar `-` por un párrafo académico breve (3–5 líneas) o retirar el encabezado si no se incluirá.

---

### 2.2 Capítulo 1 — Introducción (pp. 2–15)

#### `[DOC-CRÍT-02]` Contradicciones tecnológicas graves en §1.1.3 (`NextAuth.js`, `Server Actions`, `Turbopack`, Docker y CI/CD)
- **Ubicación:** Página 6, §1.1.3 *Tecnologías involucradas e integraciones*, viñetas 1, 4 y 5.
- **Qué está mal redactado (*Dice*):**
  - Viñeta 1: `Frontend y Backend unificado (Next.js 16 y React 19): Plataforma full-stack unificada que articula Server-Side Rendering (SSR) reactivo, Server Actions para transacciones seguras en servidor y Route Handlers nativos como backend REST. Integra el compilador de alto rendimiento Turbopack y la convención moderna de interceptor perimetral (src/proxy.ts), permitiendo un despliegue desacoplado mediante contenedores Docker aislados.`
  - Viñeta 4: `Control de acceso y sesiones (NextAuth.js): Librería especializada en la emisión y validación de tokens de sesión y desacoplamiento de permisos de usuario.`
  - Viñeta 5: `Integración continua y automatización (GitHub Actions): Orquestación del pipeline de integración y despliegue continuo (CI/CD) para la verificación de compilación y despliegue a producción.`
- **Por qué es incorrecto:**
  1. `next-auth` **no existe** ni en `b51ab5b:package.json` ni en `package.json` actual; las sesiones usan JWT HS256 propios con **`jose`** (`src/lib/jwt.ts`), contradiciendo también las pp. 20 y 38 del mismo documento.
  2. No existe ninguna **Server Action** (`"use server"` = 0 coincidencias en `src/`).
  3. La compilación usa **`next build --webpack`** (`scripts/build.mjs:8`), no Turbopack, y la app se despliega **serverless en Vercel** (no en contenedores Docker; Docker solo aloja `postgres:16-alpine` en laboratorio y CI).
  4. `.github/workflows/ci.yml` ejecuta las compuertas de integración continua (CI), no despliega a producción (el despliegue lo realiza Vercel tras fusionar en `main`).
- **Cómo se debe corregir (*Debe decir* — más breve que el original):**
  - Viñeta 1: `Frontend y Backend unificado (Next.js 16 y React 19): Plataforma full-stack que combina Server-Side Rendering (SSR), Route Handlers REST y el interceptor perimetral (src/proxy.ts), compilada con Webpack (next build --webpack) y desplegada en modalidad serverless en Vercel (con PostgreSQL en Docker solo para laboratorio y CI).`
  - Viñeta 4: `Control de acceso y sesiones (jose / JWT): Emisión y validación de sesiones JWT HS256 en cookies HttpOnly mediante la librería jose, con revalidación de rol y membresía en servidor.`
  - Viñeta 5: `Integración continua y automatización (GitHub Actions): Orquestación del pipeline CI de pruebas, compilación y compuertas de seguridad previas al despliegue continuo gestionado por Vercel.`

#### `[DOC-CRÍT-03]` Afirmación inexacta sobre visibilidad y resolución de infracciones por el rol `GUARD`
- **Ubicación:** Página 4, Tabla 1 (fila *"Impunidad ante faltas viales..."*) y Página 6, §1.1.3 *Innovación propuesta* (viñeta 3).
- **Qué está mal redactado (*Dice*):**
  - Pág. 4, Tabla 1: `Solo la administración consulta el historial; el guardia no ve infracciones previas (RT-03).`
  - Pág. 6, §1.1.3: `la administración consulta las reincidencias y resuelve cada infracción.`
- **Por qué es incorrecto:** En la consulta de caseta (`GET /api/access/lookup`) el guardia efectivamente no recibe `openInfractions` (`RT-03`). Sin embargo, en el proyecto real existe la pantalla `/guard/infractions` (`src/app/guard/infractions/page.tsx`) que consume `GET /api/infractions` (`src/app/api/infractions/route.ts:10-32`), devolviendo al `GUARD` **todas las infracciones de la organización** (con patente, tipo, descripción y estado, ocultando solo `user: null`). Además, `PATCH /api/infractions/[id]` (`src/app/api/infractions/[id]/route.ts:34,59`) permite a `GUARD` cerrar infracciones (`RESOLVED`/`DISMISSED`) a nivel API.
- **Cómo se debe corregir (*Debe decir* — actualizado tras aplicar `[CODE-06]`):**
  - Pág. 4, Tabla 1: `Módulo de fiscalización digital que vincula cada infracción al vehículo y a su dueño. En la consulta de caseta el guardia no ve infracciones previas (RT-03); en su módulo solo ve sus propios registros sin datos personales del titular.`
  - Pág. 6, §1.1.3: **✅ Alineado con el código tras `[CODE-06]`** (`PATCH /api/infractions/[id]` ya restringe `RESOLVED`/`DISMISSED` exclusivamente a `ADMIN`, y `GET /api/infractions` filtra `guardId = session.sub` para `GUARD`); **no requiere cambios en p. 6**.

#### `[DOC-MED-01]` Matiz sobre RBAC preliminar en §1.1.4 (p. 8)
- **Ubicación:** Página 8, §1.1.4 *Definición del problema*, viñeta 2.
- **Qué está mal redactado (*Dice*):**
  > `Las interfaces operativas (tanto de guardias en terreno como de administradores) carecen de políticas formales de segregación de roles (RBAC) y minimización de datos.`
- **Por qué es incorrecto:** En `b51ab5b:src/lib/api.ts`, los envoltorios `withTenant` (con `roles`) y `withPlatform` ya aplicaban control por rol en varias rutas. La brecha real era la ausencia de una **matriz RBAC formal verificada automáticamente**, la falta de validación estricta de UUID/cuentas y la ausencia de minimización de datos en caseta.
- **Cómo se debe corregir (*Debe decir*):**
  > `Las interfaces operativas (de guardias en terreno y administradores) carecen de una matriz formal y verificada de segregación de roles (RBAC) y de minimización de datos.`

---

### 2.3 Capítulo 2 — Marco Teórico (pp. 16–26)

#### `[DOC-MED-02]` Umbral global adaptativo: `"superan 30"` vs. `"alcanzan 30"` (`≥ 30`)
- **Ubicación:** Página 22, §2.3.5 (viñeta 2); también en Página 68–69, Tabla 15 (última fila).
- **Qué está mal redactado (*Dice*):**
  - Pág. 22: `cuando los fallos de la plataforma superan 30 en 60 s`
  - Pág. 68–69: `al superar 30 fallos en 60 s`
- **Por qué es incorrecto:** `src/lib/rate-limit.ts:85,121` dispara el indicador al alcanzar exactamente `GLOBAL_CAPTCHA_THRESHOLD` (`global.count === 30` y `state.global >= 30`), no al superarlo (`> 30`).
- **Cómo se debe corregir (*Debe decir*):**
  - Pág. 22: `cuando los fallos de la plataforma alcanzan 30 en 60 s`
  - Pág. 68–69: `al alcanzar 30 fallos en 60 s`

---

### 2.4 Capítulo 3 — Requerimientos de Seguridad y Alcance Técnico (pp. 26–36)

#### `[DOC-MED-03]` Referencia cruzada incorrecta a las seis claves en §3.1 (p. 27)
- **Ubicación:** Página 27, §3.1 *Activos de Información*, viñeta *Secretos criptográficos*.
- **Qué está mal redactado (*Dice*):**
  > `Variables de entorno con las seis claves por propósito (Subsección 2.2.3), el secreto del cron (CRON_SECRET)...`
- **Por qué es incorrecto:** La Subsección 2.2.3 (pp. 18–19) solo nombra `K_audit` y no enumera las seis claves. El inventario de las seis claves se define en la **Subsección 4.2.3** (p. 51).
- **Cómo se debe corregir (*Debe decir*):**
  > `Variables de entorno con las seis claves por propósito (detalladas en §4.2.3), el secreto del cron (CRON_SECRET)...`

---

### 2.5 Capítulo 4 — Diseño e Implementación (pp. 36–60)

#### `[DOC-CRÍT-04]` Atribución errónea de la cuota `LPR (120 req/min)` al envoltorio `withLprDevice`
- **Ubicación:** Página 40 (Figura 2), Página 45 (§4.1.3 *Integración con Dispositivos Perimetrales*) y Página 57 (§4.3.3 *Autenticación M2M*).
- **Qué está mal redactado (*Dice*):**
  - Pág. 40 (Figura 2, bloque *Route Handlers y Envoltorios*): `Cuotas: QR 10/m, ACCESS 60/m (withTenant) y LPR 120/m (withLprDevice)`
  - Pág. 45: `El envoltorio withLprDevice extrae el prefijo de 8 caracteres (keyPrefix), recupera el dispositivo, compara el hash SHA-256 de la clave completa en tiempo constante (timingSafeEqual), verifica que el dispositivo esté activo y no revocado y que la organización esté activa con plan LPR, y aplica una cuota de 120 req/min por dispositivo`
  - Pág. 57: `El envoltorio withLprDevice valida la cabecera X-LPR-API-Key comparando el hash en tiempo constante (timingSafeEqual), verifica vigencia y estado de la organización, aplica la cuota LPR (120 req/min) y registra LPR_KEY_INVALID (HIGH, sellado en cadena) ante cualquier rechazo (HTTP 401).`
- **Por qué es incorrecto:** `src/lib/lpr-auth.ts` (líneas 17–48) **no aplica ninguna cuota**; solo autentica la clave, verifica vigencia/organización/plan y registra `LPR_KEY_INVALID`. La cuota `LPR` (`120 req/min`) la aplica el propio handler `POST /api/access/lpr` (`src/app/api/access/lpr/route.ts:51-63`), mientras que `POST /api/access/lpr/heartbeat` no aplica cuota (ver `[CODE-08]`).
- **Cómo se debe corregir (*Debe decir* — ✅ RESUELTO EN CÓDIGO por `[CODE-08]`):**
  - Tras aplicar **`[CODE-08]`**, `withLprDevice` (`src/lib/lpr-auth.ts`) ahora sí aplica la cuota por dispositivo (`LPR: 120 req/min` en `POST /api/access/lpr` y `LPR_HEARTBEAT: 60 req/min` en `POST /api/access/lpr/heartbeat`, registrando `RATE_LIMITED` ante HTTP 429). **Por tanto, las redacciones de pp. 40, 45 y 57 ya coinciden con el código** y no requieren corrección técnica (opcionalmente se puede mencionar la cuota `60 req/min` de `heartbeat` en p. 45). En Figura 2 (p. 40) solo resta resolver el solapamiento visual y agregar `Fuente:`.

#### `[DOC-CRÍT-05]` `view=guard` no existe en `GET /api/access/lookup` (solo en `GET /api/vehicles`)
- **Ubicación:** Página 53, §4.2.4 *Minimización y enmascaramiento*, párrafo 1.
- **Qué está mal redactado (*Dice*):**
  > `En caseta, la función toGuardVerdict() (src/lib/pii.ts) restringe las respuestas JSON de /api/access/lookup y /api/vehicles (incluso cuando un ADMIN opera en caseta solicitando view=guard) a la lista permitida GUARD_VERDICT_KEYS`
- **Por qué es incorrecto:** `src/app/api/vehicles/route.ts:36` sí evalúa `url.searchParams.get("view") === "guard"` para `ADMIN` (usado por `/guard/search` y `/guard/occupancy`). En cambio, `src/app/api/access/lookup/route.ts:69` solo comprueba `if (session.role !== "ADMIN")` y no admite `view=guard`, por lo que un `ADMIN` en `/api/access/lookup` siempre recibe el bloque `admin` y genera `PII_VIEW`.
- **Cómo se debe corregir (*Debe decir* — ✅ RESUELTO EN CÓDIGO por `[CODE-09]`):**
  - Tras aplicar **`[CODE-09]`**, `GET /api/access/lookup` ya soporta `view=guard` (enviado por `src/app/guard/page.tsx`) y entrega solo `{ verdict }` sin emitir `PII_VIEW` cuando un `ADMIN` opera en caseta. **La redacción actual de p. 53 ya coincide 100 % con el proyecto y no requiere cambios.**

#### `[DOC-CRÍT-06]` `DELETE /api/users/[id]` no ejecuta archivado lógico sobre usuario o membresía
- **Ubicación:** Página 44, §4.1.3 *Borrado lógico y preservación de evidencia probatoria*.
- **Qué está mal redactado (*Dice*):**
  > `La eliminación de un vehículo (DELETE /api/vehicles/[id]), la baja de un miembro (DELETE /api/users/[id]) y la eliminación de un bloque (DELETE /api/parking/[id]) ejecutan un archivado lógico (archivedAt = now(), authorized = false, activePlateIndex = null; en bloques, renombrado con archivedName() para liberar el nombre único).`
- **Por qué es incorrecto:** En `prisma/schema.prisma`, ni `User` ni `Membership` poseen columna `archivedAt`. En `src/app/api/users/[id]/route.ts:102-123`, `DELETE /api/users/[id]` bloquea con `409` si el usuario registró infracciones como guardia; de lo contrario, **archiva lógicamente sus vehículos**, borra sus notificaciones de la organización y **elimina físicamente la `Membership`** conservando intacta la fila `User` (preservando las FK probatorias).
- **Cómo se debe corregir (*Debe decir*):**
  > `La eliminación de un vehículo (DELETE /api/vehicles/[id]) y la de un bloque (DELETE /api/parking/[id]) ejecutan un archivado lógico (archivedAt = now(), authorized = false, activePlateIndex = null en vehículos; renombrado con archivedName() en bloques). La baja de un miembro (DELETE /api/users/[id]) bloquea la eliminación si registró infracciones (409), archiva sus vehículos y elimina solo su membresía, conservando el registro User y su historial.`

#### `[DOC-CRÍT-07]` `assertKeys()` no exige 32 bytes ni formato hex/base64 a `JWT_SECRET`
- **Ubicación:** Página 49 (Tabla 12, fila 1), Página 51 (§4.2.3, párrafo 2) y Página 71 (Tabla 17, `H-03`).
- **Qué está mal redactado (*Dice*):**
  - Pág. 51: `Esta validación exige en producción la presencia de las seis claves criptográficas independientes (JWT_SECRET, QR_SECRET, DATA_ENCRYPTION_KEY, BLIND_INDEX_KEY, AUDIT_HMAC_KEY y ANON_COOKIE_KEY), una longitud mínima de 32 bytes (256 bits) en hex o base64, que ninguna cadena vacía sea aceptada como válida, que todas sean distintas entre sí`
  - Pág. 49 (Tabla 12): `Validación al arranque de las 6 claves independientes (≥ 32 bytes, distintas entre sí)`
- **Por qué es incorrecto:** En `src/lib/keys.ts:36-44`, las **5 claves** de `ALL` (`QR_SECRET`, `DATA_ENCRYPTION_KEY`, `BLIND_INDEX_KEY`, `AUDIT_HMAC_KEY`, `ANON_COOKIE_KEY`) se cargan con `requireKey()` (hex/base64, `≥ 32 bytes`), mientras que **`JWT_SECRET`** usa `requireSecret()` (`src/lib/env.ts:18`, `src/lib/jwt.ts:6`), que exige presencia no vacía en producción y unicidad frente a las demás en `assertKeys()`, pero **no valida longitud mínima de 32 bytes ni codificación hex/base64**.
- **Cómo se debe corregir (*Debe decir* — parcialmente resuelto en código por `[CODE-05]`):**
  - Tras aplicar **`[CODE-05]`**, `assertKeys()` exige **`≥ 32 bytes` también a `JWT_SECRET`** (cuando está definida o en producción), por lo que **Tabla 12 (p. 49) y `H-03` (p. 71) ya coinciden con el código**. Solo queda un ajuste menor en **p. 51**:
  - Pág. 51: `Esta validación exige en producción la presencia no vacía, una longitud mínima de 32 bytes (256 bits; en hex o base64 para las cinco claves de propósito específico y en UTF-8 para JWT_SECRET) y la unicidad mutua de las seis claves independientes (JWT_SECRET, QR_SECRET, DATA_ENCRYPTION_KEY, BLIND_INDEX_KEY, AUDIT_HMAC_KEY y ANON_COOKIE_KEY),`

#### `[DOC-MED-04]` Búsqueda por nombre en caseta en Tabla 10 (p. 41)
- **Ubicación:** Página 41, Tabla 10, fila *Minimización de Datos en Caseta*.
- **Qué está mal redactado (*Dice*):**
  > `bloquea búsqueda por nombre y listados sin filtro (HTTP 400).`
- **Por qué es incorrecto:** En `src/app/api/vehicles/route.ts:36-46` (verificado en `guard-allowlist.test.ts:82-92`), un listado sin filtro sí responde `HTTP 400`, pero `?q=<nombre>` se procesa como búsqueda exacta de credencial y responde `HTTP 200 { vehicles: [] }` (impide localizar por nombre sin devolver `400`).
- **Cómo se debe corregir (*Debe decir*):**
  > `impide búsqueda por nombre (devuelve vacío) y rechaza listados sin filtro (HTTP 400).`

#### `[DOC-MED-05]` Precisión sobre `onDelete: Restrict` en `AuditLog.organization` (p. 45)
- **Ubicación:** Página 45, §4.1.3 *Borrado lógico*, última oración.
- **Qué está mal redactado (*Dice*):**
  > `Todas las claves foráneas desde AccessLog, Infraction y AuditLog definen onDelete: Restrict`
- **Por qué es incorrecto:** En `prisma/schema.prisma:455`, `AuditLog.organization` es opcional y no declara `onDelete: Restrict` (adopta `SET NULL` por defecto en Prisma), mientras que todas las FK hacia entidades operativas (`Vehicle`, `User`, `ParkingBlock`, `LprDevice`) sí definen explícitamente `onDelete: Restrict`.
- **Cómo se debe corregir (*Debe decir*):**
  > `Las claves foráneas hacia entidades operativas (vehículo, usuario, guardia, bloque y dispositivo LPR) desde AccessLog, Infraction y AuditLog definen onDelete: Restrict`

#### `[DOC-MED-06]` Imprecisiones menores en Tabla 11 (pp. 46–48)
- **Ubicación:** Páginas 46–47, Tabla 11 (*Matriz de integración de endpoints*).
- **Qué está mal redactado (*Dice*) y por qué:**
  1. **Párrafo introductorio (p. 46):** dice `"detalla la superficie de exposición del sistema, los métodos HTTP expuestos..."`, pero la tabla omite rutas operativas (`GET /api/access`, `/api/infractions`, `/api/vehicles`, `/api/users`, `/api/events`, etc.). Conviene precisar `"los principales endpoints con controles críticos de seguridad"`.
  2. **Fila 2 (p. 46, `/api/auth/register, /api/auth/account, /api/auth/signup...`):** dice `authGate (cuota AUTH 10/min y Turnstile)`. Tras **`[CODE-11]`**, `account`, `signup` y `forgot-password` incrementan el contador de sesión en `authGate` (exigiendo Turnstile tras 2 intentos en la sesión o sin cookie anónima, sin penalizar cuentas de terceros). Conviene reflejarlo con precisión en Tabla 11.
  3. **Fila 3 (p. 46, `/api/account/memberships, /api/account/invitations`):** menciona `"validación UUID"`, pero ninguna de las dos rutas recibe parámetros de ruta ni campos de cuerpo UUID (`memberships` recibe `organizationSlug` y `invitations` recibe `token` base64url).
- **Cómo se debe corregir (*Debe decir*):**
  1. Intro (p. 46): `La Tabla 11 detalla los principales endpoints con controles de seguridad críticos, sus métodos HTTP, roles y restricciones:`
  2. Fila 2, col. 4: `authGate (cuota AUTH 10/min y Turnstile adaptativo); account, signup y forgot-password suman intentos solo a la sesión...`
  3. Fila 3, col. 4: `Revalidación de cuenta, cuota AUTH por sesión; invitaciones de un solo uso (tokenHash SHA-256) restringidas al correo invitado; comparación de RUT vía rutIndex.`

#### `[DOC-MED-07]` Regex de validación UUID (`isUuid` valida RFC 9562 v1–v8, no solo v4)
- **Ubicación:** Página 38 (§4.1.1), Página 41 (Tabla 10, fila 2) y Página 44 (§4.1.3).
- **Qué está mal redactado (*Dice*):** `"exigen parámetros UUID v4 válidos"` / `"verifican el formato UUID v4 de los parámetros"`.
- **Por qué es incorrecto:** `src/lib/ids.ts:7` usa `/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i`, que acepta cualquier UUID RFC 9562 (versiones 1 a 8); la versión 4 es la que se **genera** al crear registros (`randomUUID()` / `@default(uuid())`).
- **Cómo se debe corregir (*Debe decir*):** Reemplazar `"parámetros UUID v4"` / `"formato UUID v4 de los parámetros"` por `"parámetros UUID (RFC 9562)"` en pp. 38, 41 y 44.

#### `[DOC-MED-08]` Commits por fase en §4.2.2 (p. 50): `feat(sec-13)` vs. `test(sec-13)`
- **Ubicación:** Página 50, §4.2.2, viñeta 1.
- **Qué está mal redactado (*Dice*):** `(feat(sec-0) a feat(sec-13))`
- **Por qué es incorrecto:** En el historial Git (`git log`), la fase 13 corresponde al commit `d576e57 test(sec-13): matriz RBAC automática de todos los endpoints (RQ-06)` (no `feat(sec-13)`).
- **Cómo se debe corregir (*Debe decir*):** `(sec-0 a sec-13)`

#### `[DOC-MED-09]` Vestigios terminológicos en Capítulo 4: `"bitácoras georreferenciadas"` y `"datos sensibles"`
- **Ubicación:** Página 44 (§4.1.3 *Gestión Segura de Peticiones*) y Página 59 (§4.4.2 título y §4.4.3 párrafo 1).
- **Qué está mal redactado (*Dice*):**
  - Pág. 59 (§4.4.3): `derivado de la correlación de patentes con las bitácoras georreferenciadas:`
  - Pág. 44 (§4.1.3): `manteniendo el tratamiento de datos sensibles centralizado sobre los modelos User, Vehicle...`
  - Pág. 59 (§4.4.2): `4.4.2 Tratamiento de datos sensibles, anonimización y datos sintéticos`
- **Por qué es incorrecto:** `AccessLog` no guarda coordenadas geográficas (ya corregido en Caps. 1–3). Asimismo, §2.2.4 (p. 19) estableció expresamente que en este trabajo *"dato sensible"* se usa solo en el sentido de la Ley N.° 21.719 (patente y RUT son *datos personales*) y Tabla 9 (p. 35) descartó la *anonimización* irreversible en favor de la *seudonimización/cifrado*.
- **Cómo se debe corregir (*Debe decir*):**
  - Pág. 59 (§4.4.3): `derivado de la correlación de patentes con las bitácoras de acceso:`
  - Pág. 44 (§4.1.3): `manteniendo el tratamiento de datos personales cifrados centralizado sobre los modelos User, Vehicle...`
  - Pág. 59 (§4.4.2): `4.4.2 Tratamiento de datos personales, disociación y datos sintéticos`

---

### 2.6 Capítulo 5 — Resultados (pp. 60–73) y Capítulo 6 — Conclusiones (pp. 73–78)

#### `[DOC-CRÍT-08]` Título duplicado/incorrecto en Tabla 15 (p. 68) y secciones obligatorias vacías (p. 78)
- **Ubicación:** Página 68 (Tabla 15) y Página 78 (`7. Referencias`, `8. Anexos`, `9. Matriz mínima de trazabilidad sugerida`).
- **Qué está mal redactado (*Dice*):**
  - Pág. 68: `Tabla 15. Métricas de rendimiento bajo distintos escenarios` *(copia exacta del título de la Tabla 14 en p. 66).*
  - Pág. 78: solo aparecen los tres encabezados sin contenido, dejando **6 referencias rotas** en el texto: `Anexo A`–`Anexo E` (§4.2.4, pp. 52–54) y `Anexo G` (Tabla 13, p. 66; además `Anexo F` ni siquiera se cita). El título `9. Matriz mínima de trazabilidad sugerida` conserva la palabra de plantilla `"sugerida"`.
- **Por qué es incorrecto:** La Tabla 15 presenta resultados de TLS, cookies, CSP, OWASP ZAP y limitación de tasa (`RT-07`/`RT-08`), no métricas de rendimiento. Las secciones 7–9 vacías incumplen `estructura_ciberseguridad.pdf` (pp. 10–11) y rompen las referencias cruzadas del cuerpo.
- **Cómo se debe corregir (*Debe decir*):**
  - Pág. 68: `Tabla 15. Resultados de endurecimiento perimetral, comunicaciones y limitación de tasa (RT-07 y RT-08)`
  - Pág. 78: completar `7. Referencias` (IEEE compacto), cambiar el título 9 a `Matriz de trazabilidad` (o moverla al cierre del Cap. 5) y resolver las citas a Anexos según la estrategia de 80 páginas de la Sección 5.

#### `[DOC-MED-10]` `prisma/seed.ts` no crea `dispositivos LPR` (p. 61)
- **Ubicación:** Página 61, §5.1.1 *Población de datos sintéticos*.
- **Qué está mal redactado (*Dice*):**
  > `patentes y RUT sintéticos con formato chileno, bloques de estacionamiento, dispositivos LPR e historiales de acceso e infracciones debidamente cifrados`
- **Por qué es incorrecto:** `prisma/seed.ts` no crea ningún registro en `LprDevice` (0 ocurrencias en el archivo); las cámaras LPR se crean vía `POST /api/lpr-devices` durante las pruebas o desde `/admin/configuracion`.
- **Cómo se debe corregir (*Debe decir*):**
  > `patentes y RUT sintéticos con formato chileno, bloques de estacionamiento e historiales de acceso e infracciones debidamente cifrados (y dispositivos LPR creados vía API para las pruebas)`

#### `[DOC-MED-11]` Aparente contradicción en los tamaños de muestra `k6` entre Tabla 13 (pp. 63–64) y Tabla 14 (p. 67) + precisión en `H-09` (p. 72) y conteo de commits (p. 66)
- **Ubicación:** Páginas 63–64 (Tabla 13 `RQ-01`), Página 66 (Tabla 13 `RQ-09`), Página 67 (Tabla 14) y Página 72 (Tabla 17 `H-09`).
- **Qué está mal redactado (*Dice*) y por qué:**
  1. **Tabla 13 vs. Tabla 14 (`k6`):** Tabla 13 (pp. 63–64) y Tabla 17 `H-12` (p. 72) indican **`520 reqs`** (20 VUs) y **`1 262 reqs`** (50 VUs), mientras Tabla 14 (p. 67) indica **`480`** y **`1 162`** sin aclarar la causa (`520`/`1 262` son peticiones HTTP totales incluyendo `GET /login` + `POST /api/auth/login` por cada VU; `480`/`1 162` son exclusivamente las muestras `POST /api/access` medidas con `Server-Timing`).
  2. **Tabla 17 `H-09` (p. 72):** menciona *"advertencia upgrade-insecure-requests en modo Report-Only"*, pero la columna solución no aclara que `src/lib/csp.ts:32` sigue incluyendo `upgrade-insecure-requests` en `Report-Only` y que el aviso solo desaparece al activar `CSP_ENFORCE=true`.
  3. **Tabla 13 `RQ-09` (p. 66):** dice `gitleaks: 0 secretos (66 commits)` (hoy el repo tiene 69 commits; conviene fechar o indicar *"al corte de validación"*).
- **Cómo se debe corregir (*Debe decir*):**
  1. Tabla 14 (p. 67, col. Muestra): `480 reg. (520 reqs, 0 % err)` y `1 162 reg. (1 262 reqs, 0 % err)`.
  2. Tabla 17 `H-09` (p. 72, final de solución): agregar `; el aviso de upgrade-insecure-requests cesa al activar CSP_ENFORCE=true.`
  3. Tabla 13 `RQ-09` (p. 66): `gitleaks: 0 secretos (66 commits al corte de validación)`

---

## 3. Erratas Tipográficas, Formato, Figuras y Pauta (`DOC-FMT`)

| ID | Página / Elemento | Qué está mal (*Dice* / problema visual) | Corrección breve (*Debe decir* / acción) |
|---|---|---|---|
| **FMT-01** | p. 65, Tabla 13 (`RQ-04`) | `1110/1110 filas válidas en vsiivo` | `1 110/1 110 filas válidas en vivo` |
| **FMT-02** | pp. 3–72 (Tablas 1–17 y Figuras 1–3) | **0 apariciones** de `Fuente:` (incumple `estructura_ciberseguridad.pdf`, §11, p. 11). | Agregar pie compacto `Fuente: elaboración propia.` debajo de cada tabla y figura (8–9 pt, sin sumar páginas). |
| **FMT-03** | pp. 66–67, Tabla 14 | Encabezado partido dejando `ms` `ms` huérfanos en p. 67; cortes `Media / na`, `Resultad / o`, `221,5 / 0`; y `P95 = 4 085` sobre `n = 3`. | Repetir encabezado limpio en p. 67 con unidades en línea (`P50 (ms)`, `P95 (ms)`), ensanchar columnas numéricas y poner `— (n=3)` en `P95` de la última fila. |
| **FMT-04** | pp. 6, 31, 32, 39, 48, 70 | Títulos huérfanos separados de su figura/tabla (Figuras 1–3 y Tablas 7, 8 y 17). | Activar *"Conservar con el siguiente"* en el estilo de subtítulos de tabla/figura (ahorra además ~1–2 páginas). |
| **FMT-05** | p. 40, Figura 2 | Solapamiento leve en etiquetas `HTTPS / TLS 1.2+ (1.3 preferente)` y `CI/CD en PR a main` *(nota: la atribución `LPR 120/m (withLprDevice)` ya es correcta tras `[CODE-08]`)*. | Reubicar etiquetas solapadas + pie `Fuente: elaboración propia.` |
| **FMT-06** | p. 49, Figura 3 | Barra `/` usada entre archivos hermanos (`auth.ts / jwt.ts`, etc.) parece subcarpeta *(los archivos legados de `qa-tests/` ya fueron eliminados en `[CODE-03]`)*. | Cambiar `/` entre archivos hermanos por `, ` (p. ej. `auth.ts, jwt.ts`) + pie `Fuente: elaboración propia.` |
| **FMT-07** | p. 51, §4.2.2 (viñeta 2) | Dice `"cinco checks obligatorios"` y enumera 8 ítems sin agrupar los 4 primeros en el job `test`. | Escribir `los cinco checks obligatorios de .github/workflows/ci.yml: test (tsc --noEmit, eslint, 614 pruebas unitarias en 64 archivos y next build), integration (22 pruebas en 5 suites sobre PostgreSQL 16 real), sast (Semgrep 1.95.0), sca (pnpm audit --audit-level high) y secrets (gitleaks v8.21.2).` *(o conservar `599 en 63` indicando fecha de corte si no se actualizan los conteos del Cap. 5)*. |
| **FMT-08** | pp. 42 y 53 (fórmula HMAC) | `HMAC-SHA256_{K_audit}(D_n ∥ \| ∥ H_{n-1})` sin comillas en el separador `\|`. | Escribir `H_n = HMAC-SHA256_{K_audit}(D_n ∥ "|" ∥ H_{n-1})`. |
| **FMT-09** | p. 9 (§1.2), p. 24 (Tabla 4 fila 2), p. 28 (§3.1 Vercel), p. 35 (Tabla 9), p. 43 (§4.1.3) | Falta punto final al cierre de oración/viñeta. | Cerrar con punto final `.` (regla de uniformidad de listas, `estructura_ciberseguridad.pdf`, §11). |
| **FMT-10** | p. 32 (§3.4.1) y p. 44 (§4.1.3) | Espacio antes de dos puntos (`determinista :` en p. 32) y `:` en viñeta hermana `Gestión Segura de Peticiones` (p. 44). | Cambiar a `determinista:` (p. 32) y cerrar con `.` la viñeta de p. 44. |
| **FMT-11** | p. 47 (Tabla 11, `/api/lpr-devices/status`) | `200: { devices: [...], offline }` no aclara que `offline` es un conteo numérico (`number`). | Escribir `offline: number` (o `offline (conteo)`). |

---

## 4. Mejoras de Código Implementadas en el Proyecto (Backend, Frontend, Config y CI)

> **Estado general:** **15 / 15 mejoras de código (`CODE-01` a `CODE-15`) implementadas y verificadas.**
> **Mejoras de código faltantes:** **Ninguna (`0`).**
> **Pendiente externo fuera del repositorio:** únicamente **`OPS-01`** (activar la variable de entorno `CSP_ENFORCE="true"` en Vercel al desplegar estos cambios).

### 4.1 Configuración, CI y Pruebas (`CODE-01` a `CODE-04`)

| ID | Estado | Archivo(s) | Qué se detectó | Cambio implementado y verificado |
|---|---|---|---|---|
| **CODE-01** | ✅ Aplicada | `next.config.ts` | Faltaba `poweredByHeader: false` (`H-11`, `WARN 10037` en OWASP ZAP). | Agregado `poweredByHeader: false,` en `nextConfig`. |
| **CODE-02** | ✅ Aplicada | `pnpm-workspace.yaml`, `pnpm-lock.yaml` | `pnpm audit --audit-level high` fallaba con 4 CVEs (1 crítica y 3 altas) en `effect <=3.22.0` y `cross-spawn <7.1.1`. | Agregados overrides `effect: ^3.22.1` y `cross-spawn: ^7.1.1` (manteniendo compatibilidad de major con `@prisma/config`), regenerado `pnpm-lock.yaml` y verificado `pnpm audit --audit-level high` con código `0` (**0 altas, 0 críticas**) y `pnpm install --frozen-lockfile` en verde. |
| **CODE-03** | ✅ Aplicada | `qa-tests/api-tests.json`, `qa-tests/run_api_tests.py` | Seguían presentes en el repositorio pese a declararse reemplazados en `H-08` y omitidos en Figura 3. | Eliminados ambos archivos legados del repositorio (se conserva `qa-tests/k6/`). |
| **CODE-04** | ✅ Aplicada | `src/app/api/rbac-matrix.test.ts:55` | `relative(API, file)` sin normalizar `\` a `/` hacía fallar 1 caso en Windows (`598/599`). | Normalizado con `.replace(/\\/g, "/").replace(/\/route\.ts$/, "")`; la matriz RBAC pasa **142/142** en Windows y Linux. |

### 4.2 Endurecimientos y Alineaciones en Backend (`CODE-05` a `CODE-12`)

| ID | Estado | Archivo(s) | Brecha detectada | Cambio implementado y verificado |
|---|---|---|---|---|
| **CODE-05** | ✅ Aplicada | `src/lib/keys.ts`, `src/lib/env.test.ts` | `JWT_SECRET` no validaba longitud mínima de `≥ 32 bytes` en `assertKeys()`. | Validación de `Buffer.byteLength(jwtSecret, "utf8") >= 32` en `assertKeys()` (cuando `JWT_SECRET` está definida o en producción) + prueba unitaria en `src/lib/env.test.ts`. |
| **CODE-06** | ✅ Aplicada | `src/app/api/infractions/route.ts`, `src/app/api/infractions/[id]/route.ts`, `*.test.ts` | `GET /api/infractions` entregaba al `GUARD` infracciones de otros guardias; `PATCH /api/infractions/[id]` permitía a `GUARD` cerrar infracciones. | Agregado filtro `where.guardId = session.sub` para `GUARD` en `GET /api/infractions` y restringido `PATCH /api/infractions/[id]` a `roles: ["USER", "ADMIN"]`. Pruebas actualizadas en `infractions/route.test.ts`, `infractions/[id]/route.test.ts` y `rbac-matrix.test.ts` (ahora verifica `PATCH /api/infractions/[id]` como `GUARD` → `403`). |
| **CODE-07** | ✅ Aplicada | `src/app/api/vehicles/route.ts`, `src/app/api/vehicles/route.test.ts` | En vista guardia, `?credential=` o `?q=<texto>` consultaba `memberByCredential` sin verificar `session.credentials`. | Comprobación explícita de `session.credentials`: `?credential=` responde `403 CREDENTIALS_OFF` si están desactivadas y `?q=<no patente>` devuelve `{ vehicles: [] }` sin consultar membresías. Pruebas agregadas en `vehicles/route.test.ts`. |
| **CODE-08** | ✅ Aplicada | `src/lib/rate-limit.ts`, `src/lib/lpr-auth.ts`, `src/app/api/access/lpr/route.ts`, `src/app/api/access/lpr/heartbeat/route.ts`, `route.test.ts` | `withLprDevice` no aplicaba cuota y `POST /api/access/lpr/heartbeat` carecía de rate limit. | Agregado tier `LPR_HEARTBEAT` (`60 req/min`), consolidada la cuota por dispositivo en `withLprDevice(handler, { rateLimit })` (emitiendo `RATE_LIMITED` y `429 Retry-After`), aplicada `LPR` (`120/min`) en `/api/access/lpr` y `LPR_HEARTBEAT` (`60/min`) en `/api/access/lpr/heartbeat` + prueba 429 en `lpr/route.test.ts`. |
| **CODE-09** | ✅ Aplicada | `src/app/api/access/lookup/route.ts`, `src/app/guard/page.tsx`, `src/app/api/access/lookup/route.test.ts` | `GET /api/access/lookup` no soportaba `view=guard` para `ADMIN` en caseta. | Agregado soporte `url.searchParams.get("view") === "guard"` en `GET /api/access/lookup` (retorna solo `{ verdict }` sin emitir `PII_VIEW`), enviado desde `src/app/guard/page.tsx` + prueba en `lookup/route.test.ts`. |
| **CODE-10** | ✅ Aplicada | `src/app/api/users/route.ts`, `src/app/admin/users/page.tsx`, `src/app/api/users/route.test.ts` | `POST /api/users` y el formulario admin permitían contraseñas de `6` caracteres (vs. `8` en el resto de la app). | Unificado mínimo a `z.string().min(8)` en API y `minLength={8}` en `admin/users/page.tsx` + prueba de rechazo `400` en `users/route.test.ts`. |
| **CODE-11** | ✅ Aplicada | `src/app/api/auth/account/route.ts`, `signup/route.ts`, `switch/route.ts`, `rbac-matrix.test.ts`, `*.test.ts` | `account` y `signup` no incrementaban contador de sesión en `authGate`; `POST /api/auth/switch` no usaba `withAccount`. | Agregado `authFailure(req, { ...gate.refs, accountRef: undefined }, ...)` en `account` y `signup` (exige Turnstile tras 2 intentos en la sesión sin penalizar cuentas de terceros) y envuelto `POST /api/auth/switch` en `withAccount(..., { rateLimit: "AUTH" })`, retirándolo de `PUBLIC` en `rbac-matrix.test.ts` (ahora validado automáticamente). Pruebas actualizadas en las 3 rutas. |
| **CODE-12** | ✅ Aplicada | `src/app/api/access/route.ts`, `audit/route.ts`, `platform/audit/route.ts`, `platform/security-events/route.ts`, `src/lib/email.ts`, `src/lib/email.test.ts`, `access/route.test.ts` | `GET /api/access` no protegía `?limit=abc` ni valores negativos; `email.ts` imprimía correos en claro en `console.warn`. | Normalizado `Math.min(Math.max(parseInt(..., 10) || default, 1), 500)` en `access` y en las bitácoras de auditoría/seguridad; aplicado `maskEmail(to)` en ambos `console.warn` de `src/lib/email.ts` + pruebas unitarias en `access/route.test.ts` y `src/lib/email.test.ts`. |

### 4.3 Frontend, PWA y Despliegue (`CODE-13` a `CODE-15` y `OPS-01`)

| ID | Estado | Archivo(s) / Entorno | Qué faltaba / discrepancia | Cambio implementado / estado |
|---|---|---|---|---|
| **CODE-13** | ✅ Aplicada | `src/app/manifest.ts` | Faltaba manifiesto web PWA pese a describirse como PWA y excluirse `.webmanifest` en `src/proxy.ts`. | Creado `src/app/manifest.ts` (`MetadataRoute.Manifest` con `display: "standalone"`, `theme_color: "#004B85"`, ícono `/sigte-icono.svg`). Compilación confirmada generando `○ /manifest.webmanifest`. |
| **CODE-14** | ✅ Aplicada | `src/components/RetentionControl.tsx`, `src/app/platform/audit/page.tsx` | `POST /api/platform/retention` no tenía control visual en `/platform`. | Creado componente `RetentionControl` y montado en `/platform/audit` junto a `IntegrityStatus`: permite ejecutar simulación (`dryRun: true`) y depuración confirmada por modal (`dryRun: false`), mostrando conteos por política y fecha de corte. |
| **CODE-15** | ✅ Aplicada | `src/components/LprDevicesCard.tsx:115`, `src/app/guard/page.tsx:347` | Copy desactualizado (*"más de 5 segundos"* y *"Compara los caracteres visibles"*). | Actualizados a *"por más de 3,5 segundos"* (`H-06`) y *"Coteja la patente, marca, modelo y color con el vehículo físico."* (`H-10`). |
| **OPS-01** | ⏳ Pendiente (externo a git) | Variables de entorno en Vercel | En la validación en vivo (Tabla 15, p. 68), el despliegue operaba con `CSP_ENFORCE` desactivado (`Report-Only`). | **Único pendiente operativo (no es cambio de código):** activar `CSP_ENFORCE="true"` en Vercel tras desplegar estos cambios. |

### 4.4 Verificación Técnica Post-Implementación

Todas las compuertas locales equivalentes al pipeline CI (`.github/workflows/ci.yml`) fueron ejecutadas y verificadas tras aplicar `CODE-01` a `CODE-15`:

- `pnpm exec tsc --noEmit`: **0 errores** (`exit 0`).
- `pnpm lint`: **0 errores** (`exit 0`; **0 advertencias** en los archivos nuevos y modificados).
- `pnpm test`: **64 / 64 archivos de prueba aprobados — 614 / 614 pruebas unitarias en verde** en Windows (incluyendo `rbac-matrix.test.ts` con **142 / 142** casos y `guard-allowlist.test.ts` con **8 / 8** casos).
- `pnpm audit --audit-level high`: **0 vulnerabilidades críticas y 0 altas** (`exit 0`; solo 9 moderadas).
- `pnpm install --frozen-lockfile`: **aprobado** (`exit 0`, cumple `minimumReleaseAge`, `blockExoticSubdeps` y `trustPolicy: no-downgrade`).
- `pnpm build` (`next build --webpack`): **compilación exitosa** (`exit 0`, 74 rutas generadas, incluido `○ /manifest.webmanifest`). *(Nota informativa del compilador: Next.js 16.4.3 emitió aviso de actualización de seguridad disponible mediante `next upgrade --agent=security`, evaluación opcional en una iteración separada para no interferir con `minimumReleaseAge`).*

---

## 5. Estrategia para Completar §§7–9 sin Superar las 80 Páginas

Dado que `ciberseguridad_v6.pdf` ya alcanza **78 páginas** con las secciones 7, 8 y 9 vacías en la p. 78, aplicar el siguiente ajuste permite cerrar el informe **en 79–80 páginas exactas** sin sacrificar rigor:

1. **Recuperar 2–3 páginas mediante maquetación (sin borrar contenido técnico):**
   - Aplicar *"Conservar con el siguiente"* en títulos de Figuras 1–3 y Tablas 7, 8 y 17 (`[FMT-04]`) → ahorra ~1,5 páginas de espacios en blanco al pie.
   - Ajustar anchos de columnas y tamaño de fuente a 9 pt en Tablas 10, 11, 13, 14 y 17 (corrige además `[FMT-03]` en Tabla 14) → ahorra ~1,5 páginas.
   - Las correcciones textuales de la Sección 2 (`[DOC-CRÍT-01]` a `[DOC-MED-11]`) son neutras o ligeramente más cortas que el texto actual (**0 páginas extra**).
2. **Completar las secciones de la p. 78 en el espacio recuperado (~3–4 páginas disponibles hasta la p. 80):**
   - **7. Referencias (~1 página):** lista IEEE compacta (14–16 fuentes oficiales realmente citadas: Ley N.° 19.628, Ley N.° 21.719, ISO/IEC 27001:2022, ISO/IEC 27701, NIST CSF 2.0, OWASP API Security Top 10:2023, RFC 7519, RFC 9562, NIST SP 800-38D, CVE-2025-29927, Next.js 16, Prisma ORM, PostgreSQL 16, Cloudflare Turnstile, Semgrep/gitleaks/OWASP ZAP/k6).
   - **9. Matriz de trazabilidad (~1 página, sin la palabra `"sugerida"`):** tabla compacta de 9 filas (*Problema → Objetivo → Control → Evidencia → Resultado*), reutilizando el borrador ya listo en `docs/ciberseguridad/capitulo_resultados.md` (§5.5).
   - **8. Anexos (~1–2 páginas si cuentan dentro del tope de 80 págs.):**
     - **Si los anexos NO cuentan dentro del límite de 80 páginas** (o se entregan en tomo/archivo aparte), incluir los **Anexos A–G** completos (extractos breves de código A–E + configuración F + evidencias de CI/ZAP/Qualys/k6/Playwright G, conforme a `hallazgos_v4.md` §4).
     - **Si los anexos SÍ cuentan dentro de las 80 páginas:** reemplazar en §4.2.4 (pp. 52–54) y Tabla 13 (p. 66) las menciones a `Anexo A–E` y `Anexo G` por una **tabla-índice compacta en la Sección 8** (1 página) que mapee cada Anexo A–G a su ruta exacta en el repositorio GitHub (permitido expresamente por `estructura_ciberseguridad.pdf`, p. 8: *"El código completo, scripts extensos, reglas completas o reportes deben ir en anexos o repositorio"*), o condensar solo 1 captura clave (Qualys SSL Labs + GitHub Ruleset) en 1 página final.
