# Guía de Presentación de Avance — S.I.G.T.E. (Ciberseguridad y Protección de Datos)

> **Propósito del avance (`docs/avance.md`):** Presentar los controles integrados y la evaluación realizada dentro del alcance acordado; analizar los resultados frente a los requisitos y criterios de seguridad; verificar las correcciones efectuadas; explicar los riesgos que permanecen, las limitaciones y los pendientes para finalizar el trabajo — incluyendo la evolución desde `ciberseguridad_v2.pdf` a `ciberseguridad_v3.pdf` y los cambios reales del código (aún pendientes de reflejar en el Capítulo 4).
> **Formato:** 12 slides visuales y concisas (pensadas para acompañar con tus capturas y explicar los detalles oralmente), seguidas de una **Guía de Estudio completa dividida por cada slide** con conceptos técnicos y preguntas difíciles probables del profesor/comisión.

---

# PARTE 1: GUION DE SLIDES (TEXTO RESUMIDO PARA DIAPOSITIVAS)

---

## Slide 1 — Portada
**Título:** Marco de Ciberseguridad y Protección de Datos para S.I.G.T.E.
**Subtítulo:** Avance de Implementación, Validación Experimental y Resultados
- Estudiante: Ismael Abdón Galindo Acuña
- Profesor Guía: Ricardo Cahe
- Departamento de Electrotecnia e Informática — UTFSM (Sede Viña del Mar)

---

## Slide 2 — Alcance y Evolución del Documento (`v2 → v3`)
**Título:** Evolución del Marco: de `v2` a `v3` (Capítulos 1 a 3)
**En pantalla (bullets cortos):**
- **Saneamiento de alcance real:** se retiraron elementos no implementados (*personas de confianza*, *foto de infracciones*, *Server Actions*, *georreferencia*, *cédula*, *SSO Microsoft*, *CSIRT/Ley 21.663*).
- **Rigor técnico y legal (Ley N.° 21.719):**
  - Distinción entre **seudonimización** (AES-256-GCM + índice ciego), **UUID opacos** y **enmascaramiento**.
  - Uso preciso de «dato personal» vs. «dato sensible» e «infracción interna» vs. «multa».
- **Cobertura completa de estándares:** se sumaron **OWASP API3 y API8**, funciones **Responder y Recuperar** (NIST CSF 2.0) y escala formal de **Riesgo Residual (1–15)**.
- **Integración multi-organización:** incorporación al marco de cuenta única (`withAccount`), solicitudes/invitaciones y **patente completa en caseta (D7)**.

> **Captura sugerida:** Tabla resumen corta `Antes (v2) → Ahora (v3)` o mini diagrama de arquitectura real (`Vercel + Neon + Turnstile + Resend + LPR`).

---

## Slide 3 — Evolución Real en el Código (vs. Capítulo 4 Preliminar)
**Título:** Qué Cambió en el Código (Brecha pendiente en Capítulo 4)
**En pantalla (tabla comparativa visual):**

| Dimensión | Cap. 4 preliminar (`rama ismael`) | Código actual (`feat/seguridad`) |
|---|---|---|
| **Rate limit / CAPTCHA** | En memoria, `x-session-id`, CAPTCHA matemático | **PostgreSQL (4 capas sin IP)**, `__Host-sigte_anon`, **Cloudflare Turnstile** |
| **Autorización (RBAC)** | En `src/proxy.ts` | En **cada Route Handler** (`withTenant`/`withPlatform`/`withAccount`) + revalidación BD |
| **Caseta (Guardia)** | `patenteEnmascarada` | **`patente` completa** + marca/modelo/color (D7); máscara solo en avisos/bitácora |
| **Cifrado en reposo** | AES sin AAD; índice ciego global | **AES-256-GCM (tag 16 B + AAD)** + índice ciego **por organización** |
| **Auditoría y retención** | Rutas `/api/admin/*`, borrado en cascada | `/api/platform/*` + **Vercel Cron**, borrado lógico, `sigte_app` + triggers *append-only* |
| **Pruebas y CI/CD** | 84 tests + `security-audit.mjs` | **599 unitarias + 22 integración PG real** + `Semgrep`, `pnpm audit`, `gitleaks` |

> **Captura sugerida:** Estructura real de carpetas (`src/lib/` + `.github/workflows/ci.yml`).

---

## Slide 4 — Controles Integrados I: Identidad, QR Anti-Replay y RBAC
**Título:** Autenticación Efímera (`RT-01`) y Autorización Granular (`RT-02`)
**En pantalla:**
- **QR de un solo uso (`src/lib/qr.ts`):** JWT HS256 (`TTL ≤ 5 min`), `iss`/`aud`/`typ` estrictos, ligado a vehículo (`sub`), organización (`org`) y emisor (`uid`).
- **Anti-Replay atómico:** `jti` (UUID v4) insertado en `UsedNonce (@unique)` dentro de la misma transacción del acceso → `409 QR_REPLAY` + alerta a `ADMIN` al 5.° intento en 5 min.
- **Sesiones endurecidas (`jose`):** cookies `__Host-sigte_session` (`HttpOnly`, `Secure`, `SameSite=Lax`), TTL diferenciado (`12 h` operación / `7 días` conductor).
- **RBAC sin confiar en middleware (`CVE-2025-29927`):** revalidación de rol, membresía activa y `organizationId` en BD en cada Route Handler; parámetros no UUID rechazados con `400`.

