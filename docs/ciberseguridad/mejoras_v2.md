# Mejoras a `docs/ciberseguridad_v2.pdf` (capítulos 1 a 3)

> **Objetivo:** lista explícita de los cambios que faltan en los capítulos 1 a 3 de `ciberseguridad_v2.pdf` para que el texto describa con exactitud el sistema implementado y sea coherente consigo mismo.
> **Base de la validación:** código de la rama `feat/seguridad` (commit `1e577b9`, 16 de noviembre de 2026), [implementacion_ciberseguridad.md](implementacion_ciberseguridad.md) y [ajuste_ciberseguridad.md](ajuste_ciberseguridad.md). Cada hallazgo cita el archivo del código que lo respalda.
> **Qué ya está bien:** la versión 2 incorporó la mayoría de los ajustes de `ajuste_ciberseguridad.md`, entre ellos:
> - la patente completa en caseta, el JWT con `iss`, `aud`, `typ` y `sid`, la sesión de 12 h y 7 días y el prefijo `__Host-`;
> - la limitación de tasa por capas sin IP ni bloqueo de cuenta, Turnstile, `withAccount` y `withLprDevice`, y la cadena HMAC con su limitación de truncamiento;
> - la retención de 3 años y 1 año, y Semgrep, `pnpm audit` y gitleaks.
>
> Este documento **no repite** esos puntos: solo lista lo que sigue faltando, es inexacto o es incoherente.
> **Cómo leerlo:**
> - La sección 1 resume los hallazgos por prioridad.
> - La sección 2 trata los cambios que se repiten en varias páginas.
> - Las secciones 3, 4 y 5 recorren los capítulos 1, 2 y 3 en formato «Dice / Debe decir».
> - La sección 6 reúne los puntos donde el texto y el código no coinciden y hay que decidir cuál se ajusta.
> - La sección 7 anota lo detectado de paso en el capítulo 4.
> - La sección 8 es una lista de verificación final.
>
> **Referencia de páginas:** numeración impresa del PDF (63 páginas). Las citas «Dice» reproducen el texto extraído del PDF; los saltos de línea se unieron.
> **Prioridad:**
> - **Alta:** contradice el código o la arquitectura real, o afirma un control que no existe.
> - **Media:** es impreciso, incompleto o inconsistente entre secciones.
> - **Baja:** redacción, tipografía o estilo.

---

## 1. Resumen de hallazgos

| N.° | Ubicación | Prioridad | Hallazgo |
|---|---|---|---|
| M-01 | Figura 1 (p. 7) | Alta | El diagrama de despliegue muestra la autenticación de Microsoft (OAuth2, SAML u OIDC), gRPC, WebSockets, un API Gateway, contenedores separados, un procesador LPR en el servidor alimentado por RTSP y un «servicio de autenticación de identidad (QR)» externo. Nada de eso existe. Faltan Vercel, Neon, Turnstile, Resend, Vercel Cron y GitHub Actions. |
| M-02 | p. 3, objetivos específicos | Alta | Menciona «personas de confianza», que corresponde a los conductores secundarios (fase C). No están implementados y quedaron fuera del marco. |
| M-03 | p. 6, §1.1.3 | Alta | Afirma que las infracciones se cursan «mediante captura fotográfica directa». La columna `Infraction.evidenceUrl` existe, pero no hay subida de fotos en la API ni en la interfaz. |
| M-04 | p. 6, §1.1.3 | Alta | Afirma que se usan «Server Actions para transacciones seguras». El proyecto no tiene ninguna (`"use server"` no aparece en `src/`); todo pasa por Route Handlers. |
| M-05 | Transversal (p. 1, 9, 11, 13, 15, 17, 22, 25) | Alta | Habla de «marcas temporales georreferenciadas». El sistema no guarda coordenadas: registra la hora, el punto de acceso (dirección, bloque o dispositivo LPR) y el método. |
| M-06 | p. 16, §2.1 | Alta | Promete «neutralizar la clonación física de patentes». Ningún control lo logra: LPR confía en la patente leída. El riesgo se mitiga con el cotejo del guardia (patente completa, marca, modelo y color) y debe declararse como residual. |
| M-07 | p. 33, RQ-04 | Alta | Promete el «disparo inmediato de una alerta de pérdida de integridad forense». La verificación de la cadena es **bajo demanda** (SUPER_ADMIN, `POST /api/platform/audit/verify`), no automática, y no genera alertas. |
| M-08 | p. 10, §1.2.2, y p. 28–29, RT-05 | Alta | Dice que se depuran las «credenciales efímeras vencidas», pero las **invitaciones vencidas** (correo y hash del token) y las **solicitudes de ingreso rechazadas** no se depuran ([src/lib/retention.ts](../src/lib/retention.ts)). Hay que corregir el código o el texto (sección 6). |
| M-09 | p. 31, RT-08 | Alta | Presenta la «CSP con nonce» como activa. Se publica en modo **Report-Only** y solo se aplica con `CSP_ENFORCE=true` ([src/lib/csp.ts](../src/lib/csp.ts)). |
| M-10 | p. 4, RF-02, y p. 34, RQ-08 | Media | Habla de lectura de «cédula». El sistema valida la **credencial institucional** (`credentialId`), una función opcional del plan, y nunca lee la cédula de identidad. |
| M-11 | p. 9, §1.2.1, y p. 42, Tabla 10 | Media | Dice que el QR va «asociado a la identidad del usuario» y que incluye el «rol». El token se liga al **vehículo** (`sub`), a la **organización** (`org`) y a **quien lo emitió** (`uid`), y no lleva rol ([src/lib/qr.ts](../src/lib/qr.ts)). |
| M-12 | Transversal | Media | La credencial institucional es un identificador **estático**: se guarda en claro (`Membership.credentialId`) y quien lo conozca puede presentarlo. No se declara como riesgo en STRIDE ni en las tablas 4 y 9. |
| M-13 | p. 16, §2.2.1 | Media | El listado OWASP API Top 10 omite **API3:2023** (autorización a nivel de propiedad de objeto), que es justamente el riesgo que mitiga la minimización en caseta (RT-03). |
| M-14 | p. 16, §2.2.1, y p. 36, Tabla 7 | Media | Del NIST CSF 2.0 solo usa Gobernar, Identificar, Proteger y Detectar. Falta mapear Responder y Recuperar, o declararlas fuera del alcance. |
| M-15 | p. 37, Tabla 7 | Media | La fila de la Ley N.° 21.719 dice que los incidentes se notifican «a la Agencia de Protección de Datos Personales o al CSIRT Nacional». El CSIRT Nacional corresponde a la Ley N.° 21.663, que está fuera del marco del trabajo, así que hay que borrar esa mención. |
| M-16 | p. 17, §2.2.2 | Media | Presenta los UUID como seudonimización. Los UUID opacos evitan la enumeración, pero no seudonimizan: la tabla `User` relaciona el UUID con el nombre en la misma base. La seudonimización real es el cifrado de patente y RUT con claves fuera de la base. |
| M-17 | p. 24, §2.4.3, y p. 37–38, Tabla 8 | Media | No hay regla que traduzca el puntaje (1 a 15) en nivel (Crítico, Alto, Medio o Bajo), y no se calcula el riesgo residual. |
| M-18 | p. 23, Tabla 4 | Media | La Tabla 4 no cubre todas las amenazas descritas en §2.4.2: faltan el BOLA entre organizaciones, la cookie del limitador falsificada, la credencial estática y la manipulación del veredicto en la petición. |
| M-19 | p. 33, RQ-07 | Media | Texto dañado: «Cobertura de eventos de seguridad ≥ 95 activación del desafío…». Falta el «%» y la lista de eventos. |
| M-20 | p. 34, RQ-06 | Media | Habla de una «suite de integración que enumera todos los endpoints». Es una prueba **unitaria** automática (matriz RBAC de 140 casos); el aislamiento entre organizaciones se prueba ruta por ruta. |
| M-21 | p. 25, §3.1 | Media | Al inventario de activos le faltan datos y secretos reales: correo, hash de contraseña, cargo, departamento y carrera, notificaciones, invitaciones, solicitudes, tokens de restablecimiento, `SecurityEvent`, la cadena, `CRON_SECRET`, Turnstile, Resend y las credenciales de la base. |
| M-22 | p. 35–36 y 37 | Media | Las tres «compuertas» de aceptación aparecen dos veces (después de la Tabla 6 y en §3.4.1), con matices distintos. |
| M-23 | p. 6, §1.1.3 | Media | Dice que el despliegue ocurre «solo sobre commits que superan esas compuertas». Vercel despliega toda rama; lo que impide llegar a producción sin los checks es la **protección de la rama `main`**, que es una configuración de GitHub y hay que evidenciarla. |
| M-24 | Varias (p. 6, 9, 22, 23, 38, 40) | Media | Usa «multas», «citaciones» y «boletas de infracción». El sistema registra **infracciones al reglamento interno**, sin monto ni efecto legal externo. |
| M-25 | p. 10, 25 | Media | Usa «datos sensibles» en sentido coloquial. En la Ley N.° 21.719, «dato sensible» es una categoría especial (salud, origen étnico, etc.); el RUT y la patente son datos personales, no sensibles. |
| M-26 | Varias | Baja | Erratas: «rente» (p. 13), «upla» (p. 27), «desde el procesador LPR desde el procesador LPR» (p. 10), «(BOLA horizontal).,» (p. 10), enumeración mal puntuada en §2.4.2 EoP (p. 23), resumen y agradecimientos vacíos (p. 1). |

