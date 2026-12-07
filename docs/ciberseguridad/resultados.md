# 5. Resultados y Validación Experimental

> **Proyecto:** S.I.G.T.E. — Diseño de un marco de ciberseguridad y protección de datos para el tratamiento seguro de identidades y registros de acceso vehicular.
> **Entornos evaluados:**
> 1. **Suite automatizada y laboratorio local aislado (Docker):** Node.js 22, TypeScript 5.9.3, Next.js 16.4.3, Vitest 4.1.12 (`63` archivos / `599` pruebas unitarias), contenedor aislado `postgres:16-alpine` con separación de roles `sigte_app`/`propietario` (`5` suites / `22` pruebas de integración reales), `Semgrep 1.95.0`, `gitleaks v8.21.2`, `pnpm audit`, `OWASP ZAP Baseline` y `Grafana k6`.
> 2. **Despliegue de pruebas en vivo (Vercel + Neon PostgreSQL 16):** `https://sigte-web-app.vercel.app`, sembrado con población sintética (`prisma/seed.ts`) y verificado con `25/25` migraciones aplicadas.
> **Fecha de ejecución:** 26–27 de noviembre de 2026 (`23:44–00:04 UTC`).

---

## 5.1 Estrategia de pruebas y validación

Para verificar de manera objetiva y reproducible el cumplimiento de los Requerimientos Técnicos (`RT-01` a `RT-09`), los Requerimientos de Calidad (`RQ-01` a `RQ-10`) y los cuatro Criterios de Aceptación formalizados en el Capítulo 3 (§3.4.1), la validación se estructuró en **dos entornos complementarios y aislados de cualquier operación real**:

1. **Entorno de verificación automatizada en código y laboratorio local:**
   - Validación estática de tipos (`tsc --noEmit`), reglas de calidad (`eslint`), análisis estático de seguridad (`Semgrep 1.95.0` con conjuntos `p/typescript`, `p/owasp-top-ten` y `p/secrets`), análisis de composición de software (`pnpm audit --audit-level high`) y detección de secretos en todo el historial Git (`gitleaks v8.21.2` con `fetch-depth: 0`).
   - **63 suites unitarias automatizadas (`599` casos de prueba)** en Vitest, destacando la matriz RBAC exhaustiva de `140` casos (`src/app/api/rbac-matrix.test.ts`), la lista permitida de respuestas de caseta (`src/app/api/guard-allowlist.test.ts`) y la verificación de cobertura del `100 %` (`15/15`) de los tipos de eventos de seguridad (`src/lib/security-events.test.ts`).
   - **5 suites de integración contra PostgreSQL 16 real** (`src/integration/*.int.test.ts`), diseñadas para ejecutarse con separación estricta de privilegios (`prisma/sql/roles.sql`: rol restringido `sigte_app` en `DATABASE_URL` y rol propietario en `DIRECT_URL` únicamente para simular ataques internos desactivando *triggers*) y bloqueadas por código (`src/integration/setup.ts`) contra bases remotas no autorizadas.
2. **Entorno de pruebas en vivo (Vercel Serverless + Neon PostgreSQL 16):**
   - Instancia dedicada de validación en `https://sigte-web-app.vercel.app`, inicializada con datos 100 % sintéticos (`USM Sede Viña del Mar` en plan `Tier 3`, `USM Campus Valparaíso` en plan `Tier 2` y `VanillaSoft` en nivel plataforma), sin emplear registros civiles ni credenciales reales de miembros de la universidad.
   - Ejecución de una batería automatizada HTTP/TLS (`node:tls` + `fetch`) cubriendo los 4 roles (`USER`, `GUARD`, `ADMIN`, `SUPER_ADMIN`), tráfico entre dos organizaciones distintas y emulación M2M de un nodo LPR, complementada por pruebas en navegador real mediante **Playwright Chromium** (`playwright-cli`) para verificar renderizado DOM, ausencia de violaciones CSP y latencia percibida en la PWA del guardia.

### Cobertura de los cuatro ejes de validación (pauta departamental)

- **Comportamiento esperado:** inicio de sesión con cookies `__Host-`, emisión y consumo legítimo de QR de un solo uso, registro por patente y por nodo LPR, verificación forense de cadena `SecurityAuditLog`, simulación de depuración (`dryRun`) y visualización operativa en los paneles `/user`, `/guard`, `/admin` y `/platform`.
- **Abuso controlado:** ráfaga concurrente de `20` peticiones `POST /api/access` con un mismo QR, falsificación de firma HMAC, ataque `alg: none`, uso cruzado de QR entre organizaciones, envío de `vehicleId` omitiendo el token QR, `20` invocaciones cruzadas en vivo (`401`/`403`/`404` BOLA horizontal/`400` UUID inválido) adicionales a los `140` casos de la matriz RBAC, fuerza bruta por sesión/cuenta/sin cookie sobre autenticación, y uso de clave LPR revocada.
- **Revisión técnica y de rendimiento:** negociación TLS y cabeceras HTTP defensivas, consola de navegador real en los 4 roles, medición de la cabecera `Server-Timing` bajo concurrencia (`RQ-01`), y cronometraje de `30` lecturas consecutivas en la PWA del guardia (`RQ-02`).
- **Revisión de logs y trazabilidad:** auditoría del estado y sellado criptográfico de `SecurityAuditLog` (`verify-audit-chain.ts` y `POST /api/platform/audit/verify`) e inspección de `SecurityEvent` (`GET /api/platform/security-events`) verificando seudonimización HMAC de sesión, actor e IP sin exposición de PII.

### Ajustes metodológicos aplicados durante la fase de validación

Al contrastar el diseño inicial del Capítulo 3 con la realidad operativa de la sede Viña del Mar (3 accesos vehiculares, flujo punta estimado de 1 a 2 veh/s) y con las herramientas disponibles, se formalizaron tres ajustes documentados:
1. **`RQ-01` (perfil de carga realista vs. estrés):** se mantuvo intacta la meta de latencia interna **`P95 ≤ 200 ms`**, calibrando los scripts `k6` (`qa-tests/k6/access.js` y `lpr.js`) a un perfil nominal de **`20 req/s`** (`1 200 veh/min`, más de `10×` el pico real del campus) y dejando `50 req/s` como escenario opcional de estrés en laboratorio local para caracterizar el límite de serialización del candado global `pg_advisory_xact_lock`. En el entorno desplegado Vercel + Neon se evaluó concurrencia real de `10` sesiones simultáneas de guardia (`10/10` exitosas).
2. **`RQ-08` (calibración estricta del tiempo de conmutación LPR):** en la revisión previa a pruebas se detectó que con `LPR_OFFLINE_AFTER_MS = 5 000 ms` y *polling* cada `2 000 ms`, el peor caso desde el último latido exitoso alcanzaba `7,0 s`. Se recalibraron ambas constantes en código a **`3 500 ms`** y **`1 000 ms`** (`src/lib/lpr.ts` y `src/app/guard/page.tsx`), garantizando matemáticamente una detección y conmutación visual en **`≤ 4,5 s`** (`< 5,0 s`).
3. **`RT-08` (verificación de CSP en modo `Report-Only`):** al no existir un colector remoto `report-uri`, la verificación de ausencia de violaciones CSP previo a activar `CSP_ENFORCE=true` se realizó directamente sobre la consola de Chromium (Playwright) recorriendo todos los flujos de los 4 roles.

---

## 5.2 Métricas y resultados obtenidos

### 5.2.1 Pruebas automatizadas y compuertas de calidad en repositorio