> **Captura sugerida:** Captura del QR dinámico en `/user/qr` + esquema de rechazo `409 QR_REPLAY` / `403` RBAC.

---

## Slide 5 — Controles Integrados II: Privacidad por Diseño y Ciclo de Vida
**Título:** Minimización (`RT-03`), Seudonimización (`RT-04`) y Retención (`RT-05`)
**En pantalla:**
- **Minimización en caseta (Focus Mode):** la PWA del guardia recibe solo `GuardVerdict` (veredicto, `Nombre I.`, patente, marca/modelo/color, bloque y `vehicleRef`). **0 %** RUT, correo, credencial, carrera o infracciones.
- **Cifrado de columna + Búsqueda ciega:** patentes y RUT cifrados con **AES-256-GCM + AAD** (claves fuera de BD); búsqueda exacta `O(1)` vía índice ciego HMAC-SHA256 con ámbito por organización.
- **Identificadores opacos:** migración completa a **UUID v4** (`@db.Uuid`) en todos los modelos (mitiga enumeración OWASP API1).
- **Depuración automática (`Vercel Cron` diario, `CRON_SECRET`):** `3 años` (accesos, infracciones cerradas, `AuditLog`, archivados) · `1 año` (eventos de seguridad, notificaciones) · al vencer (nonces, contadores, tokens reset).

> **Captura sugerida:** Pantalla `/guard` mostrando el veredicto minimizado (`ALLOW`, `Juan G.`, `AABB12`, `Toyota Yaris · Rojo`) + volcado cifrado en BD.

---

## Slide 6 — Controles Integrados III: Integridad Forense, Rate Limit y LPR
**Título:** Bitácoras Inmutables (`RT-06`), Rate Limit sin IP (`RT-07`) y LPR (`RQ-08`)
**En pantalla:**
- **Cadena forense (`SecurityAuditLog`):** $H_n = \text{HMAC-SHA256}_{K_{\text{audit}}}(D_n \parallel H_{n-1})$ con candado `pg_advisory_xact_lock`, *digests* de filas (`verifyRows`), borrado lógico, triggers *append-only* y rol restringido `sigte_app`.
- **Limitación en 4 capas SIN IP (NAT universitario):**
  1. Sesión firmada (`__Host-sigte_anon`) → Turnstile al 2.° fallo.
  2. Cuenta entre sesiones → Turnstile al 2.° fallo (**sin bloqueo de cuenta**).
  3. Umbral global adaptativo (`30 fallos / 60 s`).
  4. Cuotas por sesión/dispositivo (`AUTH 10`, `QR 10`, `ACCESS 60`, `LPR 120 /min`).
- **Nodos LPR resilientes:** clave de 256 bits por cámara guardada como hash SHA-256; umbral de confianza `≥ 0,85`; sin *heartbeat* > `3,5 s` (+ *polling* `1 s`) → conmutación automática a QR/credencial en **`≤ 4,5 s`**.

> **Captura sugerida:** Panel `/platform/audit` mostrando la cadena verificada (`CHAIN_VERIFIED`) + pestaña de `SecurityEvent`.

---

## Slide 7 — Controles Integrados IV: Hardening HTTP/TLS y DevSecOps
**Título:** Seguridad en Tránsito (`RT-08`) y Compuertas CI/CD (`RT-09`)
**En pantalla:**
- **Gestión de secretos:** **6 claves independientes** de 256 bits (`JWT`, `QR`, `DATA_ENCRYPTION`, `BLIND_INDEX`, `AUDIT_HMAC`, `ANON_COOKIE`) validadas al arranque por `assertKeys()` + `assertDatabaseTls()` (`sslmode=require`).
- **Cabeceras y TLS:** `TLSv1.3` (`TLS_AES_128_GCM_SHA256`), redirección HTTP→HTTPS (`308`), HSTS `2 años + preload`, `X-Frame-Options: DENY`, `nosniff`, `Permissions-Policy` y **CSP con nonce por petición**.
- **Pipeline obligatorio en GitHub Actions (`.github/workflows/ci.yml`):**
  - `test` (`tsc`, `eslint`, `599` unitarias, `build`)
  - `integration` (`22` pruebas en `postgres:16-alpine` con `roles.sql`)
  - `sast` (`Semgrep 1.95.0`) · `sca` (`pnpm audit --audit-level high`) · `secrets` (`gitleaks v8.21.2`)
  - Protección de rama `main` + Dependabot.

> **Captura sugerida:** Tus capturas de **GitHub Branch Protection Rules**, ejecución de **GitHub Actions** (incluyendo el bloqueo en `test/ci-gate`) y **Qualys SSL Labs** (si ya la tomaste).

---

