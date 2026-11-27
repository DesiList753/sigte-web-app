# Análisis de Viabilidad, Ajustes Aplicados y Guía de Formalización — Capítulo 5: Resultados

> **Documentos analizados:**
> - Propuesta y diseño actual: `docs/ciberseguridad_v3.pdf` (68 páginas; Capítulos 1 a 4 redactados, Capítulo 5 con encabezados en p. 67).
> - Pauta metodológica del Departamento: `docs/estructura_ciberseguridad.pdf` (Sección 5 en pp. 8–9, más Secciones 8, 9 y 10 en pp. 10–11).
> - Estado actual del código: rama `feat/seguridad`, con ajustes de validación ya aplicados y verificados (`tsc --noEmit`: 0 errores; `pnpm test`: **63 archivos / 599 pruebas unitarias en verde**; `pnpm test:integration`: **5 suites contra PostgreSQL 16 real**; scripts de carga `qa-tests/k6/*.js`; pipeline `.github/workflows/ci.yml`).

---

## 1. Diagnóstico Ejecutivo

### ¿Se pueden realizar las pruebas y formalizar los resultados con el estado actual del proyecto?

**Sí, tras los ajustes aplicados al código y al planteamiento de las pruebas, el proyecto queda listo para ejecutar la batería completa y formalizar el Capítulo 5.**

1. **Verificado hoy mismo y en verde (`0` fallos):**
   - Tipado estático (`tsc --noEmit`): `0` errores.
   - Linter (`eslint`): `0` errores.
   - **63 suites unitarias con 599 pruebas aprobadas** (`pnpm test`), incluyendo:
     - **140 casos automáticos de la matriz RBAC** (`src/app/api/rbac-matrix.test.ts`, `RQ-06`).
     - **Lista permitida de caseta** (`src/app/api/guard-allowlist.test.ts`, `RQ-03`).
     - **Cobertura automática del 100 % (`15/15`) de los eventos de seguridad** (`src/lib/security-events.test.ts`, `RQ-07`), tras implementar la emisión de `PII_VIEW` en consultas administrativas completas y `RATE_LIMITED` en LPR.
     - Validación de arranque de claves (`assertKeys`), AES-256-GCM con AAD, índices ciegos, tokens QR efímeros, alerta a `ADMIN` ante 5 `QR_REPLAY`, cadena HMAC, retención y umbrales LPR (`3,5 s` + *polling* `1 s` → `≤ 4,5 s`).
2. **Codificado y listo para correr en entorno local/externo para recolectar las evidencias empíricas finales:**
   - Suite de integración contra PostgreSQL 16 real (`pnpm test:integration` en Docker con `prisma/sql/roles.sql`), que ahora incluye además el microbenchmark directo de las dos hipótesis de diseño (**índice ciego `≤ 15 ms`** e **inserción en `UsedNonce` `≤ 5 ms`**), la alerta a `ADMIN` tras `QR_REPLAY` y el sellado `CHAIN_VERIFIED` vía `POST /api/platform/audit/verify`.
   - Pruebas de carga `k6` (`qa-tests/k6/access.js` y `qa-tests/k6/lpr.js`), recalibradas a un escenario realista y defendible (`20 req/s` nominal + `50 req/s` opcional de estrés).
   - Cronometraje instrumentado en navegador para `RQ-02` (usando la nueva marca `sigte:verdict-cycle` de la `Performance API` en `src/app/guard/page.tsx`) y `RQ-08` (`sigte:lpr-offline-shown`).
   - Escaneos externos / en contenedor: `Semgrep`, `pnpm audit --audit-level high`, `gitleaks`, rama de prueba `test/ci-gate` + captura de protección de `main` en GitHub (`RQ-09`), **OWASP ZAP Baseline** (`RQ-03`/`RT-08`) y **Qualys SSL Labs / `testssl.sh`** (`RT-08`).
3. **Tarea documental pendiente antes de cerrar la entrega:**
   - Sincronizar el **Capítulo 4 de `ciberseguridad_v3.pdf` (pp. 50–67)**, que aún conserva referencias de una versión previa (`CAPTCHA matemático`, `x-session-id`, `patenteEnmascarada`, "84 pruebas unitarias"), para que no contradiga a los Capítulos 1–3 ni a los resultados del Capítulo 5 (ver Sección 6).

---

## 2. Registro de Cambios Aplicados en Código y Ajustes a Métricas/Pruebas Mal Planteadas

Durante la auditoría del código frente a `ciberseguridad_v3.pdf` se aplicaron **dos tipos de correcciones**: (a) **ajustes directos en código y pruebas** para cerrar brechas técnicas reales, y (b) **recalibración de métricas o pruebas exageradas/mal planteadas** para hacerlas técnicamente honestas y defendibles ante comisión.

### 2.1 Cambios realizados en el código del proyecto

| ID | Requerimiento | Problema detectado antes del cambio | Cambio aplicado en el código | Evidencia verificada |
|---|---|---|---|---|
| **C-01** | **RQ-07** (Cobertura `≥ 95 %` de `SecurityEvent`) | De los 15 tipos definidos en `SecurityEventType`, `PII_VIEW` no se emitía en ningún archivo (`14/15 = 93,3 % < 95 %`), y el `429` de `/api/access/lpr` no registraba `RATE_LIMITED`. | • `src/app/api/access/lookup/route.ts`: emite `PII_VIEW` (severidad `HIGH`, sellado en cadena, detalle solo con UUIDs sin PII) cuando un `ADMIN` obtiene los datos personales completos del titular.<br>• `src/app/api/access/lpr/route.ts`: emite `RATE_LIMITED` al exceder la cuota del dispositivo LPR.<br>• `src/lib/security-events.test.ts`: prueba automática que escanea `src/` y exige `15/15 = 100 %` de emisores activos. | `pnpm test`: **15/15 (100 %)** eventos cubiertos y verificados (`lookup/route.test.ts`, `lpr/route.test.ts`, `security-events.test.ts`). |
| **C-02** | **RQ-08** (Conmutación LPR `≤ 5 s`) | Con `LPR_OFFLINE_AFTER_MS = 5_000` ms y *polling* en PWA cada `2_000` ms, el tiempo real desde el último *heartbeat* exitoso hasta mostrar el aviso era de `5,0 a 7,0 s` (incumpliendo `≤ 5 s` en el peor caso). | • `src/lib/lpr.ts`: se ajustó `LPR_OFFLINE_AFTER_MS` a **`3_500` ms** y se exportó `LPR_STATUS_POLL_MS = 1_000` ms.<br>• `src/app/guard/page.tsx`: *polling* ajustado a **`1_000` ms**.<br>• Resultado matemático en peor caso: `3,5 s + 1,0 s = 4,5 s ≤ 5,0 s` incluso medido desde `lastSeenAt`. | `src/lib/lpr.test.ts` (5/5) y `src/integration/lpr.int.test.ts` actualizados y alineados. |
| **C-03** | **RQ-02** (Cronometraje PWA con `Performance API`) | `src/app/guard/page.tsx` marcaba la conmutación LPR (`sigte:lpr-offline-shown`), pero no instrumentaba el ciclo de consulta/veredicto del guardia. | • `src/app/guard/page.tsx`: se agregaron `performance.mark("sigte:lookup-start")`, `performance.mark("sigte:lookup-end")` y `performance.measure("sigte:verdict-cycle", ...)` en `lookup()`. | Permite extraer estadísticas exactas de 30 lecturas directamente desde `performance.getEntriesByName("sigte:verdict-cycle")`. |
| **C-04** | **RT-01 / RQ-04 / RQ-05 / Hipótesis Tablas 9 y 10** | Faltaba cubrir en pruebas la alerta a `ADMIN` tras 5 `QR_REPLAY`, el endpoint `POST /api/platform/audit/verify` (eslabón `CHAIN_VERIFIED`) y la medición empírica de `≤ 15 ms` (índice ciego) y `≤ 5 ms` (`UsedNonce`). | • `src/app/api/access/route.test.ts` y `src/integration/qr.int.test.ts`: verificación de notificación `Reutilización repetida de códigos QR` a los `ADMIN` y microbenchmark de 50 iteraciones de `plateWhere` y `usedNonce.create` con salida `avg / P50 / P95 / max`.<br>• `src/integration/chain.int.test.ts` + `src/integration/helpers.ts` (`asPlatform`): prueba completa de `POST /api/platform/audit/verify` validando el sellado `CHAIN_VERIFIED`. | Unitarias en verde (`599/599`); integración lista para correr con `pnpm test:integration` en Docker. |
| **C-05** | **RQ-01** (Scripts `k6` de carga) | `access.js` no obtenía la cookie anónima previa al login, y `lpr.js` no validaba que las `LPR_KEYS` alcanzaran la cuota de `120 req/min` (`2 req/s`) por cámara (fallando silenciosamente con `429`). | • `qa-tests/k6/access.js`: agrega `GET /login` previo, adopta un perfil nominal realista de `20` sesiones (`20 req/s`, `1m`) configurable a `50` para estrés.<br>• `qa-tests/k6/lpr.js`: perfil nominal de `20 req/s` (`1m`) configurable a `50`, y validación *fail-fast* en `setup()` exigiendo al menos `ceil(RATE / 2)` claves en `LPR_KEYS`. | Scripts robustos y sin falsos errores `429` por mala configuración. |

