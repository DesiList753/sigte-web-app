# Auditoría Integral de Inconsistencias y Especificación de Anexos — `ciberseguridad_v4.pdf`

> **Documento auditado:** `docs/ciberseguridad_v4.pdf` (`87` páginas; revisión exhaustiva página por página incluyendo las 3 figuras y 17 tablas).
> **Fuentes de contraste:**
> 1. Implementación real en el repositorio `sigte-web-app` (rama `feat/seguridad`, `29 de noviembre de 2026`).
> 2. Pauta metodológica oficial: `docs/estructura_ciberseguridad.pdf` (Secciones 1 a 11, pp. 1–11).
> 3. Resultados empíricos verificados en laboratorio local y despliegue en vivo (`docs/capitulo_resultados.md`).
>
> **Objetivo:** Registrar **todos** los hallazgos de inconsistencia técnica, documental, estructural y editorial de `ciberseguridad_v4.pdf`, junto con la especificación completa del **Capítulo 8 (Anexos)**, de manera que al aplicar esta revisión el informe quede 100 % fiel a la implementación real, sin contradicciones internas y plenamente conforme con la pauta departamental.

---

## Resumen Ejecutivo de Hallazgos

| Severidad | Cantidad | Naturaleza principal |
|---|---:|---|
| **Crítica (`CRÍT`)** | **7** | Contradicciones directas con el código real (`Figura 1`, `poweredByHeader`, `Turbopack`, edición de datos personales), secciones obligatorias vacías (`Resumen`, `Agradecimientos`, `Cap. 6–8`, Matriz de Trazabilidad), párrafo obsoleto en §4.2 y referencia colgante `P-01` sin definir. |
| **Alta (`ALTO`)** | **7** | Errores en **Figura 2** (`"Nj es frontera"`, `LPR 120/m` dentro de `authGate`) y **Figura 3** (`lpr)` desbordado), `Resend` atribuido a *"avisos"*, imprecisión de anti-enumeración en Tabla 12, ausencia total de `Fuente:` en las 17 tablas y 3 figuras, `SIGTE-GENESIS-V1` en mayúscula (p. 59) y omisiones/errores técnicos en §5.2 (`[url](url)` crudo, `Muestra (nnn)`, separadores de miles `1, 130`, `"consultas"` por `"registros"`). |
| **Media (`MED`)** | **6** | Conteo de fronteras de confianza (5 en §2.4.1 vs. 4 en §4.1), tiempos verbales residuales (*"versión actual"*), cortes tipográficos en identificadores con `_`, erratas puntuales (`107` en vez de $10^7$, `cconstatación`, paréntesis sin cerrar, `≥ 95` sin `%`, primera persona *"He de aclarar"*, *"placa patente"*) y sincronización final del repositorio (`qa-tests/` legados y `effect`). |
| **Anexos (`ANEX`)** | **11 anexos (A–K)** | Los Anexos `A` a `E` ya son citados en §4.2.4 (pp. 66–68), pero la Sección 8 (p. 87) está vacía; se especifica la estructura completa `A–K` sin colisión de letras y con reglas anti-secretos. |

---

## 1. Hallazgos Críticos (Corregir obligatoriamente antes de la versión final)

### `[CRÍT-01]` Figura 1 (p. 7) contradice la arquitectura real y los Capítulos 1–4
- **Ubicación:** Página 7, `Figura 1. Diagrama de despliegue de S.I.G.T.E.`
- **Inconsistencia detectada:** El diagrama incrustado corresponde a una arquitectura conceptual antigua que contradice directamente el texto del propio informe y el código real:
  1. Incluye **`Servicio de autenticación de Microsoft (Cuenta USM)`** vía `HTTPS (OAuth2 / SAML / OIDC)`, lo que contradice explícitamente §1.2.6 (p. 13: *"Inicio de sesión institucional (SSO de Microsoft): no se integra en esta versión"*) y §1.1.3 (p. 6: sesiones JWT HS256 con `jose`).
  2. Declara **`API REST / Websockets`**, pero el proyecto **no utiliza WebSockets** (usa Route Handlers REST y *polling* HTTP).
  3. Separa un **`Servidor backend`** con contenedores independientes (`Procesador LPR`, `API Gateway / Router`, `Lógica de negocio`) comunicados por **`TLS (gRPC)`**, cuando S.I.G.T.E. **no usa gRPC** ni microservicios separados: es una aplicación unificada Next.js 16 en Vercel y el OCR ocurre en la propia cámara LPR (§1.1.3, pp. 5–6).
  4. Conecta las cámaras vía **`RTSP / HTTPS`**; el backend real no recibe video RTSP, sino peticiones `POST /api/access/lpr` y `/heartbeat` sobre HTTPS con `X-LPR-API-Key`.
  5. Muestra un **`Servicio de autenticación de identidad (QR)`** externo a la base de datos; el QR se emite y verifica dentro de Next.js (`src/lib/qr.ts` + tabla `UsedNonce` en PostgreSQL).
  6. Omite **Vercel (Serverless + Cron)**, **Neon PostgreSQL 16**, **Cloudflare Turnstile**, **Resend**, **GitHub Actions** y el panel **`SUPER_ADMIN`**.
  7. No se menciona en el texto antes de aparecer y carece de pie de fuente (`estructura_ciberseguridad.pdf`, §11, p. 11).
- **Corrección requerida:** Reemplazar la Figura 1 por un diagrama de despliegue fiel a la implementación real (Dispositivos clientes PWA `USER`/`GUARD`/`ADMIN`/`SUPER_ADMIN`/`/cuenta` + Cámaras IP con OCR LPR → **Vercel Serverless** con Next.js 16 + Vercel Cron → **Neon PostgreSQL 16** / Docker en laboratorio + servicios externos **Cloudflare Turnstile**, **Resend** y **GitHub Actions**), citarla en el párrafo anterior (*"La Figura 1 sintetiza el despliegue..."*) y agregar `Fuente: elaboración propia.`

---

### `[CRÍT-02]` Tabla 17 (`H-11`, p. 85) afirma haber configurado `poweredByHeader: false`, pero NO existe en `next.config.ts`
- **Ubicación:** Página 85, `Tabla 17. Hallazgos, bugs y optimizaciones aplicadas`, fila `H-11`.
- **Dice:**
  > `Definición de poweredByHeader: false en next.config.ts para suprimir X-Powered-By; se aceptan style-src 'unsafe-inline' e img-src https: (logos institucionales externos) dado que script-src exige 'nonce-<n>' 'strict-dynamic'.`
- **Evidencia real del código (`next.config.ts`, líneas 1–28):** La opción `poweredByHeader: false` **no está definida** en `next.config.ts`. Por esta razón, tanto el despliegue en Vercel como la corrida local del 28-nov emitieron `X-Powered-By: Next.js` (`WARN 10037` en OWASP ZAP).
- **Corrección requerida (elegir una de las dos alternativas coherentes):**
  - **Opción recomendada (remediar en código):** Agregar `poweredByHeader: false,` en `next.config.ts`, recompilar y verificar que `curl -I` ya no devuelve `X-Powered-By`; así la afirmación de `H-11` pasa a ser 100 % cierta (añadiendo la nota de que se verificó en laboratorio y queda pendiente de reflejarse en el próximo despliegue de Vercel).
  - **Opción alternativa (solo documental):** Cambiar el texto de `H-11` a: *"Hallazgo informativo menor documentado para remediación mediante `poweredByHeader: false` en `next.config.ts` previo al paso a producción; se aceptan `style-src 'unsafe-inline'` e `img-src https:` (logos institucionales externos) dado que `script-src` exige `'nonce-<n>' 'strict-dynamic'`."*

