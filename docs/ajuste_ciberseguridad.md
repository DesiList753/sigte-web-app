# Ajustes a `docs/ciberseguridad.pdf`

> **Objetivo:** que el texto de la tesina (capítulos 1 a 4) describa el sistema que quedará implementado en `main` según [implementacion_ciberseguridad.md](implementacion_ciberseguridad.md), y corregir afirmaciones técnicas inexactas o contradictorias.
> **Cómo leerlo:** la sección 1 resume los cambios de fondo. La sección 2 lista los ajustes transversales que se repiten en todo el documento. La sección 3 recorre el PDF página por página con propuestas de "Dice / Debe decir". La sección 4 cubre la redacción y la tipografía, y la sección 5 da indicaciones para los capítulos 5 y 6, hoy vacíos.
> **Referencia de páginas:** numeración impresa del PDF (58 páginas).
> **Validación (7 de noviembre de 2026):** alineado con las decisiones *[val.]* del plan. Quedan fuera del marco el reporte de robo, los conductores secundarios y la importación/exportación (son funciones del producto). Se descartan el anclaje externo de la cadena y el bloqueo temporal de cuentas. Se revoca `UPDATE` sobre las bitácoras al rol de la app. La IP se guarda solo como referencia HMAC. Las herramientas de DevSecOps son Semgrep, `pnpm audit` y gitleaks.
> **Actualización (15 de noviembre de 2026):** la caseta muestra la **patente completa** (dato operativo con que el guardia coteja el vehículo físico). Cambian el ajuste B, RT-03, RQ-03, §1.2.2, §2.2.2, el Código 5, la Tabla 12 y las limitaciones del capítulo 5. Las notificaciones y la bitácora siguen con la patente enmascarada.
> **Actualización (14 de noviembre de 2026):** revisado contra el código tras integrar `main` en `feat/seguridad` (cuenta personal, solicitudes de ingreso, invitaciones, acceso con credencial opcional y aprobación de vehículos). Esas funciones son del producto y no se documentan como propuestas, pero cambian la arquitectura, los envoltorios de autorización, los endpoints con desafío y las tablas de endpoints. Se corrigieron también los formatos de respuesta de la Tabla 12 y los nombres de funciones de los códigos propuestos.

---

## 1. Cambios de fondo

| # | Tema | Lo que dice el PDF | Lo que debe decir | Motivo |
|---|------|--------------------|-------------------|--------|
| A | Rate limiting y CAPTCHA (RT-07) | Limitación **exclusivamente por sesión**, CAPTCHA matemático al 2° fallo en **todos** los endpoints (incluido el del guardia) y resolución de sesión desde la cabecera `x-session-id` | Modelo **por capas sin usar la IP**: (1) sesión emitida y firmada por el servidor, (2) contador por cuenta, (3) umbral global adaptativo y (4) cuota por sesión. Ninguna capa bloquea la cuenta: ante fallos se exige el desafío, como ya propone el PDF. **Cloudflare Turnstile** solo en los endpoints públicos interactivos: login, registro en una organización, alta de cuenta personal, alta de organización, y solicitud y restablecimiento de contraseña. El guardia no recibe CAPTCHA. | El diseño original se elude descartando la cookie o cambiando `x-session-id`. El CAPTCHA aritmético lo resuelve cualquier bot. Un CAPTCHA en caseta tras dos QR vencidos rompe RNF-01. |
| B | Minimización en caseta (RT-03) | Contradice: "nombre y apellido" (RT-03, RQ-03) y a la vez "0 % de nombres" (3.4.1, 3.3) | Veredicto (con motivo si se deniega) + **nombre de pila e inicial del apellido** (`Juan P.`) + **patente completa**, que es un dato operativo y ya es visible en el propio vehículo + marca, modelo y color del vehículo y bloque asignado, que no identifican a la persona. Con ellos, el guardia coteja el vehículo físico. Sin RUT, correo, credencial, rol ni infracciones. | Coherencia interna y lo implementado. |
| C | Seudonimización (RT-04) | El enmascaramiento de `masking.ts` se presenta como "seudonimización" | Distinguir tres técnicas: **seudonimización** (UUID v4, índice ciego, refs HMAC en bitácoras), **cifrado** (AES-256-GCM con AAD) y **minimización/enmascaramiento** (vistas). | Según la Ley 21.719 (y el RGPD art. 4.5), seudonimizar exige poder reidentificar solo con información separada. Enmascarar en pantalla es minimización. |
| D | "Sal" del índice ciego | "sal secreta institucional fija" | "clave secreta del índice ciego (*pepper*), con **ámbito por organización** para patentes" | Una sal es pública y por registro. Aquí es una clave secreta global. El ámbito por organización impide correlacionar una misma patente entre organizaciones. |
| E | Arquitectura | Institución única; roles USER, GUARD, ADMIN, `SISTEMA_LPR`; NextAuth.js; despliegue en contenedores Docker | Plataforma **multi-organización** (organizaciones, planes, `SUPER_ADMIN`). Cada persona tiene **una cuenta única** y se une a organizaciones por solicitud aprobada por el ADMIN, por invitación o por ingreso abierto, según la política de la organización; una membresía pendiente o rechazada no da acceso; sesiones con **`jose`** (JWT HS256 propio, sin NextAuth); despliegue en **Vercel + Neon**; Docker (`postgres:16-alpine`) **solo para el laboratorio**; LPR autenticado con **credencial de dispositivo** (`LprDevice`), no con un rol de usuario | Así es el sistema real. |
| F | Endpoints (Tabla 12) | `/api/auth/captcha`, `/api/auth/qr/generate`, `/api/access/verify-qr`, `/api/access/verify-lpr`, `/api/admin/audit/verify`, `/api/admin/pruning` | `/api/qr`, `POST /api/access`, `GET /api/access/lookup`, `POST /api/access/lpr`, `/api/access/lpr/heartbeat`, `/api/lpr-devices`, `/api/lpr-devices/[id]`, `/api/lpr-devices/status`, `/api/platform/audit/verify`, `/api/platform/security-events`, `/api/platform/retention`, `/api/cron/pruning` (sin endpoint de CAPTCHA propio) | Se reusan las rutas existentes. La cadena y la depuración son **globales** y corresponden a `SUPER_ADMIN` y al cron, no al ADMIN de una organización. |
| G | Bitácora inmutable (RT-06) | Encadenamiento + triggers sobre "tablas de auditoría de tránsito y fiscalización" | Cadena global `SecurityAuditLog` (sin FK, append-only) que sella **digests** de las filas de `AccessLog`, `Infraction` y `AuditLog`. Triggers: `AccessLog` y `AuditLog` sin UPDATE y con DELETE solo pasada la retención; `Infraction` con columnas probatorias inmutables y DELETE solo si está cerrada y pasó la retención. El rol de la app no tiene UPDATE sobre `AccessLog` ni `AuditLog`, ni UPDATE/DELETE/TRUNCATE sobre la cadena. **Borrado lógico** de vehículos y bloques. | Sin borrado lógico, eliminar un vehículo borraba en cascada su historial. Retención (borrar a 3 años) e inmutabilidad deben convivir, por eso el rol no puede limitarse literalmente a INSERT/SELECT. El encadenamiento no detecta el truncamiento de la cola: se declara como limitación (§5.4). |
| H | TLS | "TLS 1.3 estricto", "HTTPS / TLS 1.3 / gRPC" | "TLS ≥ 1.2 con 1.3 preferente, suites modernas con PFS". Eliminar gRPC. | Vercel no permite deshabilitar TLS 1.2, y el sistema no usa gRPC. |
| I | Códigos HTTP del QR | 401/409 | **422** (`QR_INVALID`, `QR_EXPIRED`) y **409** (`QR_REPLAY`) | En la PWA, 401 significa sesión expirada y redirige al login. |
| J | Línea base (Tabla 3, 1.1.4) | "Códigos QR estáticos"; "la interfaz del guardia muestra RUT, nombre y carrera" | QR **firmado con caducidad de 5 min pero reutilizable** dentro de la ventana (sin nonce), y **no revalidado** al registrar el acceso. La caseta muestra nombre completo, correo, credencial, rol y número de infracciones. | Describir con exactitud el estado preliminar da más fuerza al diagnóstico. |

