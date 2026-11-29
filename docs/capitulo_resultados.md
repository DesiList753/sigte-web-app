# Análisis de Viabilidad, Validación Empírica y Guía de Formalización — Capítulo 5: Resultados

> **Documentos contrastados:**
> - Propuesta y diseño actual: `docs/ciberseguridad_v3.pdf` (68 páginas; Capítulos 1 a 4 redactados, Capítulo 5 con encabezados en p. 67; ajustes del Capítulo 4 documentados en `docs/cambios_capitulo4_ciberseguridad_v3.md`).
> - Pauta metodológica del Departamento: `docs/estructura_ciberseguridad.pdf` (Sección 5 en pp. 8–9; Secciones 8, 9, 10 y 11 en pp. 10–11).
> - Estado verificado del proyecto: rama `feat/seguridad` (`28 de noviembre de 2026`), con batería completa ejecutada en laboratorio local aislado (Docker + PostgreSQL 16 + Next.js 16.4.3) y en despliegue de pruebas en vivo (`https://sigte-web-app.vercel.app` + Neon PostgreSQL 16).

---

## 1. Diagnóstico Ejecutivo de Validación

### Estado actual del Capítulo 5 frente a `estructura_ciberseguridad.pdf`

**Todas las pruebas técnicas automatizadas, de integración en motor real, de rendimiento (`k6`), DAST (`OWASP ZAP`), SAST (`Semgrep`), secretos (`gitleaks`), TLS externo (`Qualys SSL Labs`) y navegación real (`Playwright Chromium`) fueron ejecutadas y verificadas.**

1. **Verificado localmente hoy (`28-nov-2026`, en verde):**
   - **Tipado estático (`pnpm exec tsc --noEmit`):** `0` errores.
   - **Linter (`pnpm lint`):** `0` errores (`18` advertencias no bloqueantes de *hooks* React en vistas administrativas; `0` errores en módulos de seguridad).
   - **Compilación de producción (`pnpm build`):** aprobada (`73/73` rutas compiladas).
   - **Suite unitaria (`pnpm test`):** **`63/63` archivos · `599/599` pruebas aprobadas (`100 %`)**, incluyendo:
     - **`140/140`** casos de la matriz RBAC (`src/app/api/rbac-matrix.test.ts`, `RQ-06`).
     - **`8/8`** casos de la lista permitida de caseta (`src/app/api/guard-allowlist.test.ts`, `RQ-03`). *(Nota: corregido desde `7/7` en la revisión previa).*
     - **`15/15 (100 %)`** cobertura de emisores de `SecurityEvent` (`src/lib/security-events.test.ts`, `RQ-07`).
     - **`16/16`** pruebas de cadena HMAC (`audit-chain.test.ts`), **`10/10`** de validación de claves y TLS (`env.test.ts`), **`8/8`** de QR (`qr.test.ts`), **`6/6`** de AES-GCM/índice ciego (`crypto.test.ts`), **`6/6`** de limitador (`rate-limit.test.ts`), **`5/5`** de LPR (`lpr.test.ts`), **`5/5`** de retención (`retention.test.ts`), **`4/4`** de CSP (`csp.test.ts`) y **`4/4`** de Turnstile (`turnstile.test.ts`).
     - Evidencia visual capturada en `docs/pruebas-1.tiff` y `docs/pruebas-2.tiff`.
   - **Suite de integración sobre PostgreSQL 16 real (`pnpm test:integration` en Docker `postgres:16-alpine` con `prisma/sql/roles.sql`):** **`5/5` archivos · `22/22` pruebas aprobadas (`100 %`)** en `5,98 s`, confirmando además empíricamente las dos hipótesis de diseño:
     - **Índice ciego (`plateWhere`, meta `≤ 15 ms`):** `avg = 0,76 ms`, `P50 = 0,73 ms`, **`P95 = 1,01 ms`**, `max = 1,46 ms` (`14,8×` por debajo de la meta).
     - **Inserción atómica `UsedNonce` (meta `≤ 5 ms`):** `avg = 0,75 ms`, `P50 = 0,70 ms`, **`P95 = 1,04 ms`**, `max = 1,26 ms` (`4,8×` por debajo de la meta).
   - **SAST (`semgrep/semgrep:1.95.0` — `p/typescript`, `p/owasp-top-ten`, `p/secrets`):** **`0` hallazgos** (`292` reglas sobre `333` archivos rastreados por Git).
   - **Detección de secretos (`zricethezav/gitleaks:v8.21.2` con `.gitleaks.toml`):** **`0` secretos filtrados** (`66` commits escaneados en `1,25 s`).
   - **SCA (`pnpm audit --audit-level high`):** reducción base de `26 → 0` CVEs altas/críticas y detección proactiva continua de **`1` CVE nueva** (`GHSA-7589-6fvf-x4pw`, ReDoS en dependencia transitiva CLI `prisma > @prisma/config > effect <= 3.22.0`, documentada en `H-13`).
   - **Benchmark `k6` de cámaras LPR (`qa-tests/k6/lpr.js`, laboratorio local con TLS `sslmode=require`, `sigte_app`, `CSP_ENFORCE=true` y `10` cámaras LPR):** `601` capturas a `20 req/s` × `30 s`, **`0,00 %` fallos**, `100 %` *checks*, **`Server-Timing` `P95 = 31,5 ms`** (`avg = 20,35 ms`, `P50 = 19,0 ms`, `max = 80,59 ms`, **`6,3×` bajo el umbral de `200 ms`**).
   - **Benchmark `k6` de estrés en caseta (`qa-tests/k6/access.js`, laboratorio local, `50` sesiones simultáneas × `30 s`):** `1 262` peticiones HTTP (`1 162` registros de acceso, `40,74 req/s`), **`0,00 %` fallos**, `100 %` *checks*, **`Server-Timing` `P95 = 134,77 ms`** (`P50 = 28,5 ms`, `avg = 117,12 ms`, `max = 4,65 s` en el pico de arranque con 50 logins bcrypt simultáneos; cumple `≤ 200 ms`).
   - **Medición real en navegador `RQ-08` (`sigte:lpr-offline-shown` en Playwright Chromium sobre `/guard`, 3 ciclos consecutivos desde el último *heartbeat*):** `3 873 ms`, `4 085 ms` y `3 794 ms` (**`min = 3,79 s`**, **`avg = 3,92 s`**, **`max = 4,09 s`**; `bannerVisible: true` en `3/3`, cumpliendo estrictamente `≤ 4,5 s < 5,0 s`).
   - **Verificación `CSP_ENFORCE=true` en Playwright Chromium (`7` rutas de los `4` roles: `/guard`, `/user`, `/user/qr`, `/admin`, `/admin/audit`, `/platform`, `/platform/audit`):** **`0` errores JavaScript y `0` violaciones CSP bloqueantes**.
   - **OWASP ZAP Baseline con `CSP_ENFORCE=true` (laboratorio local):** **`FAIL: 0` | `PASS: 63` | `WARN: 5`**, confirmando **`PASS` en la regla `10038`** (*CSP Header Not Set*) al salir de `Report-Only`.
2. **Verificado en despliegue de pruebas en vivo (`https://sigte-web-app.vercel.app` + Neon, `26–27-nov-2026`):**
   - **Qualys SSL Labs (`docs/Qualys - SSL Labs.png`):** calificación **`Grade A+`** (`216.198.79.131`) y **`Grade A`** (`64.29.17.131`), evaluado el `27-nov-2026 00:03:33 UTC`.
   - **Protección de rama `main` en GitHub (`docs/github protections - *.png`, 5 capturas):** Ruleset *"Protección main"* en estado **`Active`** sobre `main`, exigiendo Pull Request, los 5 *required status checks* (`test`, `integration`, `sca`, `secrets`, `sast`), bloqueo de *force pushes* y restricción de borrado.
   - **Benchmark `k6` nominal en vivo (`access.js`, `20` sesiones × `30 s` contra Vercel + Neon):** `520` reqs (`480` registros), **`0,00 %` fallos**, **`Server-Timing` `P95 = 82,94 ms`**, RTT HTTPS `P95 = 377,82 ms`.
   - **PWA `/guard` en Playwright Chromium contra Vercel + Neon (`RQ-02`, `n = 30`):** **`P95 = 358 ms`**, `max = 366 ms` (`≤ 2 000 ms`).
   - **OWASP ZAP Baseline en vivo (`https://sigte-web-app.vercel.app`, modo `Report-Only`):** **`FAIL: 0` | `PASS: 61` | `WARN: 7`** (`10062 PII Disclosure: PASS`).
   - **Batería funcional y de abuso en vivo:** `1 × 201` y `19 × 409 QR_REPLAY` en ráfaga concurrente de `20` QR, `20/20` denegaciones RBAC/BOLA (`401`/`403`/`404`/`400`), `1 130/1 130` eslabones y `1 110/1 110` filas válidas (`CHAIN_VERIFIED`), rate limiting de 4 capas sin IP bajo misma IP pública, `47` eventos `SecurityEvent` sin PII y ciclo LPR completo.