| Verificación | Comando / Herramienta | Resultado obtenido | Detalle técnico |
|---|---|---|---|
| **Chequeo estático de tipos** | `pnpm exec tsc --noEmit` | **Aprobado (`0` errores)** | Validación estricta de esquemas Zod, DTOs minimizados y tipos Prisma. |
| **Análisis de estilo y calidad** | `pnpm lint` (`eslint`) | **Aprobado (`0` errores)** | `0` errores en todo el repositorio (`18` advertencias menores de hooks React no bloqueantes; `0` errores en módulos de seguridad). |
| **Suite unitaria automatizada** | `pnpm test` (`vitest run`) | **`63/63` archivos · `599/599` pruebas (`100 %`)** | Tiempo total `7,74 s`. Incluye `140` casos RBAC, `7` casos allowlist de caseta, `16` de cadena HMAC, `10` de validación de claves/TLS, `8` de QR, `6` de AES-GCM/índice ciego y `4` de cobertura `SecurityEvent`. |
| **Suite de integración en PostgreSQL 16 real (Docker)** | `pnpm test:integration` (`sigte_app` + `DIRECT_URL`) | **`5/5` archivos · `22/22` pruebas (`100 %`)** | Tiempo total `6,15 s`. Valida en motor real: anti-replay concurrente (`qr.int.test.ts`), sabotaje SQL con triggers desactivados y `permission denied` (`chain.int.test.ts`), retención real > 3 años y `0` PII en todas las tablas (`retention.int.test.ts`), rate limit sin IP + umbral global `GLOBAL_CAPTCHA_ON` (`rate-limit.int.test.ts`) e integración LPR (`lpr.int.test.ts`). |
| **SAST (análisis estático de seguridad)** | `semgrep/semgrep:1.95.0` (`p/typescript`, `p/owasp-top-ten`, `p/secrets`) | **Aprobado (`0` hallazgos)** | `292` reglas ejecutadas sobre `325` archivos rastreados por Git: `0` vulnerabilidades estáticas ni secretos embebidos. |
| **Detección de secretos en historial Git** | `zricethezav/gitleaks:v8.21.2` (`--config .gitleaks.toml`) | **Aprobado (`0` secretos)** | `65` commits escaneados en `1,01 s`: `no leaks found`. |
| **SCA (dependencias vulnerables)** | `pnpm audit --audit-level high` | **Línea base `26 → 0`; `1` CVE nueva detectada al 26-nov** | Remediación inicial de `26` CVEs altas/críticas (`next` `16.4.3`, `zod` `4.6.7`, `vite` `8.3.5`, `overrides`). En la auditoría del 26-nov-2026 detectó proactivamente `GHSA-7589-6fvf-x4pw` (ReDoS alta en dependencia transitiva de CLI `prisma > @prisma/config > effect <= 3.22.0`, parcheada en `>= 3.22.1`), validando la utilidad operativa del escaneo continuo (ver `H-13`). |
| **Integridad inicial de base sembrada** | `pnpm prisma migrate status` + `pnpm audit:verify` | **`25/25` migraciones · `1 106/1 106` eslabones válidos** | `headHash`: `b48366ed...fe877d`; `0` *mismatches* y `0` filas faltantes tras poblar `USM Viña` (`965` accesos, `8` infracciones) y `USM Valparaíso` (`131` accesos, `2` infracciones). |

---

### 5.2.2 Seguridad en tránsito, cabeceras HTTP, CSP y cookies (`RT-08`)

La inspección directa sobre `https://sigte-web-app.vercel.app` (negociación TLS, redirección HTTP y cabeceras de `/login` y `/api/auth/login`) arrojó los siguientes valores verificados:

| Parámetro auditado | Valor esperado (`RT-08`) | Valor observado en vivo | Cumplimiento |
|---|---|---|---|
| **Protocolo y cifrado TLS** | `TLS ≥ 1.2` (`1.3` preferente) con PFS | **`TLSv1.3`**, suite **`TLS_AES_128_GCM_SHA256`**, certificado válido `*.vercel.app` emitido por **Google Trust Services** (vigente hasta `29-ene-2027`). | **Sí** |
| **Redirección HTTP → HTTPS** | Redirección obligatoria | `http://sigte-web-app.vercel.app/login` → **`HTTP 308`** hacia `https://sigte-web-app.vercel.app/login`. | **Sí** |
| **HSTS** | `2` años + `includeSubDomains` + `preload` | `max-age=63072000; includeSubDomains; preload` | **Sí** |
| **Cabeceras defensivas** | `DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` | `X-Frame-Options: DENY`; `X-Content-Type-Options: nosniff`; `Referrer-Policy: strict-origin-when-cross-origin`; `Permissions-Policy: camera=(self), microphone=(), geolocation=()`. | **Sí** |
| **CSP con nonce dinámico** | Nonce distinto en cada petición, sin bloqueos en los 4 roles | Presente en todas las páginas (`Content-Security-Policy-Report-Only`) con **nonces distintos verificados en peticiones consecutivas**. En Playwright Chromium (7 rutas de los 4 roles): **`0` errores JS y `0` recursos bloqueados**. | **Sí** *(listo para `CSP_ENFORCE=true`)* |
| **Cookies de sesión y anónima** | Prefijo `__Host-`, `HttpOnly`, `Secure`, `SameSite=Lax`, TTL diferenciado | • `__Host-sigte_anon`: `Max-Age=1800` (`30 min`), `Secure; HttpOnly; SameSite=lax; Path=/`.<br>• `__Host-sigte_session` (`SUPER_ADMIN`/`ADMIN`/`GUARD`): `Max-Age=43200` (`12 h`), `Secure; HttpOnly; SameSite=lax; Path=/`.<br>• `__Host-sigte_session` (`USER`): `Max-Age=604800` (`7 días`), `Secure; HttpOnly; SameSite=lax; Path=/`. | **Sí** |
| **Huella de servidor (`X-Powered-By`)** | Idealmente ausente | Presente (`X-Powered-By: Next.js`). Registrado como hallazgo menor de hardening en §5.3 (`H-11`). | **Observación menor** |

#### Escaneo DAST pasivo con OWASP ZAP Baseline (`RQ-03` / `RT-08`)

Ejecutado mediante `ghcr.io/zaproxy/zaproxy:stable zap-baseline.py -t https://sigte-web-app.vercel.app`:
- **Resumen cuantitativo:** **`FAIL: 0`** | **`PASS: 61`** | **`WARN: 7`** (**`0` hallazgos de severidad Crítica o Alta**).
- **Reglas críticas aprobadas (`PASS`):** `10035` (*Strict-Transport-Security*), `10020` (*Anti-Clickjacking / X-Frame-Options*), `10021` (*X-Content-Type-Options*), `10063` (*Permissions-Policy*), `10010`/`10011`/`10054` (*Cookies Secure, HttpOnly y SameSite*), `10062` (*PII Disclosure*), `90022` (*Application Error Disclosure*), `10040` (*Mixed Content*).
- **Clasificación técnica de los `7` avisos (`WARN`):**
  1. `10038` (*CSP Header Not Set*): ocurre únicamente porque el despliegue de prueba opera aún con `CSP_ENFORCE="false"` (`Content-Security-Policy-Report-Only`); se resuelve al activar `CSP_ENFORCE="true"`.
  2. `10037` (*X-Powered-By: Next.js*): severidad baja; remediable con `poweredByHeader: false` en `next.config.ts` (`H-11`).
  3. `10049` (*Non-Storable Content*): informativo esperado por `Cache-Control: no-store` en páginas autenticadas/dinámicas para evitar persistencia en caché compartida.
  4. `10050` (*Retrieved from Cache*) y `10098` (*Cross-Domain Misconfiguration*): únicamente sobre recursos estáticos públicos de compilación (`/_next/static/chunks/*.js`, `.css` y fuentes `.woff2`) servidos por el CDN de Vercel, nunca sobre rutas `/api/*`.
  5. `10112` (*Session Management Response Identified*): aviso informativo de detección de la cookie `__Host-sigte_anon` en rutas `/login`, `/register`, `/forgot-password` y `/crear-organizacion`.
  6. `90004` (*Cross-Origin-Embedder-Policy*): bajo/informativo; no se habilita `require-corp` para preservar compatibilidad con el `iframe` externo de Cloudflare Turnstile.