---

### `[CRÍT-03]` §1.1.3 (p. 6) afirma que se utiliza Turbopack, pero el proyecto compila explícitamente con Webpack (`--webpack`)
- **Ubicación:** Página 6, §1.1.3 *Tecnologías involucradas e integraciones*, viñeta 1.
- **Dice:**
  > `El interceptor src/proxy.ts protege la navegación y emite la CSP con nonce, pero no es frontera de autorización (RT-02). Integra el compilador de alto rendimiento Turbopack y la convención moderna de interceptor perimetral (src/proxy.ts), desplegada en la plataforma serverless de Vercel.`
- **Evidencia real del código (`scripts/build.mjs`, línea 8):** El script de compilación ejecuta explícitamente **`run("next build --webpack");`** (no Turbopack). Además, la oración repite innecesariamente `src/proxy.ts` en dos frases consecutivas.
- **Debe decir:**
  > `El interceptor src/proxy.ts protege la navegación, emite la cookie firmada de sesión anónima y genera la CSP con nonce, pero no es frontera de autorización (RT-02). La aplicación se compila con Next.js 16 (next build --webpack) y se despliega en la plataforma serverless de Vercel. Para el laboratorio de validación, la persistencia se reproduce localmente con contenedores Docker (postgres:16-alpine).`

---

### `[CRÍT-04]` §2.2.4 (p. 19) afirma que el titular puede editar sus datos en su cuenta personal, lo cual no existe en el código
- **Ubicación:** Página 19, §2.2.4 *Marco Normativo Legal*, viñeta 2 (*Derechos de los titulares*).
- **Dice:**
  > `En esta versión, el titular puede consultar y editar sus datos en su cuenta personal; la supresión y la portabilidad se gestionan por la administración y quedan fuera del alcance técnico.`
- **Evidencia real del código (`src/app/cuenta/page.tsx`, `src/app/api/auth/me/route.ts`, `src/app/user/vehicles/page.tsx`):** En `/cuenta` el usuario solo puede **visualizar** su nombre, correo y estado de membresías, además de unirse a organizaciones; en `/user/vehicles` puede registrar, editar y archivar **sus vehículos**, y puede restablecer su contraseña (`/forgot-password`), pero **no existe ninguna ruta ni formulario para que el titular edite su nombre, correo, teléfono o RUT**.
- **Debe decir:**
  > `En esta versión, el titular puede consultar sus datos básicos y membresías en su cuenta personal (/cuenta), consultar su historial y administrar sus vehículos registrados (/user/vehicles), y restablecer su contraseña; la rectificación de datos de identidad civil, la supresión definitiva y la portabilidad se gestionan a través de la administración y quedan fuera del alcance técnico.`

---

### `[CRÍT-05]` Secciones obligatorias vacías o incompletas frente a `estructura_ciberseguridad.pdf`
- **Ubicaciones:**
  1. **Página 1 (`Resumen`):** solo contiene `-`. La pauta (§Resumen, p. 1) exige **máximo 200 palabras** en este orden estricto: (1) contexto y problema de seguridad, (2) propuesta técnica y objetivo (indicando explícitamente que corresponde a diseño, implementación de controles, desarrollo seguro y validación en entorno controlado), (3) procedimiento de implementación y validación, y (4) resultados cuantitativos relevantes y reducción del riesgo residual.
  2. **Página 1 (`Agradecimientos`):** solo contiene `-` (máx. 10 líneas en tono académico).
  3. **Capítulo 5 (entre §5.2 y §5.4, pp. 77–87):** faltan dos tablas clave recomendadas por `estructura_ciberseguridad.pdf`:
     - **Tabla de las 5 dimensiones de resultados** (p. 9 de la pauta: *Acceso no autorizado*, *Vulnerabilidades*, *Tiempo de respuesta*, *Eventos de seguridad* y *Cumplimiento checklist*).
     - **Matriz Mínima de Trazabilidad** (Sección 9, p. 10 de la pauta: 5 columnas *Problema detectado → Objetivo asociado → Control implementado → Evidencia de validación → Resultado obtenido*). Ambas ya se encuentran redactadas y listas en `docs/capitulo_resultados.md` (Tabla 5.3 y §5.5).
  4. **Página 87 (`6. Conclusiones`, `7. Referencias`, `8. Anexos`):** contienen únicamente los títulos.
     - **Cap. 6 (`2–3 páginas`):** responder el cumplimiento de cada objetivo específico con evidencias (sin repetir tablas completas), destacar el aporte técnico, reconocer limitaciones y proponer trabajo futuro (anclaje externo diario de `SecurityAuditLog`, partición de la cadena por organización, KMS, SIEM/monitoreo 24/7, MFA/SSO Microsoft, rol invitado y certificación Ley N° 21.719).
     - **Cap. 7 (`Referencias`):** formato IEEE consistente con fuentes oficiales citadas en el texto (OWASP API Security Top 10:2023, NIST CSF 2.0, ISO/IEC 27001:2022, ISO/IEC 27701, Ley N° 19.628, Ley N° 21.719, RFC 7519 JWT, RFC 9562 UUID, NIST SP 800-38D AES-GCM, CVE-2025-29927, documentación oficial de Next.js 16, Prisma, PostgreSQL 16, Cloudflare Turnstile, Semgrep, gitleaks, OWASP ZAP, Grafana k6).
     - **Cap. 8 (`Anexos`):** ver especificación completa en la **Sección 4** de este documento.

---

### `[CRÍT-06]` §4.2 (p. 62) quedó con redacción obsoleta de v3 (contradice §4.1.1 y §4.2.5)
- **Ubicación:** Página 62, §4.2 *Codificación, configuración y desarrollo*, párrafo 1.
- **Dice:**
  > `La materialización técnica del marco integral de ciberseguridad se desarrolló sobre el repositorio unificado de la plataforma S.I.G.T.E., utilizando como base el framework Next.js bajo entorno Node.js y el motor de persistencia relacional PostgreSQL desplegado de forma contenerizada. Para salvaguardar la robustez operativa y la mantenibilidad de la solución, la ingeniería de software se articuló bajo el paradigma de Security by Design, integrando validaciones tipadas en tiempo de compilación y desacoplando la gestión criptográfica en módulos utilitarios especializados.`
- **Inconsistencia:** Presenta PostgreSQL únicamente como *"desplegado de forma contenerizada"* (omitiendo Neon en despliegue y las versiones reales ya detalladas en el resto del capítulo).
- **Debe decir:**
  > `La materialización técnica del marco integral de ciberseguridad se implementó sobre el repositorio unificado sigte-web-app utilizando Next.js 16.4.3, React 19.2.8 y TypeScript 5.9.3 sobre Node.js 22, con persistencia en PostgreSQL 16 (gestionado en Neon para el entorno desplegado y en contenedor Docker postgres:16-alpine para el laboratorio de validación y CI) mediante Prisma ORM 6.19.3. La implementación siguió un plan incremental de catorce fases (Fases 0 a 13) bajo Security by Design, desacoplando cada responsabilidad defensiva en módulos especializados con cobertura automatizada de pruebas unitarias y de integración.`

---