## Slide 8 — Resultados de Seguridad Frente a Requisitos (`RQ-03`..`RQ-10`)
**Título:** Evaluación Experimental: Cumplimiento de Controles
**En pantalla (tabla de impacto directo):**

| Req. | Qué se validó (Código + Vivo + Docker) | Resultado medido | Estado |
|---|---|---|---|
| **RQ-03** | Minimización en caseta (`guard-allowlist` + DOM + ZAP) | **`0 %` PII filtrada** · ZAP: **`FAIL: 0` / `PASS: 61`** | Cumplido |
| **RQ-04** | Integridad de bitácoras (`sigte_app` + sabotaje propietario) | **`1 130/1 130`** válidos en vivo · **`100 %`** detección de ruptura | Cumplido |
| **RQ-05** | Anti-Replay QR (20 envíos concurrentes en vivo + manipulados) | **`1 × 201` y `19 × 409`** · `100 %` `422` inválidos · alerta `ADMIN` | Cumplido |
| **RQ-06** | RBAC + BOLA multi-organización (`ORG_A` vs `ORG_B`) | **`140/140`** matriz + **`20/20`** en vivo (`401`/`403`/`404`/`400`) | Cumplido |
| **RQ-07** | Cobertura `SecurityEvent` sin PII | **`15/15 (100 % ≥ 95 %)`** · `0` PII ni IP en claro (`47` eventos en vivo) | Cumplido |
| **RQ-08** | LPR extremo a extremo + conmutación | Ciclo completo aprobado · conmutación **`≤ 4,5 s`** (`< 5 s`) | Cumplido |
| **RQ-09** | DevSecOps (`Semgrep`, `gitleaks`, `pnpm audit`) | **`0`** hallazgos SAST · **`0`** secretos (`65` commits) · `26 → 0` CVEs base | Cumplido |
| **RQ-10** | Privacidad en reposo y retención (`retention.int.test.ts`) | **`0`** patentes/RUT en claro en todas las tablas · expurgo exacto | Cumplido |

> **Captura sugerida:** Salida de `pnpm test` (`599/599`) / `pnpm test:integration` (`22/22`) y resumen de **OWASP ZAP Baseline**.

---

## Slide 9 — Resultados de Rendimiento y Confirmación de Hipótesis (`RQ-01`, `RQ-02`)
**Título:** Latencia Operativa: Seguridad sin Degradar la Portería
**En pantalla (números grandes / tarjetas):**
- **Backend bajo carga (`k6` — 20 sesiones simultáneas, `520` reqs en Vercel + Neon):**
  - **`P95 = 82,94 ms`** (`avg = 44,55 ms`) vs. meta **`≤ 200 ms`** (`RQ-01`)
  - **`0,00 %` errores** (`500/500` checks OK) · LPR: **`47,9 ms`**
- **Ciclo completo en PWA Guardia (`Playwright Chromium`, 30 lecturas reales en `/guard`):**
  - **`P95 = 358 ms`** (`máx = 366 ms`) vs. meta **`≤ 2 000 ms`** (`RQ-02` — **5,5× bajo umbral**)
- **Hipótesis de diseño confirmadas (PostgreSQL 16 local, 50 iteraciones):**
  - **Índice ciego (`plateWhere`):** **`P95 = 1,99 ms`** (meta `≤ 15 ms` — **7,5× mejor**)
  - **Inserción `UsedNonce`:** **`P95 = 1,64 ms`** (meta `≤ 5 ms` — **3× mejor**)

> **Captura sugerida:** Resumen de terminal de **Grafana `k6`** (`p(95)=82.94ms`, `0.00% failed`).

---

## Slide 10 — Hallazgos Detectados y Correcciones Efectuadas
**Título:** Verificación de Correcciones y Hallazgos de Validación
**En pantalla (agrupados por tipo según pauta USM):**
- **Vulnerabilidades corregidas:**
  - `26 → 0` CVEs altas/críticas en `main` (+ detección proactiva al 26-nov de nueva CVE transitiva `effect <= 3.22.0` en Prisma CLI por `pnpm audit`).
  - `gcm-no-tag-length` (Semgrep) → exigido tag GCM completo de `16` bytes.
  - Clave QR vacía (`??`) y falta de consumo de `jti` al registrar acceso → `assertKeys()` + Zod estricto.
- **Errores de comportamiento y calibración resueltos:**
  - Borrado en cascada vs. triggers *append-only* → borrado lógico + `Restrict` + margen reloj `1 h`.
  - Cobertura `RQ-07` pasó de `14/15 (93,3 %)` → **`15/15 (100 %)`** (emisión de `PII_VIEW` y `RATE_LIMITED` en LPR).
  - Ventana LPR recalibrada de `5+2 s` → **`3,5+1 s (≤ 4,5 s)`**; cookie jar corregido en `k6/access.js`.
- **Malas configuraciones y falsos positivos saneados:**
  - Eliminación de QA simulado (`newman --suppress-exit-code`, `httpbin.org`, `time.sleep`).
  - Nonce CSP propagado a `next-themes`; `0` bloqueos en Playwright (listo para `CSP_ENFORCE=true`); identificado `X-Powered-By: Next.js` (`poweredByHeader: false`).