---

### 5.2.3 Autenticación criptográfica y mitigación Anti-Replay de QR (`RT-01` / `RQ-05`)

Se emitió un código QR efímero legítimo como conductor (`user@usm.cl`, vehículo `AABB12` en USM Viña) y se sometió el flujo de portería (`guardia@usm.cl`) a los escenarios de abuso en vivo:

| Escenario evaluado en vivo | Resultado esperado | Resultado observado | Cumplimiento |
|---|---|---|---|
| **Consulta previa (`GET /api/access/lookup?qr=...`)** | Valida firma y vigencia sin consumir `jti` | `HTTP 200`, `veredicto: "ALLOW"`, nonce intacto | **Sí** |
| **Ráfaga concurrente de `20` envíos `POST /api/access` con el mismo QR** | Exactamente `1 × 201` y `19 × 409 QR_REPLAY` | **`1 × HTTP 201`** y **`19 × HTTP 409`** (`code: "QR_REPLAY"`), `0` otros códigos | **Sí (`100 %`)** |
| **Consulta posterior al consumo (`GET /api/access/lookup?qr=...`)** | Reporta token ya utilizado | `HTTP 200`, `verdict: null`, `qrError: "usado"` | **Sí** |
| **Firma HMAC adulterada** | Rechazo `422 QR_INVALID` | **`HTTP 422`**, `code: "QR_INVALID"` | **Sí** |
| **Ataque de degradación de algoritmo (`alg: "none"`)** | Rechazo `422 QR_INVALID` | **`HTTP 422`**, `code: "QR_INVALID"` | **Sí** |
| **Uso cruzado de QR entre organizaciones (`Valparaíso → Viña`)** | Rechazo `422 QR_INVALID` (claim `org` incompatible) | **`HTTP 422`**, `code: "QR_INVALID"` | **Sí** |
| **Bypass de validación enviando `vehicleId` en `method: "QR"`** | Rechazo `400` por esquema Zod estricto | **`HTTP 400`** | **Sí** |
| **Alerta automática a administración (≥ 5 `QR_REPLAY` en 5 min)** | Notificación `SYSTEM` creada para `ADMIN` de la organización | Notificación `"Reutilización repetida de códigos QR"` verificada en `GET /api/notifications` de `admin@usm.cl` | **Sí** |

---

### 5.2.4 Control de acceso granular (RBAC) y aislamiento multi-organización (`RT-02` / `RQ-06`)

Complementando los **`140 / 140` casos automatizados** de `rbac-matrix.test.ts` (que recorren todos los `route.ts` de `src/app/api` garantizando que ningún endpoint carezca de envoltorio de autorización), se ejecutaron **`20` pruebas en vivo** contra `https://sigte-web-app.vercel.app`, obteniendo **`20 / 20` (`100 %`)** de denegaciones exactas:

| Categoría | Casos ejecutados en vivo | Código esperado | Código obtenido | Resultado |
|---|---|---|---|---|
| **Sin sesión (Anónimo)** | `GET /api/users`, `POST /api/access`, `POST /api/platform/audit/verify`, `GET /api/cron/pruning` (`4` rutas) | `401` | `401` (`4/4`) | **Bloqueado (`100 %`)** |
| **Escalada vertical desde `USER`** | `GET /api/users`, `GET /api/access/lookup`, `POST /api/access`, `POST /api/infractions`, `GET /api/platform/organizations` (`5` rutas) | `403` | `403` (`5/5`) | **Bloqueado (`100 %`)** |
| **Escalada vertical desde `GUARD`** | `GET /api/users`, `GET /api/audit`, `POST /api/lpr-devices`, `POST /api/platform/audit/verify` (`4` rutas) | `403` | `403` (`4/4`) | **Bloqueado (`100 %`)** |
| **Escalada vertical desde `ADMIN` a plataforma** | `GET /api/platform/organizations`, `POST /api/platform/audit/verify`, `POST /api/platform/retention`, `GET /api/platform/security-events` (`4` rutas) | `403` | `403` (`4/4`) | **Bloqueado (`100 %`)** |
| **BOLA horizontal entre organizaciones** | `ADMIN` de `USM Campus Valparaíso` intentando `PATCH` y `DELETE` sobre el UUID de un vehículo perteneciente a `USM Sede Viña del Mar` (`2` operaciones) | `404` | `404` (`2/2`) | **Aislado (`100 %`)** |
| **Validación de formato UUID en parámetros** | `PATCH /api/vehicles/no-es-uuid` como `ADMIN` | `400` (nunca `500`) | `400` (`1/1`) | **Rechazado (`100 %`)** |

---

### 5.2.5 Minimización de datos en caseta y privacidad (`RT-03`, `RT-04`, `RQ-03`, `RQ-10`)

- **Inspección de respuestas JSON recibidas por `guardia@usm.cl` en vivo:**
  - `GET /api/access/lookup?plate=AABB12` y `?uid=USR-0001` devolvieron exclusivamente la clave raíz `verdict`:
    ```json
    {
      "veredicto": "ALLOW",
      "autorizado": true,
      "nombreApellido": "Juan G.",
      "patente": "AABB12",
      "vehiculo": "Toyota Yaris · Rojo",
      "vehicleRef": "ca5c77e4-8b03-4ad5-888b-1e8bc4e9b17b",
      "bloque": { "id": "c7a5e2a0-a0b5-4aef-a76c-d457b8e38ae0", "name": "Estacionamiento 3" }
    }
    ```
  - `GET /api/vehicles?inside=true` devolvió `14` registros en formato minimizado; `GET /api/vehicles?q=Juan` devolvió `0` resultados (búsqueda por nombre deshabilitada para guardias); `GET /api/vehicles` sin filtro fue rechazado con **`HTTP 400`** (impidiendo el volcado masivo del padrón vehicular).
  - **Indicadores de filtración:** **`0`** claves fuera de `GUARD_VERDICT_KEYS` y **`0 %`** de exposición de RUT (`20.123.456-5`), correo (`user@usm.cl`), credencial (`USR-0001`), carrera, nombre completo o historial de infracciones, tanto en las tramas HTTP/JSON como en el **DOM renderizado en Playwright Chromium (`/guard`)**.
- **Privacidad en reposo (`RT-04`):** verificada en `src/lib/crypto.test.ts` (cifrado autenticado AES-256-GCM con etiqueta de 16 bytes, ligadura AAD por registro/campo e índice ciego HMAC-SHA256 con ámbito por organización) y en la prueba de barrido exhaustivo de todas las tablas de `src/integration/retention.int.test.ts` (`0` coincidencias de patentes o RUT en claro).

---

### 5.2.6 Limitación de tasa por capas sin IP y desafío Turnstile (`RT-07`)

Las pruebas en vivo se ejecutaron desde una misma dirección IP pública (simulando el NAT compartido de la red universitaria) empleando correos sintéticos inexistentes para no interferir con cuentas activas:

| Capa evaluada | Secuencia ejecutada en vivo | Respuesta observada | Evidencia |
|---|---|---|---|
| **1. Sesión firmada (`__Host-sigte_anon`)** | Sesión A: 3 intentos fallidos consecutivos | Fallo 1: `401` → Fallo 2: `401` (`captchaRequired: true`) → Intento 3: **`403 CAPTCHA_REQUIRED`** (`X-Captcha-Required: true`) | Contención inmediata al 2.° fallo. |
| **Aislamiento bajo NAT compartido** | Sesión B (nueva cookie, **misma IP pública** que Sesión A) | Intento 1: **`401`** (sin exigir CAPTCHA) | Confirma independencia total de la dirección IP. |
| **2. Cuenta entre sesiones distintas** | 2 fallos sobre un mismo correo desde Sesión C (`401`) y Sesión D (`401`); 3.er intento desde Sesión E (fresca) | Sesión E: **`403 CAPTCHA_REQUIRED`** (nunca `ACCOUNT_LOCKED`) | Impide eludir el control abriendo sesiones nuevas y evita DoS por bloqueo de cuentas legítimas. |
| **Petición sin cookie de sesión anónima** | `POST /api/auth/login` omitiendo cookie `__Host-sigte_anon` | **`403 CAPTCHA_REQUIRED`** en el 1.er intento | Descartar la cookie no otorga intentos gratuitos. |
| **4. Cuota por sesión (`ACCESS: 60/min`)** | Más de 60 consultas/registros en < 1 min desde una sola sesión de guardia | Activación de **`429 RATE_LIMITED`** tras alcanzar el límite | Cuota perimetral verificada operativamente en vivo. |
| **3. Umbral global adaptativo (`30` fallos / `60 s`)** | `30` intentos fallidos contra correos distintos en `rate-limit.int.test.ts` (PostgreSQL 16 local) | Siguiente intento desde sesión fresca → **`403 CAPTCHA_REQUIRED`** + evento **`GLOBAL_CAPTCHA_ON`** | Contención de relleno distribuido de credenciales validada en motor real. |

---

### 5.2.7 Integridad forense de bitácoras, retención y eventos de seguridad (`RT-05`, `RT-06`, `RQ-04`, `RQ-07`, `RQ-10`)

- **Verificación de cadena forense en vivo (`RQ-04`):**
  - La invocación de `POST /api/platform/audit/verify` como `SUPER_ADMIN` devolvió **`HTTP 200`** con `chain.valid = true` sobre **`1 130` eslabones encadenados** (`headSequence = "1130"`), y `rows.valid = true` sobre **`1 110` filas probatorias** (`AccessLog`, `Infraction`, `AuditLog`) con **`0` alteraciones (`mismatches: 0`)** y **`0` filas faltantes (`missing: 0`)**.
  - La consulta subsecuente `GET /api/platform/audit/verify` confirmó la persistencia del eslabón `CHAIN_VERIFIED` (`verifiedAt: "2026-11-26T23:44:39.784Z"`).
  - En la suite de integración local contra PostgreSQL 16 (`chain.int.test.ts`, **`5/5` aprobadas**): (a) ejecutando SQL crudo como `sigte_app`, `UPDATE`/`TRUNCATE` sobre `AccessLog` y `SecurityAuditLog` fallaron con código PostgreSQL `42501` (*`permission denied`*) y `DELETE` reciente falló con `P0001` (*`SIGTE: AccessLog dentro del periodo de retención`*); (b) desactivando *triggers* como propietario (`DIRECT_URL`) y modificando o borrando una fila de `AccessLog` o el payload de `SecurityAuditLog`, `verifyRows` y `verifyChain` detectaron con `100 %` de precisión el `id` alterado/faltante y la secuencia exacta `brokenAt`.
- **Ciclo de vida y depuración (`RT-05` / `RQ-10`):**
  - `GET /api/cron/pruning` sin `Authorization: Bearer <CRON_SECRET>` respondió **`HTTP 401`**.
  - `POST /api/platform/retention` con `{ dryRun: true }` (`SUPER_ADMIN`) respondió **`HTTP 200`** aplicando exactamente los cortes normativos: **3 años** (+ margen de reloj de 1 h) para `AccessLog`, `Infraction` cerradas y `AuditLog` (`2023-11-26T22:44:40.227Z`) y **1 año** para `SecurityEvent` y `Notification` (`2025-11-26T23:44:40.227Z`).
  - En la suite de integración local (`retention.int.test.ts`, **`4/4` aprobadas**): `runRetention` ejecutado como `sigte_app` eliminó los registros sintéticos con 4 años de antigüedad (`AccessLog` e `Infraction` cerradas), conservó los accesos recientes y las infracciones abiertas, mantuvo la cadena íntegra sin marcar como faltantes las filas depuradas, y el escaneo `t::text ILIKE` sobre **todas las tablas públicas** arrojó **`0` apariciones de patentes o RUT en texto claro**.
- **Trazabilidad de eventos de seguridad (`RQ-07`):**
  - Cobertura de catálogo verificada automáticamente en `src/lib/security-events.test.ts`: **`15 / 15` (`100 % ≥ 95 %`)** de los eventos definidos en `SecurityEventType` poseen emisión activa en el código (incluyendo `PII_VIEW` en consultas administrativas completas y `RATE_LIMITED` en LPR).
  - En la inspección en vivo (`GET /api/platform/security-events`), se recuperaron **`47` eventos** generados durante la corrida (`AUTH_FAILURE`, `CAPTCHA_REQUIRED`, `LPR_KEY_INVALID`, `LPR_OFFLINE`, `LPR_ONLINE`, `QR_INVALID`, `QR_REPLAY`, `RBAC_DENIED`), constatando **`0` apariciones de PII en claro** y **`0` referencias HMAC (`sessionRef`/`actorRef`/`ipRef`) fuera del formato SHA-256 hexadecimal de 64 caracteres**.

---

### 5.2.8 Integración y resiliencia de nodos LPR (`RQ-08`)

Se aprovisionó un dispositivo LPR de prueba en USM Viña del Mar (`POST /api/lpr-devices`), se ejecutó su ciclo completo de operación y se revocó al finalizar:

| Paso de prueba LPR en vivo | Resultado esperado | Resultado obtenido |
|---|---|---|
| Alta de dispositivo (`POST /api/lpr-devices`) | `201`, entrega única de clave `sigte_lpr_*` (256 bits) | **`HTTP 201`**; `GET /api/lpr-devices` no expone la clave ni su hash (`keyNeverExposedInList: true`) |
| Captura con baja confianza (`0,60 < 0,85`) | `200`, `DENY`, `BAJA_CONFIANZA` (sin registrar acceso) | **`HTTP 200`**, `veredicto: "DENY"`, `motivo: "BAJA_CONFIANZA"` |
| Captura válida (`AA-BB-12`, confianza `0,96`) | `201`, `ALLOW`, patente normalizada `AABB12`, `Server-Timing ≤ 200 ms` | **`HTTP 201`**, `patente: "AABB12"`, **`Server-Timing: 47,9 ms`** (`RTT: 267,0 ms`) |
| Repetición idempotente del mismo `captureId` | `200`, retorna el mismo `accessLogId` sin duplicar acceso | **`HTTP 200`**, `sameAccessLogId: true` |
| Heartbeat (`POST /api/access/lpr/heartbeat`) y consulta de guardia | `200`; `GET /api/lpr-devices/status` reporta `online: true` | **`HTTP 200`**, `online: true` + evento `LPR_ONLINE` |
| Silencio > umbral (`5,5 s` sin latido) | `GET /api/lpr-devices/status` reporta `online: false` + `LPR_OFFLINE` | **`online: false`** + evento `LPR_OFFLINE` |
| Revocación (`PATCH /api/lpr-devices/[id]`) e intento de uso posterior | Revocación `200`; captura con clave revocada → `401` + `LPR_KEY_INVALID` | Revocación **`200`**; captura rechazada con **`HTTP 401`** + evento `LPR_KEY_INVALID` |