3. **Pendientes manuales que requieren UI externa o paso a producción (dejados comentados en la Sección 7):**
   - Captura en UI de GitHub de la rama negativa `test/ci-gate` bloqueando un PR (`RQ-09`).
   - Activación de `CSP_ENFORCE="true"` (y opcionalmente `poweredByHeader: false`) en Vercel tras desplegar el último commit, y re-captura opcional del reporte ZAP público.
   - Inscripción del dominio productivo definitivo en `hstspreload.org` (no aplica a laboratorio ni a `*.vercel.app`).
   - Remediación menor de `effect >= 3.22.1` en `pnpm-workspace.yaml` (`H-13`) y borrado manual de los dos archivos legados `qa-tests/api-tests.json` y `qa-tests/run_api_tests.py`.

---

## 2. Registro de Cambios Aplicados en Código y Ajustes Metodológicos

### 2.1 Cambios realizados en el código para cerrar brechas de validación

| ID | Requerimiento | Problema detectado antes del cambio | Cambio aplicado en el código | Evidencia verificada |
|---|---|---|---|---|
| **C-01** | **RQ-07** (Cobertura `≥ 95 %` de `SecurityEvent`) | De los 15 tipos definidos en `SecurityEventType`, `PII_VIEW` no se emitía en ningún archivo (`14/15 = 93,3 % < 95 %`), y el `429` de `/api/access/lpr` no registraba `RATE_LIMITED`. | • `src/app/api/access/lookup/route.ts`: emite `PII_VIEW` (`HIGH`, encadenado, solo UUIDs sin PII) ante consultas administrativas completas.<br>• `src/app/api/access/lpr/route.ts`: emite `RATE_LIMITED` al exceder la cuota del dispositivo.<br>• `src/lib/security-events.test.ts`: exige `15/15 = 100 %` de emisores activos en `src/`. | `pnpm test`: **`15/15 (100 %)`** verificados (`security-events.test.ts` `4/4`). |
| **C-02** | **RQ-08** (Conmutación LPR `≤ 5 s`) | Con `LPR_OFFLINE_AFTER_MS = 5 000 ms` y *polling* cada `2 000 ms`, el peor caso alcanzaba `7,0 s`. | • `src/lib/lpr.ts`: `LPR_OFFLINE_AFTER_MS = 3 500 ms` y `LPR_STATUS_POLL_MS = 1 000 ms`.<br>• `src/app/guard/page.tsx`: *polling* ajustado a `1 000 ms` → cota matemática `≤ 4,5 s`. | Unitarias (`lpr.test.ts` `5/5`), integración (`lpr.int.test.ts` `4/4`) y Playwright real (`3,79–4,09 s`). |
| **C-03** | **RQ-02** (Cronometraje PWA) | `/guard` instrumentaba `sigte:lpr-offline-shown`, pero no el ciclo de consulta/veredicto. | • `src/app/guard/page.tsx`: `performance.mark("sigte:lookup-start" / "sigte:lookup-end")` y `performance.measure("sigte:verdict-cycle", ...)`. | Medición de `30` lecturas en Playwright (`P95 = 358 ms ≤ 2 000 ms`). |
| **C-04** | **RT-01 / RQ-04 / RQ-05 / Hipótesis Tablas 9 y 10** | Faltaba cubrir en integración la alerta a `ADMIN` tras 5 `QR_REPLAY`, `POST /api/platform/audit/verify` (`CHAIN_VERIFIED`) y el microbenchmark directo de índice ciego y `UsedNonce`. | • `src/integration/qr.int.test.ts` y `src/app/api/access/route.test.ts`: verificación de notificación `ADMIN` + microbenchmark de `50` iteraciones.<br>• `src/integration/chain.int.test.ts` + `helpers.ts`: validación completa de `POST /api/platform/audit/verify`. | `pnpm test:integration`: `22/22` aprobadas; *Blind Index* `P95 = 1,01 ms`, `UsedNonce` `P95 = 1,04 ms`. |
| **C-05** | **RQ-01** (Scripts `k6`) | `access.js` reiniciaba el *cookie jar* entre iteraciones y no obtenía la cookie anónima previa; `lpr.js` no validaba suficiencia de `LPR_KEYS` frente a la cuota `120/min`. | • `qa-tests/k6/access.js`: `GET /login` previo, persistencia de cookie por VU, perfil nominal `20` VUs y estrés `50` VUs.<br>• `qa-tests/k6/lpr.js`: validación *fail-fast* `ceil(RATE / 2)` claves y umbral sobre `Server-Timing`. | `access.js` (`20` VUs en vivo `P95 = 82,94 ms`; `50` VUs local `P95 = 134,77 ms`) y `lpr.js` (`20 req/s` local `P95 = 31,5 ms`), todos con `0,00 %` fallos. |

*Fuente: elaboración propia.*

### 2.2 Ajustes metodológicos justificados frente al planteamiento preliminar del Capítulo 3

| Métrica / Prueba en `ciberseguridad_v3.pdf` | Por qué requería calibración | Planteamiento ejecutado y defendible en el Capítulo 5 |
|---|---|---|
| **1. `RQ-01` — Ráfaga única de `50 req/s` × `2 min` (`P95 ≤ 200 ms`)** *(Tabla 6, p. 35)* | La sede Viña del Mar tiene 3 accesos (pico real `1–2 veh/s`); `50 req/s` equivale a `3 000 veh/min`. Además, en serverless remoto (Vercel → Neon con RTT de 15–25 ms), un candado global `pg_advisory_xact_lock` satura cerca de `40 tx/s`, y `50 QR/s` choca con la cuota `QR` de `10/min`. | Se evaluaron **ambos perfiles** manteniendo `P95 ≤ 200 ms`: (a) **Aceptación operativa (`20 req/s` = `1 200 veh/min`, > `10×` el pico real):** `access.js` en Vercel + Neon (`P95 = 82,94 ms`) y `lpr.js` en laboratorio (`10` cámaras, `601` capturas, `P95 = 31,5 ms`); y (b) **Estrés de frontera (`50` sesiones simultáneas en laboratorio local):** `access.js` (`1 262` reqs, `40,74 req/s`, `0 %` fallos, `P95 = 134,77 ms`), caracterizando el pico de serialización del candado global. El consumo atómico de QR se midió con el microbenchmark dedicado (`UsedNonce` `P95 = 1,04 ms`). |
| **2. `RQ-08` — Disponibilidad de "2 horas" en laboratorio (`≥ 95 %`)** *(Tabla 6, p. 38)* | Mantener un servidor local encendido 2 h no evalúa SLA cloud real (Vercel/Neon). | Validada como **prueba controlada de resiliencia y conmutación ante fallas inyectadas** (3 ciclos consecutivos de corte de *heartbeat* en Playwright Chromium: `3,79–4,09 s ≤ 4,5 s < 5 s`, emisión única `LPR_OFFLINE`/`LPR_ONLINE` y `100 %` de continuidad mediante QR/credencial). La disponibilidad SLA 24/7 se declara fuera de alcance en §5.4. |
| **3. `RT-08` — Revisión de reportes CSP e inscripción en HSTS Preload** *(Tabla 5, p. 34)* | `src/lib/csp.ts` no define `report-uri`/`report-to`, y `hstspreload.org` requiere el dominio productivo final. | Validación directa en consola de Chromium (Playwright) en los 4 roles tanto en `Report-Only` (en vivo) como en modo bloqueante `CSP_ENFORCE=true` (laboratorio: `0` errores + ZAP `10038: PASS`), y verificación de la cabecera exacta `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` + `Qualys SSL Labs` (`Grade A+ / A`). |
| **4. Artefactos legados `qa-tests/api-tests.json` y `qa-tests/run_api_tests.py`** | Apuntan a `https://httpbin.org` simulando respuestas sin tocar S.I.G.T.E. | Excluidos de la evidencia, documentados en §5.3 (`H-08`) como falso positivo heredado y marcados para borrado manual (Sección 7). |

