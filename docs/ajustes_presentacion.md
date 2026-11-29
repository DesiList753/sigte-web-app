# Traducción y Simplificación de Textos — `docs/presentacion_base.pdf`

> **Objetivo:** Adaptar **cada cuadro de texto y tabla** de las 11 láminas de `docs/presentacion_base.pdf` a un lenguaje **claro y comprensible para público no técnico**, pero **conservando el rigor técnico y los nombres clave de la especialidad** (sin abrumar con nombres de archivos, funciones internas ni sintaxis de código).
> **Cómo usar este archivo:** Cada bloque corresponde 1 a 1 con un cuadro de texto o tabla de tu presentación para copiar y pegar directo. También se corrigieron erratas de formato detectadas en el PDF (como `$\ge 95\%$` y signos `≤` faltantes en la Slide 3, o el «Antes/ahora» invertido en el punto 10 de la Slide 7).

---

## Slide 1 — Portada

**Título:** *(mantener igual)*
> Especialista en ciberseguridad

**Etiqueta de nombre:** *(mantener igual)*
> Ismael Galindo

**Cuadro de descripción:**
> En S.I.G.T.E., soy el responsable de diseñar, implementar y validar las medidas de **ciberseguridad y protección de datos personales**, resguardando la identidad de los usuarios y la integridad de los registros de acceso.

---

## Slide 2 — Contexto general

**Título:** *(mantener igual)*
> Contexto general

**Cuadro central azul:**
> S.I.G.T.E. centraliza datos personales sensibles al perfilamiento —como **RUT, patentes, identidades y horarios de acceso**— ahora distribuidos en **múltiples organizaciones**.
>
> Para operar de forma segura y cumplir la **Ley N.° 21.719**, es indispensable un marco integral de ciberseguridad que proteja la privacidad, evite suplantaciones y asegure la integridad de los registros.

---

## Slide 3 — Requisitos técnicos y de calidad

> **Erratas corregidas en esta lámina:** faltaba el símbolo `≤` en `RQ-01` (`P95200ms`), `RQ-02` (`2s`) y `RQ-08` (`5s`), y aparecía código LaTeX sin renderizar (`$\ge 95\%$`) en `RQ-07` y `RQ-08`.

### Tabla izquierda — Requisitos Técnicos (`RT-01` a `RT-09`)

| ID | Requerimiento | Control Técnico Clave | Riesgo Mitigado |
|---|---|---|---|
| **RT-01** | Códigos QR temporales y de un solo uso | Token firmado (JWT) válido por ≤ 5 min con identificador único que se invalida al primer uso. | Suplantación y reutilización de capturas de QR (*replay*). |
| **RT-02** | Permisos por rol y por sede (RBAC) | Control de permisos en el servidor para cada acción, validando usuario activo y sede en base de datos. | Escalada de privilegios y acceso a datos de otra sede. |
| **RT-03** | Minimización de datos en portería | Vista enfocada del guardia: muestra solo si está autorizado, nombre abreviado (`Nombre I.`) y datos del vehículo. | Fuga de datos personales y perfilamiento en caseta. |
| **RT-04** | Protección de datos en reposo | Identificadores opacos (UUID), cifrado **AES-256-GCM** de patentes/RUT y búsqueda exacta por índice ciego. | Robo o filtración masiva de identidades ante brechas en BD. |
| **RT-05** | Limpieza automática por antigüedad | Tarea diaria automatizada que elimina accesos e infracciones cerradas a los 3 años, eventos al año y tokens vencidos. | Retención indefinida de historiales (Ley N.° 21.719). |
| **RT-06** | Registros imborrables y verificables | Bitácora encadenada con sello criptográfico (HMAC), clave externa y reglas en BD que bloquean edición o borrado. | Alteración o eliminación maliciosa de accesos e infracciones. |
| **RT-07** | Protección contra abusos y robots | Límite de intentos en 4 capas sin usar la IP, verificación humana (**Cloudflare Turnstile**) y validación estricta de datos. | Fuerza bruta, ataques automatizados y saturación del servicio. |
| **RT-08** | Cifrado en tránsito y navegador | Conexión cifrada **HTTPS (TLS 1.3)**, cabeceras de seguridad (HSTS, CSP dinámica) y cifrado de almacenamiento. | Espionaje de tráfico en red y robo de sesiones. |
| **RT-09** | Controles automáticos de código (CI/CD) | Escaneo obligatorio de seguridad (SAST), librerías vulnerables (SCA) y secretos antes de publicar cambios. | Publicación de fallas críticas o contraseñas expuestas. |

### Tabla derecha — Requisitos de Calidad (`RQ-01` a `RQ-10`)