> **Captura sugerida:** Captura del antes/después de `pnpm audit` o de la detección en CI (`Semgrep` / `test/ci-gate`).

---

## Slide 11 — Riesgos Residuales y Limitaciones de la Validación
**Título:** Riesgos que Permanecen y Fronteras del Alcance
**En pantalla (2 columnas limpias):**
- **Reducción de riesgo (Tabla 8):**
  - **De `2 Críticos + 6 Altos` → `0 Críticos y 0 Altos`** (todos reducidos a **Medio** o **Bajo**).
- **Riesgos residuales declarados:**
  1. **Truncamiento de cola en `SecurityAuditLog`:** un propietario de BD que desactive triggers podría borrar los últimos $k$ eslabones (sin anclaje externo).
  2. **Clonación física de patentes ante LPR:** mitigada operativamente por cotejo visual del guardia + aviso al dueño.
  3. **Credencial institucional estática (`CARD`):** opcional por plan, sin factor criptográfico dinámico.
  4. **Préstamo voluntario de QR vigente:** requiere cotejo físico del vehículo.
- **Limitaciones de la validación:**
  - Entorno de laboratorio/pruebas con datos sintéticos (sin tráfico productivo real ni hardware físico de cámaras/barreras).
  - Verificación de cadena bajo demanda (sin SOC/SIEM 24/7), sin pentesting ofensivo externo ni certificación formal de la Agencia de Protección de Datos.
  - Invitaciones vencidas y solicitudes `REJECTED` fuera de la rutina automática de depuración.

> **Captura sugerida:** Mini tabla comparativa `Riesgo Inicial vs. Riesgo Residual` (verde/amarillo, sin rojos).

---

## Slide 12 — Pendientes para Finalizar la Tesina y Trabajo Futuro
**Título:** Pendientes de Cierre del Trabajo
**En pantalla:**
- **Cierre técnico menor (1–2 días):**
  - Subir (`git push`) últimos ajustes de validación (`PII_VIEW`, `LPR 3,5 s`, `k6`, `poweredByHeader: false`, override de `effect >= 3.22.1`) y activar `CSP_ENFORCE=true` en Vercel.
  - Eliminar los dos archivos legados de QA (`qa-tests/api-tests.json` y `run_api_tests.py`).
- **Cierre documental de la tesina (`ciberseguridad_v3.pdf` → versión final):**
  - Actualizar **Capítulo 4 (pp. 50–67)** para alinearlo 100 % con el código real (Turnstile, rutas `/api/platform/*`, patente completa, 6 claves, `599` tests) y rehacer **Figura 1** (arquitectura real).
  - Incorporar **Capítulo 5** completo (ya redactado en `docs/resultados.md`), **Capítulo 6 (Conclusiones y Trabajo Futuro)**, **Resumen**, **Referencias IEEE** y **Anexos** (capturas sin secretos).
- **Trabajo futuro (Capítulo 6):** anclaje criptográfico externo diario de la cadena, partición multi-tenant de la cadena si escala el volumen, KMS dedicado, SSO institucional, SIEM/monitoreo 24/7 y MFA para administradores.

---
---

# PARTE 2: QUÉ DEBES ESTUDIAR PARA TU PRESENTACIÓN (POR SLIDE)

Usa esta guía para preparar tu discurso y defender con solvencia cualquier pregunta técnica del profesor guía o la comisión.

---

### Estudio Slide 1 y Slide 2 — Contexto, Alcance y Evolución `v2 → v3`
**Qué explicar oralmente:**
- Por qué S.I.G.T.E. introduce un problema de ciberseguridad y privacidad: al pasar de papel/Excel a validación multimodal digital (LPR + QR + credencial), centraliza **patentes + RUT + marcas temporales por acceso y bloque**, permitiendo construir perfiles de movilidad y permanencia regulados por la **Ley N.° 21.719** (que reforma la Ley 19.628 y entra en vigor el **1 de diciembre de 2026**).
- Cómo maduró el documento de `v2` a `v3`: se alineó la documentación con la realidad verificable del sistema para no afirmar controles inexistentes ni sobreprometer (ejemplo: quitar «georreferenciadas», «Server Actions», «personas de confianza» y «CSIRT Nacional»).

**Conceptos que debes dominar:**
- **Dato personal vs. dato sensible (Ley N.° 21.719):** el RUT y la patente son *datos personales*, no *datos sensibles* (que son salud, biometría, origen étnico, etc.), pero su correlación temporal exige salvaguardas reforzadas por el riesgo de perfilamiento.
- **Seudonimización vs. UUID opacos vs. Enmascaramiento:**
  - *Seudonimización* (RGPD art. 4.5 / Ley 21.719): impide atribuir el dato a un titular sin información adicional custodiada por separado → en S.I.G.T.E. es **AES-256-GCM + índice ciego con claves fuera de la BD**.
  - *UUID v4*: impide enumerar registros secuenciales (OWASP API1), pero por sí solo no seudonimiza porque la tabla `User` mantiene el vínculo en la misma BD.
  - *Enmascaramiento* (`12.***.***-9`, `AA**12`, `Juan G.`): es **minimización en vistas/avisos**, no seudonimización.