---

## 2. Ajustes transversales (buscar y reemplazar en todo el documento)

| Buscar | Reemplazar por | Páginas |
|--------|----------------|---------|
| "NextAuth.js" | "sesiones JWT firmadas con la librería `jose` (HS256)" | 6, 18 |
| "TLS 1.3" (como exigencia exclusiva) | "TLS 1.2 o superior, con TLS 1.3 preferente" | 10, 12, 14, 20, 28, 37, 45, 56 |
| "gRPC" | eliminar | 10, 20 |
| "sal secreta institucional", "sal institucional fija", "sal fija" | "clave secreta del índice ciego (*pepper*)" | 10, 36, 43 |
| "Enforzamiento" | "Aplicación obligatoria" | 20, 28, 37 |
| "conductores, guardias y administradores" (al enumerar roles) | "conductores (USER), guardias (GUARD), administradores de organización (ADMIN) y administradores de plataforma (SUPER_ADMIN)" | 9, 17, 19, 38 |
| "SISTEMA_LPR" (como rol) | "credencial de dispositivo LPR (`LprDevice`)" | 43, 46 |
| "RFC 4122" | "RFC 9562 (que reemplaza a RFC 4122)" | 41 |
| "UsedNonce" con respuesta "HTTP 401/409" | "HTTP 409 (reutilización) / 422 (token inválido o vencido)" | 25, 35 |
| "Postman/Newman" (como único método de RQ-06) | "suite de integración automatizada (Vitest sobre PostgreSQL real) y colección Newman" | 30 |
| "SonarQube" / "OWASP Dependency-Check" | "Semgrep (SAST), `pnpm audit` (SCA) y gitleaks (secretos)" | 31 |
| "scripts/security-audit.mjs" | "gitleaks (`.gitleaks.toml`)" | 44, 55 |
| "src/lib/captcha.ts" | "src/lib/turnstile.ts" | 44 |
| "src/lib/resilience.ts" | "heartbeat persistido en `LprDevice.lastSeenAt`" | 56 |
| "src/lib/pruning.ts" | "src/lib/retention.ts" | 43, 58 |
| "scripts/seed.ts" | "prisma/seed.ts" | 57 |
| "invitados" (como perfil del sistema) | eliminar, o declarar el rol invitado como **trabajo futuro** | 12 |

---

## 3. Ajustes por sección

### Capítulo 1 — Introducción

**p. 6, §1.1.3 "Tecnologías involucradas"**

- *Dice:* «…permitiendo un despliegue desacoplado mediante contenedores Docker aislados.»
  *Debe decir:* «…desplegada en la plataforma serverless de Vercel. Para el laboratorio de validación, la persistencia se reproduce localmente con contenedores Docker (`postgres:16-alpine`).»
- *Dice:* «Control de acceso y sesiones (NextAuth.js): Librería especializada…»
  *Debe decir:* «**Control de acceso y sesiones (`jose`)**: emisión y verificación de tokens de sesión JWT (HS256) transportados en una cookie `HttpOnly`, `Secure` y `SameSite=Lax`. En cada petición, el servidor revalida la membresía y el rol del usuario contra la base de datos.»
- *Dice:* «GitHub Actions: Orquestación del pipeline de integración y despliegue continuo (CI/CD) para la verificación de compilación y despliegue a producción.»
  *Debe decir:* «GitHub Actions: pipeline de integración continua (tipado, lint, pruebas, compilación y compuertas de seguridad). El despliegue lo ejecuta la integración Git de Vercel solo sobre commits que superan dichas compuertas.»
- **Agregar** una viñeta: «**Arquitectura multi-organización**: la plataforma atiende a varias organizaciones (por ejemplo, distintas sedes) con aislamiento lógico de datos por `organizationId`, planes que habilitan funciones (QR, infracciones, reportes, acceso con credencial y LPR) y un nivel de administración de plataforma (`SUPER_ADMIN`). Cada persona usa una sola cuenta para todas las organizaciones a las que pertenece; el ingreso a cada una lo aprueba su administración o se hace por invitación.»
- **Agregar** «Cloudflare Turnstile» como servicio externo de desafío anti-automatización.
- **Figura 1**: incluir Vercel, Neon, Cloudflare Turnstile, Resend (correo transaccional) y los nodos LPR autenticados por clave de dispositivo.

**p. 8, §1.1.4, viñeta 1.** *Dice:* «…tokens de acceso temporal (como códigos QR estáticos…)». *Debe decir:* «…códigos QR firmados con caducidad de 5 minutos, pero **reutilizables** dentro de esa ventana por no incorporar un identificador de un solo uso, y **no revalidados por el servidor al registrar el acceso**…»

**p. 8, §1.1.4, viñeta 2.** *Dice:* «El personal de guardia tiene acceso a información personal sensible…». Precisar: «…la respuesta de consulta en caseta incluye nombre completo, correo institucional, número de credencial, rol y cantidad de infracciones abiertas, y el buscador del guardia permite localizar personas por nombre o correo.»

**p. 8, §1.1.4, viñeta 4.** Agregar: «…y la eliminación de un vehículo o la baja de un usuario **borran en cascada su historial de accesos e infracciones**.»

**p. 8–9, Tabla 3.** Ajustar la columna "Estado preliminar":

| Dimensión | Estado preliminar (corregido) |
|-----------|-------------------------------|
| Validación multimodal | QR firmado (HMAC-SHA256) con TTL de 5 min, reutilizable dentro de la ventana y no revalidado al registrar. |
| Privacidad y exposición | La caseta recibe nombre completo, correo, credencial, rol e infracciones abiertas. Búsqueda del guardia por nombre o correo. |
| Persistencia | Patentes y RUT en texto claro. Patentes también en mensajes de notificación y en el detalle de auditoría. |
| Trazabilidad | Bitácoras editables y eliminables en cascada al borrar vehículos o dar de baja usuarios. |
| Superficie de ataque | Sin limitación de tasa; solo bloqueo por cuenta tras 5 intentos de login. |
| Ciclo de vida | Retención indefinida. |

**p. 9, §1.2.1, viñeta RBAC.** *Dice:* «…para los tres perfiles operativos…». *Debe decir:* «…para los cuatro roles del sistema (USER, GUARD, ADMIN y SUPER_ADMIN), evaluados **en cada Route Handler del servidor** (envoltorios `withTenant`/`withPlatform`, y `withAccount` para las acciones de la cuenta personal sin organización), con aislamiento por organización para prevenir accesos entre organizaciones (BOLA horizontal).»

**p. 10, §1.2.2, viñeta 1.** *Dice:* «…indicador de validación operacionalmente suficiente (nombre y apellido, autorización binaria…)». *Debe decir:* «…(nombre de pila e inicial del apellido, patente del vehículo y autorización binaria: ingreso autorizado / denegado).»