| ID | Dimensión | Criterio / Meta Verificable | Método de Validación |
|---|---|---|---|
| **RQ-01** | Velocidad del servidor | Tiempo de respuesta interno **P95 ≤ 200 ms** bajo carga simultánea (`20` sesiones reales / estrés `50 req/s`). | Prueba de carga con **k6** midiendo tiempo real de servidor. |
| **RQ-02** | Tiempo en portería | Ciclo completo desde la lectura hasta el veredicto en pantalla **≤ 2 s**. | Cronometraje en navegador sobre **30 lecturas** reales. |
| **RQ-03** | Privacidad en caseta | **0 %** de exposición de RUT, correo, credencial, carrera o infracciones al guardia. | Pruebas automáticas de campos permitidos + escaneo **OWASP ZAP**. |
| **RQ-04** | Integridad de registros | **100 %** de detección ante alteraciones o borrados de registros históricos. | Simulación de sabotaje en PostgreSQL y verificación de cadena. |
| **RQ-05** | Bloqueo de QR repetido | **100 %** de bloqueo a QR ya usados, vencidos o manipulados. | Prueba con **20 envíos simultáneos** del mismo QR. |
| **RQ-06** | Control de acceso | **100 %** de rechazo ante accesos sin permiso o entre sedes distintas. | Matriz automática de **140 casos** + pruebas entre sedes. |
| **RQ-07** | Registro de incidentes | Cobertura **≥ 95 %** de eventos de seguridad sin guardar datos personales legibles. | Revisión de registros de seguridad frente a batería de eventos. |
| **RQ-08** | Respaldo ante caída LPR | Continuidad del control de acceso y cambio a QR/credencial en **≤ 5 s** si cae la cámara. | Simulación de desconexión de cámara y medición de cambio. |
| **RQ-09** | Seguridad en CI/CD | **0** vulnerabilidades críticas/altas y **0** contraseñas en el código. | Escaneo automático con inyección de fallas de prueba. |
| **RQ-10** | Cumplimiento normativo | **100 %** de alineación con minimización, cifrado y retención (Ley N.° 21.719). | Auditoría de la base de datos y prueba de limpieza automática. |

---

## Slide 4 — Evolución de la implementación

**Título:** *(mantener igual)*
> Evolución de la implementación

**Tabla comparativa:**

| Dimensión | Implementación previa | Implementación actual |
|---|---|---|
| **Protección contra abusos** | Contadores en memoria y CAPTCHA matemático simple (fácil de evadir). | Control en **4 capas en PostgreSQL sin usar IP** y **Cloudflare Turnstile** (exige verificación humana sin bloquear cuentas). |
| **Control de permisos (RBAC)** | Validado solo en el filtro inicial de páginas. | Validado **en cada operación del servidor**, reconfirmando rol, cuenta activa y sede contra la base de datos. |
| **Vista de caseta (Guardia)** | Patente parcialmente oculta. | **Patente completa** + marca, modelo y color para cotejo visual; ocultamiento mantenido en avisos y bitácoras. |
| **Cifrado en reposo** | Cifrado básico sin vínculo al registro y búsqueda global. | Cifrado autenticado **AES-256-GCM** ligado a cada registro e **índice ciego separado por organización**. |
| **Auditoría y retención** | Rutas por sede y borrado en cascada (se perdía el historial). | Auditoría global con **borrado lógico**, limpieza automática diaria, permisos restringidos y **reglas anti-edición en BD**. |
| **Pruebas y seguridad CI/CD** | 84 pruebas básicas y script manual. | **599 pruebas unitarias + 22 de integración en PostgreSQL real** + escaneo automático (**Semgrep, pnpm audit y gitleaks**). |

---

## Slide 5 — Controles: Identidad, QR Anti-Replay y RBAC

**Título:** *(mantener igual)*
> Controles: Identidad, QR Anti-Replay y RBAC

**Cuadro 1:**
> **QR temporal y firmado:** cada código QR es un token criptográfico (**JWT HS256**) válido por máximo **5 minutos**, vinculado exclusivamente a un vehículo, una sede y quien lo emitió.

**Cuadro 2:**
> **Bloqueo de reutilización (*Anti-Replay*):** al registrar el acceso, el identificador único del QR se marca como consumido en la misma transacción. Cualquier reintento (como una captura de pantalla) se rechaza al instante y, tras **5 intentos en 5 minutos**, alerta automáticamente a administración.

**Cuadro 3:**
> **Sesiones seguras:** la sesión viaja en cookies protegidas (`__Host-`, solo legibles por el servidor sobre HTTPS), con duración acotada de **12 horas** para guardias/administradores y **7 días** para conductores.

**Cuadro 4:**
> **Permisos verificados en el servidor (RBAC):** cada operación revalida en base de datos el rol, la vigencia del usuario y su organización (evitando evasión de filtros web como `CVE-2025-29927`), y rechaza identificadores mal formados antes de consultar datos.