---

## 2. Cambios transversales

Se aplican en todas las apariciones listadas.

### 2.1 «Marcas temporales georreferenciadas» (M-05)

*Fundamento:* `AccessLog` guarda `timestamp`, `direction`, `method`, `blockId`, `guardId` y, en LPR, `lprDeviceId` ([prisma/schema.prisma](../prisma/schema.prisma)). No hay columnas de latitud ni longitud. El perfilamiento sigue siendo posible, porque la hora, el punto de acceso y el bloque revelan rutinas de permanencia, así que el argumento de riesgo se mantiene con el término correcto.

| Página | *Dice* | *Debe decir* |
|---|---|---|
| p. 1, Introducción | «…roles y marcas temporales georreferenciadas…» | «…roles y marcas temporales asociadas al punto de acceso y al bloque de estacionamiento…» |
| p. 9, Tabla 3, fila «Gobernanza del Ciclo de Vida» | «Almacenamiento indefinido de eventos históricos de acceso y georreferencia.» | «Almacenamiento indefinido de eventos históricos de acceso (hora, punto de acceso y bloque).» |
| p. 11, §1.2.4 | «(marcas temporales georreferenciadas, lecturas LPR y boletas de infracción cursadas)» | «(marcas temporales de ingreso y salida, lecturas LPR e infracciones registradas)» |
| p. 13, §1.4, eje Legal | «…patentes, RUT, roles y marcas temporales georreferenciadas.» | «…patentes, RUT, roles y marcas temporales de acceso.» |
| p. 15, §2.1 | «…y marcas temporales georreferenciadas permite reconstruir patrones…» | «…y marcas temporales de acceso por punto y bloque permite reconstruir patrones…» |
| p. 17, §2.2.2, PIA | «…bitácoras georreferenciadas.» | «…bitácoras de acceso.» |
| p. 22, §2.4.2, Information Disclosure | «…historiales de desplazamiento georreferenciado…» | «…historiales de ingreso, salida y permanencia…» |
| p. 25, §3.1 | «Bitácoras de Acceso y Marcas Temporales Georreferenciadas» | «Bitácoras de Acceso y Marcas Temporales» y, en la descripción, agregar: «Cada registro guarda la hora, la dirección, el método (QR, patente, credencial o manual), el bloque y el guardia o dispositivo LPR que lo registró.» |

### 2.2 «Multas», «citaciones» y «boletas» (M-24)

*Fundamento:* `Infraction` tiene tipo (`WRONG_BLOCK`, `UNAUTHORIZED_ENTRY`, `DOUBLE_PARKING`, `EXPIRED_PERMIT`, `BLOCKING_ACCESS`, `SPEEDING`, `OTHER`), descripción, estado y resolución, pero no monto. «Multa» y «citación» sugieren efectos legales que la plataforma no tiene.

- Reemplazar «multas», «citaciones» y «boletas de infracción» por **«infracciones»** o **«infracciones al reglamento interno»** en: p. 6 (§1.1.3), p. 9 (Tabla 3), p. 11 (§1.2.4), p. 22 (§2.4.2 Tampering), p. 23 (Tabla 4 Repudiation), p. 24 (§2.4.3 Alto), p. 25 (§3.1 «Registros de Infracciones y Sanciones Viales»), p. 33 (RQ-04), p. 38 (Tabla 8 «Bitácoras de Acceso y Multas») y p. 40 (Tabla 9).
- En p. 25, §3.1: *Dice:* «Evidencias digitales y citaciones cursadas por el personal de seguridad…». *Debe decir:* «Infracciones al reglamento interno registradas por el personal de seguridad (tipo, descripción, vehículo, guardia, fecha y estado de resolución)…».

### 2.3 «Datos sensibles» (M-25)

- p. 8, §1.1.4: *Dice:* «…información personal sensible que excede lo estrictamente necesario…». *Debe decir:* «…datos personales que exceden lo estrictamente necesario…».
- p. 10, §1.2.2, viñeta 1: *Dice:* «En lugar de exponer datos sensibles filtrables (RUT, fecha de nacimiento o nombres completos)…». *Debe decir:* «En lugar de exponer datos personales innecesarios para la decisión (RUT, correo, credencial, rol, carrera, infracciones o nombre completo)…». La fecha de nacimiento no se almacena, así que no sirve de ejemplo.
- p. 25, §3.1: *Dice:* «…constituyen datos personales sensibles a perfilamiento.» *Debe decir:* «…constituyen datos personales susceptibles de perfilamiento.»
- Agregar en §2.2.4 una frase que fije el término: «En este trabajo, "dato sensible" se usa solo en el sentido de la Ley N.° 21.719. La patente y el RUT son datos personales, no datos sensibles, pero su correlación con bitácoras de acceso exige medidas reforzadas por el riesgo de perfilamiento.»

### 2.4 «Cédula» y «credenciales digitales temporales» (M-10, M-11, M-12)

*Fundamento:*
- El método `CARD` de `POST /api/access` busca la membresía por `credentialId` exacto ([src/lib/members.ts](../src/lib/members.ts)); solo funciona si el plan incluye la función de acceso con credencial (`credentialsOff`, [src/lib/api.ts](../src/lib/api.ts)).
- El sistema no lee la cédula ni el RUT en caseta.
- La única credencial efímera es el QR.

Cambios:
- p. 4, RF-02: *Dice:* «…mediante lectura de código QR dinámico desde la PWA del conductor o mediante lectura de cédula/credencial.» *Debe decir:* «…mediante lectura de código QR dinámico desde la PWA del conductor o mediante el identificador de la credencial institucional (función opcional del plan).»
- p. 34, RQ-08: *Dice:* «Mecanismo de fallback a escaneo QR/cédula…». *Debe decir:* «Mecanismo de respaldo por QR o credencial institucional…».
- p. 9, §1.2.1: *Dice:* «Los códigos QR dinámicos y credenciales digitales temporales incorporan una firma digital criptográfica asociada a la identidad del usuario…». *Debe decir:* «Los códigos QR dinámicos incorporan un código de autenticación HMAC-SHA256 que liga el token al vehículo, a la organización y a la cuenta que lo emitió…».
  - «Firma digital» designa en rigor un esquema asimétrico; HMAC es un código de autenticación de mensaje con clave compartida.
- p. 13 (§1.3.2, objetivo 1, y §1.4) y p. 9 (§1.2.1): donde dice «credenciales digitales», precisar «credencial institucional» cuando se refiere a la tarjeta, y «tokens efímeros» cuando se refiere al QR.
- Declarar el riesgo de la credencial estática (M-12) en §2.4.2, en la Tabla 4 (sección 4.10) y en la Tabla 9 (sección 5.9). El texto propuesto está en esas secciones.

### 2.5 Fases fuera del marco (M-02)

- p. 3, objetivo específico «Centralizar la gestión de datos e identidades»: *Dice:* «…vehículos autorizados, personas de confianza y la trazabilidad completa…». *Debe decir:* «…vehículos autorizados y la trazabilidad completa…».
- Si se quiere conservar la idea como función del producto, se mueve a la delimitación del alcance (p. 12, «Excluido del alcance»): «Conductores secundarios y personas de confianza: función del producto fuera del marco de seguridad de este trabajo.»

---

## 3. Capítulo 1: Introducción