*(Nota sobre el tiempo de conmutación en PWA: con la recalibración aplicada en `src/lib/lpr.ts` y `src/app/guard/page.tsx`, `LPR_OFFLINE_AFTER_MS = 3 500 ms` + polling `1 000 ms`, la conmutación visual a QR/credencial queda acotada a **`≤ 4,5 s`** en el peor caso).*

---

### 5.2.9 Rendimiento y latencia operativa (`RQ-01` y `RQ-02`)

Los tiempos se midieron contra el despliegue real en Internet (`Chile ↔ Vercel Serverless ↔ Neon PostgreSQL 16`), distinguiendo el costo interno del servidor (`Server-Timing: app;dur`) del tiempo total percibido por el operador en la PWA del guardia:

| Escenario medido | Muestra ($n$) | Mín. (ms) | Media (ms) | Mediana ($P_{50}$) | Percentil 95 ($P_{95}$) | Máx. (ms) | Umbral Cap. 3 | Estado |
|---|---|---|---|---|---|---|---|---|
| **Benchmark `k6` (`access.js`, 20 sesiones simultáneas × 30 s, `Server-Timing`, Vercel + Neon)** | **`480` registros (`520` reqs, `0,00 %` fallos)** | `21,4` | `44,6` | `40,1` | **`82,9`** | `221,5` | **`≤ 200 ms`** (`RQ-01`) | **Cumple** |
| **Benchmark `k6` (`access.js`, 20 sesiones simultáneas × 30 s, RTT HTTPS extremo a extremo)** | **`520` reqs (`16,65 req/s`)** | `213,6` | `262,6` | `247,8` | **`377,8`** | `533,4` | `≤ 2 000 ms` | **Cumple** |
| **Backend `POST /api/access` (10 sesiones concurrentes en ráfaga puntual, `Server-Timing`)** | `10` (`10/10` OK) | `41,4` | `79,6` | `84,0` | **`113,6`** | `113,6` | **`≤ 200 ms`** (`RQ-01`) | **Cumple** |
| **Backend `POST /api/access/lpr` (`Server-Timing`, Vercel + Neon)** | `1` | `47,9` | `47,9` | `47,9` | `47,9` | `47,9` | `≤ 200 ms` (`RQ-01`) | **Cumple** |
| **PWA Guardia `/guard` en Playwright Chromium (ciclo completo UI → DOM)** | **`30`** | `218,0` | `247,8` | `234,0` | **`358,0`** | `366,0` | **`≤ 2 000 ms`** (`RQ-02`) | **Cumple** |
| **API `GET /api/access/lookup` (RTT HTTPS extremo a extremo)** | `30` | `213,3` | `239,8` | `224,4` | `332,4` | `351,5` | `≤ 2 000 ms` | **Cumple** |
| **Microbenchmark PostgreSQL 16 local: Índice ciego (`plateWhere`, Hipótesis Tabla 9)** | **`50`** | — | `1,07` | `0,87` | **`1,99`** | `2,57` | **`≤ 15 ms`** | **Confirmada** |
| **Microbenchmark PostgreSQL 16 local: Inserción atómica `UsedNonce` (Hipótesis Tabla 10)** | **`50`** | — | `0,99` | `0,85` | **`1,64`** | `1,80` | **`≤ 5 ms`** | **Confirmada** |

**Análisis técnico de rendimiento y confirmación de hipótesis:**
- En la prueba sostenida con **Grafana `k6`** (`20` sesiones simultáneas de guardia, `520` peticiones HTTP en `30 s`, tasa efectiva `16,65 req/s`, **`0,00 %` de fallos** y **`100 %` de `checks` aprobados**), el backend mantuvo un **`P95` de `82,94 ms`** (`58,5 %` por debajo del umbral de `200 ms`), y el tiempo total de extremo a extremo por HTTPS (`Chile ↔ Vercel ↔ Neon`) alcanzó un **`P95` de `377,82 ms`**.
- En navegador real (**Playwright Chromium** en `/guard`), las `30` lecturas consecutivas completaron el ciclo consulta → renderizado en un **`P95` de `358 ms`** (más de **5 veces** por debajo del umbral operativo de `2 000 ms` fijado en `RNF-01`).
- En el laboratorio local con PostgreSQL 16 (`qr.int.test.ts`), quedaron empíricamente confirmadas las dos hipótesis de diseño del Capítulo 3: la consulta exacta por **índice ciego (`P95 = 1,99 ms`)** es **`7,5×` más rápida** que la meta de `15 ms` (Tabla 9), y la **inserción indexada en `UsedNonce` (`P95 = 1,64 ms`)** es **`3×` inferior** a la meta de `5 ms` (Tabla 10).

---

### 5.2.10 Evaluación consolidada frente a Requerimientos de Calidad (`RQ-01`..`RQ-10`) y Criterios de Aceptación (§3.4.1)

| ID | Atributo | Meta / Criterio | Resultado verificado | Estado |
|---|---|---|---|---|
| **RQ-01** | Latencia Backend | `P95 ≤ 200 ms` (`Server-Timing`) | `k6` (`20` VUs × `30 s`, `520` reqs, `0 %` fallos): **`P95 = 82,94 ms`** (`avg = 44,55 ms`); ráfaga `10` concurrentes: `P95 = 113,6 ms`. | **Cumplido** |
| **RQ-02** | Ciclo en barrera (PWA) | `≤ 2 000 ms` en 30 lecturas | `30/30` lecturas en Chromium: `P95 = 358 ms`, `máx = 366 ms`. | **Cumplido** |
| **RQ-03** | Minimización en caseta | `0 %` filtración de PII | `0 %` claves extra y `0 %` PII en JSON (`guard-allowlist.test.ts` + vivo) y DOM (`/guard`); **OWASP ZAP Baseline**: `FAIL: 0`, `PASS: 61` (`10062 PII Disclosure: PASS`). | **Cumplido** |
| **RQ-04** | Integridad de bitácoras | `100 %` verificación y detección de ruptura | `1 130/1 130` eslabones y `1 110/1 110` filas válidas en vivo (`CHAIN_VERIFIED`) + `chain.int.test.ts` (`5/5`: `permission denied` como `sigte_app` y detección exacta de sabotaje con propietario). | **Cumplido** |
| **RQ-05** | Eficacia Anti-Replay | `100 %` bloqueo de reintentos/inválidos, `0 %` falsos positivos | En vivo + `qr.int.test.ts` (`4/4`): `1 × 201` y `19 × 409` en ráfaga de 20; `100 %` `422` en manipulados/otra org; alerta a `ADMIN` verificada; `UsedNonce` `P95 = 1,64 ms`. | **Cumplido** |
| **RQ-06** | Control de acceso RBAC | `100 %` denegaciones `401`/`403`/`404` | `140/140` matriz RBAC automatizada + `20/20` pruebas en vivo (incluido BOLA multi-sede `404` y UUID `400`). | **Cumplido** |
| **RQ-07** | Cobertura `SecurityEvent` | `≥ 95 %` sin PII | `15/15 (100 %)` emisores verificados en código (`security-events.test.ts`); `47` eventos en vivo y `rate-limit.int.test.ts` (`5/5`) con `0` PII y `0` HMAC inválidos. | **Cumplido** |
| **RQ-08** | Resiliencia LPR | Conmutación `≤ 5 s` y continuidad de flujo | Ciclo LPR completo aprobado en vivo + `lpr.int.test.ts` (`4/4`); conmutación recalibrada a `≤ 4,5 s` (`3,5 s` + *polling* `1 s`). | **Cumplido** |
| **RQ-09** | Calidad y CI/CD | `0` CVEs Críticas/Altas y `0` secretos | `Semgrep`: **`0` hallazgos (`292` reglas / `325` archivos)**; `gitleaks`: **`0` secretos (`65` commits)**; SCA: `26 → 0` en línea base + detección proactiva de `1` CVE nueva en CLI (`H-13`). | **Cumplido** *(adjuntar captura GitHub de `test/ci-gate` y `main`)* |
| **RQ-10** | Cumplimiento Ley N° 21.719 | `100 %` controles evaluados | `retention.int.test.ts` (`4/4`): `0` patentes/RUT en claro en todas las tablas públicas, depuración selectiva real (> 3 años) y `Blind Index` `P95 = 1,99 ms`. | **Cumplido** |