**p. 10, §1.2.2, viñeta 2.** *Debe decir:* «Sustitución de claves naturales por identificadores opacos (UUID v4) y cifrado autenticado de **patentes y RUT** en reposo (AES-256-GCM con datos asociados que ligan cada texto cifrado a su registro), junto a un índice ciego determinista HMAC-SHA256 con **clave secreta** (con ámbito por organización en el caso de las patentes), que permite búsquedas **exactas**…»

**p. 10, §1.2.2, viñeta 3.** Precisar el plazo: «…de bitácoras de acceso e infracciones cerradas con una antigüedad superior a 3 años, de eventos de seguridad con más de 1 año y de credenciales efímeras vencidas…»

**p. 10, §1.2.3, viñeta 1.** *Dice:* «…TLS 1.3 / HTTPS / gRPC…». *Debe decir:* «…HTTPS sobre TLS 1.2 o superior (TLS 1.3 preferente) para toda comunicación entre dispositivos móviles, nodos LPR y APIs, y cifrado de volumen gestionado por el proveedor de base de datos (Neon), complementado con cifrado de columna para patentes y RUT.»

**p. 10, §1.2.4, viñeta 1.** Agregar: «…con borrado lógico de las entidades vinculadas, de modo que ninguna operación de la aplicación pueda eliminar evidencia dentro del periodo de retención.»

**p. 10, §1.2.4, viñeta 2 (No repudio).** *Dice:* «…ninguna acción registrada… pueda ser alterada, eliminada o desconocida con posterioridad.» Precisar: «…sin que la alteración quede en evidencia ante el verificador de la cadena…». Un superusuario de la base de datos todavía puede eliminar los últimos eslabones sin dejar rastro (ver §5.4).

**p. 11, §1.2.6 "Incluido en el alcance".** Agregar: «Integración autenticada de nodos LPR mediante credenciales de dispositivo por organización, con detección de caída por *heartbeat*.» En "Endurecimiento…", reemplazar «esquemas de rate limiting» por «limitación de tasa por capas (sesión, cuenta y umbral global) sin dependencia de la dirección IP».

**p. 12, §1.3.2, objetivo 3.** *Dice:* «…(conductores, guardias, administradores e invitados)…». *Debe decir:* «…(conductores, guardias y administradores)…». El sistema no tiene un perfil de invitado. Si se quiere mantener, declararlo como trabajo futuro en el capítulo 6.

### Capítulo 2 — Marco teórico

**p. 16, §2.2.1, OWASP.** *Dice:* «…consumo desmedido de recursos mediante rate limiting (API4)…». *Debe decir:* «…consumo irrestricto de recursos (API4:2023, mitigado mediante limitación de tasa)…»

**p. 16, §2.2.1, NIST CSF 2.0.** Agregar la función **Gobernar** (GV), que la Tabla 7 sí menciona: «…Gobernar para la definición de roles, responsabilidades y políticas de retención…». Opcionalmente, mencionar **Responder** (notificación de brechas a la Agencia) y **Recuperar** (respaldo de Neon y recuperación de claves).

**p. 16, §2.2.2, Minimización.** *Dice:* «…mostrar únicamente un indicador binario de decisión (autorizado / denegado) y el nombre operativo del conductor.» *Debe decir:* «…un indicador binario de decisión, el nombre operativo del conductor (nombre de pila e inicial del apellido) y la patente del vehículo, que el guardia coteja con la patente física.»

**p. 16, §2.2.2, Seudonimización.** Agregar al final: «No debe confundirse con el **enmascaramiento** en pantalla (por ejemplo, `12.***.***-9`), que es una medida de minimización: el dato completo sigue existiendo y el enmascaramiento solo reduce lo que se expone en una vista.»

**p. 17, §2.2.3, viñeta HMAC.** *Dice:* «…con una clave secreta compartida…». Agregar: «En S.I.G.T.E. se usan **claves independientes** por propósito (sesión, QR, cifrado, índice ciego, auditoría y cookie anónima del limitador), de modo que comprometer una no compromete las demás.»

**p. 17, §2.2.3, viñeta TLS/AES.** Ver ajuste transversal de TLS. Agregar: «…con datos autenticados asociados (AAD) que vinculan cada texto cifrado a su registro y campo.»

**p. 17, §2.2.3, viñeta Tamper-Proof.** *Dice:* «…para impedir que administradores alteren registros pasados sin romper la secuencia matemática.» Agregar: «El encadenamiento detecta la alteración, inserción o eliminación de eslabones intermedios, pero no la eliminación de los últimos (truncamiento de la cola), que exigiría anclar el último sello fuera de la base de datos. Esa limitación se acepta en este trabajo.»

**p. 17–18, §2.2.4, Ley 21.719.** Agregar que la ley entra en vigencia el **1 de diciembre de 2026**, por lo que el marco se diseña para cumplirla desde su entrada en vigor. Opcionalmente, citar la **Ley N° 21.663** (Ley Marco de Ciberseguridad) como contexto de gestión de incidentes, sin afirmar que la universidad sea un operador de importancia vital salvo que exista calificación formal.

**p. 18, §2.2.5, viñeta "Gestión de Sesiones e Identidades (NextAuth.js)".** *Debe decir:* «**Gestión de sesiones (`jose`)**: tokens JWT HS256 con emisor, audiencia, expiración y un identificador de sesión (`sid`), transportados en una cookie con prefijo `__Host-`, `HttpOnly`, `Secure` y `SameSite=Lax`. La sesión dura **12 h** para los roles operativos (GUARD, ADMIN y SUPER_ADMIN) y **7 días** para USER. El servidor no confía en los *claims* de rol: en cada petición revalida la membresía activa y el rol contra la base de datos, lo que neutraliza tokens con privilegios obsoletos.»

**p. 18, §2.3.1, viñeta JWT.** Agregar: «La verificación restringe el algoritmo aceptado a HS256 (rechazando `alg: none`) y valida `iss` y `aud` (y, en el QR, también `typ`), para que un token de sesión no pueda presentarse como QR ni al revés.»

**p. 18, §2.3.1, viñeta Nonces.** *Dice:* «…cuya recepción en el punto de acceso detona un registro atómico…». Precisar: «…cuyo **registro del acceso** inserta atómicamente el `jti` en la tabla `UsedNonce` **dentro de la misma transacción** que crea la bitácora de acceso. La consulta previa del guardia solo verifica, sin consumir.»

**p. 19, §2.3.3, viñeta 1.** Ver el cambio de fondo B.

**p. 19, §2.3.3, viñeta 3 (Blind Indexing).** *Dice:* «…indexa el hash determinista (HMAC-SHA256) de la patente para permitir al procesador LPR consultar registros por coincidencia exacta…». Agregar la limitación: «Dado el bajo espacio de valores de las patentes chilenas (del orden de 10⁷), la irreversibilidad del índice depende por completo del secreto de la clave: con la clave, el índice puede invertirse por fuerza bruta. Por ello la clave se custodia fuera de la base de datos y separada de la clave de cifrado.»

**p. 19, §2.3.4, viñeta 3 (Append-Only).** Precisar: «…prohíben UPDATE y DELETE sobre la cadena de auditoría; sobre las bitácoras de acceso prohíben UPDATE y permiten DELETE **solo** para registros que superaron el periodo de retención, y sobre las infracciones impiden modificar los campos probatorios (vehículo, guardia, tipo, descripción, fecha), dejando mutable únicamente el estado de resolución.»

**p. 20, §2.3.5, viñeta 2.** Reemplazar completa por:

> «**Limitación de tasa por capas sin dependencia de la IP y desafío interactivo (Turnstile)**: la red universitaria comparte direcciones IP públicas (NAT/proxy), por lo que la IP no se usa como criterio de limitación. El control combina: (1) **sesión**, con un identificador emitido y firmado por el servidor (nunca aportado por el cliente), que tras 2 fallos consecutivos exige un desafío interactivo; (2) **cuenta**, cuyo contador de fallos por identidad exige el desafío desde cualquier sesión a partir del 2° fallo, lo que impide eludir el control abriendo sesiones nuevas, sin bloquear la cuenta (un bloqueo permitiría a un tercero dejar fuera a un usuario legítimo); (3) **umbral global adaptativo**, que activa el desafío para todos los intentos de autenticación cuando los fallos de la plataforma superan un umbral por minuto (relleno de credenciales distribuido); y (4) **cuotas por sesión** por tipo de endpoint. El desafío se aplica solo a endpoints públicos interactivos (inicio de sesión, registro, alta de cuenta u organización, y recuperación y restablecimiento de contraseña). Las operaciones del guardia en caseta no lo exigen para no comprometer el umbral de 2 s (RNF-01): sus fallos se registran como eventos de seguridad y consumen cuota.»

**p. 20, §2.3.6, SAST.** Agregar: «El chequeo de tipos (TypeScript) y el *linting* son controles de calidad, no SAST. El análisis estático de seguridad se realiza con reglas específicas (Semgrep, conjuntos OWASP Top 10 y TypeScript).»

**p. 20–21, §2.4.1.** Agregar la frontera: «**Frontera de organización (tenant)**: separa los datos de cada organización dentro de la misma base de datos. Toda consulta se restringe por `organizationId` derivado de la sesión verificada, nunca de parámetros del cliente.»

**p. 21, §2.4.2, Spoofing.** Agregar: «…o falsifica el identificador de sesión del limitador de tasa para reiniciar su cuota.»
**p. 21, §2.4.2, Elevation of Privilege.** Agregar: «…o un administrador de una organización intenta operar sobre recursos de otra (BOLA horizontal entre organizaciones).»

**p. 21–22, Tabla 4.** Agregar la fila: *Spoofing / Credenciales LPR* — «Uso de una clave de dispositivo filtrada o revocada para registrar accesos» — «Ingreso de vehículos sin control humano».

### Capítulo 3 — Requerimientos

**p. 23, §3.1, Activos de información.** *Dice:* «…roles institucionales (estudiante, docente, funcionario, visita)…». *Debe decir:* «…tipo de usuario (estudiante o funcionario) y rol en la organización…». **Agregar activos:** «Secretos criptográficos (claves de sesión, QR, cifrado, índice ciego y auditoría)» y «Credenciales de dispositivos LPR».

**p. 24, §3.1, Sistemas.** Capa de persistencia: «PostgreSQL en Neon (producción) y `postgres:16-alpine` en contenedor (laboratorio)». Agregar «**Servicios externos**: Cloudflare Turnstile (desafío) y Resend (correo transaccional)».

**p. 25–28, Tabla 5.**

| ID | Columna | Ajuste |
|----|---------|--------|
| RT-01 | Control | «JWT HS256 (HMAC-SHA256) con `exp` ≤ 5 min, `jti` UUID v4 consumido en `UsedNonce` (`@unique`) **en la misma transacción** que registra el acceso; el registro por QR exige el token y no acepta el identificador del vehículo.» |
| RT-01 | Verificación | «…el sistema debe retornar HTTP **409** ante reutilización y **422** ante firma inválida, token vencido, `alg` no permitido o audiencia distinta; con 20 envíos concurrentes del mismo token, exactamente 1 debe ser aceptado. Cada reutilización genera un evento `QR_REPLAY` de severidad alta y, al llegar a 5 en 5 minutos desde una misma cuenta de guardia, se avisa a los ADMIN de la organización.» |
| RT-02 | Control | «Matriz RBAC aplicada en cada Route Handler (`withTenant`, `withPlatform`, `withAccount` para la cuenta sin organización y `withLprDevice` para los nodos LPR) con revalidación de la membresía en base de datos; `proxy.ts` protege solo la navegación de páginas y no se considera frontera de autorización (vulnerabilidad CVE-2025-29927 de *bypass* de middleware en Next.js).» |
| RT-03 | Control | «…tupla de veredicto (`veredicto`, `autorizado`, `motivo` si se deniega, `nombreApellido` = nombre e inicial, `patente`, `vehiculo` = marca, modelo y color, `bloque` y `vehicleRef` opaco).» |
| RT-04 | Control | Cifrado de **patente y RUT** con AAD por registro; índice ciego con clave secreta y ámbito por organización (patentes); UUID v4 en **todas** las tablas. Declarar el efecto: la búsqueda por patente y RUT es solo exacta. |
| RT-05 | Control | Enumerar la política: accesos e infracciones cerradas a 3 años; eventos de seguridad y notificaciones a 1 año; nonces y contadores al vencer; tokens de restablecimiento de contraseña vencidos o usados. Ejecución diaria con Vercel Cron. La cadena de auditoría no se depura porque no contiene datos personales directos. |
| RT-06 | Control | Agregar: digests de filas de negocio sellados en la cadena y borrado lógico de vehículos y bloques. *Dice:* «restricción estricta a operaciones INSERT/SELECT». *Debe decir:* «el rol de la aplicación solo tiene INSERT/SELECT sobre la cadena; sobre las bitácoras de acceso y administración no tiene UPDATE, y su DELETE está limitado por trigger a los registros que superaron la retención; sobre las infracciones solo puede actualizar el estado de resolución. Las migraciones usan otra credencial (propietario).» |
| RT-06 | Verificación | Corregir «mediante superusuario de base de datos» por: «desactivando los triggers con la credencial de propietario y modificando o eliminando una tupla; el verificador debe reportar la secuencia exacta de ruptura o la fila faltante. Una fila eliminada solo se acepta si su fecha probatoria, sellada en la cadena, es anterior al corte de una depuración registrada.» |
| RT-07 | Control y verificación | Reescribir según el cambio de fondo A. Verificación: «2 fallos en la sesión A exigen el desafío en A sin afectar a la sesión B; 2 fallos sobre una misma cuenta desde sesiones distintas exigen el desafío para esa cuenta; superar el umbral global lo activa para todos; ninguna regla usa la IP ni bloquea la cuenta.» |
| RT-08 | Control | «HTTPS con TLS ≥ 1.2 (1.3 preferente), HSTS con `preload`, CSP con nonce, cifrado de volumen gestionado por Neon (AES-256) y conexiones a la base de datos con `sslmode=require`.» |
| RT-09 | Control | «Semgrep (SAST), `pnpm audit --audit-level high` (SCA) y gitleaks (secretos) en GitHub Actions como checks obligatorios para fusionar a `main`, más Dependabot.» |

**p. 28, "Criterios de especificación técnica", viñeta 1.** *Dice:* «…modelado STRIDE (2.4.1)…». *Debe decir:* «…(2.4.2)…» (la clasificación STRIDE está en 2.4.2; 2.4.1 trata las fronteras de confianza).

**p. 29–32, Tabla 6.**

