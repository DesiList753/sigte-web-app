# Implementación del marco de ciberseguridad en S.I.G.T.E. (rama `main`)

> **Documento base:** `docs/ciberseguridad.pdf` (capítulos 1 a 4).
> **Rama objetivo:** `main`. Los cambios reemplazarán a la rama `ismael`. *[rev.]* No se porta código de `ismael`: todos los módulos (`crypto.ts`, `masking.ts`, `audit-chain.ts`, `retention.ts`, `rate-limit.ts`, etc.) se escriben desde cero sobre `main` según este documento. Los de `ismael` que se descartaban (`rate-limit.ts` y `captcha.ts` en memoria, `resilience.ts`) no tienen equivalente.
> **Estado de partida:** Next.js 16.2 / React 19.2, Prisma 6.19, PostgreSQL (Neon), despliegue en Vercel, 43 archivos de prueba y 292 tests en verde.
> **Fecha:** 4 de noviembre de 2026. **Revisión de compatibilidad con `main`:** 6 de noviembre de 2026 (decisiones D8–D11 y ajustes marcados como *[rev.]*).
> *[val.]* **Validación de fidelidad con el PDF:** 7 de noviembre de 2026. Se quitaron las propuestas ajenas al marco y se corrigieron errores técnicos. Los cambios llevan la marca *[val.]*. Las notas sobre cómo quedó implementado cada punto llevan *[impl.]*. La implementación vive en la rama `feat/seguridad`, con un commit por fase (`feat(sec-<n>): …`).

---

## 0. Decisiones validadas

| # | Tema | Decisión |
|---|------|----------|
| D1 | Cifrado en reposo (RT-04) | Patente **y** RUT con AES-256-GCM e índice ciego HMAC-SHA256. La búsqueda por patente y RUT pasa a ser **exacta**. |
| D2 | Rate limiting (RT-07) | **Por capas y sin usar la IP**: sesión emitida y firmada por el servidor, contador por cuenta y umbral global adaptativo. *[val.]* **Sin bloqueo temporal de la cuenta**: como dice el PDF (§2.3.5), ante fallos repetidos se exige el desafío en lugar de bloquear. El CAPTCHA se exige solo en los endpoints públicos interactivos. Los endpoints del guardia no piden CAPTCHA. Todo el estado vive en PostgreSQL. |
| D3 | Proveedor de CAPTCHA | **Cloudflare Turnstile**. |
| D4 | LPR | Endpoint `POST /api/access/lpr` con claves de dispositivo por organización (`LprDevice`), heartbeat persistido y conmutación a QR/credencial. |
| D5 | Identificadores | **Migrar todos los modelos a UUID v4** (`@default(uuid()) @db.Uuid`), incluidas las PK y FK existentes. |
| D6 | Endpoints | Se **reusan las rutas actuales** (`/api/qr`, `/api/access`, `/api/access/lookup`). Rutas nuevas: `/api/access/lpr`, `/api/platform/audit/verify`, `/api/platform/retention`, `/api/cron/*`, `/api/lpr-devices`. Lo global (cadena de auditoría, depuración) es de `SUPER_ADMIN` y del cron. |
| D7 | Vista del guardia | Veredicto, `Nombre I.` y **patente completa**. Sin RUT, correo, credencial, rol ni infracciones. *[val.]* (15 de noviembre de 2026) Antes era la patente enmascarada (`BB**12`); se muestra completa porque la patente es un dato operativo: el guardia la coteja con el vehículo físico, donde ya es visible. El enmascaramiento queda en lo que se guarda en claro (notificaciones y `AuditLog.detail`). |
| D8 | Ocupación del guardia | `/guard/occupancy` se mantiene como **lista minimizada**: patente, `Nombre I.` y bloque, con búsqueda exacta por patente en el servidor. Se conservan las acciones de mover y registrar salida. |
| D9 | Operaciones `MANUAL` | La nota es **obligatoria solo en ingresos** (`MANUAL` + `IN`). Las salidas (`MANUAL` + `OUT`) aceptan `vehicleId` sin nota. Todas se encadenan. |
| D10 | Eliminación de bloques | **Borrado lógico** (`ParkingBlock.archivedAt`), igual que en los vehículos. |
| D11 | Repositorio | *[val.]* Una sola rama **`feat/seguridad`** con un commit por fase (`feat(sec-<n>): …`) y **un PR a `main`** de **`origin` (`ismv-dev/sigte-web-app`)**, con protecciones de rama y checks obligatorios. Se fusiona con *merge commit* (no *squash*) para conservar un commit por fase. Después se sincroniza con `upstream` (`DesiList753`). |
| — | Previas (memoria del proyecto) | Rutas planas, marca por organización como datos, **una sola cadena `SecurityAuditLog` global** con `organizationId` sellado en cada eslabón. |
| — | *[val.]* Fuera del plan | Las fases **R** (reporte de robo), **C** (conductores secundarios) y **D** (importación/exportación e invitaciones) y la antigua **D12** (veredicto ante robo o bloqueo) no forman parte del marco del PDF. Son funciones del producto y no se documentan aquí ni en la tesina. *[impl.]* No se implementan: la rama `feat/seguridad` se rehízo desde `main` solo con las fases de este plan, y el código anterior de R y C se descartó. *[impl.]* Las invitaciones y solicitudes de ingreso llegaron después desde `main` como funciones del producto. No son propuestas del marco, pero quedaron bajo sus controles (ver riesgo 11 de la sección 4). |
| — | *[val.]* Anclaje externo | **No se implementa** el anclaje diario de la cadena por correo. El truncamiento de la cola de la cadena por un superusuario queda como **limitación declarada** (capítulo 5.4) y como trabajo futuro. |

---

## 1. Diagnóstico de `main` frente al PDF

### 1.1 Brechas por requerimiento

| Req. | Qué exige el PDF | Qué hay en `main` | Brecha |
|------|------------------|-------------------|--------|
| RT-01 / RQ-05 | Token efímero firmado, TTL ≤ 5 min, `jti` de un solo uso en `UsedNonce` | [src/lib/qr.ts](../src/lib/qr.ts): formato propio `sigte:v1:<vehicleId>:<iat>:<hmac>` con TTL de 5 min y `timingSafeEqual` | Falta `jti`, la tabla de nonces y el consumo atómico. El QR se puede reutilizar durante 5 min. |
| RT-02 / RQ-06 | RBAC del lado del servidor, anti-BOLA/BFLA | `withTenant`/`withPlatform` en [src/lib/api.ts](../src/lib/api.ts) revalidan rol y membresía en BD en cada petición. [src/proxy.ts](../src/proxy.ts) protege las páginas. | Cubierto en lo esencial. Faltan la validación del formato de los IDs y los eventos `RBAC_DENIED`. |
| RT-03 / RQ-03 | La caseta recibe solo veredicto, nombre minimizado y patente | `/api/access/lookup` devuelve el `owner` completo (nombre, correo, credencial, rol), `openInfractions` y la patente. `/guard/search` busca por nombre o correo. | No se cumple. |
| RT-04 / RQ-10 | UUID v4, AES-256-GCM e índice ciego | `cuid()` en todos los modelos. `Vehicle.plate` y `User.rut` en texto claro. La patente aparece en claro en notificaciones y en `AuditLog.detail`. | No se cumple. |
| RT-05 | Depuración programada (≥ 3 años) | No existe | Falta completa. |
| RT-06 / RQ-04 | Cadena HMAC con `K_audit`, append-only y triggers | `AuditLog` plano, editable y sin cadena | Falta completa. |
| RT-07 / RQ-07 | Rate limit + CAPTCHA al 2° fallo | Solo bloqueo por cuenta (5 intentos, 15 min) en el login | Falta, y se rediseña según D2. |
| RT-08 | HTTPS/TLS, HSTS, CSP, cifrado de volumen | HSTS sin `preload` y sin CSP. Neon cifra en reposo (gestionado por el proveedor). | Parcial. |
| RT-09 / RQ-09 | SAST + SCA + secretos en CI | [ci.yml](../.github/workflows/ci.yml) corre tsc, lint, test y build | Faltan SCA, SAST y detección de secretos. |
| RQ-08 | Conmutación LPR → QR en ≤ 5 s | Sin LPR. El guardia ya tiene modos QR, patente y credencial. | Falta el endpoint y el heartbeat. |

### 1.2 Defectos encontrados (se corrigen como parte del plan)