### `[CRÍT-07]` Desalineación entre criterios del Capítulo 3 y Capítulo 5 + referencia huérfana a `P-01`
- **Ubicaciones y problemas exactos:**
  1. **Referencia colgante `P-01` en Tabla 14, fila `RQ-09` (p. 80):**
     - **Dice:** `Ruleset "Protección main" activo (5 capturas; captura PR test/ci-gate pendiente como P-01).` y en Cumplimiento: `Cumplido (salvo captura P-01)`.
     - **Inconsistencia:** El identificador **`P-01` no existe ni está definido en ninguna página de `ciberseguridad_v4.pdf`** (se arrastró desde el documento interno `docs/capitulo_resultados.md`). Además, deja `RQ-09` parcialmente abierto justo donde `RT-09` (p. 34) y `RQ-09` (p. 38) exigían la prueba con la rama `test/ci-gate`.
     - **Acción:** (a) **Ejecutar la prueba `test/ci-gate` en GitHub** antes de la entrega final y capturar el PR bloqueado (así `RQ-09` queda **100 % Cumplido** sin salvedades y se adjunta en el **Anexo G**); **o**, si no se realiza, eliminar toda mención a `"P-01"` y explicar en texto llano tanto en Tabla 14 como en §5.4 que la prueba negativa se validó localmente con código de salida `1` en `gitleaks` y `pnpm audit`, quedando la captura en UI de GitHub fuera de la ejecución registrada.
  2. **Tabla 6 `RQ-01` (p. 35) vs. §5.1 (p. 77) y Tabla 14 (p. 78):**
     - **Dice (p. 35):** `bajo ráfagas concurrentes de hasta 50 req/s... La carga usa 50 sesiones de guardia simultáneas a 1 req/s cada una`.
     - **Ajuste recomendado en Tabla 6 `RQ-01`:** Indicar explícitamente ambos perfiles (*"perfil nominal de aceptación operativa a 20 req/s —más de 10× el pico real de la sede— en caseta y 10 cámaras LPR, más perfil de estrés de frontera con 50 sesiones simultáneas en laboratorio local, exigiendo $P_{95} \le 200\ \text{ms}$ en ambos"*), logrando coherencia exacta entre Cap. 3 y Cap. 5.
  3. **Tabla 6 `RQ-08` (p. 38) vs. §5.1 (p. 77):**
     - **Dice (p. 38):** `Registro, durante una prueba de laboratorio de duración fija (por ejemplo, 2 horas), de la proporción de minutos con al menos un método de validación disponible.`
     - **Ajuste recomendado en Tabla 6 `RQ-08`:** Reemplazar la mención a *"2 horas"* por *"batería controlada de inyección de fallas de heartbeat LPR en navegador real (Playwright Chromium), midiendo la conmutación automática (`sigte:lpr-offline-shown`, $\le 5\ \text{s}$) y verificando 100 % de continuidad operativa del flujo mediante QR/credencial durante el intervalo de caída."*
  4. **Tabla 5 `RT-08` (p. 34) vs. §5.1 (p. 77):**
     - **Dice (p. 34):** `revisión de los informes de violaciones de la CSP`.
     - **Debe decir (p. 34):** `revisión de violaciones CSP en consola de navegador real (Playwright Chromium) recorriendo los cuatro roles en modo Report-Only y bloqueante (CSP_ENFORCE=true)`.

---

## 2. Hallazgos Altos (Errores técnicos, visuales y normativos de la pauta)

### `[ALTO-01]` Errores dentro de la Figura 2 (pp. 53–54)
- **Ubicación:** Página 53 (título huérfano) y Página 54 (diagrama).
- **Inconsistencias detectadas:**
  1. **Errata textual dentro del bloque `src/proxy.ts`:** se lee **`(Nj es frontera RBAC, CVE-2025-29927)`** en lugar de **`(NO es frontera RBAC, CVE-2025-29927)`**.
  2. **Imprecisión técnica en el bloque `authGate + rate-limit.ts`:** lista **`LPR 120/m`** dentro del nodo `authGate`. En la implementación real (`src/lib/auth-gate.ts` vs. `src/app/api/access/lpr/route.ts`), `authGate` solo protege los 6 endpoints públicos de autenticación (`AUTH`), mientras que la cuota `LPR` (`120/min` por dispositivo) la invoca `POST /api/access/lpr` mediante `consume("LPR", "dev:" + device.id)` después de `withLprDevice`, y las cuotas `QR` (`10/min`) y `ACCESS` (`60/min`) las aplica `withTenant`.
  3. **Omisión menor en `PWA Multi-Rol`:** falta incluir `/cuenta` (portal de cuenta personal).
  4. **Solapamiento visual y título huérfano:** las flechas `HTTPS / TLS 1.2+ (1.3 preferente)` cruzan sobre sus propias etiquetas; el título `Figura 2.` queda al final de la p. 53 mientras el diagrama está en la p. 54; y falta el pie **`Fuente: elaboración propia.`** debajo de la figura.
- **Corrección requerida:** Corregir `(NO es frontera RBAC...)`, mover las cuotas `QR/ACCESS/LPR` a la nota del bloque `Route Handlers y Envoltorios` (dejando `authGate` con las 4 capas + `AUTH 10/m` + Turnstile), evitar solapamiento de etiquetas, mantener título + imagen + `Fuente: elaboración propia.` juntos en la misma página.

---

### `[ALTO-02]` Errores de maquetación y precisión en la Figura 3 (pp. 62–63)
- **Ubicación:** Página 62 (título huérfano) y Página 63 (imagen del árbol).
- **Inconsistencias detectadas:**
  1. **Desbordamiento de línea (wrapping roto):** la línea `├── integration/ # 5 suites Vitest contra PostgreSQL 16 real (qr, chain, retention, rate-limit, lpr)` se corta justo antes de `lpr)` y deja `lpr)` suelto en la línea siguiente pegado al margen izquierdo, rompiendo visualmente el árbol de directorios.
  2. **Título separado de la figura y sin fuente:** `Figura 3. Estructura de directorios y módulos principales` queda al final de la p. 62, la imagen pasa a la p. 63, y falta `Fuente: elaboración propia.`.
  3. **Archivos agrupados con `/` (`auth.ts / jwt.ts`, `audit.ts / integrity.ts`, etc.):** visualmente la barra `/` puede confundirse con un directorio; conviene usar coma (`auth.ts, jwt.ts`) o una línea por archivo.
  4. **Verificación de rutas reales:** todas las rutas de `src/`, `prisma/`, `scripts/` y `qa-tests/k6/` coinciden con el repositorio real, salvo que en `qa-tests/` aún persisten los archivos legados `api-tests.json` y `run_api_tests.py` (ver `[MED-06]`).
- **Corrección requerida:** Regenerar la imagen de la Figura 3 acortando el comentario de `integration/` (para que nunca haga salto de línea), reemplazar `/` entre archivos hermanos por coma `,`, y ubicar título + imagen + `Fuente: elaboración propia.` en la misma página.

---

### `[ALTO-03]` §1.1.3 (p. 6) atribuye a Resend el envío de *"avisos"*, contradiciendo `src/lib/email.ts` y §4.1.1/§4.3.5
- **Ubicación:** Página 6, §1.1.3, última viñeta.
- **Dice:** `Resend: correo transaccional para restablecimiento de contraseña, invitaciones y avisos.`
- **Evidencia real del código (`src/lib/email.ts`):** Resend solo se invoca en `sendPasswordResetEmail()` (`POST /api/auth/forgot-password`) y `sendInvitationEmail()` (`POST /api/invitations`). Todos los avisos operativos (ingresos, salidas, infracciones, alertas de `QR_REPLAY` y eventos de estacionamiento) se almacenan como notificaciones internas en la tabla `Notification` y no se envían por correo. En §4.1.1 (p. 53) y §4.3.5 (p. 72) esto sí está bien descrito.
- **Debe decir (p. 6):** `Resend: correo transaccional para enlaces de restablecimiento de contraseña e invitaciones de un solo uso a organizaciones.`