- **OWASP API Security Top 10 (2023) aplicados:** API1 (BOLA), API2 (Autenticación rota), **API3 (BOPLA — propiedad de objeto, mitigado en caseta)**, API4 (Consumo irrestricto), API5 (BFLA) y **API8 (Configuración incorrecta — cabeceras)**.
- **NIST CSF 2.0 (6 funciones):** Gobernar (políticas/retención), Identificar (STRIDE/PIA), Proteger (cripto/RBAC/hardening), Detectar (cadena y `SecurityEvent`), Responder (severidades + alerta automática tras 5 `QR_REPLAY`), Recuperar (conmutación LPR→QR; respaldo BD delegado a Neon).

**Preguntas probables:**
- *¿Por qué sacaron el CSIRT Nacional de la Tabla 7?* → Porque corresponde a la Ley N.° 21.663 (Ley Marco de Ciberseguridad), que está fuera del alcance normativo de este trabajo; aquí el marco legal es exclusivamente la Ley N.° 21.719 y la futura Agencia de Protección de Datos Personales.

---

### Estudio Slide 3 — Evolución del Código (Cap. 4 antiguo vs. Implementación real)
**Qué explicar oralmente:**
- Explica con total transparencia que durante el desarrollo el sistema evolucionó desde un prototipo monoorganización (`rama ismael`, que quedó reflejado en el borrador del Cap. 4) hacia la arquitectura real multi-organización en `feat/seguridad` integrada con `main`.
- Destaca por qué **cada cambio del código mejoró la seguridad**: quitar `x-session-id` cerró un vector de *Spoofing*, reemplazar el CAPTCHA aritmético por Cloudflare Turnstile evitó bots triviales, pasar el estado a PostgreSQL lo hizo compatible con serverless (Vercel), y sacar el RBAC de `proxy.ts` mitigó el *bypass* de middleware `CVE-2025-29927`.

**Conceptos que debes dominar:**
- **Por qué no sirve el estado en memoria en Vercel (Serverless):** cada invocación puede ejecutarse en una instancia efímera distinta; guardar nonces, contadores de rate limit o estado LPR en un `Map` en memoria fallaría entre instancias. Por eso `UsedNonce`, `RateLimitCounter` y `LprDevice.lastSeenAt` viven en **PostgreSQL**.
- **Por qué la caseta muestra la patente completa (Decisión D7):** enmascarar `AA**12` en la pantalla del guardia no agrega privacidad (el guardia ya tiene la placa física frente a sus ojos), pero sí debilitaba el control porque impedía detectar un QR prestado entre dos autos con igual prefijo/sufijo. El enmascaramiento (`maskPlate`) se conserva donde sí importa: en `Notification.message` y `AuditLog.detail`.

---

### Estudio Slide 4 — QR Anti-Replay (`RT-01`) y RBAC (`RT-02`)
**Qué explicar oralmente:**
- El defecto crítico que tenía el sistema preliminar: el QR estaba firmado pero era **reutilizable durante 5 minutos** y `POST /api/access` aceptaba `vehicleId` sin volver a verificar el token.
- Cómo se solucionó: token JWT HS256 (`src/lib/qr.ts`) con `jti` único consumido en `UsedNonce` **dentro de la misma transacción SQL** que crea el `AccessLog`, actualiza el vehículo y sella la cadena. Si 20 guardias/atacantes disparan el mismo QR al mismo milisegundo, la restricción `@unique` de PostgreSQL deja pasar exactamente **1** y revierte los **19** restantes (`P2002` → HTTP `409 QR_REPLAY`).

**Conceptos que debes dominar:**
- **¿Por qué HTTP `422` y no `401` para QR inválido o expirado?** Porque en el cliente (`src/lib/session-fetch.ts`), cualquier `401` significa *sesión del guardia expirada* y redirige a `/login`. Usar `422` (`QR_INVALID` / `QR_EXPIRED`) y `409` (`QR_REPLAY`) evita cerrar la sesión del guardia en portería.
- **Claims del QR:** `sub` (vehicleId), `org` (organizationId), `uid` (emisor), `jti` (UUID v4), `iat`, `exp` (`+5 min`), `iss`, `aud: "sigte.qr"` y header `typ: "sigte-qr+jwt"`. Validar `algorithms: ["HS256"]`, `aud` y `typ` impide `alg: none` y que un token de sesión se use como QR (o viceversa).
- **CVE-2025-29927 (bypass de middleware en Next.js):** demostró que el middleware (`proxy.ts`) **nunca** debe ser la única frontera de autorización. En S.I.G.T.E., cada Route Handler usa `withTenant`, `withPlatform`, `withAccount` o `withLprDevice` (`src/lib/api.ts`) y revalida en BD que el usuario y la organización sigan activos y que el rol no haya sido revocado.
- **Diferencia entre autenticación y autorización** (punto clave en `estructura_ciberseguridad.pdf` §10): *autenticación* verifica **quién eres** (`401`, cookie `__Host-sigte_session` o clave LPR); *autorización* verifica **qué puedes hacer y sobre qué organización** (`403` rol insuficiente / `404` recurso de otra organización).