### 3.1 Portada, resumen y agradecimientos (p. 1)

- **M-26:** «Resumen» y «Agradecimientos» contienen solo «-». Hay que redactarlos o quitar los encabezados hasta la versión final.
- El resumen debería tener 150 a 250 palabras con:
  - el problema (concentración de patentes, RUT y bitácoras sin salvaguardas);
  - el enfoque (Security y Privacy by Design, STRIDE y PIA);
  - los controles principales: QR de un solo uso, RBAC con revalidación, minimización en caseta, cifrado AES-256-GCM con índice ciego, cadena HMAC, limitación de tasa por capas y compuertas DevSecOps;
  - el método de validación (laboratorio, pruebas automáticas, k6, ZAP);
  - los resultados principales, que se completan cuando exista el capítulo 5.
- p. 1, párrafo 2: *Dice:* «…(regido por la Ley N° 19.628, sustancialmente reformada por la Ley N° 21.719 sobre Protección de Datos Personales [que homologa los estándares del RGPD y crea la Agencia de Protección de Datos Personales])…». *Debe decir:* «…(regido por la Ley N.° 19.628, reformada por la Ley N.° 21.719, que alinea la normativa chilena con el RGPD y crea la Agencia de Protección de Datos Personales)…». Así no quedan corchetes dentro de paréntesis.

### 3.2 §1.1.2 Introducción al proyecto (p. 2–5)

- **Tabla 1, fila 1, «Beneficio e impacto operativo»** (p. 3). *Dice:* «Reducción de más del 80% en los tiempos de verificación por vehículo en portería.» Es una cifra sin fuente ni medición.
  - *Debe decir:* «Reducción esperada del tiempo de verificación por vehículo, desde 20 a 90 s (situación actual) hasta un máximo de 2 s (RNF-01).»
  - Alternativa: conservar el 80 % solo si se cita su origen (medición del proyecto o referencia).
- **Tabla 1, fila 3** (p. 3). *Dice:* «Módulo de fiscalización digital móvil que vincula patentes con la hoja de vida institucional del conductor de forma centralizada.» *Debe decir:* «Módulo de fiscalización digital que vincula cada infracción al vehículo y a su dueño. Solo la administración consulta el historial; el guardia no ve infracciones previas (RT-03).»
  - Hoy el texto choca con la minimización: sugiere que la «hoja de vida» está disponible en terreno.
- **Tabla 1, fila 4** (p. 4). *Dice:* «Interfaz de guardia simplificada (focus mode) en PWA que arroja veredictos binarios automáticos (Autorizado / Denegado).» *Debe decir:* «…veredictos binarios (Autorizado / Denegado) junto con el nombre de pila e inicial del apellido, la patente y la descripción del vehículo para el cotejo visual.» Así coincide con RT-03.

### 3.3 §1.1.3 Arquitectura del sistema (p. 5–7)

- **«Puntos de captura perimetral e IoT»** (p. 5). *Dice:* «…encargados de la adquisición de señales del mundo físico (video, lectura de patentes y activación de actuadores/barreras).» *Debe decir:* «…encargados de la lectura de patentes (OCR en la propia cámara) y de enviar cada captura al backend por HTTPS, autenticados con una clave de dispositivo por organización. La activación de barreras queda fuera del alcance (§1.2.6).»
  - El sistema no recibe video: el nodo envía `{ captureId, plate, direction, confidence, capturedAt }` a `POST /api/access/lpr`.
- **«Fiscalización y auditoría»** (p. 6, M-03). *Dice:* «Las multas y citaciones se cursan desde la interfaz del guardia mediante captura fotográfica directa. El evento impacta de inmediato en la base de datos centralizada, actualizando la hoja de vida del infractor…». *Debe decir:* «Las infracciones al reglamento interno se registran desde la interfaz del guardia (tipo, descripción y vehículo). El registro queda sellado en la cadena de auditoría y sus campos probatorios no se pueden modificar; la administración consulta las reincidencias y resuelve cada infracción.»
  - Si se quiere mantener la foto, hay que implementarla (sección 6, D-3).
- **«Frontend y Backend unificado»** (p. 6, M-04). *Dice:* «…articula Server-Side Rendering (SSR) reactivo, Server Actions para transacciones seguras en servidor y Route Handlers nativos como backend REST.» *Debe decir:* «…articula Server-Side Rendering (SSR) y Route Handlers como backend REST; todas las operaciones con efectos pasan por Route Handlers con autorización en el servidor (no se usan Server Actions).»
  - Agregar: «El interceptor `src/proxy.ts` protege la navegación y emite la CSP con nonce, pero no es frontera de autorización (RT-02).»
- **«Control de acceso y sesiones»** (p. 6). *Dice:* «…transportados en una cookie HttpOnly, Secure y SameSite=Lax.» *Debe decir:* «…transportados en una cookie HttpOnly, Secure y SameSite=Lax, con prefijo `__Host-` en producción, y vigencia de 12 h para GUARD, ADMIN y SUPER_ADMIN y 7 días para USER.» Así coincide con §2.2.5.
- **«Integración continua y automatización»** (p. 6, M-23). *Dice:* «El despliegue lo ejecuta la integración Git de Vercel solo sobre commits que superan esas compuertas.» *Debe decir:* «Vercel despliega a producción desde la rama `main`. La rama está protegida: solo admite fusiones cuyos checks obligatorios (tipos, lint, pruebas, integración, Semgrep, `pnpm audit` y gitleaks) hayan pasado. Las ramas de trabajo generan despliegues de previsualización sin acceso a la base de producción.»
  - Antes de afirmarlo, hay que confirmar la protección de rama en GitHub (Settings → Branches) y adjuntar la captura como evidencia.
  - La última oración solo vale si las variables de entorno de Preview no apuntan a Neon producción; hay que verificarlo en Vercel.
- **«Arquitectura multi-organización»** (p. 6). *Dice:* «Cada persona usa una sola cuenta; el ingreso a cada organización lo aprueba su administración o se hace por invitación.» *Debe decir:* «Cada persona usa una sola cuenta. El ingreso a cada organización depende de su política: solicitud aprobada por la administración, invitación o ingreso abierto. Una membresía pendiente o rechazada no da acceso.»
  - Fundamento: `joinPolicy` admite `OPEN`, `APPROVAL` e `INVITE_ONLY`.
- **«Cloudflare Turnstile»** (p. 6). *Dice:* «…(inicio de sesión, registro, alta de cuenta, recuperación de contraseña).» *Debe decir:* «…(inicio de sesión, registro, alta de cuenta personal, alta de organización, y solicitud y restablecimiento de contraseña).»
  - Fundamento: `authGate` con las acciones `login`, `register`, `signup` (organización y cuenta), `forgot` y `reset`. El texto debe coincidir con §2.3.5 y RT-07, que ya listan estas seis.
- **«Resend: Correo transaccional.»** (p. 6). Agregar el uso: «…para restablecimiento de contraseña, invitaciones y avisos.» Agregar también un bullet nuevo: «**Vercel Cron:** tarea diaria de depuración (`/api/cron/pruning`, 07:00 UTC) autenticada con `CRON_SECRET`.»
- **Figura 1** (p. 7, M-01): rehacer el diagrama de despliegue con los componentes reales.

  | Elemento de la figura actual | Situación real | Acción |
  |---|---|---|
  | «Servicio de autenticación de Microsoft (Cuenta USM)», OAuth2, SAML u OIDC | No existe. La autenticación es propia: correo y contraseña (bcrypt), JWT HS256 en cookie y Turnstile. | Eliminar, o mostrarlo con línea punteada como «integración futura (fuera del alcance)». |
  | «Servidor web» y «Servidor backend» con tres contenedores | Una sola aplicación Next.js 16 en Vercel (funciones serverless): páginas y Route Handlers en el mismo despliegue. | Un solo nodo «Vercel (Next.js 16: páginas, Route Handlers y `proxy.ts`)». |
  | «API Gateway / Router» y «Lógica de negocio» unidos por gRPC con TLS | No hay gateway ni gRPC; la lógica vive en `src/lib` dentro de la misma función. | Eliminar los enlaces gRPC. |
  | «HTTPS (API REST / Websockets)» | No hay WebSockets; la PWA consulta por HTTPS. | Dejar solo «HTTPS (REST, TLS ≥ 1.2)». |
  | «Procesador LPR» en el servidor y «RTSP / HTTPS» desde la cámara | El OCR ocurre en la cámara o en el nodo de caseta; el servidor solo recibe la patente leída por `POST /api/access/lpr` con `X-LPR-API-Key`, y el nodo envía un heartbeat cada 2 s. | Mover el procesador LPR al nodo periférico. Enlace «HTTPS + clave de dispositivo». |
  | «Servicio de autenticación de identidad (QR)» externo | El QR se firma y verifica en la misma aplicación ([src/lib/qr.ts](../src/lib/qr.ts)). | Eliminar. |
  | «Servidor de base de datos PostgreSQL» con TLS (SQL) | Correcto, pero falta el proveedor y los dos roles. | «Neon PostgreSQL (`sslmode=require`); rol `sigte_app` para la aplicación y rol propietario solo para migraciones.» |
  | Ausentes | Cloudflare Turnstile, Resend, Vercel Cron y GitHub Actions | Agregar como nodos externos, con sus protocolos (HTTPS). |
  | «Celular / Tablet» con «Android» e «iOS» como entornos de una «App Móvil» | Es una PWA que corre en el navegador del dispositivo. | Rotular «Navegador (PWA)» en lugar de una app por sistema operativo. |

  - Agregar al diagrama las **fronteras de confianza** de §2.4.1 como recuadros punteados. Así la figura sirve también al modelo de amenazas.

