# S.I.G.T.E.

Sistema Inteligente de Gestión de Tránsito y Estacionamiento. Es una plataforma web de VanillaSoft para que cada organización controle el acceso de vehículos, los cupos de sus estacionamientos y las infracciones.

Funciona para varias organizaciones a la vez (por ejemplo, USM Sede Viña del Mar y USM Campus Valparaíso). Cada una ve solo sus propios datos.

---

## Cómo funciona

### Organizaciones

Cada organización tiene sus usuarios, vehículos, bloques de estacionamiento, accesos e infracciones. Ningún usuario puede ver ni cambiar datos de otra organización.

Cada organización tiene además:
- Un **código** que forma su enlace: `/o/[código]`.
- Su **marca**: nombre visible, logo y color. El admin la cambia en **Configuración**.
- Sus **reglas de registro**: formulario básico o académico, registro abierto o cerrado y dominios de correo permitidos.

### Personas y organizaciones

Cada persona tiene una sola cuenta, identificada por su correo. Esa cuenta puede pertenecer a varias organizaciones, con un rol distinto en cada una. Por ejemplo, un docente puede ser conductor en Viña y guardia en Valparaíso.

- Si una persona ya tiene cuenta y se registra en otra organización, se une usando el mismo correo y la misma contraseña.
- Desde el panel puede cambiar de organización sin cerrar sesión. Al entrar, vuelve a la última que usó.
- Cuando el admin quita a alguien de su organización, la cuenta de esa persona no se borra.
- El rol, la credencial y los datos académicos son propios de cada organización. El nombre, el teléfono y el RUT son de la persona.

### Roles

| Rol | Qué hace | Panel |
|-----|----------|-------|
| VanillaSoft (`SUPER_ADMIN`) | Crea, edita y suspende organizaciones. Asigna planes. Ve la auditoría de todas. | `/platform` |
| Administración (`ADMIN`) | Administra su organización: usuarios, guardias, bloques, eventos y avisos, vehículos, infracciones y configuración. | `/admin` |
| Guardia (`GUARD`) | Registra entradas y salidas, ve la ocupación en vivo y recibe avisos operativos. | `/guard` |
| Conductor (`USER`) | Registra sus vehículos, genera su QR, ve sus accesos y recibe notificaciones y avisos. | `/user` |

### Planes

Cada plan define límites de usuarios, guardias, bloques y vehículos, y qué funciones incluye (QR, infracciones, reportes, credenciales, cámaras LPR). VanillaSoft asigna los planes a mano: no hay cobro en línea. Toda organización nueva parte en el plan **Tier 1**.

### Páginas públicas

| Ruta | Para qué |
|------|----------|
| `/` | Portada del producto y planes. |
| `/crear-organizacion` | Crea una organización y su administrador en un paso. |
| `/o/[código]` | Página de la organización. |
| `/o/[código]/registro` | Registro de conductores de esa organización. |
| `/o/[código]/login` | Inicio de sesión con la marca de la organización. |
| `/register` | Busca la organización por su código. |
| `/login` | Inicio de sesión general. |

### Auditoría

Los cambios importantes quedan registrados con quién los hizo y cuándo. Cada organización ve los suyos en `/admin/audit`, y VanillaSoft ve todos en `/platform/audit`.

Además, cada acceso, infracción y acción administrativa se sella en una cadena global (`SecurityAuditLog`, HMAC-SHA256 con `AUDIT_HMAC_KEY`). La base impide modificar las bitácoras (triggers y el rol `sigte_app`), y `/platform/audit` verifica la cadena y los digests de las filas. Los registros se depuran a los 3 años (eventos de seguridad y notificaciones, a 1 año) con un cron diario.

---

## Desarrollo local

Requisitos: Node.js 20, pnpm y PostgreSQL 16.

Base de datos local con Docker:

```bash
docker run -d --name sigte-pg -e POSTGRES_USER=sigte -e POSTGRES_PASSWORD=sigte -e POSTGRES_DB=sigte -p 5544:5432 postgres:16-alpine
```

Puesta en marcha:

```bash
pnpm install
cp .env.example .env    # DATABASE_URL="postgresql://sigte:sigte@localhost:5544/sigte"
pnpm migrate            # aplica las migraciones
pnpm seed               # planes, VanillaSoft, USM Viña y USM Campus Valparaíso
pnpm dev
```

### Cuentas de ejemplo

Las crea `pnpm seed`. Solo sirven en desarrollo; el seed no corre en producción. Para cambiar todas las contraseñas usa `SEED_PASSWORD`.