**Preguntas probables:**
- *¿Por qué `GET /api/access/lookup?qr=...` no consume el nonce?* → Porque es solo una consulta previa para que el guardia vea el veredicto (`ALLOW`/`DENY`) y coteje el vehículo físico antes de confirmar el ingreso; si consumiera en `lookup`, el `POST /api/access` inmediato fallaría como replay.
- *¿Qué pasa si un ADMIN le quita el rol a un guardia que aún tiene un JWT válido por 12 horas?* → Queda revocado **de inmediato** en la siguiente petición, porque `loadActor()` revalida rol y membresía en BD en cada request (sin necesidad de una tabla de sesiones).

---

### Estudio Slide 5 — Minimización (`RT-03`), Cifrado (`RT-04`) y Retención (`RT-05`)
**Qué explicar oralmente:**
- Cómo se construye la privacidad por capas: en la interfaz del guardia (`GuardVerdict`), en la base de datos (AES-256-GCM + índice ciego + UUID v4) y en el tiempo (expurgo diario con Vercel Cron).

**Conceptos que debes dominar:**
- **AES-256-GCM con AAD (`src/lib/crypto.ts`):**
  - Formato guardado: `v1:<keyId>:<iv 12B>:<ciphertext>:<tag 16B>`.
  - **IV aleatorio de 12 bytes** por registro → dos autos o re-cifrados nunca producen el mismo texto cifrado.
  - **Tag de 16 bytes (128 bits)** → asegura integridad/autenticidad (corregido tras alerta Semgrep `gcm-no-tag-length`).
  - **AAD (`vehicle:<id>:plate` o `user:<id>:rut`)** → liga matemáticamente el texto cifrado a esa fila exacta; si un atacante copia el texto cifrado de una fila a otra en BD, el descifrado falla.
  - **`DATA_ENCRYPTION_KEY_ID` (`k1`)** → permite rotar la clave sin perder los datos cifrados con claves anteriores.
- **Índice ciego (`blindIndex`) y su contrapartida:**
  - Fórmula: `HMAC-SHA256(BLIND_INDEX_KEY, "plate:" + organizationId + ":" + normalize(plate))`.
  - El **ámbito por organización** impide que dos sedes distintas generen el mismo índice para la misma patente.
  - **Contrapartida aceptada:** la búsqueda por patente y RUT pasa a ser **solo exacta** (se pierde `LIKE '%ABC%'`), y como el espacio de patentes chilenas es pequeño (~$10^7$), la seguridad del índice depende de custodiar `BLIND_INDEX_KEY` fuera de la BD y separada de `DATA_ENCRYPTION_KEY`.
- **Política de retención (`src/lib/retention.ts`):**
  - `3 años`: `AccessLog`, `Infraction` resueltas/desestimadas (nunca abiertas), `AuditLog`, `Vehicle` y `ParkingBlock` archivados sin referencias.
  - `1 año`: `SecurityEvent` y `Notification`.
  - Al vencer: `UsedNonce` (+1 día), `RateLimitCounter` (1 día inactivo), `PasswordResetToken`.
  - `SecurityAuditLog`: **no se depura** (no contiene PII directa, solo UUIDs, enums, digests y referencias HMAC) y sella un eslabón `DATA_PRUNING` con los cortes (`cutoffs`) para que `verifyRows` distinga una fila legítimamente depurada de una borrada maliciosamente.

**Preguntas probables:**
- *¿Por qué no usar `pgcrypto` dentro de PostgreSQL o confiar solo en el cifrado de disco de Neon?* → Porque con `pgcrypto` la clave viaja en las consultas SQL y puede quedar en logs/planes de ejecución; y el cifrado de volumen de Neon protege robo físico de discos, pero **no** un `pg_dump` o fuga con credenciales válidas de BD. Cifrar en la aplicación mantiene las claves fuera de PostgreSQL.

---

### Estudio Slide 6 — Integridad Forense (`RT-06`), Rate Limit (`RT-07`) y LPR (`RQ-08`)
**Qué explicar oralmente:**
- Cómo conviven dos requisitos que parecen opuestos: **inmutabilidad probatoria** (nadie puede borrar ni alterar infracciones o accesos) y **limitación del plazo de conservación** (a los 3 años hay que borrarlos por Ley 21.719).
- Por qué el rate limiting **no usa la dirección IP** (NAT compartido del campus) y **no bloquea cuentas** (evita DoS dirigido contra un guardia o admin).