### 3.4 §1.1.4 Definición del problema (p. 7–9)

- **Tabla 3, fila «Superficie de Ataque en APIs»** (p. 9). *Dice:* «Sin limitación de tasa; solo bloqueo por cuenta tras 5 intentos de login.» Es correcto para el estado preliminar (`main` tenía `failedLoginAttempts` y `lockedUntil`).
  - Agregar en «Vectores de amenaza»: «• Bloqueo de cuentas legítimas por terceros (denegación de servicio dirigida a una cuenta).» Ese es el argumento para no bloquear en la propuesta (RT-07).
- **Tabla 3, fila «Validación Multimodal».** Agregar: «Credencial institucional: identificador estático, sin factor criptográfico.» En «Vectores»: «• Uso de una credencial copiada.» (M-12)
- **Tabla 3, fila «Persistencia de Información».** Además de patentes y RUT, `main` guardaba en claro los correos en `AuditLog.detail`. *Debe decir:* «Patentes y RUT en texto claro. Patentes y correos también en mensajes de notificación y en el detalle de auditoría.»

### 3.5 §1.2 Propuesta de solución (p. 9–12)

- **§1.2.1, viñeta RBAC** (p. 9–10, M-26). *Dice:* «…para prevenir accesos entre organizaciones (BOLA horizontal)., desacoplando…». *Debe decir:* «…para prevenir accesos entre organizaciones (BOLA horizontal), desacoplando…».
- **§1.2.1:** falta una viñeta para la credencial de dispositivo LPR, porque hoy solo aparece en el alcance (§1.2.6). Agregar: «**Autenticación de nodos LPR:** cada cámara se autentica con una clave propia de 256 bits, guardada como hash y comparada en tiempo constante, que la administración de la organización rota o revoca.»
- **§1.2.2, viñeta 2** (p. 10, M-26). *Dice:* «…que permite búsquedas exactas desde el procesador LPR desde el procesador LPR sin descifrar…». *Debe decir:* «…que permite búsquedas exactas (por ejemplo, desde una lectura LPR) sin descifrar…».
- **§1.2.2, viñeta 2** (M-16). *Dice:* «Sustitución de claves naturales por identificadores opacos (UUID v4) y cifrado autenticado…». *Debe decir:* «Identificadores opacos (UUID v4) que impiden enumerar registros, y seudonimización de patentes y RUT mediante cifrado autenticado…».
- **§1.2.2, viñeta 3** (p. 10, M-08). *Dice:* «…expurgación periódica de bitácoras de acceso e infracciones cerradas con antigüedad superior a 3 años, eventos de seguridad con más de 1 año y credenciales efímeras vencidas…». *Debe decir:* «…depuración diaria de bitácoras de acceso, infracciones cerradas y bitácora de administración con más de 3 años; eventos de seguridad y notificaciones con más de 1 año; y, al vencer, nonces de QR, contadores del limitador, tokens de restablecimiento de contraseña e invitaciones…».
  - Las invitaciones solo pueden figurar si se implementa D-1 (sección 6). Si no se implementa, omitirlas aquí y declararlas en §5.4.
- **§1.2.3, viñeta 1** (p. 10): agregar al final «…y CSP con nonce, publicada primero en modo de solo reporte y aplicada al activar `CSP_ENFORCE` (RT-08).»
- **§1.2.3, viñeta 2** (M-13). *Dice:* «…(autorización rota a nivel de objeto, consumo irrestricto de recursos y autenticación débil).» *Debe decir:* «…(autorización rota a nivel de objeto y de propiedad, autenticación débil, consumo irrestricto de recursos y autorización rota a nivel de función).»
- **§1.2.4, viñeta 1** (p. 11): ver §2.1 y §2.2 de este documento (georreferencia y «boletas»).
- **§1.2.6, «Incluido en el alcance»** (p. 11–12): agregar «• **Cuenta personal y pertenencia a organizaciones:** controles de seguridad sobre el alta de cuenta, las solicitudes de ingreso y las invitaciones (desafío, cuota, identificadores validados, auditoría y datos enmascarados).» Hoy RT-02 menciona `withAccount`, pero el alcance no lo dice.
- **§1.2.6, «Excluido del alcance»:** agregar:
  - «• **Activación de barreras electromecánicas:** el sistema entrega el veredicto; la orden física a la barrera depende del integrador.»
  - «• **Inicio de sesión institucional (SSO de Microsoft):** no se integra en esta versión.» Esto coincide con la corrección de la Figura 1.
  - «• **Respaldo y recuperación de la base de datos:** se delegan al proveedor (Neon, recuperación a un punto en el tiempo); no se diseñan ni se prueban en este trabajo.» Esto da cobertura a la función Recuperar del NIST (M-14).

### 3.6 §1.3 a §1.6 (p. 12–15)

- **§1.3.2, objetivo 2** (p. 13). *Dice:* «…credenciales efímeras basadas en HMAC/JWT con firma digital…». *Debe decir:* «…credenciales efímeras basadas en JWT autenticados con HMAC-SHA256…». La razón es la de §2.4.
- **§1.3.2, objetivo 4.** *Dice:* «…directrices de cifrado en reposo para PostgreSQL…». *Debe decir:* «…cifrado de columna en la aplicación (AES-256-GCM, con claves fuera de la base) complementario al cifrado de volumen de PostgreSQL…».
- **§1.4, eje Legal** (p. 13, M-26). *Dice:* «…cumplimiento por diseño (compliance by design) rente a la normativa chilena…». *Debe decir:* «…frente a la normativa chilena…».
- **§1.4, eje Técnico.** Agregar al final: «…y gestión de secretos con claves independientes por propósito, validadas al arrancar.»
- **§1.5.4** (p. 14): la lista omite las pruebas que sí existen. *Debe decir:* «Comprende pruebas automatizadas (unitarias, de integración contra PostgreSQL real y de matriz RBAC), pruebas de concepto de repetición de QR, análisis estático (Semgrep) y de dependencias (`pnpm audit`), detección de secretos (gitleaks), análisis dinámico básico (ZAP baseline) y medición de latencia con k6 (cabecera `Server-Timing`) y en la PWA.»

---

## 4. Capítulo 2: Marco teórico

### 4.1 §2.1 Rol de la ciberseguridad (p. 15–16)

- **Viñeta 1** (p. 16). *Dice:* «…mediante enlaces cifrados de extremo a extremo y esquemas de disociación relacional…». *Debe decir:* «…mediante cifrado en tránsito (TLS) entre clientes, nodos LPR y servidor, y cifrado de columna con índice ciego en la persistencia…».
  - El sistema no tiene cifrado de extremo a extremo: el servidor descifra los datos para operar.
- **Viñeta 3** (p. 16, M-06). *Dice:* «Esto exige neutralizar la clonación física de patentes, la interceptación en tránsito y los ataques de repetición…». *Debe decir:* «Esto exige neutralizar la interceptación en tránsito y los ataques de repetición (QR de un solo uso) y mitigar la clonación física de patentes. LPR no puede distinguir una patente clonada; el guardia coteja la patente completa con la marca, el modelo y el color registrados, y el riesgo residual se declara en el capítulo 5.»