---

## Slide 6 — Controles: Privacidad por Diseño y Ciclo de Vida

**Título:** *(mantener igual)*
> Controles: Privacidad por Diseño y Ciclo de Vida

**Cuadro 5:**
> **Minimización en portería (*Focus Mode*):** la pantalla del guardia recibe solo lo necesario para abrir el acceso: veredicto (`Permitido/Denegado`), nombre abreviado (`Juan G.`), patente y descripción del vehículo. **0 % de exposición** de RUT, correo, credencial, carrera o infracciones.

**Cuadro 6:**
> **Cifrado de datos con búsqueda rápida:** patentes y RUT se guardan cifrados (**AES-256-GCM**) con claves fuera de la base de datos. Un **índice ciego por organización** permite buscar coincidencias exactas sin descifrar toda la tabla.

**Cuadro 7:**
> **Identificadores no predecibles:** todos los registros usan códigos únicos aleatorios (**UUID v4**), impidiendo adivinar o recorrer secuencialmente datos de otros usuarios (mitiga OWASP API1).

**Cuadro 8:**
> **Limpieza automática programada (tarea diaria autenticada):**
> - **3 años:** bitácoras de acceso, infracciones cerradas, historial administrativo y registros archivados.
> - **1 año:** eventos de seguridad y notificaciones.
> - **Al vencer:** códigos QR ya usados, contadores de intentos y enlaces de recuperación.

---

## Slide 7 — Controles: Integridad Forense, Rate Limit y LPR

> **Corrección aplicada en el punto 10:** se corrigió la redacción «Antes… ahora…» por la lista clara de las 4 capas reales del limitador.

**Título:** *(mantener igual)*
> Controles: Integridad Forense, Rate Limit y LPR

**Cuadro 9:**
> **Bitácora inmutable y encadenada:** cada acceso o infracción se sella matemáticamente (**HMAC-SHA256**) usando el sello del evento anterior y una clave externa. Reglas en PostgreSQL, borrado lógico y un usuario de BD con permisos mínimos impiden editar o borrar evidencia.

**Cuadro 10:**
> **Protección contra abusos en 4 capas sin usar la IP (apto para Wi-Fi/NAT universitario):**
> - **Por sesión firmada:** exige verificación humana (**Turnstile**) tras 2 intentos fallidos.
> - **Por cuenta (entre sesiones):** exige **Turnstile** al 2.° fallo desde cualquier dispositivo, **sin bloquear la cuenta**.
> - **Umbral global adaptativo:** activa verificación general si superan **30 fallos en 60 segundos**.
> - **Cuotas por minuto:** límites separados para login (`10`), QR (`10`), caseta (`60`) y cámaras LPR (`120`).

**Cuadro 11:**
> **Cámaras LPR seguras y con respaldo automático:** cada cámara se autentica con una clave propia de 256 bits (guardada como hash) y exige confianza de lectura **≥ 85 %**. Si deja de emitir señal por **3,5 s**, la caseta cambia automáticamente a QR o credencial en **≤ 4,5 s**.

---

## Slide 8 — Controles: Hardening HTTP/TLS y DevSecOps

**Título:** *(mantener igual)*
> Controles: Hardening HTTP/TLS y DevSecOps

**Cuadro 12:**
> **Gestión estricta de secretos:** el sistema utiliza **6 claves criptográficas independientes** (sesión, QR, cifrado, índice ciego, auditoría y cookie anónima). Al iniciar en producción, verifica que existan, sean distintas y que la base de datos exija conexión cifrada (`TLS`).

**Cuadro 13:**
> **Comunicaciones y navegador endurecidos:** tráfico cifrado con **TLS 1.3**, redirección automática a HTTPS, **HSTS** por 2 años, bloqueo de incrustación (`X-Frame-Options: DENY`), control de cámara (`Permissions-Policy`) y política **CSP con token único por visita**.

**Cuadro 14:**
> **Compuertas automáticas en GitHub Actions (obligatorias antes de publicar):**
> - **Calidad e integración:** chequeo de tipos, estilo, **599 pruebas unitarias** y **22 pruebas reales en PostgreSQL**.
> - **Seguridad continua:** análisis de código (**Semgrep**), revisión de librerías vulnerables (**pnpm audit**), búsqueda de secretos (**gitleaks**), protección de rama `main` y alertas **Dependabot**.

---

## Slide 9 — Evaluación: seguridad y rendimiento

**Título:** *(mantener igual)*
> Evaluación: seguridad y rendimiento