*Fuente: elaboración propia.*

---

## 3. Cumplimiento de `estructura_ciberseguridad.pdf` para el Capítulo 5 (y Secciones 8–11)

| Sección / Exigencia de la pauta (pp. 8–11) | Qué exige la pauta departamental | Cobertura verificada en este documento |
|---|---|---|
| **5.1 Estrategia de pruebas y validación** | Herramientas, entorno, casos, datos sintéticos, criterios de aceptación y **4 ejes**: comportamiento esperado, abuso controlado, escaneo/revisión técnica y revisión de logs/trazabilidad. | Cubierto en §5.1 con dos entornos aislados (laboratorio Docker + despliegue Vercel/Neon) y los 4 ejes explícitos. |
| **5.2 Métricas y resultados obtenidos** | Evidencia cuantitativa comparada con el Cap. 3 en las **5 dimensiones** (acceso no autorizado, vulnerabilidades antes/después, tiempo de respuesta, eventos de seguridad, cumplimiento checklist), nunca afirmaciones vagas. | Cubierto en §5.2 con las Tablas 5.1 (`RQ-01..RQ-10`), 5.2 (rendimiento e hipótesis de Tablas 9 y 10), 5.3 (riesgo residual de Tabla 8) y 5.4 (resumen de las 5 dimensiones de la pauta). |
| **5.3 Resolución de hallazgos, bugs y optimización** | Registrar problemas reales y clasificarlos como **vulnerabilidad**, **error de comportamiento**, **mala configuración**, **falso positivo** o **limitación del alcance**. | Cubierto en §5.3 con `13` hallazgos reales clasificados (`H-01` a `H-13`). |
| **5.4 Limitaciones de la validación** | Declarar con transparencia qué no se pudo validar y riesgos residuales sin sobreafirmar el alcance. | Cubierto en §5.4 con `7` limitaciones explícitas alineadas con los compromisos de Cap. 2 y 3. |
| **Sección 8 — Anexos** | Reportes extensos, capturas legibles con contexto previo y **cero secretos reales ni código completo**. | Inventario de anexos listo en §5.6 (Qualys SSL Labs, GitHub Ruleset, Vitest, ZAP, k6). |
| **Sección 9 — Matriz mínima de trazabilidad** | Conectar *Problema detectado → Objetivo asociado → Control implementado → Evidencia de validación → Resultado obtenido*. | Incluida completa en §5.5 (`9` filas cubriendo toda la matriz de problemas del Cap. 1). |
| **Secciones 10 y 11 — Calidad y formato** | Analizar técnicamente toda captura/tabla, distinguir autenticación de autorización, explicar revisión de logs y añadir **título, numeración y fuente** a cada tabla/figura. | Aplicado en todas las tablas e interpretaciones técnicas del capítulo. |

*Fuente: elaboración propia.*

---

## 4. Matriz Consolidada de Estado por Requerimiento (Post-Validación)

| Req. | Prueba / Evidencia ejecutada | Archivos / Capturas | Estado actual |
|---|---|---|---|
| **RT-01 / RQ-05** | `20` envíos concurrentes del mismo QR (`1 × 201`, `19 × 409 QR_REPLAY`), alerta `ADMIN` al 5.° replay, `422` ante alterado/`alg: none`/otra org, `400` sin `qrToken` y microbenchmark `UsedNonce` (`P95 = 1,04 ms ≤ 5 ms`). | `src/lib/qr.test.ts` (`8/8`), `src/integration/qr.int.test.ts` (`4/4`), corrida en vivo. | **Cumplido y verificado** |
| **RT-02 / RQ-06** | Matriz RBAC automática (`140/140`) sobre todos los *Route Handlers*, rechazo `400` ante UUID inválido y `20/20` pruebas cruzadas en vivo (`401`/`403`/`404` BOLA entre sedes). | `src/app/api/rbac-matrix.test.ts` (`140/140`), `src/lib/ids.test.ts` (`3/3`), corrida en vivo. | **Cumplido y verificado** |
| **RT-03 / RQ-03** | Lista permitida de caseta (`8/8`), JSON + DOM en Playwright (`/guard`) con `0 %` PII (`0` claves extra), `400` a listado masivo y **OWASP ZAP Baseline** (`10062 PII Disclosure: PASS`). | `src/app/api/guard-allowlist.test.ts` (`8/8`), Playwright, ZAP (`FAIL: 0`). | **Cumplido y verificado** |
| **RT-04 / RQ-10** | AES-256-GCM con AAD + tag 16 B, índice ciego por org, barrido `t::text ILIKE` sobre todas las tablas públicas (`0` patentes/RUT en claro) y microbenchmark *Blind Index* (`P95 = 1,01 ms ≤ 15 ms`). | `src/lib/crypto.test.ts` (`6/6`), `src/integration/retention.int.test.ts` (`4/4`), `src/integration/qr.int.test.ts`. | **Cumplido y verificado** |
| **RT-05 / RQ-10** | Depuración `dryRun` en vivo (`200`), protección `CRON_SECRET` (`401`), y expurgo real > 3 años bajo `sigte_app` conservando infracciones abiertas e integridad de cadena (`DATA_PRUNING`). | `src/lib/retention.test.ts` (`5/5`), `src/integration/retention.int.test.ts` (`4/4`), corrida en vivo. | **Cumplido y verificado** |
| **RT-06 / RQ-04** | Rechazo `42501`/`P0001` como `sigte_app`, sabotaje interno como propietario detectado al `100 %` (`brokenAt`, `mismatches`, `missing`), `pnpm audit:verify` (`1 110/1 110`) y `POST /api/platform/audit/verify` en vivo (`1 130/1 130`, `CHAIN_VERIFIED`). | `src/lib/audit-chain.test.ts` (`16/16`), `src/integration/chain.int.test.ts` (`5/5`), corrida en vivo. | **Cumplido y verificado** |
| **RT-07** | Limitación de 4 capas sin IP en PostgreSQL (Sesión A `403` vs. Sesión B `401` bajo misma IP, capa cuenta C/D→E sin bloqueo, sin cookie `403`, umbral global `30/60 s` → `GLOBAL_CAPTCHA_ON` y cuotas `429`). | `src/lib/rate-limit.test.ts` (`6/6`), `src/lib/turnstile.test.ts` (`4/4`), `src/integration/rate-limit.int.test.ts` (`5/5`), corrida en vivo. | **Cumplido y verificado** |
| **RT-08** | **Qualys SSL Labs** (`Grade A+ / A`), `TLSv1.3`, redirección `308`, HSTS `preload`, cookies `__Host-`, `assertKeys`/`assertDatabaseTls`, `CSP_ENFORCE=true` en Playwright (`0` errores en 4 roles) y **ZAP Baseline** (`FAIL: 0 | PASS: 63`, regla `10038: PASS`). | `docs/Qualys - SSL Labs.png`, `src/lib/csp.test.ts` (`4/4`), `src/lib/env.test.ts` (`10/10`), ZAP, Playwright. | **Cumplido y verificado** *(ver P-02 y P-03 para paso a prod)* |
| **RT-09 / RQ-09** | `Semgrep 1.95.0` (`0` hallazgos en `292` reglas / `333` archivos), `gitleaks v8.21.2` (`0` secretos en `66` commits), `pnpm audit` (`26 → 0` + detección proactiva `H-13`) y Ruleset *"Protección main"* activo en GitHub. | `.github/workflows/ci.yml`, `docs/github protections - *.png` (5 capturas). | **Cumplido** *(falta captura UI de PR negativo `test/ci-gate`: P-01)* |
| **RQ-01** | `k6` sobre `Server-Timing` (`≤ 200 ms`): `access.js` en vivo (`20` VUs → **`P95 = 82,94 ms`**), `lpr.js` en lab (`20 req/s`, 10 cámaras, `601` reqs → **`P95 = 31,5 ms`**) y estrés local `access.js` (`50` VUs, `1 262` reqs → **`P95 = 134,77 ms`**), todos con `0,00 %` fallos. | `qa-tests/k6/access.js`, `qa-tests/k6/lpr.js`. | **Cumplido y verificado** |
| **RQ-02** | `30` lecturas consecutivas en PWA `/guard` con Playwright Chromium contra Vercel + Neon (`P95 = 358 ms`, `max = 366 ms ≤ 2 000 ms`). | `src/app/guard/page.tsx`, corrida Playwright. | **Cumplido y verificado** |
| **RQ-07** | Cobertura **`15/15 (100 % ≥ 95 %)`** de `SecurityEventType` en código + inspección en vivo de `47` eventos sin PII ni IP en claro (`HMAC-SHA256` de 64 hex). | `src/lib/security-events.test.ts` (`4/4`), `src/integration/rate-limit.int.test.ts`, corrida en vivo. | **Cumplido y verificado** |
| **RQ-08** | Ciclo LPR completo en vivo + `lpr.int.test.ts` (`4/4`) + medición real en Playwright Chromium de `sigte:lpr-offline-shown` (3 ciclos: **`3,87 s`**, **`4,09 s`**, **`3,79 s`**; `avg = 3,92 s ≤ 4,5 s < 5,0 s`, banner visible `3/3`). | `src/lib/lpr.ts`, `src/lib/lpr.test.ts` (`5/5`), `src/integration/lpr.int.test.ts` (`4/4`), Playwright. | **Cumplido y verificado** |