### 4.2 §2.2.1 Estándares (p. 16)

- **NIST CSF 2.0** (M-14). *Dice:* «…“Identificar”…, “Proteger”…, “Detectar”… y “Gobernar”…». *Debe decir:* añadir al final «…Responder: eventos de seguridad clasificados por severidad y aviso automático a la administración ante reutilización repetida de QR. Recuperar: conmutación a QR o credencial ante la caída de un nodo LPR. La recuperación de la base de datos se delega al proveedor y queda fuera del alcance.»
- **OWASP API Security Top 10 (2023)** (M-13). *Dice:* «…mitigando de forma específica riesgos críticos como autorización rota a nivel de objeto (BOLA/API1), autenticación deficiente (API2), consumo irrestricto de recursos (API4:2023), mitigado mediante limitación de tasa y autorización a nivel de función (BFLA/API5).» *Debe decir:* «…mitigando de forma específica:
  - API1 (BOLA), con UUID opacos y filtro por organización derivado de la sesión;
  - API2 (autenticación deficiente), con JWT verificado, desafío y cuotas;
  - **API3 (autorización a nivel de propiedad de objeto)**, con la lista permitida de campos en caseta;
  - API4 (consumo irrestricto de recursos), con la limitación de tasa por capas;
  - API5 (BFLA), con RBAC en cada Route Handler;
  - API8 (configuración insegura), con cabeceras HSTS, CSP y `nosniff`.»

### 4.3 §2.2.2 Principios de gobernanza (p. 16–17)

- **Seudonimización** (p. 17, M-16). *Dice:* «…en el sistema se aplica sustituyendo identificadores directos por UUIDs opacos en las bitácoras de acceso de PostgreSQL para mitigar el impacto de eventuales accesos no autorizados.» *Debe decir:* «…en el sistema se aplica cifrando la patente y el RUT (AES-256-GCM) con claves que no residen en la base de datos, y buscándolos solo mediante un índice ciego (HMAC-SHA256). Sin esas claves, un volcado de la base no revela patentes ni RUT. Los identificadores UUID v4 complementan la medida: no son seudonimización por sí mismos, porque la base aún relaciona cada UUID con el nombre de la persona, pero impiden enumerar registros (API1).»
  - El ejemplo «12.***.***-9» se mantiene; coincide con `maskRut` ([src/lib/masking.ts](../src/lib/masking.ts)).
- **RBAC** (p. 17). *Dice:* «…conductores (consulta de aforo y generación de QR), guardias (validación perimetral e infracciones), administradores (por organización, gestión de usuarios y auditoría) y super administradores (verificación de la cadena, depuración y eventos de seguridad).» *Debe decir:*
  - conductores: consulta de aforo, gestión de sus vehículos y generación de QR;
  - guardias: validación perimetral, ocupación, reubicación e infracciones;
  - administradores de la organización: usuarios, solicitudes e invitaciones, vehículos, bloques, dispositivos LPR, reportes y bitácora;
  - super administradores: organizaciones, planes, verificación de la cadena, depuración y eventos de seguridad.
  - Agregar: «A los cuatro roles se suma la credencial de dispositivo LPR, que no es un rol de persona.»

### 4.4 §2.2.3 Mecanismos criptográficos (p. 17–18)

- **Viñeta HMAC** (p. 17): hoy mezcla las claves HMAC con la de cifrado AES. *Debe decir:*
  - «…En S.I.G.T.E. se usan seis claves independientes por propósito: sesión (`JWT_SECRET`), QR (`QR_SECRET`), cifrado (`DATA_ENCRYPTION_KEY`, AES), índice ciego (`BLIND_INDEX_KEY`, que también seudonimiza la IP en los eventos de seguridad), auditoría (`AUDIT_HMAC_KEY`) y cookie anónima del limitador (`ANON_COOKIE_KEY`).»
  - «Al arrancar, el servidor verifica que todas existan, tengan al menos 32 bytes y sean distintas entre sí (`assertKeys`, [src/lib/keys.ts](../src/lib/keys.ts)). La clave de cifrado lleva un identificador de versión que permite rotarla sin perder los datos cifrados con la anterior.»
- **Agregar una viñeta sobre contraseñas**, porque hoy el marco teórico no dice cómo se guardan: «**Almacenamiento de contraseñas:** hash bcrypt con factor de costo 10 ([src/lib/auth.ts](../src/lib/auth.ts)). La contraseña nunca se guarda ni se registra en claro.»

### 4.5 §2.2.4 Marco normativo legal (p. 18)

- El marco legal del trabajo es solo la Ley N.° 21.719, que reforma la Ley N.° 19.628. No se agregan otras leyes; en particular, la Ley N.° 21.663 queda fuera del marco (ver M-15).
- Agregar a la viñeta de la Ley N.° 21.719 la frase del término «dato sensible» (sección 2.3 de este documento).
- Agregar los **derechos de los titulares**: «La ley reconoce derechos de acceso, rectificación, supresión, oposición y portabilidad. En esta versión, el titular puede consultar y editar sus datos en su cuenta personal; la supresión y la portabilidad se gestionan por la administración y quedan fuera del alcance técnico.»
  - Antes de afirmarlo, hay que confirmar qué permite hoy `/cuenta` y ajustar la frase.

### 4.6 §2.2.5 Tecnologías y superficie de exposición (p. 18–19)

- **Gestión de sesiones** (p. 19). *Dice:* «…transportados en una cookie con prefijo __Host-, HttpOnly, Secure y SameSite=Lax.» *Debe decir:* «…transportados en una cookie HttpOnly, Secure y SameSite=Lax, con prefijo `__Host-` en producción (el prefijo exige HTTPS y por eso no se usa en desarrollo local).»
- **Agregar un bullet** «**Nodos LPR:** dispositivos de la organización autenticados con clave propia, con heartbeat cada 2 s; sin heartbeat por más de 5 s el dispositivo se considera fuera de línea y la PWA del guardia conmuta a QR o credencial ([src/lib/lpr.ts](../src/lib/lpr.ts)).»

### 4.7 §2.3.1 Autenticación dinámica (p. 19)

- **Viñeta JWT.** Agregar al final: «El QR se liga al vehículo (`sub`), a la organización (`org`) y a la cuenta que lo emitió (`uid`); un QR de otra organización se rechaza.»

### 4.8 §2.3.3 y §2.3.4 (p. 20)

- **Minimización** (p. 20). *Dice:* «…la patente y la descripción del vehículo (marca, modelo, color y bloque)…». *Debe decir:* «…la patente, la descripción del vehículo (marca, modelo y color), el bloque asignado y una referencia opaca del vehículo…». El bloque no forma parte de la descripción del vehículo.
- **Append-only** (p. 20). *Dice:* «…sobre las infracciones impiden modificar los campos probatorios (vehículo, guardia, tipo, descripción, fecha), dejando mutable únicamente el estado de resolución.» *Debe decir:* «…sobre las infracciones impiden modificar los campos probatorios (organización, vehículo, conductor, guardia, tipo, descripción, evidencia y fecha), dejando mutables solo el estado y los datos de resolución (quién resolvió, cuándo y con qué resolución). Los triggers también impiden `TRUNCATE` sobre las cuatro tablas.»
  - Fundamento: [prisma/migrations/20261114020000_cadena_auditoria/migration.sql](../prisma/migrations/20261114020000_cadena_auditoria/migration.sql).

### 4.9 §2.3.5 y §2.3.6 (p. 21)

- **Limitación de tasa** (p. 21). *Dice:* «…que tras 2 fallos consecutivos exige un desafío interactivo; cuenta, cuyo contador de fallos por identidad exige el desafío desde cualquier sesión a partir del 2° fallo…». *Debe decir:* «…que tras 2 fallos en una ventana de 15 minutos exige un desafío interactivo; cuenta, cuyo contador exige el desafío desde cualquier sesión a partir del 2.° fallo en 15 minutos (un inicio de sesión exitoso reinicia ambos contadores)…».
  - Agregar el umbral global con sus cifras, como en RT-07: «30 fallos en 60 s en toda la plataforma activan el desafío para todos durante 10 minutos.»
  - Fundamento: [src/lib/rate-limit.ts](../src/lib/rate-limit.ts).