| Organización | Rol | Correo | Contraseña |
|--------------|-----|--------|------------|
| VanillaSoft | Plataforma | `superadmin@vanillasoft.test` | `super123` |
| USM Sede Viña del Mar | Administración | `admin@usm.cl` | `admin123` |
| USM Sede Viña del Mar | Guardia | `guardia@usm.cl` | `guard123` |
| USM Sede Viña del Mar | Conductor | `user@usm.cl` | `user123` |
| USM Campus Valparaíso | Administración | `admin.valparaiso@usm.cl` | `admin123` |
| USM Campus Valparaíso | Guardia | `guardia.valparaiso@usm.cl` | `guard123` |
| USM Campus Valparaíso | Conductor | `alumna.valparaiso@sansano.usm.cl` | `user123` |
| Viña y Valparaíso | Docente en las dos sedes | `fernando@usm.cl` | `user123` |

Las dos sedes USM solo aceptan registros con correo `usm.cl` (incluye subdominios como `sansano.usm.cl`).

---

## Producción

1. Variables de entorno (ver `.env.example`). En producción, el servidor no arranca si falta alguna clave (`JWT_SECRET`, `QR_SECRET`, `DATA_ENCRYPTION_KEY`, `BLIND_INDEX_KEY`, `AUDIT_HMAC_KEY`, `ANON_COOKIE_KEY`), si mide menos de 32 bytes, si dos se repiten o si la base no usa `sslmode=require`. Configurar también `CRON_SECRET`, las claves de Turnstile y `DIRECT_URL` (propietario, para migraciones). La app usa el rol restringido `sigte_app`: después de cada migración, ejecutar `prisma/sql/roles.sql` con `DIRECT_URL`.
2. Antes de publicar una versión nueva, aplica las migraciones:

   ```bash
   pnpm migrate
   ```

3. Crea o actualiza la cuenta de VanillaSoft (contraseña de 12 caracteres o más):

   ```bash
   SUPER_ADMIN_EMAIL="correo@dominio.cl" SUPER_ADMIN_PASSWORD="contraseña-larga" pnpm platform:admin
   ```

---

## Próximas ideas

- **Registro común:** crear una cuenta de S.I.G.T.E. sin organización y unirse a organizaciones después.
- **Vehículos de la persona:** la persona registra sus vehículos una vez y autoriza a cada organización a verlos. Cada organización decide qué vehículos tienen permiso de ingreso. La base de producción ya tiene las columnas de "permiso" que trajo la PR #5 de S.I.G.T.E.-WEB.
- **Versiones /v1, /v2 y /v3:** mostrar la evolución del sistema con planes ocultos y organizaciones de ejemplo.
- **Correos de recuperación:** configurar `RESEND_FROM_EMAIL` con un dominio verificado en Resend.

---

## Pruebas

```bash
pnpm exec tsc --noEmit
pnpm lint
pnpm test
pnpm build
# Postgres local con migraciones y roles.sql (DATABASE_URL = sigte_app, DIRECT_URL = propietario)
pnpm test:integration
```

Cada endpoint de la API tiene pruebas que verifican que un usuario no puede leer ni cambiar datos de otra organización, y una matriz automática revisa el rol exigido por cada ruta. La suite de integración prueba contra Postgres real el QR de un solo uso, los triggers y la cadena de auditoría, la depuración, el limitador de tasa y las cámaras LPR. GitHub Actions corre además `pnpm audit`, gitleaks y Semgrep; los cinco jobs son checks obligatorios.

---

## Seguridad

- **Sesión:** cookie `__Host-` `httpOnly` con un JWT HS256 (12 h para la operación, 7 días para conductores). En cada petición se revisa en la base que el usuario siga activo, que su organización esté activa y que su rol no haya cambiado.
- **Datos personales:** patentes y RUT cifrados con AES-256-GCM e índice ciego (búsqueda solo exacta). Identificadores UUID v4. La caseta solo ve el veredicto, `Nombre I.`, la patente y la descripción del vehículo.
- **QR:** JWT de 5 minutos y de un solo uso (`jti` consumido en la misma transacción que el acceso).
- **Cámaras LPR:** clave por dispositivo (solo se guarda su hash) y heartbeat; sin señal por 5 s, la caseta pasa a QR o credencial.
- **Contraseñas:** `bcrypt`, 8 caracteres o más. Sin bloqueo de cuenta: tras 2 fallos (en la sesión o sobre la cuenta) se exige Cloudflare Turnstile, con cuotas por sesión y un umbral global.
- **Recuperar contraseña:** enlace de un solo uso que vence en 30 minutos, enviado con Resend.
- **Validación:** `zod` en todas las entradas de la API.
- **Planes:** los límites y las funciones se validan en el servidor, no solo en la pantalla.
- **Encabezados HTTP:** `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS y CSP con nonce (Report-Only hasta `CSP_ENFORCE=true`).
- **Detalle:** [docs/implementacion_ciberseguridad.md](docs/implementacion_ciberseguridad.md).

---

## Tecnología

| Parte | Herramienta |
|-------|-------------|
| Aplicación | Next.js 16 (App Router), React 19, TypeScript |
| Datos | PostgreSQL, Prisma 6 |
| Sesión | JWT (`jose`) en cookie |
| Validación | Zod |
| Gráficos | Recharts |
| Correo | Resend |
| Pruebas | Vitest |
| Despliegue | Vercel |