**Conceptos que debes dominar:**
- **Defensa en profundidad de la cadena (`RT-06`):**
  1. **Capa aplicación:** borrado lógico (`archivedAt`) y `onDelete: Restrict` en FKs.
  2. **Capa privilegios BD (`prisma/sql/roles.sql`):** la app se conecta como `sigte_app` (sin `UPDATE`/`DELETE`/`TRUNCATE` en `SecurityAuditLog`, sin `UPDATE`/`TRUNCATE` en `AccessLog`/`AuditLog`, y sin propiedad de tablas, por lo que **no puede ejecutar `ALTER TABLE ... DISABLE TRIGGER`**).
  3. **Capa triggers PostgreSQL:** `AccessLog`/`AuditLog` prohíben `UPDATE` y solo permiten `DELETE` si la antigüedad supera 3 años; `Infraction` blinda las columnas probatorias y solo permite mutar estado/resolución y borrar si está cerrada hace > 3 años.
  4. **Capa criptográfica (`src/lib/audit-chain.ts`):** `SecurityAuditLog` encadena con `AUDIT_HMAC_KEY` (fuera de BD), serialización canónica (`canonicalStringify`), candado `pg_advisory_xact_lock(727274)` contra bifurcaciones concurrentes, y `rowDigest` SHA-256 verificado por `verifyRows()`.
- **Por qué no usar Blockchain externa:** latencias de consenso de varios segundos (rompen RNF-01 `≤ 2 s`) y costo operacional innecesario.
- **Rate limiting sin IP (`src/lib/rate-limit.ts` + `src/lib/turnstile.ts`):**
  - El servidor emite la cookie firmada `__Host-sigte_anon` (`ANON_COOKIE_KEY`). Si no viene o viene alterada, exige Turnstile de inmediato.
  - Turnstile se verifica en el servidor (`siteverify`) **sin enviar `remoteip`** (privacidad), validando `success`, `action`, `hostname` (`APP_URL`) y frescura `≤ 300 s`, con comportamiento **fail-closed** (`503` si Cloudflare no responde en `3 s`).
  - Los endpoints del guardia **nunca** piden Turnstile (para no romper los `2 s` en barrera); se controlan con cuota `ACCESS` (`60/min`) y `SecurityEvent`.
- **Resiliencia LPR (`src/lib/lpr.ts`):** clave `sigte_lpr_<prefijo8>_<secreto43>` (256 bits) buscada por prefijo y comparada en tiempo constante (`timingSafeEqual`) sobre su SHA-256; idempotencia por `(lprDeviceId, lprCaptureId)`; confianza mínima `0,85` (bajo eso responde `DENY BAJA_CONFIANZA` sin registrar acceso y pasa al guardia); detección *offline* en `3,5 s` + *polling* `1 s` = `≤ 4,5 s`.

---

### Estudio Slide 7 — Hardening HTTP/TLS (`RT-08`) y DevSecOps (`RT-09`)
**Qué explicar oralmente:**
- Separación estricta de claves (**6 claves independientes** de ≥ 32 bytes validadas por `assertKeys()` en `src/instrumentation.ts`: comprometer una no compromete las otras) y exigencia de `sslmode=require` al arrancar (`assertDatabaseTls()`).
- Diferencia entre compuertas de **calidad** (`tsc`, `eslint`) y compuertas de **seguridad** (`Semgrep` SAST, `pnpm audit` SCA, `gitleaks` secretos), todas obligatorias en *Branch Protection* de `main` y con GitHub Actions fijadas por hash **SHA** (contra ataques a la cadena de suministro).

**Conceptos que debes dominar:**
- **CSP con nonce y `'strict-dynamic'` (`src/lib/csp.ts`):** en cada petición de página, `src/proxy.ts` genera un nonce único, lo envía en la cabecera CSP y lo pasa a `layout.tsx` (incluido `ThemeProvider` de `next-themes`). Así, cualquier `<script>` inyectado por XSS sin el nonce de esa petición es rechazado por el navegador.
- **Modo `Report-Only` → `CSP_ENFORCE=true`:** buena práctica de despliegue gradual para verificar en consola que no se rompa ningún flujo antes de bloquear; ya verificamos con Playwright que en los 4 roles hay `0` bloqueos de scripts.
- **Prefijo `__Host-` en cookies:** el estándar del navegador exige que toda cookie `__Host-*` tenga `Secure`, `Path=/` y **sin atributo `Domain`** (evita *cookie tossing* desde subdominios comprometidos).

---

### Estudio Slide 8 y Slide 9 — Resultados de Seguridad y Rendimiento (`RQ-01`..`RQ-10`)
**Qué explicar oralmente:**
- No digas *"el sistema es seguro"*; di *"se validó cuantitativamente cada requerimiento del Capítulo 3 en tres niveles: 599 pruebas unitarias, 22 pruebas de integración en PostgreSQL 16 real, y pruebas en vivo sobre `https://sigte-web-app.vercel.app` con `k6`, OWASP ZAP y Playwright Chromium"*.
- Enfatiza el resultado más fuerte de la tesina: **seguridad sin sacrificar rendimiento**.
  - Con cifrado AES-GCM, índice ciego, RBAC revalidado en BD y cadena HMAC serializada con candado: **`k6` (20 sesiones simultáneas, `520` peticiones, `0 %` errores) logró `P95 = 82,94 ms`** en backend (meta `≤ 200 ms`), y las **30 lecturas en navegador real en `/guard` promediaron `247,8 ms` con `P95 = 358 ms`** (meta `≤ 2 000 ms`).
  - Las dos hipótesis del Cap. 3 quedaron confirmadas con holgura: **índice ciego `P95 = 1,99 ms`** (`≤ 15 ms`) e **inserción `UsedNonce` `P95 = 1,64 ms`** (`≤ 5 ms`).