- **SAST** (p. 21). *Dice:* «…con reglas específicas (Semgrep, conjuntos OWASP Top 10 y TypeScript).» *Debe decir:* «…con reglas específicas (Semgrep con los conjuntos `p/typescript`, `p/owasp-top-ten` y `p/secrets`), y la detección de secretos en el historial con gitleaks.»
- **SCA.** Agregar: «…mediante `pnpm audit --audit-level high` en cada integración y Dependabot para proponer actualizaciones.»

### 4.10 §2.4 Modelo de amenazas (p. 21–24)

- **§2.4.1, fronteras de confianza** (p. 22): agregar dos fronteras.
  - «• **Frontera de dispositivos LPR:** el nodo de caseta es un cliente no humano que registra accesos sin guardia; se autentica con clave de dispositivo y tiene cuota propia.»
  - «• **Frontera de servicios de terceros:** Cloudflare Turnstile (verificación del desafío, sin enviar la IP), Resend (correo) y Vercel Cron (invoca la depuración con `CRON_SECRET`). Ninguno recibe patentes ni RUT.»
- **§2.4.2, Spoofing** (p. 22): agregar «…o presenta una credencial institucional copiada (identificador estático).»
- **§2.4.2, Elevation of Privilege** (p. 23, M-26). *Dice:* «…invocar rutas de API reservadas a fiscalizadores, administradores para anular sanciones o registrar accesos arbitrarios o un administrador de una organización intenta operar sobre recursos de otra…». *Debe decir:* «…invocar rutas de API reservadas a guardias o administradores para anular infracciones o registrar accesos arbitrarios, o que un administrador de una organización opere sobre recursos de otra (BOLA horizontal).»
- **Tabla 4** (p. 23, M-18): agregar filas para que la tabla cubra todo lo descrito en el texto.

  | Categoría STRIDE | Componente / flujo | Vector de amenaza | Consecuencia |
  |---|---|---|---|
  | Spoofing | Limitador de tasa | Falsificar o descartar la cookie de sesión anónima para reiniciar la cuota o eludir el desafío. | Fuerza bruta sobre contraseñas sin desafío. |
  | Spoofing | Credencial institucional | Presentar un identificador de credencial copiado. | Ingreso con la identidad de otro miembro. |
  | Tampering | Registro de acceso por QR | Enviar `vehicleId` en lugar del token para saltarse la verificación y el consumo del `jti`. | Accesos sin QR válido, repetibles. |
  | Elevation of Privilege | Aislamiento entre organizaciones | Usar identificadores de otra organización en rutas o cuerpos. | Lectura o modificación de datos ajenos (BOLA horizontal). |
  | Repudiation | Nodo LPR | Desconocer un acceso registrado sin guardia. | Accesos sin actor humano identificable. Se mitiga sellando el dispositivo y la captura en la cadena. |
  | Denial of Service | Endpoints públicos de autenticación | Relleno de credenciales distribuido desde muchas sesiones. | Saturación y bloqueo práctico del inicio de sesión. |

- **§2.4.3, criterios de criticidad** (p. 24, M-17). Agregar después de los criterios de impacto: «**Nivel de riesgo** (probabilidad × impacto, de 1 a 15): Crítico de 12 a 15, Alto de 8 a 11, Medio de 4 a 7 y Bajo de 1 a 3.» Con esa escala, la Tabla 8 queda consistente: 3 × 5 = 15 es Crítico, 2 × 5 = 10 y 2 × 4 = 8 son Alto, y 2 × 3 = 6 es Medio.
  - Agregar: «Tras aplicar los controles se recalcula la probabilidad (riesgo residual) y se informa en el capítulo 5.»

---

## 5. Capítulo 3: Requerimientos de seguridad y alcance técnico

### 5.1 §3.1 Activos (p. 25–26, M-21)

- **Datos de carácter personal** (p. 25). *Dice:* «Conjunto de datos que incluye RUT, nombres completos, tipo de usuario (estudiante o funcionario), rol en la organización y credenciales de acceso.» *Debe decir:* «Conjunto de datos que incluye RUT (cifrado), nombre completo, correo, hash de la contraseña (bcrypt), tipo de usuario (estudiante o funcionario), cargo, departamento, carrera, rol en la organización e identificador de credencial institucional.»
  - Fundamento: campos de `User` y `Membership`.
- **Agregar activos de información:**
  - «• **Notificaciones:** mensajes al conductor y a la administración; llevan la patente y el correo enmascarados. Se depuran al año.»
  - «• **Invitaciones y solicitudes de ingreso:** correo del invitado, hash del token de invitación y estado de la solicitud.»
  - «• **Tokens de restablecimiento de contraseña:** se guardan como hash y se depuran al vencer o al usarse.»
  - «• **Eventos de seguridad (`SecurityEvent`):** tipo, severidad, referencia de sesión y referencia HMAC de la IP. Se depuran al año.»
  - «• **Cadena de auditoría (`SecurityAuditLog`):** eslabones sellados con HMAC. No se depura (RT-05).»
- **Secretos criptográficos** (p. 25). *Dice:* «Variables de entorno que gestionan claves de sesión, clave de firma de códigos QR, claves de cifrado, índice ciego para búsqueda en base de datos y claves de auditoría.» *Debe decir:* «Variables de entorno con las seis claves por propósito (§2.2.3), el secreto del cron (`CRON_SECRET`), la clave secreta de Turnstile, la clave de API de Resend y las dos credenciales de base de datos: `sigte_app` para la aplicación y la del propietario, solo para migraciones.»
- **Procesos operativos** (p. 25): agregar:
  - «• **Alta de cuenta, ingreso a organizaciones y recuperación de contraseña:** flujos públicos con desafío Turnstile.»
  - «• **Depuración diaria y verificación de la cadena:** tareas de gobernanza ejecutadas por el cron y por el SUPER_ADMIN.»
- **«Consulta y Despliegue de Aforos»** (p. 25). *Dice:* «…sin exponer identificadores individuales.» *Debe decir:* «…sin exponer identificadores individuales a los conductores. El guardia ve la lista de vehículos dentro del estacionamiento con la patente y el nombre minimizado, para mover vehículos y registrar salidas.»
  - Fundamento: `/guard/occupancy` usa `GuardVerdict`.
- **Sistemas e infraestructura** (p. 26): agregar «• **Vercel** (hospedaje serverless y Cron) y **GitHub Actions** (CI con las compuertas de seguridad).»

### 5.2 Tabla 5, requerimientos técnicos (p. 26–31)

- **RT-01** (p. 26–27): el texto es correcto. Precisar en la verificación: «…422 con código `QR_INVALID` o `QR_EXPIRED`…». Agregar: «La consulta previa (`GET /api/access/lookup`) verifica el token y reporta si ya fue usado, pero no lo consume.»
- **RT-02** (p. 27): agregar al control «Identificadores de ruta no UUID se rechazan con 400 antes de consultar la base.» Agregar a la verificación: «…y con sesiones de otra organización sobre recursos ajenos (403 o 404).»
- **RT-03** (p. 27, M-26). *Dice:* «…a una upla de veredicto…». *Debe decir:* «…a una tupla de veredicto…».
  - Agregar al control: «La misma tupla se usa en la consulta, la búsqueda, la ocupación y el historial del guardia; la respuesta de LPR también lleva la patente completa.»
- **RT-04** (p. 28).
  - Control. *Dice:* «…implementando seudonimización mediante identificadores opacos (UUID v4) para conductores, personal de guardia y administradores, desacoplando sus datos personales civiles de los registros de auditoría…». *Debe decir:* «…implementando identificadores opacos (UUID v4) en todas las tablas, que impiden enumerar registros, y seudonimización de patente y RUT mediante cifrado…» (M-16).
  - Verificación. *Dice:* «Extracción de un dump de la tabla de accesos y tránsito para verificar la ausencia de patentes y RUTs en texto claro…». *Debe decir:* «Extracción de un volcado de las tablas `Vehicle`, `User`, `Notification`, `AuditLog` y `AccessLog` para verificar que no hay patentes ni RUT en texto claro (en notificaciones y bitácora solo enmascarados), y pruebas de búsqueda exacta por índice ciego.»
    - Motivo: `AccessLog` nunca tuvo la patente; la patente vive en `Vehicle` y el RUT en `User`.
- **RT-05** (p. 28–29, M-08).
  - Precisar «3 años: …infracciones cerradas…» como «infracciones resueltas o desestimadas, 3 años después de su resolución».
  - Agregar «Al vencer: nonces de QR (1 día después de vencer), contadores del limitador (1 día sin actividad)…» para que el criterio sea verificable.
  - **Decisión pendiente** (sección 6, D-1): o se agregan las invitaciones vencidas y las solicitudes rechazadas a la depuración, o se declaran como retención no cubierta en §5.4.