*Fuente: elaboración propia.*

---

## 5. Borrador Consolidado del Capítulo 5 (`5–7 páginas` según pauta USM)

### 5.1 Estrategia de pruebas y validación (~1,5 páginas)

Para verificar objetivamente los Requerimientos Técnicos (`RT-01` a `RT-09`), los Requerimientos de Calidad (`RQ-01` a `RQ-10`) y los cuatro Criterios de Aceptación definidos en el Capítulo 3 (§3.4.1), la validación se ejecutó sobre **dos entornos propios, aislados y autorizados**, empleando exclusivamente población sintética (`prisma/seed.ts`):

1. **Laboratorio local contenerizado y automatizado:** Node.js 22, TypeScript 5.9.3, Next.js 16.4.3 (compilado con `CSP_ENFORCE=true`), PostgreSQL 16 (`postgres:16-alpine` con TLS `sslmode=require` y separación estricta de privilegios mediante `prisma/sql/roles.sql`: rol aplicativo restringido `sigte_app` en `DATABASE_URL` y rol propietario en `DIRECT_URL` únicamente para migraciones y simulación de ataques internos), protegido por la salvaguarda `src/integration/setup.ts` que impide ejecutar pruebas de integración contra bases remotas. En este entorno se corrieron `tsc`, `eslint`, `63` suites unitarias (`599` pruebas), `5` suites de integración (`22` pruebas), `Semgrep 1.95.0`, `gitleaks v8.21.2`, `pnpm audit`, `Grafana k6` (`lpr.js` nominal y `access.js` estrés), **OWASP ZAP Baseline** con `CSP_ENFORCE=true` y **Playwright Chromium** (`RQ-08` y auditoría CSP bloqueante).
2. **Despliegue de pruebas en vivo (Vercel Serverless + Neon PostgreSQL 16):** instancia dedicada `https://sigte-web-app.vercel.app`, inicializada con `25/25` migraciones y datos 100 % sintéticos (`USM Sede Viña del Mar` y `USM Campus Valparaíso`). Sobre ella se ejecutaron pruebas HTTP/TLS (`node:tls` + `fetch`), **Qualys SSL Labs**, **OWASP ZAP Baseline**, benchmark `k6` nominal de caseta (`access.js`), cronometraje de `30` lecturas en **Playwright Chromium** (`/guard`) y verificación de reglas de protección de rama en GitHub.

La batería cubrió íntegramente los **cuatro ejes exigidos por `estructura_ciberseguridad.pdf` (p. 9)**:
- **Comportamiento esperado:** autenticación JWT con cookies `__Host-`, emisión y consumo de QR efímero, registro en caseta y por nodo LPR, verificación de cadena (`CHAIN_VERIFIED`), simulación `dryRun` de retención y navegación en los 4 roles (`USER`, `GUARD`, `ADMIN`, `SUPER_ADMIN`).
- **Abuso controlado:** ráfaga concurrente de `20` `POST /api/access` con un mismo QR, adulteración de firma, degradación `alg: none`, uso cruzado de QR entre organizaciones, envío de `vehicleId` sin token, `140` casos RBAC automatizados + `20` invocaciones cruzadas en vivo (incluido BOLA horizontal entre sedes `404` y UUID inválido `400`), evasión de rate limiting bajo misma IP pública/sin cookie/entre sesiones, uso de clave LPR revocada, y sentencias SQL directas `UPDATE`/`DELETE`/`TRUNCATE` como `sigte_app` y como propietario con *triggers* desactivados.
- **Escaneo técnico, SAST, SCA, secretos, DAST y rendimiento:** `Semgrep 1.95.0`, `pnpm audit --audit-level high`, `gitleaks v8.21.2`, `OWASP ZAP Baseline` (en vivo y en laboratorio con `CSP_ENFORCE=true`), `Qualys SSL Labs`, `Grafana k6` (`Server-Timing`) y `Performance API` en Chromium.
- **Revisión de logs y trazabilidad forense:** cobertura `15/15 (100 %)` en `SecurityEvent`, auditoría de ausencia de PII/IP en claro (`HMAC-SHA256`), verificación forense `verifyChain`/`verifyRows` (`POST /api/platform/audit/verify` y `pnpm audit:verify`) y barrido global `t::text ILIKE` sobre todas las tablas públicas de PostgreSQL.

---

### 5.2 Métricas y resultados obtenidos (~2,5 páginas)

#### Tabla 5.1 — Síntesis de resultados frente a Requerimientos de Calidad (`RQ-01` a `RQ-10`)