| ID | Ajuste |
|----|--------|
| RQ-01 | Precisar que la latencia se mide en servidor con la cabecera `Server-Timing` e incluye el candado de la cadena de auditoría. |
| RQ-03 | *Dice:* «0 % de exposición de atributos civiles sensibles (RUT, nombres completos, roles académicos o infracciones previas). Solo se transmite: veredicto: boolean y nombre con apellido.» *Debe decir:* «0 % de exposición de RUT, correo, credencial, rol, carrera o infracciones. Solo se transmite: veredicto, nombre de pila con inicial del apellido, patente, descripción del vehículo y referencia opaca.» Método: agregar «prueba automática de lista permitida de campos». |
| RQ-04 | Precisar el alcance: «100 % de detección de alteraciones, inserciones y eliminaciones **intermedias**». El truncamiento de los últimos eslabones no se detecta sin anclaje externo: se declara en §5.4. |
| RQ-05 | Mantener; actualizar los códigos HTTP (409/422). |
| RQ-06 | Método: «suite de integración que enumera todos los endpoints y los invoca con cada rol y con sesiones de otra organización». |
| RQ-07 | Corregir «≥95 :» por «≥ 95 %». Sustituir «IP de origen» por «referencia seudonimizada de la IP (HMAC), usada solo con fines forenses y nunca para limitar la tasa». Agregar «sin datos personales en texto claro». En la lista de eventos, cambiar «eventos de activación de CAPTCHA por sesión» por «activación del desafío (por sesión, cuenta o umbral global)». |
| RQ-08 | Precisar el método: «detención del *heartbeat* del dispositivo LPR (cada 2 s) y medición del tiempo hasta que la PWA del guardia muestra la conmutación (≤ 5 s)». |
| RQ-09 | *Dice:* «…Quality Gate de SonarQube/GitHub Actions… SonarQube Scanner y OWASP Dependency-Check.» *Debe decir:* «…checks obligatorios de GitHub Actions… Semgrep, `pnpm audit` y gitleaks; verificación mediante una rama con un secreto ficticio y una dependencia con CVE alta conocida.» |
| RQ-10 | *Dice:* «data pruning de registros ≥ 3 años». *Debe decir:* «depuración de registros con antigüedad superior a 3 años (accesos, infracciones cerradas, auditoría) y 1 año (eventos de seguridad, notificaciones)». |

**p. 32, "Criterios de aceptación", viñeta 2.** *Dice:* «…no debe contener identificadores directos (RUT o legajo académico).» Mantener y agregar «…ni correo o credencial».

**p. 33–34, Tabla 7.** Fila "Métricas de rendimiento": mantener 200 ms y 2 s. Fila "Ley 21.719": agregar «vigente desde el 1 de diciembre de 2026».

**p. 34, §3.4.1, viñeta 2.** *Dice:* «…0 % de filtración de datos de identificación civil (RUT, nombre, carrera)…». *Debe decir:* «…0 % de filtración de RUT, correo, credencial, carrera e historial de infracciones; el nombre solo aparece minimizado (nombre de pila e inicial del apellido)…»

**p. 34–35, Tabla 8.** Agregar la fila «Secretos criptográficos y credenciales LPR | Media (2) | Crítico (5) | Alto».

**p. 35–37, Tabla 9.**

- Fila *Identidades*: «sal institucional fija» → «clave secreta del índice ciego». Agregar el cifrado del RUT.
- Fila *Base de datos*: «por debajo de 15 ms» debe coincidir con §4.1.3 («menos de 5 ms»). Usar un solo umbral (recomendado: **≤ 15 ms** como criterio de aceptación e informar el valor medido en el capítulo 5).
- Fila *API Endpoints*: reemplazar el control por el de capas (cambio A). Eliminar «evitando el bloqueo generalizado por IP universitaria» como mecanismo y dejarlo como **motivación**.
- Fila *Tráfico de red*: TLS ≥ 1.2 (ver transversales).
- **Agregar** la fila *Credenciales LPR* — Spoofing — «clave de dispositivo filtrada» — Alto — «clave de 256 bits almacenada como hash, búsqueda por prefijo, comparación en tiempo constante, revocación y rotación auditadas» — «uso de clave revocada → 401 y evento `LPR_KEY_INVALID`».

**p. 37–39, Tabla 10.** Agregar dos filas:

| Componente | Alternativas | Análisis | Elección |
|------------|-------------|----------|----------|
| Criterio de limitación de tasa | Por IP · Solo por sesión · Por capas (sesión + cuenta + global) | La IP penaliza a toda la red universitaria (NAT). Limitar solo por sesión se elude descartando la cookie. Las capas cubren tanto el ataque dirigido a una cuenta como el relleno distribuido. | **Por capas sin IP**, con estado en PostgreSQL (el mismo argumento de la fila de nonces descarta el estado en memoria en serverless). |
| Desafío anti-automatización | CAPTCHA aritmético propio · reCAPTCHA · Cloudflare Turnstile | El aritmético no detiene bots. reCAPTCHA implica rastreo publicitario de Google, en tensión con la minimización. Turnstile es gratuito, sin cookies de seguimiento y con verificación en servidor. | **Cloudflare Turnstile**, sin enviar la IP del usuario en la verificación. |

En la fila "Mecanismo de almacenamiento de estado para nonces", la frase «la sobrecarga es insignificante (≤ 5 ms por inserción indexada)» debe presentarse como **hipótesis a verificar** en el capítulo 5, no como un hecho.

### Capítulo 4 — Diseño e implementación

**p. 40, §4.1.1, Capa de servicios, viñeta 1.** *Dice:* «Utiliza funciones de orden superior (higher-order functions, como withAuth)…». *Debe decir:* «…(`withTenant`, `withPlatform`, `withAccount` y `withLprDevice`)…». Reemplazar el resto de la viñeta por la descripción de capas del cambio A y la nota de que `proxy.ts` emite la cookie de sesión anónima, la CSP con nonce y protege la navegación, pero **no** es la frontera de autorización.

**p. 40, §4.1.1, viñeta 2.** *Dice:* «Implementación nativa basada en el estándar JWT mediante la librería jose… y delegación hacia el middleware de desafío CAPTCHA por sesión…». *Debe decir:* «…con verificación de Cloudflare Turnstile en servidor cuando alguna capa lo exige.»

**p. 40, §4.1.1, viñeta 3.** *Dice:* «…tokens efímeros firmados mediante HMAC-SHA256… y comparación de firmas en tiempo constante (timingSafeEqual)…». *Debe decir:* «…JWT HS256 con `jti` de un solo uso; la verificación (incluida la comparación de la firma en tiempo constante) la realiza `jose` con una lista restringida de algoritmos.»

**p. 41, §4.1.1, Capa de persistencia.** *Dice:* «Motor relacional PostgreSQL 16 contenerizado…». *Debe decir:* «PostgreSQL 16 en Neon (producción) y en contenedor `postgres:16-alpine` (laboratorio)…». Agregar al final la lista de tablas de seguridad: «`UsedNonce`, `SecurityAuditLog`, `SecurityEvent`, `RateLimitCounter` y `LprDevice`». En "Tablas de auditoría", agregar que la modalidad de acceso incluye `QR`, `PLATE`, `CARD` y `MANUAL`.

**p. 41–42, Figura 2.** Rehacer el diagrama con: Vercel (Next.js 16, Route Handlers con `withTenant`), Neon (PostgreSQL con roles `sigte_app` y propietario), Cloudflare Turnstile, nodos LPR con `X-LPR-API-Key`, Vercel Cron (depuración diaria) y GitHub Actions con las compuertas.

**p. 43–44, Tabla 11.** Reemplazar la columna "Componente / Ubicación":