- **RT-06** (p. 29–30): agregar «…y prohíben `TRUNCATE`». El resto coincide con el código.
- **RT-07** (p. 30): agregar «…(2) contador de fallos por cuenta (ventana de 15 minutos)…» y «…el desafío se exige desde el 2.° fallo…». Las cuotas y el umbral global ya coinciden con [src/lib/rate-limit.ts](../src/lib/rate-limit.ts).
- **RT-08** (p. 31, M-09). *Dice:* «HTTPS con TLS ≥ 1.2 (1.3 preferente), HSTS con preload, CSP con nonce…». *Debe decir:* «…HSTS de 2 años con `includeSubDomains` y `preload` (la inscripción en la lista de precarga se hace aparte, en hstspreload.org), CSP con nonce por petición (en modo de solo reporte hasta activar `CSP_ENFORCE=true` en producción)…».
  - Agregar a la verificación: «…revisión de las cabeceras con ZAP baseline y verificación de que la CSP está en modo de aplicación.»
- **RT-09** (p. 31): agregar a la verificación «…y la configuración de la protección de la rama `main` con los checks obligatorios (captura de GitHub).»

### 5.3 Tabla 6, requerimientos de calidad (p. 31–35)

- **RQ-01** (p. 32): agregar «La carga usa 50 sesiones de guardia simultáneas a 1 req/s cada una, porque la cuota por sesión es de 60/min (RT-07); una sola sesión a 50 req/s se limitaría a sí misma.» Así se explica el diseño de `qa-tests/k6/access.js` (50 VU con `sleep(1)`).
- **RQ-02:** sin cambios.
- **RQ-03** (p. 32–33): precisar el método. *Debe decir:* «Prueba automática de lista permitida de campos sobre todas las respuestas del guardia (`guard-allowlist.test.ts`). ZAP baseline, sobre un entorno de previsualización, revisa cabeceras y exposición pasiva, no el contenido de la tupla.»
- **RQ-04** (p. 33, M-07).
  - Método. *Dice:* «…verificando el disparo inmediato de una alerta de pérdida de integridad forense.» *Debe decir:* «…ejecutando la verificación de la cadena (`POST /api/platform/audit/verify`, SUPER_ADMIN), que debe informar la secuencia exacta de la ruptura y las filas alteradas o faltantes, y dejar el resultado sellado como eslabón `CHAIN_VERIFIED`.»
  - Requisito. *Dice:* «…cualquier alteración histórica interna sea detectada inmediatamente.» *Debe decir:* «…sea detectada en la siguiente verificación.»
  - Alternativa: implementar D-2 (sección 6) y conservar la palabra «alerta».
- **RQ-05:** sin cambios. Coincide con [src/integration/qr.int.test.ts](../src/integration/qr.int.test.ts).
- **RQ-06** (p. 34, M-20). *Dice:* «Suite de integración que enumera todos los endpoints y los invoca con cada rol (USER, GUARD, ADMIN y SUPER_ADMIN) y con sesiones de otra organización, ejecutando matrices de permisos cruzados.» *Debe decir:* «Prueba automática de matriz RBAC (`rbac-matrix.test.ts`, 140 casos) que recorre todos los Route Handlers y verifica que cada rol no autorizado reciba 401 o 403, y pruebas por ruta que intentan acceder a recursos de otra organización (404 o 403).»
- **RQ-07** (p. 33, M-19): texto dañado. *Debe decir:* «Cobertura ≥ 95 % de los eventos de seguridad definidos:
  - fallos de autenticación;
  - desafío exigido, fallido y superado;
  - cuota excedida y activación del umbral global;
  - QR inválido, vencido y reutilizado;
  - denegaciones RBAC y entre organizaciones;
  - clave LPR inválida y dispositivo fuera de línea o de vuelta;
  - consulta de datos personales completos (`PII_VIEW`).

  Cada evento contiene marca de tiempo ISO 8601, tipo y severidad, referencia HMAC de la IP (solo con fines forenses, nunca para limitar la tasa), referencia seudonimizada de la sesión y del actor, y detalle sin datos personales en texto claro.»
  - Fundamento: `SecurityEventType` en [prisma/schema.prisma](../prisma/schema.prisma).
- **RQ-08** (p. 34): cambiar «QR/cédula» por «QR o credencial» (M-10). La métrica «disponibilidad ≥ 95 % en horario operacional» no tiene método de medición. Agregar uno, por ejemplo «registro de la proporción de minutos con al menos un método de validación disponible durante la prueba de 2 horas», o quitar la métrica y dejar solo la conmutación en ≤ 5 s.
- **RQ-09:** sin cambios.
- **RQ-10** (p. 35): agregar las notificaciones y los tokens a la lista de retención para que coincida con RT-05, y la decisión D-1.

### 5.4 Criterios de aceptación (p. 35–36 y p. 37, M-22)

- Las tres compuertas después de la Tabla 6 y las tres de §3.4.1 dicen casi lo mismo. Hay que dejar una sola versión, en §3.4.1, y reemplazar el bloque de p. 35–36 por: «Los criterios de aceptación se formalizan en §3.4.1.»
- Al fusionarlas:
  - p. 36. *Dice:* «…que las dependencias npm y el código…». *Debe decir:* «…que las dependencias (pnpm) y el código…».
  - p. 35. *Dice:* «…manteniendo una tasa de falsos positivos en 0% para conductores legítimos.» Agregar el método: «…verificada con QR válidos de un solo uso, que deben aceptarse en el 100 % de los casos (prueba de integración).»
  - p. 37, §3.4.1. *Dice:* «…y peticiones sin cabeceras de autorización válidas.» *Debe decir:* «…y peticiones sin sesión válida (cookie) o sin clave de dispositivo LPR válida (`X-LPR-API-Key`).» La sesión viaja en una cookie, no en la cabecera `Authorization`.

### 5.5 Tabla 7, criterios de evaluación (p. 36–37)

- **Fila NIST CSF 2.0:** agregar Responder y Recuperar (M-14), o anotar «Responder y Recuperar: parciales; ver §2.2.1».
- **Fila «Marco Normativo Chileno: Ley N° 21.719»** (p. 37, M-15). *Dice:* «…y mitigación preventiva de incidentes de seguridad que deban ser notificados a la Agencia de Protección de Datos Personales o al CSIRT Nacional.» *Debe decir:* «…y mitigación preventiva de incidentes de seguridad que deban ser notificados a la Agencia de Protección de Datos Personales.»

### 5.6 Tabla 8, nivel de riesgo (p. 37–38)

- Agregar una nota con la escala de §2.4.3 (M-17).
- Agregar dos columnas: «Probabilidad residual» y «Riesgo residual». Se completan en el capítulo 5 con la evidencia. Ejemplo para la primera fila: credenciales y tokens con probabilidad residual Baja (1) × Crítico (5) = 5, riesgo Medio, porque queda la credencial estática y el QR prestado sin cotejo.
- Cambiar «Bitácoras de Acceso y Multas» por «Bitácoras de Acceso e Infracciones» (sección 2.2).

### 5.7 Tabla 9, matriz integral (p. 38–42)