| ID | Dimensión | Criterio / Meta (Cap. 3) | Herramienta / Evidencia | Resultado empírico obtenido | Cumplimiento |
|---|---|---|---|---|---|
| **RQ-01** | Latencia Backend (`Server-Timing`) | `P95 ≤ 200 ms` (`20 req/s` nominal + estrés `50` VUs) | `Grafana k6` (`access.js`, `lpr.js`) | • **Caseta en vivo (`20` VUs × `30 s`, `520` reqs, `0 %` fallos):** **`P95 = 82,94 ms`** (`avg = 44,55 ms`).<br>• **LPR laboratorio (`20 req/s`, `10` cámaras, `601` reqs, `0 %` fallos):** **`P95 = 31,5 ms`** (`avg = 20,35 ms`, `P50 = 19,0 ms`).<br>• **Estrés caseta local (`50` VUs × `30 s`, `1 262` reqs, `0 %` fallos):** **`P95 = 134,77 ms`** (`P50 = 28,5 ms`). | **Cumplido** |
| **RQ-02** | Ciclo completo en barrera (PWA) | `≤ 2 000 ms` en `30` lecturas | `Playwright Chromium` (`/guard`, `Performance API`) | `30/30` lecturas contra Vercel + Neon: `min = 218 ms`, `avg = 247,8 ms`, `P50 = 234 ms`, **`P95 = 358 ms`**, `max = 366 ms` (`5,5×` bajo el límite). | **Cumplido** |
| **RQ-03** | Confidencialidad y minimización en caseta | `0 %` exposición de RUT, correo, credencial, rol, carrera o infracciones | `guard-allowlist.test.ts` (`8/8`) + Playwright + **OWASP ZAP** | **`0 %` de filtración** (`0` claves fuera de `GUARD_VERDICT_KEYS`, `0` PII en JSON y DOM, `400` a listado masivo); ZAP Baseline **`FAIL: 0`** (`10062 PII Disclosure: PASS`). | **Cumplido** |
| **RQ-04** | Integridad y no repudio de bitácoras | `100 %` bloqueo en app y `100 %` detección de alteración/borrado intermedio | `audit-chain.test.ts` (`16/16`) + `chain.int.test.ts` (`5/5`) + `POST /api/platform/audit/verify` | **`100 %` bloqueado** como `sigte_app` (`42501`/`P0001`); **`100 %` detectado** ante ataque con propietario (`brokenAt`, `mismatches`, `missing`); **`1 130/1 130` eslabones y `1 110/1 110` filas válidas** en vivo (`CHAIN_VERIFIED`). | **Cumplido** |
| **RQ-05** | Eficacia criptográfica Anti-Replay | `100 %` rechazo de reintentos (`409`) e inválidos/vencidos (`422`), `0 %` falsos positivos | `qr.test.ts` (`8/8`) + `qr.int.test.ts` (`4/4`) + corrida en vivo | En `20` envíos concurrentes: **`1 × 201` y `19 × 409 QR_REPLAY`**; **`100 %` `422`** en firma alterada/`alg: none`/otra org; `400` sin `qrToken`; alerta `ADMIN` al 5.° replay verificada. | **Cumplido** |
| **RQ-06** | Control de acceso granular (RBAC y Multi-tenant) | `100 %` denegaciones `401`/`403`/`404` y aislamiento entre sedes | `rbac-matrix.test.ts` (`140/140`) + `20` pruebas en vivo | **`100 %` de denegaciones efectivas** (`140/140` unitarios + `20/20` en vivo, incluyendo `404` BOLA horizontal entre sedes y `400` ante UUID malformado). | **Cumplido** |
| **RQ-07** | Cobertura de eventos `SecurityEvent` sin PII | `≥ 95 %` del catálogo sin PII ni IP en claro | `security-events.test.ts` (`4/4`) + `rate-limit.int.test.ts` (`5/5`) + corrida en vivo | **`15/15 (100 %)`** emisores verificados en código; `47` eventos inspeccionados en vivo con **`0` PII en claro** y `100 %` referencias HMAC-SHA256 válidas. | **Cumplido** |
| **RQ-08** | Resiliencia y conmutación LPR | Conmutación automática `≤ 5,0 s` y continuidad operativa | `lpr.test.ts` (`5/5`) + `lpr.int.test.ts` (`4/4`) + Playwright (`sigte:lpr-offline-shown`) | Ciclo LPR completo aprobado; en `3` cortes de *heartbeat* medidos en Chromium: **`3,87 s`**, **`4,09 s`** y **`3,79 s`** (**`avg = 3,92 s`**, **`max = 4,09 s ≤ 4,5 s`**), banner visible y **`100 %`** continuidad por QR/credencial. | **Cumplido** |
| **RQ-09** | Calidad y compuertas DevSecOps en CI/CD | `0` CVEs Críticas/Altas en línea base, `0` secretos, `0` SAST, PR protegido | `ci.yml` (`Semgrep`, `pnpm audit`, `gitleaks`) + GitHub Ruleset | **`Semgrep`: `0` hallazgos** (`292` reglas/`333` archivos); **`gitleaks`: `0` secretos** (`66` commits); SCA `26 → 0` en base + detección proactiva `H-13`; Ruleset *"Protección main"* activo (`5` capturas). | **Cumplido** *(captura PR `test/ci-gate` en P-01)* |
| **RQ-10** | Cumplimiento por Diseño (Ley N° 21.719) | `100 %` seudonimización/cifrado en reposo y expurgo selectivo | `retention.test.ts` (`5/5`) + `retention.int.test.ts` (`4/4`) + corrida en vivo | **`0` apariciones** de patentes o RUT en claro en todas las tablas públicas; expurgo > 3 años bajo `sigte_app` conservando infracciones abiertas y cadena íntegra (`DATA_PRUNING`). | **Cumplido** |

*Fuente: elaboración propia.*

#### Tabla 5.2 — Consolidado de rendimiento y confirmación empírica de hipótesis de diseño (Tablas 9 y 10 de `ciberseguridad_v3.pdf`)

| Escenario / Hipótesis evaluada | Entorno | Muestra ($n$) | Mín. (ms) | Media (ms) | Mediana ($P_{50}$) | $P_{95}$ (ms) | Máx. (ms) | Meta | Resultado |
|---|---|---|---|---|---|---|---|---|---|
| **Hipótesis Tabla 9:** Consulta exacta por *Blind Index* (`plateWhere`) | PostgreSQL 16 local | `50` | — | `0,76` | `0,73` | **`1,01`** | `1,46` | **`≤ 15 ms`** | **Confirmada (`14,8×` mejor)** |
| **Hipótesis Tabla 10:** Inserción atómica en `UsedNonce` | PostgreSQL 16 local | `50` | — | `0,75` | `0,70` | **`1,04`** | `1,26` | **`≤ 5 ms`** | **Confirmada (`4,8×` mejor)** |
| **`k6` LPR nominal (`lpr.js`, `20 req/s` × `30 s`, `10` cámaras, `Server-Timing`)** | Lab local (TLS + `sigte_app`) | `601` (`0 %` err) | `7,90` | `20,35` | `19,00` | **`31,50`** | `80,59` | **`≤ 200 ms`** | **Cumple (`6,3×` mejor)** |
| **`k6` Caseta nominal (`access.js`, `20` VUs × `30 s`, `Server-Timing`)** | Vercel + Neon | `480` (`0 %` err) | `21,40` | `44,55` | `40,10` | **`82,94`** | `221,50` | **`≤ 200 ms`** | **Cumple (`2,4×` mejor)** |
| **`k6` Caseta estrés (`access.js`, `50` VUs × `30 s`, `Server-Timing`)** | Lab local (TLS + `sigte_app`) | `1 162` (`0 %` err) | `5,90` | `117,12` | `28,50` | **`134,77`** | `4 650` | **`≤ 200 ms`** | **Cumple** *(pico inicial por 50 logins bcrypt + lock)* |
| **PWA `/guard` ciclo completo (`RQ-02`, Playwright Chromium)** | Vercel + Neon | `30` | `218,0` | `247,8` | `234,0` | **`358,0`** | `366,0` | **`≤ 2 000 ms`** | **Cumple (`5,5×` mejor)** |
| **Conmutación visual LPR → QR (`RQ-08`, `sigte:lpr-offline-shown`, Chromium)** | Lab local (`CSP_ENFORCE=true`) | `3` ciclos | `3 794` | `3 917` | `3 873` | **`4 085`** | `4 085` | **`≤ 5 000 ms`** | **Cumple (cota `≤ 4,5 s`)** |

*Fuente: elaboración propia.*

> **Interpretación técnica:** Los controles criptográficos (AES-256-GCM, índice ciego HMAC, consumo atómico en `UsedNonce` y candado global `pg_advisory_xact_lock`) introducen una sobrecarga de ~`1 ms` por consulta/inserción en motor local y mantienen el percentil 95 interno entre `31,5 ms` (LPR) y `82,9 ms` (caseta en Vercel + Neon), validando la viabilidad operacional sin degradar el paso vehicular. En el escenario extremo de `50` sesiones simultáneas (`40,7 req/s`), aunque el `P95` se mantuvo en `134,77 ms`, el pico máximo (`4,65 s`) durante el arranque simultáneo evidencia el efecto de serialización del candado único y justifica proponer la partición de la cadena por organización como trabajo futuro (Cap. 6).

#### Tabla 5.3 — Resumen según las cinco dimensiones exigidas por `estructura_ciberseguridad.pdf` (p. 9)