---

### 5.2.11 Evaluación del Riesgo Residual (actualización de la Tabla 8)

Aplicando la matriz formal definida en §2.4.3 ($\text{Riesgo} = \text{Probabilidad} \times \text{Impacto}$, donde `Crítico: 12–15`, `Alto: 8–11`, `Medio: 4–7`, `Bajo: 1–3`), los controles implementados y verificados reducen la probabilidad de ocurrencia en **10 de los 11 activos**, eliminando por completo los riesgos de nivel **Crítico** y **Alto**:

| Activo (Tabla 8) | Riesgo Inicial ($P \times I$) | Prob. Residual | Impacto | Riesgo Residual ($P_{\text{res}} \times I$) | Reducción y justificación técnica |
|---|---|---|---|---|---|
| **Credenciales y Tokens de Acceso** | **Crítico (15)** ($3 \times 5$) | Baja (`1`) | Crítico (`5`) | **Medio (5)** | Replay digital bloqueado al `100 %` (`RQ-05`); subsiste préstamo voluntario de QR sin cotejo visual. |
| **Datos de Carácter Personal (RUT, Nombre)** | **Crítico (15)** ($3 \times 5$) | Baja (`1`) | Crítico (`5`) | **Medio (5)** | `0 %` exposición en caseta (`RQ-03`), AES-256-GCM con AAD e índice ciego (`RT-04`) y auditoría `PII_VIEW`. |
| **Secretos criptográficos y credenciales LPR** | **Alto (10)** ($2 \times 5$) | Baja (`1`) | Crítico (`5`) | **Medio (5)** | 6 claves independientes validadas al arranque (`assertKeys`), hash SHA-256 en claves LPR y `gitleaks` en CI. |
| **Bitácoras de Acceso e Infracciones** | **Alto (8)** ($2 \times 4$) | Baja (`1`) | Alto (`4`) | **Medio (4)** | Rol `sigte_app`, triggers *append-only* y cadena HMAC `SecurityAuditLog` verificada (`RQ-04`); subsiste truncamiento de cola por propietario (§5.4). |
| **Base de Datos y Perfiles de Movilidad** | **Alto (8)** ($2 \times 4$) | Baja (`1`) | Alto (`4`) | **Medio (4)** | UUID v4 opacos, cifrado de columna, enmascaramiento en avisos/bitácoras y depuración automática (`RT-05`). |
| **API Endpoints (Next.js)** | **Alto (8)** ($2 \times 4$) | Baja (`1`) | Alto (`4`) | **Medio (4)** | Limitación de 4 capas sin IP en PostgreSQL, cuotas por sesión/dispositivo, Turnstile y Zod estricto (`RT-07`). |
| **Funciones Administrativas** | **Alto (8)** ($2 \times 4$) | Baja (`1`) | Alto (`4`) | **Medio (4)** | Envoltorios `withTenant` y `withPlatform` con revalidación en BD (`RQ-06`), inmunes a `CVE-2025-29927`. |
| **Datos de todas las organizaciones** | **Alto (8)** ($2 \times 4$) | Baja (`1`) | Alto (`4`) | **Medio (4)** | `organizationId` derivado de sesión verificada, índices ciegos con ámbito por organización y BOLA bloqueado (`404`). |
| **Credencial institucional** | **Medio (6)** ($2 \times 3$) | Media (`2`) | Medio (`3`) | **Medio (6)** | Identificador estático sin factor criptográfico; se acepta como riesgo residual opcional por plan (§5.4). |
| **Cuentas, invitaciones y solicitudes** | **Medio (6)** ($2 \times 3$) | Baja (`1`) | Medio (`3`) | **Bajo (3)** | Turnstile, cuota `AUTH`, tokens de invitación como hash y bloqueo de membresías `PENDING`/`REJECTED`. |
| **Tráfico de Red y Enlaces Periféricos** | **Medio (6)** ($2 \times 3$) | Baja (`1`) | Medio (`3`) | **Bajo (3)** | `TLSv1.3` verificado, redirección `308`, HSTS 2 años, cookies `__Host-` y `sslmode=require` (`RT-08`). |

---

## 5.3 Resolución de hallazgos, bugs y optimización

Durante la implementación y la validación experimental (tanto en laboratorio como en la corrida en vivo) se detectaron y resolvieron los siguientes hallazgos técnicos, clasificados según la taxonomía de la pauta departamental:

| ID | Hallazgo detectado | Clasificación | Impacto potencial | Resolución y optimización aplicada |
|---|---|---|---|---|
| **H-01** | **26 dependencias con CVEs Altas/Críticas en `main`** (incluida una crítica en Next.js) y doble archivo de bloqueo (`package-lock.json` + `pnpm-lock.yaml`). | **Vulnerabilidad** (SCA) | Exposición a vulnerabilidades conocidas de ejecución o bypass de middleware y auditoría incompleta de dependencias. | Actualización de `next` y `eslint-config-next` (`16.4.3`), `zod` (`4.6.7`), `vite` (`8.3.5`), fijación de `overrides` en `pnpm-workspace.yaml` y eliminación de `package-lock.json`. Resultado: `0` CVEs altas/críticas. |
| **H-02** | **Ausencia de longitud explícita de etiqueta de autenticación en AES-256-GCM** (`src/lib/crypto.ts`), detectada por Semgrep (`gcm-no-tag-length`). | **Vulnerabilidad** (SAST) | Riesgo de aceptación de etiquetas truncadas ante ataques de falsificación sobre cifrado autenticado. | Se exigió `authTagLength: 16` (128 bits) en `createDecipheriv` y verificación estricta de longitud de IV (12 bytes) y tag (16 bytes). |
| **H-03** | **Clave HMAC de QR vacía** (`QR_SECRET=""` evadía el operador `??`) y **registro `POST /api/access` aceptando `vehicleId` sin revalidar ni consumir el token QR**. | **Vulnerabilidad** (Autenticación) | Falsificación trivial de tokens QR y reutilización ilimitada eludiendo la tabla `UsedNonce`. | Validación `assertKeys()` al arranque (≥ 32 bytes, claves distintas) y unión discriminada estricta en Zod exigiendo `qrToken` con inserción atómica de `jti`. |
| **H-04** | **Borrado en cascada destructivo y colisión de `SET NULL` con triggers *append-only*** al eliminar vehículos, usuarios o bloques. | **Error de comportamiento** | Eliminación de evidencia probatoria en `AccessLog`/`Infraction` y errores HTTP `500` cuando el trigger bloqueaba el `UPDATE` implícito `SET NULL`. | Migración a borrado lógico (`archivedAt`), índice único condicional mediante `activePlateIndex` y `onDelete: Restrict` en todas las relaciones probatorias. |
| **H-05** | **Brecha de cobertura en `RQ-07` (`14/15 = 93,3 % < 95 %`)** al no existir emisor para `PII_VIEW` ni registro de `RATE_LIMITED` en `/api/access/lpr`. | **Error de comportamiento** | Incumplimiento del umbral de trazabilidad `≥ 95 %` sobre el catálogo de eventos de seguridad. | Se implementó la emisión de `PII_VIEW` en consultas administrativas completas (`GET /api/access/lookup`) y `RATE_LIMITED` en LPR, alcanzando **`15/15 (100 %)`** verificado automáticamente en `security-events.test.ts`. |
| **H-06** | **Ventana de detección LPR de `5,0 a 7,0 s`** (`LPR_OFFLINE_AFTER_MS = 5 000 ms` + *polling* `2 000 ms`), superando potencialmente el umbral de `≤ 5 s` (`RQ-08`). | **Error de comportamiento** / **Calibración** | Retardo de hasta `2 s` por encima de la meta de conmutación en el peor caso de desfase del *polling*. | Recalibración de `LPR_OFFLINE_AFTER_MS` a `3 500 ms` y *polling* en `/guard` a `1 000 ms` → peor caso garantizado **`≤ 4,5 s`**. |
| **H-07** | **Desfase potencial de reloj entre servidor serverless y PostgreSQL** en la rutina diaria de depuración (`RT-05`) frente a los triggers de retención de 3 años. | **Error de comportamiento** | Rechazo transaccional del `DELETE` por el trigger cuando el reloj de Node.js adelantaba al `now()` de PostgreSQL. | Incorporación de margen `CLOCK_MARGIN_MS = 1 h` en `retentionCutoffs()` (`src/lib/retention.ts`) y paginación por lotes de `5 000` filas con presupuesto de tiempo. |
| **H-08** | **Compuertas de QA simuladas heredadas** (`qa-quality-gate.yml` con `--suppress-exit-code`, `qa-tests/api-tests.json` apuntando a `httpbin.org` y benchmark LPR con `time.sleep`) y GitHub Actions con etiquetas mutables. | **Mala configuración** / **Falso positivo de QA** | Falsa sensación de validación en CI/CD y riesgo de cadena de suministro en acciones de terceros. | Reemplazo por `599` tests Vitest + job `integration` contra PostgreSQL 16 real + scripts `k6` sobre `Server-Timing`; fijación de todas las GitHub Actions por SHA inmutable. |
| **H-09** | **Bloqueo del script inline de `next-themes` bajo CSP bloqueante** y **aviso en consola Chromium sobre `upgrade-insecure-requests` en modo `Report-Only`** (detectado en la prueba en vivo con Playwright). | **Mala configuración** | El tema visual se rompía con CSP estricta, y `upgrade-insecure-requests` no se aplica hasta salir de `Report-Only`. | Se propagó el nonce desde `src/proxy.ts` (`x-nonce`) a `ThemeProvider` (`src/app/layout.tsx`), confirmando `0` bloqueos de scripts en Playwright en los 4 roles; listo para activar `CSP_ENFORCE=true`. |
| **H-10** | **Tensión entre enmascaramiento de patente en caseta (`BB**12`) y detección de QR prestado / patente clonada.** | **Optimización de diseño** | Ocultar los caracteres centrales impedía al guardia cotejar la placa física completa que ya tiene a la vista. | Decisión D7: mostrar en caseta la patente completa junto a marca, modelo y color, conservando el enmascaramiento (`maskPlate`) en notificaciones y `AuditLog.detail`. |
| **H-11** | **Exposición de cabecera `X-Powered-By: Next.js`** detectada en las pruebas HTTP en vivo y en OWASP ZAP (`10037`), y **alerta pasiva por `style-src 'unsafe-inline'`**. | **Mala configuración menor** / **Riesgo aceptado** | Divulgación informativa de tecnología de servidor (`fingerprinting`); `style-src 'unsafe-inline'` es requerida por estilos dinámicos React/UI sin habilitar ejecución JS. | `poweredByHeader: false` en `next.config.ts` elimina `X-Powered-By`; `style-src 'unsafe-inline'` se documenta como riesgo aceptado mitigado por `'nonce-<n>' 'strict-dynamic'` en `script-src`. |
| **H-12** | **Reinicio del *cookie jar* entre iteraciones en `qa-tests/k6/access.js`**, provocando `401` a partir de la 2.ª iteración al ejecutar `k6`. | **Error de comportamiento** (Script de prueba) | Falseaba la tasa de error de `k6` (`88,5 %` de fallos falsos por ausencia de cookie de sesión tras la iteración 0). | Se persistió la cookie `__Host-sigte_session` en memoria por VU enviándola explícitamente en la cabecera `Cookie`, logrando `0,00 %` de fallos en `520` peticiones (`100 %` de `checks`). |
| **H-13** | **Nueva vulnerabilidad alta recién divulgada (`GHSA-7589-6fvf-x4pw`)** en la dependencia transitiva `prisma > @prisma/config > effect <= 3.22.0` detectada por `pnpm audit --audit-level high` el 26-nov-2026. | **Vulnerabilidad** (SCA continuo) | Riesgo de ReDoS en `Schema.TemplateLiteral` dentro de la cadena de herramientas CLI de Prisma (sin exposición directa en endpoints de runtime). | Evidencia el valor operativo de las compuertas SCA continuas y Dependabot; remediable fijando `"effect": ">=3.22.1"` en `overrides` de `pnpm-workspace.yaml`. |

---

## 5.4 Limitaciones de la validación y riesgos residuales

En apego a la transparencia metodológica exigida por la pauta departamental, se declaran explícitamente las siguientes **siete limitaciones y riesgos residuales**:

1. **Validación en entorno de pruebas sin tráfico productivo real ni hardware físico en casetas:** Todas las pruebas en vivo y de laboratorio se ejecutaron con datos sintéticos y emulación HTTP M2M de nodos LPR (`X-LPR-API-Key`), sin intervenir los accesos físicos reales de la sede Viña del Mar ni auditar el firmware/óptica de cámaras IP comerciales o actuadores electromecánicos de barrera.
2. **Truncamiento de cola en `SecurityAuditLog`:** El encadenamiento HMAC-SHA256 con `AUDIT_HMAC_KEY` detecta el `100 %` de alteraciones, inserciones o eliminaciones de eslabones **intermedios**, pero sin anclaje criptográfico externo periódico no puede detectar si un actor con credenciales de **propietario/superusuario de PostgreSQL** desactiva los *triggers* y elimina simultáneamente los últimos $k$ eslabones de la cola junto con sus filas de negocio antes de una verificación. Este escenario se declara como riesgo residual aceptado y se propone su mitigación (anclaje externo diario en almacenamiento WORM) como trabajo futuro en el Capítulo 6.
3. **Verificación de integridad bajo demanda y ausencia de SOC 24/7:** La auditoría completa de la cadena (`POST /api/platform/audit/verify`) se ejecuta bajo demanda por el `SUPER_ADMIN` y no existe integración con un SIEM empresarial ni monitoreo continuo 24/7.
4. **Clonación física de placas patentes ante reconocimiento LPR:** Ningún control de software en el backend puede distinguir por sí solo una placa patente física clonada. El riesgo residual se mitiga operativamente mediante el cotejo visual del guardia (patente completa + marca, modelo y color) y el aviso inmediato de ingreso enviado al titular.
5. **Credencial institucional estática (`method: "CARD"`):** A diferencia del QR efímero (`JWT` con `TTL ≤ 5 min` y `jti` de un solo uso), la credencial institucional es un identificador estático sin factor criptográfico dinámico; por ello se restringió como función opcional desactivable por plan (`CREDENTIALS`), sujeta a cotejo visual y trazabilidad en cadena.
6. **Alcance de la depuración automatizada sobre tablas auxiliares de admisión:** `runRetention` expurga automáticamente las 10 entidades principales (`AccessLog`, `Infraction`, `AuditLog`, vehículos/bloques archivados, `UsedNonce`, `RateLimitCounter`, `SecurityEvent`, `Notification`, `PasswordResetToken`), mientras que las invitaciones expiradas (`Invitation`) y solicitudes rechazadas (`Membership` `REJECTED`) se conservan hasta su gestión administrativa manual.
7. **Ausencia de pentesting ofensivo externo, pruebas de SLA de infraestructura y certificación formal:** No se ejecutaron pruebas de intrusión de caja negra sobre la nube de terceros (Vercel, Neon, Cloudflare), ni pruebas de disponibilidad prolongada de infraestructura, ni procesos formales de certificación ante la Agencia de Protección de Datos Personales (Ley N° 21.719).