**Tarjeta izquierda — Cumplimiento funcional de seguridad:**
- **Privacidad y Minimización (`RQ-03`, `RQ-10`):** **0 %** de datos personales filtrados en caseta (escaneo **OWASP ZAP**: `0` fallos críticos / `61` controles aprobados); **0** patentes ni RUT legibles en BD; limpieza automática verificada.
- **Integridad y Anti-Replay (`RQ-04`, `RQ-05`):** **`1 130 / 1 130`** registros encadenados válidos y **100 %** de detección ante sabotaje simulado; en **20 envíos simultáneos** del mismo QR pasó exactamente **1** y se bloquearon **19**.
- **Permisos, Auditoría, LPR y CI (`RQ-06`..`RQ-09`):** **100 %** de accesos indebidos y entre sedes bloqueados (`140` matriz + `20` en vivo); **100 % (`15/15`)** de eventos de seguridad cubiertos sin PII; respaldo LPR en **≤ 4,5 s**; **0** hallazgos en código/secretos y **26 → 0** fallas críticas/altas en librerías base.

**Tarjeta derecha — Rendimiento operativo y confirmación de hipótesis:**
- **Servidor bajo carga real (`k6`, 20 sesiones simultáneas, `520` peticiones):** tiempo interno **P95 = 82,9 ms** (`0,00 %` errores), muy por debajo de la meta de **≤ 200 ms**.
- **Ciclo completo en pantalla del guardia (`Playwright`, 30 lecturas reales):** **P95 = 358 ms** (máximo `366 ms`), más de **5 veces más rápido** que el límite de **2 segundos** en portería.
- **Confirmación de hipótesis criptográficas (PostgreSQL 16):** búsqueda por índice ciego en **1,99 ms** (meta `≤ 15 ms`) y registro anti-replay en **1,64 ms** (meta `≤ 5 ms`).

---

## Slide 10 — Hallazgos detectados y correcciones

**Título:** *(mantener igual)*
> Hallazgos detectados y correcciones

**Tarjeta izquierda — Vulnerabilidades corregidas:**
- **Librerías vulnerables:** se remediaron **26 fallas críticas/altas** iniciales hasta llegar a **0**; además, el escaneo automático detectó proactivamente una falla reciente en una herramienta interna de Prisma (`effect`), probando la vigilancia continua.
- **Cifrado endurecido:** tras alerta del analizador estático (**Semgrep**), se fijó la etiqueta de autenticación GCM completa (16 bytes) para evitar falsificaciones.
- **Validación estricta de QR:** se corrigió la posible clave vacía y se obligó al servidor a validar y consumir el token QR al registrar cada acceso.

**Tarjeta derecha — Errores de funcionamiento y calibración resueltos:**
- **Conservación de evidencia:** se reemplazó el borrado en cascada por **borrado lógico** con restricciones en BD y margen de reloj de `1 h` para la limpieza diaria.
- **Trazabilidad completa (`RQ-07`):** la cobertura subió de `93,3 %` a **100 % (`15/15`)** al auditar consultas administrativas de datos personales y exceso de cuota LPR.
- **Tiempo de respaldo LPR y prueba de carga:** se ajustó la detección de cámara caída de `7 s` a **≤ 4,5 s**, y se corrigió la persistencia de sesión en el script de carga `k6`.

**Tarjeta inferior — Saneamiento de configuración:**
- Se eliminaron pruebas heredadas simuladas (que siempre arrojaban «aprobado» sin probar el sistema real), se integró el token de **CSP** al cambio de tema visual (**0 bloqueos** en navegador) y se identificó la cabecera `X-Powered-By` para suprimirla en el cierre.

---

## Slide 11 — Conclusión

> **Nota sobre «Pendientes»:** en la versión base pusiste *«Ejecutar pruebas de pentesting…»*; recuerda que en tu informe (`§1.2.6`) el *pentesting ofensivo externo* está declarado **fuera del alcance**. Aquí te dejo el punto redactado para mantener tu idea (pruebas de validación ofensiva acotada / cierre) **sin contradecir el alcance de tu tesina**.

**Título:** *(mantener igual)*
> Conclusión

**Lista central (3 bullets):**
- **Riesgos residuales aceptados:** eliminación de los últimos registros de la cadena por un superusuario de BD (al no existir copia externa diaria), clonación física de patentes ante cámaras LPR (mitigada por cotejo visual), uso opcional de credencial estática y préstamo voluntario de QR vigente.
- **Limitaciones del alcance:** validación realizada con datos sintéticos en entornos de prueba aislados (sin hardware físico de cámaras/barreras ni monitoreo SOC 24/7); invitaciones vencidas y solicitudes rechazadas quedan fuera de la limpieza automática.
- **Pendientes para el cierre:** desplegar los ajustes finales (activar modo estricto de **CSP** y ocultar `X-Powered-By`), actualizar el Capítulo 4 del informe, consolidar resultados/anexos y dejar pruebas ofensivas avanzadas (*pentesting*) propuestas como trabajo futuro.