| Control | Ubicación real |
|---------|----------------|
| Anti-replay (RT-01) | `src/lib/qr.ts`, `UsedNonce`, `src/app/api/access/route.ts` |
| RBAC / anti-BOLA (RT-02) | `src/lib/api.ts` (`withTenant`, `withPlatform`), `src/proxy.ts` (solo páginas). Roles: USER, GUARD, ADMIN, SUPER_ADMIN + credencial `LprDevice` |
| Minimización (RT-03) | `src/lib/pii.ts` (`toGuardVerdict`), `src/lib/masking.ts`, `GET /api/access/lookup`. Tupla: `veredicto`, `autorizado`, `motivo`, `nombreApellido`, `patente`, `vehiculo`, `bloque`, `vehicleRef` |
| Seudonimización y cifrado (RT-04) | `src/lib/crypto.ts`, `src/lib/pii.ts`, `prisma/schema.prisma` |
| Depuración (RT-05) | `src/lib/retention.ts`, `/api/cron/pruning`, `/api/platform/retention`, `vercel.json` |
| Cadena inmutable (RT-06) | `src/lib/audit-chain.ts`, modelo `SecurityAuditLog`, triggers SQL, `prisma/sql/roles.sql`, `/api/platform/audit/verify` |
| Rate limit + desafío (RT-07) | `src/lib/rate-limit.ts`, `src/lib/turnstile.ts`, `src/components/Turnstile.tsx`, `src/proxy.ts` (cookie de sesión anónima). Desafío: **Cloudflare Turnstile** (no CAPTCHA matemático) |
| DevSecOps (RT-09) | `.github/workflows/ci.yml` (Semgrep, `pnpm audit`, gitleaks), `.gitleaks.toml`, `.github/dependabot.yml` |

En la fila RT-06, corregir la fórmula (ver sección 4) y cambiar «Triggers de base de datos prohíben mutaciones (UPDATE/DELETE)» por el texto del ajuste de p. 19.

**p. 44, §4.1.3, "Intercepción perimetral unificada".** Reemplazar el párrafo completo:

> «Implementado bajo la convención `proxy.ts` de Next.js 16, el interceptor cumple tres funciones: emite y valida la cookie firmada de sesión anónima (`__Host-sigte_anon`) en las rutas públicas de autenticación, genera la política CSP con nonce para cada página y redirige la navegación de páginas protegidas según el rol. **No** resuelve identificadores de sesión aportados por el cliente: el limitador usa el claim `sid` del JWT verificado o la cookie anónima firmada, y la ausencia de ambos se trata como sesión de mayor riesgo, a la que siempre se exige el desafío. La autorización de cada endpoint se evalúa en el propio Route Handler (`withTenant`/`withPlatform`), que revalida la membresía y el rol en la base de datos.»

**p. 44–45, "Acoplamiento con la capa de persistencia".**

- *Dice:* «…computa el hash determinista indexable mediante `pseudonymizePersonalIdentifier(plate)` y cifra el dato real con `encryptSensitiveData(plate)`…». *Debe decir:* «…computa el índice ciego con `blindIndex("plate", plate, organizationId)` y cifra el dato con `encryptField(plate, "vehicle:<id>:plate")`…»
- Respuesta ante colisión: mantener HTTP 409 y agregar «y se revierte la transacción completa (no se registra el acceso)».

**p. 45, "Integración del flujo de auditoría inmutable".** *Dice:* «/api/access/verify-qr o /api/access/verify-lpr». *Debe decir:* «`POST /api/access` o `POST /api/access/lpr`». Agregar: «…tras adquirir un candado transaccional (`pg_advisory_xact_lock`) que serializa los anexos y evita bifurcaciones de la cadena por concurrencia…». *Dice:* «…clave segregada K_audit (alojada en variables de entorno…)». Precisar: «…en las variables de entorno cifradas de Vercel, distinta de todas las demás claves…».

**p. 45, "Integración con dispositivos perimetrales".** *Dice:* «…La búsqueda de la placa capturada se ejecuta en tiempo O(1)… logrando resolver el veredicto en menos de 5 ms…». *Debe decir:* «…mediante un índice B-tree único sobre el índice ciego (complejidad O(log n))…». El valor de latencia se informa en el capítulo 5 como medición, no como afirmación de diseño. Agregar: «Cada dispositivo pertenece a una organización y se autentica con una clave propia de 256 bits, almacenada como hash y revocable desde el panel de administración. Las capturas con confianza inferior a 0,85 se derivan al guardia.»

**p. 45–46, Tabla 12.** Reemplazar completa:

| Endpoint | Método | Rol / credencial | Controles | Respuesta minimizada |
|----------|--------|------------------|-----------|----------------------|
| `/api/auth/login` | POST | Público | Capas de RT-07, Turnstile cuando corresponde, bcrypt (coste 10) | `{ id, email, name, role, organizationId, home }` o 403 `CAPTCHA_REQUIRED` |
| `/api/auth/register`, `/account`, `/signup`, `/forgot-password`, `/reset-password` | POST | Público | Capas de RT-07 y Turnstile | — |
| `/api/account/memberships`, `/api/account/invitations` | POST | Cuenta personal (`withAccount`) | Cuota `AUTH` por sesión; la invitación es de un solo uso (hash del token) y exige el mismo correo; el RUT se compara por índice ciego | `{ organizationId, pending?, home }` |
| `/api/qr` | GET | USER (dueño), GUARD, ADMIN | Cuota de 10/min por sesión, propiedad del vehículo, plan con QR | `{ token, dataUrl, expiresAt, vehicle: { id, plate } }` |
| `/api/access/lookup` | GET | GUARD, ADMIN | Cuota de 60/min, verificación del QR sin consumo, índice ciego, poda por rol | GUARD: `{ veredicto, autorizado, motivo?, nombreApellido, patente, vehiculo, bloque, vehicleRef }` |
| `/api/access` | POST | GUARD, ADMIN | Cuota de 60/min por sesión, consumo atómico de `jti`, reglas de bloque y evento, transacción con la cadena | 201 `{ log, authorized, warning? }` / 409 `QR_REPLAY` / 422 |
| `/api/access/lpr` | POST | Clave `LprDevice` | Hash + tiempo constante, cuota por dispositivo, confianza ≥ 0,85, idempotencia por `captureId`, cadena | `{ veredicto, autorizado, patente, gateId, motivo? }` |
| `/api/access/lpr/heartbeat` | POST | Clave `LprDevice` | Ídem | `{ ok: true }` |
| `/api/lpr-devices` | GET/POST | ADMIN (plan LPR) | Clave mostrada una sola vez, auditoría | `{ device, apiKey }` (solo al crear) |
| `/api/lpr-devices/[id]` | PATCH | ADMIN (plan LPR) | `rotate` / `revoke`, auditoría y eslabón en la cadena | Dispositivo actualizado; la clave nueva solo al rotar |
| `/api/lpr-devices/status` | GET | GUARD, ADMIN | Estado por *heartbeat* (fuera de línea si el último latido tiene más de 5 s) | Estado en línea / fuera de línea de cada dispositivo de la organización |
| `/api/platform/audit/verify` | POST / GET | SUPER_ADMIN | `POST`: recorre la cadena y los digests de filas y sella el resultado (`CHAIN_VERIFIED`). `GET`: devuelve el último resultado, sin efectos | `POST`: `{ status, chain, rows: { valid, checked, mismatches, missing } }`. `GET`: `{ status }` |
| `/api/platform/security-events` | GET | SUPER_ADMIN | Filtros por tipo y organización, sin datos personales | Lista de `SecurityEvent` |
| `/api/platform/retention` | POST | SUPER_ADMIN | `dryRun`, eslabón `DATA_PRUNING` con el corte | `{ dryRun, cutoff, purged: { … } }` |
| `/api/cron/pruning` | GET | `CRON_SECRET` (Vercel Cron) | Comparación en tiempo constante | — |

**p. 48–49, §4.2.2.**