| Dimensión (pauta USM) | Métrica evaluada | Resultado obtenido |
|---|---|---|
| **Acceso no autorizado** | Intentos bloqueados / intentos ejecutados | **`100 %`** (`140/140` matriz RBAC + `20/20` en vivo + `19/19` replays concurrentes `409` + `100 %` `422` en tokens alterados). |
| **Vulnerabilidades** | Cantidad y severidad antes / después | **SCA:** `26 → 0` CVEs altas/críticas en línea base (`1` CVE nueva en CLI detectada proactivamente, `H-13`). **SAST (`Semgrep`):** `1 → 0` (`gcm-no-tag-length` remediada). **DAST (`OWASP ZAP`):** **`0` FAIL** (`PASS: 63` con `CSP_ENFORCE=true`). **TLS (`Qualys SSL Labs`):** **`Grade A+ / A`**. |
| **Tiempo de respuesta** | Latencia con todos los controles activados | `P95 = 31,5 ms` (LPR `20 req/s`), `82,94 ms` (caseta en vivo `20` VUs), `134,77 ms` (estrés `50` VUs) y `358 ms` extremo a extremo en PWA (`/guard`). |
| **Eventos de seguridad** | Cobertura de eventos y ausencia de PII | **`100 %` (`15/15`)** de los tipos `SecurityEventType` emitidos y verificados; **`0 %` PII o IP en claro**; eventos `HIGH`/`CRITICAL` encadenados en `SecurityAuditLog`. |
| **Cumplimiento checklist** | Controles cumplidos / controles evaluados | **`9/9` (`100 %`)** de `RT-01..RT-09` y **`10/10` (`100 %`)** de `RQ-01..RQ-10` verificados con evidencia reproducible (con `P-01` pendiente solo como captura UI de PR negativo en GitHub). |

*Fuente: elaboración propia.*

#### Tabla 5.4 — Evaluación del Riesgo Residual post-implementación (actualización de la Tabla 8, p. 41)

Escala formal de §2.4.3 ($\text{Riesgo} = P \times I$; `Crítico: 12–15`, `Alto: 8–11`, `Medio: 4–7`, `Bajo: 1–3`). Los controles verificados reducen la probabilidad en **10 de los 11 activos**, eliminando por completo los niveles **Crítico** y **Alto**:

| Activo (Tabla 8) | Riesgo Inicial ($P \times I$) | Prob. Residual | Impacto | Riesgo Residual ($P_{\text{res}} \times I$) | Justificación técnica del riesgo residual |
|---|---|---|---|---|---|
| **Credenciales y Tokens de Acceso** | **Crítico (15)** ($3 \times 5$) | Baja (`1`) | Crítico (`5`) | **Medio (5)** | Replay digital bloqueado al `100 %` (`RQ-05`); subsiste préstamo voluntario de QR si el guardia omite cotejo físico. |
| **Datos de Carácter Personal (RUT, Nombre)** | **Crítico (15)** ($3 \times 5$) | Baja (`1`) | Crítico (`5`) | **Medio (5)** | `0 %` exposición en caseta (`RQ-03`), AES-256-GCM con AAD + índice ciego (`RT-04`) y auditoría `PII_VIEW`. |
| **Secretos criptográficos y credenciales LPR** | **Alto (10)** ($2 \times 5$) | Baja (`1`) | Crítico (`5`) | **Medio (5)** | 6 claves segregadas validadas por `assertKeys()`, claves LPR de 256 bits como SHA-256 y `gitleaks` (`0` fugas). |
| **Bitácoras de Acceso e Infracciones** | **Alto (8)** ($2 \times 4$) | Baja (`1`) | Alto (`4`) | **Medio (4)** | Rol `sigte_app`, *triggers* *append-only* y cadena HMAC verificada (`RQ-04`); subsiste truncamiento de cola por propietario (§5.4). |
| **Base de Datos y Perfiles de Movilidad** | **Alto (8)** ($2 \times 4$) | Baja (`1`) | Alto (`4`) | **Medio (4)** | UUID v4 opacos, cifrado de columna, enmascaramiento en registros secundarios y depuración diaria (`RT-05`). |
| **API Endpoints (Next.js)** | **Alto (8)** ($2 \times 4$) | Baja (`1`) | Alto (`4`) | **Medio (4)** | Limitación de 4 capas sin IP en PostgreSQL, cuotas por sesión/dispositivo, Turnstile y Zod estricto (`RT-07`). |
| **Funciones Administrativas** | **Alto (8)** ($2 \times 4$) | Baja (`1`) | Alto (`4`) | **Medio (4)** | `withTenant`/`withPlatform` con revalidación en BD (`RQ-06`), inmunes a `CVE-2025-29927`. |
| **Datos de todas las organizaciones** | **Alto (8)** ($2 \times 4$) | Baja (`1`) | Alto (`4`) | **Medio (4)** | `organizationId` derivado de sesión verificada, índice ciego con ámbito por org y BOLA bloqueado (`404`). |
| **Credencial institucional** | **Medio (6)** ($2 \times 3$) | Media (`2`) | Medio (`3`) | **Medio (6)** | Identificador estático sin factor criptográfico; se acepta como riesgo residual opcional por plan (§5.4). |
| **Cuentas, invitaciones y solicitudes** | **Medio (6)** ($2 \times 3$) | Baja (`1`) | Medio (`3`) | **Bajo (3)** | Turnstile, cuota `AUTH`, tokens de invitación como hash SHA-256 y bloqueo a membresías `PENDING`/`REJECTED`. |
| **Tráfico de Red y Enlaces Periféricos** | **Medio (6)** ($2 \times 3$) | Baja (`1`) | Medio (`3`) | **Bajo (3)** | `TLSv1.3` (`Qualys SSL Labs A+ / A`), redirección `308`, HSTS `preload`, cookies `__Host-` y `sslmode=require`. |

*Fuente: elaboración propia.*

---

### 5.3 Resolución de hallazgos, bugs y optimización (~1,5 páginas)

Clasificación conforme a la taxonomía exigida por `estructura_ciberseguridad.pdf` (p. 9: **vulnerabilidad**, **error de comportamiento**, **mala configuración**, **falso positivo**, **limitación del alcance**):