- **Fila «Base de Datos y Perfiles de Movilidad»** (p. 40). *Dice:* «…y validación de consultas ciegas en laboratorio por debajo de 15 ms.» La meta de 15 ms no aparece en ningún RQ. Hay que incorporarla a RQ-01 como submétrica o declararla como hipótesis, igual que los 5 ms de los nonces en la Tabla 10.
- **Fila «Funciones Administrativas»** (p. 41). *Dice:* «…comprobación de respuesta sistemática HTTP 403 (Forbidden).» *Debe decir:* «…HTTP 401 (sin sesión o sesión revocada) o 403 (rol no autorizado), según RQ-06.»
- **Fila «Credenciales de dispositivos LPR y secretos criptográficos»:** coincide con el código (`withLprDevice`, `assertKeys`, rotación por ADMIN). Agregar a la evidencia «…y evento `LPR_KEY_INVALID` de severidad alta.»
- **Agregar tres filas** (M-12, M-18):

  | Activo | Amenaza | Vulnerabilidad | Nivel | Control | Evidencia |
  |---|---|---|---|---|---|
  | Datos de todas las organizaciones | Elevation of Privilege e Information Disclosure (BOLA horizontal) | Filtros por organización tomados de parámetros del cliente. | Alto | `organizationId` derivado de la sesión verificada en cada consulta; UUID opacos; 404 ante recursos ajenos. | Pruebas por ruta con sesiones de otra organización (`ORG_B`). |
  | Credencial institucional | Spoofing (identificador copiado) | Identificador estático, guardado en claro, sin factor criptográfico. | Medio | Función opcional por plan; búsqueda exacta; el guardia ve el nombre minimizado, la patente y la descripción del vehículo para cotejar; el uso queda en la cadena. | Riesgo residual declarado en §5.4. Opcional: guardar el identificador como índice ciego (sección 6, D-4). |
  | Cuentas, invitaciones y solicitudes | Spoofing e Information Disclosure | Alta de cuentas automatizada; correos en invitaciones; tokens de invitación. | Medio | Turnstile y cuota AUTH; token de invitación guardado como hash; correos enmascarados en avisos y bitácora; `withAccount` con evento `SESSION_REVOKED`. | Pruebas de `auth/account`, `account/invitations` y `account/memberships`. |

### 5.8 Tabla 10, alternativas técnicas (p. 42–45)

- **Fila «Autenticación Multimodal (Códigos QR)»** (p. 42, M-11). *Dice:* «HMAC/JWT permite incluir metadatos contextuales (identificador, rol, nonce y TTL) firmados criptográficamente.» *Debe decir:* «…metadatos contextuales (vehículo, organización, emisor, `jti` y expiración, junto con `iss`, `aud` y `typ`) autenticados con HMAC.» El token no incluye el rol.
- **Fila «Desafío anti-automatización»** (p. 43). *Dice:* «…(inicio de sesión, registro, alta de cuenta u organización, y recuperación de contraseña)…». *Debe decir:* «…y solicitud y restablecimiento de contraseña…».
- **Fila «Protección de Datos en Reposo»** (p. 44): agregar dos alternativas evaluadas.
  - «Cifrado en la base de datos (`pgcrypto`)»: se descarta porque la clave viajaría en las consultas y quedaría en registros y planes de ejecución de la base.
  - «Solo cifrado de volumen del proveedor»: no protege ante un volcado con credenciales válidas.
  - Esto justifica cifrar en la aplicación.
- **Fila «Validación de Seguridad en Código (CI/CD)»** (p. 44–45): la elección debe nombrar las herramientas. *Debe decir:* «Pipeline DevSecOps automatizado: Semgrep (SAST), `pnpm audit --audit-level high` (SCA), gitleaks (secretos) y Dependabot, como checks obligatorios para fusionar a `main`.»
- **Agregar dos filas** que hoy faltan y que el capítulo 4 sí implementa:

  | Componente | Alternativas | Criterios | Elección |
  |---|---|---|---|
  | Gestión de sesión | JWT sin estado; sesiones en base de datos; JWT con revalidación en cada petición. | El JWT sin estado no permite revocar un rol al instante; las sesiones en base de datos agregan una tabla y una consulta. La revalidación usa la consulta de membresía que ya se hace para el aislamiento por organización. | JWT HS256 en cookie con revalidación de membresía y rol en cada petición: revocación inmediata sin almacén de sesiones. |
  | Autenticación de nodos LPR | Clave de API en texto claro; clave de API con hash; mTLS; JWT de dispositivo. | mTLS exige una PKI y no se puede terminar en la plataforma serverless; el JWT de dispositivo requiere una clave compartida o la emisión de tokens. La clave en claro queda expuesta ante un volcado. | Clave de 256 bits por dispositivo, guardada como hash, buscada por prefijo y comparada en tiempo constante, con rotación y revocación auditadas. |

---

## 6. Decisiones pendientes (el texto y el código no coinciden)

En cada caso hay dos salidas: **A**, ajustar el texto, que no toca el código y es la recomendada por defecto; o **B**, ajustar el código para que el texto actual sea cierto.

| ID | Tema | A: ajustar el texto | B: ajustar el código |
|---|---|---|---|
| D-1 | Retención de invitaciones y solicitudes (M-08) | Quitar «credenciales efímeras vencidas» de §1.2.2 y declarar en §5.4 que las invitaciones vencidas y las solicitudes rechazadas se conservan hasta su eliminación manual. | **Recomendada.** Agregar a [src/lib/retention.ts](../src/lib/retention.ts) las invitaciones vencidas o aceptadas y las membresías `REJECTED` con más de 1 año, con su prueba. Es un cambio pequeño y cumple lo que el texto ya promete. |
| D-2 | Alerta de integridad (M-07) | Redactar RQ-04 como verificación bajo demanda (sección 5.3). | Ejecutar `runIntegrityCheck` dentro del cron diario y, si falla, crear un evento de severidad crítica y un aviso al SUPER_ADMIN. |
| D-3 | Foto de la infracción (M-03) | Quitar «captura fotográfica directa» de §1.1.3. | Implementar la subida de la evidencia (almacenamiento, tipo y tamaño validados, acceso solo ADMIN). Es una función nueva de producto y queda fuera del marco del PDF. |
| D-4 | Credencial institucional en claro (M-12) | Declarar el riesgo residual (filas nuevas de la Tabla 9 y §5.4). | Guardar `credentialId` como índice ciego, igual que la patente. Requiere una migración y un script como `encrypt-pii`. |
| D-5 | CSP en modo de aplicación (M-09) | Redactar RT-08 con el modo de solo reporte (sección 5.2). | Activar `CSP_ENFORCE=true` en producción tras revisar los informes de violaciones. Es configuración, no código. |

---

## 7. Detectado de paso en el capítulo 4

Fuera del alcance pedido, pero inconsistente con la decisión del 15 de noviembre (patente completa en caseta). Los detalles están en [ajuste_ciberseguridad.md](ajuste_ciberseguridad.md).

- **p. 48, Tabla 11:** la tupla de caseta todavía dice `patenteEnmascarada`. Debe decir `patente`.
- **p. 50–51, Tabla 12:** las respuestas de `/api/access/lookup` y `/api/access/lpr` todavía dicen `patenteEnmascarada: string`. Debe decir `patente: string`.
- **p. 62, §4.4.3:** dice que la caseta muestra la patente «enmascarada». Debe decir «completa».
- **p. 56, Código 5:** el título sigue siendo «Seudonimización de identidades civiles». Según `ajuste_ciberseguridad.md`, debe ser «Minimización y enmascaramiento…», y `maskPlate` se usa en avisos y bitácora, no en caseta.

---

## 8. Lista de verificación final

**Capítulo 1**
- [ ] Rehacer la Figura 1 (M-01).
- [ ] Quitar «personas de confianza» (M-02), «captura fotográfica» (M-03 o D-3) y «Server Actions» (M-04).
- [ ] Reemplazar «georreferenciadas» (8 apariciones, §2.1) y «multas», «citaciones» y «boletas» (§2.2).
- [ ] Unificar la lista de endpoints con Turnstile en §1.1.3, §2.3.5, RT-07 y la Tabla 10.
- [ ] Corregir las erratas de M-26 y redactar el resumen.

**Capítulo 2**
- [ ] Quitar «extremo a extremo» y «neutralizar la clonación» (M-06).
- [ ] Agregar API3, API8, Responder y Recuperar (M-13, M-14).
- [ ] Agregar la nota sobre «dato sensible» (M-25).
- [ ] Reescribir la seudonimización (M-16).
- [ ] Agregar la escala de riesgo (M-17) y las filas de la Tabla 4 (M-18).

**Capítulo 3**
- [ ] Borrar «o al CSIRT Nacional» de la Tabla 7 (M-15).
- [ ] Completar los activos (M-21).
- [ ] Corregir RT-04 (verificación), RT-05 (D-1), RT-08 (CSP, D-5), RQ-04 (D-2), RQ-06 (M-20) y RQ-07 (M-19).
- [ ] Fusionar los criterios de aceptación (M-22).
- [ ] Agregar las filas de las tablas 9 y 10.

**Evidencias que el texto ahora exige**
- [ ] Captura de la protección de rama `main` (M-23).
- [ ] Captura de las variables de Preview en Vercel (M-23).
- [ ] Informe de ZAP baseline (RQ-03, RT-08).
- [ ] Resultado de SSL Labs (RT-08).
- [ ] Ejecución de k6 con 50 sesiones (RQ-01).