---

### `[ALTO-04]` Imprecisión en Tabla 12 (p. 60) sobre respuestas anti-enumeración en endpoints públicos de registro
- **Ubicación:** Página 60, `Tabla 12`, fila 2 (`/api/auth/register, /api/auth/account, /api/auth/signup, /api/auth/forgot-password, /api/auth/reset-password`).
- **Dice:** `Respuestas genéricas anti-enumeración; 403 CAPTCHA_REQUIRED / 429`
- **Evidencia real del código:**
  - `POST /api/auth/forgot-password` sí retorna una respuesta genérica anti-enumeración (`"Si el correo existe en el sistema..."`).
  - `POST /api/auth/login` sí evita enumeración devolviendo `"Credenciales inválidas"` (`401`) tanto para usuario inexistente como para contraseña errónea.
  - En cambio, `POST /api/auth/account`, `POST /api/auth/signup` y `POST /api/auth/register` devuelven **`409`** explícito cuando el correo ya posee cuenta en S.I.G.T.E. (diseño funcional para que cada persona reutilice su cuenta única multi-organización).
- **Debe decir:** `forgot-password: 200 mensaje genérico anti-enumeración; register/account/signup: 200/201 o 409 si el correo ya existe; reset-password: 200/400; todos: 403 CAPTCHA_REQUIRED / 429`.
- **Nota adicional en Tabla 12 (`/api/access/lookup`, p. 60):** agregar en la última columna que, para `ADMIN`, la respuesta incluye además `admin: { plate, owner, openInfractions }` y registra `PII_VIEW`.

---

### `[ALTO-05]` Ausencia total de pie de fuente (`Fuente: elaboración propia.`) en las 17 tablas y 3 figuras
- **Ubicación:** Todo el documento (`Tablas 1 a 17` y `Figuras 1 a 3`).
- **Inconsistencia con la pauta (`estructura_ciberseguridad.pdf`, §11, p. 11):** *"Cada tabla e ilustración debe tener título, numeración y fuente."* El análisis completo del texto de las 87 páginas confirma **`0` ocurrencias** de `Fuente:`.
- **Corrección requerida:** Agregar `Fuente: elaboración propia.` al pie de cada una de las 17 tablas y de las 3 figuras (y de las tablas/figuras adicionales que se agreguen en Cap. 5 y Anexos).

---

### `[ALTO-06]` Cadena génesis mal escrita en §4.1.3 (p. 59): `SIGTE-GENESIS-V1` vs. `"SIGTE-GENESIS-v1"` real
- **Ubicación:** Página 59, §4.1.3 *Integración del Flujo de Auditoría Inmutable*.
- **Dice:** `𝐻0 = 𝐻𝑀𝐴𝐶−𝑆𝐻𝐴256_{𝐾𝑎𝑢𝑑𝑖𝑡}(SIGTE-GENESIS-V1)` (con `V1` en mayúscula).
- **Evidencia real (`src/lib/audit-chain.ts`, línea 67) y consistencia con p. 67:** El literal real es **`"SIGTE-GENESIS-v1"`** (minúscula `v1`). Dado que HMAC-SHA256 es sensible a mayúsculas/minúsculas, `V1` produce un *hash* completamente diferente.
- **Debe decir:** `H_0 = HMAC-SHA256_{K_audit}("SIGTE-GENESIS-v1")`.

---

### `[ALTO-07]` Errores de formato, imprecisiones y vacíos de detalle en el Capítulo 5 (§5.1 y §5.2, pp. 75–84)
Se detectaron siete defectos concretos en el Capítulo 5 que deben corregirse antes de emitir la versión final:
1. **Enlace Markdown sin convertir en p. 75 (§5.1):** dice literalmente `[https://sigte-web-app.vercel.app](https://sigte-web-app.vercel.app)`. Debe decir simplemente `https://sigte-web-app.vercel.app`.
2. **Encabezado corrupto en Tabla 15 (p. 81):** la tercera columna dice **`Muestra (nnn)`** en vez de **`Muestra (n)`**.
3. **Pérdida del operador `≤` y de espacios en Tabla 15 (pp. 81–82):** la columna `Meta` muestra `15ms`, `5ms`, `200ms`, `2000ms`, `5000ms` (sin el símbolo `≤` ni espacio entre cifra y unidad). Debe decir `≤ 15 ms`, `≤ 5 ms`, `≤ 200 ms`, `≤ 2 000 ms`, `≤ 5 000 ms`. Misma falta de espacio en el párrafo posterior (p. 82: `1ms`, `31,5ms`, `82,94ms`, `40,74req/s`, `134,77ms`, `4,65s`).
4. **Imprecisión técnica en p. 82 (párrafo posterior a Tabla 15):**
   - **Dice:** `y 82,94ms para consultas de caseta en el entorno desplegado.`
   - **Realidad (`qa-tests/k6/access.js`):** El script ejecuta `POST /api/access` (que crea `AccessLog`, actualiza `Vehicle`, inserta `Notification` y adquiere el candado de `SecurityAuditLog`), es decir, **registros de acceso en caseta**, no simples consultas (`GET /api/access/lookup`).
   - **Debe decir:** `y 82,94 ms para registros de acceso en caseta (POST /api/access) en el entorno desplegado.`
5. **Separador de miles erróneo en Tabla 14, fila `RQ-04` (p. 79):** dice **`1, 130/1, 130 eslabones y 1, 110/1, 110 filas`** (parecen decimales). Debe decir **`1 130 / 1 130 eslabones y 1 110 / 1 110 filas`** (consistente con `1 262` y `1 162` en el resto del capítulo).
6. **Columna `P95` en Tabla 15 fila `RQ-08` (p. 82):** sobre `n = 3` ciclos (`3 794`, `3 873`, `4 085`), reportar `P95 = 4 085` igual que `Máx. = 4 085` puede ser cuestionado estadísticamente por la comisión. Mejor indicar `— (n = 3)` en `P95` y destacar `Máx. = 4 085 ms` (`≤ 4 500 ms`).
7. **Falta de detalle numérico en §5.2 para `RT-07` y `RT-08`:** si bien Tabla 16 menciona de paso `Qualys SSL Labs A+ / A` y `TLSv1.3`, en §5.2 falta un breve subapartado o tabla sintética (previo a Tabla 16) que exponga explícitamente:
   - Resultados de **`RT-08` (TLS, cabeceras, CSP y ZAP):** `Qualys SSL Labs` **`Grade A+`** (`216.198.79.131`) y **`Grade A`** (`64.29.17.131`), `TLSv1.3` (`TLS_AES_128_GCM_SHA256`), redirección `HTTP 308`, cookies `__Host-` (`30 min` anónima, `12 h` operativos, `7 días` `USER`), **Playwright `CSP_ENFORCE=true`** (`0` errores en 7 rutas de los 4 roles) y **OWASP ZAP Baseline** (en vivo `Report-Only`: `FAIL: 0 | PASS: 61 | WARN: 7` vs. laboratorio `CSP_ENFORCE=true`: `FAIL: 0 | PASS: 63 | WARN: 5`, con `10038: PASS`).
   - Resultados de **`RT-07` (limitación de tasa en 4 capas sin IP):** Sesión A `403 CAPTCHA_REQUIRED` al 3.er intento vs. Sesión B `401` bajo la **misma IP pública**, capa de cuenta desde sesiones C/D → E (`403` sin bloqueo de cuenta), petición sin cookie (`403` inmediato), umbral global `30` fallos/`60 s` (`GLOBAL_CAPTCHA_ON` en integración) y cuota `ACCESS 60/min` (`429`).