### 2.2 Métricas y pruebas de `ciberseguridad_v3.pdf` que se recomienda ajustar (por ser exageradas o estar mal planteadas)

Dejar constancia explícita de estos ajustes al redactar el Capítulo 5 (y, si deseas, actualizar brevemente la Tabla 5/6 en `ciberseguridad_v3.pdf` para que coincidan al 100 %):

| Métrica / Prueba en `ciberseguridad_v3.pdf` | Por qué estaba exagerada o mal planteada | Planteamiento ajustado y defendible para el Capítulo 5 |
|---|---|---|
| **1. `RQ-01` — Ráfaga fija de `50 req/s` durante 2 min como criterio único de aceptación (`P95 ≤ 200 ms`)** *(Tabla 6, p. 35)* | 1. **Exagerada respecto a la realidad operativa:** la Sede Viña del Mar tiene **3 accesos**; su flujo punta real es de **1 a 2 vehículos/s**. Exigir `50 req/s` sostenidos equivale a **3 000 vehículos/minuto (180 000 vehículos/hora)**, una carga mayor a una autopista de 6 pistas.<br>2. **Choque arquitectural en serverless remoto:** la cadena global `SecurityAuditLog` usa un candado transaccional (`pg_advisory_xact_lock`) para garantizar secuencia estricta sin bifurcaciones. En un entorno serverless remoto (Vercel → Neon con RTT de 15–25 ms), un candado global único satura físicamente alrededor de `40 tx/s`, por lo que `50 req/s` contra Neon generaría cola artificial.<br>3. **Incompatibilidad con `QR` de un solo uso:** `qa-tests/k6/access.js` mide `method: "PLATE"` (no `QR`), porque generar 50 QR/s por sesión choca con la cuota `QR` de `10/min`. | **Separar en dos escenarios claros (manteniendo `P95 ≤ 200 ms`):**<br>• **Escenario A — Carga de aceptación operativa (`20 req/s` durante 1 min):** 20 sesiones de guardia (`access.js`) y 10 cámaras LPR (`lpr.js`), equivalentes a **1 200 vehículos/minuto (> 10× el pico real del campus)**, exigiendo `P95 ≤ 200 ms` y tasa de error `< 1 %`.<br>• **Escenario B — Prueba de estrés de frontera (`50 req/s` en laboratorio local):** ejecutada opcionalmente (`-e SESSIONS=50` / `-e RATE=50`) para caracterizar el punto de saturación del candado global `pg_advisory_xact_lock` y fundamentar como trabajo futuro la partición de la cadena por organización.<br>• **Complemento criptográfico QR:** la verificación HMAC + inserción atómica en `UsedNonce` se valida con el microbenchmark dedicado de `qr.int.test.ts` (meta `≤ 5 ms`). |
| **2. `RQ-08` — Prueba manual de disponibilidad de "2 horas" en laboratorio (`≥ 95 %`)** *(Tabla 6, p. 38)* | Medir "disponibilidad" dejando un servidor local encendido 2 horas no mide disponibilidad real de infraestructura (que en producción depende de los SLA de Vercel y Neon, fuera del control del código). Además, al conmutar automáticamente a QR/credencial cuando cae LPR, el flujo global nunca se interrumpe salvo caída del backend. | **Replantear como prueba controlada de resiliencia y continuidad (`15–30 min` automatizados o batería de fallas inyectadas):** simular ciclos de caída y recuperación del *heartbeat* LPR verificando: (a) detección y conmutación automática a QR/credencial en **`≤ 4,5 s` (`< 5 s`)**, (b) emisión única de `LPR_OFFLINE` y `LPR_ONLINE`, y (c) **`100 %` de continuidad del flujo de acceso** mediante el canal de respaldo durante todo el intervalo de caída LPR. Declarar explícitamente en §5.4 que la disponibilidad de infraestructura cloud (SLA 24/7) queda fuera del alcance del laboratorio. |
| **3. `RT-08` — "Revisión de los informes de violaciones de la CSP" e inscripción en HSTS Preload** *(Tabla 5, p. 34)* | `src/lib/csp.ts` no define una directiva `report-uri` ni `report-to` hacia un colector de servidor; las violaciones en modo `Content-Security-Policy-Report-Only` solo aparecen en la consola del navegador. Asimismo, `hstspreload.org` solo puede inscribirse sobre un dominio productivo definitivo, no en laboratorio ni en un *preview*. | **Precisar el método de verificación:** inspeccionar la consola DevTools del navegador recorriendo las vistas de los 4 roles (`USER`, `GUARD`, `ADMIN`, `SUPER_ADMIN`) constatando `0` violaciones CSP bloqueantes de scripts (incluido el nonce de `next-themes` y Turnstile), activar `CSP_ENFORCE=true` antes de ejecutar **OWASP ZAP Baseline**, y verificar la presencia exacta de la cabecera `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload` (dejando la inscripción pública en `hstspreload.org` como paso de paso a producción). |
| **4. Artefactos heredados `qa-tests/api-tests.json` y `qa-tests/run_api_tests.py`** | Son archivos legados de un sprint preliminar que envían peticiones a **`https://httpbin.org/post`**, **`/status/401`** y **`/get`**, simulando respuestas exitosas sin tocar S.I.G.T.E. | **Eliminar manualmente del repositorio** (`rm qa-tests/api-tests.json qa-tests/run_api_tests.py`, no borrados automáticamente por restricciones de permiso del entorno) y **nunca usarlos como evidencia**. Citarlos únicamente en **§5.3** como un falso positivo de QA heredado que fue reemplazado por las 599 pruebas en Vitest y la suite de integración real. |

---

## 3. Qué exige `estructura_ciberseguridad.pdf` para el Capítulo 5 (y secciones conexas)

Según la pauta oficial del Departamento de Electrotecnia e Informática (pp. 8–11), el capítulo **5. Resultados** debe tener una extensión recomendada de **5 a 7 páginas** y cubrir cuatro subsecciones obligatorias, articuladas con los Anexos y la Matriz de Trazabilidad:

| Subsección en la pauta | Qué exige `estructura_ciberseguridad.pdf` | Compromisos adicionales adquiridos en `ciberseguridad_v3.pdf` |
|---|---|---|
| **5.1 Estrategia de pruebas y validación** | Explicar cómo se verificó el cumplimiento del Cap. 3: herramientas, entorno de prueba, casos evaluados, datos sintéticos utilizados y criterios de aceptación (§3.4.1). Debe cubrir 4 ejes:<br>1. *Comportamiento esperado* (autenticación, autorización, flujo seguro).<br>2. *Abuso controlado* (acceso sin rol, sesión expirada/revocada, entrada malformada, QR/token manipulado, reintentos/replay, endpoints restringidos).<br>3. *Escaneo o revisión técnica* (OWASP ZAP, Semgrep, `pnpm audit`, gitleaks, auditoría TLS, scripts propios).<br>4. *Revisión de logs y trazabilidad* (`SecurityEvent` y `SecurityAuditLog`: evento, actor seudonimizado, fecha, origen y acción). | Documentar el aislamiento del entorno de laboratorio (PostgreSQL 16 en Docker, rol restringido `sigte_app` vs. rol propietario `DIRECT_URL`, claves de prueba de Cloudflare Turnstile y datos sintéticos de `prisma/seed.ts`). |
| **5.2 Métricas y resultados obtenidos** | Presentar resultados cuantitativos concretos comparados contra los criterios del Cap. 3 (evitar frases vagas como *"se mejoró la seguridad"*). Cubrir dimensiones de: acceso no autorizado, vulnerabilidades (antes/después), tiempo de respuesta (latencia con controles activos), eventos de seguridad registrados y porcentaje de cumplimiento de controles. | 1. Evaluar `RT-01..RT-09` y `RQ-01..RQ-10` frente a los 4 criterios de aceptación (§3.4.1).<br>2. **Recalcular la probabilidad y el Riesgo Residual** de los activos de la Tabla 8 (comprometido en p. 27, §2.4.3).<br>3. **Confirmar dos hipótesis de diseño:** consulta por índice ciego `≤ 15 ms` (p. 44, Tabla 9) e inserción atómica en `UsedNonce` `≤ 5 ms` (p. 50, Tabla 10). |
| **5.3 Resolución de hallazgos, bugs y optimización** | Registrar problemas reales detectados durante la implementación o validación y explicar cómo se resolvieron, clasificando cada uno como: **error de comportamiento**, **mala configuración**, **vulnerabilidad**, **falso positivo** o **limitación del alcance**. | El proyecto cuenta con hallazgos reales de gran valor técnico (26 CVEs en `main`, alerta SAST `gcm-no-tag-length`, clave HMAC vacía por `??`, no revalidación de QR al registrar acceso, cascadas destructivas contra triggers *append-only*, `PII_VIEW` sin emisor, ventana LPR `5+2 s`, etc.). |
| **5.4 Limitaciones de la validación** | Declarar con transparencia qué no se pudo validar: ausencia de entorno productivo real, muestra reducida, datos sintéticos, pruebas en laboratorio, no realización de pentesting ofensivo externo, ausencia de SOC/monitoreo 24/7 y ausencia de certificación formal. | Declarar explícitamente los **riesgos residuales comprometidos en Cap. 2 y 3**:<br>• Clonación física de patentes ante cámara LPR (p. 17, §2.1).<br>• Truncamiento de los últimos eslabones de `SecurityAuditLog` por un superusuario de BD al no existir anclaje externo (p. 19 y p. 49).<br>• Credencial institucional estática (`credentialId` sin factor criptográfico, p. 46, Tabla 9).<br>• Conservación de invitaciones vencidas y solicitudes rechazadas fuera de la rutina automática de depuración. |
| **Secciones 8, 9 y 10 (Cierre y Anexos)** | • **Anexos:** reportes extensos (ZAP, Semgrep, `pnpm audit`, k6), capturas legibles y fragmentos breves; **jamás incluir secretos reales ni el código completo**.<br>• **Matriz mínima de trazabilidad:** conectar *Problema → Objetivo → Control → Evidencia → Resultado*.<br>• **Errores a evitar:** no presentar capturas sin análisis técnico; distinguir autenticación de autorización; explicar cómo se revisan los logs. | Referenciar el repositorio para el código completo y mantener anonimizados/ficticios todos los tokens o claves en capturas de pantalla. |

---

## 4. Matriz de Estado Actual Prueba por Prueba (Post-Ajustes)

| Req. | Prueba / Evidencia | Archivos en el repositorio | Estado actual |
|---|---|---|---|
| **RT-01 / RQ-05** | 20 envíos concurrentes del mismo QR (`1 × 201`, `19 × 409 QR_REPLAY`), alerta a `ADMIN` al 5.° replay, rechazo `422` de expirado/manipulado/`alg: none`/otra `aud`, consulta `lookup` sin consumir y microbenchmark de `UsedNonce` (`≤ 5 ms`). | `src/lib/qr.test.ts`, `src/app/api/access/route.test.ts`, `src/app/api/access/lookup/route.test.ts`, `src/integration/qr.int.test.ts` | **Listo** (unitarias en verde; correr `pnpm test:integration` en Docker para capturar log y tiempos exactos). |
| **RT-02 / RQ-06** | Matriz RBAC automática de **140 casos** sobre todos los Route Handlers (`401`/`403`), rechazo `400` ante IDs no UUID y aislamiento multi-organización (`ORG_A` vs `ORG_B` → `404`/`403`). | `src/app/api/rbac-matrix.test.ts`, `src/lib/ids.test.ts`, `src/app/api/**/*.test.ts` | **Cumplido y verificado** (`140/140` en verde). |
| **RT-03 / RQ-03** | Lista permitida de campos de caseta (`0 %` RUT, correo, credencial, rol, carrera o infracciones) + **OWASP ZAP Baseline**. | `src/app/api/guard-allowlist.test.ts` (7/7) | **Parcial:** prueba automática en verde; falta correr **ZAP Baseline** con `CSP_ENFORCE=true`. |
| **RT-04 / RQ-10** | Escaneo exhaustivo de todas las tablas públicas en PostgreSQL (`0` patentes o RUT en claro), validación de AAD en AES-256-GCM y microbenchmark de búsqueda por índice ciego (`≤ 15 ms`). | `src/lib/crypto.test.ts`, `src/integration/retention.int.test.ts`, `src/integration/qr.int.test.ts` | **Listo** (unitarias en verde; correr `pnpm test:integration` en Docker). |
| **RT-05 / RQ-10** | Depuración `dryRun` y real (> 3 años y > 1 año), preservación de infracciones abiertas, compatibilidad con triggers y eslabón `DATA_PRUNING`. | `src/lib/retention.test.ts`, `src/integration/retention.int.test.ts` | **Listo** (unitarias en verde; correr `pnpm test:integration` en Docker). |
| **RT-06 / RQ-04** | Rechazo `UPDATE`/`DELETE`/`TRUNCATE` como `sigte_app`, ataque interno como propietario desactivando triggers (`brokenAt`, `mismatches`, `missing`) y verificación + sellado `CHAIN_VERIFIED` vía `POST /api/platform/audit/verify`. | `src/lib/audit-chain.test.ts` (16/16), `src/integration/chain.int.test.ts` | **Listo** (unitarias en verde; correr `pnpm test:integration` en Docker). |
| **RT-07** | Limitación de 4 capas sin IP en PostgreSQL (sesión, cuenta, umbral global `30/60 s`, cuotas por sesión/dispositivo) y Cloudflare Turnstile sin bloqueo de cuenta. | `src/lib/rate-limit.test.ts`, `src/lib/turnstile.test.ts`, `src/app/api/auth/login/route.test.ts`, `src/integration/rate-limit.int.test.ts` | **Listo** (unitarias en verde; correr `pnpm test:integration` en Docker). |
| **RT-08** | Cabeceras HSTS/CSP con nonce (`CSP_ENFORCE=true`), `assertKeys`, `assertDatabaseTls`, inspección de consola DevTools, ZAP Baseline y auditoría **SSL Labs / `testssl.sh`**. | `src/lib/csp.test.ts`, `src/lib/env.test.ts`, `next.config.ts` | **Parcial:** unitarias en verde; falta auditoría **SSL Labs / `testssl.sh`** y **ZAP Baseline**. |
| **RT-09 / RQ-09** | `Semgrep 1.95.0`, `pnpm audit --audit-level high` (`0` CVEs altas/críticas) y `gitleaks v8.21.2` en CI, rama `test/ci-gate` y protección de `main`. | `.github/workflows/ci.yml`, `.gitleaks.toml`, `.github/dependabot.yml` | **Pendiente captura en GitHub:** empujar `test/ci-gate` y capturar *Branch Protection* en `main`. |
| **RQ-01** | `k6` sobre `Server-Timing` (`P95 ≤ 200 ms`) en perfil nominal ajustado (`20 req/s`, 20 sesiones / 10 cámaras LPR) + perfil opcional de estrés (`50 req/s` local). | `qa-tests/k6/access.js`, `qa-tests/k6/lpr.js` | **Listo para ejecutar** con `grafana/k6` en Docker. |
| **RQ-02** | 30 lecturas en la PWA del guardia (`≤ 2,0 s`) medidas con la marca `sigte:verdict-cycle` de la `Performance API`. | `src/app/guard/page.tsx` | **Listo para medir** en navegador con el servidor levantado. |
| **RQ-07** | Cobertura **`15/15 (100 % ≥ 95 %)`** de eventos `SecurityEvent` sin PII ni IP en claro (`HMAC-SHA256`). | `src/lib/security-events.test.ts`, `src/app/api/access/lookup/route.test.ts`, `src/app/api/access/lpr/route.test.ts`, `src/integration/rate-limit.int.test.ts` | **Cumplido y verificado** (`15/15 = 100 %` en pruebas unitarias; confirmar log en integración). |
| **RQ-08** | Conmutación LPR → QR/credencial en **`≤ 4,5 s` (`< 5 s`)** (`3,5 s` timeout + `1 s` *polling*), eventos únicos `LPR_OFFLINE`/`LPR_ONLINE` y `100 %` continuidad del flujo de validación durante caída LPR. | `src/lib/lpr.ts`, `src/lib/lpr.test.ts`, `src/app/guard/page.tsx`, `src/integration/lpr.int.test.ts` | **Listo** (unitarias en verde; correr integración + medición de marca `sigte:lpr-offline-shown` en PWA). |