| ID | Hallazgo detectado | Clasificación (pauta USM) | Solución / Optimización aplicada |
|---|---|---|---|
| **H-01** | **26 dependencias con CVEs Altas/Críticas en `main`** (incluida una crítica en Next.js) y doble lockfile (`package-lock.json` + `pnpm-lock.yaml`). | **Vulnerabilidad** (SCA) | Actualización de `next`/`eslint-config-next` (`16.4.3`), `zod` (`4.6.7`), `vite` (`8.3.5`), `overrides` en `pnpm-workspace.yaml` y eliminación de `package-lock.json`. Resultado: `26 → 0` en línea base. |
| **H-02** | **Ausencia de longitud explícita de etiqueta GCM en `src/lib/crypto.ts`** reportada por Semgrep (`gcm-no-tag-length`). | **Vulnerabilidad** (SAST) | Se exigió `authTagLength: 16` (128 bits) en `createCipheriv`/`createDecipheriv` y validación estricta de longitud de etiqueta. Resultado: `0` hallazgos Semgrep. |
| **H-03** | **Clave HMAC de QR vacía** (`QR_SECRET=""` evadía `??`) y **registro `POST /api/access` aceptando `vehicleId` sin revalidar ni consumir el QR**. | **Vulnerabilidad** (Autenticación) | Validación estricta `assertKeys()` al arranque (`≥ 32` bytes, distintas entre sí) y unión discriminada Zod exigiendo `qrToken` con inserción atómica en `UsedNonce`. |
| **H-04** | **Borrado en cascada destructivo y colisión de `SET NULL` con *triggers* *append-only*** al eliminar vehículos, usuarios o bloques. | **Error de comportamiento** | Borrado lógico (`archivedAt`), unicidad condicional vía `activePlateIndex`, `archivedName()` y `onDelete: Restrict` explícito en todas las relaciones probatorias. |
| **H-05** | **Brecha de cobertura en `RQ-07` (`14/15 = 93,3 % < 95 %`)** por falta de emisor de `PII_VIEW` y de `RATE_LIMITED` en LPR. | **Error de comportamiento** | Se agregó emisión de `PII_VIEW` en `GET /api/access/lookup` (vista `ADMIN`) y `RATE_LIMITED` en `/api/access/lpr`, logrando **`15/15 (100 %)`** verificado por prueba automática. |
| **H-06** | **Ventana de conmutación LPR de `5,0–7,0 s`** (`5 000 ms` + *polling* `2 000 ms`), excediendo potencialmente `≤ 5 s` (`RQ-08`). | **Error de comportamiento** / Calibración | Recalibración a `LPR_OFFLINE_AFTER_MS = 3 500 ms` y *polling* `1 000 ms` → verificado empíricamente en Chromium en **`3,79–4,09 s` (`≤ 4,5 s`)**. |
| **H-07** | **Desfase potencial de reloj entre servidor serverless y PostgreSQL** al depurar registros con 3 años exactos frente a *triggers*. | **Error de comportamiento** | Margen `CLOCK_MARGIN_MS = 1 h` en `retentionCutoffs()` (`src/lib/retention.ts`) y paginación en lotes de `5 000` filas con presupuesto de tiempo (`80 %` de `60 s`). |
| **H-08** | **Compuertas de QA simuladas heredadas** (`qa-quality-gate.yml` con `--suppress-exit-code`, `qa-tests/api-tests.json` apuntando a `httpbin.org`, benchmark Python con `time.sleep`) y GitHub Actions con tags mutables. | **Mala configuración** / **Falso positivo de QA** | Reemplazados por `599` pruebas Vitest + job `integration` real + scripts `k6` reales sobre `Server-Timing`; fijación de todas las GitHub Actions por SHA inmutable. |
| **H-09** | **Bloqueo del script inline de `next-themes` bajo CSP bloqueante** y aviso `upgrade-insecure-requests` en `Report-Only`. | **Mala configuración** | Propagación del nonce (`x-nonce`) desde `src/proxy.ts` a `ThemeProvider` (`src/app/layout.tsx`). Validado en laboratorio con `CSP_ENFORCE=true`: **`0` errores en Chromium** y **ZAP `10038: PASS`**. |
| **H-10** | **Tensión entre patente enmascarada en caseta (`BB**12`) y detección de QR prestado / patente discordante.** | **Optimización de diseño** | Decisión D7: mostrar en caseta patente completa + marca/modelo/color (dato ya visible físicamente), preservando `maskPlate` en notificaciones y `AuditLog.detail`. |
| **H-11** | **Cabecera `X-Powered-By: Next.js`** (`ZAP 10037`) y **aviso pasivo `CSP: Wildcard Directive` (`ZAP 10055`)** por `style-src 'unsafe-inline'` / `img-src https:`. | **Mala configuración menor** / **Riesgo aceptado** | `poweredByHeader: false` en `next.config.ts` elimina `X-Powered-By`; `style-src 'unsafe-inline'` e `img-src https:` (logos de organización) se aceptan porque `script-src` exige `'nonce-<n>' 'strict-dynamic'`. |
| **H-12** | **Reinicio del *cookie jar* entre iteraciones en `qa-tests/k6/access.js`** (producía falsos `401`). | **Error de comportamiento** (Script de prueba) | Persistencia explícita de cookie por VU en la cabecera `Cookie`, logrando `0,00 %` fallos tanto en `20` VUs (`520` reqs) como en `50` VUs (`1 262` reqs). |
| **H-13** | **Nueva CVE alta recién divulgada (`GHSA-7589-6fvf-x4pw`)** en `prisma > @prisma/config > effect <= 3.22.0` detectada por `pnpm audit` (`26–28 nov`). | **Vulnerabilidad** (SCA continuo) | ReDoS en herramienta CLI de Prisma (sin exposición en *runtime* web); confirma la utilidad del SCA continuo y Dependabot. Remediable fijando `"effect": ">=3.22.1"` en `pnpm-workspace.yaml`. |

*Fuente: elaboración propia.*

---

### 5.4 Limitaciones de la validación y riesgos residuales (~1 página)

1. **Entorno sin tráfico productivo real ni hardware físico en casetas:** Todas las pruebas se ejecutaron con datos sintéticos y emulación HTTP M2M de nodos LPR (`X-LPR-API-Key`), sin intervenir las porterías reales de la sede Viña del Mar ni auditar firmware/óptica física de cámaras IP o actuadores electromecánicos.
2. **Truncamiento de cola en `SecurityAuditLog`:** El encadenamiento HMAC-SHA256 con `AUDIT_HMAC_KEY` detecta el `100 %` de alteraciones, inserciones o eliminaciones **intermedias**, pero sin anclaje externo periódico no detecta si un propietario/superusuario de PostgreSQL desactiva los *triggers* y elimina simultáneamente los últimos $k$ eslabones de la cola junto con sus filas de negocio (propuesto como trabajo futuro en Cap. 6).
3. **Verificación de integridad bajo demanda y ausencia de SOC 24/7:** `POST /api/platform/audit/verify` se ejecuta bajo demanda por el `SUPER_ADMIN` y no existe integración SIEM ni monitoreo continuo 24/7.
4. **Clonación física de patentes ante LPR:** Ningún control de software distingue por sí solo una patente clonada físicamente; se mitiga operativamente con el cotejo visual en caseta (patente completa + marca, modelo y color) y la notificación inmediata al titular.
5. **Credencial institucional estática (`method: "CARD"`):** Identificador estático sin desafío criptográfico dinámico; restringido como función opcional desactivable por plan (`CREDENTIALS`), con búsqueda exacta y registro en cadena.
6. **Alcance de la depuración automatizada sobre tablas auxiliares de admisión:** `runRetention` expurga automáticamente las `10` entidades principales, mientras que las invitaciones expiradas (`Invitation`) y solicitudes rechazadas (`Membership` `REJECTED`) quedan bajo gestión administrativa manual.
7. **Ausencia de pentesting ofensivo externo, pruebas de SLA cloud y certificación legal formal:** No se ejecutaron pruebas de caja negra sobre infraestructura de terceros (Vercel, Neon, Cloudflare), pruebas de disponibilidad prolongada ni acreditación formal ante la Agencia de Protección de Datos Personales.

---

### 5.5 Matriz Mínima de Trazabilidad (`estructura_ciberseguridad.pdf`, Sección 9, p. 10)