---

## 3. Hallazgos Medios y Editoriales (Pulido fino para entrega académica)

### `[MED-01]` Inconsistencia en el número de fronteras de confianza entre §2.4.1 (5) y §4.1 (4)
- **Ubicación:** Página 23 (§2.4.1 enumera **5** fronteras: Perimetral, Dispositivos LPR, Servicios Web, Persistencia y Organización/*tenant*) vs. Página 51 (§4.1 dice *"cuatro fronteras de confianza sucesivas"*).
- **Corrección:** En p. 51 (§4.1), redactar: *"Articulando las fronteras de confianza definidas en la Subsección 2.4.1 (incluyendo el aislamiento por organización y la frontera M2M de dispositivos LPR), toda solicitud atraviesa cuatro puntos de control sucesivos:"* — eliminando la aparente contradicción numérica.

### `[MED-02]` Referencia temporal obsoleta en §1.1.4 (p. 8)
- **Ubicación:** Página 8, §1.1.4, párrafo 2.
- **Dice:** `A continuación se exploran los cuatro ejes principales de los problemas del sistema en su versión actual:`
- **Debe decir:** `A continuación se exploran los cuatro ejes principales de los problemas del sistema en su versión preliminar (previa a la intervención de seguridad):`

### `[MED-03]` Cortado deficiente de identificadores con guion bajo (`_`) y fracciones verticales en ecuaciones
- **Ubicaciones:** Todo el documento (`__Host-` partido en dos líneas en pp. 6, 20, 52, 56, 57, 60, 64, 69, 76; `CRON_SECRET`, `SUPER_ADMIN`, `DATA_ENCRYPTION_KEY`, `LPR_OFFLINE_AFTER_MS`, `pg_advisory_xact_lock`, `GUARD_VERDICT_KEYS`). Además, en **p. 77 (§5.1)** y **p. 78 (Tabla 14)** las unidades compuestas en ecuación vertical ($\frac{veh}{s}$, $\frac{req}{s}$, $\frac{veh}{min}$) rompen el interlineado, y en **p. 63 (Tabla 13)** `32 bytes` aparece en cursiva matemática.
- **Corrección:** Formatear identificadores técnicos con estilo de código monoespaciado (`Consolas` 9,5 pt) evitando saltos tras `_`; escribir unidades en línea (`veh/s`, `req/s`, `veh/min`, `32 bytes` en texto normal); y revisar la fórmula HMAC en p. 56 y p. 67 para usar comillas claras en el separador: $H_n = \mathrm{HMAC\text{-}SHA256}_{K_{\text{audit}}}(D_n \parallel \text{"|"} \parallel H_{n-1})$.

### `[MED-04]` Erratas tipográficas, gramaticales y matemáticas detectadas página por página

| Página | Sección / Tabla | Dice en `ciberseguridad_v4.pdf` | Debe decir |
|---|---|---|---|
| **p. 6** | §1.1.3 (viñeta Multi-org) | `una sola cuenta; El ingreso` | `una sola cuenta; el ingreso` |
| **p. 11** | §1.2.3 (viñeta 1) | `al activar CSP_ENFORCE..` | `al activar CSP_ENFORCE=true.` |
| **p. 11** | §1.2.5 (párrafo 1) | `en un entorno controlado de laboratorio, se contempla:` | `en un entorno controlado de laboratorio. Se contempla:` |
| **p. 14** | §1.5 (párrafo 1) | `estructurada en cuatro fases secuenciales` | `estructurada en cuatro fases secuenciales:` |
| **p. 14 y 35** | §1.5 y §3.2 | `S.I.G.T.E..` (doble punto) | `S.I.G.T.E.` |
| **p. 19** | §2.2.4 (viñeta 1) | `He de aclarar que, en este trabajo...` (1.ª persona) | `Cabe precisar que, en este trabajo...` (tono impersonal) |
| **p. 22** | §2.3.4 (viñeta 3) | `prohiben UPDATE` (dos veces) | `prohíben UPDATE` |
| **p. 26 y 82** | §2.4.3 y §5.2 | `𝑟𝑖𝑒𝑠𝑔𝑜 = 𝑝𝑟𝑜𝑏𝑎𝑏𝑖𝑙𝑖𝑑𝑎𝑑 × 𝑖𝑚𝑝𝑎𝑐𝑡𝑜` / `Pr𝑜𝑏𝑎𝑏𝑖𝑙𝑖𝑑𝑎𝑑` | $\text{Riesgo} = \text{Probabilidad} \times \text{Impacto}$ (texto recto en ecuación) |
| **p. 40** | Tabla 7 (Ley 21.719) | `cconstatación técnica` | `constatación técnica` |
| **p. 41** | Tabla 8 (fila 1) | `Credenciales y Tokens de Acceso.` (punto sobrante) | `Credenciales y Tokens de Acceso` |
| **p. 55** | Tabla 11 (`RT-02`) | `horizontal entre organizacione)` | `horizontal entre organizaciones)` |
| **p. 57** | Tabla 11 (`RQ-08`) | `(peor caso ≤ 4,5 s y emisión única` (paréntesis abierto) | `(peor caso ≤ 4,5 s) y emisión única` |
| **p. 59** | §4.1.3 (LPR) | `con complejidad O(log n) cuya latencia empírica ... Capítulo 5)` | `con complejidad O(log n) (cuya latencia empírica ... Capítulo 5)` |
| **p. 66** | §4.2.4 (Bloque 1) | `para preservar el umbral ≤ 2 s El fragmento` | `para preservar el umbral ≤ 2 s. El fragmento` |
| **p. 72 y 79** | §4.3.4 y Tabla 14 (`RQ-07`) | `≥ 95` (sin signo de porcentaje) | `≥ 95 %` |
| **p. 73** | §4.4.2 (viñeta 3) | `patentes chilenas (≈ 107)` *(perdió el superíndice)* | `patentes chilenas (≈ 10⁷)` |
| **p. 74** | §4.4.3 (viñeta 1) | `(Nombre A.)` | `(Nombre I.)` *(unificar con pp. 51, 55, 67)* |
| **p. 78** | Tabla 14 (`RQ-02`) | `(×5,5 bajo el límite)` | `(5,5× bajo el límite)` |
| **p. 86** | §5.4 (viñeta 4) | `placa patente clonada` | `patente clonada` *(unificar terminología)* |

### `[MED-05]` Mención menor de `4 estacionamientos` (p. 2) vs. bloques del seed
- **Ubicación:** Página 2 (§1.1.1: *"los 4 estacionamientos de la sede"*) vs. datos sembrados en `prisma/seed.ts` (4 estacionamientos numerados + bloque visitas + bloque por defecto = 6 bloques).
- **Recomendación:** No requiere cambiar §1.1.1 (refleja la realidad física de la sede Viña del Mar); basta mantener claro en Anexos/§5.1 que en el laboratorio se modelan los 4 sectores principales junto con bloques auxiliares de gestión.

### `[MED-06]` Sincronización final del repositorio con lo afirmado en el informe
Antes de entregar el documento y el enlace al repositorio final, aplicar dos tareas menores en código para que el repositorio refleje al 100 % lo declarado en la Tabla 17:
1. **Eliminar los archivos legados** `qa-tests/api-tests.json` y `qa-tests/run_api_tests.py` (que apuntan a `https://httpbin.org` y ya figuran como reemplazados en `H-08`, p. 85).
2. **Cerrar `H-13` (CVE `GHSA-7589-6fvf-x4pw`):** agregar `"effect": ">=3.22.1"` en `overrides` de `pnpm-workspace.yaml` y actualizar `pnpm-lock.yaml` para que el *job* `sca` (`pnpm audit --audit-level high`) vuelva a aprobar con `0` vulnerabilidades altas/críticas en el PR hacia `main`. (Y aplicar `poweredByHeader: false` en `next.config.ts` si se opta por la alternativa recomendada en `[CRÍT-02]`).

---

## 4. Documentación Completa Propuesta para el Capítulo 8: Anexos

> **Reglas obligatorias según `docs/estructura_ciberseguridad.pdf` (Sección 8 p. 10 y Sección 11 p. 11):**
> - Aparecen **después de las Referencias, en una página nueva**.
> - Cada anexo debe tener **título, numeración correlativa y un párrafo de contexto previo** indicando qué contiene, por qué se incluye y qué requerimiento respalda.
> - **Fragmentos de código breves y representativos únicamente** (el código completo se referencia vía repositorio GitHub).
> - **Cero credenciales reales, claves activas, tokens, cadenas `DATABASE_URL` productivas ni datos personales reales** en texto o capturas.
>
> **Resolución de numeración:** En `ciberseguridad_v4.pdf` (§4.2.4, pp. 66–68), el cuerpo del informe **ya referencia explícitamente los Anexos A, B, C, D y E** para los cinco módulos críticos de código. Por lo tanto, los anexos de configuración, pruebas, escaneos y evidencias deben continuar correlativamente desde el **Anexo F hasta el Anexo K** (sin reutilizar letras A–E). Se recomienda además citar explícitamente los **Anexos F a K** desde §4.2.3, §4.2.5, §4.3.1 y §5.2.

### Mapa general de Anexos (A–K)

| Anexo | Título | Sección del informe que lo referencia | Contenido principal y origen en el repositorio |
|---|---|---|---|
| **Anexo A** | Fragmento representativo — Resolución de sesión firmada, limitación de tasa por capas y compuerta Turnstile | §4.2.4 (p. 66) *(ya citado)* | Extractos de `src/lib/session-id.ts`, `src/lib/rate-limit.ts`, `src/lib/auth-gate.ts` y `src/lib/turnstile.ts`. |
| **Anexo B** | Fragmento representativo — Cifrado autenticado AES-256-GCM con AAD e índice ciego | §4.2.4 (p. 67) *(ya citado)* | Extracto de `src/lib/crypto.ts` (`encryptField`, `decryptField`, `blindIndex`, `pseudonymRef`). |
| **Anexo C** | Fragmento representativo — Minimización en servidor y enmascaramiento | §4.2.4 (p. 67) *(ya citado)* | Extractos de `src/lib/masking.ts` (`maskPlate`, `maskName`, `maskRut`, `maskEmail`) y `src/lib/pii.ts` (`GUARD_VERDICT_KEYS`, `toGuardVerdict`). |
| **Anexo D** | Fragmento representativo — Cadena criptográfica HMAC, triggers *append-only* y roles PostgreSQL | §4.2.4 (p. 68) *(ya citado)* | Extractos de `src/lib/audit-chain.ts` (`computeChainHash`, `appendChainBatch`, `rowDigest`), triggers SQL de `20261114020000_cadena_auditoria/migration.sql` y `prisma/sql/roles.sql`. |
| **Anexo E** | Fragmento representativo — Emisión efímera de QR y consumo atómico anti-replay | §4.2.4 (p. 68) *(ya citado)* | Extractos de `src/lib/qr.ts` (`signQrToken`, `verifyQrToken`) y `src/app/api/access/route.ts` (esquema Zod discriminado + `tx.usedNonce.create`). |
| **Anexo F** | Configuración de secretos, cabeceras HTTP y política CSP con *nonce* | Agregar cita en §4.2.3 (p. 65) y §4.2.5 (p. 69) | Plantilla sanitizada `.env.example` (sin valores reales), validación de arranque (`src/instrumentation.ts` / `assertKeys`), `next.config.ts` y `src/lib/csp.ts`. |
| **Anexo G** | Pipeline DevSecOps y gobernanza de rama en GitHub (`RT-09` / `RQ-09`) | Agregar cita en §4.3.1 (p. 69) y Tabla 14 (p. 80) | Extracto de `.github/workflows/ci.yml` y `.gitleaks.toml`, las 5 capturas `docs/github protections - *.png`, salidas resumidas de `Semgrep 1.95.0` y `gitleaks v8.21.2` (+ captura PR bloqueado en `test/ci-gate` una vez ejecutada). |
| **Anexo H** | Auditoría TLS externa y escaneo dinámico OWASP ZAP Baseline (`RT-08` / `RQ-03`) | Agregar cita en §5.2 (p. 79 y Tabla 16) | Captura `docs/Qualys - SSL Labs.png` (`Grade A+ / A`), verificación HTTP/TLS y cookies `__Host-`, y resumen comparativo de **OWASP ZAP Baseline** (`Report-Only` en vivo vs. `CSP_ENFORCE=true` en laboratorio). |
| **Anexo I** | Evidencia de pruebas unitarias, matriz RBAC e integración en PostgreSQL 16 (`RQ-03`–`RQ-08`, `RQ-10`) | Agregar cita en §5.1–§5.2 | Capturas `docs/pruebas-1.tiff` y `docs/pruebas-2.tiff` (`63/63` · `599/599`), extracto de salida de `pnpm test:integration` (`5/5` · `22/22`, errores `42501`/`P0001` y microbenchmarks `[BENCHMARK Cap.5]`) y salida de `pnpm audit:verify`. |
| **Anexo J** | Evidencia de pruebas de carga (`Grafana k6`) y validación en navegador (`Playwright Chromium`) | Agregar cita en Tabla 14 y Tabla 15 (pp. 78–82) | Resúmenes de salida de `qa-tests/k6/access.js` (`20` VUs en vivo y `50` VUs estrés local), `qa-tests/k6/lpr.js` (`20 req/s`, `10` cámaras), cronometraje `RQ-02` (`30` lecturas), `RQ-08` (`3` ciclos `sigte:lpr-offline-shown`) y auditoría `CSP_ENFORCE=true` (`0` errores en 7 rutas). |
| **Anexo K** | Muestras anonimizadas de telemetría forense, minimización de caseta y simulación de retención (`RQ-03`, `RQ-07`, `RT-05`) | Agregar cita en §4.3.4 y §5.2 | Payloads JSON reales (datos sintéticos del seed) de: `GET /api/access/lookup` (rol `GUARD`), `GET /api/platform/security-events` (referencias HMAC sin PII/IP en claro) y `POST /api/platform/retention` (`dryRun: true`). |

---

### Detalle de contenido para redactar cada anexo en `ciberseguridad_v5.pdf`

#### Anexo A — Resolución de sesión firmada, limitación de tasa por capas y compuerta Turnstile
- **Contexto previo a incluir:** Explica que este anexo respalda `RT-07` y §4.2.4, demostrando cómo el servidor elimina la dependencia de la dirección IP (NAT universitario) y de cabeceras falsificables del cliente (`x-session-id`), operando en cuatro capas sobre PostgreSQL (`RateLimitCounter`) y verificando Cloudflare Turnstile sin `remoteip` ni bloqueo temporal de cuentas.
- **Fragmentos representativos a incluir (breves):**
  1. `sessionRefFrom()` y `verifyAnonCookie()` de `src/lib/session-id.ts` (verificación HMAC en tiempo constante con `ANON_COOKIE_KEY`).
  2. `captchaRequired()` y sentencia SQL atómica `INSERT INTO "RateLimitCounter" ... ON CONFLICT (key) DO UPDATE` de `src/lib/rate-limit.ts`.
  3. Bloque de decisión de `authGate()` en `src/lib/auth-gate.ts` (cuota `AUTH`, HTTP `403 CAPTCHA_REQUIRED` sin exponer `sessionId`, y fallo cerrado HTTP `503` si Turnstile no responde en `3 s`).

#### Anexo B — Cifrado autenticado AES-256-GCM con AAD e índice ciego con ámbito
- **Contexto previo a incluir:** Respalda `RT-04`, `RQ-10` y §4.2.4, evidenciando el formato versionado `v1:<keyId>:<iv>:<ct>:<tag>`, la exigencia explícita de etiqueta GCM de `16` bytes (`authTagLength: 16`, hallazgo `H-02`), la ligadura AAD por fila/campo y la derivación de índices ciegos por organización y referencias HMAC.
- **Fragmento representativo a incluir:** `encryptField()`, `decryptField()`, `blindIndex()` y `pseudonymRef()` de `src/lib/crypto.ts` (~35 líneas).

#### Anexo C — Minimización en servidor y enmascaramiento de registros secundarios
- **Contexto previo a incluir:** Respalda `RT-03`, `RQ-03` y §4.2.4, mostrando la separación entre el enmascaramiento aplicado a notificaciones/auditoría (`maskPlate`, `maskEmail`) y la lista permitida de campos (`GUARD_VERDICT_KEYS`) devuelta a la PWA de portería (`toGuardVerdict`), verificada automáticamente por `src/app/api/guard-allowlist.test.ts` (`8/8`).
- **Fragmentos representativos a incluir:** `maskPlate()` y `maskName()` de `src/lib/masking.ts`, junto con `GUARD_VERDICT_KEYS` y `toGuardVerdict()` de `src/lib/pii.ts` (~30 líneas).

#### Anexo D — Cadena criptográfica `SecurityAuditLog`, *triggers* *append-only* y privilegios PostgreSQL
- **Contexto previo a incluir:** Respalda `RT-06`, `RQ-04` y §4.2.4–§4.2.5, combinando los tres niveles de defensa en profundidad de las bitácoras: encadenamiento HMAC serializado con `pg_advisory_xact_lock(727274)` y *digests* versionados (`rowDigest`), *triggers* SQL en PostgreSQL que impiden mutaciones/borrados prematuros, y revocación de privilegios al rol aplicativo `sigte_app`.
- **Fragmentos representativos a incluir:**
  1. `computeChainHash()`, `appendChainBatch()` y `rowDigest()` de `src/lib/audit-chain.ts` (~30 líneas).
  2. Funciones `sigte_forbid()`, `sigte_append_only_guard()` y `sigte_infraction_guard()` de `prisma/migrations/20261114020000_cadena_auditoria/migration.sql` (~35 líneas).
  3. Sentencias `REVOKE` sobre `sigte_app` de `prisma/sql/roles.sql` (~12 líneas, censurando cualquier contraseña).

#### Anexo E — Emisión efímera de códigos QR y consumo atómico anti-replay
- **Contexto previo a incluir:** Respalda `RT-01`, `RQ-05` y §4.2.4, demostrando el rechazo estricto de `alg: none` y tokens de otras organizaciones en `src/lib/qr.ts`, la unión discriminada de Zod que exige `qrToken` en `POST /api/access` (hallazgo `H-03`) y la inserción atómica de `jti` en `UsedNonce` dentro de la misma transacción de `AccessLog` (HTTP `409 QR_REPLAY` ante colisión `P2002`).
- **Fragmentos representativos a incluir:** `verifyQrToken()` de `src/lib/qr.ts` y bloque transaccional `tx.usedNonce.create()` + esquema `accessSchema` de `src/app/api/access/route.ts` (~35 líneas).

#### Anexo F — Configuración sanitizada de entorno, validación de arranque y política CSP
- **Contexto previo a incluir:** Respalda `RT-08`, §4.2.3 y §4.2.5 (dado que en `ciberseguridad_v4.pdf` se omitió el antiguo Código 1 en el cuerpo principal), documentando las variables de entorno segregadas sin ningún secreto real, el fallo temprano en `src/instrumentation.ts` (`assertKeys` + `assertDatabaseTls`), las cabeceras de `next.config.ts` y la generación dinámica de CSP con *nonce* en `src/lib/csp.ts`.
- **Contenido a incluir:** Plantilla `.env.example` (usando únicamente placeholders `<64 hex>` / `<site key>`), `src/instrumentation.ts` (13 líneas) y `buildCsp()` de `src/lib/csp.ts` (20 líneas).

#### Anexo G — Evidencia de pipeline DevSecOps y reglas de protección en GitHub (`RT-09` / `RQ-09`)
- **Contexto previo a incluir:** Respalda §4.3.1 y Tabla 14 (`RQ-09`), acreditando la ejecución automatizada de los 5 *jobs* obligatorios (`test`, `integration`, `sca`, `secrets`, `sast`) y el bloqueo efectivo de fusiones directas a `main`.
- **Evidencias a incluir:**
  1. **Capturas ya disponibles en el repositorio:**
     - `docs/github protections - ruleset.png` (*Ruleset "Protección main" — Active*).
     - `docs/github protections - target.png` (*Target branch: `main`*).
     - `docs/github protections - pull requests,  status check, block force pushes.png` (*Require PR, status checks y bloqueo de force pushes*).
     - `docs/github protections - requires status check to pass.png` (*5 checks obligatorios: `test`, `integration`, `sca`, `secrets`, `sast`*).
     - `docs/github protections -  restrict deletions.png` (*Restricción de borrado de rama*).
  2. **Extractos de salida de herramientas:**
     - `Semgrep 1.95.0`: `Ran 292 rules on 333 files: 0 findings.`
     - `gitleaks v8.21.2`: `66 commits scanned in 1.25s — no leaks found.`
     - `pnpm audit --audit-level high`: resumen de remediación `26 → 0` y detección proactiva de `GHSA-7589-6fvf-x4pw` (`H-13`).
  3. **Captura complementaria recomendada:** ejecución fallida en GitHub Actions de la rama temporal negativa `test/ci-gate` bloqueando la fusión del PR (en caso de ejecutarse antes de la entrega final).

#### Anexo H — Evidencia de auditoría TLS externa y escaneo DAST (`RT-08` / `RQ-03`)
- **Contexto previo a incluir:** Respalda §5.2 y Tabla 16, acreditando el cumplimiento de seguridad en tránsito, cabeceras defensivas, ausencia de divulgación de PII y comportamiento de la política CSP en modo bloqueante.
- **Evidencias a incluir:**
  1. **Captura ya disponible:** `docs/Qualys - SSL Labs.png` (`sigte-web-app.vercel.app`, `27-nov-2026 00:03:33 UTC`, **`Grade A+`** en `216.198.79.131` y **`Grade A`** en `64.29.17.131`).
  2. **Resumen comparativo de OWASP ZAP Baseline:**
     - Despliegue en vivo (`https://sigte-web-app.vercel.app`, `CSP_ENFORCE="false"`): `FAIL: 0 | PASS: 61 | WARN: 7` (con `10062 PII Disclosure: PASS`, `10035 HSTS: PASS`, `10020 XFO: PASS`, `10021 nosniff: PASS`, `10063 Permissions-Policy: PASS`).
     - Laboratorio local (`CSP_ENFORCE="true"`): `FAIL: 0 | PASS: 63 | WARN: 5`, confirmando el paso a **`PASS`** de la regla `10038` (*Content Security Policy Header Not Set*).

#### Anexo I — Evidencia de pruebas unitarias, matriz RBAC e integración en PostgreSQL 16 (`RQ-03`–`RQ-08`, `RQ-10`)
- **Contexto previo a incluir:** Respalda §5.1 y §5.2, evidenciando la ejecución íntegra de las pruebas automatizadas sin fallos, el rechazo a nivel de motor PostgreSQL sobre `sigte_app` y los tiempos medidos en los microbenchmarks de las hipótesis de diseño.
- **Evidencias a incluir:**
  1. **Capturas ya disponibles:** `docs/pruebas-1.tiff` y `docs/pruebas-2.tiff` (convertidas a PNG/JPEG para inserción ligera en Word: `Test Files 63 passed (63) | Tests 599 passed (599)`).
  2. **Extracto de salida de `pnpm test:integration` (`5/5` archivos · `22/22` pruebas en `5,98 s`):**
     - `Unique constraint failed on the fields: (jti)` (`1 × 201` y `19 × 409 QR_REPLAY`).
     - `Code: 42501. permission denied for table AccessLog / SecurityAuditLog` y `Code: P0001. SIGTE: AccessLog dentro del periodo de retención`.
     - `[BENCHMARK Cap.5] Blind Index (meta ≤ 15 ms): { avg: 0.76, p50: 0.73, p95: 1.01, max: 1.46 }`
     - `[BENCHMARK Cap.5] UsedNonce insert (meta ≤ 5 ms): { avg: 0.75, p50: 0.7, p95: 1.04, max: 1.26 }`
  3. **Salida JSON de `pnpm audit:verify`:** `chain.valid: true`, `rows.valid: true`, `mismatches: []`, `missing: []`.

#### Anexo J — Evidencia de pruebas de carga (`Grafana k6`) y mediciones en navegador real (`Playwright Chromium`)
- **Contexto previo a incluir:** Respalda `RQ-01`, `RQ-02`, `RQ-08` y Tabla 15, adjuntando los bloques de resumen emitidos por `k6` sobre la cabecera `Server-Timing` y los registros de `Performance API` y consola de Chromium.
- **Evidencias a incluir:**
  1. **Bloque `TOTAL RESULTS` de `qa-tests/k6/lpr.js`** (`20 req/s` × `30 s`, `10` cámaras, `601` peticiones, `0,00 %` fallos, `server_timing_app: avg=20.35ms med=19ms p(95)=31.5ms max=80.59ms`).
  2. **Bloque `TOTAL RESULTS` de `qa-tests/k6/access.js` en vivo** (`20` VUs × `30 s`, Vercel + Neon, `520` peticiones, `0,00 %` fallos, `server_timing_app: avg=44.55ms med=40.1ms p(95)=82.94ms`).
  3. **Bloque `TOTAL RESULTS` de `qa-tests/k6/access.js` en estrés local** (`50` VUs × `30 s`, `1 262` peticiones, `0,00 %` fallos, `server_timing_app: med=28.5ms p(95)=134.77ms max=4.65s`).
  4. **Salida de Playwright Chromium:** estadísticas de `30` lecturas `RQ-02` (`P95 = 358 ms`, `max = 366 ms`), 3 ciclos consecutivos de `RQ-08` (`3 873 ms`, `4 085 ms`, `3 794 ms`, `bannerVisible: true`) y resultado `0 errors` en las 7 rutas de los 4 roles bajo `CSP_ENFORCE=true`.

#### Anexo K — Muestras anonimizadas de respuestas JSON minimizadas, telemetría forense y depuración (`RQ-03`, `RQ-07`, `RT-05`)
- **Contexto previo a incluir:** Respalda el principio de Privacidad por Diseño (Ley N° 21.719), evidenciando sobre datos 100 % sintéticos la estructura exacta de las tramas devueltas a caseta, la seudonimización HMAC de eventos de seguridad y la simulación `dryRun` de retención.
- **Muestras JSON sintéticas a incluir:**
  1. Respuesta real de `GET /api/access/lookup?plate=AABB12` como `GUARD` (solo `verdict` con las 7 claves de `GUARD_VERDICT_KEYS`, sin RUT, correo, credencial, rol ni infracciones).
  2. Extracto anonimizado de `GET /api/platform/security-events` (mostrando `type`, `severity`, `sessionRef`, `actorRef`, `ipRef` en formato SHA-256 de 64 hex, `route` y `detail` sin PII).
  3. Respuesta real de `POST /api/platform/retention` con `{ "dryRun": true }` mostrando los cortes exactos de 3 años (`AccessLog`, `Infraction`, `AuditLog`) y 1 año (`shortTerm`) más los conteos por entidad.

---

## 5. Lista de Verificación Final para Emitir `ciberseguridad_v5.pdf`

- [ ] Completar **Resumen** (≤ 200 palabras), **Agradecimientos** (≤ 10 líneas), **Capítulo 6 (Conclusiones y trabajo futuro)** y **Capítulo 7 (Referencias en formato IEEE)**.
- [ ] Reemplazar **Figura 1** (p. 7) eliminando SSO Microsoft, WebSockets, gRPC, RTSP y servicio externo QR; corregir **Figura 2** (`NO es frontera RBAC`, cuota LPR fuera de `authGate`, sin solapamientos) y **Figura 3** (`lpr)` sin salto roto).
- [ ] Corregir las contradicciones de código: `next.config.ts` (`poweredByHeader: false`, `CRÍT-02`), `next build --webpack` en §1.1.3 (`CRÍT-03`), derechos del titular en §2.2.4 (`CRÍT-04`), Resend sin *"avisos"* en §1.1.3 (`ALTO-03`), `SIGTE-GENESIS-v1` en §4.1.3 (`ALTO-06`) y `H-13`/limpieza `qa-tests/` (`MED-06`).
- [ ] Actualizar §4.2 (p. 62), alinear Tabla 5 (`RT-08`) y Tabla 6 (`RQ-01`, `RQ-08`), y resolver la referencia huérfana **`P-01`** en Tabla 14 (`RQ-09`).
- [ ] Incorporar en Capítulo 5: subapartado numérico de `RT-07`/`RT-08`, **Tabla de las 5 dimensiones** (pauta p. 9) y **Matriz Mínima de Trazabilidad** (pauta p. 10), corrigiendo `[url](url)`, `Muestra (nnn)`, `1, 130`, `≤` en Tabla 15 y `"registros"` en p. 82.
- [ ] Agregar **`Fuente: elaboración propia.`** a **todas las tablas (1–17+)** y **todas las figuras (1–3)**, y asegurar mención previa en texto antes de cada figura.
- [ ] Corregir las erratas puntuales de `[MED-04]` (en especial **`10⁷`** en p. 73, `≥ 95 %` en pp. 72 y 79, paréntesis en pp. 57 y 59, y `"He de aclarar"` en p. 19).
- [ ] Redactar el **Capítulo 8 (Anexos A–K)** en nueva página tras las Referencias siguiendo la estructura de la Sección 4 de este documento y verificando **cero secretos reales**.