1. **Clave HMAC del QR vacía.** `const SECRET = process.env.QR_SECRET ?? requireSecret(...)`. Con `QR_SECRET=""` (valor de `.env.example`), `??` no cae al respaldo porque `""` no es nulo, así que los QR se firman con una clave vacía.
2. **El QR no se valida al registrar el acceso.** [src/app/guard/page.tsx:77-82](../src/app/guard/page.tsx#L77-L82) envía `vehicleId` con `method: "QR"`. `POST /api/access` registra sin volver a verificar el token, por lo que **ningún control anti-replay sirve** mientras no se cambie este flujo.
3. **Los borrados en cascada destruyen evidencia.** `DELETE /api/vehicles/[id]` y la baja de un usuario de la organización (`vehicle.deleteMany`) eliminan en cascada `AccessLog` e `Infraction`, lo que contradice RT-05 (retención) y RT-06 (no repudio).
4. **El quality gate de QA siempre aprueba.** [qa-quality-gate.yml](../.github/workflows/qa-quality-gate.yml) ejecuta `newman ... --suppress-exit-code` sin un servidor levantado e imprime "APROBADO".
5. **Benchmark LPR simulado.** [qa-tests/test_lpr_benchmark.py](../qa-tests/test_lpr_benchmark.py) usa `time.sleep(random.uniform(...))`. No mide el sistema y no sirve como evidencia del capítulo 5.
6. **Datos personales en registros secundarios.** `Notification.message` ("Vehículo ABCD12 ingresó…", "Patente ABCD12: …") y `AuditLog.detail` (`{ plate }`, `{ email }`) guardan patentes y correos en claro.
7. **IDs sin validar.** Con `@db.Uuid`, un `id` mal formado en una ruta provocaría un error de Prisma (P2023 → 500). Hay que validarlo con Zod y responder 400.
8. *[rev.]* **Los borrados de bloques y las FK opcionales chocan con los triggers.** `DELETE /api/parking/[id]` hace un borrado físico. Como `AccessLog.blockId`, `AccessLog.userId` y `AccessLog.guardId` son relaciones opcionales sin `onDelete` explícito, Prisma aplica `SET NULL`. Ese `UPDATE` implícito sobre `AccessLog` lo rechazaría el trigger de la Fase 3 (error 500).
9. *[rev.]* **La ocupación del guardia expone datos de contacto.** [src/app/guard/occupancy/page.tsx](../src/app/guard/occupancy/page.tsx) carga `GET /api/vehicles?inside=true`, que no filtra por rol, y filtra en el cliente por patente, nombre y **correo**.
10. *[rev.]* **El seed borra evidencia.** [prisma/seed.ts:387-388](../prisma/seed.ts#L387-L388) ejecuta `accessLog.deleteMany` e `infraction.deleteMany` y crea registros sin pasar por la cadena.

---

## 2. Plan por fases

*[val.]* Cada fase es un commit `feat(sec-<n>): …` en la rama `feat/seguridad`, que llega a `main` en un PR (D11). Las fases 0 y 1 bloquean al resto, y de ahí en adelante el orden refleja dependencias.

| Fase | Tema | Req. | Depende de | Tamaño |
|------|------|------|------------|--------|
| 0 | Migración a UUID v4 | RT-04 | — | L |
| 1 | Secretos y configuración | RT-04/06/08 | — | S |
| 2 | Borrado lógico y protección de la evidencia | RT-05/06 | 0 | M |
| 3 | Bitácora encadenada y triggers append-only | RT-06, RQ-04 | 0, 1, 2 | L |
| 4 | Eventos de seguridad (`SecurityEvent`) | RQ-07 | 0, 1 | S |
| 5 | Cifrado de patente y RUT + índice ciego | RT-04, RQ-10 | 0, 1 | L |
| 6 | QR efímero de un solo uso | RT-01, RQ-05 | 3, 4, 5 | M |
| 7 | Minimización en caseta y enmascaramiento | RT-03, RQ-03 | 5, 6 | M |
| 8 | Rate limiting por capas + Turnstile | RT-07, RQ-01/07 | 4 | L |
| 9 | Integración LPR y resiliencia | RQ-08, RT-04 | 3, 5, 7, 8 | L |
| 10 | Retención y depuración (Vercel Cron) | RT-05, RQ-10 | 2, 3 | M |
| 11 | Cabeceras, CSP, cookies, TLS y BD | RT-08 | 8 | M |
| 12 | Compuertas DevSecOps en CI | RT-09, RQ-09 | — | S |
| 13 | Suite de validación (capítulo 5) | RQ-01…10 | todas | M |

---

## Fase 0 — Migración a UUID v4 (D5)

### Esquema

En [prisma/schema.prisma](../prisma/schema.prisma), todos los modelos con `id` pasan a:

```prisma
id String @id @default(uuid()) @db.Uuid
```

Todas las columnas que referencian IDs llevan `@db.Uuid`: las FK (`organizationId`, `userId`, `ownerId`, `vehicleId`, `guardId`, `blockId`, `eventId`, `planId`, `actorId`, `createdById`, `resolvedById`, `currentBlockId`, `defaultBlockId`) y las referencias sin relación (`User.lastOrganizationId`). `AuditLog.entityId` queda como `String` porque es polimórfico; la migración la reescribe igualmente.

### Migración SQL (escrita a mano)

`prisma migrate dev --create-only --name uuid_v4` genera un DROP/CREATE. Hay que **reemplazar el cuerpo** por una conversión que preserve los datos, dentro de una sola transacción:

```sql
-- 1) Tablas de correspondencia old→new (una por modelo con id)
CREATE TEMP TABLE map_user  AS SELECT id AS old, gen_random_uuid() AS new FROM "User";
CREATE TEMP TABLE map_org   AS SELECT id AS old, gen_random_uuid() AS new FROM "Organization";
-- … Plan, Membership, Vehicle, ParkingBlock, ParkingEvent, AccessLog,
--   Infraction, Notification, AuditLog, PasswordResetToken

-- 2) Eliminar todas las FK (los nombres salen de \d "Tabla" o de las migraciones previas)
ALTER TABLE "Vehicle" DROP CONSTRAINT "Vehicle_ownerId_fkey";
-- … todas

-- 3) Reescribir PK y FK con las tablas de correspondencia
UPDATE "User" t SET id = m.new::text FROM map_user m WHERE t.id = m.old;
UPDATE "Vehicle" t SET "ownerId" = m.new::text FROM map_user m WHERE t."ownerId" = m.old;
-- … cada par (tabla, columna)

-- 4) Referencias sin FK
UPDATE "User" t SET "lastOrganizationId" = m.new::text FROM map_org m WHERE t."lastOrganizationId" = m.old;
UPDATE "AuditLog" a SET "entityId" = m.new::text FROM map_user m
  WHERE a.entity = 'USER' AND a."entityId" = m.old;   -- repetir por cada AuditEntity

-- 5) Cambiar el tipo a uuid
ALTER TABLE "User" ALTER COLUMN id TYPE uuid USING id::uuid;
-- … todas las columnas marcadas @db.Uuid

-- 6) Recrear las FK con las mismas reglas ON DELETE (salvo los cambios de la Fase 2)
```

Validación posterior: `pnpm prisma migrate diff --from-migrations prisma/migrations --to-schema-datamodel prisma/schema.prisma --shadow-database-url $SHADOW_URL` debe reportar **sin diferencias**.

### Código

- **Validación de IDs**: helper `idParam = z.string().uuid()` en [src/lib/api.ts](../src/lib/api.ts) y `withTenant` acepta `opts.params` (schema Zod) para validar `ctx.params` antes del handler y responder 400 en vez de 500. Todos los `searchParams` que son IDs (`vehicleId`, `blockId`) pasan por el mismo schema.
- [prisma/seed.ts](../prisma/seed.ts) y [scripts/create-super-admin.ts](../scripts/create-super-admin.ts): revisar los IDs fijos y quitarlos si existen.
- Tests: los mocks de [src/test/prisma.ts](../src/test/prisma.ts) que usan IDs como `"u1"` pasan a usar UUID fijos (`"00000000-0000-4000-8000-000000000001"`) porque la validación de parámetros los rechazará.

### Efectos de despliegue

- **Todas las sesiones quedan inválidas** (el `sub` del JWT es el cuid anterior y `resolveActor` no lo encontrará): todos deben iniciar sesión de nuevo. Hay que avisarlo.
- Los QR emitidos dejan de servir (duran 5 min).
- Hacer un respaldo de Neon (rama o *point-in-time*) justo antes de ejecutar.

---

## Fase 1 — Secretos y configuración

### [src/lib/env.ts](../src/lib/env.ts)

Agregar `requireKey(name, { bytes: 32 })`, que decodifica hex o base64, exige al menos 32 bytes en producción y en desarrollo deriva un valor determinista **solo** si `NODE_ENV !== "production"`. Las cadenas vacías se tratan como ausentes, lo que corrige el defecto 1.

```ts
export function requireKey(name: string, opts = { bytes: 32 }): Buffer {
  const raw = process.env[name]?.trim();
  if (!raw) {
    if (process.env.NODE_ENV === "production") throw new Error(`Falta ${name}`);
    return createHash("sha256").update(`dev-only:${name}`).digest();
  }
  const buf = /^[0-9a-f]+$/i.test(raw) ? Buffer.from(raw, "hex") : Buffer.from(raw, "base64");
  if (buf.length < opts.bytes) throw new Error(`${name} debe tener al menos ${opts.bytes} bytes`);
  return buf;
}
```

### Variables (actualizar [.env.example](../.env.example) y Vercel)

| Variable | Uso | Generación |
|----------|-----|------------|
| `DATABASE_URL` | Conexión de la app con el **rol restringido** `sigte_app` (Fase 3), con `sslmode=require` | Neon |
| `DIRECT_URL` | Conexión del **propietario** para `prisma migrate` (`directUrl` del datasource) | Neon |
| `JWT_SECRET` | Firma de la sesión | `openssl rand -hex 32` |
| `QR_SECRET` | Firma de los QR. **Obligatoria**, sin respaldo en `JWT_SECRET` | `openssl rand -hex 32` |
| `DATA_ENCRYPTION_KEY` | AES-256-GCM (patente, RUT) | `openssl rand -hex 32` |
| `DATA_ENCRYPTION_KEY_ID` | Versión de la clave para rotación (`k1`) | manual |
| `BLIND_INDEX_KEY` | HMAC del índice ciego y de las referencias seudónimas (`actorRef`, `sessionRef`) | `openssl rand -hex 32` |
| `AUDIT_HMAC_KEY` | `K_audit` de la cadena. Debe ser distinta de todas las demás | `openssl rand -hex 32` |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` / `TURNSTILE_SECRET_KEY` | Turnstile. En dev/CI, las claves de prueba de Cloudflare (`1x00000000000000000000AA` / `1x0000000000000000000000000000000AA`) | Cloudflare |
| *[rev.]* `ANON_COOKIE_KEY` | Firma HMAC de la cookie de sesión anónima `__Host-sigte_anon` (Fase 8). Clave propia, para no reutilizar `JWT_SECRET` con otro propósito | `openssl rand -hex 32` |
| `CRON_SECRET` | Autenticación de Vercel Cron | `openssl rand -hex 32` |

*[rev.]* El `datasource` de [prisma/schema.prisma](../prisma/schema.prisma) hoy solo tiene `url`. Hay que agregar `directUrl = env("DIRECT_URL")` (y la variable en CI). Si `DATABASE_URL` apunta al *pooler* de Neon, debe llevar `pgbouncer=true` para que Prisma no use *prepared statements*. Las transacciones interactivas y `pg_advisory_xact_lock` funcionan en modo transacción.

*[rev.]* La validación de arranque vive en `src/instrumentation.ts` (`assertKeys()` de `src/lib/keys.ts`): exige todas las claves, ≥ 32 bytes y que sean distintas entre sí y de `JWT_SECRET`. Las claves se cargan de forma diferida para no romper `next build`.

Reglas: en Vercel, todas como *Sensitive*; claves distintas por entorno (Preview ≠ Production); nunca en el repositorio. *[val.]* `requireKey` se invoca la primera vez que se usa cada clave (caché por proceso, `key()` en `src/lib/keys.ts`), no al cargar el módulo. El fallo temprano lo da `assertKeys()` en `instrumentation.ts`: un despliegue sin claves falla al arrancar el servidor sin romper `next build`.

---

## Fase 2 — Borrado lógico y protección de la evidencia

Esta fase es prerequisito de RT-06: los registros probatorios no pueden desaparecer por cascada.

- `Vehicle.archivedAt DateTime?`. `DELETE /api/vehicles/[id]` pasa a hacer `update({ archivedAt: now, authorized: false, currentBlockId: null })` y deja la entrada en `AuditLog`. Todas las consultas de vehículos filtran `archivedAt: null`; conviene un helper `activeVehicle(orgId)` en `src/lib/vehicles.ts`.
- La baja de un usuario de la organización ([src/app/api/users/[id]/route.ts:107](../src/app/api/users/[id]/route.ts#L107)) archiva sus vehículos en lugar de `deleteMany`.
- *[rev.] D10* `ParkingBlock.archivedAt DateTime?`. `DELETE /api/parking/[id]` pasa a `update({ archivedAt: now, active: false })`, con la misma reubicación actual de los vehículos que están dentro al bloque por defecto. `GET /api/parking`, la ocupación, los selectores de bloque y las reglas de ingreso filtran `archivedAt: null`. Como `@@unique([organizationId, name])` impediría reutilizar el nombre de un bloque archivado, al archivar se renombra a `"<nombre> (archivado <fecha> · <4 primeros caracteres del id>)"` (`archivedName` en `src/lib/archive.ts`). *[val.]* El sufijo del id evita el choque de unicidad si se archivan dos bloques con el mismo nombre el mismo día.
- Relaciones: **todas** las FK de las tablas probatorias pasan a `onDelete: Restrict` explícito, para que ninguna operación genere un `UPDATE` implícito (`SET NULL`) que choque con los triggers. Son `AccessLog.vehicle`, `AccessLog.user`, `AccessLog.guard`, `AccessLog.block`, `Infraction.vehicle`, `Infraction.user`, `Infraction.resolvedBy` y `AuditLog.actor`. Sus borrados solo ocurren por la depuración (Fase 10).
- *[rev.]* Unicidad de patente con archivados: Prisma 6.19 no modela índices únicos parciales. Si se crean a mano, `migrate dev` los detecta como *drift*, puede generar un `DROP INDEX` y la validación "sin diferencias" de la Fase 0 nunca pasa. En su lugar se usa una columna que Prisma sí modela:

  ```prisma
  model Vehicle {
    plateIndex       String          // siempre presente (búsqueda de históricos)
    activePlateIndex String?         // = plateIndex si está activo; null al archivar
    @@unique([organizationId, activePlateIndex])
    @@index([organizationId, plateIndex])
  }
  ```

  PostgreSQL no compara los `NULL` en un índice único, así que varios vehículos archivados pueden compartir patente y solo uno activo puede tenerla. Al archivar se pone `activePlateIndex: null`. Las búsquedas de vehículos activos usan `findUnique({ organizationId_activePlateIndex })`.

---

## Fase 3 — Bitácora encadenada `SecurityAuditLog` (RT-06 / RQ-04)

### Modelo (sin FK, para que ninguna cascada lo toque)

```prisma
model SecurityAuditLog {
  id             String   @id @default(uuid()) @db.Uuid
  sequence       BigInt   @unique
  organizationId String?  @db.Uuid      // sellado en el payload; null = evento de plataforma
  eventType      String                 // ACCESS_REGISTERED, INFRACTION_CREATED, ...
  actorRef       String                 // HMAC(BLIND_INDEX_KEY, "actor:"+userId|deviceId)
  subjectRef     String?  @db.Uuid      // id de la fila de negocio (AccessLog, Infraction…)
  payload        Json                   // canónico, sin PII (solo UUID, enums, digests)
  prevHash       String
  hash           String   @unique
  createdAt      DateTime @default(now())

  @@index([organizationId, sequence])
}
```

### `src/lib/audit-chain.ts` (nuevo, escrito sobre `main`)

- `canonicalStringify` se mantiene (ordena las claves recursivamente).
- Fórmula: `H_n = HMAC-SHA256(K_audit, canonical({sequence, eventType, organizationId, actorRef, subjectRef, payload, createdAt}) ‖ "|" ‖ H_{n-1})`.
- Génesis: `H_0 = HMAC-SHA256(K_audit, "SIGTE-GENESIS-v1")`. No se puede recalcular sin la clave.
- **Concurrencia** (riesgo de bifurcación: dos inserciones simultáneas podrían leer el mismo último eslabón). el eslabón se agrega **dentro de la transacción del hecho de negocio**, después de tomar un candado transaccional.

  ```ts
  export async function appendChain(tx: Prisma.TransactionClient, ev: ChainEvent) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(727274)`; // serializa los anexos
    const last = await tx.securityAuditLog.findFirst({ orderBy: { sequence: "desc" } });
    const sequence = (last?.sequence ?? 0n) + 1n;
    const prevHash = last?.hash ?? GENESIS_HASH;
    const createdAt = new Date();
    const hash = computeChainHash(prevHash, { ...ev, sequence, createdAt });
    return tx.securityAuditLog.create({ data: { ...ev, sequence, prevHash, hash, createdAt } });
  }
  ```

  `pg_advisory_xact_lock` funciona con el pooler de Neon en modo transacción. El costo es una espera serializada de pocos milisegundos por anexo, aceptable para el volumen de una portería (se mide en RQ-01).
- **Digest de la fila de negocio**: cada evento guarda `rowDigest = SHA-256(canonical(fila))`. `verifyRows()` recalcula el digest de las filas actuales de `AccessLog` e `Infraction` y lo compara con el último sellado. Así se detecta la manipulación de las tablas de negocio aunque no sean la cadena.

### Qué se encadena

| Evento | Origen | Payload |
|--------|--------|---------|
| `ACCESS_REGISTERED` | `POST /api/access`, `POST /api/access/lpr`, *[rev.]* `POST /api/vehicles/[id]/move` (crea `AccessLog` `MANUAL` directamente) | accessLogId, vehicleId, method, direction, authorized, blockId, lprDeviceId?, rowDigest |
| `INFRACTION_CREATED` / `INFRACTION_STATUS_CHANGED` | `/api/infractions`, `/api/infractions/[id]` | infractionId, vehicleId, type, status, rowDigest |
| `ADMIN_ACTION` | cada `AuditLog` creado | auditLogId, action, entity, entityId, rowDigest |
| `QR_REPLAY`, `LPR_KEY_INVALID`, `PII_VIEW` | Fase 4 (severidad alta) | refs seudónimas |
| `DATA_PRUNING` | Fase 10 | conteos y fecha de corte (`cutoff`) |

`auditData()` se reemplaza por `recordAudit(tx, input)`, que crea el `AuditLog` y el eslabón en la misma transacción. Las 25 llamadas actuales (18 archivos, sin contar tests) migran a la nueva función. Varias usan hoy `$transaction([...])` en modo arreglo (por ejemplo [src/app/api/parking/[id]/route.ts](../src/app/api/parking/[id]/route.ts)) y pasan a transacción interactiva, porque `appendChain` necesita leer el último eslabón dentro del candado. El mock de [src/test/prisma.ts](../src/test/prisma.ts) ya admite ambas formas; hay que agregarle `securityAuditLog` y `$executeRaw`.

*[rev.]* **Seed y laboratorio.** Con los triggers, el `deleteMany` de `AccessLog`/`Infraction` en [prisma/seed.ts](../prisma/seed.ts) falla. El seed pasa a exigir una base vacía (aborta si existen accesos) y el reinicio del laboratorio se hace con `prisma migrate reset` usando `DIRECT_URL` (propietario). Los accesos e infracciones de ejemplo se crean con los mismos helpers (`recordAudit`/`appendChain`) para que `verifyChain` y `verifyRows` pasen sobre los datos sembrados.

### Triggers append-only (migración SQL)

```sql
CREATE FUNCTION sigte_forbid() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'SIGTE: % prohibido sobre %', TG_OP, TG_TABLE_NAME USING ERRCODE = 'P0001'; END $$;

CREATE TRIGGER sal_no_update BEFORE UPDATE OR DELETE ON "SecurityAuditLog"
  FOR EACH ROW EXECUTE FUNCTION sigte_forbid();
CREATE TRIGGER sal_no_truncate BEFORE TRUNCATE ON "SecurityAuditLog"
  FOR EACH STATEMENT EXECUTE FUNCTION sigte_forbid();

-- AccessLog: nunca UPDATE; DELETE solo pasada la retención
CREATE FUNCTION sigte_accesslog_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN RAISE EXCEPTION 'SIGTE: AccessLog es de solo inserción'; END IF;
  IF OLD."timestamp" > now() - interval '3 years' THEN
    RAISE EXCEPTION 'SIGTE: AccessLog dentro del periodo de retención';
  END IF;
  RETURN OLD;
END $$;
CREATE TRIGGER accesslog_guard BEFORE UPDATE OR DELETE ON "AccessLog"
  FOR EACH ROW EXECUTE FUNCTION sigte_accesslog_guard();

-- Infraction: solo cambian status/resolución; columnas probatorias inmutables
-- [val.] DELETE solo de infracciones CERRADAS con resolución de más de 3 años
-- (la misma regla de la Fase 10). Una infracción abierta no se borra nunca.
CREATE FUNCTION sigte_infraction_guard() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."status" NOT IN ('RESOLVED', 'DISMISSED')
       OR COALESCE(OLD."resolvedAt", OLD."createdAt") > now() - interval '3 years' THEN
      RAISE EXCEPTION 'SIGTE: Infraction abierta o dentro del periodo de retención'; END IF;
    RETURN OLD;
  END IF;
  IF (NEW."id", NEW."vehicleId", NEW."userId", NEW."guardId", NEW."type", NEW."description", NEW."createdAt", NEW."organizationId", NEW."evidenceUrl")
     IS DISTINCT FROM
     (OLD."id", OLD."vehicleId", OLD."userId", OLD."guardId", OLD."type", OLD."description", OLD."createdAt", OLD."organizationId", OLD."evidenceUrl")
  THEN RAISE EXCEPTION 'SIGTE: campos probatorios de Infraction son inmutables'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER infraction_guard BEFORE UPDATE OR DELETE ON "Infraction"
  FOR EACH ROW EXECUTE FUNCTION sigte_infraction_guard();

-- AuditLog: mismo patrón que AccessLog (UPDATE prohibido; DELETE solo pasada la retención)
```

Nota: el `Vehicle.currentBlockId` que se actualiza en cada acceso vive en `Vehicle`, no en `AccessLog`, así que no choca con el trigger.

### Separación de privilegios en BD (`prisma/sql/roles.sql`, ejecución manual por entorno)

```sql
CREATE ROLE sigte_app LOGIN PASSWORD '<desde Vercel>';
GRANT USAGE ON SCHEMA public TO sigte_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO sigte_app;
REVOKE UPDATE, DELETE, TRUNCATE ON "SecurityAuditLog" FROM sigte_app;
REVOKE TRUNCATE ON "AccessLog", "Infraction", "AuditLog" FROM sigte_app;
-- [val.] Las bitácoras nunca se actualizan: sin UPDATE (RT-06 pide INSERT/SELECT).
REVOKE UPDATE ON "AccessLog", "AuditLog" FROM sigte_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO sigte_app;
```

*[val.]* Permisos efectivos de `sigte_app` sobre las tablas probatorias: `SecurityAuditLog`, solo `SELECT`/`INSERT`; `AccessLog` y `AuditLog`, `SELECT`/`INSERT` y un `DELETE` que el trigger limita a lo que superó la retención (lo usa solo la depuración de la Fase 10); `Infraction`, además, `UPDATE` del estado de resolución (el trigger protege las columnas probatorias). Es la forma más cercana a «INSERT/SELECT» del PDF que deja convivir la retención con la inmutabilidad.

La app usa `sigte_app` (`DATABASE_URL`). Las migraciones usan el propietario (`DIRECT_URL`), así que `sigte_app` no puede desactivar triggers (`ALTER TABLE ... DISABLE TRIGGER` exige ser propietario). Un superusuario sí podría hacerlo. Para ese caso está el HMAC con `K_audit`, que detecta cualquier alteración o eliminación **intermedia**. *[val.]* Sin anclaje externo, la eliminación de los **últimos** eslabones (truncamiento de la cola) no se detecta: es una limitación declarada.

### Verificación

- `src/lib/audit-chain.ts → verifyChain(prisma, { batch: 1000 })` recorre por `sequence` en lotes y devuelve `{ valid, count, headSequence, headHash, brokenAt?, reason? }`.
- *[rev.]* `/api/platform/audit/verify` (`withPlatform`): `POST` verifica la cadena y los digests de filas y sella el resultado como eslabón `CHAIN_VERIFIED`; `GET` devuelve el último resultado. Se separan porque verificar escribe en la cadena y un `GET` no debe tener efectos. `pnpm audit:verify` hace lo mismo desde la terminal (sin sellar).
- *[val.]* **Filas que faltan.** Una fila sellada que ya no existe se acepta como depurada **solo si su fecha probatoria es anterior al `cutoff` de un eslabón `DATA_PRUNING` posterior a su sello**. *[impl.]* La fecha probatoria (`timestamp`, `resolvedAt ?? createdAt` o `createdAt`) va sellada en el payload como `at`, protegida por el HMAC; en sellos sin `at` se usa la fecha del sello, que nunca es anterior a la probatoria. Así también se cubren filas con fecha antigua selladas después (seed o datos sintéticos de RQ-10). En cualquier otro caso se reporta como `missing`. No basta con que el sello sea anterior al último `DATA_PRUNING`: así, borrar una fila reciente con los triggers desactivados pasaría inadvertido después de cualquier depuración, y RQ-04 no se cumpliría. *[impl.]* Corregido en `verifyRows` (`src/lib/audit-chain.ts`).
- *[rev.]* El digest de cada tabla usa una **lista explícita y versionada de columnas** (`DIGEST_FIELDS`, `digestV` en el payload): agregar columnas en migraciones posteriores no invalida los digests ya sellados.
- En `/platform/audit` se agrega el botón "Verificar integridad" y el último resultado del cron. En `/admin/audit` (organización) se muestra solo el estado de la última verificación global, sin detalles de otras organizaciones.

---

## Fase 4 — `SecurityEvent` (RQ-07)

```prisma
enum SecurityEventType {
  AUTH_FAILURE CAPTCHA_REQUIRED CAPTCHA_FAILED CAPTCHA_PASSED
  RATE_LIMITED GLOBAL_CAPTCHA_ON QR_INVALID QR_EXPIRED QR_REPLAY
  RBAC_DENIED TENANT_DENIED LPR_KEY_INVALID LPR_OFFLINE LPR_ONLINE PII_VIEW
}
enum SecuritySeverity { LOW MEDIUM HIGH CRITICAL }

model SecurityEvent {
  id             String            @id @default(uuid()) @db.Uuid
  type           SecurityEventType
  severity       SecuritySeverity
  organizationId String?           @db.Uuid
  sessionRef     String?           // HMAC(BLIND_INDEX_KEY, "session:"+sid)
  actorRef       String?           // HMAC(BLIND_INDEX_KEY, "actor:"+userId)
  ipRef          String?           // HMAC(BLIND_INDEX_KEY, "ip:"+ip) — solo forense, NUNCA para limitar tasa
  route          String
  detail         Json?             // códigos normalizados, sin PII
  createdAt      DateTime          @default(now())

  @@index([organizationId, createdAt])
  @@index([type, createdAt])
}
```

*[val.]* `AUTH_LOCKED` sale del enum porque ya no hay bloqueo de cuenta (Fase 8). `CRITICAL` existe en el código y se documenta. *[impl.]* Los valores de las fases R y C (`STOLEN_VEHICLE_ACCESS_ATTEMPT`, `ACCESS_OVERRIDDEN`, `DRIVER_VERIFY_FAILED`) se quitaron del enum.

- `src/lib/security-events.ts → recordSecurityEvent(input)`: es *best-effort* (un fallo al registrar nunca rompe la petición). Los eventos `HIGH` y `CRITICAL` también se encadenan (Fase 3).
- `withTenant`/`withPlatform` registran `RBAC_DENIED` (rol insuficiente) y `TENANT_DENIED` (membresía inactiva o de otra organización).
- `src/lib/crypto.ts` aporta `pseudonymRef(kind, value)` para `sessionRef`, `actorRef` e `ipRef`.
- Vista: `GET /api/platform/security-events` (SUPER_ADMIN, filtros por tipo y organización) y una pestaña en `/platform/audit`.

---

## Fase 5 — Cifrado de patente y RUT + índice ciego (RT-04 / D1)

### `src/lib/crypto.ts`

```ts
// Formato almacenado: "v1:<keyId>:<iv b64url>:<ciphertext b64url>:<tag b64url>"
export function encryptField(plaintext: string, aad: string): string;
export function decryptField(stored: string, aad: string): string; // lanza si el tag no cuadra
export function blindIndex(kind: "plate" | "rut", value: string, scope?: string): string;
export function pseudonymRef(kind: "actor" | "session" | "ip", value: string): string;
```

- AES-256-GCM con IV aleatorio de 12 bytes por registro, tag de 16 bytes y una **AAD que liga el texto cifrado a su fila** (`vehicle:<id>:plate`, `user:<id>:rut`). Copiar el texto cifrado a otra fila hace fallar el descifrado. El `id` (UUID) se genera en la app con `crypto.randomUUID()` antes del `create`.
- Índice ciego: `HMAC-SHA256(BLIND_INDEX_KEY, "plate:" + organizationId + ":" + normalize(plate))`. Para patentes, **el ámbito es la organización**, de modo que la misma patente en dos organizaciones produce índices distintos y no se pueden correlacionar entre tenants. El RUT es global (`User` es global): `"rut:" + normalizeRut(rut)`.
- `normalizePlate` (mayúsculas, sin espacios, guiones ni puntos) y `normalizeRut` (sin puntos, guion ni ceros a la izquierda, DV en mayúscula) en [src/lib/rut.ts](../src/lib/rut.ts) y en `src/lib/masking.ts`.

### Esquema

```prisma
model Vehicle {
  // plate String  → eliminado
  plateCipher      String
  plateIndex       String
  activePlateIndex String?                 // unicidad entre activos (Fase 2)
  @@unique([organizationId, activePlateIndex])
  @@index([organizationId, plateIndex])
}
model User {
  // rut String? @unique → eliminado
  rutCipher String?
  rutIndex  String? @unique
}
```

### Migración de datos en tres pasos

1. Migración A: agregar `plateCipher`, `plateIndex`, `rutCipher` y `rutIndex` como **nulables**.
2. Script `scripts/encrypt-pii.ts` (idempotente, por lotes de 500): lee `plate`/`rut`, escribe el cifrado y el índice, y verifica el ida y vuelta (descifrar = original) antes de confirmar cada lote.
3. Migración B: `NOT NULL` en `plateCipher` y `plateIndex`, eliminar `plate` y `rut`, y crear el único `(organizationId, activePlateIndex)`.

### Capa de acceso (para que las rutas no usen cripto directamente)

`src/lib/pii.ts`:

- `plateWhere(organizationId, plate)` devuelve `{ organizationId_activePlateIndex: { organizationId, activePlateIndex } }` (para `findUnique` de activos). `plateHistoryWhere` usa `plateIndex` e incluye archivados.
- `vehicleCreateData(organizationId, plate)` devuelve `{ id, plateCipher, plateIndex, activePlateIndex }`.
- `readPlate(vehicle)` y `readRut(user)` descifran en el servidor.
- `toVehicleDTO(vehicle, view: "admin" | "guard" | "owner")` decide qué se devuelve (Fase 7).

### Cambios por archivo

| Archivo | Cambio |
|---------|--------|
| [src/app/api/vehicles/route.ts](../src/app/api/vehicles/route.ts) | Alta con `vehicleCreateData`. *[rev.]* Búsqueda: si `q` normalizado cumple `^[A-Z0-9]{4,8}$`, se agrega la condición de índice **exacto** (sin limitarse a `AA1234`/`AAAA12`, para no excluir motos ni otros formatos). Para ADMIN se combina con `OR` sobre el nombre del dueño (`contains`). Se eliminan los `contains` sobre patente, correo y RUT. |
| *[rev.]* [src/app/api/infractions/route.ts](../src/app/api/infractions/route.ts) (POST) | El alta por patente (hoy `findUnique({ organizationId_plate })`) pasa a `plateWhere`. |
| *[rev.]* [prisma/seed.ts](../prisma/seed.ts) | El `upsert` por `organizationId_plate` pasa a `vehicleCreateData`/`plateWhere`. |
| [src/app/api/users/route.ts](../src/app/api/users/route.ts) | Si `q` es un RUT válido se busca por `rutIndex` exacto; si no, por nombre o correo. El listado devuelve `maskRut(readRut(u))`. |
| [src/app/api/users/[id]/route.ts](../src/app/api/users/[id]/route.ts) | El detalle para editar entrega el RUT completo a ADMIN y registra `PII_VIEW`. Al editar el RUT se recalculan el cifrado y el índice. |
| [src/app/api/auth/register/route.ts](../src/app/api/auth/register/route.ts) | La colisión de RUT pasa a ser `findUnique({ rutIndex })`; la comparación "el RUT no coincide con el de tu cuenta" se hace por índice. |
| `/api/auth/me`, `/user` | El titular ve su propio RUT completo (descifrado). |
| `/api/access` (GET y CSV) | Se descifra la patente en el servidor, también para GUARD (D7). El CSV exige `REPORTS`. |
| [src/app/api/access/route.ts](../src/app/api/access/route.ts), [src/app/api/infractions/route.ts](../src/app/api/infractions/route.ts) | Los mensajes de `Notification` usan `maskPlate(...)`, nunca la patente en claro. |
| `AuditLog.detail` (vehicles, infractions, users) | `{ plate }` pasa a `{ vehicleId, plate: maskPlate(p) }`; `{ email }` pasa a `{ userId, email: maskEmail(e) }`. |

### Rotación de claves

- AES: `DATA_ENCRYPTION_KEY_ID` en cada valor. Para rotar se agrega `DATA_ENCRYPTION_KEY_K2`, se cambia el ID activo a `k2` y `scripts/reencrypt-pii.ts` reescribe por lotes. El descifrado acepta ambas claves durante la transición.
- Índice ciego: rotarlo exige recalcular todos los índices (mismo script). Solo se hace si se compromete la clave.

---

## Fase 6 — QR efímero de un solo uso (RT-01 / RQ-05)

### Token (reemplaza a [src/lib/qr.ts](../src/lib/qr.ts))

JWT HS256 firmado con `jose` y `QR_SECRET`:

```ts
// header: { alg: "HS256", typ: "sigte-qr+jwt" }
// claims: { sub: vehicleId, org: organizationId, jti: randomUUID(), iat, exp: iat + 300,
//           iss: JWT_ISSUER, aud: "sigte.qr" }
export async function signQrToken(v: { vehicleId: string; organizationId: string }): Promise<{ token: string; jti: string; expiresAt: Date }>;
export async function verifyQrToken(token: string, organizationId: string):
  Promise<{ ok: true; vehicleId: string; jti: string; expiresAt: Date } | { ok: false; error: "invalido" | "expirado" | "otra_org" }>;
```

`jwtVerify` usa `algorithms: ["HS256"]` (rechaza `alg: none` y otros), `audience`, `issuer`, `typ` y `clockTolerance: 5`. La comparación de la firma la hace `jose` en tiempo constante.

### Tabla de nonces

```prisma
model UsedNonce {
  id             String   @id @default(uuid()) @db.Uuid
  jti            String   @unique @db.Uuid
  organizationId String   @db.Uuid
  vehicleId      String   @db.Uuid
  guardRef       String
  expiresAt      DateTime
  consumedAt     DateTime @default(now())
  @@index([expiresAt])
}
```

### Flujo

1. **Emisión** `GET /api/qr` (USER dueño, o GUARD/ADMIN): `signQrToken`. Rate limit `QR` de 10/min por sesión (Fase 8). La respuesta trae `dataUrl`, `expiresAt` y la patente del vehículo (D7).
2. **Consulta** `GET /api/access/lookup?qr=`: verifica la firma, el TTL y la organización, **y consulta** si el `jti` ya existe en `UsedNonce`. No consume. Responde `qrError: "invalido" | "expirado" | "usado"`.
3. **Registro** `POST /api/access` con `method: "QR"`: **exige `qrToken` y rechaza `vehicleId`** (corrige el defecto 2). Schema Zod como unión discriminada:

   ```ts
   const common = { direction: z.enum(["IN", "OUT"]), blockId: idParam.optional() };
   const accessSchema = z.discriminatedUnion("method", [
     z.strictObject({ method: z.literal("QR"),     qrToken: z.string().max(1024), ...common }),
     z.strictObject({ method: z.literal("PLATE"),  plate: z.string().min(4).max(10), ...common }),
     z.strictObject({ method: z.literal("CARD"),   credentialId: z.string().max(64), ...common }),
     z.strictObject({ method: z.literal("MANUAL"), vehicleId: idParam, note: z.string().min(5).max(280).optional(), ...common }),
   ]).refine((b) => b.method !== "MANUAL" || b.direction === "OUT" || !!b.note, {
     path: ["note"], message: "Motivo obligatorio para ingresos manuales",
   });
   ```

   *[rev.] D9:* la nota es obligatoria solo en `MANUAL` + `IN`. Las salidas manuales de [src/app/guard/occupancy/page.tsx](../src/app/guard/occupancy/page.tsx) y [src/app/admin/parking/page.tsx](../src/app/admin/parking/page.tsx) siguen funcionando sin cambios. La pantalla principal del guardia hoy envía `vehicleId` también en los modos PLATE y CARD; pasa a enviar `plate` o `credentialId`, que es lo que el schema admite.

   Todo ocurre en **una transacción interactiva**: `usedNonce.create` → `accessLog.create` → `vehicle.update` → `notification.create` → `appendChain`. Si `usedNonce.create` lanza `P2002`, se revierte todo, se responde **409** `{ code: "QR_REPLAY" }` y se registra `QR_REPLAY` (HIGH). Un QR inválido o vencido responde **422** `{ code: "QR_INVALID" | "QR_EXPIRED" }`, no 401: [src/lib/session-fetch.ts](../src/lib/session-fetch.ts) interpreta 401 como sesión expirada y redirige a `/login`.
4. **Cliente**: [src/app/guard/page.tsx](../src/app/guard/page.tsx) guarda el `qrToken` leído y lo envía en el `POST`. [src/app/user/qr/page.tsx](../src/app/user/qr/page.tsx) regenera el QR automáticamente al vencer (hoy solo muestra la cuenta regresiva y un botón).

---

## Fase 7 — Minimización en caseta y enmascaramiento (RT-03 / RQ-03 / D7)

### `src/lib/masking.ts` (nuevo, escrito sobre `main`)

`maskPlate`, `maskName`, `maskRut`, `maskEmail` y `maskPhone`, con sus tests. Ajuste: `maskName` para nombres de 3 partes debe tomar la última como apellido solo si no hay más datos. Se documenta la convención ("Nombre1 [Nombre2] Apellido1 [Apellido2]") y se testea con nombres reales del seed.

### DTO de caseta (`src/lib/pii.ts → toGuardVerdict`)

```ts
type GuardVerdict = {
  veredicto: "ALLOW" | "DENY";
  autorizado: boolean;
  motivo?: "VEHICULO_NO_AUTORIZADO" | "MIEMBRO_INACTIVO" | "BLOQUE_CERRADO" | "QR_USADO" | "QR_EXPIRADO";
  nombreApellido: string;       // maskName → "Juan P."
  patente: string;              // readPlate → "BBCL12" (D7)
  vehicleRef: string;           // UUID opaco, necesario para MANUAL y salidas
};
```

- `GET /api/access/lookup`: un GUARD recibe **solo** `GuardVerdict`. Un ADMIN recibe además la patente completa y el nombre completo, porque gestiona la organización. Se elimina `openInfractions` de la respuesta al guardia.
- `GET /api/vehicles` con rol GUARD: solo acepta `plate` (índice exacto) o `credential` (exacta). Sin búsqueda por nombre o correo, y la respuesta es una lista de `GuardVerdict`.
- *[rev.] D8* `GET /api/vehicles?inside=true` con rol GUARD (pantalla [src/app/guard/occupancy/page.tsx](../src/app/guard/occupancy/page.tsx)): devuelve una lista de `GuardVerdict` con `bloque` (`{ id, name }`), sin correo ni credencial. El filtro del cliente por nombre y correo se elimina. La búsqueda pasa al servidor como `?inside=true&plate=` (índice exacto). Las acciones de mover (`/api/vehicles/[id]/move`) y registrar salida usan `vehicleRef`. Los mensajes de confirmación ("¿Registrar SALIDA de …?") muestran la patente.
- `GET /api/access` (historial del guardia, [src/app/guard/history/page.tsx](../src/app/guard/history/page.tsx)): patente completa y `Nombre I.`.
- `GET /api/infractions` para GUARD: patente completa y sin datos del dueño.
- UI: [src/app/guard/page.tsx](../src/app/guard/page.tsx) y [src/app/guard/search/page.tsx](../src/app/guard/search/page.tsx) muestran un veredicto grande (verde o rojo), `Nombre I.` y la patente. Se quitan correo, credencial, chip de rol y badge de infracciones, y el texto de ayuda pasa a "Por patente o credencial".
- *[rev.]* El `GuardVerdict` suma `vehiculo` (marca, modelo y color) y `bloque`. No son datos de la persona y, junto con la patente, permiten cotejar el vehículo físico. *[val.]* Sin `forzable` ni `requiereConductor` (fases R y C, fuera del plan). *[impl.]* El veredicto es el de `main`: `ALLOW` si el vehículo está autorizado y `DENY` con `motivo: "VEHICULO_NO_AUTORIZADO"` si no; no hay ingreso forzado.
- *[rev.]* Exposiciones adicionales cerradas: la búsqueda del guardia tenía un alcance "Todos los registrados" que listaba toda la organización y buscaba por nombre y correo (ahora exige patente o credencial exactas), y el dashboard mostraba al guardia el nombre completo de los dueños en el ranking (ahora `Nombre I.`).
- *[rev.]* Las pantallas de caseta piden `GET /api/vehicles?view=guard`: un ADMIN que atiende la caseta también recibe la vista minimizada.
- Prueba automática de *allowlist*: un test recorre las respuestas de los endpoints de GUARD y falla si aparece una clave fuera de `GuardVerdict` (evidencia de RQ-03).
- *[val.]* (15 de noviembre de 2026) Se elimina la limitación que tenía D7: con la patente completa, el guardia la compara entera con la patente física y detecta un QR prestado a otro vehículo, aunque ambas patentes compartan prefijo y sufijo. La allowlist (RQ-03) sigue impidiendo RUT, correo, credencial, rol, infracciones y nombre completo.

---

## Fase 8 — Rate limiting por capas sin IP + Turnstile (RT-07 / D2 / D3)

### Identificador de sesión (reemplaza a `resolveSessionId` del PDF)

- **No se acepta ningún identificador enviado por el cliente** (`x-session-id` desaparece porque permitía rotar la cuota a voluntad).
- Sesión autenticada: el JWT incorpora el claim `sid` (UUID), creado en el login. Clave: `sid:<sid>`.
- Sesión anónima: [src/proxy.ts](../src/proxy.ts) emite la cookie `__Host-sigte_anon` (UUID firmado con HMAC, `HttpOnly`, `Secure`, `SameSite=Lax`, 30 min) en las páginas públicas de login/registro y en `/api/auth/*`. El `matcher` del proxy se amplía a esas rutas. Si la firma no cuadra, se trata como ausente.
- **Sin cookie válida** en un endpoint de autenticación, se exige Turnstile siempre. Descartar la cookie no da intentos gratis.

### Capas (todas en PostgreSQL)

| Capa | Clave | Regla | Efecto |
|------|-------|-------|--------|
| 1. Sesión | `fail:sess:<sessionRef>` | ≥ 2 fallos consecutivos | La sesión exige CAPTCHA |
| 2. Cuenta | `fail:acct:<HMAC(email)>` | ≥ 2 fallos consecutivos → CAPTCHA desde **cualquier** sesión. *[val.]* Sin bloqueo temporal | Cierra el hueco de "una sesión nueva por intento". Aplica también a correos inexistentes (no revela si la cuenta existe). |
| 3. Global adaptativa | `fail:global` (ventana 60 s) | ≥ `GLOBAL_CAPTCHA_THRESHOLD` (30) fallos en la plataforma | CAPTCHA para todos los intentos de autenticación durante 10 min y evento `GLOBAL_CAPTCHA_ON` |
| 4. Cuota por sesión | `rl:<tier>:<sessionRef>` | `AUTH` 10/min, `QR` 10/min, `ACCESS` 60/min, `LPR` 120/min por dispositivo | 429 + `Retry-After` |

*[rev.]* Ajustes de implementación:
- `forgot-password` suma fallos solo en la **sesión**, no en la cuenta. Si sumara en la cuenta, cualquiera podría obligar a otra persona a resolver el CAPTCHA en su login con solo pedir recuperaciones de su correo.
- Las respuestas 401/409 de autenticación incluyen `captchaRequired: true` cuando el próximo intento lo exigirá, así el formulario muestra Turnstile de inmediato en lugar de fallar una vez más.
- Los eventos de seguridad guardan **la misma** referencia de sesión que usa el limitador (`sessionRef`), para poder correlacionarlos.
- Los JWT emitidos antes de esta fase no tienen `sid`: la cuota usa el usuario como respaldo hasta el siguiente inicio de sesión.

Los fallos se reinician al tener éxito (`DELETE` de las claves de sesión y cuenta).

*[val.]* **Sin bloqueo de cuenta.** El PDF (§2.3.5) elige el desafío *en lugar* del bloqueo para que nadie pueda dejar fuera de su cuenta a un usuario legítimo; con el bloqueo, quien resolviera unos cuantos Turnstile podría inhabilitar la cuenta de un guardia o de un admin. Se elimina el bloqueo temporal que hoy existe en `main` (5 intentos) y en `feat/seguridad` (10): se retiran [src/lib/loginPolicy.ts](../src/lib/loginPolicy.ts), la respuesta `ACCOUNT_LOCKED` y el evento `AUTH_LOCKED`, y una migración elimina `User.failedLoginAttempts` y `User.lockedUntil`. Contra un atacante que resuelve los desafíos actúan la cuota `AUTH` (10/min por sesión) y el umbral global.

### Almacenamiento

```prisma
model RateLimitCounter {
  key         String   @id
  windowStart DateTime
  count       Int
  updatedAt   DateTime @updatedAt
}
```

Incremento atómico en una sola sentencia (ventana fija):

```sql
INSERT INTO "RateLimitCounter"(key, "windowStart", count, "updatedAt") VALUES ($1, $2, 1, now())
ON CONFLICT (key) DO UPDATE SET
  count = CASE WHEN "RateLimitCounter"."windowStart" = EXCLUDED."windowStart"
               THEN "RateLimitCounter".count + 1 ELSE 1 END,
  "windowStart" = EXCLUDED."windowStart", "updatedAt" = now()
RETURNING count;
```

`src/lib/rate-limit.ts` expone `consume(tier, sessionRef)`, `recordFailure({ sessionRef, accountRef })`, `resetFailures(...)` y `captchaRequired({ sessionRef, accountRef })`. `withTenant` acepta `opts.rateLimit: "QR" | "ACCESS"`.

### CAPTCHA (solo en endpoints públicos interactivos)

Aplica en `POST /api/auth/login`, `/api/auth/register`, `/api/auth/signup`, `/api/auth/forgot-password` y `/api/auth/reset-password`.

- Cuando corresponde, la respuesta es **403** `{ code: "CAPTCHA_REQUIRED", captchaRequired: true }` con la cabecera `X-Captcha-Required: true`. No incluye el `sessionId`.
- El cliente reintenta con `turnstileToken` en el cuerpo.
- `src/lib/turnstile.ts → verifyTurnstile(token, action)`: `POST https://challenges.cloudflare.com/turnstile/v0/siteverify` con `secret`, `response` e `idempotency_key`. **No envía `remoteip`** (D2). Valida `success`, `action` (`login`, `register`, `signup`, `forgot`, `reset`), `hostname` y una antigüedad de `challenge_ts` ≤ 300 s, con timeout de 3 s. Si Cloudflare no responde, **falla cerrado** (503 "verificación no disponible").
  *[rev.]* El `hostname` se compara con una lista: el host de `APP_URL` y, solo si `VERCEL_ENV === "preview"`, el de `VERCEL_URL`. Los *preview* (donde corren k6 y ZAP en las Fases 9 y 13) usan las claves de prueba de Turnstile, que responden con un `hostname` fijo, así que en ese entorno no se valida el host.
- Componente `src/components/Turnstile.tsx` (render explícito, solo se monta tras `CAPTCHA_REQUIRED`), integrado en [LoginForm.tsx](../src/components/LoginForm.tsx), [RegisterForm.tsx](../src/app/o/[slug]/registro/RegisterForm.tsx), [SignupForm.tsx](../src/app/crear-organizacion/SignupForm.tsx) y [forgot-password](../src/app/forgot-password/page.tsx).
- **Guardias sin CAPTCHA**: QR vencidos o inválidos generan `SecurityEvent` y consumen la cuota `ACCESS`. Si una sesión de guardia acumula ≥ 5 `QR_REPLAY` en 5 min, se notifica a los ADMIN de la organización. Así se respeta RNF-01 (≤ 2 s en barrera).

---

## Fase 9 — Integración LPR y resiliencia (RQ-08 / D4)

### Modelo

```prisma
model LprDevice {
  id             String    @id @default(uuid()) @db.Uuid
  organizationId String    @db.Uuid
  name           String
  gateLabel      String
  blockId        String?   @db.Uuid
  keyPrefix      String    @unique          // 8 caracteres, para buscar sin escanear
  keyHash        String                     // SHA-256 de la clave completa
  active         Boolean   @default(true)
  lastSeenAt     DateTime?
  lastLatencyMs  Int?
  revokedAt      DateTime?
  createdAt      DateTime  @default(now())
  @@index([organizationId])
}
// AccessLog: + lprDeviceId String? @db.Uuid, + lprCaptureId String? (único por dispositivo, idempotencia)
// PlanFeature: + LPR
```

### Administración (ADMIN de la organización, `feature: "LPR"`)

- `GET/POST /api/lpr-devices`: el alta devuelve **una sola vez** la clave `sigte_lpr_<prefix8>_<secret 43 b64url>` (256 bits). En BD solo queda el hash.
- `PATCH /api/lpr-devices/[id]`: `{ action: "rotate" | "revoke" }`, con `AuditLog` y eslabón en la cadena.
- UI: nueva sección "Portería LPR" en [src/app/admin/configuracion/page.tsx](../src/app/admin/configuracion/page.tsx).

### Endpoint de captura `POST /api/access/lpr`

- Wrapper `withLprDevice`: lee `X-LPR-API-Key`, busca por `keyPrefix`, compara el hash con `timingSafeEqual` y exige `active`, sin `revokedAt` y organización `ACTIVE`. Si falla, responde 401 y registra `LPR_KEY_INVALID` (HIGH). Cuota `LPR` por dispositivo.
- Cuerpo (Zod `.strict()`): `{ captureId: string, plate: string, direction: "IN"|"OUT", confidence: number(0..1), capturedAt: ISO8601 }`.
- Lógica: `plateWhere(org, plate)` (índice ciego, B-tree único) y reglas de bloque y evento iguales a las de `POST /api/access`. Si `confidence < LPR_MIN_CONFIDENCE` (0,85), responde `DENY` con `motivo: "BAJA_CONFIANZA"` y no registra el acceso: lo resuelve el guardia por QR o credencial. Si hay veredicto, en una transacción: `accessLog.create({ method: "PLATE", guardId: null, lprDeviceId, lprCaptureId })` y `appendChain`. Un `captureId` repetido devuelve el veredicto original (idempotencia).
- Respuesta minimizada: `{ veredicto, autorizado, patente, gateId, motivo? }`. El aviso al dueño lleva la patente enmascarada.

### Heartbeat y conmutación (≤ 5 s)

- `POST /api/access/lpr/heartbeat` (misma autenticación, cada 2 s) actualiza `lastSeenAt` y `lastLatencyMs`.
- `GET /api/lpr-devices/status` (GUARD): devuelve el estado de los dispositivos de la organización. Se considera *offline* si `now - lastSeenAt > 5 s`.
- [src/app/guard/page.tsx](../src/app/guard/page.tsx) consulta el estado cada 2 s. Ante un dispositivo *offline* muestra el aviso "LPR fuera de línea: usar QR o credencial" y abre el modo QR por defecto. Las transiciones generan `LPR_OFFLINE` y `LPR_ONLINE`, que sirven para calcular la disponibilidad (RQ-08).
- El estado del LPR vive en la base de datos: un estado en memoria no se comparte entre instancias serverless.
- *[impl.]* `LprDevice.online` guarda el último estado informado: la transición se hace con un `updateMany` condicional, así que con varios guardias consultando a la vez se registra un solo `LPR_OFFLINE`/`LPR_ONLINE`. El estado lo consultan GUARD y ADMIN.
- *[impl.]* Las reglas de bloque se comparten con `POST /api/access` (`src/lib/access-rules.ts`). Motivos de `DENY` sin registro: `BAJA_CONFIANZA`, `NO_REGISTRADO`, `VEHICULO_NO_AUTORIZADO`, `BLOQUE_CERRADO`, `BLOQUE_LLENO`. `gateId` es la etiqueta de portería del dispositivo. La hora del acceso es la del servidor; `capturedAt` y `confidence` quedan en el eslabón. El digest de `AccessLog` pasa a la versión 2 (incluye `lprDeviceId` y `lprCaptureId`).
- *[impl.]* La función de plan `LPR` se agrega a la pantalla de planes y al plan "Institucional" del seed.

### Benchmark real

`qa-tests/k6/lpr.js`: 50 req/s durante 2 min contra `/api/access/lpr` en un *preview* con datos sintéticos y umbral `http_req_duration{p(95)} < 200`. `test_lpr_benchmark.py` se elimina, o se renombra a `simulacion_*` con una advertencia explícita de que no mide el sistema.

*[impl.]* `test_lpr_benchmark.py` se eliminó. El umbral se aplica sobre la cabecera `Server-Timing` (latencia en servidor, RQ-01). Como la cuota `LPR` es de 120/min por dispositivo, 50 req/s requieren varias cámaras de prueba (`LPR_KEYS`). `qa-tests/k6/access.js` mide el registro en caseta con una sesión por VU (cuota `ACCESS` de 60/min por sesión).

---

## Fase 10 — Retención y depuración (RT-05 / RQ-10)

### Política (`src/lib/retention.ts`)

| Dato | Retención | Acción |
|------|-----------|--------|
| `AccessLog` | 3 años desde `timestamp` | DELETE (lo permite el trigger) |
| `Infraction` RESOLVED/DISMISSED | 3 años desde `resolvedAt` | DELETE (el trigger rechaza las abiertas) |
| `Vehicle` archivado sin `AccessLog` ni `Infraction` | 3 años desde `archivedAt` | DELETE (elimina el texto cifrado) |
| *[rev.]* `ParkingBlock` archivado sin `AccessLog` | 3 años desde `archivedAt` | DELETE |
| `UsedNonce` | `expiresAt` + 1 día | DELETE |
| `RateLimitCounter` | 1 día sin actualizar | DELETE |
| `SecurityEvent` | 1 año | DELETE |
| `Notification` | 1 año | DELETE |
| `PasswordResetToken` | vencido o usado | DELETE |
| `AuditLog` | 3 años | DELETE (lo permite el trigger) |
| `SecurityAuditLog` | **no se borra** | Solo contiene UUID, enums, digests y refs HMAC. Tras depurar las filas de negocio, queda sin vínculo con personas. |

### Ejecución

- `GET /api/cron/pruning`: autenticado con `Authorization: Bearer ${CRON_SECRET}` (cabecera que envía Vercel Cron) y comparación en tiempo constante. Borra por lotes de 5 000, cada lote en su transacción, y termina con un eslabón `DATA_PRUNING` con los conteos y la fecha de corte. *[rev.]* Para no superar la duración máxima de la función en Vercel, el bucle tiene un presupuesto de tiempo (`maxDuration` declarado en la ruta y corte a ~80 % de ese valor). Si queda trabajo pendiente, el eslabón registra `partial: true` y la siguiente ejecución diaria continúa.
- *[rev.]* Orden de borrado por las FK `Restrict` de la Fase 2: primero `AccessLog`, `Infraction` y `AuditLog` vencidos; luego `Vehicle` y `ParkingBlock` archivados que ya no tengan referencias.
- `POST /api/platform/retention` (SUPER_ADMIN): `{ dryRun: boolean }` para simular el impacto o ejecutar a mano.
- *[impl.]* El corte de 3 años lleva un margen de 1 h para que nunca sea más reciente que el `now()` del trigger. El payload de `DATA_PRUNING` es `{ cutoffs: { AccessLog, Infraction, AuditLog, shortTerm }, purged, partial }`. Sin `CRON_SECRET` configurado, el cron falla cerrado (401).
- `vercel.json`:

  ```json
  { "crons": [
      { "path": "/api/cron/pruning", "schedule": "0 7 * * *" }
  ] }
  ```

- *[val.]* El eslabón `DATA_PRUNING` guarda el `cutoff` de cada tabla: `verifyRows` lo usa para distinguir una fila depurada de una eliminada (Fase 3).

*[val.]* Se descarta el anclaje externo diario (`/api/cron/audit-anchor`, `CHAIN_ANCHOR`, `AUDIT_ANCHOR_EMAIL`): no está en el PDF. La consecuencia, que el truncamiento de la cola no se detecta, se declara en el capítulo 5.4.

---

## Fase 11 — Cabeceras, CSP, cookies, TLS y BD (RT-08)

- **CSP con nonce** generada en [src/proxy.ts](../src/proxy.ts) para todas las páginas (el `matcher` cubre todo salvo `_next/static`, `_next/image` e íconos):

  ```
  default-src 'self'; script-src 'self' 'nonce-<n>' 'strict-dynamic' https://challenges.cloudflare.com;
  style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' blob:;
  frame-src https://challenges.cloudflare.com; connect-src 'self'; object-src 'none';
  base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests
  ```

  `img-src https:` cubre los logos de organización (URL externas). En desarrollo se agrega `'unsafe-eval'`. *[rev.]* `next-themes` inyecta un script inline para evitar el parpadeo del tema: [src/app/layout.tsx](../src/app/layout.tsx) lee el nonce de la cabecera de la petición (`headers()`) y se lo pasa a `ThemeProvider` mediante la prop `nonce`. Sin esto, la CSP bloqueante rompe el tema. Se publica primero como `Content-Security-Policy-Report-Only` durante una semana y luego en modo bloqueante. El nonce obliga a renderizar las páginas dinámicamente, lo cual se acepta.
- **HSTS** `max-age=63072000; includeSubDomains; preload` (en [next.config.ts](../next.config.ts)), solo después de confirmar que todos los subdominios sirven HTTPS. Luego se registra en hstspreload.org.
- **Cookie de sesión** `__Host-sigte_session` en producción (`Secure`, `Path=/`, sin `Domain`). TTL de 12 h para GUARD y ADMIN, y 7 días para USER.
- **TLS**: Vercel termina TLS 1.2 y 1.3 y no permite desactivar 1.2. La evidencia es el informe de `testssl.sh` o SSL Labs (grado A/A+, sin protocolos anteriores a 1.2 ni suites débiles). Las cámaras LPR deben usar HTTPS.
- **BD**: `sslmode=require` (o `verify-full` con la CA de Neon) en `DATABASE_URL` y `DIRECT_URL`. El cifrado de volumen AES-256 lo gestiona Neon: se adjunta su documentación como evidencia.
- *[impl.]* La CSP sale por defecto como `Content-Security-Policy-Report-Only`; `CSP_ENFORCE=true` la vuelve bloqueante, tras la semana de revisión. Incluye además `worker-src 'self' blob:`. La API queda fuera del `matcher` (salvo `/api/auth/*`, por la cookie anónima) para no sumar latencia a caseta y LPR. En producción el servidor no arranca si `DATABASE_URL`/`DIRECT_URL` no exigen TLS (`assertDatabaseTls`). La verificación del JWT de sesión restringe el algoritmo a HS256. Probado con `next dev` y la CSP bloqueante: todos los `<script>` llevan el nonce.

---

## Fase 12 — Compuertas DevSecOps (RT-09 / RQ-09)

### [ci.yml](../.github/workflows/ci.yml)

```yaml
permissions: { contents: read }
jobs:
  test:          # existente: tsc, lint, test, build
  integration:   # nuevo: servicio postgres:16-alpine, prisma migrate deploy, roles.sql, pnpm test:integration
  sca:
    steps: [checkout, pnpm setup, "pnpm audit --audit-level high"]   # [val.] sin --prod: también audita devDependencies
  secrets:
    steps:
      - uses: actions/checkout@v4
        with: { fetch-depth: 0 }
      - run: docker run --rm -v "$PWD:/repo" zricethezav/gitleaks:v8.21.2 detect --source /repo --redact --exit-code 1
  sast:
    steps: [checkout, "docker run --rm -v $PWD:/src semgrep/semgrep:1.95.0 semgrep scan --config p/typescript --config p/owasp-top-ten --config p/secrets --error"]
```

Cada job bloquea el merge (reglas de protección de rama en `main` con estos checks obligatorios). Las versiones de las imágenes van fijadas. Si el repositorio es público, se agrega CodeQL (`github/codeql-action`).

*[val.] D11:* las reglas de protección y los checks obligatorios se configuran en **`ismv-dev/sigte-web-app`** (`origin`), y el PR de `feat/seguridad` apunta a su `main`. Al sincronizar desde `upstream` (`DesiList753`), los merges también pasan por PR para que corran las compuertas, no por push directo a `main`.

- Agregar `.github/dependabot.yml` (npm y github-actions, semanal).
- Agregar `.gitleaks.toml` con la *allowlist* de las claves de prueba de Turnstile y los valores ficticios de CI (incluido el `JWT_SECRET` ficticio que ya está en [ci.yml](../.github/workflows/ci.yml) y los placeholders de [.env.example](../.env.example)).
- *[rev.]* Eliminar `package-lock.json`. Hoy conviven con `pnpm-lock.yaml`, `pnpm audit` solo analiza este último, y un segundo lockfile desincronizado deja dependencias fuera del SCA.

### [qa-quality-gate.yml](../.github/workflows/qa-quality-gate.yml)

Se quitan `--suppress-exit-code` y el `echo "APROBADO"`, y Node pasa a 20. Se levanta la app (servicio Postgres, `migrate deploy`, `seed`, `pnpm build && pnpm start &`, espera a `/`) antes de `newman`. Otra opción es eliminarlo y cubrir lo mismo con el job `integration`.

*[impl.]* Ajustes de implementación:
- Node 22 y pnpm 11.8.0 en CI, los mismos del entorno local (pnpm 11 exige Node ≥ 22.13). Las actions van fijadas por SHA (Semgrep `github-actions-mutable-action-tag`).
- En `main` había 26 vulnerabilidades altas o críticas (`next` crítica). Se actualizan `next` y `eslint-config-next` a 16.4.3, `zod` a 4.6.7 y `vite` a 8.3.5, y se fuerzan las transitivas con `overrides` en `pnpm-workspace.yaml` (`brace-expansion`, `js-yaml`, `nanoid`, `source-map-js`, `deepmerge-ts`). Resultado: 0 altas o críticas.
- `pnpm-workspace.yaml` agrega `minimumReleaseAge: 10080` (7 días), `blockExoticSubdeps: true` y `trustPolicy: no-downgrade`, con cuatro excepciones revisadas y fijadas por versión. Dependabot usa `cooldown` de 7 días.
- Semgrep detectó `gcm-no-tag-length` en `src/lib/crypto.ts`: el descifrado exige ahora la etiqueta GCM completa de 16 bytes.
- Se eliminó `qa-quality-gate.yml`; lo cubre el job `integration`.

### Prueba de la compuerta (evidencia de RQ-09)

Una rama `test/ci-gate` con un secreto ficticio con formato real (por ejemplo, una clave AWS de ejemplo) y una dependencia con CVE alta conocida (`lodash@4.17.20`). Ambos jobs deben fallar. *[val.]* Como `pnpm audit` corre sin `--prod`, el gate falla tanto si `lodash` entra como dependencia como si entra como `devDependency`. *[impl.]* Simulado localmente: gitleaks y `pnpm audit` terminan con código 1. Falta repetirlo en GitHub para guardar las capturas del run. Se guardan las capturas del run.

---

## Fase 13 — Suite de validación (evidencia para el capítulo 5)

| RQ | Prueba | Tipo | Criterio |
|----|--------|------|----------|
| RQ-01 | k6 sobre `POST /api/access` (QR) y `/api/access/lpr`, 50 req/s | carga | p95 ≤ 200 ms en servidor (cabecera `Server-Timing` agregada por los handlers) |
| RQ-02 | Cronometraje de escaneo → veredicto en la PWA (Performance API) en 30 lecturas | manual instrumentada | ≤ 2 s |
| RQ-03 | Test de *allowlist* de claves en las respuestas de GUARD + ZAP baseline sobre un *preview* | integración + DAST | 0 claves fuera de `GuardVerdict` |
| RQ-04 | Script que hace `UPDATE`/`DELETE` como `sigte_app` (debe fallar por trigger o permisos) y como propietario con triggers desactivados (`verifyChain` debe fallar en esa secuencia) | integración | 100 % de detección |
| RQ-05 | 20 `POST` concurrentes con el mismo QR; token vencido; firma alterada; `alg: none`; `aud` distinta | integración | exactamente 1 × 201, 19 × 409; el resto 422 |
| RQ-06 | Matriz automática: se enumeran todos los `route.ts` y se invocan con sesiones USER, GUARD, ADMIN, SUPER_ADMIN y de otra organización | integración | 100 % de 401/403 esperados |
| | *[impl.]* `src/app/api/rbac-matrix.test.ts` (suite unitaria): lee el envoltorio y los `roles` de cada método y espera 401 sin sesión y 403 con cada rol no permitido (140 casos tras integrar `main`, incluidas las rutas `withAccount`). Una ruta sin envoltorio falla hasta declararla pública con su motivo. El aislamiento entre organizaciones lo cubren las pruebas `onlyInOrg`/`scopedTo` de cada ruta | unitaria | 0 fallos |
| RQ-07 | Batería de eventos (login fallido, CAPTCHA, replay, RBAC) y verificación de que cada uno queda en `SecurityEvent` sin PII | integración | ≥ 95 % de cobertura |
| RQ-08 | Detener el heartbeat de un dispositivo y medir el tiempo hasta que la PWA del guardia muestra el aviso | manual instrumentada | ≤ 5 s |
| RQ-09 | Rama `test/ci-gate` | CI | el pipeline falla |
| RQ-10 | `pg_dump --data-only` + `grep` de las patentes y RUT del seed; `dryRun` de la depuración con registros de fecha antigua | integración | 0 coincidencias; conteos correctos |
| | *[impl.]* `src/integration/retention.int.test.ts` recorre todas las tablas con `fila::text ILIKE` (equivalente a `pg_dump` + `grep`, sin depender del binario) | integración | 0 coincidencias |
| RT-07 | 2 fallos en la sesión A → CAPTCHA en A; la sesión B no se ve afectada; 2 fallos sobre una cuenta desde sesiones distintas → CAPTCHA; umbral global | integración | según tabla de la Fase 8 |

Las pruebas de integración usan un Postgres real (`pnpm test:integration`, configuración aparte en `vitest.integration.config.ts`). Los tests unitarios existentes con mocks se mantienen y se actualizan.

*[impl.]* `src/integration/` contiene `qr` (RQ-05: 1 × 201 y 19 × 409 con 20 envíos concurrentes), `chain` (RQ-04), `retention` (RQ-10), `rate-limit` (RT-07 y RQ-07) y `lpr` (RQ-08). La suite se niega a correr contra una base que no sea local y deja la cadena íntegra al terminar. Quedan como pasos manuales RQ-02 y RQ-08 en la PWA (la caseta marca `performance.mark("sigte:lpr-offline-shown")`), el ZAP baseline de RQ-03 sobre un *preview* y el informe de `testssl.sh`/SSL Labs de RT-08.

---

## 3. Matriz de trazabilidad (requerimiento → archivos)

| Req. | Archivos principales |
|------|----------------------|
| RT-01 / RQ-05 | `src/lib/qr.ts`, `prisma/schema.prisma` (`UsedNonce`), `src/app/api/qr/route.ts`, `src/app/api/access/route.ts`, `src/app/api/access/lookup/route.ts`, `src/app/guard/page.tsx`, `src/app/user/qr/page.tsx` |
| RT-02 / RQ-06 | `src/lib/api.ts`, `src/proxy.ts`, `src/lib/security-events.ts` |
| RT-03 / RQ-03 | `src/lib/masking.ts`, `src/lib/pii.ts`, `src/app/api/access/lookup/route.ts`, `src/app/api/vehicles/route.ts`, `src/app/api/vehicles/[id]/move/route.ts`, `src/app/guard/*` (incluida `occupancy`) |
| RT-05 / RT-06 (borrado lógico) | `prisma/schema.prisma` (`Vehicle.archivedAt`, `ParkingBlock.archivedAt`, `activePlateIndex`, FK `Restrict`), `src/app/api/vehicles/[id]/route.ts`, `src/app/api/parking/[id]/route.ts`, `src/app/api/users/[id]/route.ts`, `prisma/seed.ts` |
| RT-04 / RQ-10 | `src/lib/crypto.ts`, `src/lib/pii.ts`, `src/lib/env.ts`, `scripts/encrypt-pii.ts`, migraciones `uuid_v4`, `pii_encrypt_a`, `pii_encrypt_b` |
| RT-05 | `src/lib/retention.ts`, `src/app/api/cron/pruning/route.ts`, `src/app/api/platform/retention/route.ts`, `vercel.json` |
| RT-06 / RQ-04 | `src/lib/audit-chain.ts`, `src/lib/audit.ts` (`recordAudit`), migración `cadena_auditoria` (triggers), `prisma/sql/roles.sql`, `src/app/api/platform/audit/verify/route.ts` |
| RT-07 / RQ-01 / RQ-07 | `src/lib/rate-limit.ts`, `src/lib/turnstile.ts`, `src/components/Turnstile.tsx`, `src/proxy.ts`, `src/app/api/auth/*`, `src/lib/jwt.ts` (`sid`); *[val.]* se retira `src/lib/loginPolicy.ts` |
| RT-08 | `next.config.ts`, `src/proxy.ts` (CSP), `src/lib/auth.ts` (cookie) |
| RT-09 / RQ-09 | `.github/workflows/ci.yml`, `.github/workflows/qa-quality-gate.yml`, `.github/dependabot.yml`, `.gitleaks.toml` |
| RQ-08 | `prisma/schema.prisma` (`LprDevice`), `src/app/api/access/lpr/*`, `src/app/api/lpr-devices/*`, `src/app/admin/configuracion/page.tsx`, `src/app/guard/page.tsx`, `qa-tests/k6/lpr.js` |

---

## 4. Riesgos y consideraciones de despliegue

1. **Ventana de mantenimiento** para las Fases 0 y 5 (migraciones de datos): respaldo de Neon, ejecución fuera de horario y cierre de sesión global.
2. **Pérdida de búsqueda parcial** por patente y RUT (D1). Comunicarlo a los administradores; el buscador mostrará "Patente exacta (ej. BBCL12)".
3. **Pérdida de claves = pérdida de datos**: sin `DATA_ENCRYPTION_KEY` no se recuperan patentes ni RUT, y sin `AUDIT_HMAC_KEY` no se puede verificar la cadena. Respaldo de las claves fuera de Vercel (gestor de secretos institucional), con acceso restringido a dos personas.
4. **Turnstile como dependencia externa**: si cae, los intentos que requieran CAPTCHA fallan cerrados. Los logins sin fallos previos no se ven afectados.
5. **Serialización de la cadena**: el candado global limita los anexos a uno a la vez. Hay que medirlo en RQ-01. Si el volumen crece mucho, se puede particionar la cadena por organización, lo que exige revisar la decisión de cadena global.
6. **Datos de prueba**: el seed tiene contraseñas demo públicas. En el laboratorio se usa `SEED_PASSWORD` y nunca se siembra producción (ya está bloqueado por `ALLOW_PROD_SEED`).
7. *[impl.]* **Bases de desarrollo con la rama anterior**: las migraciones de seguridad se reescribieron (sin R ni C, sin `AUTH_LOCKED`, trigger de infracciones corregido). Una base que ya aplicó las de la rama anterior debe recrearse (`prisma migrate reset` con `DIRECT_URL`) y volver a correr `roles.sql`.
8. *[val.]* **Truncamiento de la cola de la cadena**: sin anclaje externo, un superusuario que desactive los triggers y borre los últimos eslabones (y sus filas de negocio) no deja rastro verificable. Se declara en el capítulo 5.4 y queda como trabajo futuro.
9. *[val.]* **Sin bloqueo de cuenta**: un atacante que resuelva los desafíos puede seguir probando contraseñas al ritmo de la cuota `AUTH`. Lo mitigan la cuota por sesión, el umbral global y bcrypt.
10. **Documentación**: actualizar [README.md](../README.md) (secciones de auditoría, despliegue y variables) y `.env.example` al cerrar cada fase.
11. *[impl.]* **Integración con `main` (solicitudes, invitaciones y cuenta personal)**: las migraciones de seguridad se renombraron a `20261114*` para aplicarse **después** de las de `main` (`20261111*`–`20261113*`), sin tocar estas últimas. `uuid_v4` convierte también `Invitation`. En una base que ya tiene las de `main`, el despliegue sigue el procedimiento de la Fase 5 (A → `pnpm pii:encrypt` → B). Las bases de desarrollo con los nombres anteriores (`20261106*`) deben recrearse. Las funciones nuevas siguen el mismo modelo:
    - `withAccount` (rutas de la cuenta sin organización) aplica los mismos controles que `withTenant`: evento `TENANT_DENIED` si la sesión ya no es válida, ids UUID validados y cuota `AUTH`. La matriz RBAC (RQ-06) la reconoce como envoltorio.
    - El alta de cuenta (`/api/auth/account`) pasa por la compuerta de la Fase 8 (cuotas y Turnstile).
    - El RUT de las solicitudes se compara por índice ciego, se guarda cifrado y se muestra enmascarado. Avisos y bitácora llevan la patente y el correo enmascarados, y toda auditoría pasa por `recordAudit` (cadena).
    - Una membresía `PENDING` o `REJECTED` nunca abre la organización (`loadActor`).
    - `scripts/demo-activity.ts` sella en la cadena los accesos que genera.
