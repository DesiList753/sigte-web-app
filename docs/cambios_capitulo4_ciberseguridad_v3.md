# Cambios al Capítulo 4 («Diseño e implementación») de `ciberseguridad_v3.pdf`

> **Documento intervenido:** `docs/ciberseguridad_v3.pdf`, Capítulo 4 (páginas 50–67).
> **Pauta guía:** `docs/estructura_ciberseguridad.pdf` (Sección 4 en pp. 7–8; Secciones 10 y 11 en pp. 10–11).
> **Fuente de verdad técnica:** implementación real del marco de ciberseguridad en la rama `feat/seguridad` del repositorio `sigte-web-app` (Next.js 16.4.3, React 19.2.8, Prisma 6.19.3, PostgreSQL 16, Zod 4.6.7, `jose` 6.2.4, 25 migraciones, 63 suites / 599 pruebas unitarias y 5 suites / 22 pruebas de integración).
> **Convención de lectura:** cada cambio se presenta con su ubicación exacta (sección, página del PDF y párrafo/viñeta/tabla/figura/código) en formato **Dice / Debe decir**. Las incorporaciones nuevas se marcan explícitamente como **`[AGREGAR PÁRRAFO NUEVO]`**, **`[AGREGAR VIÑETA NUEVA]`**, **`[AGREGAR TABLA NUEVA]`**, **`[AGREGAR BLOQUE NUEVO]`** o **`[AGREGAR SUBSECCIÓN NUEVA]`**.

---

## Alineación con `estructura_ciberseguridad.pdf` (pp. 7–8 y 10–11)