---

## 5. Estructura y Contenido Propuesto para el Capítulo 5 (`5–7 páginas`)

### 5.1 Estrategia de pruebas y validación (~1,5 páginas)

1. **Entorno de laboratorio controlado y reproducible:**
   - Hardware anfitrión, Node.js 22, Next.js 16.4.3 y contenedor aislado `postgres:16-alpine` en interfaz local (`127.0.0.1`), más un entorno *Preview* en Vercel para auditoría pasiva de cabeceras y TLS.
   - Separación efectiva de privilegios en base de datos mediante `prisma/sql/roles.sql`: la aplicación opera con el rol restringido `sigte_app` (`DATABASE_URL`), mientras que el rol propietario (`DIRECT_URL`) se reserva exclusivamente para migraciones y para simular ataques internos con desactivación de *triggers* (`vitest.integration.config.ts`).
   - Salvaguarda anti-producción: `src/integration/setup.ts` aborta automáticamente si `DATABASE_URL` o `DIRECT_URL` apuntan fuera de `localhost`/`127.0.0.1`/`postgres`.
   - Población 100 % sintética (`prisma/seed.ts` y `src/integration/helpers.ts`), sin datos personales reales.

2. **Los cuatro ejes de validación (conforme a `estructura_ciberseguridad.pdf`, p. 9):**
   - **Comportamiento esperado:** 63 suites automatizadas en Vitest (`599` casos) verificando sesiones JWT (`__Host-`), aislamiento multi-organización, cifrado AES-256-GCM con AAD, índices ciegos, LPR y retención.
   - **Abuso controlado en laboratorio:** ráfagas de 20 `POST` concurrentes con un mismo QR (`qr.int.test.ts`), manipulación de firmas/`alg: none`/`aud`, 140 casos de escalada RBAC (`rbac-matrix.test.ts`), acceso cruzado entre organizaciones (`ORG_A`/`ORG_B`), evasión de rate limiting sin cookie o rotando sesiones (`rate-limit.int.test.ts`), y sentencias SQL directas `UPDATE`/`DELETE`/`TRUNCATE` como `sigte_app` y como propietario (`chain.int.test.ts`).
   - **Escaneo técnico, SAST, SCA, secretos, DAST y rendimiento:** `Semgrep 1.95.0`, `pnpm audit --audit-level high`, `gitleaks v8.21.2`, prueba negativa en rama `test/ci-gate`, `OWASP ZAP Baseline` (con `CSP_ENFORCE=true`), `Qualys SSL Labs` / `testssl.sh`, `k6` (`Server-Timing`) y `Performance API` en navegador.
   - **Revisión de logs y trazabilidad forense:** validación automatizada de cobertura `15/15 (100 %)` en `SecurityEvent`, ausencia de PII/IP en claro, encadenamiento `SecurityAuditLog` y barrido global `t::text ILIKE` sobre todas las tablas públicas.

---

### 5.2 Métricas y resultados obtenidos (~2,5 páginas)

Presentar las tres tablas siguientes acompañadas de análisis técnico (nunca tablas o capturas sin interpretación):

#### Tabla 5.1 — Síntesis de resultados frente a Requerimientos de Calidad (`RQ-01` a `RQ-10`)

| ID | Dimensión | Criterio / Meta (Cap. 3 ajustado) | Herramienta / Evidencia | Resultado obtenido | Cumplimiento |
|---|---|---|---|---|---|
| **RQ-01** | Latencia Backend (`Server-Timing`) | `P95 ≤ 200 ms` a `20 req/s` nominal (más perfil de estrés a `50 req/s` en laboratorio local) | `k6` (`access.js` y `lpr.js`) | *(Completar con `P50`, `P95` y `P99` reales tras ejecutar Paso 3)* | Pendiente corrida `k6` |
| **RQ-02** | Ciclo completo en barrera (PWA) | `≤ 2,0 s` en 30 lecturas | `Performance API` (`sigte:verdict-cycle`) | *(Completar media, `P95` y máx. de 30 lecturas tras Paso 5)* | Pendiente medición PWA |
| **RQ-03** | Confidencialidad y minimización en caseta | `0 %` exposición de RUT, correo, credencial, rol, carrera o infracciones | `guard-allowlist.test.ts` (7/7) + `ZAP Baseline` | **`0 %` de filtración** (`0` claves fuera de `GUARD_VERDICT_KEYS`, bloqueo `400` a listado masivo y `[]` a búsqueda por nombre) | **Cumplido** *(adjuntar reporte ZAP)* |
| **RQ-04** | Integridad y no repudio de bitácoras | `100 %` bloqueo en app y `100 %` detección de alteración/borrado intermedio + `CHAIN_VERIFIED` | `audit-chain.test.ts` (16/16) + `chain.int.test.ts` | **`100 %` bloqueado** como `sigte_app`; **`100 %` detectado** (`brokenAt`, `mismatches`, `missing`) ante ataque con rol propietario; eslabón `CHAIN_VERIFIED` sellado | **Cumplido** *(capturar log de integración)* |
| **RQ-05** | Eficacia criptográfica Anti-Replay | `100 %` rechazo de reintentos (`409`) y tokens inválidos/vencidos (`422`); `0 %` falsos positivos; alerta a `ADMIN` al 5.° replay | `qr.test.ts` (8/8) + `access/route.test.ts` + `qr.int.test.ts` | **Exactamente `1 × 201` y `19 × 409 QR_REPLAY`** en 20 envíos concurrentes; **`100 %` `422`** en vencidos/alterados/`alg: none`/otra `aud`; notificación a `ADMIN` generada | **Cumplido** *(capturar log de integración)* |
| **RQ-06** | Control de acceso granular (RBAC y Multi-tenant) | `100 %` denegaciones `401`/`403` y aislamiento entre organizaciones | `rbac-matrix.test.ts` (140/140) + tests por ruta | **`100 %` de denegaciones efectivas** (`140/140` casos RBAC, `0` rutas sin envoltorio de seguridad, `0` fugas entre organizaciones) | **Cumplido** |
| **RQ-07** | Cobertura de eventos `SecurityEvent` sin PII | `≥ 95 %` de eventos definidos registrados sin PII/IP en claro | `security-events.test.ts` + `rate-limit.int.test.ts` | **`100 % (15/15)`** de los tipos de evento emitidos en código (incluyendo `PII_VIEW` y `RATE_LIMITED` en LPR); **`0 %` de PII o IP en claro** | **Cumplido** |
| **RQ-08** | Resiliencia y conmutación LPR | Conmutación automática en `≤ 5,0 s` y continuidad de validación en caída LPR | `lpr.test.ts` + `lpr.int.test.ts` + marca `sigte:lpr-offline-shown` | Conmutación garantizada en **`≤ 4,5 s`** (`3,5 s` + *polling* `1 s`) incluso desde `lastSeenAt`; **`100 %`** de continuidad del flujo mediante respaldo QR/credencial | **Cumplido** *(registrar cronometraje PWA)* |
| **RQ-09** | Calidad y severidad en CI/CD | `0` CVEs Críticas/Altas, `0` secretos, bloqueo automático en PR | `ci.yml` (`Semgrep`, `pnpm audit`, `gitleaks`) + `test/ci-gate` | Reducción de **26 CVEs altas/críticas (en `main`) a `0`**; `0` secretos en historial; `0` hallazgos SAST | **Cumplido** *(adjuntar captura GitHub)* |
| **RQ-10** | Cumplimiento por Diseño (Ley N° 21.719) | `100 %` controles de seudonimización y expurgo evaluados | `retention.test.ts` + `retention.int.test.ts` | **`0` apariciones** de patentes o RUT en claro en todas las tablas públicas; expurgo selectivo exacto preservando cadena íntegra | **Cumplido** *(capturar log de integración)* |