**Conceptos que debes dominar (para preguntas sobre métricas):**
- **¿Por qué ajustaron `k6` a `20 req/s` en vez de exigir `50 req/s` contra Neon?** Porque la sede Viña del Mar tiene 3 accesos (flujo punta real ~1–2 veh/s); `20 req/s` (`1 200 veh/min`) ya supera en más de `10×` la demanda real, mientras `50 req/s` (`180 000 veh/h`) saturaría artificialmente el candado global `pg_advisory_xact_lock` sobre una conexión serverless remota (15–25 ms RTT).
- **Cómo explicar los `7` WARN de OWASP ZAP Baseline (`FAIL: 0`, `PASS: 61`):** saber distinguir entre hallazgos reales menores (`10038` porque `CSP_ENFORCE` estaba en `Report-Only`, y `10037` `X-Powered-By: Next.js`) y **avisos informativos / falsos positivos esperados** (`10049` `Cache-Control: no-store` intencional por privacidad, `10098` CORS `*` solo en assets estáticos públicos `/_next/static/*` de Vercel, `90004` `COEP` incompatible con iframe de Turnstile).

---

### Estudio Slide 10 — Hallazgos y Correcciones Efectuadas
**Qué explicar oralmente:**
- A la comisión le encanta ver **ingeniería real** (problemas reales descubiertos al implementar y probar, no una historia perfecta inventada).
- Ten 4 ejemplos estrella listos en la punta de la lengua:
  1. **Vulnerabilidad SCA (`26 → 0` CVEs + detección viva `GHSA-7589-6fvf-x4pw`):** al auditar `main` había 26 CVEs altas/críticas; al correr `pnpm audit` el 26-nov saltó una CVE recién publicada en `effect <= 3.22.0` (CLI de Prisma), probando que el control SCA funciona de verdad en el tiempo.
  2. **Vulnerabilidad SAST (`gcm-no-tag-length`):** Semgrep detectó que `createDecipheriv` no fijaba `authTagLength: 16`; se corrigió explícitamente.
  3. **Brechas descubiertas al validar los requisitos (`RQ-07` y `RQ-08`):** se descubrió que `PII_VIEW` no tenía emisor (`14/15 = 93,3 % < 95 %`) y que `5 s + 2 s` en LPR daba hasta `7 s`; se implementó `PII_VIEW` (`15/15 = 100 %`) y se calibró LPR a `3,5 s + 1 s` (`≤ 4,5 s`).
  4. **Depuración de falsos positivos de QA heredados:** el proyecto traía un workflow de Newman con `--suppress-exit-code` contra `httpbin.org` y un benchmark con `time.sleep()`; todo se reemplazó por pruebas reales (y al correr `k6` también se corrigió el bug del *cookie jar* que limpiaba la sesión entre iteraciones).

---

### Estudio Slide 11 y Slide 12 — Riesgos Residuales, Limitaciones y Pendientes
**Qué explicar oralmente:**
- **Nunca afirmar «sistema 100 % seguro»:** demostrar madurez declarando exactamente qué riesgo se redujo (de **2 Críticos y 6 Altos** a **0 Críticos y 0 Altos**) y qué riesgos permanecen bajo aceptación consciente.
- Dejar súper claro que conoces el **plan exacto de cierre** del informe: alinear el **Capítulo 4** con el código real, consolidar el **Capítulo 5** (ya documentado en `docs/resultados.md`), redactar **Capítulo 6 (Conclusiones y Trabajo Futuro)** y anexar las evidencias sin exponer secretos.

**Preguntas difíciles de cierre (y respuestas clave):**
- *¿Cómo mitigarían el truncamiento de la cola de `SecurityAuditLog` en producción real?* → Agregando un **anclaje criptográfico externo diario** (por ejemplo, publicar el `headSequence` + `headHash` en un bucket S3 con Object Lock / WORM o servicio externo independiente de PostgreSQL); si un superusuario borrara los últimos eslabones, el último anclaje externo delataría la discrepancia.
- *¿Qué pasa si pierden `DATA_ENCRYPTION_KEY` o `AUDIT_HMAC_KEY`?* → Se pierden las patentes/RUT cifrados o la capacidad de verificar la cadena. Por eso el marco exige **respaldo fuera de Vercel** en un gestor de secretos institucional con acceso dual, y versionado de clave (`DATA_ENCRYPTION_KEY_ID`) para rotación controlada.
- *¿Qué pasaría si la plataforma escala a 100 organizaciones simultáneas?* → El candado global `pg_advisory_xact_lock(727274)` se volvería un cuello de botella; la evolución natural (trabajo futuro) es **particionar la cadena por `organizationId`** (un candado por organización) manteniendo una cadena separada de plataforma.