| Requisito de la pauta departamental | Estado en `ciberseguridad_v3.pdf` (pp. 50–67) | Cómo se subsana en este documento |
|---|---|---|
| **§4.1 Diseño de la solución:** diagrama general, flujos de autenticación/autorización, puntos de control, componentes protegidos y límites de confianza. | Falta explicitar flujos de autenticación/autorización y límites de confianza; Figura 2 desactualizada (TLS 1.3 exclusivo, 3 roles, sin Turnstile/Neon/Vercel/roles BD). | Se actualiza el texto introductorio, se agrega un párrafo explícito de flujos y fronteras de confianza, y se rediseña la **Figura 2** con fuente. |
| **§4.1.1 Arquitectura y componentes:** explicar aplicación, API, BD, contenedores, identidad, logging, escáneres y servicios usados. | Conserva versión antigua (`withAuth`, `CAPTCHA matemático`, `x-session-id`, BD solo Docker, sin servicios cloud/externos ni tablas de seguridad). | Se corrigen todas las capas según la arquitectura real (Vercel + Neon + Docker laboratorio + `src/proxy.ts` + Route Handlers + tablas de seguridad) y se agrega la capa de servicios externos. |
| **§4.1.2 Controles implementados:** detallar controles reales; para cada control explicar **qué riesgo reduce, dónde se implementa y cómo será validado**. | Tabla 11 desactualizada (rutas/archivos inexistentes, sin `RT-08` ni `RQ-08`, sin columna de validación ni fuente). | Se reemplaza la **Tabla 11** completa incluyendo `RT-01` a `RT-09` + `RQ-08`, ubicación real en código y la columna **Mecanismo de validación**, más pie de fuente. |
| **§4.1.3 Integración con el sistema general:** endpoints, middleware, servicios, BD, pipelines y tabla de endpoints/reglas. | Describe `proxy.ts` con RBAC/CAPTCHA, `O(1)` en LPR, rutas inexistentes (`/api/admin/pruning`, `POST /api/qr`) y `patenteEnmascarada` en caseta. | Se corrigen todos los mecanismos, se incorporan borrado lógico y retención/cron, y se reemplaza la **Tabla 12** con los endpoints reales. |
| **§4.2 Codificación, configuración y desarrollo:** módulos, estructura real, ramas, secretos, dependencias, laboratorio y fragmentos breves representativos. | Figura 3 con archivos ficticios, "84 pruebas", `Squash and Merge`, Código 1 con claves débiles y `NEXTAUTH_SECRET`, Códigos 2–6 obsoletos. | Se reemplaza la **Figura 3**, se agrega la **Tabla 13** (inventario de módulos de seguridad), se actualizan ramas/secretos/despliegue y se sustituyen los **Códigos 1–6** + se agrega el **Código 7** (QR anti-replay). |
| **§4.3 Integración con otros componentes o herramientas:** CI/CD, escáneres, servicios cloud, repositorios, logs, gestores de secretos. | Afirma que `tsc`/ESLint son SAST, cita `scripts/security-audit.mjs` y `src/lib/resilience.ts`, y omite servicios cloud (Vercel, Neon, Turnstile, Resend). | Se corrigen §4.3.1–§4.3.4 (`Semgrep`, `pnpm audit`, `gitleaks`, `integration`, LPR `3,5 s + 1 s`, `pseudonymRef`) y se agrega **§4.3.5** para servicios cloud y externos. |
| **§4.4 Consideraciones éticas y de autorización:** entorno autorizado/laboratorio, resguardo/simulación de datos sensibles, proporcionalidad. | Cita `scripts/seed.ts`, `src/lib/pruning.ts`, "patente enmascarada" en caseta y solo laboratorio local. | Se sincroniza con `prisma/seed.ts`, `src/lib/retention.ts`, patente completa en caseta (Decisión D7) y los dos entornos autorizados (laboratorio Docker + despliegue de pruebas con datos sintéticos). |
| **§10–§11 Formato y precisión técnica:** fuente en tablas/figuras, mención previa en texto, distinguir autenticación/autorización y seudonimización/enmascaramiento, evitar *"enforzamiento"* y unificar *"patente"*. | Figuras/tablas sin fuente, mezcla *"placa patente"*/*"matrícula"*, usa *"enforzamiento"*, llama *"seudonimización"* al enmascaramiento. | Corregido transversalmente en todo el Capítulo 4. |

---

## 4.1 Diseño de la solución de seguridad

### Página 50 — §4.1, Párrafo 1

**Dice:**
> El diseño de seguridad para la plataforma S.I.G.T.E. aborda de manera sistemática los riesgos derivados de la validación vehicular multimodal y la correlación centralizada de identidades, patentes y bitácoras. La solución se articula bajo los paradigmas de Security by Design y Privacy by Design (PbD), estructurando perímetros de confianza formales y desacoplando la lógica de mitigación criptográfica, la autorización perimetral en servidor y la gobernanza de la persistencia de datos.

**Debe decir:**
> El diseño de seguridad para la plataforma multi-organización S.I.G.T.E. aborda de manera sistemática los riesgos derivados de la validación vehicular multimodal (código QR efímero, patente, credencial institucional opcional y cámaras LPR), el aislamiento entre organizaciones y la correlación centralizada de identidades, patentes y bitácoras. La solución se articula bajo los paradigmas de *Security by Design* y *Privacy by Design* (PbD), estableciendo límites de confianza explícitos y separando en capas independientes el endurecimiento perimetral, la autenticación y autorización en servidor, el tratamiento criptográfico de datos personales y la gobernanza inmutable de la persistencia.

### `[AGREGAR PÁRRAFO NUEVO]` — Página 50, §4.1, después del Párrafo 1 (antes de §4.1.1)

> *Motivo (`estructura_ciberseguridad.pdf`, §4.1, p. 7): el diseño debe explicitar los flujos de autenticación y autorización, los puntos de control, los componentes protegidos y los límites de confianza.*

**Agregar:**
> Para evitar puntos únicos de falla en el control de acceso, la solución distingue formalmente entre **autenticación** (verificación criptográfica de la identidad de una persona o de un dispositivo LPR) y **autorización** (evaluación de rol, membresía activa, organización y características habilitadas por plan en cada operación). Toda solicitud atraviesa cuatro fronteras de confianza sucesivas: (1) el borde no confiable (navegadores PWA y nodos LPR sobre HTTPS/TLS 1.2+), (2) el interceptor de navegación y cabeceras (`src/proxy.ts`), (3) la frontera real de autorización y lógica de negocio en cada *Route Handler* del servidor (`withTenant`, `withPlatform`, `withAccount` y `withLprDevice`) —revalidando siempre la membresía contra la base de datos—, y (4) la frontera de persistencia en PostgreSQL 16, donde las credenciales se segregan entre un rol aplicativo restringido (`sigte_app`) y un rol propietario reservado exclusivamente para migraciones. La interacción entre estas fronteras y los servicios externos de soporte se sintetiza en la Figura 2.

---

## 4.1.1 Arquitectura y componentes

### Página 50 — §4.1.1, Párrafo introductorio

**Dice:**
> La arquitectura de seguridad delimita el sistema en tres capas lógicas principales:

**Debe decir:**
> La arquitectura de seguridad organiza los componentes técnicos del sistema en tres capas lógicas principales, complementadas por un conjunto acotado de servicios externos de soporte y aseguramiento continuo:

### Página 50 — §4.1.1, Capa Perimetral, Subviñeta 1 (*Nodos de Captura Vehicular / LPR*)

**Dice:**
> o Nodos de Captura Vehicular / LPR: Dispositivos y cámaras IP de portería encargados del reconocimiento óptico de patentes. Transmiten las lecturas capturadas mediante peticiones cifradas (HTTPS/TLS) hacia las interfaces del backend.

**Debe decir:**
> - **Nodos de Captura Vehicular / LPR:** Dispositivos y cámaras IP de portería encargados del reconocimiento óptico de patentes. Operan sin sesión de usuario, autenticándose máquina a máquina (M2M) mediante una clave dedicada de 256 bits por dispositivo y organización (`X-LPR-API-Key`, entidad `LprDevice`), y transmiten tanto las capturas (`POST /api/access/lpr`) como latidos periódicos de disponibilidad cada 2 segundos (`POST /api/access/lpr/heartbeat`) sobre HTTPS con TLS 1.2 o superior (TLS 1.3 preferente).

### Página 51 — §4.1.1, Capa Perimetral, Subviñeta 2 (*Clientes PWA*)

**Dice:**
> o Clientes PWA (Conductores y Guardias): Aplicaciones web progresivas desarrolladas en React 19 y Next.js 16. Para el personal de portería, la interfaz opera en modo enfocado (Focus Mode), adaptada operativamente para mitigar la sobreexposición visual de datos personales en caseta.

**Debe decir:**
> - **Clientes PWA (Conductores, Guardias y Administradores):** Aplicaciones web progresivas desarrolladas en React 19.2 y Next.js 16.4 que atienden los cuatro roles del sistema (`USER`, `GUARD`, `ADMIN` y `SUPER_ADMIN`), además del portal de cuenta personal sin organización (`/cuenta`) para gestionar solicitudes de ingreso e invitaciones. Para el personal de portería (`/guard`), la interfaz opera en modo enfocado (*Focus Mode*), mostrando únicamente el veredicto de acceso, el nombre minimizado del titular (`Nombre I.`), la patente completa, la descripción del vehículo (marca, modelo y color) y el bloque asignado, suprimiendo RUT, correo, credencial, rol e infracciones.

### Página 51 — §4.1.1, Capa de Servicios, Subviñeta 1 (*API Routes y Middlewares en Next.js*)

**Dice:**
> o API Routes y Middlewares en Next.js: Punto de entrada a la zona protegida. Utiliza funciones de orden superior (higher-order functions, como withAuth) para interceptar peticiones, validar esquemas de entrada fuertemente tipados mediante Zod, gestionar cookies de sesión seguras (httpOnly, SameSite=Lax) y aplicar políticas de control de acceso basado en roles (RBAC). Integra un middleware perimetral de limitación de tasa discriminado exclusivamente por sesión activa (sessionId), el cual, tras registrar 2 intentos fallidos consecutivos sobre dicha sesión, intercepta las peticiones subsecuentes exigiendo la resolución obligatoria de un desafío interactivo (CAPTCHA), evitando así la denegación de servicio por bloqueo de IP compartida en la red institucional.

**Debe decir:**
> - **Route Handlers e Interceptor en Next.js (`src/lib/api.ts` y `src/proxy.ts`):** Constituyen la frontera de control del backend serverless. Cada *Route Handler* aplica funciones de orden superior especializadas (`withTenant` para operaciones de organización, `withPlatform` para administración global de plataforma, `withAccount` para la cuenta personal y `withLprDevice` para cámaras LPR) que revalidan la sesión, la membresía activa y el rol contra la base de datos en cada petición, exigen parámetros UUID v4 válidos (respondiendo HTTP 400 ante identificadores mal formados) y validan los cuerpos de entrada con esquemas estrictos de Zod (`parseJson` y `validate`). El interceptor `src/proxy.ts` cumple tres tareas acotadas: emite la cookie firmada de sesión anónima (`__Host-sigte_anon`), genera la cabecera CSP con *nonce* por petición y redirige la navegación de páginas protegidas; deliberadamente **no** se considera frontera de autorización para mitigar vulnerabilidades de evasión de middleware en Next.js (`CVE-2025-29927`). Por su parte, la contención anti-abuso opera sin depender de la dirección IP (NAT universitario) mediante un modelo de cuatro capas persistido en PostgreSQL (`src/lib/rate-limit.ts` y `src/lib/auth-gate.ts`) con desafío **Cloudflare Turnstile** solo en endpoints públicos interactivos, sin bloqueo temporal de cuentas y sin exigir CAPTCHA a las operaciones del guardia en caseta.

### Página 51 — §4.1.1, Capa de Servicios, Subviñeta 2 (*Módulo de Autenticación e Identidad*)

**Dice:**
> o Módulo de Autenticación e Identidad: Implementación nativa basada en el estándar JSON Web Token (JWT) mediante la librería criptográfica jose, complementada con funciones de derivación de claves seguras con bcryptjs (factor de trabajo / coste de salt = 10) y delegación hacia el middleware de desafío CAPTCHA por sesión ante intentos fallidos reiterados.

**Debe decir:**
> - **Módulo de Autenticación e Identidad (`src/lib/jwt.ts`, `src/lib/auth.ts` y `src/lib/auth-gate.ts`):** Implementación propia de sesiones basada en JSON Web Token (JWT) con firma HS256 mediante la librería `jose`, validando estrictamente algoritmo (`algorithms: ["HS256"]`), emisor (`iss`), audiencia (`aud`), expiración y un identificador de sesión (`sid` UUID v4). El token se transporta en la cookie `__Host-sigte_session` (`HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`, sin atributo `Domain` en producción), con vigencia diferenciada de **12 horas** para roles operativos (`GUARD`, `ADMIN` y `SUPER_ADMIN`) y **7 días** para conductores (`USER`). Las contraseñas se resguardan con `bcryptjs` (coste 10) y, en cada petición a rutas protegidas, `resolveActor()`/`resolveAccount()` revalidan en PostgreSQL que el usuario y su membresía sigan activos y con el mismo rol. Ante fallos repetidos en los endpoints públicos de autenticación, la compuerta `authGate()` exige la verificación en servidor de Cloudflare Turnstile (`src/lib/turnstile.ts`) sin bloquear temporalmente la cuenta.

### Página 51 — §4.1.1, Capa de Servicios, Subviñeta 3 (*Servicio de Emisión y Validación de Códigos QR*)

**Dice:**
> o Servicio de Emisión y Validación de Códigos QR: Generador y validador de Tokens efímeros autenticados mediante HMAC-SHA256, con una ventana de vigencia temporal estricta de 5 minutos (𝑇𝑇𝐿 ≤ 5 min ) y comparación de firmas en tiempo constante (timingSafeEqual) para prevenir ataques de canal lateral por análisis de tiempo.

**Debe decir:**
> - **Servicio de Emisión y Validación de Códigos QR (`src/lib/qr.ts`):** Emite y verifica tokens JWT efímeros firmados con HS256 mediante `jose` empleando una clave independiente (`QR_SECRET`), encabezado `{ alg: "HS256", typ: "sigte-qr+jwt" }`, audiencia dedicada (`aud: "sigte.qr"`), organización (`org`), identificador único `jti` (UUID v4) y vigencia estricta de 5 minutos ($TTL \le 5\ \text{min}$, tolerancia de reloj de 5 s). La verificación rechaza cualquier algoritmo distinto de HS256 (incluyendo `alg: none`), compara la firma en tiempo constante mediante `jose`, exige coincidencia exacta con la organización del guardia y delega el consumo atómico de un solo uso a la tabla `UsedNonce` al registrar el acceso.

### Página 51 — §4.1.1, Capa de Persistencia, Subviñeta 1 (*Motor Relacional PostgreSQL 16 Contenerizado*)

**Dice:**
> o Motor Relacional PostgreSQL 16 Contenerizado: Base de datos desplegada en contenedor Docker aislado (postgres:16-alpine), administrada mediante Prisma ORM. Implementa una estrategia integral de seudonimización mediante identificadores universales únicos opacos y pseudoaleatorios (UUID v4 según RFC 9562) en todos los modelos del sistema relacional (id String @id @default(uuid())), desacoplando de manera transversal los datos de identidad civil de conductores, guardias, administradores de organización y administradores de plataforma respecto a las bitácoras operativas y transaccionales para prevenir la enumeración secuencial y la correlación directa en caso de brechas.

**Debe decir:**
> - **Motor Relacional PostgreSQL 16 (Neon en despliegue y Docker en laboratorio):** Base de datos gestionada en Neon (cifrado de volumen AES-256 en reposo y conexiones obligatorias con `sslmode=require`) para el entorno desplegado, y replicada localmente y en CI mediante la imagen oficial contenerizada `postgres:16-alpine`. Administrada con Prisma ORM 6.19 bajo separación de credenciales: `DATABASE_URL` conecta a la aplicación con el rol restringido `sigte_app`, mientras que `DIRECT_URL` reserva el rol propietario exclusivamente para migraciones (`prisma migrate deploy`) y aplicación de privilegios (`prisma/sql/roles.sql`). Todos los modelos emplean claves primarias y foráneas UUID v4 nativas (`@id @default(uuid()) @db.Uuid`, conforme a RFC 9562) para evitar la enumeración secuencial, complementadas con cifrado de columna AES-256-GCM con datos asociados (AAD) e índice ciego HMAC-SHA256 para patentes y RUT (`src/lib/crypto.ts` y `src/lib/pii.ts`), además de borrado lógico (`archivedAt`) en vehículos y bloques con restricciones `onDelete: Restrict` sobre las tablas probatorias.

### Página 51 — §4.1.1, Capa de Persistencia, Subviñeta 2 (*Tablas de Auditoría y Control de Acceso*)

**Dice:**
> o Tablas de Auditoría y Control de Acceso (AccessLog e Infraction): Bitácoras transaccionales que preservan el historial de tránsitos, la modalidad de acceso (QR o PLATE) y las infracciones cursadas por los inspectores en terreno.

**Debe decir:**
> - **Tablas Probatorias y de Seguridad (`AccessLog`, `Infraction`, `AuditLog`, `SecurityAuditLog`, `SecurityEvent`, `UsedNonce`, `RateLimitCounter` y `LprDevice`):** Las bitácoras operativas registran tránsitos vehiculares en las cuatro modalidades soportadas (`QR`, `PLATE`, `CARD` y `MANUAL`), infracciones y acciones administrativas; todas se protegen mediante *triggers* SQL *append-only* y revocación de privilegios sobre `sigte_app`. Sobre ellas se superpone la cadena criptográfica global `SecurityAuditLog` (sin claves foráneas, de solo anexión), junto con las tablas dedicadas a telemetría forense seudonimizada (`SecurityEvent`), consumo atómico anti-replay (`UsedNonce`), contadores del limitador de tasa por capas (`RateLimitCounter`) y credenciales de cámaras perimetrales (`LprDevice`).

### `[AGREGAR VIÑETA NUEVA]` — Página 51, §4.1.1, al final de la lista (antes de la Figura 2)

> *Motivo (`estructura_ciberseguridad.pdf`, §4.1.1, p. 7): la arquitectura debe cubrir todos los componentes técnicos efectivamente utilizados en el proyecto.*

**Agregar:**
> - **Capa de Servicios Externos, Orquestación y Aseguramiento Continuo:**
>   - **Vercel (Hospedaje Serverless y Vercel Cron):** Ejecuta la aplicación Next.js con terminación TLS 1.2/1.3, custodia las variables de entorno clasificadas como *Sensitive* y dispara diariamente la tarea programada de depuración de datos (`GET /api/cron/pruning`, `0 7 * * *` UTC en `vercel.json`).
>   - **Cloudflare Turnstile:** Servicio externo de desafío anti-automatización invocado por el backend (`src/lib/turnstile.ts`) sin reenviar la dirección IP del usuario, con política de fallo cerrado (HTTP 503) ante indisponibilidad.
>   - **Resend:** Servicio de correo transaccional utilizado para enviar enlaces de restablecimiento de contraseña e invitaciones de un solo uso cuyos tokens se persisten únicamente como *hash* SHA-256.
>   - **GitHub Actions y Dependabot:** Plataforma de integración continua y control de cadena de suministro que ejecuta pruebas unitarias, integración sobre PostgreSQL real, SAST (`Semgrep`), SCA (`pnpm audit`) y escaneo de secretos (`gitleaks`) como verificaciones obligatorias antes de fusionar en `main`.

### Páginas 51–52 — Figura 2 (*Diagrama de arquitectura de seguridad de Red y Cloud*)

**Dice (diagrama actual en p. 52 y título en p. 51):**
> Figura 2. Diagrama de arquitectura de seguridad de Red y Cloud *(el diagrama muestra 4 flechas etiquetadas «HTTPS / TLS 1.3», «RBAC Guard: Validación de roles: Conductor, Guardia, Admin», «Rate Limiter: Session-based Rate Limiter & CAPTCHA Trigger (Threshold: 2 failed attempts)», «Next.js 16 API Gateway / Middlewares (Proxy Convention)», sin servicios externos, sin separación de roles BD ni tablas de seguridad completas, y sin pie de fuente).*

**Debe decir (ajustes obligatorios al diagrama, título y pie):**
> Reemplazar el diagrama de la Figura 2 incorporando:
> 1. En **Zona No Confiable (Untrusted Edge)**: los enlaces etiquetados como **`HTTPS / TLS 1.2+ (TLS 1.3 preferente)`**; las cuatro vistas PWA (`USER`, `GUARD Focus Mode`, `ADMIN`, `SUPER_ADMIN` y `/cuenta`) y los **Nodos LPR** autenticados mediante cabecera `X-LPR-API-Key` + *heartbeat* cada 2 s.
> 2. En **Frontera Serverless / API (Vercel — Next.js 16.4)**: separar claramente **`src/proxy.ts`** (solo cookie `__Host-sigte_anon`, CSP con *nonce* y redirección de páginas; anotar que **no** es frontera RBAC) de los **Route Handlers protegidos** (`withTenant`, `withPlatform`, `withAccount`, `withLprDevice`) con validación Zod/UUID v4, compuerta **`authGate`** (limitador de 4 capas sin IP + Turnstile) y los módulos criptográficos (`jose` HS256, `crypto.ts` AES-256-GCM + AAD + *Blind Index*, `audit-chain.ts` con `AUDIT_HMAC_KEY` fuera de BD y validación de arranque `instrumentation.ts` / `assertKeys()`).
> 3. En **Frontera de Persistencia (Neon PostgreSQL 16 en despliegue / Docker `postgres:16-alpine` en laboratorio)**: reflejar explícitamente la separación de credenciales (**`DATABASE_URL` → rol restringido `sigte_app`** vs. **`DIRECT_URL` → rol propietario para migraciones**), `sslmode=require`, los *triggers* *append-only* y las tablas `User`/`Vehicle` (UUID v4, AES-256-GCM, *Blind Index*), `AccessLog`/`Infraction`/`AuditLog`, `SecurityAuditLog`, `SecurityEvent`, `UsedNonce`, `RateLimitCounter` y `LprDevice`.
> 4. En **Servicios Externos y DevSecOps**: agregar bloques conectados por HTTPS para **Cloudflare Turnstile** (`siteverify` sin `remoteip`), **Vercel Cron** (`GET /api/cron/pruning` con `CRON_SECRET`), **Resend** (correo transaccional) y **GitHub Actions + Dependabot** (`test`, `integration`, `Semgrep`, `pnpm audit`, `gitleaks`).
> 5. Agregar inmediatamente debajo del diagrama el pie normativo exigido por §11 de la pauta: **`Fuente: elaboración propia.`**

---

## 4.1.2 Controles implementados

### Página 53 — §4.1.2, Párrafos 1 y 2

**Dice:**
> En concordancia con los requerimientos técnicos formalizados en el Capítulo 3 y los vectores de riesgo categorizados bajo STRIDE, se implementó un conjunto coordinado de controles defensivos a nivel de aplicación, middleware y capa de datos. Cada mecanismo aborda una vulnerabilidad estructural específica, garantizando la confidencialidad de los datos personales, la mitigación contra la suplantación de identidad y la auditabilidad inmutable de las operaciones.
>
> A continuación, la tabla sintetiza los controles técnicos desarrollados, su ubicación en la arquitectura y su relación con los riesgos mitigados:

**Debe decir:**
> En concordancia con los requerimientos técnicos (`RT-01` a `RT-09`), los requerimientos de calidad (`RQ-01` a `RQ-10`) formalizados en el Capítulo 3 y los vectores de riesgo categorizados bajo STRIDE, se implementó un conjunto coordinado de controles defensivos en la capa de aplicación, los envoltorios de autorización, la capa de persistencia y el pipeline CI/CD. Cada mecanismo reduce una vulnerabilidad específica con alcance verificable en laboratorio y entorno desplegado.
>
> A continuación, la Tabla 11 sintetiza los controles técnicos efectivamente implementados, su ubicación exacta en el repositorio, su descripción operativa, el riesgo mitigado y el mecanismo de validación aplicado en el Capítulo 5:

### Páginas 53–54 — Tabla 11 (*Relación de controles implementados, ubicación y mitigación de riesgos*)

**Dice:**
> Tabla 11 actual de 8 filas y 4 columnas (con `src/proxy.ts` como control RBAC, `LPR_DEVICE` como claim de rol, `patenteEnmascarada` en caseta, `src/lib/pruning.ts` y `/api/admin/pruning`, fórmula HMAC mal espaciada, `src/lib/captcha.ts` con CAPTCHA matemático, `scripts/security-audit.mjs`, sin fila `RT-08`, sin fila `RQ-08` y sin columna de validación ni fuente).

**Debe decir (REEMPLAZO COMPLETO de Tabla 11 — se agrega columna *Mecanismo de validación*, se incorporan filas `RT-08` y `RQ-08`, y se agrega pie de fuente):**

**Tabla 11. Relación de controles implementados, ubicación, mitigación de riesgos y validación**

| Control Técnico | Componente / Ubicación real | Descripción Técnica | Relación con el Riesgo Mitigado | Mecanismo de Validación (Cap. 5) |
|---|---|---|---|---|
| **Autenticación Criptográfica y Anti-Replay (`RT-01` / `RQ-05`)** | `src/lib/qr.ts`, `src/app/api/qr/route.ts`, `src/app/api/access/route.ts` y tabla `UsedNonce` | Emisión y verificación de JWT HS256 (`typ: "sigte-qr+jwt"`, `aud: "sigte.qr"`, $TTL \le 5\ \text{min}$, `QR_SECRET` independiente). Consumo atómico del `jti` (UUID v4, `@unique`) dentro de la misma transacción que crea `AccessLog`; HTTP 409 (`QR_REPLAY`) ante repetición y HTTP 422 ante token inválido/vencido/otra organización. Alerta automática a `ADMIN` tras 5 `QR_REPLAY` en 5 min. | Neutraliza *Spoofing* y ataques de repetición (*replay attacks*) por captura visual o reenvío concurrente de códigos QR. | Pruebas unitarias (`qr.test.ts`), integración concurrente de 20 envíos (`qr.int.test.ts`: exactamente `1 × 201` y `19 × 409`) y microbenchmark de `UsedNonce` ($\le 5\ \text{ms}$). |
| **Control de Acceso Granular y Anti-BOLA (`RT-02` / `RQ-06`)** | `src/lib/api.ts` (`withTenant`, `withPlatform`, `withAccount`), `src/lib/lpr-auth.ts` (`withLprDevice`), `src/lib/ids.ts`, `src/proxy.ts` (solo navegación) | Autorización obligatoria en cada *Route Handler* para los cuatro roles (`USER`, `GUARD`, `ADMIN`, `SUPER_ADMIN`) y credenciales `LprDevice`, revalidando membresía activa, organización y plan contra PostgreSQL en cada petición. Validación de parámetros UUID v4 (`HTTP 400`). Aislamiento por `organizationId` derivado exclusivamente de la sesión verificada. | Mitiga *Elevation of Privilege*, OWASP API1 (BOLA horizontal entre organizaciones), API5 (BFLA) y evasión de middleware (`CVE-2025-29927`). | Matriz RBAC automatizada de 140 casos (`rbac-matrix.test.ts`), validación de UUID (`ids.test.ts`) y pruebas cruzadas entre organizaciones en vivo (`401`/`403`/`404`). |
| **Minimización de Datos en Caseta (`RT-03` / `RQ-03`)** | `src/lib/pii.ts` (`toGuardVerdict`, `GUARD_VERDICT_KEYS`), `src/lib/masking.ts`, `GET /api/access/lookup`, `GET /api/vehicles`, `/guard` | Poda estricta en servidor del payload enviado a portería: solo entrega `veredicto`, `autorizado`, `motivo` (si deniega), `nombreApellido` (`Nombre I.`), `patente` completa (dato operativo para cotejo físico), `vehiculo` (marca, modelo y color), `bloque` y `vehicleRef` opaco. Suprime RUT, correo, credencial, rol, carrera e infracciones; bloquea búsqueda por nombre y listados sin filtro (`HTTP 400`). | Previene *Information Disclosure* y exposición indebida en ventanilla (Ley N° 21.719). | Prueba automática de lista permitida (`guard-allowlist.test.ts`), verificación de JSON y DOM en Playwright (`/guard`) y escaneo pasivo OWASP ZAP Baseline. |
| **Seudonimización, Cifrado en Reposo e Índice Ciego (`RT-04` / `RQ-10`)** | `src/lib/crypto.ts`, `src/lib/pii.ts`, `src/lib/masking.ts`, `prisma/schema.prisma`, `scripts/encrypt-pii.ts` | Identificadores opacos UUID v4 (`@db.Uuid`, RFC 9562) en todas las tablas. Cifrado de columna AES-256-GCM (IV de 12 bytes, etiqueta obligatoria de 16 bytes, `DATA_ENCRYPTION_KEY_ID` para rotación y AAD por registro/campo: `vehicle:<id>:plate`, `user:<id>:rut`) para patentes y RUT. Índice ciego determinista HMAC-SHA256 con `BLIND_INDEX_KEY` y ámbito por organización en patentes (`activePlateIndex` / `plateIndex`). Enmascaramiento (`maskPlate`, `maskEmail`) en notificaciones y `AuditLog.detail`. | Elimina la exposición en claro de patentes y RUT ante volcados de base de datos, impide enumeración secuencial y evita correlación entre organizaciones. | Pruebas criptográficas (`crypto.test.ts`), barrido exhaustivo `t::text ILIKE` sobre todas las tablas públicas (`retention.int.test.ts`: 0 coincidencias) y microbenchmark de índice ciego ($\le 15\ \text{ms}$). |
| **Ciclo de Vida y Depuración Programada (`RT-05` / `RQ-10`)** | `src/lib/retention.ts`, `src/app/api/cron/pruning/route.ts`, `src/app/api/platform/retention/route.ts`, `vercel.json` | Expurgo transaccional diario vía Vercel Cron (`0 7 * * *` UTC, `CRON_SECRET` en tiempo constante) en lotes de 5 000 filas con presupuesto de tiempo (`80 %` de 60 s) y margen de reloj de 1 h: 3 años para `AccessLog`, `Infraction` cerradas, `AuditLog` y vehículos/bloques archivados sin referencias; 1 año para `SecurityEvent` y `Notification`; 1 día tras expiración para `UsedNonce` y `RateLimitCounter`; tokens de recuperación vencidos/usados. Sella eslabón `DATA_PRUNING` con fechas de corte (`cutoffs`). Soporta simulación `dryRun` por `SUPER_ADMIN`. | Evita la retención indefinida de historiales de movilidad y garantiza la limitación del plazo de conservación (Ley N° 21.719). | Pruebas unitarias (`retention.test.ts`), integración con registros sintéticos de 4 años bajo rol `sigte_app` (`retention.int.test.ts`) y ejecución `dryRun` en vivo. |
| **Bitácoras Inmutables Encadenadas y Borrado Lógico (`RT-06` / `RQ-04`)** | `src/lib/audit-chain.ts`, `src/lib/audit.ts`, `src/lib/integrity.ts`, `SecurityAuditLog`, migración `20261114020000_cadena_auditoria`, `prisma/sql/roles.sql`, `/api/platform/audit/verify` | Cadena criptográfica global $H_n = \mathrm{HMAC\text{-}SHA256}_{K_{\text{audit}}}(D_n \parallel \text{"|"} \parallel H_{n-1})$ con génesis $H_0$ y `AUDIT_HMAC_KEY` fuera de BD, serializada con `pg_advisory_xact_lock(727274)`. Sella digests SHA-256 versionados (`rowDigest`) de `AccessLog`, `Infraction` y `AuditLog`. *Triggers* *append-only*, separación de roles (`sigte_app` sin `UPDATE`/`DELETE`/`TRUNCATE` en cadena ni `UPDATE` en `AccessLog`/`AuditLog`), borrado lógico (`archivedAt`) y `onDelete: Restrict`. | Impide *Tampering* y *Repudiation* sobre accesos, infracciones y acciones administrativas por usuarios de aplicación o actores con acceso a la base (salvo truncamiento de cola, §5.4). | Pruebas unitarias (`audit-chain.test.ts`), ataques SQL directos como `sigte_app` (`42501`/`P0001`) y como propietario desactivando *triggers* (`chain.int.test.ts`), más verificación `POST /api/platform/audit/verify` (`CHAIN_VERIFIED`). |
| **Limitación de Tasa por Capas sin IP y Desafío Turnstile (`RT-07` / `RQ-01` / `RQ-07`)** | `src/lib/rate-limit.ts`, `src/lib/session-id.ts`, `src/lib/auth-gate.ts`, `src/lib/turnstile.ts`, `src/components/Turnstile.tsx`, `RateLimitCounter` | Control en 4 capas persistido en PostgreSQL sin usar la IP: (1) sesión firmada (`sid` o `__Host-sigte_anon`, $\ge 2$ fallos → Turnstile), (2) cuenta (`HMAC(email)`, $\ge 2$ fallos → Turnstile sin bloqueo temporal), (3) umbral global adaptativo (30 fallos/60 s → Turnstile global 10 min + `GLOBAL_CAPTCHA_ON`), y (4) cuotas por sesión/dispositivo (`AUTH` 10/min, `QR` 10/min, `ACCESS` 60/min, `LPR` 120/min → HTTP 429 + `Retry-After`). Desafío solo en endpoints públicos; guardias sin CAPTCHA. | Neutraliza fuerza bruta, *credential stuffing* distribuido y abuso de APIs (OWASP API4) sin bloquear a usuarios tras NAT universitario ni degradar la barrera. | Pruebas unitarias (`rate-limit.test.ts`, `turnstile.test.ts`), integración en PostgreSQL real (`rate-limit.int.test.ts`) y pruebas bajo misma IP pública en vivo. |
| **Seguridad en Tránsito, Cabeceras, CSP y Claves (`RT-08`)** | `next.config.ts`, `src/lib/csp.ts`, `src/proxy.ts`, `src/app/layout.tsx`, `src/lib/jwt.ts`, `src/instrumentation.ts`, `src/lib/keys.ts`, `src/lib/env.ts` | HTTPS con TLS $\ge 1.2$ (1.3 preferente), redirección HTTP→HTTPS (`308`), HSTS (`max-age=63072000; includeSubDomains; preload`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, CSP con *nonce* por petición (`Report-Only` por defecto, bloqueante con `CSP_ENFORCE=true`) propagado a `next-themes`, cookies `__Host-` y validación al arranque (`assertKeys()` + `assertDatabaseTls()`). | Reduce superficie de ataque ante interceptación en tránsito, *clickjacking*, XSS, secuestro de sesión y despliegues con secretos o conexiones inseguras. | Pruebas unitarias (`csp.test.ts`, `env.test.ts`), inspección TLS/HTTP en vivo, consola Playwright en 4 roles, OWASP ZAP Baseline y auditoría Qualys SSL Labs. |
| **Integración LPR Autenticada y Resiliencia (`RQ-08`)** | `src/lib/lpr.ts`, `src/lib/lpr-auth.ts`, `src/app/api/access/lpr/*`, `src/app/api/lpr-devices/*`, `src/app/guard/page.tsx`, tabla `LprDevice` | Claves de dispositivo de 256 bits (`keyPrefix` + SHA-256 en BD), validación en tiempo constante, rotación/revocación auditadas, umbral de confianza $\ge 0{,}85$, idempotencia por `(lprDeviceId, lprCaptureId)` y *heartbeat* persistido en BD cada 2 s. Conmutación automática en PWA a QR/credencial ante silencio $> 3{,}5\ \text{s}$ con *polling* cada 1 s (peor caso $\le 4{,}5\ \text{s}$) y emisión única de `LPR_OFFLINE`/`LPR_ONLINE`. | Evita ingresos automatizados mediante claves filtradas/revocadas o lecturas de baja confianza, y garantiza continuidad operativa ante caída de cámaras. | Pruebas unitarias (`lpr.test.ts`), integración (`lpr.int.test.ts`), ciclo LPR completo en vivo y medición `Server-Timing` / `k6`. |
| **Compuertas de Seguridad DevSecOps (`RT-09` / `RQ-09`)** | `.github/workflows/ci.yml`, `.gitleaks.toml`, `.github/dependabot.yml`, `pnpm-workspace.yaml` | Pipeline de 5 *jobs* obligatorios en PR hacia `main` (`test`, `integration`, `sca`, `secrets`, `sast`): `Semgrep 1.95.0` (`p/typescript`, `p/owasp-top-ten`, `p/secrets`), `pnpm audit --audit-level high` (incluyendo `devDependencies`), `gitleaks v8.21.2` sobre todo el historial (`fetch-depth: 0`), integración sobre `postgres:16-alpine` con `sigte_app` y políticas de cadena de suministro (`minimumReleaseAge: 7 días`, `trustPolicy: no-downgrade`, actions fijadas por SHA). | Bloquea la introducción de dependencias con CVEs altas/críticas, vulnerabilidades estáticas o secretos expuestos antes de llegar a `main`. | Ejecución en GitHub Actions, reglas de protección de rama en `main` y prueba negativa con rama `test/ci-gate` (secreto ficticio + dependencia vulnerable). |

*Fuente: elaboración propia.*

---

## 4.1.3 Integración con el sistema general

### Página 54 — §4.1.3, Párrafo introductorio

**Dice:**
> La solución de ciberseguridad no opera como un módulo periférico aislado, sino que se acopla transversalmente en el flujo de procesamiento de peticiones de S.I.G.T.E., vinculando la capa perimetral, la lógica del servidor y el repositorio relacional mediante cinco mecanismos de integración clave:

**Debe decir:**
> La solución de ciberseguridad no opera como un módulo periférico aislado, sino que se acopla transversalmente en el ciclo completo de las peticiones de S.I.G.T.E., articulando la capa perimetral, los *Route Handlers* del servidor, la persistencia relacional y las tareas programadas mediante cinco mecanismos de integración:

### Página 54 — §4.1.3, Subtítulo 1 (*Intercepción Perimetral Unificada (`src/proxy.ts`)*)

**Dice:**
> Intercepción Perimetral Unificada (src/proxy.ts)
> Implementado bajo la convención de middleware de Next.js, actúa como la compuerta de entrada a la DMZ. Para cada solicitud entrante, el middleware resuelve el identificador unívoco de sesión (sessionId) a partir de la cabecera x-session-id, la cookie dedicada sigte_session_id o el hash del token de autorización. Si la sesión acumula dos fallos consecutivos, intercepta la ejecución exigiendo la resolución previa del CAPTCHA antes de permitir que la petición alcance los endpoints de la API. Superada esta barrera, evalúa la política RBAC contrastando los claims del usuario con los privilegios exigidos por la ruta solicitada.

**Debe decir:**
> **Intercepción Perimetral (`src/proxy.ts`) y Autorización en Route Handlers (`src/lib/api.ts`)**
> Implementado bajo la convención `proxy.ts` de Next.js 16, el interceptor cumple tres funciones específicas sobre la capa de navegación y autenticación pública: (1) emite y renueva la cookie firmada de sesión anónima (`__Host-sigte_anon`, TTL deslizante de 30 min) en las páginas públicas de acceso y en `/api/auth/*`; (2) genera una política CSP con *nonce* criptográfico único por petición (`x-nonce`) para todas las páginas HTML; y (3) redirige la navegación de rutas protegidas (`/platform`, `/admin`, `/guard`, `/user`, `/cuenta`) cuando no existe sesión válida o el rol no corresponde. El resto de la API queda fuera del `matcher` para no añadir latencia a las operaciones de caseta ni a los nodos LPR. Por diseño defensivo frente a la vulnerabilidad de evasión de middleware en Next.js (`CVE-2025-29927`), `src/proxy.ts` **no** actúa como frontera de autorización ni acepta identificadores enviados por el cliente (se eliminó cualquier lectura de cabeceras como `x-session-id`). En su lugar, cada *Route Handler* aplica los envoltorios `withTenant`, `withPlatform`, `withAccount` o `withLprDevice`, que revalidan la sesión, la membresía activa y el rol contra PostgreSQL, registran `RBAC_DENIED`/`TENANT_DENIED` ante rechazos y verifican el formato UUID v4 de los parámetros antes de acceder a los datos; paralelamente, los endpoints públicos de autenticación aplican la compuerta `authGate()` (`src/lib/auth-gate.ts`) para las cuatro capas de limitación de tasa y la verificación de Cloudflare Turnstile.

### Páginas 54–55 — §4.1.3, Subtítulo 2 (*Acoplamiento con la Capa de Persistencia*), Párrafo y Viñetas 1–2

**Dice:**
> Acoplamiento con la Capa de Persistencia (Prisma ORM & PostgreSQL)
> Los servicios criptográficos interactúan de forma transparente con la base de datos relacional. En los modelos de datos (User, Vehicle, UsedNonce, SecurityAuditLog), los atributos se gestionan desacoplados:
> • Al registrar una patente, el sistema computa el hash determinista indexable mediante pseudonymizePersonalIdentifier(plate) y cifra el dato real con encryptSensitiveData(plate) antes de la persistencia.
> • En la verificación anti-replay, la inserción del nonce jti se realiza de manera transaccional sobre la tabla UsedNonce, garantizando que cualquier intento de retransmisión concurrente colisione y sea bloqueado a nivel del motor relacional PostgreSQL mediante la restricción de unicidad (UNIQUE CONSTRAINT), devolviendo un error HTTP 409 (Conflict).

**Debe decir:**
> **Acoplamiento con la Capa de Persistencia (Prisma ORM & PostgreSQL)**
> Los *Route Handlers* no invocan primitivas criptográficas directamente, sino a través de la capa de acceso `src/lib/pii.ts`, manteniendo el tratamiento de datos sensibles centralizado sobre los modelos `User`, `Vehicle`, `ParkingBlock`, `UsedNonce`, `RateLimitCounter`, `SecurityAuditLog`, `SecurityEvent` y `LprDevice`:
> - **Cifrado autenticado e índice ciego de patentes y RUT:** Al crear un vehículo, `vehicleCreateData(organizationId, plate)` genera el UUID v4 en la aplicación, cifra la patente normalizada mediante `encryptField(normalized, "vehicle:<id>:plate")` (AES-256-GCM con etiqueta de 16 bytes y AAD ligada a la fila y campo) y calcula el índice ciego con ámbito de organización mediante `blindIndex("plate", normalized, organizationId)`. De forma análoga, `rutData(userId, rut)` cifra el RUT con AAD `"user:<id>:rut"` y calcula el índice ciego global `rutIndex` (`@unique`). Para resolver la unicidad de patentes activas sin entrar en conflicto con vehículos archivados, `Vehicle` mantiene las columnas `plateIndex` (búsqueda histórica) y `activePlateIndex` (igual a `plateIndex` mientras está activo y `NULL` al archivar, con restricción `@@unique([organizationId, activePlateIndex])`).
> - **Consumo atómico anti-replay de códigos QR:** La consulta previa (`GET /api/access/lookup?qr=...`) verifica firma, expiración, organización y existencia previa en `UsedNonce` **sin consumir** el token. Al registrar el ingreso o salida (`POST /api/access` con `method: "QR"`), el esquema Zod en unión discriminada exige el `qrToken` y rechaza `vehicleId`, ejecutando dentro de una **única transacción interactiva** la inserción en `UsedNonce` (`jti @unique`), la creación de `AccessLog`, la actualización de `Vehicle.currentBlockId`, la creación de la notificación con patente enmascarada y el sellado en `SecurityAuditLog`. Ante colisión concurrente (`P2002`), PostgreSQL revierte toda la transacción, se registra `QR_REPLAY` (`HIGH`, notificando a los `ADMIN` al 5.° intento en 5 min) y se responde **HTTP 409** (`code: "QR_REPLAY"`); un token inválido, vencido o de otra organización responde **HTTP 422** (`QR_INVALID` o `QR_EXPIRED`), evitando usar HTTP 401 porque el cliente PWA interpreta 401 como sesión expirada.

### `[AGREGAR VIÑETA NUEVA]` — Página 55, §4.1.3, como tercera viñeta de *Acoplamiento con la Capa de Persistencia*

> *Motivo: documentar la Fase 2 del plan (borrado lógico y `onDelete: Restrict`), requisito indispensable para que las operaciones ordinarias no destruyan evidencia ni choquen con los triggers append-only.*

**Agregar:**
> - **Borrado lógico y preservación de evidencia probatoria:** La eliminación de un vehículo (`DELETE /api/vehicles/[id]`), la baja de un miembro (`DELETE /api/users/[id]`) y la eliminación de un bloque (`DELETE /api/parking/[id]`) ejecutan un archivado lógico (`archivedAt = now()`, `authorized = false`, `activePlateIndex = null`; en bloques, renombrado con `archivedName()` para liberar el nombre único). Todas las claves foráneas desde `AccessLog`, `Infraction` y `AuditLog` definen `onDelete: Restrict`, impidiendo eliminaciones en cascada o actualizaciones implícitas `SET NULL` que vulnerarían la retención y colisionarían con los *triggers* *append-only*.

### Página 55 — §4.1.3, Subtítulo 3 (*Integración del Flujo de Auditoría Inmutable*)

**Dice:**
> Integración del Flujo de Auditoría Inmutable
> Cada vez que se procesa un evento de acceso (/api/access o /api/access/lpr) o se cursa una boleta de infracción en terreno, la lógica de negocio invoca el módulo audit-chain.ts. Este obtiene atómicamente el hash del último bloque registrado (𝐻𝑛−1), genera el payload serializado canónicamente (𝐷𝑛), calcula el nuevo sello 𝐻𝑛 empleando la clave segregada 𝐾𝑎𝑢𝑑𝑖𝑡 (alojada en variables de entorno y aislada del motor de base de datos) y almacena el registro en modo append-only.

**Debe decir:**
> **Integración del Flujo de Auditoría Inmutable (`src/lib/audit-chain.ts`, `src/lib/audit.ts` y `src/lib/integrity.ts`)**
> Cada vez que se registra un acceso (`POST /api/access`, `POST /api/access/lpr` o una reubicación en `POST /api/vehicles/[id]/move`), se crea o resuelve una infracción (`/api/infractions`), se registra una acción administrativa (`recordAudit`), se emite un evento de seguridad de severidad `HIGH`/`CRITICAL` o se ejecuta una depuración (`DATA_PRUNING`), el sistema invoca `appendChain()` dentro de la **misma transacción** del hecho de negocio. Para impedir bifurcaciones ante escrituras concurrentes, `appendChainBatch()` adquiere primero el candado transaccional `pg_advisory_xact_lock(727274)` (compatible con el *pooler* de Neon en modo transacción), lee la última secuencia y hash ($H_{n-1}$, o el génesis $H_0 = \mathrm{HMAC\text{-}SHA256}_{K_{\text{audit}}}(\text{"SIGTE-GENESIS-v1"})$), serializa canónicamente $D_n$ con `canonicalStringify()`, calcula $H_n$ con la clave segregada `AUDIT_HMAC_KEY` (alojada como variable *Sensitive* en Vercel, distinta de todas las demás claves) e inserta el eslabón en `SecurityAuditLog`. Adicionalmente, cada eslabón ligado a `AccessLog`, `Infraction` o `AuditLog` incorpora un *digest* SHA-256 versionado de la fila (`rowDigest` / `sealPayload`, versión 2 para `AccessLog` al sumar campos LPR) junto a su fecha probatoria (`at`), lo que permite a `verifyRows()` detectar mutaciones o eliminaciones ilícitas directamente sobre las tablas de negocio. En PostgreSQL, los *triggers* de la migración `20261114020000_cadena_auditoria` y la revocación de privilegios sobre `sigte_app` (`prisma/sql/roles.sql`) bloquean `UPDATE`, `DELETE` y `TRUNCATE` sobre `SecurityAuditLog`, prohíben `UPDATE`/`TRUNCATE` sobre `AccessLog` y `AuditLog` (permitiendo `DELETE` solo pasada la retención de 3 años) e inmovilizan las columnas probatorias de `Infraction`.

### Página 55 — §4.1.3, Subtítulo 4 (*Integración con Dispositivos Perimetrales y Nodos LPR*)

**Dice:**
> Integración con Dispositivos Perimetrales y Nodos LPR
> Los nodos comerciales de visión artificial se integran mediante el endpoint seguro /api/access/lpr utilizando autenticación basada en clave de servicio (X-LPR-API-Key) sobre enlaces cifrados con TLS 1.2+. La búsqueda de la patente capturada se ejecuta en tiempo O(1) contrastando directamente el Blind Index calculado en memoria contra el índice hash de la base de datos, logrando resolver el veredicto en menos de 5 ms sin descifrar masivamente tablas en reposo.

**Debe decir:**
> **Integración con Dispositivos Perimetrales y Nodos LPR (`src/lib/lpr.ts` y `src/lib/lpr-auth.ts`)**
> Cada cámara LPR se administra por organización (`LprDevice`, habilitado según la característica `LPR` del plan) y se autentica en `POST /api/access/lpr` y `POST /api/access/lpr/heartbeat` mediante la cabecera `X-LPR-API-Key` sobre HTTPS con TLS 1.2 o superior (TLS 1.3 preferente). El envoltorio `withLprDevice` extrae el prefijo de 8 caracteres (`keyPrefix`), recupera el dispositivo, compara el *hash* SHA-256 de la clave completa en tiempo constante (`timingSafeEqual`), verifica que el dispositivo esté activo y no revocado y que la organización esté activa con plan LPR, y aplica una cuota de `120 req/min` por dispositivo (registrando `LPR_KEY_INVALID` ante credenciales inválidas y `RATE_LIMITED` ante exceso). Las capturas con confianza inferior a `0,85` (`LPR_MIN_CONFIDENCE`) retornan `DENY` (`BAJA_CONFIANZA`) sin registrar acceso para derivación al guardia. La resolución de la patente se ejecuta mediante un índice B-tree único sobre `(organizationId, activePlateIndex)` con complejidad $O(\log n)$ (cuya latencia empírica frente a la hipótesis $\le 15\ \text{ms}$ se informa en el Capítulo 5), sin descifrar la tabla completa; las repeticiones de red se absorben de forma idempotente mediante la restricción única `(lprDeviceId, lprCaptureId)` y la respuesta devuelve el veredicto con la patente completa y cabecera `Server-Timing`.

### `[AGREGAR PÁRRAFO NUEVO]` — Página 55, §4.1.3, después de *Integración con Dispositivos Perimetrales y Nodos LPR* (antes de *Matriz de Endpoints*)

> *Motivo: el ciclo de vida y depuración controlada (`RT-05` / Fase 10) es uno de los pilares de integración entre la aplicación, Vercel Cron y los triggers SQL de PostgreSQL, y actualmente no aparece en §4.1.3.*

**Agregar:**
> **Integración del Ciclo de Vida y Depuración Controlada (`src/lib/retention.ts` y Vercel Cron)**
> Para compatibilizar la inmutabilidad probatoria con la limitación del plazo de conservación (Ley N° 21.719), la depuración se integra en dos puntos: la ejecución diaria automatizada vía Vercel Cron (`GET /api/cron/pruning`, programada a las `07:00 UTC` en `vercel.json` y protegida por `CRON_SECRET` comparado en tiempo constante en `src/lib/cron-auth.ts`) y la ejecución o simulación manual (`dryRun`) reservada a `SUPER_ADMIN` en `POST /api/platform/retention`. La rutina `runRetention()` aplica un margen de seguridad de 1 hora (`CLOCK_MARGIN_MS`) para evitar desfases de reloj frente a los *triggers* de PostgreSQL, elimina en lotes transaccionales de 5 000 registros respetando el orden impuesto por las restricciones `Restrict` (primero `AccessLog`, `Infraction` cerradas y `AuditLog` $> 3$ años; luego vehículos y bloques archivados sin referencias; `SecurityEvent` y `Notification` $> 1$ año; `UsedNonce` y `RateLimitCounter` $> 1$ día; y `PasswordResetToken` vencidos o usados) con un presupuesto de tiempo del 80 % de `maxDuration` (`60 s`), y sella al finalizar un eslabón `DATA_PRUNING` con los cortes por tabla (`cutoffs`) que `verifyRows()` consulta para distinguir filas legítimamente depuradas de eliminaciones no autorizadas. La tabla `SecurityAuditLog` no se depura por contener únicamente UUIDs, enumeraciones, *digests* y referencias HMAC sin datos personales directos.

### Páginas 55–56 — Tabla 12 (*Matriz de integración de endpoints, métodos y reglas de seguridad aplicadas*)

**Dice:**
> Tabla 12 actual de 7 filas (incluye `POST /api/qr`, `patenteEnmascarada` en `/api/access` y `/api/access/lpr`, `LPR_DEVICE` como rol, `O(1)` en LPR, `/api/admin/audit/verify` como `GET` de `ADMIN` y `/api/admin/pruning` de `ADMIN`, y omite endpoints reales de registro/cuenta, gestión LPR, plataforma y cron).

**Debe decir (REEMPLAZO COMPLETO de Tabla 12, incluyendo pie de fuente):**

**Tabla 12. Matriz de integración de endpoints de seguridad, métodos y reglas aplicadas**

| Endpoint del Sistema | Método | Rol / Credencial Requerida | Controles y Reglas de Seguridad Activas | Respuesta Minimizada / Código |
|---|---|---|---|---|
| `/api/auth/login` | `POST` | Público | `authGate` (4 capas sin IP en PostgreSQL, cuota `AUTH` 10/min), Turnstile cuando aplica, `bcryptjs` (coste 10), cookie `__Host-sigte_session` (12 h operativos / 7 d `USER`), sin bloqueo de cuenta. | `200`: `{ id, email, name, role, organizationId, home }` / `401` (`captchaRequired`) / `403 CAPTCHA_REQUIRED` / `429` |
| `/api/auth/register`, `/api/auth/account`, `/api/auth/signup`, `/api/auth/forgot-password`, `/api/auth/reset-password` | `POST` | Público | `authGate` (cuota `AUTH` 10/min y Turnstile); `forgot-password` suma fallos solo a la sesión (evita abuso sobre cuentas ajenas); tokens de recuperación guardados como SHA-256. | Respuestas genéricas anti-enumeración; `403 CAPTCHA_REQUIRED` / `429` |
| `/api/account/memberships`, `/api/account/invitations` | `POST` | Cuenta personal (`withAccount`) | Revalidación de cuenta, cuota `AUTH` por sesión, validación UUID; invitaciones de un solo uso (`tokenHash` SHA-256) restringidas al correo invitado; comparación de RUT vía `rutIndex`. | `201`/`200`: `{ organizationId, pending?, home }` |
| `/api/qr` | `GET` | `USER` (titular), `GUARD`, `ADMIN` (`withTenant`) | Plan con característica `QR`, cuota `QR` (10/min por sesión), validación UUID de `vehicleId`, verificación anti-BOLA de titularidad del vehículo. | `200`: `{ token, dataUrl, vehicle: { id, plate }, expiresAt }` |
| `/api/access/lookup` | `GET` | `GUARD`, `ADMIN` (`withTenant`) | Cuota `ACCESS` (60/min), verificación JWT QR sin consumo y chequeo en `UsedNonce`, búsqueda exacta por índice ciego (`plateWhere`), poda diferencial por rol; `ADMIN` emite `PII_VIEW` (`HIGH`). | `GUARD`: `{ verdict: { veredicto, autorizado, motivo?, nombreApellido, patente, vehiculo, vehicleRef, bloque } }` (0 % RUT/correo/infracciones) |
| `/api/access` | `POST` | `GUARD`, `ADMIN` (`withTenant`) | Cuota `ACCESS` (60/min), Zod unión discriminada estricta (`QR` exige `qrToken`; `MANUAL` + `IN` exige `note`), consumo atómico en `UsedNonce`, reglas de bloque/evento, transacción con `SecurityAuditLog`, alerta a `ADMIN` al 5.° `QR_REPLAY`. | `201`: `{ log, authorized, warning? }` + `Server-Timing` / `409 QR_REPLAY` / `422 QR_INVALID` \| `QR_EXPIRED` |
| `/api/vehicles/[id]/move` | `POST` | `GUARD`, `ADMIN` (`withTenant`) | Validación UUID (`id`, `blockId`), aislamiento por organización, verificación de bloque activo/sin evento bloqueante y registro `MANUAL` sellado en `SecurityAuditLog`. | `200`: `{ ok, vehicle: { id, plate }, from, to }` |
| `/api/access/lpr` | `POST` | Clave `LprDevice` (`withLprDevice`) | Prefijo + SHA-256 en tiempo constante, cuota `LPR` (120/min por dispositivo), confianza $\ge 0{,}85$, idempotencia `(lprDeviceId, lprCaptureId)`, índice ciego B-tree, transacción con cadena. | `201`/`200`: `{ veredicto, autorizado, patente, gateId, accessLogId?, motivo? }` + `Server-Timing` / `401` / `429` |
| `/api/access/lpr/heartbeat` | `POST` | Clave `LprDevice` (`withLprDevice`) | Misma autenticación M2M; actualiza `lastSeenAt` y `lastLatencyMs` en PostgreSQL y emite `LPR_ONLINE` una sola vez (actualización condicional). | `200`: `{ ok: true }` |
| `/api/lpr-devices` | `GET`, `POST` | `ADMIN` (`withTenant`, plan `LPR`) | Alta genera clave de 256 bits mostrada una sola vez (solo *hash* en BD), auditoría `recordAudit` + cadena; `GET` nunca expone la clave ni su *hash*. | `POST 201`: `{ device, apiKey }`; `GET 200`: `{ devices }` |
| `/api/lpr-devices/[id]` | `PATCH` | `ADMIN` (`withTenant`, plan `LPR`) | Validación UUID, acción estricta `rotate` o `revoke`, auditoría `recordAudit` + eslabón en cadena; revocación irreversible. | `200`: `{ device, apiKey? }` (clave solo en `rotate`) |
| `/api/lpr-devices/status` | `GET` | `GUARD`, `ADMIN` (`withTenant`, plan `LPR`) | Evalúa `now - lastSeenAt <= 3 500 ms`; marca transición a `offline` atómicamente emitiendo un único `LPR_OFFLINE`. | `200`: `{ devices: [{ id, name, gateLabel, online, lastSeenAt }], offline }` |
| `/api/platform/audit/verify` | `POST`, `GET` | `SUPER_ADMIN` (`withPlatform`) | `POST`: ejecuta `verifyChain` + `verifyRows` y sella eslabón `CHAIN_VERIFIED` (`maxDuration = 60 s`). `GET`: retorna último resultado sin efectos laterales. | `POST`: `{ status, chain, rows: { valid, checked, mismatches, missing } }`; `GET`: `{ status }` |
| `/api/platform/security-events` | `GET` | `SUPER_ADMIN` (`withPlatform`) | Filtros validados por `SecurityEventType` y `organizationId` (UUID), límite máximo 500, sin PII ni IP en claro (solo referencias HMAC). | `200`: `{ events, types }` |
| `/api/platform/retention` | `POST` | `SUPER_ADMIN` (`withPlatform`) | Esquema estricto `{ dryRun: boolean }`, presupuesto de tiempo 80 % (`maxDuration = 60 s`); solo sella `DATA_PRUNING` cuando `dryRun: false`. | `200`: `{ dryRun, partial, cutoff, cutoffs, purged }` |
| `/api/cron/pruning` | `GET` | `CRON_SECRET` (Vercel Cron) | Validación `Authorization: Bearer` en tiempo constante (`isCronRequest`), fallo cerrado si falta secreto (`401`), depuración por lotes de 5 000 + `DATA_PRUNING`. | `200`: `{ dryRun: false, partial, cutoff, cutoffs, purged }` / `401` |

*Fuente: elaboración propia.*

---

## 4.2 Codificación, configuración y desarrollo

### Página 56 — §4.2, Párrafo introductorio

**Dice:**
> La materialización técnica del marco integral de ciberseguridad se desarrolló sobre el repositorio unificado de la plataforma S.I.G.T.E., utilizando como base el framework Next.js bajo entorno Node.js y el motor de persistencia relacional PostgreSQL desplegado de forma contenerizada. Para salvaguardar la robustez operativa y la mantenibilidad de la solución, la ingeniería de software se articuló bajo el paradigma de Security by Design, integrando validaciones tipadas en tiempo de compilación y desacoplando la gestión criptográfica en módulos utilitarios especializados.

**Debe decir:**
> La materialización técnica del marco integral de ciberseguridad se implementó sobre el repositorio unificado `sigte-web-app` utilizando Next.js 16.4.3, React 19.2.8 y TypeScript 5.9.3 sobre Node.js 22, con persistencia en PostgreSQL 16 (gestionado en Neon para el entorno desplegado y en contenedor Docker `postgres:16-alpine` para el laboratorio de validación y CI) mediante Prisma ORM 6.19.3. La implementación siguió un plan incremental de catorce fases (Fases 0 a 13) bajo *Security by Design*, desacoplando cada responsabilidad defensiva en módulos dedicados con cobertura automatizada de pruebas unitarias y de integración.

---

## 4.2.1 Estructura de directorios y módulos principales

### Página 57 — §4.2.1, Párrafo introductorio y Figura 3

**Dice (Figura 3 en p. 57):**
> Figura 3 actual con raíz `sigte-platform/` y archivos inexistentes (`scripts/security-audit.mjs`, `scripts/seed.ts`, `src/app/api/access/verify-qr/`, `verify-lpr/`, `admin/audit/verify/`, `admin/pruning/`, `auth/captcha/`, `auth/qr/generate/`, `focus-guard/`, `src/lib/captcha.ts`, `pruning.ts`, `resilience.ts`, `proxy.ts` dentro de `lib/`, `types/`, y descripciones con «O(1)» y «Enforzamiento»).

**Debe decir (REEMPLAZO COMPLETO de Figura 3 — usar el árbol real del repositorio y agregar fuente):**

> **Figura 3. Estructura de directorios y módulos principales de seguridad en `sigte-web-app`**
> ```text
> sigte-web-app/
> ├── .github/
> │   ├── workflows/
> │   │   └── ci.yml                   # Pipeline DevSecOps: test, integration, SCA, secrets y SAST
> │   └── dependabot.yml               # Actualizaciones semanales con cooldown de 7 días
> ├── .gitleaks.toml                   # Reglas y allowlist acotada para detección de secretos
> ├── next.config.ts                   # Cabeceras HTTP defensivas (HSTS, XFO, Permissions-Policy)
> ├── pnpm-workspace.yaml              # Políticas de cadena de suministro y overrides de CVEs
> ├── vercel.json                      # Programación diaria de Vercel Cron (/api/cron/pruning)
> ├── prisma/
> │   ├── schema.prisma                # Esquema multi-tenant: UUID v4, PII cifrada y tablas de seguridad
> │   ├── migrations/                  # 25 migraciones SQL (incl. UUID v4, triggers append-only y PII)
> │   ├── sql/
> │   │   └── roles.sql                # Creación del rol restringido sigte_app y revocación de privilegios
> │   └── seed.ts                      # Población sintética con sellado de cadena (bloqueada en prod)
> ├── scripts/
> │   ├── encrypt-pii.ts               # Migración idempotente por lotes de patentes y RUT a AES-256-GCM
> │   ├── verify-audit-chain.ts        # Verificador CLI de cadena HMAC y digests de filas (audit:verify)
> │   └── create-super-admin.ts        # Aprovisionamiento controlado de SUPER_ADMIN
> ├── qa-tests/
> │   └── k6/
> │       ├── access.js                # Benchmark k6 sobre POST /api/access (Server-Timing, RQ-01)
> │       └── lpr.js                   # Benchmark k6 sobre POST /api/access/lpr (Server-Timing, RQ-01)
> └── src/
>     ├── instrumentation.ts           # Validación de arranque: assertKeys() y assertDatabaseTls()
>     ├── proxy.ts                     # Interceptor Next.js 16: cookie anónima, CSP con nonce y páginas
>     ├── app/
>     │   ├── layout.tsx               # Propagación del nonce CSP hacia ThemeProvider (next-themes)
>     │   ├── guard/                   # Interfaz PWA Focus Mode (validación, búsqueda y ocupación)
>     │   └── api/
>     │       ├── auth/                # login, register, account, signup, forgot-password, reset-password
>     │       ├── account/             # memberships, invitations (protegidos con withAccount)
>     │       ├── qr/route.ts          # Emisión de QR efímero firmado (GET /api/qr)
>     │       ├── access/              # route.ts (registro), lookup/, lpr/ y lpr/heartbeat/
>     │       ├── lpr-devices/         # Gestión (GET/POST), rotate/revoke ([id]) y estado (status/)
>     │       ├── platform/            # audit/verify/, security-events/, retention/, organizations/, plans/
>     │       ├── cron/pruning/        # Depuración automática invocada por Vercel Cron
>     │       └── rbac-matrix.test.ts  # Matriz RBAC automática (140 casos) + guard-allowlist.test.ts
>     ├── integration/                 # 5 suites Vitest contra PostgreSQL 16 real (qr, chain, retention, rate-limit, lpr)
>     └── lib/
>         ├── api.ts                   # Envoltorios withTenant, withPlatform, withAccount y validación Zod
>         ├── auth.ts / jwt.ts         # Sesiones JWT HS256 (jose), cookies __Host- y revalidación en BD
>         ├── auth-gate.ts             # Compuerta común de endpoints públicos (rate limit + Turnstile)
>         ├── rate-limit.ts            # Limitación de 4 capas sin IP en PostgreSQL (RateLimitCounter)
>         ├── session-id.ts            # Resolución de sesión firmada (__Host-sigte_anon y claim sid)
>         ├── turnstile.ts             # Verificación en servidor de Cloudflare Turnstile (sin remoteip)
>         ├── qr.ts                    # Emisión y verificación JWT HS256 de códigos QR (typ/aud/jti)
>         ├── crypto.ts                # AES-256-GCM con AAD (tag 16 B), blindIndex y pseudonymRef
>         ├── pii.ts                   # Capa de acceso a PII cifrada y DTO minimizado toGuardVerdict
>         ├── masking.ts               # Enmascaramiento en servidor (maskPlate, maskName, maskRut, maskEmail)
>         ├── audit-chain.ts           # Cadena HMAC global, pg_advisory_xact_lock, rowDigest y verifyRows
>         ├── audit.ts / integrity.ts  # recordAudit, sealAccess, sealInfraction y runIntegrityCheck
>         ├── security-events.ts       # Telemetría forense best-effort (15 tipos, encadenado HIGH/CRITICAL)
>         ├── lpr.ts / lpr-auth.ts     # Claves LPR 256 bits, withLprDevice y umbrales heartbeat (3,5 s / 1 s)
>         ├── retention.ts / cron-auth.ts # Depuración por lotes, cutoffs y verificación CRON_SECRET
>         ├── csp.ts / keys.ts / env.ts # CSP con nonce, carga/validación de 6 claves y TLS obligatorio BD
>         └── ids.ts / archive.ts      # Validación estricta UUID v4 y renombrado en borrado lógico
> ```
> *Fuente: elaboración propia.*

### `[AGREGAR TABLA NUEVA]` — Página 57, §4.2.1, después de la Figura 3

> *Motivo (`estructura_ciberseguridad.pdf`, §4.2, p. 8): resumir los módulos principales y sus archivos facilita la trazabilidad entre arquitectura e implementación sin copiar código extenso en el cuerpo del informe. (Nota: ajustar la numeración correlativa si se incorporan más tablas en capítulos posteriores).*

**Agregar:**

**Tabla 13. Inventario de módulos críticos de seguridad implementados en el repositorio**

| Módulo / Archivo | Requerimiento asociado | Responsabilidad técnica principal |
|---|---|---|
| `src/instrumentation.ts`, `src/lib/keys.ts`, `src/lib/env.ts` | `RT-04`, `RT-06`, `RT-08` | Validación al arranque de las 6 claves independientes ($\ge 32$ bytes, distintas entre sí) y exigencia de `sslmode=require`/`verify-*` en producción. |
| `src/lib/api.ts`, `src/lib/ids.ts`, `src/proxy.ts` | `RT-02`, `RQ-06`, `RT-08` | Envoltorios de autorización en *Route Handlers* (`withTenant`, `withPlatform`, `withAccount`), validación UUID v4, cookie anónima y CSP con *nonce*. |
| `src/lib/qr.ts`, `src/app/api/access/route.ts` | `RT-01`, `RQ-05` | Emisión/verificación de QR efímeros (`sigte-qr+jwt`, $TTL \le 5\ \text{min}$) y consumo atómico de `jti` en `UsedNonce` dentro de la transacción de acceso. |
| `src/lib/crypto.ts`, `src/lib/pii.ts`, `src/lib/masking.ts` | `RT-03`, `RT-04`, `RQ-03` | Cifrado AES-256-GCM con AAD (tag 16 B), índice ciego con ámbito por organización, referencias HMAC, DTO `GuardVerdict` y enmascaramiento en servidor. |
| `src/lib/audit-chain.ts`, `src/lib/audit.ts`, `src/lib/integrity.ts` | `RT-06`, `RQ-04` | Encadenamiento HMAC global serializado (`pg_advisory_xact_lock`), *digests* versionados de filas de negocio (`rowDigest`) y verificación `verifyChain`/`verifyRows`. |
| `src/lib/security-events.ts` | `RQ-07` | Registro *best-effort* de los 15 eventos `SecurityEventType` sin PII/IP en claro y sellado automático en cadena para severidades `HIGH`/`CRITICAL`. |
| `src/lib/rate-limit.ts`, `src/lib/session-id.ts`, `src/lib/auth-gate.ts`, `src/lib/turnstile.ts` | `RT-07`, `RQ-01` | Limitación de tasa en 4 capas en PostgreSQL sin IP, cookie firmada `__Host-sigte_anon` y verificación en servidor de Cloudflare Turnstile sin bloqueo de cuenta. |
| `src/lib/lpr.ts`, `src/lib/lpr-auth.ts` | `RQ-08`, `RT-04` | Gestión y validación M2M de claves de 256 bits (`X-LPR-API-Key`), umbral de confianza $0{,}85$ y detección de caída en $\le 4{,}5\ \text{s}$ (`3,5 s` + *polling* `1 s`). |
| `src/lib/retention.ts`, `src/lib/cron-auth.ts`, `src/lib/archive.ts` | `RT-05`, `RQ-10` | Depuración por lotes de 5 000 filas con presupuesto de tiempo, margen de reloj de 1 h, eslabón `DATA_PRUNING` y soporte de borrado lógico. |
| `prisma/sql/roles.sql`, `scripts/encrypt-pii.ts`, `scripts/verify-audit-chain.ts` | `RT-04`, `RT-06` | Segregación de privilegios PostgreSQL (`sigte_app` vs. propietario), migración idempotente de datos en reposo y verificación forense por CLI. |

*Fuente: elaboración propia.*

---

## 4.2.2 Control de versiones y estrategia de ramas

### Página 58 — §4.2.2, Párrafo introductorio y 3 Viñetas

**Dice:**
> La evolución del código fuente se gobernó mediante Git y la plataforma GitHub, adoptando una estrategia simplificada basada en Trunk-Based Development combinada con ramas de características (feature branches) protegidas. Las modificaciones orientadas a ciberseguridad se integraron bajo las siguientes directrices:
> • Ramas de desarrollo específicas: Cada control técnico se codificó en ramas dedicadas (por ejemplo: feature/session-rate-limit, feature/pseudonymization-all-roles, feature/tamper-proof-audit).
> • Compuertas obligatorias para fusión: Las solicitudes de extracción (Pull Requests) hacia la rama principal requerían la aprobación obligatoria de las compuertas automatizadas de integración continua. La detección de errores tipados, vulnerabilidades conocidas en dependencias o fallos en las 84 pruebas unitarias de seguridad bloqueaba automáticamente la integración.
> • Historial atómico y trazable: Se utilizó la técnica de Squash and Merge para preservar un registro lineal, ordenado y auditable de los cambios aplicados en la arquitectura.

**Debe decir:**
> La evolución del código fuente se gobernó mediante Git y GitHub, adoptando un flujo estructurado por fases sobre una rama de integración dedicada (`feat/seguridad`) con reglas de protección sobre la rama principal (`main`):
> - **Desarrollo incremental por fases en rama dedicada:** Todos los controles del marco se implementaron secuencialmente en la rama `feat/seguridad` mediante *commits* atómicos por fase del plan técnico (`feat(sec-0)` a `feat(sec-13)`), integrando los avances funcionales provenientes de `main` (cuenta personal, solicitudes de ingreso, invitaciones y planes) mediante *merge* para verificar que todas las funciones del producto quedaran bajo los mismos controles de seguridad.
> - **Compuertas obligatorias y protección de rama en GitHub:** La rama `main` opera protegida mediante reglas (*ruleset*) que exigen la integración exclusiva vía *Pull Request*, prohíben *force pushes*, restringen el borrado de la rama y condicionan la fusión a la aprobación de los cinco *checks* obligatorios de `.github/workflows/ci.yml`: tipado estático (`tsc --noEmit`), *linting* (`eslint`), compilación (`next build`), **599 pruebas unitarias en 63 archivos** (incluyendo los 140 casos de la matriz RBAC y las pruebas de lista permitida de caseta), **22 pruebas de integración en 5 suites contra PostgreSQL 16 real**, `Semgrep 1.95.0` (SAST), `pnpm audit --audit-level high` (SCA) y `gitleaks v8.21.2` (detección de secretos).
> - **Historial trazable mediante *merge commit*:** La integración hacia `main` se realiza mediante *merge commit* (evitando *Squash and Merge*), de manera que cada fase del marco de ciberseguridad permanezca individualmente auditable y trazable en el historial del repositorio.

---

## 4.2.3 Manejo de secretos y variables de entorno

### Página 58 — §4.2.3, Párrafo 1

**Dice:**
> En estricta observancia de los lineamientos del departamento y las buenas prácticas de DevSecOps, ninguna credencial de acceso, clave criptográfica ni parámetro institucional sensible se incluyó en el código fuente ni en el historial del repositorio. La gestión de la configuración sensible se resolvió desacoplando el entorno operativo mediante variables de entorno segregadas e inyectadas dinámicamente en tiempo de ejecución:

**Debe decir:**
> En estricta observancia de los lineamientos departamentales y las buenas prácticas de DevSecOps, ninguna credencial de acceso, clave criptográfica ni parámetro sensible se incorporó al código fuente ni al historial Git. Todos los secretos se gestionan mediante variables de entorno segregadas por propósito (de modo que comprometer una clave no compromete las demás), almacenadas como variables *Sensitive* en Vercel con valores distintos entre entornos (*Preview* y *Production*) y respaldadas fuera de la plataforma para las claves de cifrado e integridad irrecuperables (`DATA_ENCRYPTION_KEY`, `BLIND_INDEX_KEY` y `AUDIT_HMAC_KEY`), conforme a la plantilla `.env.example`:

### Página 58 — §4.2.3, Código 1 (*Variables de entorno*)

**Dice:**
> Código 1 actual (incluye `DATABASE_URL` con `sslmode=prefer`, `NEXTAUTH_SECRET`, `JWT_SIGNING_SECRET`, `LPR_SYSTEM_API_KEY`, `AES_ENCRYPTION_KEY`, y valores fijos de ejemplo para `BLIND_INDEX_KEY` y `K_AUDIT_SECRET` heredados de v3).

**Debe decir (REEMPLAZO COMPLETO de Código 1):**

**Código 1. Plantilla de variables de entorno segregadas (`.env.example`)**
```bash
# Persistencia (rol restringido sigte_app en la app; propietario solo para migraciones)
DATABASE_URL="postgresql://sigte_app:********@<host-pooler>/neondb?sslmode=require&pgbouncer=true"
DIRECT_URL="postgresql://sigte_owner:********@<host>/neondb?sslmode=require"

# Claves criptográficas independientes (256 bits cada una: openssl rand -hex 32)
JWT_SECRET="<64 hex>"
JWT_ISSUER="sigte.local"
JWT_AUDIENCE="sigte.app"
QR_SECRET="<64 hex>"                # Firma JWT de códigos QR (sin respaldo en JWT_SECRET)
ANON_COOKIE_KEY="<64 hex>"          # Firma HMAC de la cookie __Host-sigte_anon

# Privacidad en reposo e indexación ciega
DATA_ENCRYPTION_KEY="<64 hex>"      # Clave AES-256-GCM para patentes y RUT
DATA_ENCRYPTION_KEY_ID="k1"         # Versión activa para rotación (soporta DATA_ENCRYPTION_KEY_<ID>)
BLIND_INDEX_KEY="<64 hex>"          # Clave HMAC para índices ciegos y referencias seudónimas

# Auditoría forense (K_audit, aislada fuera de la base de datos)
AUDIT_HMAC_KEY="<64 hex>"

# Desafío anti-automatización, tareas programadas y endurecimiento
NEXT_PUBLIC_TURNSTILE_SITE_KEY="<site key>"
TURNSTILE_SECRET_KEY="<secret key>"
CRON_SECRET="<64 hex>"              # Autenticación Bearer de Vercel Cron
CSP_ENFORCE="true"                  # Report-Only por defecto; "true" activa CSP bloqueante
APP_URL="https://<dominio-sigte>"
```

### Página 58 — §4.2.3, Párrafo posterior al Código 1

**Dice:**
> El módulo src/lib/crypto.ts verifica de manera determinista la existencia de estos secretos al iniciar el proceso; si alguna de las claves requeridas no está declarada o posee una entropía menor a la esperada, la inicialización del sistema se interrumpe preventivamente.

**Debe decir:**
> Al arrancar el servidor Node.js, el gancho `register()` en `src/instrumentation.ts` invoca `assertKeys()` (`src/lib/keys.ts`) y `assertDatabaseTls()` (`src/lib/env.ts`). Esta validación exige en producción la presencia de las seis claves criptográficas independientes (`JWT_SECRET`, `QR_SECRET`, `DATA_ENCRYPTION_KEY`, `BLIND_INDEX_KEY`, `AUDIT_HMAC_KEY` y `ANON_COOKIE_KEY`), una longitud mínima de 32 bytes (256 bits) en hex o base64, que ninguna cadena vacía sea aceptada como válida, que **todas sean distintas entre sí**, y que tanto `DATABASE_URL` como `DIRECT_URL` declaren explícitamente `sslmode=require`, `verify-ca` o `verify-full`. Si alguna condición falla, el servidor aborta el arranque antes de atender tráfico; al mismo tiempo, las claves se cargan de forma diferida con caché por proceso (`key()`) para no interrumpir la compilación estática (`next build`), y `dataKeyFor(keyId)` habilita la rotación progresiva de la clave AES mediante variables `DATA_ENCRYPTION_KEY_<ID>`. En cuanto a los dispositivos LPR, no existe una clave estática global en entorno: cada cámara posee su propia credencial de 256 bits almacenada como *hash* SHA-256 en la tabla `LprDevice`.

---

## 4.2.4 Implementación técnica de los módulos críticos

### Página 59 — §4.2.4, Párrafo introductorio

**Dice:**
> Conforme a las recomendaciones metodológicas, en esta subsección no se incorpora código completo, sino fragmentos breves y representativos que justifican las decisiones técnicas adoptadas.

**Debe decir:**
> Conforme a las recomendaciones de la pauta departamental, en esta subsección se presentan únicamente fragmentos breves y representativos de los cinco núcleos críticos de seguridad implementados; el código fuente íntegro y sus suites de prueba permanecen disponibles en el repositorio del proyecto.

### Páginas 59–60 — §4.2.4, Bloque 1 (*Resolución de sesión y mitigación interactiva con CAPTCHA*)

#### Párrafo anterior al Código 2 (p. 59)

**Dice:**
> Resolución de sesión y mitigación interactiva con CAPTCHA (src/proxy.ts y src/lib/rate-limit.ts)
> Para solventar la restricción del entorno universitario, donde múltiples usuarios comparten la misma dirección IP pública institucional mediante NAT perimetral, la función resolveSessionId() implementa una cascada priorizada basada en credenciales criptográficas y cookies protegidas:

**Debe decir:**
> **Resolución de sesión firmada, limitación de tasa por capas y compuerta Turnstile (`src/lib/session-id.ts`, `src/lib/rate-limit.ts` y `src/lib/auth-gate.ts`)**
> Para operar en la red universitaria tras NAT compartido sin penalizar por dirección IP —y sin permitir que un atacante eluda los límites rotando cabeceras proporcionadas por el cliente como `x-session-id`—, el módulo `src/lib/session-id.ts` resuelve la referencia de sesión exclusivamente a partir de artefactos emitidos y firmados por el servidor: el *claim* `sid` del JWT de sesión verificado o la cookie anónima `__Host-sigte_anon` emitida por `src/proxy.ts` y verificada con `timingSafeEqual` (`ANON_COOKIE_KEY`). Si el cliente omite o altera la cookie, `sessionRefFrom()` retorna `null` y `captchaRequired()` exige el desafío inmediatamente, eliminando intentos gratuitos:

#### Código 2 (p. 59)

**Dice:**
> Código 2 actual (`resolveSessionId` aceptando `x-session-id`, `sigte_session_id`, `Bearer` token y retorno `"anon_fallback_session"`).

**Debe decir (REEMPLAZO COMPLETO de Código 2):**

**Código 2. Resolución de sesión firmada y evaluación de capas (`src/lib/session-id.ts` y `src/lib/rate-limit.ts`)**
```ts
// src/lib/session-id.ts — nunca acepta identificadores aportados por el cliente
export function sessionRefFrom(
  req: Pick<NextRequest, "cookies">,
  session?: Pick<SessionPayload, "sid"> | null
): string | null {
  if (session?.sid) return pseudonymRef("session", `sid:${session.sid}`);
  const anon = verifyAnonCookie(req.cookies.get(ANON_COOKIE)?.value);
  return anon ? pseudonymRef("session", `anon:${anon}`) : null;
}

// src/lib/rate-limit.ts — capas de sesión, cuenta y umbral global (sin IP ni bloqueo)
export function captchaRequired(sessionRef: string | null, state: FailureState): boolean {
  if (!sessionRef) return true; // descartar la cookie exige Turnstile siempre
  return (
    state.session >= CAPTCHA_AFTER ||
    state.account >= CAPTCHA_AFTER ||
    state.globalCaptchaOn ||
    state.global >= GLOBAL_CAPTCHA_THRESHOLD
  );
}
```

#### Párrafo entre Código 2 y Código 3 (p. 60)

**Dice:**
> Una vez resuelto el sessionId, el interceptor evalúa el umbral estricto de fallos (CONSECUTIVE_FAILURES_BEFORE_CAPTCHA = 2). Si se superan, intercepta las peticiones subsecuentes exigiendo la resolución obligatoria del desafío dinámico:

**Debe decir:**
> Todo el estado de los contadores se persiste en PostgreSQL (`RateLimitCounter`) mediante incrementos atómicos en una sola sentencia (`INSERT ... ON CONFLICT DO UPDATE`), garantizando consistencia entre instancias serverless. En los endpoints públicos interactivos (`/api/auth/login`, `/register`, `/account`, `/signup`, `/forgot-password` y `/reset-password`), la compuerta `authGate()` aplica primero la cuota `AUTH` (10 req/min por sesión, HTTP 429 + `Retry-After`) y luego verifica si alguna de las tres capas de fallos exige **Cloudflare Turnstile** (`CAPTCHA_AFTER = 2` en sesión o cuenta en ventana de 15 min, o `GLOBAL_CAPTCHA_THRESHOLD = 30` fallos globales en 60 s, activando el desafío global por 10 min). La verificación en servidor (`verifyTurnstile()`) nunca envía `remoteip`, exige coincidencia de `action`, `hostname` y frescura $\le 300\ \text{s}$, y falla cerrado con HTTP 503 si Cloudflare no responde en 3 s:

#### Código 3 (p. 60)

**Dice:**
> Código 3 actual (`isCaptchaRequiredForSession` en `src/proxy.ts` devolviendo `sessionId` en el 403 y llamando `resetSessionFailures`).

**Debe decir (REEMPLAZO COMPLETO de Código 3):**

**Código 3. Compuerta de autenticación y verificación de Cloudflare Turnstile (`src/lib/auth-gate.ts` y `/api/auth/login`)**
```ts
// src/lib/auth-gate.ts — aplicado en endpoints públicos interactivos (nunca en caseta)
const state = await failureState({ sessionRef, accountRef });
if (captchaRequired(sessionRef, state)) {
  if (!opts.turnstileToken) {
    await securityEventFrom(req, { type: "CAPTCHA_REQUIRED", sessionRef, detail: { action: opts.action } });
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Completa la verificación para continuar", code: "CAPTCHA_REQUIRED", captchaRequired: true },
        { status: 403, headers: { "X-Captcha-Required": "true" } }
      ),
    };
  }
  const verified = await verifyTurnstile(opts.turnstileToken, opts.action);
  if (!verified.ok) {
    if (verified.reason === "unavailable")
      return { ok: false, response: NextResponse.json({ code: "CAPTCHA_UNAVAILABLE" }, { status: 503 }) };
    await securityEventFrom(req, { type: "CAPTCHA_FAILED", sessionRef, detail: { action: opts.action } });
    return { ok: false, response: captchaResponse("La verificación no fue válida. Inténtalo de nuevo.") };
  }
  await securityEventFrom(req, { type: "CAPTCHA_PASSED", sessionRef, detail: { action: opts.action } });
}
```

#### Párrafo posterior al Código 3 (p. 60)

**Dice:**
> Este desacoplamiento garantiza que un atacante ejecutando fuerza bruta sobre una sesión sea contenido de inmediato sin degradar el acceso ni bloquear a otros usuarios legítimos que operan bajo la misma dirección IP pública institucional.

**Debe decir:**
> Al registrarse un fallo en `/api/auth/login`, `authFailure()` incrementa atómicamente los contadores de sesión, cuenta y plataforma (incluso ante correos inexistentes para evitar enumeración) y devuelve `captchaRequired: true` cuando el siguiente intento requerirá Turnstile, permitiendo al formulario mostrar el desafío de inmediato. Ninguna capa bloquea temporalmente la cuenta (evitando denegación de servicio dirigida contra guardias o administradores legítimos), y la respuesta 403 omite cualquier referencia de sesión interna. En las rutas del guardia (`withTenant` con `rateLimit: "ACCESS"` de 60 req/min) nunca se solicita CAPTCHA para preservar el ciclo operativo $\le 2\ \text{s}$.

---

### Páginas 60–61 — §4.2.4, Bloque 2 (*Seudonimización en reposo y búsqueda ciega determinista*)

#### Párrafo anterior al Código 4 (p. 60)

**Dice:**
> Seudonimización en reposo y búsqueda ciega determinista (src/lib/crypto.ts)
> Para resguardar las placas patentes y los identificadores civiles (RUT) en PostgreSQL sin comprometer la capacidad del nodo LPR de consultar registros en tiempo constante, se implementó un esquema que combina el cifrado simétrico autenticado (AES-256-GCM) con un índice ciego determinista (Blind Index) basado en HMAC-SHA256:

**Debe decir:**
> **Cifrado autenticado en reposo, búsqueda ciega determinista y referencias seudónimas (`src/lib/crypto.ts`)**
> Para proteger las patentes y los RUT en PostgreSQL manteniendo consultas exactas rápidas desde caseta y nodos LPR sin descifrar tablas completas, `src/lib/crypto.ts` combina cifrado simétrico autenticado AES-256-GCM (IV aleatorio de 12 bytes por registro, etiqueta de autenticación completa de 16 bytes exigida explícitamente en `createDecipheriv`, identificador de versión de clave `DATA_ENCRYPTION_KEY_ID` y datos autenticados asociados AAD que vinculan el texto cifrado a su tabla, fila y campo) con un índice ciego HMAC-SHA256 gobernado por `BLIND_INDEX_KEY`. En el caso de las patentes, el índice incorpora `organizationId` como ámbito (`scope`), impidiendo correlacionar una misma patente entre organizaciones distintas:

#### Código 4 (pp. 60–61)

**Dice:**
> Código 4 actual (`encryptSensitiveData` sin AAD ni `authTagLength` ni `keyId`, y `computeBlindIndex` sin ámbito por organización y usando `Buffer.from(BLIND_INDEX_KEY, "utf8")`).

**Debe decir (REEMPLAZO COMPLETO de Código 4):**

**Código 4. Cifrado autenticado AES-256-GCM con AAD e índice ciego con ámbito (`src/lib/crypto.ts`)**
```ts
const TAG_BYTES = 16; // Etiqueta GCM completa (128 bits, mitigación Semgrep gcm-no-tag-length)

export function encryptField(plaintext: string, aad: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key("DATA_ENCRYPTION_KEY").subarray(0, 32), iv, {
    authTagLength: TAG_BYTES,
  });
  cipher.setAAD(Buffer.from(aad, "utf8"));
  const ct = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return ["v1", dataKeyId(), iv.toString("base64url"), ct.toString("base64url"), cipher.getAuthTag().toString("base64url")].join(":");
}

export function blindIndex(kind: "plate" | "rut", normalized: string, scope = ""): string {
  return createHmac("sha256", key("BLIND_INDEX_KEY")).update(`${kind}:${scope}:${normalized}`).digest("hex");
}

export function pseudonymRef(kind: "actor" | "session" | "ip" | "account" | "device", value: string): string {
  return createHmac("sha256", key("BLIND_INDEX_KEY")).update(`${kind}:${value}`).digest("hex");
}
```

#### Párrafo posterior al Código 4 (p. 61)

**Dice:**
> La normalización previa asegura que las discrepancias en formato (como guiones o espacios) no afecten la coincidencia matemática del hash, permitiendo a las API Routes ejecutar consultas relacionales mediante coincidencia exacta (WHERE plateBlindIndex = :hash) en menos de 5 ms sin exponer la patente en texto claro en disco ni en volcados (dumps).

**Debe decir:**
> La normalización previa (`normalizePlate` y `normalizeRut` en `src/lib/masking.ts` y `src/lib/pii.ts`) asegura que las variaciones de formato (guiones, puntos, espacios o minúsculas) produzcan el mismo índice, permitiendo consultas exactas indexadas (`plateWhere` sobre la clave única compuesta `(organizationId, activePlateIndex)` y `rutIndexFor` sobre `User.rutIndex`) mediante índices B-tree en PostgreSQL ($O(\log n)$, cuya latencia real se evalúa en el Capítulo 5). La ligadura AAD garantiza que copiar un texto cifrado a otra fila haga fallar el descifrado, y la función `pseudonymRef()` genera referencias HMAC consistentes para actores, sesiones, cuentas e IPs en bitácoras y telemetría sin persistir valores en claro.

---

### Páginas 61–62 — §4.2.4, Bloque 3 (*Seudonimización y enmascaramiento transversal de identidades civiles*)

#### Título y Párrafo anterior al Código 5 (p. 61)

**Dice:**
> Seudonimización y enmascaramiento transversal de identidades civiles (src/lib/masking.ts)
> Para dar estricto cumplimiento al principio de Privacidad por Diseño (PbD) consagrado en la Ley N° 21.719, el sistema implementa en src/lib/masking.ts un conjunto de primitivas deterministas de disociación. Estas funciones se aplican de manera uniforme sobre los perfiles de Conductores, guardias, administradores de organización y administradores de plataforma, impidiendo que sus identificadores civiles naturales queden expuestos en interfaces operativas o en tramas perimetrales:

**Debe decir:**
> **Minimización y enmascaramiento en vistas y registros secundarios (`src/lib/masking.ts` y `src/lib/pii.ts`)**
> Distinguiendo técnicamente entre **seudonimización** (UUID v4, índices ciegos y referencias HMAC), **cifrado** (AES-256-GCM en reposo) y **minimización/enmascaramiento** en vistas, el módulo `src/lib/masking.ts` implementa funciones aplicadas exclusivamente **en el servidor** al construir respuestas de interfaz, notificaciones y detalles de `AuditLog`. En la caseta de portería (`toGuardVerdict` en `src/lib/pii.ts`), la respuesta hacia el guardia se restringe a la lista permitida `GUARD_VERDICT_KEYS`: nombre de pila con inicial del apellido paterno (`maskName`), patente completa (dato operativo que el guardia coteja directamente contra el vehículo físico), marca, modelo, color, bloque asignado y UUID opaco (`vehicleRef`). En contraste, todo texto persistido en claro en registros secundarios (`Notification.message` y `AuditLog.detail`) enmascara patentes y correos mediante `maskPlate()` y `maskEmail()`:

#### Código 5 (pp. 61–62)

**Dice:**
> Código 5 actual (`maskRut`, versión anterior de `maskName`, `maskEmail` y función inexistente `pseudonymizeUserData`).

**Debe decir (REEMPLAZO COMPLETO de Código 5):**

**Código 5. Enmascaramiento en servidor y construcción del DTO minimizado de caseta (`src/lib/masking.ts` y `src/lib/pii.ts`)**
```ts
// src/lib/masking.ts — aplicado siempre en servidor (notificaciones, auditoría y vistas)
export function maskPlate(plate: string): string {
  const p = normalizePlate(plate);
  if (p.length <= 4) return p.length <= 2 ? "*".repeat(p.length) : `${p[0]}${"*".repeat(p.length - 2)}${p[p.length - 1]}`;
  return `${p.slice(0, 2)}${"*".repeat(p.length - 4)}${p.slice(-2)}`;
}

export function maskName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return parts[0] ?? "";
  // Convención chilena: "Nombre1 [Nombre2] Apellido1 [Apellido2]"
  const surname = parts.length >= 4 ? parts[parts.length - 2] : parts[1];
  return `${parts[0]} ${surname[0].toUpperCase()}.`;
}

// src/lib/pii.ts — única tupla autorizada para el rol GUARD (verificada por guard-allowlist.test.ts)
export function toGuardVerdict(v: VerdictInput): GuardVerdict {
  const verdict: GuardVerdict = {
    veredicto: v.authorized ? "ALLOW" : "DENY",
    autorizado: v.authorized,
    nombreApellido: maskName(v.owner.name),
    patente: readPlate(v),
    vehiculo: [[v.make, v.model].filter(Boolean).join(" "), v.color].filter(Boolean).join(" · "),
    vehicleRef: v.id,
    bloque: v.currentBlock ? { id: v.currentBlock.id, name: v.currentBlock.name } : null,
  };
  if (!v.authorized) verdict.motivo = "VEHICULO_NO_AUTORIZADO";
  return verdict;
}
```

#### Párrafo posterior al Código 5 (p. 62)

**Dice:**
> Mediante este desacoplamiento, la capa de presentación y las respuestas JSON de las API Routes suprimen cualquier identificador directo, garantizando que un operador de caseta o un observador de tráfico perimetral no puedan reconstruir la identidad civil de los miembros de la comunidad universitaria.

**Debe decir:**
> Mediante este desacoplamiento en servidor, las respuestas JSON enviadas al guardia en `/api/access/lookup` y `/api/vehicles` suprimen por completo RUT, correo electrónico, número de credencial, rol, carrera e historial de infracciones (incluso cuando un `ADMIN` atiende la caseta solicitando `view=guard`), mientras que en consultas administrativas con vista completa en `GET /api/access/lookup` el acceso queda registrado como evento `PII_VIEW` de severidad `HIGH` sellado en la cadena de auditoría. Por su parte, las pantallas `/guard/search` y `/guard/occupancy` reemplazan cualquier filtrado en cliente por búsquedas exactas en servidor sobre patente o credencial.

---

### Página 63 — §4.2.4, Bloque 4 (*Integridad forense y encadenamiento criptográfico*)

#### Párrafo anterior al Código 6 (p. 63)

**Dice:**
> Integridad forense y encadenamiento criptográfico (src/lib/audit-chain.ts)
> El registro de accesos y sanciones implementa un mecanismo de sellado determinista donde cada registro n concatena la carga útil del evento (𝐷𝑛) con el hash del evento precedente (𝐻𝑛−1):

**Debe decir:**
> **Integridad forense y encadenamiento criptográfico (`src/lib/audit-chain.ts`)**
> La bitácora global `SecurityAuditLog` implementa un mecanismo de sellado determinista gobernado por `AUDIT_HMAC_KEY` ($K_{\text{audit}}$), iniciando en un bloque génesis derivado con la misma clave ($H_0 = \mathrm{HMAC\text{-}SHA256}_{K_{\text{audit}}}(\text{"SIGTE-GENESIS-v1"})$) y encadenando cada eslabón $n$ mediante $H_n = \mathrm{HMAC\text{-}SHA256}_{K_{\text{audit}}}(D_n \parallel \text{"|"} \parallel H_{n-1})$, donde $D_n$ serializa canónicamente secuencia, tipo de evento, organización, actor seudónimo (`actorRef`), sujeto (`subjectRef`), carga útil (`payload` sin PII) y marca temporal:

#### Código 6 (p. 63)

**Dice:**
> Código 6 actual (`calculateNextAuditHash` usando `canonicalJsonStringify` y `process.env.K_AUDIT_SECRET!`, sin candado transaccional ni secuencia/organización en `D_n`).

**Debe decir (REEMPLAZO COMPLETO de Código 6):**

**Código 6. Encadenamiento criptográfico y serialización transaccional (`src/lib/audit-chain.ts`)**
```ts
const CHAIN_LOCK = 727274; // Candado transaccional PostgreSQL que evita bifurcaciones

export function computeChainHash(prevHash: string, e: Sealed): string {
  const D = canonicalStringify({
    sequence: e.sequence.toString(),
    eventType: e.eventType,
    organizationId: e.organizationId,
    actorRef: e.actorRef,
    subjectRef: e.subjectRef ?? null,
    payload: e.payload,
    createdAt: e.createdAt.toISOString(),
  });
  return createHmac("sha256", key("AUDIT_HMAC_KEY")).update(`${D}|${prevHash}`).digest("hex");
}

export async function appendChainBatch(tx: Prisma.TransactionClient, events: ChainEvent[]) {
  if (events.length === 0) return [];
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(${CHAIN_LOCK})`;
  const last = await tx.securityAuditLog.findFirst({
    orderBy: { sequence: "desc" },
    select: { sequence: true, hash: true },
  });
  let sequence = last?.sequence ?? BigInt(0);
  let prevHash = last?.hash ?? genesisHash();
  // Calcula cada eslabón y ejecuta createMany dentro de la misma transacción del negocio
}
```

#### Párrafo 1 posterior al Código 6 (p. 63)

**Dice:**
> Dado que la clave 𝐾𝑎𝑢𝑑𝑖𝑡 reside exclusivamente en la memoria del servicio de aplicación y está aislada de la base de datos, un actor con privilegios administrativos directos en PostgreSQL no puede alterar retrospectivamente una tupla histórica sin romper de forma matemática la secuencia de hashes, impidiendo el repudio o la manipulación de evidencias ante auditorías administrativas o judiciales.

**Debe decir:**
> Dado que `AUDIT_HMAC_KEY` ($K_{\text{audit}}$) reside exclusivamente en el entorno de ejecución de la aplicación y está aislada de PostgreSQL, ni siquiera un actor con privilegios de propietario en la base de datos puede alterar, insertar o eliminar un eslabón **intermedio** sin romper la continuidad matemática de la secuencia. Al no implementarse un anclaje criptográfico externo periódico, la eliminación simultánea de los últimos eslabones de la cola por un superusuario de base de datos constituye un riesgo residual aceptado que se declara explícitamente en §5.4 y se propone mitigar en el Capítulo 6.

#### Párrafo 2 posterior al Código 6 (p. 63)

**Dice:**
> Un componente crítico del diseño de inmutabilidad es la función auxiliar canonicalJsonStringify(payload). Esta función ordena recursivamente las claves de los objetos antes de serializarlos a texto plano, eliminando la ambigüedad inherente al orden de inserción de propiedades en los motores de JavaScript. De este modo, la cadena de concatenación 𝐷𝑛 ∥ 𝐻𝑛−1 produce una representación canónica invariante, asegurando que el cálculo determinista 𝐻𝑛 = 𝐻𝑀𝐴𝐶−𝑆𝐻𝐴256𝐾𝑎𝑢𝑑𝑖𝑡(𝐷𝑛 ∥ 𝐻𝑛−1)proporcione exactamente el mismo resumen criptográfico durante las auditorías forenses posteriores, a menos que los datos hayan sido efectivamente adulterados.

**Debe decir:**
> Un componente crítico del diseño de inmutabilidad es la función auxiliar `canonicalStringify()`, que ordena recursivamente las claves de los objetos, normaliza fechas a ISO 8601 y `bigint` a texto, y omite propiedades `undefined`, eliminando cualquier ambigüedad de serialización entre ejecuciones de JavaScript o PostgreSQL (`JSONB`). De este modo, el cálculo determinista $H_n = \mathrm{HMAC\text{-}SHA256}_{K_{\text{audit}}}(D_n \parallel \text{"|"} \parallel H_{n-1})$ reproduce exactamente el mismo sello durante toda verificación forense posterior (`verifyChain()`, en lotes de 1 000 registros y con comparación en tiempo constante) mientras no exista adulteración.

#### `[AGREGAR PÁRRAFO NUEVO]` — Página 63, §4.2.4, después del Párrafo 2 posterior al Código 6

> *Motivo: documentar dos piezas clave realmente implementadas en `audit-chain.ts` e `integrity.ts` que dan soporte a `RQ-04` y a su convivencia con `RT-05`.*

**Agregar:**
> Complementariamente, la función `sealPayload()` calcula un resumen SHA-256 versionado (`rowDigest`, con listas explícitas de columnas `DIGEST_FIELDS` para que futuras migraciones no invaliden sellos previos) y guarda la fecha probatoria (`at`) de cada fila de `AccessLog`, `Infraction` y `AuditLog`. Al ejecutarse `POST /api/platform/audit/verify` (`runIntegrityCheck()` en `src/lib/integrity.ts`), el verificador valida tanto la cadena (`verifyChain()`) como la correspondencia de cada fila de negocio (`verifyRows()`), aceptando una fila ausente **únicamente** si su fecha probatoria sellada es anterior al corte (`cutoffs`) de un eslabón `DATA_PRUNING` posterior a su sello; finalmente, el propio resultado de auditoría se registra como un eslabón `CHAIN_VERIFIED`.

---

### `[AGREGAR BLOQUE NUEVO]` — Página 63, §4.2.4, al final de la subsección (antes de §4.2.5)

> *Motivo: `RT-01 / RQ-05` (QR efímero de un solo uso y consumo atómico en `UsedNonce`) es el primer requerimiento técnico del marco y no contaba con fragmento representativo en §4.2.4.*

**Agregar:**

> **Emisión efímera de códigos QR y consumo atómico anti-replay (`src/lib/qr.ts` y `src/app/api/access/route.ts`)**
> Para corregir tanto la reutilización dentro de la ventana de 5 minutos como el defecto preliminar que permitía registrar accesos por `QR` enviando un `vehicleId` sin revalidar el token, `src/lib/qr.ts` encapsula la emisión y verificación JWT estricta (`sigte-qr+jwt`, `alg: ["HS256"]`, `aud: "sigte.qr"` y coincidencia de `org`), mientras `POST /api/access` exige `qrToken` en una unión discriminada de Zod e inserta el `jti` en `UsedNonce` dentro de la misma transacción que persiste `AccessLog` y su eslabón de auditoría:
>
> **Código 7. Verificación estricta de QR y consumo atómico anti-replay (`src/lib/qr.ts` y `src/app/api/access/route.ts`)**
> ```ts
> // src/lib/qr.ts — restringe algoritmo (rechaza alg: none), typ, iss, aud y organización
> const { payload, protectedHeader } = await jwtVerify(token, key("QR_SECRET"), {
>   algorithms: ["HS256"], audience: "sigte.qr", issuer: ISSUER, typ: "sigte-qr+jwt",
>   clockTolerance: 5, requiredClaims: ["sub", "jti", "exp", "iat"],
> });
> if (protectedHeader.typ !== "sigte-qr+jwt" || payload.org !== organizationId)
>   return { ok: false, error: "otra_org" };
>
> // src/app/api/access/route.ts — consumo atómico del jti dentro de la transacción de acceso
> if (qr) {
>   try {
>     await tx.usedNonce.create({
>       data: { jti: qr.jti, organizationId, vehicleId: qr.vehicleId, guardRef: actorRef(session.sub), expiresAt: qr.expiresAt },
>     });
>   } catch (err) {
>     if (isUniqueViolation(err)) throw new QrReplay(); // revierte toda la transacción → HTTP 409
>     throw err;
>   }
> }
> ```

---

## 4.2.5 Despliegue en laboratorio y gestión de dependencias

### Páginas 63–64 — §4.2.5, Párrafo introductorio y 3 Viñetas

**Dice:**
> El entorno de ejecución experimental se aprovisionó de manera aislada utilizando contenedores Docker para garantizar la reproducibilidad de los resultados:
> • Entorno de persistencia: Se desplegó una instancia local del motor PostgreSQL mediante la imagen oficial postgres:16-alpine, exponiendo el puerto estándar 5432 mapeado internamente hacia un volumen seguro. La sincronización del modelo de datos y la creación de restricciones de integridad atómica se ejecutaron mediante Prisma CLI (pnpm prisma migrate deploy).
> • Gestión de paquetes y minimización de superficie: La gestión de dependencias se centralizó a través de pnpm, priorizando bibliotecas especializadas y con mínimo árbol de subdependencias: @prisma/client para persistencia relacional tipada, zod para validación estricta de esquemas en servidor, jose y funciones criptográficas nativas de Node.js (node:crypto) para primitivas HMAC, AES-GCM y JWT.
> • Endurecimiento de cabeceras HTTP: A nivel de servidor web, el archivo next.config.ts se parametrizó para inyectar cabeceras de respuesta defensivas en cada transacción: Strict-Transport-Security (max-age=63072000; includeSubDomains; preload), X-Frame-Options: DENY, X-Content-Type-Options: nosniff, Referrer-Policy: strict-origin-when-cross-origin y directrices restrictivas de Content-Security-Policy (CSP).

**Debe decir:**
> Para asegurar reproducibilidad y paridad con el despliegue serverless en Vercel + Neon sin intervenir infraestructura universitaria, el entorno experimental y la gestión de dependencias se configuraron bajo tres directrices de endurecimiento:
> - **Entorno de persistencia y separación de privilegios:** El laboratorio local y el *job* de integración en CI ejecutan `postgres:16-alpine` en contenedor Docker aislado (mientras que el entorno desplegado de pruebas utiliza Neon PostgreSQL 16 con `sslmode=require`). Las 25 migraciones SQL —incluyendo la conversión a UUID v4, los *triggers* *append-only* y el cifrado de PII— se aplican mediante `pnpm prisma migrate deploy` usando el rol propietario (`DIRECT_URL`). A continuación se ejecuta el script idempotente `prisma/sql/roles.sql`, que aprovisiona el rol aplicativo restringido `sigte_app` (`NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS`) revocando `UPDATE`, `DELETE` y `TRUNCATE` sobre `SecurityAuditLog`, `UPDATE` y `TRUNCATE` sobre `AccessLog` y `AuditLog`, `TRUNCATE` sobre `Infraction` y todo permiso sobre `_prisma_migrations`. De este modo, la aplicación (`DATABASE_URL`) no es propietaria de las tablas y no puede desactivar *triggers*.
> - **Gestión de paquetes y endurecimiento de la cadena de suministro:** Las dependencias se administran exclusivamente con `pnpm` 11.8.0 (eliminando `package-lock.json` para evitar archivos de bloqueo desincronizados), priorizando bibliotecas focalizadas (`next` 16.4.3, `react` 19.2.8, `@prisma/client` 6.19.3, `zod` 4.6.7, `jose` 6.2.4, `bcryptjs` 3.0.3 y `node:crypto`). El archivo `pnpm-workspace.yaml` endurece la cadena de suministro fijando `minimumReleaseAge: 10080` (ventana de maduración de 7 días antes de aceptar versiones recién publicadas), `blockExoticSubdeps: true`, `trustPolicy: no-downgrade` (con cuatro excepciones históricas auditadas y fijadas por versión) y `overrides` específicos para corregir dependencias transitivas vulnerables; las actualizaciones periódicas se automatizan semanalmente con `.github/dependabot.yml` (también con *cooldown* de 7 días).
> - **Endurecimiento de cabeceras HTTP, CSP con *nonce* y cookies:** El archivo `next.config.ts` inyecta en todas las rutas las cabeceras estáticas `Strict-Transport-Security` (`max-age=63072000; includeSubDomains; preload`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` y `Permissions-Policy: camera=(self), microphone=(), geolocation=()`. De forma complementaria, `src/proxy.ts` genera por petición una política `Content-Security-Policy` dinámica con *nonce* criptográfico (`src/lib/csp.ts`: `script-src 'self' 'nonce-<n>' 'strict-dynamic' https://challenges.cloudflare.com`, `frame-src https://challenges.cloudflare.com`, `object-src 'none'`, `frame-ancestors 'none'`, `upgrade-insecure-requests`), propagando el *nonce* a `ThemeProvider` (`next-themes`) en `src/app/layout.tsx` mediante la cabecera `x-nonce`. La CSP se despliega por defecto en modo `Content-Security-Policy-Report-Only` y se conmuta a modo bloqueante mediante `CSP_ENFORCE=true`. Finalmente, en producción las cookies de sesión y anónima emplean el prefijo `__Host-` (`Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`).

---

## 4.3 Integración con otros componentes o herramientas

### Página 64 — §4.3.1, Párrafo introductorio y 3 Viñetas

**Dice:**
> 4.3.1 Compuertas automatizadas en el pipeline de CI/CD (GitHub Actions)
> La integración continua de la plataforma incorpora compuertas automatizadas de seguridad (Quality Gates) mediante flujos de trabajo orquestados en GitHub Actions (.github/workflows/ci.yml). En lugar de depender de revisiones manuales periódicas, cada evento de inserción de código (push) o solicitud de extracción (pull request) desencadena una secuencia de verificación dividida en tres etapas preventivas:
> • Análisis Estático de Seguridad de Aplicaciones (SAST): Se ejecuta una validación rigurosa de tipos y buenas prácticas con TypeScript (tsc --noEmit) y ESLint, complementada con el análisis de esquemas tipados mediante Zod. Esta verificación previene la introducción de desbordamientos de tipos, omisiones de validación en parámetros de entrada y fallos lógicos a nivel de servidor.
> • Análisis de Composición de Software (SCA): Mediante la invocación programada del motor de auditoría del gestor de paquetes (pnpm audit), el pipeline examina de forma exhaustiva el árbol completo de dependencias de terceros. El flujo detiene automáticamente la compilación si detecta cualquier librería afectada por vulnerabilidades públicas conocidas (CVEs) clasificadas con severidad Alta o Crítica, satisfaciendo el requerimiento RT-09 / RQ-09.
> • Escaneo Automatizado de Credenciales y Secretos: A través del script scripts/security-audit.mjs, se inspecciona el árbol del repositorio en busca de patrones de cadenas de alta entropía, llaves privadas, certificados o credenciales hardcodeadas antes de permitir la fusión hacia la rama principal, impidiendo la fuga de información sensible.

**Debe decir:**
> **4.3.1 Compuertas automatizadas en el pipeline de CI/CD (GitHub Actions)**
> La integración continua de la plataforma opera mediante cinco *jobs* independientes y obligatorios definidos en `.github/workflows/ci.yml`, ejecutados con permisos mínimos (`permissions: { contents: read }`), acciones de GitHub fijadas por *commit SHA* inmutable (mitigando ataques de cadena de suministro sobre etiquetas mutables) e imágenes Docker fijadas por versión exacta. Cada `push` o *Pull Request* dispara las siguientes compuertas:
> - **Calidad estática, pruebas unitarias y compilación (`job: test`):** Ejecuta `pnpm exec tsc --noEmit`, `pnpm lint`, `pnpm test` (**63 archivos / 599 pruebas unitarias**, incluyendo la matriz RBAC de 140 casos y la lista permitida de caseta) y `pnpm build`. El chequeo de tipos y ESLint actúan como compuertas de calidad de ingeniería y no reemplazan al análisis estático de seguridad.
> - **Análisis Estático de Seguridad de Aplicaciones — SAST (`job: sast`):** Ejecuta `semgrep/semgrep:1.95.0` con los conjuntos de reglas de seguridad `p/typescript`, `p/owasp-top-ten` y `p/secrets` bajo bandera `--error`, deteniendo el pipeline ante cualquier hallazgo de seguridad (por ejemplo, detectó durante la implementación la regla `gcm-no-tag-length` en `src/lib/crypto.ts`, remediada exigiendo etiqueta de 16 bytes).
> - **Análisis de Composición de Software — SCA (`job: sca`):** Ejecuta `pnpm audit --audit-level high` sobre el árbol completo de dependencias (incluyendo `devDependencies`, sin `--prod`), bloqueando cualquier paquete con vulnerabilidades Altas o Críticas (`RT-09` / `RQ-09`). Se complementa con `.github/dependabot.yml` para propuestas semanales con *cooldown* de 7 días.
> - **Detección de Secretos en Historial Completo (`job: secrets`):** Ejecuta `zricethezav/gitleaks:v8.21.2` con clonado completo (`fetch-depth: 0`), salida redactada (`--redact --exit-code 1`) y una lista permitida mínima declarada en `.gitleaks.toml` (claves públicas de prueba de Turnstile, *placeholders* de `.env.example`, valores ficticios de CI y archivos de prueba).
> - **Pruebas de Integración sobre PostgreSQL 16 Real (`job: integration`):** Levanta un contenedor `postgres:16-alpine`, aplica `prisma migrate deploy` como propietario, ejecuta `prisma/sql/roles.sql` para crear `sigte_app` y corre `pnpm test:integration` (**5 suites / 22 pruebas** cubriendo anti-replay concurrente, sabotaje contra *triggers* y cadena HMAC, retención real y ausencia de PII en claro, limitación de tasa por capas sin IP e integración LPR). Este *job* reemplazó al antiguo flujo `qa-quality-gate.yml` (que suprimía códigos de salida de Newman sin levantar servidor). Los cinco *jobs* están configurados como *required status checks* en las reglas de protección de la rama `main` en GitHub.

### Páginas 64–65 — §4.3.2 (*Orquestación y persistencia relacional aislada*)

**Dice:**
> • Contenerización con Docker: El motor de base de datos se despliega de forma local y aislada mediante la imagen oficial postgres:16-alpine. Esta segmentación permite confinar la persistencia a una red virtual interna, restringiendo las conexiones entrantes exclusivamente a la interfaz de loopback (127.0.0.1) y protegiendo los puertos frente a accesos no autorizados desde redes locales adyacentes.
> • Gestión de Datos con Prisma ORM: El esquema relacional se sincroniza de forma determinista mediante Prisma CLI (prisma migrate deploy). El cliente de Prisma abstrae el acceso al motor de datos aplicando consultas parametrizadas por defecto, lo que neutraliza de origen los vectores de inyección SQL (SQLi). Asimismo, el esquema modela las restricciones de unicidad sobre la tabla UsedNonce y los campos de indexación ciega (plateBlindIndex), permitiendo que el motor relacional ejecute el control anti-replay y la búsqueda de patentes de forma atómica y consistente.

**Debe decir:**
> - **Contenerización en Laboratorio y CI (`postgres:16-alpine`) frente a Despliegue en Neon:** Para el laboratorio local y el *job* `integration` de GitHub Actions, PostgreSQL 16 se ejecuta de manera aislada con la imagen oficial `postgres:16-alpine` vinculada a la interfaz local (`127.0.0.1`), evitando cualquier dependencia de bases externas. Como salvaguarda adicional, `src/integration/setup.ts` inspecciona `DATABASE_URL` y `DIRECT_URL` antes de ejecutar pruebas de integración y aborta automáticamente si apuntan fuera de `localhost`/`127.0.0.1`/`postgres`. En el entorno desplegado en vivo, la persistencia corre sobre **Neon PostgreSQL 16**, con cifrado de volumen AES-256 gestionado por el proveedor y conexiones TLS obligatorias (`sslmode=require`).
> - **Gestión de Datos con Prisma ORM:** El esquema relacional se sincroniza de forma determinista con `prisma migrate deploy` usando `DIRECT_URL`. El cliente de Prisma aplica consultas parametrizadas por defecto (neutralizando inyección SQL, incluso en las sentencias con plantillas etiquetadas `$queryRaw`/`$executeRaw` del limitador de tasa y del candado transaccional) y modela explícitamente las restricciones únicas de `UsedNonce.jti`, `User.rutIndex`, `(organizationId, activePlateIndex)` en `Vehicle` y `(lprDeviceId, lprCaptureId)` en `AccessLog`.

### Página 65 — §4.3.3 (*Intermediación con nodos perimetrales LPR y pasarelas de hardware*)

**Dice:**
> • Autenticación de Servicio Perimetral: Debido a que las cámaras LPR en caseta operan de forma autónoma sin una sesión interactiva de usuario, la autorización se canaliza a través del endpoint /api/access/lpr mediante la cabecera dedicada X-LPR-API-Key. Esta credencial de máquina a máquina (M2M) cuenta con una alta entropía y se valida en tiempo constante dentro del middleware de la API.
> • Canal Seguro y Resiliencia Perimetral: Toda la comunicación se encripta mediante HTTPS forzando el protocolo TLS 1.2+ con suites criptográficas robustas (RT-08). Paralelamente, el módulo de resiliencia (src/lib/resilience.ts) supervisa de manera continua el latido (heartbeat) del nodo LPR; en caso de degradación de red o falla física en la cámara, el sistema señaliza automáticamente la conmutación hacia el método secundario de contingencia (lectura de QR dinámico o cédula de identidad por el guardia) en menos de 5 segundos, garantizando la continuidad operativa estipulada en el requerimiento RQ-08.

**Debe decir:**
> - **Autenticación M2M por Dispositivo y Organización (`src/lib/lpr.ts` y `src/lib/lpr-auth.ts`):** Cada cámara LPR se registra en la tabla `LprDevice` asociada a su organización (requiriendo la característica `LPR` en el plan) y recibe una clave única de 256 bits con formato `sigte_lpr_<prefijo8>_<secreto43>`, mostrada una sola vez al crear o rotar (`POST /api/lpr-devices` y `PATCH /api/lpr-devices/[id]`) y almacenada en base de datos únicamente como prefijo indexado (`keyPrefix`) y *hash* SHA-256 (`keyHash`). El envoltorio `withLprDevice` valida la cabecera `X-LPR-API-Key` comparando el *hash* en tiempo constante (`timingSafeEqual`), verifica vigencia y estado de la organización, aplica la cuota `LPR` (120 req/min) y registra `LPR_KEY_INVALID` (`HIGH`, sellado en cadena) ante cualquier rechazo (HTTP 401).
> - **Canal Seguro y Resiliencia Perimetral Persistida en BD:** Toda comunicación entre nodos LPR y backend transita sobre HTTPS con TLS 1.2 o superior (TLS 1.3 preferente). Debido a que las funciones serverless no comparten memoria entre instancias, el estado de salud no reside en memoria: cada cámara envía un latido cada 2 segundos (`LPR_HEARTBEAT_MS = 2 000 ms`) hacia `POST /api/access/lpr/heartbeat`, actualizando `LprDevice.lastSeenAt` y `lastLatencyMs` en PostgreSQL. La PWA del guardia consulta `GET /api/lpr-devices/status` cada 1 segundo (`LPR_STATUS_POLL_MS = 1 000 ms`); si el último latido excede `3,5 segundos` (`LPR_OFFLINE_AFTER_MS = 3 500 ms`), el backend marca el dispositivo como fuera de línea mediante una actualización condicional atómica (generando un único evento `LPR_OFFLINE` aunque varios guardias consulten simultáneamente) y la interfaz conmuta automáticamente al modo de contingencia (QR efímero o credencial institucional) en un peor caso acotado a **$\le 4{,}5\ \text{s}$** (cumpliendo estrictamente el umbral $\le 5\ \text{s}$ de `RQ-08`).

### Página 65 — §4.3.4 (*Registro estructurado de eventos y telemetría forense (`SecurityEvent`)*)

**Dice:**
> • Estructuración y Minimización de Logs: Los eventos anómalos (activaciones del desafío CAPTCHA tras 2 fallos consecutivos, intentos de retransmisión de nonces, errores de autenticación y accesos denegados por RBAC) se registran de forma estructurada en la entidad SecurityEvent.
> • Preservación de la Privacidad en Telemetría: En cumplimiento con los principios de minimización y seudonimización de la Ley N° 21.719, el módulo de logging no registra datos personales en texto claro (PII). Como resguardo técnico, el identificador de sesión se procesa a través de la función pseudonymizeSessionId(sessionId) y la identidad del operador se transforma en un hash irreversible (actorHash), almacenando únicamente marcas de tiempo ISO 8601, direcciones IP de origen y códigos de error normalizados. Esto asegura una cobertura de eventos de seguridad superior al 95% (RQ-07) sin comprometer la privacidad de los usuarios ante eventuales revisiones forenses.

**Debe decir:**
> - **Catálogo Estructurado, Operación *Best-Effort* y Revisión Forense (`src/lib/security-events.ts`):** El modelo `SecurityEvent` cubre un catálogo de **15 tipos de evento** (`AUTH_FAILURE`, `CAPTCHA_REQUIRED`, `CAPTCHA_FAILED`, `CAPTCHA_PASSED`, `RATE_LIMITED`, `GLOBAL_CAPTCHA_ON`, `QR_INVALID`, `QR_EXPIRED`, `QR_REPLAY`, `RBAC_DENIED`, `TENANT_DENIED`, `LPR_KEY_INVALID`, `LPR_OFFLINE`, `LPR_ONLINE` y `PII_VIEW`) clasificados en cuatro niveles de severidad (`LOW`, `MEDIUM`, `HIGH` y `CRITICAL`). La función `recordSecurityEvent()` opera en modo *best-effort* para que un error de telemetría jamás interrumpa la apertura o validación en portería; los eventos `HIGH` y `CRITICAL` se sellan además automáticamente como eslabones `SECURITY_EVENT` en `SecurityAuditLog`. La revisión centralizada la realiza el `SUPER_ADMIN` desde la pestaña de eventos de seguridad en `/platform/audit` (`GET /api/platform/security-events`, filtrable por tipo y organización).
> - **Preservación de la Privacidad y Retención en Telemetría:** En cumplimiento de la Ley N° 21.719, `SecurityEvent` no almacena ningún dato personal ni dirección IP en texto claro. Tanto la sesión (`sessionRef`), como el actor (`actorRef`) y la IP de origen extraída del proxy (`ipRef`) se transforman en referencias HMAC-SHA256 de 64 caracteres hexadecimales mediante `pseudonymRef("session" | "actor" | "ip", ...)` con `BLIND_INDEX_KEY`; explícitamente, `ipRef` se conserva únicamente con fines de correlación forense y **nunca** participa en decisiones de limitación de tasa. El campo `detail` admite solo códigos normalizados, conteos y UUIDs opacos. Todos los registros de `SecurityEvent` se depuran automáticamente al cumplir **1 año** (`src/lib/retention.ts`), asegurando una cobertura verificada del 100 % (`15/15`, superando la meta $\ge 95\ \%$ de `RQ-07`).

### `[AGREGAR SUBSECCIÓN NUEVA]` — Página 65, después de §4.3.4 (antes de §4.4)

> *Motivo (`estructura_ciberseguridad.pdf`, §4.3, p. 8): esta sección debe documentar explícitamente la integración con servicios cloud, gestores de secretos y servicios externos de apoyo.*

**Agregar:**

> **4.3.5 Integración con servicios cloud y externos de seguridad**
> - **Vercel (Ejecución Serverless, Secretos y Cron):** Aloja la aplicación Next.js con redirección automática HTTP→HTTPS (`308`), negociación TLS 1.2/1.3 (con PFS) y custodia de variables de entorno en modo *Sensitive* aisladas por entorno. Adicionalmente, `vercel.json` programa la invocación diaria de `GET /api/cron/pruning` (`0 7 * * *` UTC) autenticada mediante `Authorization: Bearer <CRON_SECRET>` validado en tiempo constante (`src/lib/cron-auth.ts`).
> - **Cloudflare Turnstile (`src/lib/turnstile.ts` y `src/components/Turnstile.tsx`):** Integrado con renderizado explícito en los formularios públicos únicamente cuando el backend responde `CAPTCHA_REQUIRED`. El servidor valida los tokens contra `challenges.cloudflare.com/turnstile/v0/siteverify` con clave de idempotencia aleatoria, *timeout* de 3 segundos, sin reenviar `remoteip` y con política *fail-closed* (HTTP 503). En desarrollo, CI y entornos *Preview* se emplean las claves de prueba públicas de Cloudflare.
> - **Resend (`src/lib/email.ts`):** Gestiona el envío transaccional de enlaces de recuperación de contraseña (tokens aleatorios almacenados como *hash* SHA-256 con caducidad acotada y límite de 3 solicitudes cada 15 min) e invitaciones de un solo uso a organizaciones.

---

## 4.4 Consideraciones éticas y de autorización

### Página 66 — §4.4.1, Viñeta 1 (*Aislamiento de la infraestructura productiva*)

**Dice:**
> • Aislamiento de la infraestructura productiva: Todas las pruebas de concepto (PoC), simulaciones de inyección de tokens duplicados (replay attacks), validaciones de control de acceso (RBAC) y pruebas de carga concurrente se ejecutaron de manera exclusiva en un entorno de laboratorio local, cerrado y controlado. En ningún momento se realizaron pruebas ofensivas, escaneos de puertos ni inyecciones contra la infraestructura en producción de la Universidad Técnica Federico Santa María ni contra las redes institucionales activas de la sede Viña del Mar.

**Debe decir:**
> - **Aislamiento de la infraestructura productiva y entornos propios autorizados:** Todas las pruebas de seguridad, ataques de repetición concurrentes (*replay attacks*), validaciones RBAC/BOLA, simulaciones de manipulación SQL, escaneos pasivos (OWASP ZAP Baseline) y pruebas de carga (`k6`) se ejecutaron exclusivamente sobre **dos entornos propios, aislados y autorizados**: (1) un laboratorio local contenerizado (`postgres:16-alpine`), protegido adicionalmente por la salvaguarda de código en `src/integration/setup.ts` que impide ejecutar pruebas de integración sobre bases remotas, y (2) un despliegue dedicado de pruebas en Vercel + Neon con población exclusivamente sintética. En ningún momento se realizaron pruebas ofensivas, escaneos de puertos ni inyecciones contra la infraestructura productiva o las redes activas de la Universidad Técnica Federico Santa María.

### Página 66 — §4.4.1, Viñeta 2 (*Prohibición de intrusión física o explotación perimetral*)

**Dice:**
> • Prohibición de intrusión física o explotación perimetral: Las evaluaciones no contemplaron ataques de penetración física, interferencias por radiofrecuencia a las barreras electromecánicas, interceptación no autorizada sobre el cableado de red de las casetas ni técnicas de ingeniería social dirigidas al personal de vigilancia o a los conductores. Los vectores evaluados se limitaron estrictamente a las interfaces lógicas de aplicación (APIs), los esquemas de sesión, las restricciones criptográficas y la capa de persistencia relacional en contenedores aislados.

**Debe decir:**
> - **Prohibición de intrusión física o explotación perimetral:** Las evaluaciones no contemplaron ataques de penetración física, interferencias a barreras electromecánicas, intervención del cableado de red en casetas ni técnicas de ingeniería social sobre guardias o conductores. La integración con nodos LPR se validó mediante emulación HTTP M2M autenticada contra las APIs propias, limitando estrictamente el alcance a las interfaces lógicas de aplicación, la gestión de sesiones, las primitivas criptográficas y la persistencia relacional bajo control del proyecto.

### Página 66 — §4.4.2, Viñeta 1 (*Uso de datos sintéticos y simulados*)

**Dice:**
> • Uso de datos sintéticos y simulados: Durante la totalidad de la fase de pruebas experimentales, no se utilizaron registros de identidad civil reales ni historiales efectivos de conductores del campus. La población de prueba en la base de datos de laboratorio se construyó mediante un script determinista de siembra (scripts/seed.ts), el cual generó perfiles ficticios para todos los roles (USER, GUARD, ADMIN) combinados con placas patentes ficticias estructuradas según el formato vehicular chileno.

**Debe decir:**
> - **Uso de datos sintéticos y simulados:** Durante toda la fase de desarrollo y validación no se utilizaron identidades civiles reales ni registros efectivos de tránsito del campus. La población sintética se generó mediante `prisma/seed.ts`, poblando dos organizaciones ficticias (`USM Sede Viña del Mar` y `USM Campus Valparaíso`) con cuentas para los **cuatro roles** (`USER`, `GUARD`, `ADMIN` y `SUPER_ADMIN`), patentes y RUT ficticios con formato chileno y accesos/infracciones sellados en `SecurityAuditLog`. Por seguridad operativa, las contraseñas de prueba pueden sobrescribirse mediante `SEED_PASSWORD` y la ejecución del *seed* permanece bloqueada en producción salvo habilitación explícita (`ALLOW_PROD_SEED=true`).

### Página 66 — §4.4.2, Viñeta 2 (*Seudonimización transversal por diseño*)

**Dice:**
> • Seudonimización transversal por diseño: En cumplimiento del principio de Privacidad por Diseño (PbD), los datos generados se sometieron a las funciones de disociación y enmascaramiento implementadas en src/lib/masking.ts y src/lib/crypto.ts. Las tablas operativas y bitácoras asociaron a los usuarios únicamente mediante identificadores opacos (UUID v4), sustituyendo cualquier correlación directa con RUT, teléfonos o correos electrónicos.

**Debe decir:**
> - **Disociación criptográfica y enmascaramiento por diseño:** En cumplimiento de la Ley N° 21.719, los datos de prueba se almacenaron bajo las mismas salvaguardas que en operación: identificadores opacos UUID v4 en todas las tablas, cifrado autenticado AES-256-GCM con AAD e índice ciego para patentes y RUT (`src/lib/crypto.ts` y `src/lib/pii.ts`), referencias HMAC (`pseudonymRef`) en `SecurityAuditLog` y `SecurityEvent`, y enmascaramiento en servidor (`src/lib/masking.ts`) para las notificaciones (`Notification.message`) y los detalles de `AuditLog`.

### Páginas 66–67 — §4.4.2, Viñeta 3 (*Protección de volcados y evidencias*)

**Dice:**
> • Protección de volcados y evidencias: Para las comprobaciones de laboratorio orientadas a verificar la ininteligibilidad de los respaldos (dumps de PostgreSQL), se constató la ausencia de identificadores civiles en texto claro, corroborando que tanto las placas patentes cifradas con AES-256-GCM como sus índices ciegos (Blind Index) son computacionalmente irreversibles sin las claves maestras institucionales.

**Debe decir:**
> - **Protección de volcados y evidencias:** La ininteligibilidad de la persistencia en reposo se verifica mediante un barrido exhaustivo sobre todas las tablas públicas de PostgreSQL (`src/integration/retention.int.test.ts`), confirmando cero apariciones de patentes o RUT en claro. Tanto el cifrado AES-256-GCM como los índices ciegos HMAC-SHA256 permanecen irreversibles **mientras `DATA_ENCRYPTION_KEY` y `BLIND_INDEX_KEY` se mantengan secretas y custodiadas fuera de la base de datos**; dado el reducido espacio de combinaciones posibles de las patentes chilenas ($\approx 10^7$), la seguridad del índice ciego descansa estrictamente en la confidencialidad de dicha clave. Ningún anexo ni captura del informe incluye claves reales, tokens activos ni secretos de entorno.

### Página 67 — §4.4.3, Viñeta 1 (*Poda de visibilidad en caseta (Focus Mode)*)

**Dice:**
> • Poda de visibilidad en caseta (Focus Mode): Se implementó una política estricta de minimización de datos en la interfaz del guardia en terreno. El operador perimetral solo recibe un veredicto binario (autorizado: booleano) acompañado del nombre operativo y la patente enmascarada, suprimiéndose atributos sensibles (RUT, carrera, historial de infracciones o correo institucional) que pudieran dar pie a discriminaciones arbitrarias o exposición indebida en ventanilla.

**Debe decir:**
> - **Poda de visibilidad en caseta (*Focus Mode*):** Se implementó una política estricta de minimización de datos en el servidor para la interfaz del guardia (`/guard`). El operador recibe únicamente el veredicto (`ALLOW`/`DENY`, con motivo si se deniega), el nombre minimizado del titular (`Nombre I.`), la **patente completa**, la descripción básica del vehículo (marca, modelo y color) y el bloque asignado, suprimiendo RUT, correo, credencial, rol, carrera e historial de infracciones. Mostrar la patente completa responde a un criterio de proporcionalidad operativa: la placa ya es físicamente visible ante el guardia y permite detectar préstamos de QR o discordancias con el vehículo real, mientras el enmascaramiento de patente (`maskPlate`) se conserva en las notificaciones y en la bitácora administrativa.

### Página 67 — §4.4.3, Viñeta 2 (*Limitación de la conservación y olvido institucional*)

**Dice:**
> • Limitación de la conservación y olvido institucional: La incorporación de directrices y procedimientos de depuración programada (data pruning) en el módulo src/lib/pruning.ts garantiza que las bitácoras históricas no se conserven por más de 3 años, impidiendo la construcción de historiales permanentes de movilidad sobre los miembros de la comunidad universitaria y asegurando el debido cumplimiento normativo frente a la futura Agencia de Protección de Datos Personales.

**Debe decir:**
> - **Limitación del plazo de conservación:** La política automatizada de retención implementada en `src/lib/retention.ts` y ejecutada diariamente mediante Vercel Cron (`GET /api/cron/pruning`) elimina de forma transaccional las bitácoras de acceso, infracciones cerradas, registros administrativos y vehículos/bloques archivados sin referencias que superen los **3 años**, los eventos de seguridad y notificaciones que superen **1 año**, y los nonces y contadores efímeros vencidos tras **1 día**. Con ello se impide la formación de historiales permanentes de movilidad, en conformidad con la Ley N° 21.719 (vigente desde el 1 de diciembre de 2026) y la futura fiscalización de la Agencia de Protección de Datos Personales. La cadena `SecurityAuditLog` se conserva intacta porque, una vez depuradas las filas de negocio, solo retiene identificadores opacos, *digests* y referencias HMAC sin vínculo directo con personas identificables.

---

## Lista de verificación rápida antes de generar el PDF final (`ciberseguridad_v4.pdf`)

- [ ] Actualizar **Figura 2** (p. 52) y **Figura 3** (p. 57) con los componentes y rutas reales, añadiendo **`Fuente: elaboración propia.`** y mencionándolas antes de aparecer.
- [ ] Reemplazar **Tabla 11** (pp. 53–54) y **Tabla 12** (pp. 55–56) e incorporar **Tabla 13** (inventario de módulos en §4.2.1), verificando la numeración correlativa con las tablas del Capítulo 5 y agregando **`Fuente: elaboración propia.`** a cada una.
- [ ] Reemplazar **Códigos 1 a 6** (pp. 58–63) y agregar **Código 7** (QR anti-replay al cierre de §4.2.4), verificando que no aparezca ningún secreto real ni ninguna referencia residual a `NextAuth`, `withAuth`, `CAPTCHA matemático`, `x-session-id`, `src/lib/captcha.ts`, `src/lib/pruning.ts`, `src/lib/resilience.ts`, `scripts/security-audit.mjs`, `scripts/seed.ts`, `patenteEnmascarada` en caseta o *"84 pruebas unitarias"*.
- [ ] Aplicar el editor de ecuaciones de Word a las fórmulas ($TTL \le 5\ \text{min}$, $K_{\text{audit}}$, $H_n = \mathrm{HMAC\text{-}SHA256}_{K_{\text{audit}}}(D_n \parallel \text{"|"} \parallel H_{n-1})$) y unificar el término **patente** en todo el capítulo (reemplazando *"placa patente"* y *"matrícula"*).