- «…fallos en las 84 pruebas unitarias de seguridad…»: reemplazar por el número real al cerrar la implementación. Al 14 de noviembre de 2026, `feat/seguridad` tiene 595 pruebas unitarias en 63 archivos (incluidos los 140 casos de la matriz RBAC) y 20 pruebas de integración en 5 archivos sobre PostgreSQL real.
- Ramas: *Dice:* «Cada control técnico se codificó en ramas dedicadas (por ejemplo: feature/session-rate-limit…)». *Debe decir:* «Los controles se desarrollaron en la rama `feat/seguridad`, con un commit por fase del plan (`feat(sec-0)` … `feat(sec-13)`), incorporando los cambios de `main` mediante *merge*, y se integran a `main` mediante un Pull Request sujeto a las compuertas obligatorias.»
- «Squash and Merge»: *Debe decir:* «Se fusiona con *merge commit* para conservar en el historial un commit trazable por cada control.»

**p. 49, §4.2.3, Código 1.** Reemplazar el ejemplo. El actual muestra claves legibles y de baja entropía (`usm_sigte_salt_blind_index_2026_fixed`, `sigte_audit_tamper_proof_hmac_k_audit_segregated_key_2026`), `NEXTAUTH_SECRET` (no se usa) y `sslmode=prefer` (permite conexiones sin TLS):

```bash
# Persistencia (la app usa un rol restringido; las migraciones, el propietario)
DATABASE_URL="postgresql://sigte_app:********@<host>/sigte?sslmode=require"
DIRECT_URL="postgresql://sigte_owner:********@<host>/sigte?sslmode=require"

# Sesión y QR (claves independientes, 256 bits: openssl rand -hex 32)
JWT_SECRET="<64 hex>"
QR_SECRET="<64 hex>"
ANON_COOKIE_KEY="<64 hex>"          # firma de la cookie de sesión anónima del limitador

# Privacidad
DATA_ENCRYPTION_KEY="<64 hex>"      # AES-256-GCM
DATA_ENCRYPTION_KEY_ID="k1"
BLIND_INDEX_KEY="<64 hex>"          # índice ciego y referencias seudónimas

# Auditoría (K_audit, distinta de todas las anteriores)
AUDIT_HMAC_KEY="<64 hex>"

# Desafío y tareas programadas
NEXT_PUBLIC_TURNSTILE_SITE_KEY="<site key>"
TURNSTILE_SECRET_KEY="<secret key>"
CRON_SECRET="<64 hex>"
```

El párrafo siguiente debe decir: «Al arrancar el servidor, `src/instrumentation.ts` invoca `assertKeys()` (`src/lib/keys.ts`), que exige en producción la presencia de cada clave, una longitud mínima de 32 bytes y que todas sean distintas entre sí; si falta alguna, el despliegue falla al arrancar. Las claves se almacenan como variables *Sensitive* en Vercel, son distintas por entorno y se respaldan fuera de la plataforma.»

**p. 49–51, Códigos 2 y 3.** Reemplazar. El código actual acepta `x-session-id` del cliente (cuota falsificable) y usa un balde común `"anon_fallback_session"` para todos los anónimos (dos fallos de cualquier visitante activarían el desafío para todos los demás). Además, la respuesta 403 devuelve el `sessionId`. Fragmento propuesto:

```ts
// src/lib/session-id.ts: la referencia de sesión nunca la aporta el cliente
export function sessionRefFrom(req: NextRequest, session: SessionPayload | null): string | null {
  if (session?.sid) return pseudonymRef("session", `sid:${session.sid}`);
  const anon = verifyAnonCookie(req.cookies.get("__Host-sigte_anon")?.value);
  return anon ? pseudonymRef("session", `anon:${anon}`) : null; // null ⇒ desafío obligatorio
}

// src/lib/rate-limit.ts: tres capas, ninguna usa la IP ni bloquea la cuenta
export function captchaRequired(sessionRef: string | null, state: FailureState): boolean {
  if (!sessionRef) return true;
  return state.session >= CAPTCHA_AFTER || state.account >= CAPTCHA_AFTER
    || state.globalCaptchaOn || state.global >= GLOBAL_CAPTCHA_THRESHOLD;
}
```

Y en el endpoint (la compuerta común es `authGate` de `src/lib/auth-gate.ts`):

```ts
const gate = await authGate(req, { action: "login", account: email, turnstileToken });
if (!gate.ok) return gate.response; // 429 RATE_LIMITED o 403 CAPTCHA_REQUIRED (X-Captcha-Required: true)
// …tras verificar la contraseña:
if (!ok) {
  const failure = await authFailure(req, gate.refs, { reason: "BAD_PASSWORD" });
  return jsonError(401, "Credenciales inválidas", { captchaRequired: failure.captchaRequired });
}
```

**p. 51–52, Código 4.** Reemplazar. El actual no incluye AAD, usa un `BLIND_INDEX_SALT` y no tiene ámbito por organización:

```ts
export function encryptField(plaintext: string, aad: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", DATA_KEY, iv);
  c.setAAD(Buffer.from(aad));
  const ct = Buffer.concat([c.update(plaintext, "utf8"), c.final()]);
  return ["v1", KEY_ID, iv, ct, c.getAuthTag()].map((p) => (typeof p === "string" ? p : p.toString("base64url"))).join(":");
}

export function blindIndex(kind: "plate" | "rut", value: string, scope = ""): string {
  return createHmac("sha256", BLIND_INDEX_KEY).update(`${kind}:${scope}:${normalize(kind, value)}`).digest("hex");
}
```

El párrafo siguiente: «…consultas por coincidencia exacta (`WHERE "plateIndex" = $1`) sobre un índice B-tree único…». Eliminar «en menos de 5 ms»; ese dato va en el capítulo 5.

**p. 52–53, Código 5 y su título.** Renombrar «Seudonimización de identidades civiles» a «**Minimización y enmascaramiento** de identidades en vistas». Agregar `maskPlate` (usada en notificaciones y bitácora) y aclarar que estas funciones se aplican **al construir la respuesta en el servidor**, no en el cliente. *Dice:* «…garantizando que… un observador de tráfico perimetral no puedan reconstruir la identidad civil…». *Debe decir:* «…reduciendo la identidad del conductor expuesta en caseta a nombre de pila e inicial del apellido. La patente se muestra completa porque es el dato con que el guardia coteja el vehículo físico, donde ya es visible.»

**p. 53–54, Código 6.** Ajustar: la función debe leer la clave desde `env.ts` (`AUDIT_HMAC_KEY` validada), no desde `process.env.K_AUDIT_SECRET!`, e incluir en `D_n` la secuencia, el tipo de evento, la organización, el `actorRef` y la marca temporal:

```ts
export function computeChainHash(prevHash: string, e: ChainEvent & { sequence: bigint; createdAt: Date }) {
  const D = canonicalStringify({
    sequence: e.sequence.toString(), eventType: e.eventType, organizationId: e.organizationId,
    actorRef: e.actorRef, subjectRef: e.subjectRef, payload: e.payload, createdAt: e.createdAt.toISOString(),
  });
  return createHmac("sha256", AUDIT_KEY).update(`${D}|${prevHash}`).digest("hex");
}
```

En el texto, el nombre de la función es `canonicalStringify` (no `canonicalJsonStringify`). Agregar un párrafo sobre la concurrencia (candado transaccional) y otro con el alcance de la detección: alteraciones, inserciones y eliminaciones intermedias sí; truncamiento de la cola no (§5.4). *Dice:* «…un actor con privilegios administrativos directos en PostgreSQL no puede alterar retrospectivamente una tupla histórica sin romper… la secuencia…». Mantener, y agregar «…salvo que elimine los últimos eslabones, caso que se declara como limitación».

**p. 54, §4.2.5.**