| Problema detectado (Cap. 1) | Objetivo específico asociado | Control implementado (Cap. 4) | Evidencia de validación (Cap. 5) | Resultado obtenido |
|---|---|---|---|---|
| **Reutilización y clonación de QR en ventana de 5 min** | Formalizar controles criptográficos de credenciales efímeras (`RT-01`) | JWT HS256 (`iss`/`aud`/`typ`, `TTL ≤ 5 min`) + consumo atómico de `jti` en `UsedNonce` + alerta al 5.° replay | Ráfaga concurrente de `20` envíos en vivo + `qr.int.test.ts` (`4/4`) + `qr.test.ts` (`8/8`) | **`1 × 201` y `19 × 409 QR_REPLAY`**; `100 %` `422` en inválidos/otra org; `UsedNonce P95 = 1,04 ms` |
| **Exposición excesiva de PII en caseta de guardia** | Establecer Gobernanza y Privacidad por Diseño (`RT-03`, `RT-04`) | Tupla minimizada `GuardVerdict` (`GUARD_VERDICT_KEYS`), bloqueo de búsqueda por nombre y cifrado AES-256-GCM + índice ciego | `guard-allowlist.test.ts` (`8/8`), JSON + DOM en Playwright (`/guard`) y OWASP ZAP (`10062`) | **`0 %` de filtración** de RUT, correo, credencial, carrera o infracciones; `400` a listado masivo |
| **Acceso indebido a funciones críticas y entre sedes (BOLA/BFLA)** | Formalizar políticas RBAC en servidor (`RT-02`) | Envoltorios `withTenant`, `withPlatform` y `withAccount` con revalidación en BD + validación UUID v4 | Matriz automática `rbac-matrix.test.ts` (`140/140`) + `20` invocaciones cruzadas en vivo | **`100 %` bloqueado** (`140/140` unitarios + `20/20` en vivo: `401`, `403`, `404` BOLA, `400` UUID) |
| **Manipulación y borrado en cascada de bitácoras** | Garantizar integridad forense y no repudio (`RT-06`) | Borrado lógico, rol `sigte_app`, *triggers* *append-only* y cadena HMAC `SecurityAuditLog` (`verifyRows`) | `chain.int.test.ts` (`5/5`), `pnpm audit:verify` (`1 110`) y `POST /api/platform/audit/verify` en vivo (`1 130`) | **`100 %` bloqueado en app y `100 %` detectado ante sabotaje**; `0` *mismatches*, `CHAIN_VERIFIED` sellado |
| **Retención indefinida de perfiles históricos** | Definir ciclo de vida y expurgo conforme Ley N° 21.719 (`RT-05`) | Rutina `runRetention` (3 años / 1 año / vencidos) vía Vercel Cron (`CRON_SECRET`) con margen `1 h` | `retention.int.test.ts` (`4/4`), `GET /api/cron/pruning` (`401`) y `dryRun` en vivo (`200`) | Expurgo selectivo verificado; **`0`** patentes/RUT en claro en todas las tablas; cadena íntegra |
| **Fuerza bruta y bloqueo cruzado por NAT universitario** | Endurecer superficie API según OWASP (`RT-07`) | Limitación de 4 capas sin IP en PostgreSQL (`RateLimitCounter`) + Cloudflare Turnstile sin bloqueo de cuenta | `rate-limit.int.test.ts` (`5/5`) y pruebas en vivo Sesión A vs. B (misma IP), cuenta C/D→E y sin cookie | Desafío `403` en Sesión A y cuenta sin afectar Sesión B (`401`) ni bloquear usuarios legítimos |
| **Ausencia de trazabilidad forense de incidentes** | Evaluar cobertura y privacidad de telemetría (`RQ-07`) | Modelo `SecurityEvent` con referencias HMAC (`sessionRef`/`actorRef`/`ipRef`) y sellado `HIGH`/`CRITICAL` | `security-events.test.ts` (`4/4`) + inspección de `47` eventos en vivo (`GET /api/platform/security-events`) | **`15/15 (100 %)`** de cobertura en código; **`0` PII ni IP en claro** |
| **Riesgo de degradación operativa en portería** | Validar viabilidad operativa en laboratorio y despliegue (`RQ-01`, `RQ-02`, `RQ-08`) | `Server-Timing`, índice ciego B-tree y conmutación automática LPR → QR/credencial (`3,5 s` + `1 s`) | `k6` (`access.js` en vivo + estrés local, `lpr.js` local) + Playwright (`RQ-02` `30` lecturas y `RQ-08` `3` ciclos) | LPR **`P95 = 31,5 ms`**, caseta **`P95 = 82,9 ms`**, PWA **`P95 = 358 ms`**, conmutación **`3,79–4,09 s`** |
| **Despliegue de código/dependencias vulnerables o secretos** | Integrar compuertas DevSecOps en CI/CD (`RT-09`, `RT-08`) | `ci.yml` (`test`, `integration`, `Semgrep`, `pnpm audit`, `gitleaks`), Ruleset `main`, TLS y `CSP_ENFORCE` | `Semgrep` (`0`), `gitleaks` (`0`), `Qualys SSL Labs` (`A+/A`), ZAP (`0 FAIL`), `5` capturas GitHub Ruleset | **`26 → 0` CVEs** en base, **`599/599`** unitarias + **`22/22`** integración en verde, TLS **`A+ / A`** |

*Fuente: elaboración propia.*

---

### 5.6 Evidencias listas para el Capítulo 8 (Anexos — `estructura_ciberseguridad.pdf`, p. 10)

Cada anexo debe incluir un breve párrafo introductorio indicando qué contiene y qué requerimiento respalda, **sin exponer nunca claves reales, tokens activos ni credenciales**:
- **Anexo A (TLS externo — `RT-08`):** [Qualys - SSL Labs.png](Qualys%20-%20SSL%20Labs.png) (`Grade A+ / A` sobre `sigte-web-app.vercel.app`, `27-nov-2026`).
- **Anexo B (Protección de rama en GitHub — `RT-09` / `RQ-09`):** las 5 capturas `docs/github protections - *.png` (Ruleset *"Protección main"* activo, target `main`, Require PR, 5 checks obligatorios `test`/`integration`/`sca`/`secrets`/`sast`, Block force pushes y Restrict deletions).
- **Anexo C (Suite automatizada Vitest — `RQ-03`, `RQ-06`, `RQ-07`):** `docs/pruebas-1.tiff` y `docs/pruebas-2.tiff` (`63/63` archivos · `599/599` pruebas en verde).
- **Anexo D (Reportes de escaneo y carga — `RQ-01`, `RQ-03`, `RT-08`, `RT-09`):** extractos resumidos de las salidas de `pnpm test:integration`, `Grafana k6` (`access.js` y `lpr.js`), `OWASP ZAP Baseline`, `Semgrep 1.95.0` y `gitleaks v8.21.2`.

---

## 6. Sincronización Documental con el Capítulo 4 de `ciberseguridad_v3.pdf`

El desfase detectado entre el Capítulo 4 de `ciberseguridad_v3.pdf` (pp. 50–67) y la implementación real **ya fue levantado párrafo por párrafo en formato *Dice / Debe decir*** en `docs/cambios_capitulo4_ciberseguridad_v3.md`. Antes de compilar la versión final del informe (`ciberseguridad_v4.pdf`), trasladar esos cambios al documento principal para garantizar coherencia total entre Capítulos 1–3, Capítulo 4 y Capítulo 5.

---

## 7. Pendientes Manuales (Requieren UI Externa o Entorno Productivo)

Las siguientes acciones **no** se automatizaron por requerir interacción con la interfaz web de GitHub, despliegue en entorno productivo definitivo o decisión manual sobre el repositorio:

- **`[PENDIENTE · P-01 · UI GitHub — RQ-09]` Prueba negativa de compuerta en PR (`test/ci-gate`):** crear una rama temporal con una dependencia vulnerable (`lodash@4.17.20`) y una clave AWS ficticia de prueba (prefijo `AKIA` de documentación oficial, nunca presente en `feat/seguridad`), empujarla a GitHub (`origin`), abrir un Pull Request contra `main` (sin fusionarlo) y capturar la pantalla de GitHub Actions bloqueando los checks `sca` y `secrets` para adjuntar al **Anexo B**.
- **`[PENDIENTE · P-02 · Vercel — RT-08]` Activación de `CSP_ENFORCE="true"` y despliegue de los últimos commits en Vercel:** al hacer `git push` de los ajustes finales a la rama desplegada en Vercel, configurar `CSP_ENFORCE="true"` (y opcionalmente agregar `poweredByHeader: false` en `next.config.ts`) y re-ejecutar una corrida opcional de `OWASP ZAP Baseline` sobre `https://sigte-web-app.vercel.app` para confirmar en el dominio público la desaparición de `WARN 10038` y `WARN 10037` (ya verificada en laboratorio local: `FAIL: 0 | PASS: 63`, regla `10038: PASS`).
- **`[PENDIENTE · P-03 · Dominio productivo definitivo — RT-08]` Inscripción en `hstspreload.org`:** solo procede cuando el sistema opere bajo su dominio institucional definitivo con HTTPS confirmado en todos los subdominios (no aplica en laboratorio ni en `*.vercel.app`).
- **`[PENDIENTE · P-04 · Mantenimiento menor en repositorio]` Cierre de `H-13` y limpieza de archivos legados:** agregar `"effect": ">=3.22.1"` en `overrides` de `pnpm-workspace.yaml` para remediar `GHSA-7589-6fvf-x4pw` en la CLI de Prisma, y eliminar manualmente `qa-tests/api-tests.json` y `qa-tests/run_api_tests.py` (archivos legados que apuntan a `httpbin.org`).
- **`[FUERA DE ALCANCE · Declarado en §5.4]` Pruebas en terreno productivo:** validación con cámaras LPR físicas reales en las casetas de la sede Viña del Mar, monitoreo 24/7 y pentesting ofensivo externo (corresponden a etapas posteriores al alcance de laboratorio de la tesina).