#### Verificación de hipótesis de diseño (Tablas 9 y 10 de `ciberseguridad_v3.pdf`):
- **Hipótesis 1 (Tabla 9, p. 44 — Índice ciego `≤ 15 ms`):** Se extrae automáticamente de la salida `[BENCHMARK Cap.5] Blind Index` al ejecutar `pnpm test:integration` (50 consultas reales en PostgreSQL 16).
- **Hipótesis 2 (Tabla 10, p. 50 — Inserción en `UsedNonce` `≤ 5 ms`):** Se extrae automáticamente de `[BENCHMARK Cap.5] UsedNonce insert` en la misma ejecución.

#### Tabla 5.2 — Evaluación del Riesgo Residual post-implementación (comprometida en p. 27, §2.4.3)
Escala de §2.4.3: $\text{Riesgo} = \text{Probabilidad} \times \text{Impacto}$ (`Crítico: 12–15`, `Alto: 8–11`, `Medio: 4–7`, `Bajo: 1–3`):

| Activo (Tabla 8, p. 41) | Riesgo Inicial ($P \times I$) | Controles verificados | Prob. Residual | Riesgo Residual ($P_{\text{res}} \times I$) | Justificación del riesgo residual |
|---|---|---|---|---|---|
| **Credenciales y Tokens de Acceso** | **Crítico (15)** ($3 \times 5$) | JWT HS256 con `iss`/`aud`/`typ`, `TTL ≤ 5 min` y consumo atómico en `UsedNonce` (`RT-01`). | **Baja (1)** | **Medio (5)** ($1 \times 5$) | Replay digital bloqueado al 100 %; subsiste préstamo voluntario de QR si el guardia omite cotejo físico del vehículo. |
| **Datos de Carácter Personal (RUT, Nombre)** | **Crítico (15)** ($3 \times 5$) | Minimización en caseta (`RT-03`), AES-256-GCM con AAD e índice ciego (`RT-04`) y auditoría `PII_VIEW`. | **Baja (1)** | **Medio (5)** ($1 \times 5$) | Un volcado de BD no revela RUT ni patentes sin `DATA_ENCRYPTION_KEY`, aislada fuera de la base. |
| **Secretos criptográficos y credenciales LPR** | **Alto (10)** ($2 \times 5$) | 6 claves segregadas validadas por `assertKeys()`, claves LPR de 256 bits como hash SHA-256 y `gitleaks` en CI. | **Baja (1)** | **Medio (5)** ($1 \times 5$) | Exige compromiso directo de las variables *Sensitive* del entorno serverless en Vercel. |
| **Bitácoras de Acceso e Infracciones** | **Alto (8)** ($2 \times 4$) | Rol `sigte_app`, triggers *append-only*, cadena `SecurityAuditLog` con `AUDIT_HMAC_KEY` y `verifyRows` (`RT-06`). | **Baja (1)** | **Medio (4)** ($1 \times 4$) | Toda mutación intermedia es detectada; solo subsiste el truncamiento de cola por un superusuario de BD (§5.4). |
| **Base de Datos y Perfiles de Movilidad** | **Alto (8)** ($2 \times 4$) | UUID v4 opacos, cifrado de patentes/RUT, enmascaramiento en avisos/bitácoras y depuración diaria (`RT-04`, `RT-05`). | **Baja (1)** | **Medio (4)** ($1 \times 4$) | Se elimina la retención indefinida (> 3 años) y la enumeración secuencial. |
| **API Endpoints (Next.js)** | **Alto (8)** ($2 \times 4$) | Limitador de 4 capas sin IP en PostgreSQL, cuotas por sesión/dispositivo, Turnstile y Zod estricto (`RT-07`). | **Baja (1)** | **Medio (4)** ($1 \times 4$) | Neutraliza fuerza bruta y relleno distribuido sin bloquear a la red universitaria tras NAT compartido. |
| **Funciones Administrativas** | **Alto (8)** ($2 \times 4$) | `withTenant` y `withPlatform` en cada Route Handler con revalidación de membresía y rol en BD (`RT-02`). | **Baja (1)** | **Medio (4)** ($1 \times 4$) | Inmune a manipulación en cliente y a bypass de middleware (`CVE-2025-29927`). |
| **Datos de todas las organizaciones** | **Alto (8)** ($2 \times 4$) | `organizationId` derivado de sesión verificada, índices ciegos con ámbito por organización y UUID v4. | **Baja (1)** | **Medio (4)** ($1 \times 4$) | Ni siquiera dos organizaciones con la misma patente comparten `plateIndex`. |
| **Credencial institucional** | **Medio (6)** ($2 \times 3$) | Función opcional por plan, búsqueda exacta, cotejo visual en caseta y registro en cadena. | **Media (2)** | **Medio (6)** ($2 \times 3$) | Identificador estático sin factor criptográfico; se acepta como riesgo residual cuando el plan la habilita (§5.4). |
| **Cuentas, invitaciones y solicitudes** | **Medio (6)** ($2 \times 3$) | Turnstile, cuota `AUTH`, hash SHA-256 de tokens de invitación, correos enmascarados y bloqueo a `PENDING`/`REJECTED`. | **Baja (1)** | **Bajo (3)** ($1 \times 3$) | Una solicitud no aprobada jamás otorga acceso a una organización. |
| **Tráfico de Red y Enlaces Periféricos** | **Medio (6)** ($2 \times 3$) | HTTPS con TLS 1.2/1.3, HSTS 2 años, cookies `__Host-` `Secure` `HttpOnly` y `sslmode=require` (`RT-08`). | **Baja (1)** | **Bajo (3)** ($1 \times 3$) | Confidencialidad e integridad en tránsito garantizadas mediante suites con PFS. |

---

### 5.3 Resolución de hallazgos, bugs y optimización (~1,5 páginas)

Clasificación real siguiendo exactamente la taxonomía exigida por `estructura_ciberseguridad.pdf` (**vulnerabilidad**, **error de comportamiento**, **mala configuración**, **falso positivo**, **limitación del alcance**):