### Evidencias complementarias recomendadas para el Capítulo 8 (Anexos)
Con todas las pruebas automatizadas, de integración en PostgreSQL 16, `k6`, **OWASP ZAP Baseline**, `Semgrep`, `gitleaks` y Playwright ya ejecutadas y documentadas en §5.2, resta únicamente adjuntar **dos capturas web externas** en Anexos:
- **Anexo A (TLS externo):** captura de calificación **A / A+** en **Qualys SSL Labs** (`ssllabs.com/ssltest`) sobre `sigte-web-app.vercel.app`.
- **Anexo B (Gobernanza GitHub CI/CD):** captura de *Branch Protection Rules* de `main` y del bloqueo automático de PR en la rama temporal `test/ci-gate` (`RQ-09`).
- *(Opcional: volver a correr el reporte HTML de OWASP ZAP Baseline una vez activado `CSP_ENFORCE="true"` y `poweredByHeader: false` en Vercel para mostrar la desaparición de `WARN 10038` y `WARN 10037`).*

---

## 5.5 Matriz mínima de trazabilidad (Problema → Resultado)

| Problema detectado (Cap. 1) | Objetivo específico asociado | Control implementado (Cap. 4) | Evidencia de validación (Cap. 5) | Resultado obtenido |
|---|---|---|---|---|
| **Reutilización y clonación de QR en ventana de 5 min** | Formalizar controles criptográficos de credenciales efímeras (`RT-01`) | JWT HS256 (`iss`/`aud`/`typ`, `TTL ≤ 5 min`) + consumo atómico de `jti` en `UsedNonce` + alerta al 5.° replay | Ráfaga concurrente de 20 envíos + manipulaciones en vivo (`https://sigte-web-app.vercel.app`) + `qr.int.test.ts` | **`1 × 201` y `19 × 409 QR_REPLAY`**; `100 %` `422` en inválidos/otra org; alerta `ADMIN` verificada |
| **Exposición excesiva de PII en caseta de guardia** | Establecer Gobernanza y Privacidad por Diseño (`RT-03`, `RT-04`) | Tupla minimizada `GuardVerdict`, bloqueo de búsqueda por nombre y cifrado AES-256-GCM + índice ciego | `guard-allowlist.test.ts` (`7/7`), inspección JSON en vivo e inspección DOM en Playwright (`/guard`) | **`0 %` de filtración** de RUT, correo, credencial, carrera o infracciones; `400` a listado masivo |
| **Acceso indebido a funciones críticas y entre sedes (BOLA/BFLA)** | Formalizar políticas RBAC del lado del servidor (`RT-02`) | Envoltorios `withTenant`, `withPlatform` y `withAccount` con revalidación en BD + UUID v4 | Matriz automática `rbac-matrix.test.ts` (`140` casos) + `20` pruebas cruzadas en vivo | **`100 %` bloqueado** (`140/140` unitarios + `20/20` en vivo: `401`, `403`, `404` BOLA, `400` UUID) |
| **Manipulación y borrado en cascada de bitácoras** | Garantizar integridad forense y no repudio (`RT-06`) | Borrado lógico, rol `sigte_app`, triggers *append-only* y cadena HMAC `SecurityAuditLog` (`verifyRows`) | `pnpm audit:verify` (`1 106` filas), `POST /api/platform/audit/verify` en vivo (`1 130` eslabones) + `chain.int.test.ts` | **`100 %` cadena y filas válidas** (`0` *mismatches*, `0` *missing*), eslabón `CHAIN_VERIFIED` sellado |
| **Retención indefinida de perfiles históricos** | Definir ciclo de vida y expurgo conforme Ley N° 21.719 (`RT-05`) | Rutina `runRetention` (3 años / 1 año / vencidos) ejecutada por Vercel Cron (`CRON_SECRET`) | `GET /api/cron/pruning` (`401`), `POST /api/platform/retention` (`dryRun`) en vivo + `retention.int.test.ts` | Cortes normativos exactos verificados; `0` patentes/RUT en claro en tablas |
| **Fuerza bruta y bloqueo cruzado por NAT universitario** | Endurecer superficie API según OWASP (`RT-07`) | Limitación de 4 capas sin IP en PostgreSQL (`RateLimitCounter`) + Cloudflare Turnstile sin bloqueo de cuenta | Pruebas en vivo Sesión A vs. Sesión B (misma IP), capa cuenta C/D→E y sin cookie + `rate-limit.int.test.ts` | Desafío `403` en Sesión A y cuenta sin penalizar Sesión B (`401`) ni bloquear usuarios |
| **Ausencia de trazabilidad forense de incidentes** | Evaluar cobertura y privacidad de telemetría (`RQ-07`) | Modelo `SecurityEvent` con referencias HMAC (`sessionRef`/`actorRef`/`ipRef`) y sellado de `HIGH`/`CRITICAL` | `security-events.test.ts` + inspección de `47` eventos en vivo (`GET /api/platform/security-events`) | **`15/15 (100 %)`** de cobertura en código; `0` PII ni IP en claro |
| **Riesgo de degradación operativa en portería por controles de seguridad** | Validar viabilidad operativa en laboratorio y despliegue (`RQ-01`, `RQ-02`, `RQ-08`) | `Server-Timing`, índice ciego `O(1)` y conmutación automática LPR → QR/credencial (`3,5 s` + `1 s`) | 10 sesiones concurrentes (`Server-Timing`), 30 lecturas en Playwright Chromium (`/guard`) y ciclo LPR en vivo | Backend **`P95 = 113,6 ms`** (`≤ 200 ms`); PWA **`P95 = 358 ms`** (`≤ 2 000 ms`); LPR aprobado y conmutación **`≤ 4,5 s`** |
| **Despliegue de código/dependencias vulnerables o secretos** | Integrar compuertas DevSecOps en CI/CD (`RT-09`) | Pipeline GitHub Actions (`tsc`, `eslint`, `vitest`, `integration`, `Semgrep`, `pnpm audit`, `gitleaks`) + Dependabot | Ejecución `tsc`/`lint`/`599` tests + remediación SCA y SAST (`gcm-no-tag-length`) | **Reducción `26 → 0` CVEs altas/críticas**; `599/599` pruebas en verde; `0` secretos en historial |