- "Entorno de persistencia": aclarar que es el **laboratorio**, que producción usa Neon y que las migraciones se aplican con `pnpm prisma migrate deploy` usando `DIRECT_URL`.
- "Gestión de paquetes": correcto.
- "Endurecimiento de cabeceras": agregar `Permissions-Policy` (ya existe: `camera=(self)`). CSP: «…política CSP con nonce por petición generada en `proxy.ts`, desplegada primero en modo *Report-Only*…». HSTS con `preload` solo tras verificar todos los subdominios.

**p. 55, §4.3.1, SAST.** Reemplazar «Se ejecuta una validación rigurosa de tipos y buenas prácticas con TypeScript… y ESLint, complementada con el análisis de esquemas tipados mediante Zod» por: «Se ejecuta Semgrep con los conjuntos de reglas OWASP Top 10, TypeScript y secretos. El chequeo de tipos y ESLint se mantienen como compuertas de calidad, no de seguridad.» Credenciales: «gitleaks sobre todo el historial (`fetch-depth: 0`)» en lugar de `scripts/security-audit.mjs`. Agregar: «Los tres análisis son checks obligatorios en las reglas de protección de la rama `main`.»

**p. 55–56, §4.3.2.** Correcto para el laboratorio. Agregar que el job `integration` del CI levanta el mismo contenedor para ejecutar las pruebas de triggers, anti-replay y matriz RBAC.

**p. 56, §4.3.3.** *Dice:* «…forzando el protocolo TLS 1.3…» (ver transversales). *Dice:* «…el módulo de resiliencia (`src/lib/resilience.ts`) supervisa de manera continua el latido…». *Debe decir:* «…cada dispositivo envía un latido cada 2 s que actualiza `LprDevice.lastSeenAt` en la base de datos; la PWA del guardia consulta el estado y, si el último latido supera los 5 s, muestra el aviso de contingencia y activa el modo QR/credencial.» El estado en memoria no se comparte entre instancias serverless y no puede usarse para esto.

**p. 56, §4.3.4.** *Dice:* «…direcciones IP de origen…». *Debe decir:* «…referencia seudonimizada de la IP (HMAC), conservada solo con fines forenses y nunca usada para limitar la tasa…». La función se llama `pseudonymRef("session", …)` en lugar de `pseudonymizeSessionId`. Agregar la retención de 1 año de los eventos.

**p. 57, §4.4.2.** *Dice:* «…`scripts/seed.ts`…». *Debe decir:* «`prisma/seed.ts`, con contraseñas definidas por `SEED_PASSWORD` y bloqueado en producción salvo `ALLOW_PROD_SEED=true`.» *Dice:* «…sus índices ciegos (Blind Index) son computacionalmente irreversibles sin las claves maestras…». *Debe decir:* «…son irreversibles **mientras las claves permanezcan secretas**; por el reducido espacio de patentes posibles, la protección del índice ciego descansa en la custodia de la clave.»

**p. 58, §4.4.3, viñeta 1.** Coherente con el cambio B. Agregar: «Como contrapartida, el guardia compara solo los caracteres visibles de la patente con la del vehículo físico; este riesgo residual se acepta y se evalúa en el capítulo 5.»

**p. 58, §4.4.3, viñeta 2.** *Dice:* «…`src/lib/pruning.ts` garantiza que las bitácoras históricas no se conserven por más de 3 años…». *Debe decir:* «…`src/lib/retention.ts`, ejecutado diariamente por Vercel Cron, garantiza…».

---

## 4. Redacción, notación y tipografía

| Página | Texto en el PDF | Corrección |
|--------|-----------------|------------|
| 1 | «Gestión de l Tránsito» | «Gestión del Tránsito» |
| 1 | «const ruye» | «construye» |
| 1 | Resumen y Agradecimientos con «-» | Completar antes de la entrega |
| 17 | «empleando un sellado con clave externa segregada (𝐾𝑎𝑢𝑑𝑖𝑡)» | Formatear como ecuación: $K_{audit}$ |
| 19 | «cada tupla histórica 𝑛 𝑛 incluye el hash del registro precedente (𝑛−1 )» | «cada tupla histórica $n$ incluye el hash del registro precedente ($n-1$)» |
| 25 | «(𝑇𝑇𝐿 ≤ 5 𝑚𝑖𝑛)» | $TTL \le 5\ \text{min}$ (texto, no variables en cursiva) |
| 31 | «Cobertura de eventos de seguridad ≥95 :» | «≥ 95 %:» |
| 36, 44, 54 | «𝐻𝑛 =𝐻𝑀𝐴𝐶−𝑆𝐻𝐴256𝐾𝑎𝑢𝑑𝑖𝑡(𝐷𝑛 ∥ 𝐻𝑛−1)» | $H_n = \mathrm{HMAC\text{-}SHA256}_{K_{audit}}(D_n \parallel H_{n-1})$, usando el editor de ecuaciones y no caracteres matemáticos Unicode sueltos |
| 44 | «…𝐻𝑛−1)gobernado…» | Falta un espacio tras el paréntesis |
| 46 | «$\ge 3\ años$» en cursiva matemática | «≥ 3 años» en texto normal |
| 20, 28, 37 | «Enforzamiento» | «Aplicación obligatoria» |
| 6, 41, 47 | «Figura 1/2/3» sin texto alternativo ni fuente | Agregar pie con descripción y «Fuente: elaboración propia» |
| General | Mezcla de «patente», «placa patente», «matrícula» y «placa» | Unificar en «patente» (término chileno) |
| General | Mezcla de «bitácora», «log», «registro de auditoría» | «bitácora de accesos» (`AccessLog`), «cadena de auditoría» (`SecurityAuditLog`), «eventos de seguridad» (`SecurityEvent`) |
| General | «Rate limiting», «CAPTCHA», «dump», «hardening» sin cursiva | Cursiva para los extranjerismos, o glosario |
| 7, 40 | Páginas casi vacías tras salto de sección | Revisar los saltos de página |
| 7 | La sección 1.1.4 empieza en la p. 7 y su contenido está en la p. 8 | Mover el título |

---

## 5. Indicaciones para los capítulos 5 y 6 (hoy vacíos)

1. `qa-tests/test_lpr_benchmark.py` simulaba latencias con `time.sleep(random.uniform(...))` y se eliminó. La evidencia de RQ-01 sale de `qa-tests/k6/access.js` y `qa-tests/k6/lpr.js` (latencia de la cabecera `Server-Timing`). Si el PDF lo menciona, reemplazarlo.
2. El workflow `qa-quality-gate.yml`, que siempre informaba "APROBADO", se eliminó. Su función la cumple el job `integration` de `ci.yml`. Si el PDF lo menciona, reemplazarlo.
3. Estructurar §5.2 con una tabla por requerimiento (RQ-01 a RQ-10) con estas columnas: prueba, herramienta, entorno, n de repeticiones, resultado y cumplimiento. Usar la matriz de la Fase 13 del plan de implementación.
4. Declarar en §5.4 las limitaciones conocidas: dependencia de Turnstile, TLS 1.2 habilitado por la plataforma, el superusuario de BD puede desactivar triggers (el HMAC detecta las alteraciones intermedias, pero **no el truncamiento de la cola** de la cadena, por no existir anclaje externo), sin bloqueo de cuenta (un atacante que resuelva los desafíos queda limitado solo por la cuota por sesión y el umbral global), serialización de la cadena global y pérdida de búsqueda parcial por patente y RUT.
5. En el capítulo 6, trabajo futuro: perfil de invitado, **anclaje externo periódico del último sello de la cadena** (para detectar el truncamiento), partición de la cadena por organización si el volumen lo exige, almacenamiento de claves en un KMS, monitoreo continuo (SIEM) y certificación formal ante la Agencia de Protección de Datos Personales.