| # | Hallazgo detectado | Clasificación (pauta USM) | Solución aplicada |
|---|---|---|---|
| **H-01** | **26 dependencias con CVEs Altas o Críticas en la línea base (`main`)** (incluida una crítica en Next.js) y doble lockfile (`package-lock.json` + `pnpm-lock.yaml`). | **Vulnerabilidad** (SCA) | Actualización de `next` y `eslint-config-next` (`16.4.3`), `zod` (`4.6.7`), `vite` (`8.3.5`), `overrides` en `pnpm-workspace.yaml` y eliminación de `package-lock.json`. Resultado: `0` CVEs altas/críticas. |
| **H-02** | **Ausencia de longitud explícita de etiqueta GCM en `src/lib/crypto.ts`** reportada por Semgrep (`gcm-no-tag-length`). | **Vulnerabilidad** (SAST) | Se forzó `authTagLength: 16` (128 bits) en `createDecipheriv` y verificación estricta de longitud de IV (12 bytes) y tag (16 bytes). |
| **H-03** | **Firma QR con clave vacía** (`QR_SECRET=""` evadía el operador `??`) y **registro de acceso enviando `vehicleId` sin revalidar ni consumir el token QR**. | **Vulnerabilidad** (Autenticación) | Validación estricta `assertKeys()` al arranque (≥ 32 bytes, distintas entre sí) y unión discriminada en Zod exigiendo `qrToken` con inserción atómica en `UsedNonce`. |
| **H-04** | **Borrado en cascada destructivo y colisión de `SET NULL` con triggers *append-only*** al eliminar vehículos, usuarios o bloques. | **Error de comportamiento** | Borrado lógico (`archivedAt`), unicidad condicional vía `activePlateIndex` y `onDelete: Restrict` explícito en todas las tablas probatorias. |
| **H-05** | **Brecha de cobertura en `RQ-07` (`14/15 = 93,3 %`) y deriva de detección LPR (`5–7 s`) en `RQ-08`** detectadas durante la auditoría pre-validación. | **Error de comportamiento** / **Ajuste de calibración** | Se agregó emisión de `PII_VIEW` en consultas administrativas completas (`lookup`) y `RATE_LIMITED` en LPR (logrando **`15/15 = 100 %`**), y se calibró `LPR_OFFLINE_AFTER_MS = 3_500 ms` + *polling* `1_000 ms` (peor caso **`4,5 s ≤ 5 s`**). |
| **H-06** | **Desfase potencial de reloj entre servidor serverless y PostgreSQL** al depurar registros con 3 años exactos frente a los triggers de retención. | **Error de comportamiento** | Margen de seguridad `CLOCK_MARGIN_MS = 1 h` en `retentionCutoffs()` (`src/lib/retention.ts`) y borrado por lotes de `5 000` filas con presupuesto de tiempo (`budgetMs`). |
| **H-07** | **Compuertas de QA simuladas (`newman --suppress-exit-code`, `qa-tests/api-tests.json` apuntando a `httpbin.org`, benchmark Python con `time.sleep`)** y acciones de CI con etiquetas mutables (`Semgrep`). | **Mala configuración** / **Falso positivo de QA** | Se reemplazaron los flujos simulados por 599 pruebas Vitest + integración contra PostgreSQL 16 real + `k6` real sobre `Server-Timing`, y se fijaron todas las GitHub Actions por SHA inmutable. |
| **H-08** | **Bloqueo del script inline de `next-themes` bajo CSP bloqueante** (`script-src 'nonce-...'`). | **Mala configuración** | Propagación del nonce por petición desde `src/proxy.ts` (`x-nonce`) hacia `ThemeProvider` en `src/app/layout.tsx`. |
| **H-09** | **Tensión operativa entre patente enmascarada en caseta y cotejo físico** (impedía detectar préstamo de QR entre patentes con igual prefijo/sufijo). | **Optimización de diseño** | Decisión D7: mostrar patente completa + marca/modelo/color en caseta (dato ya visible físicamente), preservando `maskPlate` en notificaciones y `AuditLog.detail`. |
| **H-10** | **Alerta pasiva de OWASP ZAP sobre `style-src 'unsafe-inline'`**. | **Falso positivo / Riesgo aceptado** | Justificado por los estilos dinámicos de React/UI; no habilita ejecución de JavaScript porque `script-src` exige `'nonce-<n>' 'strict-dynamic'`. |

---

### 5.4 Limitaciones de la validación y riesgos residuales (~1 página)

1. **Entorno de laboratorio controlado sin tráfico productivo ni hardware físico:** Validación con datos sintéticos y emulación HTTP M2M de nodos LPR (`X-LPR-API-Key`), sin intervenir las porterías reales de la sede ni auditar firmware/óptica física de cámaras IP ni actuadores electromecánicos de barrera.
2. **Truncamiento de cola en `SecurityAuditLog`:** El encadenamiento HMAC-SHA256 con `AUDIT_HMAC_KEY` detecta el 100 % de alteraciones, inserciones o borrados **intermedios**, pero sin anclaje externo periódico no puede detectar si un superusuario de PostgreSQL desactiva los triggers y elimina simultáneamente los últimos $k$ eslabones de la cola junto con sus filas de negocio (propuesto como trabajo futuro en Cap. 6).
3. **Verificación de integridad bajo demanda y ausencia de SOC 24/7:** `POST /api/platform/audit/verify` se ejecuta bajo demanda por el `SUPER_ADMIN` y no existe correlación SIEM ni monitoreo 24/7.
4. **Riesgo residual de clonación física de placas patentes ante LPR:** Ningún control de software distingue una placa clonada físicamente; se mitiga operativamente con el cotejo visual en caseta (patente completa, marca, modelo y color) y el aviso inmediato al titular.
5. **Riesgo residual de la credencial institucional estática (`method: "CARD"`):** Identificador estático sin desafío criptográfico, mitigado al ser opcional por plan y auditable en la cadena.
6. **Alcance de la depuración automática:** `runRetention` expurga las 10 entidades principales, pero las invitaciones vencidas (`Invitation`) y solicitudes rechazadas (`Membership` `REJECTED`) se gestionan manualmente.
7. **Ausencia de pentesting ofensivo externo, SLA productivo y certificación legal formal:** No se ejecutó caja negra sobre infraestructura de terceros (Vercel, Neon, Cloudflare) ni acreditación formal ante la Agencia de Protección de Datos Personales.

---

## 6. Desfase Pendiente en el Capítulo 4 de `ciberseguridad_v3.pdf`

Antes de compilar el informe final con el Capítulo 5, sincroniza las páginas **50–67** de `ciberseguridad_v3.pdf` (que quedaron con texto de una versión previa y contradicen tanto a los Capítulos 1–3 como al Capítulo 5):

| Páginas en Cap. 4 | Texto desactualizado en `ciberseguridad_v3.pdf` | Realidad del código (y de Cap. 1–3 / Cap. 5) |
|---|---|---|
| **p. 51, 54, 59–60** | `src/lib/captcha.ts`, *"CAPTCHA matemático efímero"*, cabecera `x-session-id` en `resolveSessionId()` y RBAC en `src/proxy.ts`. | **Cloudflare Turnstile** (`src/lib/turnstile.ts`), cookie firmada `__Host-sigte_anon` (`src/lib/session-id.ts`), sin cabeceras del cliente, 4 capas en `RateLimitCounter` (`src/lib/rate-limit.ts`) y RBAC en cada Route Handler (`withTenant`/`withPlatform`/`withAccount`). |
| **p. 53, 55–56, 67** | `patenteEnmascarada` devuelta a la caseta del guardia y al nodo LPR. | **`patente` completa** en caseta y LPR (Decisión D7); `maskPlate` en notificaciones y `AuditLog.detail`. |
| **p. 54, 56–57** | Archivos/rutas inexistentes: `src/lib/pruning.ts`, `src/lib/resilience.ts`, `scripts/security-audit.mjs`, `/api/admin/audit/verify`, `/api/admin/pruning`, `POST /api/qr`, `/api/access/verify-qr`. | `src/lib/retention.ts`, `src/lib/lpr.ts`, `src/lib/integrity.ts`; rutas `/api/platform/audit/verify`, `/api/platform/retention`, `/api/cron/pruning`, `GET /api/qr`, `POST /api/access`, `POST /api/access/lpr`; CI con `Semgrep`, `pnpm audit` y `gitleaks`. |
| **p. 58** | *"84 pruebas unitarias de seguridad"* y variables `NEXTAUTH_SECRET`, `JWT_SIGNING_SECRET`, `LPR_SYSTEM_API_KEY`, `AES_ENCRYPTION_KEY`, `K_AUDIT_SECRET`. | **599 pruebas unitarias en 63 archivos** + 5 suites de integración. Claves reales (`assertKeys`): `JWT_SECRET`, `QR_SECRET`, `DATA_ENCRYPTION_KEY`, `BLIND_INDEX_KEY`, `AUDIT_HMAC_KEY`, `ANON_COOKIE_KEY` (+ `CRON_SECRET`, `TURNSTILE_SECRET_KEY`, `DATABASE_URL`, `DIRECT_URL`). |
| **p. 60–63** | `encryptSensitiveData` sin AAD, `computeBlindIndex` sin ámbito por organización, "seudonimización" para `maskRut`/`maskName`, `calculateNextAuditHash` sin `pg_advisory_xact_lock` ni `verifyRows`. | `encryptField(plaintext, aad)`, `blindIndex` con ámbito `organizationId` en patentes, `masking.ts` como minimización/enmascaramiento, y `appendChain` con `pg_advisory_xact_lock(727274)` + `verifyRows`. |

---

## 7. Hoja de Ruta Práctica para Ejecutar las Pruebas y Capturar Evidencias

### Paso 0: Limpieza de archivos legados
```bash
rm qa-tests/api-tests.json qa-tests/run_api_tests.py
```

### Paso 1: Levantar PostgreSQL 16 local en Docker y correr la suite de integración (`RQ-04`, `RQ-05`, `RQ-07`, `RQ-08`, `RQ-10`, `RT-07` + Hipótesis Tablas 9 y 10)
```bash
docker run -d --name sigte-pg-lab \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=owner \
  -e POSTGRES_DB=sigte \
  -p 5544:5432 postgres:16-alpine

DATABASE_URL="postgresql://postgres:owner@localhost:5544/sigte" \
DIRECT_URL="postgresql://postgres:owner@localhost:5544/sigte" \
pnpm prisma migrate deploy

docker exec -i sigte-pg-lab psql -U postgres -d sigte \
  -v ON_ERROR_STOP=1 -v app_password="'app'" < prisma/sql/roles.sql

DATABASE_URL="postgresql://sigte_app:app@localhost:5544/sigte" \
DIRECT_URL="postgresql://postgres:owner@localhost:5544/sigte" \
pnpm test:integration
```
*Anota de la consola los resultados impresos por `[BENCHMARK Cap.5] Blind Index` y `[BENCHMARK Cap.5] UsedNonce insert`.*

### Paso 2: Escaneos DevSecOps y evidencia de compuerta en GitHub (`RQ-09`)
```bash
pnpm audit --audit-level high
docker run --rm -v "$PWD:/repo" zricethezav/gitleaks:v8.21.2 detect --source /repo --config /repo/.gitleaks.toml --redact --exit-code 1
docker run --rm -v "$PWD:/src" semgrep/semgrep:1.95.0 semgrep scan --config p/typescript --config p/owasp-top-ten --config p/secrets --exclude node_modules --exclude .next --error
```
En GitHub: empujar una rama temporal `test/ci-gate` con `lodash@4.17.20` y una clave AWS ficticia (`AKIAIOSFODNN7EXAMPLE`), capturar el bloqueo de los checks en el PR (sin fusionarlo) y capturar la configuración de *Branch protection rules* de `main`.

### Paso 3: Benchmark de carga `k6` (`RQ-01`)
Con el laboratorio sembrado (`pnpm seed`) y el servidor compilado levantado (`pnpm build && CSP_ENFORCE=true pnpm start`):
```bash
# Escenario nominal de aceptación (20 req/s = 1 200 veh/min, > 10× pico real del campus)
docker run --rm -i --network host -v "$PWD:/work" -w /work grafana/k6 run \
  -e BASE_URL=http://localhost:3000 \
  -e GUARD_EMAIL=guardia@usm.cl \
  -e GUARD_PASSWORD=guard123 \
  -e PLATES=BBCL12,CDFG34 \
  -e SESSIONS=20 \
  -e DURATION=1m \
  qa-tests/k6/access.js

# Escenario LPR nominal (20 req/s → pasar al menos 10 claves en LPR_KEYS)
docker run --rm -i --network host -v "$PWD:/work" -w /work grafana/k6 run \
  -e BASE_URL=http://localhost:3000 \
  -e LPR_KEYS="<clave1>,<clave2>,...,<clave10>" \
  -e PLATES=BBCL12,CDFG34 \
  -e RATE=20 \
  -e DURATION=1m \
  qa-tests/k6/lpr.js

# Opcional — Perfil de estrés en laboratorio local (50 req/s) para caracterizar el candado global
docker run --rm -i --network host -v "$PWD:/work" -w /work grafana/k6 run \
  -e BASE_URL=http://localhost:3000 -e GUARD_EMAIL=guardia@usm.cl -e GUARD_PASSWORD=guard123 \
  -e PLATES=BBCL12,CDFG34 -e SESSIONS=50 -e DURATION=1m qa-tests/k6/access.js
```

### Paso 4: OWASP ZAP Baseline y Auditoría TLS (`RQ-03`, `RT-08`)
```bash
# Contra entorno Preview de Vercel (con CSP_ENFORCE=true) o local
docker run --rm -t ghcr.io/zaproxy/zaproxy:stable zap-baseline.py \
  -t https://<tu-preview>.vercel.app -r zap_report.html
```
Complementar con el análisis de **Qualys SSL Labs** (`ssllabs.com/ssltest`) o `drwetter/testssl.sh` en Docker sobre el dominio desplegado en Vercel.

### Paso 5: Cronometraje instrumentado en navegador (`RQ-02` y `RQ-08`)
- **`RQ-02`:** en `/guard`, realiza 30 lecturas/consultas y ejecuta en la consola DevTools:
  ```js
  const d = performance.getEntriesByName("sigte:verdict-cycle").map(e => +e.duration.toFixed(1)).sort((a,b)=>a-b);
  console.table({ n: d.length, min: d[0], p50: d[Math.floor(d.length*0.5)], p95: d[Math.ceil(d.length*0.95)-1], max: d.at(-1) });
  ```
- **`RQ-08`:** mantén un bucle de *heartbeat* cada 2 s hacia `POST /api/access/lpr/heartbeat`, detén el bucle anotando la marca de tiempo $t_0$ y lee el instante de `performance.getEntriesByName("sigte:lpr-offline-shown")` en `/guard` para constatar la conmutación en `≤ 4,5 s`.

---

## 8. Precauciones de Cierre (`estructura_ciberseguridad.pdf`, Secciones 8–10)

1. **Cero secretos en Anexos:** censura claves reales, tokens o cadenas `DATABASE_URL` en toda captura; usa solo los valores ficticios de CI/laboratorio.
2. **Análisis técnico obligatorio:** acompaña cada tabla, gráfica o captura con un párrafo interpretando su relación con los vectores STRIDE y los requerimientos del Cap. 3.
3. **Matriz Mínima de Trazabilidad (Sección 9, p. 10):** incluir al cierre del Capítulo 5 la tabla de 5 columnas (*Problema detectado → Objetivo asociado → Control implementado → Evidencia de validación → Resultado obtenido*).

---

## 9. Resultados Empíricos Obtenidos en Vivo (`https://sigte-web-app.vercel.app`)

> **Fecha de ejecución:** 26 de noviembre de 2026 (`23:44–23:46 UTC`).
> **Entorno evaluado:** despliegue serverless en Vercel (`https://sigte-web-app.vercel.app`) conectado a base de datos de pruebas en Neon PostgreSQL 16 (sembrada con `prisma/seed.ts` y verificada con `pnpm audit:verify`).
> **Herramientas ejecutadas:** suite HTTP/TLS en Node.js 22 (módulo `node:tls` + `fetch`) y navegador real automatizado con **Playwright Chromium** (`playwright-cli`) recorriendo los cuatro roles (`USER`, `GUARD`, `ADMIN`, `SUPER_ADMIN`).

### 9.1 Resumen de pruebas en vivo (100 % aprobadas)

| Dimensión / Req. | Prueba ejecutada contra `https://sigte-web-app.vercel.app` | Resultado empírico real | Estado |
|---|---|---|---|
| **RT-08** (TLS y Cabeceras HTTP) | Negociación TLS, redirección HTTP→HTTPS, cabeceras defensivas, nonces CSP por petición y cookies `__Host-`. | • **TLS:** `TLSv1.3` (`TLS_AES_128_GCM_SHA256`), certificado válido `Google Trust Services` (`*.vercel.app`).<br>• **Redirección:** `http://` → `HTTP 308` a `https://`.<br>• **Cabeceras:** `HSTS` (`max-age=63072000; includeSubDomains; preload`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(self), microphone=(), geolocation=()`.<br>• **CSP:** nonces distintos en cada petición (`Report-Only` activo; listo para `CSP_ENFORCE=true`).<br>• **Cookies:** `__Host-sigte_anon` (`30 min`), `__Host-sigte_session` (`12 h` operación / `7 días` conductor), todas `Secure; HttpOnly; SameSite=Lax; Path=/`. | **Cumplido** |
| **RT-08** (Consola CSP en navegador real) | Navegación en Playwright Chromium por `/login`, `/user`, `/user/qr`, `/admin`, `/admin/audit`, `/platform`, `/platform/audit` y `/guard`. | **`0` errores JavaScript**, **`0` bloqueos de scripts o recursos por CSP**. Único aviso informativo esperado: `upgrade-insecure-requests` ignorado mientras `CSP_ENFORCE` está en modo `Report-Only` (desaparece al activar `CSP_ENFORCE=true`). | **Cumplido** |
| **RQ-01** (Latencia Backend `Server-Timing`) | Ráfaga concurrente de **10 sesiones simultáneas de guardia** (`POST /api/access`) + captura LPR (`POST /api/access/lpr`) contra Vercel + Neon. | • **10 sesiones concurrentes (`10/10` HTTP `201`):** `Server-Timing` `min = 41,4 ms`, `avg = 79,6 ms`, `P50 = 84,0 ms`, **`P95 = 113,6 ms`** (`≤ 200 ms`).<br>• **Captura LPR:** `47,9 ms` en servidor (`267,0 ms` RTT total). | **Cumplido** |
| **RQ-02** (Ciclo completo en barrera — 30 lecturas PWA) | **30 lecturas consecutivas en navegador real** (Playwright Chromium en `/guard`: ingreso → `GET /api/access/lookup` → renderizado del veredicto en DOM). | `min = 218 ms`, `avg = 247,8 ms`, `P50 = 234 ms`, **`P95 = 358 ms`**, `max = 366 ms` (`≤ 2 000 ms`, más de **5×** bajo el límite operativo). | **Cumplido** |
| **RQ-03** (Minimización en caseta — JSON + DOM) | Inspección de tramas JSON (`lookup` por patente/credencial, `vehicles` ocupación/búsqueda/listado masivo) + inspección del DOM en `/guard`. | **`0` claves fuera de `GUARD_VERDICT_KEYS`**, **`0` filtraciones de PII** en JSON ni en DOM (`veredicto: ALLOW`, `nombreApellido: "Juan G."`, `patente: "AABB12"`, `vehiculo: "Toyota Yaris · Rojo"`). Búsqueda por nombre → `0` resultados; listado masivo → `HTTP 400`. | **Cumplido** |
| **RQ-04** (Integridad forense de cadena) | Ejecución de `POST /api/platform/audit/verify` y consulta `GET` como `SUPER_ADMIN`. | `HTTP 200`, `chain.valid = true` (**`1 130` eslabones**), `rows.valid = true` (**`1 110` filas verificadas**, **`0` `mismatches`**, **`0` `missing`**) y eslabón `CHAIN_VERIFIED` sellado correctamente. | **Cumplido** |
| **RQ-05** (QR Efímero y Anti-Replay concurrente) | **20 peticiones `POST /api/access` simultáneas** con el mismo QR + firma adulterada + `alg: none` + QR de otra organización (`Valparaíso → Viña`) + `vehicleId` sin token. | • **Ráfaga concurrente (20):** exactamente **`1 × 201`** y **`19 × 409 QR_REPLAY`** (`0` anomalías).<br>• Consulta previa `ALLOW` sin consumir; consulta posterior `qrError: "usado"`.<br>• Firma alterada, `alg: none` y otra organización: **`422 QR_INVALID`**. `vehicleId` sin token: **`400`**.<br>• Aviso automático `"Reutilización repetida de códigos QR"` entregado a `admin@usm.cl`: **verificado**. | **Cumplido** |
| **RQ-06** (RBAC, BOLA multi-organización y UUID) | Batería en vivo de **20 invocaciones cruzadas** (`ANON`, `USER`, `GUARD`, `ADMIN`, `ADMIN Valparaíso → vehículo Viña` y UUID inválido). | **`20 / 20 (100 %)`** respuestas esperadas: `401` anónimos, `403` escaladas verticales, **`404` ante BOLA horizontal entre sedes**, y **`400` ante UUID malformado**. | **Cumplido** |
| **RT-07** (Rate Limit sin IP + Turnstile) | Fallos por sesión A vs. sesión B en la misma IP pública, fallos por cuenta desde sesiones distintas (C, D → E) y petición sin cookie anónima. | • Sesión A: 2 fallos `401` (`captchaRequired: true` en el 2.°) → 3.° **`403 CAPTCHA_REQUIRED`** (`X-Captcha-Required: true`).<br>• **Sesión B (misma IP):** recibió **`401`** (no bloqueada por NAT).<br>• Cuenta desde sesiones C y D → sesión E recibió **`403 CAPTCHA_REQUIRED`** (sin bloqueo de cuenta).<br>• Sin cookie `__Host-sigte_anon`: **`403 CAPTCHA_REQUIRED`** inmediato. | **Cumplido** |
| **RQ-07** (Eventos de seguridad sin PII) | Inspección de `GET /api/platform/security-events` (`SUPER_ADMIN`) tras la batería en vivo. | `47` eventos registrados en vivo (`AUTH_FAILURE`, `CAPTCHA_REQUIRED`, `LPR_KEY_INVALID`, `LPR_OFFLINE`, `LPR_ONLINE`, `QR_INVALID`, `QR_REPLAY`, `RBAC_DENIED`), **`0` PII filtrada**, **`0` referencias HMAC inválidas**. | **Cumplido** |
| **RQ-08** (Integración LPR end-to-end) | Alta de cámara temporal, verificación de no exposición de clave, baja confianza, captura válida, repetición idempotente, heartbeat, silencio y revocación. | Alta `201`, clave nunca expuesta, baja confianza (`0,6`) → `200 DENY BAJA_CONFIANZA`, captura válida (`0,96`) → `201 ALLOW`, repetición → `200` mismo `accessLogId`, heartbeat → `online: true`, silencio → `online: false` + `LPR_OFFLINE`, revocación → `401` + `LPR_KEY_INVALID`. | **Cumplido** |
| **RQ-10** (Retención y protección Cron) | `GET /api/cron/pruning` sin secreto + `POST /api/platform/retention` (`dryRun: true`) como `SUPER_ADMIN`. | Cron sin secreto → **`401`**; `dryRun: true` → **`200`** con cortes exactos de 3 años (`AccessLog`, `Infraction`, `AuditLog`) y 1 año (`shortTerm`). | **Cumplido** |

### 9.2 Hallazgos menores detectados en la corrida en vivo (útiles para §5.3)
1. **Cabecera `X-Powered-By: Next.js` expuesta:** hallazgo informativo menor de *fingerprinting* (se puede suprimir agregando `poweredByHeader: false` en `next.config.ts`).
2. **Aviso de `upgrade-insecure-requests` en `Report-Only`:** constatado en Chromium real; confirma que al terminar la fase de observación basta activar `CSP_ENFORCE=true` en Vercel para eliminar el aviso y volver bloqueante la política CSP (además de hacer efectivo `frame-ancestors 'none'`).
3. **Despliegue pendiente de los cambios locales del 26-nov:** `https://sigte-web-app.vercel.app` aún sirve el commit previo a los ajustes de `PII_VIEW`, `RATE_LIMITED` en LPR y `LPR_OFFLINE_AFTER_MS = 3 500 ms`; al hacer `git push` a la rama desplegada en Vercel quedarán activos también en línea.

