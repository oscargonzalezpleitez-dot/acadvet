# AcadVet USAM — Contexto completo del proyecto
> Documento de traspaso para otro asistente/IA que vaya a seguir programando esta app.
> Generado el 2026-12-09. Refleja el estado real del código a esa fecha (los documentos
> `TASKS.md`/`PLAN.md`/`SPEC.md` de la raíz quedaron desactualizados — ver sección 7).

---

## 1. Qué es, para quién y por qué

**AcadVet USAM** es una herramienta de gestión académica para **un solo profesor**
(Óscar González) en la **Facultad de Medicina Veterinaria de la USAM** (El Salvador).
No es un LMS ni un portal institucional: es "la navaja suiza digital del docente" para
una materia con varios grupos de alumnos — notas, asistencia, exámenes, reportes de
laboratorio, cuestionarios en línea, avisos — con exportación de documentos oficiales
(PDF/Word/Excel) generada en el navegador.

- **Desarrollador:** Óscar González (profesor, no programador de tiempo completo),
  trabaja solo, sin equipo. Todo el trabajo se hace con Claude Code.
- **Usuarios de la app:**
  - **Docente/Admin** — panel completo (`app.html`), entra con PIN.
  - **Visitante EPS** — mismo panel pero con permisos reducidos (rol `eps`, ver
    `js/app.js` → `isEPS()`); se usa para estudiantes de servicio social que ayudan
    con tareas administrativas.
  - **Alumnos** — nunca entran al panel. Interactúan solo con páginas públicas
    independientes (portales) sin PIN: registran asistencia QR, suben tareas,
    presentan cuestionarios, entregan reportes de laboratorio, ven su perfil/notas.
- **Idioma de trabajo:** español siempre (instrucción fija del usuario).
- Existe un **"Sistema QR" histórico separado** que ya no es un proyecto aparte: el
  módulo QR fue integrado dentro de AcadVet (ver sección 5.4). Ignorar cualquier
  referencia a que son dos repos distintos — son parte de una sola app ahora.

---

## 2. Stack y tecnologías

| Capa | Tecnología | Notas |
|---|---|---|
| Frontend | HTML + CSS + **JavaScript vanilla**, módulos ES nativos (`<script type="module">`) | Sin React/Vue/Angular, sin bundler, sin build step — decisión explícita en `CONSTITUTION.md` |
| Base de datos | **Firebase Realtime Database** | No Firestore. Todo el modelo de datos vive en `database.rules.json` |
| Autenticación | **Firebase Auth** (sesiones persistentes) + PIN propio hasheado (SHA-256) para el panel docente | Ver `js/auth.js`. Los portales de alumnos usan `signInAnonymously` o cuentas por email (Mi Perfil) |
| Hosting | **Doble hosting**: GitHub Pages **y** Firebase Hosting (ver sección 7.2) | |
| Backend serverless | **Firebase Cloud Functions** (Node 22, plan **Blaze**) | Notificaciones push, envío de correo, verificación de código de acceso |
| Notificaciones | **Firebase Cloud Messaging (FCM)** vía Service Worker (`sw.js`) | Ver sección 5.9 |
| Exportación PDF | **jsPDF** (+ `jspdf-autotable`), cargado por CDN dinámicamente | |
| Exportación Word | **docx.js** (`docx@8.5.0`), por CDN | |
| Exportación Excel | **ExcelJS** / **SheetJS**, por CDN | |
| Lectura de QR | librería de detección de QR vía cámara (`js/qr-detect.js`) | |
| OMR (hojas de burbujas) | Visión por computadora en el navegador (`js/omr-core.js`) para calificar exámenes escaneados | |
| IA | Integración para calificar parciales con IA (`js/parciales-ia.js`, Cloud Function `ai-grading.js`) | |
| PWA | `manifest.json` (docente) y `manifest-student.json` (alumnos), `sw.js` | Instalable en celular; relevante para push en iPhone (requiere agregar a pantalla de inicio) |

Todas las librerías de terceros se cargan por **CDN**, no hay `npm install` para el
frontend. El único `package.json` real del proyecto está en `functions/` (Cloud
Functions), con `firebase-admin`, `firebase-functions`, `nodemailer`.

---

## 3. Estructura de archivos

```
asistencia 2.0/
├── index.html              # Login por PIN (entrada al panel docente/EPS)
├── app.html                # Shell del panel principal (sidebar + router + vistas)
├── js/
│   ├── app.js               # Entry point del panel: guard de sesión, rutas, sidebar
│   ├── router.js             # Hash router minimalista (patrones '/', '/materia/:id', etc.)
│   ├── auth.js               # Login por PIN (hash SHA-256) + Firebase Auth
│   ├── db.js                 # Capa de datos — TODAS las funciones CRUD contra RTDB (~100 funciones)
│   ├── firebase-config.js    # Config del proyecto Firebase (apiKey, VAPID_KEY, etc.)
│   ├── ui.js                 # Helpers de UI compartidos
│   ├── registro.js           # Lógica del portal público de registro de asistencia QR
│   ├── qr-session.js          # Lógica de sesión QR del lado docente (generar/rotar token)
│   ├── qr-detect.js           # Wrapper de lectura de QR por cámara
│   ├── asistencia-grupo2.js / asistencia-grupo3.js  # Reglas de calendario fijo/excepciones por grupo (Bacteriología Área 2/3)
│   ├── push.js / broadcast.js # Suscripción FCM y envío de avisos manuales
│   ├── mi-perfil.js           # Portal del alumno "Mi Perfil" (cuenta propia por email)
│   ├── tareas-portal.js       # Portal de entrega de tareas del alumno
│   ├── inscripcion-portal.js  # Portal de autoinscripción de alumnos nuevos
│   ├── reminders.js            # Avisos/recordatorios (lado docente, lógica compartida)
│   ├── lab-reports.js / lab-reports-admin.js / lab-report-export.js
│   │                           # Reporte de laboratorio por FOTO (distinto del formulario de texto)
│   ├── calculator.js           # Calculadora auxiliar de laboratorio
│   ├── calificar-grupo.js / exposicion-rubrica.js / exposiciones-export.js / exposiciones-grupos.js
│   │                           # Calificación de exposiciones por grupo con rúbrica
│   ├── grupos-trabajo.js       # Sorteo/gestión de grupos de trabajo
│   ├── competencies.js         # Autoevaluación de competencias del alumno
│   ├── reference-tables.js     # Tablas de referencia (valores de laboratorio)
│   ├── image-gallery.js        # Galería de microscopía
│   ├── practice-quiz.js        # Quiz de práctica (no calificado, distinto de cuestionarios.js)
│   ├── examen-corto-masivo.js  # Carga masiva de notas de examen corto
│   ├── omr-core.js / omr-template.js / parciales-omr.js / parciales-omr-ui.js
│   │                           # Calificación de parciales por hoja de burbujas (OMR)
│   ├── parciales-ia.js / parciales-ia-ui.js  # Calificación de parciales con IA
│   ├── informe-semanal-export.js / informe-semanal-email.js  # Informes semanales por grupo
│   ├── proyector.js / proyector-grupos.js    # Lógica de las vistas de proyector de aula
│   ├── quiz-exits.js / quiz-recovery.js      # Recuperación de sesión de cuestionario interrumpida
│   ├── snow-effect.js          # Decoración visual de temporada (tema navideño)
│   ├── register-sw.js          # Registro del Service Worker
│   ├── export/                 # (vacío, placeholder .gitkeep)
│   └── views/                   # Vistas del PANEL docente (renderizadas dentro de app.html vía router)
│       ├── dashboard.js          # Cards de materias activas
│       ├── materias.js           # CRUD de materias
│       ├── alumnos.js             # Lista de alumnos por materia
│       ├── expediente.js          # ★ Vista más grande (104 KB) — expediente individual completo:
│       │                            tabs de Asistencias, Exámenes cortos, Parciales, Exposiciones,
│       │                            Observaciones, resumen/nota final, exportación PDF/Word/Excel
│       ├── archivo.js             # Materias archivadas
│       ├── solicitudes.js         # Aprobar/rechazar solicitudes de autoinscripción
│       ├── cuestionarios.js       # Vista docente de cuestionarios (crear/listar/resultados)
│       ├── lab-report-templates.js # Vista docente de plantillas de reporte de laboratorio (texto)
│       ├── informe-semanal.js    # Vista docente de informes semanales por grupo
│       └── reminders.js           # Vista docente de Avisos
├── css/
│   ├── main.css          # Tokens de diseño (paleta violeta-cyan-coral), reset, tipografía
│   ├── components.css    # Cards, badges, botones, modales, tablas (componentes reutilizables)
│   ├── views.css         # Estilos específicos de cada vista (63 KB — el archivo más grande)
│   ├── identity.css       # Estilos de las páginas de identidad/login de alumnos
│   └── tema-navidad.css   # Skin de temporada (decorativo, opcional)
├── functions/              # Cloud Functions (Node 22, plan Blaze)
│   ├── index.js             # Registro de exports (ver sección 5.9)
│   ├── package.json
│   └── src/
│       ├── accessCode.js     # Verificación de código de acceso (callable)
│       ├── admin.js
│       ├── ai-grading.js     # Backend de calificación de parciales con IA
│       ├── alumnos.js
│       ├── broadcast.js      # sendBroadcast — envío manual de push a todos
│       ├── email.js
│       ├── push.js           # Helpers de envío FCM
│       ├── sendInformeEmail.js  # Envío de informe semanal por correo (Outlook) — PENDIENTE, ver 6
│       └── triggers/          # Cloud Functions por evento de la RTDB
│           ├── onTareaAsignada.js
│           ├── onParcialWritten.js
│           ├── onReminderCreated.js
│           ├── onParcialRevisionWritten.js
│           ├── onLabReportSubmissionCreated.js
│           └── onQRAsistenteCreated.js
├── database.rules.json     # Reglas + ESQUEMA de la Realtime Database (ver sección 4)
├── firebase.json           # Config de hosting/functions/database rules de Firebase
├── manifest.json / manifest-student.json   # PWA del docente / del alumno
└── (CONSTITUTION.md, README.md, SPEC.md, PLAN.md, TASKS.md, DEPLOY.md,
     SETUP_FIREBASE_AUTH.md, FORMATO_PARCIALES_IA.md)  # Docs históricos — ver sección 7
```

### 3.1 Páginas públicas independientes (portales de alumnos, sin PIN)

Cada una es un HTML autocontenido (su propio `<script type="module">`), accesible por
URL directa o por link/QR que el docente comparte — **no pasan por `app.html` ni por
el router del panel**:

| Página | Para qué |
|---|---|
| `registro.html` | Alumno registra su asistencia escaneando el QR que proyecta el docente |
| `qr.html` | Portal QR de estudiantes (variante/entrada alternativa al flujo de registro) |
| `proyector.html` | Vista de pantalla completa para proyectar el QR de asistencia en el aula |
| `proyector-grupos.html` | Proyección de los grupos de trabajo sorteados |
| `inscripcion.html` | Autoinscripción de un alumno nuevo a una materia (crea `solicitudes_registro`) |
| `mi-perfil.html` | Cuenta persistente del alumno (login propio por email @usam.edu.sv) — ve sus notas, activa notificaciones push |
| `tareas.html` | Entrega de tareas asignadas por el docente |
| `cuestionario.html` | Examen/cuestionario en línea con timer y anticopia (`?q={firebaseKey}`) |
| `lab-report.html` | Reporte de laboratorio **de texto** que el alumno llena en línea o descarga en blanco/lleno (`?t={firebaseKey}`) |
| `lab-reports-capture.html` | Reporte de laboratorio **por foto** (captura con GPS + watermark) — módulo distinto al anterior |
| `lab-reports-admin.html` | Panel del docente para revisar reportes de laboratorio por foto |
| `admin-mobile.html` | Variante mobile del panel de administración de reportes |
| `calculator.html` | Calculadora auxiliar de laboratorio para el alumno |
| `calificar-grupo.html` | Calificación de exposición grupal con rúbrica |
| `competencies.html` | Autoevaluación de competencias del alumno |
| `practice-quiz.html` | Quiz de práctica no calificado |
| `reference-tables.html` | Tablas de valores de referencia de laboratorio |
| `image-gallery.html` | Galería de imágenes de microscopía |
| `reminders.html` | Vista pública de evaluaciones/avisos (lado alumno) |
| `student.html` | Portal general del alumno (hub) |
| `parciales-ia.html`, `parciales-omr.html`, `parciales-hoja-burbujas.html`, `omr-test.html` | Flujo de calificación de parciales: generar hoja de burbujas, escanearla (OMR) o calificar con IA |

---

## 4. Modelo de datos (Firebase Realtime Database)

Nodos de primer nivel en `database.rules.json` (el esquema vive **ahí**, no en
Firestore ni en un ORM):

```
config                         # Config global (PIN hash, etc.) — .read:false
login_lockout                  # Bloqueo anti-fuerza-bruta del login por PIN
materias                       # Materias/cursos del docente
alumnos                        # Expediente de cada alumno (inscripciones, notas, asistencias…)
alumno_observaciones           # Observaciones de texto por alumno
alumno_lookup                  # Índice público {carnet → alumnoId} para portales sin login (Mi Perfil, etc.)
qr_sessions                    # Sesiones de asistencia QR (token, rotación, asistentes)
grupos_sorteos                 # Sorteos de grupos de trabajo
solicitudes_idx                # Índice de solicitudes de autoinscripción
solicitudes_registro           # Solicitudes de autoinscripción pendientes de aprobar
cuestionarios                  # Cuestionarios creados por el docente
cuestionarios_correctas        # Respuestas correctas (separadas por reglas, el alumno no las puede leer)
cuestionarios_enviados         # Marca de quién ya entregó
cuestionarios_sesiones         # Sesión activa de un alumno rindiendo el cuestionario (recuperación)
cuestionarios_recibos          # Comprobante de entrega
cuestionarios_resultados        # Resultados calificados
informes_semanales             # Informes semanales por grupo de clase
lab_report_templates           # Plantillas de reporte de laboratorio (texto)
lab_report_submissions         # Entregas de reporte de laboratorio (texto)
lab_reports                    # Reportes de laboratorio por FOTO
lab_images                     # Imágenes asociadas a reportes por foto
reminders                      # Avisos/recordatorios del docente
presencia_alumnos              # Estado de conexión en tiempo real (quién está "en línea")
parciales_claves               # Claves de respuesta de parciales (OMR/IA)
parciales_borrador             # Borrador de calificación de parciales
parciales_rubricas             # Rúbricas de calificación
parciales_revision             # Revisión/reclamo de nota de parcial por el alumno
student_competencies           # Autoevaluación de competencias
```

**Decisión de identidad clave:** el proyecto **nunca usa `auth.uid`** en ninguna regla
de seguridad. La única cuenta persistente de Firebase Auth es la de **Mi Perfil**, y
se vincula por **email**, no por uid (`auth.token.email == data.val()` en las reglas).
El resto de portales usan `signInAnonymously` solo para poder leer/escribir según las
reglas, sin identidad real.

---

## 5. Cómo funciona cada módulo

### 5.1 Login y panel docente
`index.html` pide un PIN (4-6 dígitos) → se hashea SHA-256 en el navegador → se compara
contra Firebase Auth (login real, no solo contra un hash en RTDB — ver sección 7.4 por
qué cambió esto). El PIN determina el **rol** (`admin` o `eps`), no una pestaña elegida
por el usuario. La sesión se guarda en `sessionStorage` (`acadvet_auth`) y se verifica
con `onAuthStateChanged` en `js/app.js` antes de montar el router.

### 5.2 Panel principal (`app.html` + router)
SPA con hash router (`js/router.js`, patrones tipo `/materia/:id`). Rutas registradas en
`js/app.js`: `/` (dashboard), `/materias`, `/materia/:id` (lista de alumnos),
`/alumno/:id?materia=` (expediente), `/solicitudes`, `/archivo`, `/cuestionarios`,
`/reportes-laboratorio`, `/informes-semanales`, `/avisos`.

### 5.3 Expediente del alumno (`js/views/expediente.js`, el módulo más grande)
Tabs: Asistencias, Exámenes cortos (Área 1/2/3), Parciales (I/II/III), Exposiciones,
Observaciones, Resumen. Fórmula de nota final:
`Q1×15% + P1×15% + Q2×15% + P2×15% + Q3×20% + P3×20%` (Área 3 combina quizzes +
exposición). Badge de estado: Aprobado (≥6.0) / En riesgo (5.0–5.9) / Reprobado (<6.0).
Exporta el expediente individual a PDF (jsPDF), Word (docx.js) y Excel (ExcelJS), y
también exportación grupal en Excel desde la vista de alumnos.

### 5.4 Módulo QR de asistencia
Lado docente (`js/qr-session.js`, botón "Sesión QR" en la vista de alumnos por materia):
genera un token que rota automáticamente (1/2/3/5 min) y lo muestra como QR en
`proyector.html` (pantalla para el aula). Lado alumno (`registro.html` + `js/registro.js`):
escanea o entra manualmente, se identifica (nombre, carné, GPS), y si el token está
vigente se registra su asistencia. Reglas de calendario fijo/excepciones por grupo en
`js/asistencia-grupo2.js` / `asistencia-grupo3.js` (específico de la materia de
Bacteriología, Grupos 2 y 3). El emparejamiento carné→alumno ocurre del lado docente
(`syncAttendees` en `qr-session.js`), porque las reglas no dejan que un alumno anónimo
toque `alumnos` directamente.

### 5.5 Cuestionarios en línea
Flujo: el docente crea un cuestionario (`js/views/cuestionarios.js`, 3 tabs: Crear, Mis
cuestionarios, Resultados) → obtiene la URL `cuestionario.html?q={id}` → el alumno se
identifica (nombre, carné, email @usam.edu.sv, foto por webcam) → rinde con timer y
anticopia (detecta blur de ventana, cambio de pestaña, F12, clic derecho) → las
respuestas correctas viven congeladas (`Object.freeze`) antes de mostrarse → al
entregar, se califica en el cliente y se guarda en `cuestionarios_resultados` → el
docente ve resultados y exporta a Excel/PDF. Hay recuperación de sesión interrumpida
(`cuestionarios_sesiones`, `js/quiz-recovery.js`, `js/quiz-exits.js`).

### 5.6 Reportes de laboratorio — DOS módulos distintos, no confundir
1. **Por texto** (`lab-report.html` / `lab_report_templates` / `lab_report_submissions`):
   el docente define secciones (objetivos, materiales, procedimiento, resultados…), el
   alumno las llena en línea **o** descarga la plantilla en blanco / su reporte lleno en
   Word y PDF (`js/lab-report-export.js`, compartido entre docente y alumno). Sin
   calificación automática, el docente revisa el texto.
2. **Por foto** (`lab-reports-capture.html` / `lab_reports` / `lab_images`): captura con
   cámara + GPS + watermark de la práctica realizada; revisión en
   `lab-reports-admin.html` / `admin-mobile.html`.

### 5.7 Parciales (OMR + IA)
Flujo para corregir parciales en papel: se genera la hoja de burbujas
(`parciales-hoja-burbujas.html`), se escanea/fotografía y se detecta con visión por
computadora en el navegador (`js/omr-core.js`, `js/parciales-omr*.js`, pantalla
`parciales-omr.html`), o se califica con IA (`js/parciales-ia*.js` + Cloud Function
`ai-grading.js`, pantalla `parciales-ia.html`). Formato esperado documentado en
`FORMATO_PARCIALES_IA.md`. Resultados y claves en `parciales_claves`,
`parciales_borrador`, `parciales_rubricas`; el alumno puede pedir revisión
(`parciales_revision`), lo que dispara `onParcialRevisionWritten`.

### 5.8 Otros módulos de apoyo
- **Grupos de trabajo** (`js/grupos-trabajo.js`, `grupos_sorteos`): sortea alumnos en
  grupos, proyectable en `proyector-grupos.html`.
- **Exposiciones por grupo**: calificación con rúbrica (`calificar-grupo.html`,
  `js/exposicion-rubrica.js`, `js/exposiciones-*.js`).
- **Informes semanales por grupo de clase** (`js/views/informe-semanal.js`): genera y
  exporta reporte semanal; el envío por correo (`sendInformeSemanalEmail`) está
  implementado pero **desactivado** (ver sección 6).
- **Avisos/recordatorios** (`js/views/reminders.js` lado docente, `reminders.html` lado
  alumno): crear recordatorio ligado a una materia real (`materiaId`), dispara push.
- **Mi Perfil** (`mi-perfil.html` / `js/mi-perfil.js`): único portal con cuenta
  persistente de Firebase Auth por email; desde ahí el alumno activa notificaciones
  push y ve sus notas.
- **Solicitudes de autoinscripción** (`inscripcion.html` → `solicitudes_registro` →
  aprobación en `js/views/solicitudes.js` → crea el alumno real, con protección
  anti-duplicados, ver sección 7.5).
- Calculadora de laboratorio, tablas de referencia, galería de microscopía,
  autoevaluación de competencias, quiz de práctica: módulos de apoyo menores,
  cada uno con su HTML + JS propios, sin dependencias cruzadas complejas.

### 5.9 Notificaciones push (FCM + Cloud Functions)
Implementado 2026-08-10, proyecto Firebase `acadvet-usam` (plan Blaze). Un solo Service
Worker (`sw.js`) atiende tanto el cache de la PWA como FCM (dos SW no pueden compartir
el scope `/`). 4 disparadores: (1) tarea asignada, (2) recordatorio creado con materia,
(3) nota publicada, (4) botón manual "Enviar mensaje ahora" (`sendBroadcast`, callable).
El único lugar donde se vincula un push token a un alumno es `mi-perfil.js` (por email).
**Pendiente real:** falta generar la VAPID key real en Firebase Console y pegarla en
`js/firebase-config.js` (constante `VAPID_KEY`) — ver sección 6.

---

## 6. Qué está terminado y qué falta

**Terminado y en producción** (confirmado por código + memoria de sesiones previas):
todo lo descrito en la sección 5 — panel completo, expediente con exportaciones,
módulo QR, cuestionarios, los dos módulos de reportes de laboratorio, parciales OMR/IA,
grupos de trabajo, exposiciones con rúbrica, informes semanales (generación/exportación),
avisos, Mi Perfil, autoinscripción con solicitudes, notificaciones push (4 disparadores
y las Cloud Functions desplegadas).

**Pendiente / pasos manuales que faltan:**
1. **VAPID key real** — `js/firebase-config.js` puede tener aún el placeholder
   `'REEMPLAZAR_CON_TU_VAPID_KEY'`. Sin esto, "Activar notificaciones" en Mi Perfil
   falla al pedir el token. Generar en Firebase Console → Project Settings → Cloud
   Messaging → Web configuration → "Generate key pair". **Verificar el valor actual
   del archivo antes de asumir que ya se hizo.**
2. **Envío de informe semanal por correo** — `exports.sendInformeSemanalEmail` está
   **comentado** en `functions/index.js` porque bloquea el deploy completo de Functions
   hasta que existan los secretos `INFORME_EMAIL_USER` / `INFORME_EMAIL_PASS` (cuenta de
   Outlook del docente): `firebase functions:secrets:set <nombre> --project acadvet-usam`.
   Descomentar esa línea una vez estén configurados ambos secretos.
3. **PIN docente/EPS expuestos en el pasado** — se recuperaron de un hash en una sesión
   anterior y quedaron visibles en un chat; considerar rotarlos si no se ha hecho.
4. **`TASKS.md`/`PLAN.md`/`SPEC.md` desactualizados** — documentan solo hasta la Fase 5
   (23 tareas, módulo QR). Todo lo de cuestionarios, reportes de laboratorio, parciales
   OMR/IA, informes semanales, push, etc. se construyó después y **no está reflejado
   ahí**. No usar esos archivos como fuente de verdad del alcance actual — usar este
   documento y el código.
5. No hay una lista explícita de "próximas features" dejada por el usuario a la fecha
   de este documento — para saber qué sigue, preguntarle directamente a Óscar o revisar
   los commits más recientes (`git log`) y lo que pida en la conversación en curso.

**Archivos sueltos sin trackear en el repo** (no son parte del código, son outputs de
trabajo del usuario — Excel de asistencia, fotos, carpetas de "examenes cortos",
"reporte de laboratorio", etc.): existen en el directorio de trabajo pero están fuera
de git (`git status` los marca `??`). No limpiarlos ni commitearlos sin que el usuario
lo pida explícitamente.

---

## 7. Cómo correr y desplegar

### 7.1 Correr en local
No hay build ni dev server obligatorio: son archivos estáticos. Basta abrir con un
servidor estático simple (ej. extensión "Live Server" o `npx serve`) porque los módulos
ES (`type="module"`) no cargan vía `file://`. La config de Firebase (`firebase-config.js`)
ya apunta al proyecto real `acadvet-usam` — no hay un "modo local" con datos de prueba
separados; cualquier prueba en local lee/escribe contra la base real.

### 7.2 Doble hosting — regla operativa crítica
La app se sirve en **dos orígenes independientes**, cada uno con su propio despliegue:
- **GitHub Pages**: `https://oscargonzalezpleitez-dot.github.io/acadvet/` — se actualiza
  solo con `git push` a `main` (workflow `.github/workflows/deploy.yml`).
- **Firebase Hosting**: `https://acadvet-usam.web.app` / `https://acadvet-usam.firebaseapp.com`
  — **NO** se actualiza con `git push`; requiere `firebase deploy --only hosting` manual.
  `authDomain` de Firebase Auth apunta aquí.

**Cada vez que cambie código de front (HTML/JS/CSS), desplegar a los dos**:
```
git add <archivos relevantes>   # nunca -A/. a ciegas — hay archivos sueltos sin trackear
git commit -m "..."
git push origin main
firebase deploy --only hosting
```
Esto se hace **siempre, al final de cada tarea, sin pedir confirmación** — instrucción
explícita del usuario (no pedir permiso para el commit+push+deploy en este repo). Para
cambios en Cloud Functions: `firebase deploy --only functions` (o la función específica).
`firebase.json` ya pone `Cache-Control: no-cache` a `.js/.css/.html` en Firebase Hosting
(Pages usa `max-age=600` vía su propio comportamiento default).

### 7.3 Primera configuración (si hay que montar el proyecto desde cero)
Ver `README.md` (Firebase Realtime Database, reglas, credenciales en
`js/firebase-config.js`, hash SHA-256 del PIN) y `SETUP_FIREBASE_AUTH.md` /
`DEPLOY.md` para los pasos detallados. No es necesario repetir esto si el proyecto
Firebase `acadvet-usam` ya existe y está configurado (es el caso actual).

### 7.4 Gotcha histórico — login por PIN roto en Android
En julio 2026 el login fallaba **solo en Android** con "PIN incorrecto" aunque el PIN
fuera correcto: el input del PIN estaba oculto en 1×1 px, y los teclados Android
(Gboard) desordenaban los dígitos tecleados en un campo tan chico. Se arregló dándole
tamaño real al input (transparente, dentro de `.pin-dots`, `font-size:16px` para evitar
zoom móvil, sin reescribir `pinInput.value` en el handler de `input`).
**No volver a ocultar ese input con `width:1px`/`opacity:0`.** Regla de diagnóstico que
funcionó: cuando un bug solo ocurre en el teléfono físico (no reproducible en escritorio
ni por fetch), subir una página de debug que muestre en el teléfono mismo lo que el
campo realmente captura.

### 7.5 Otros gotchas de datos ya resueltos (dejar de raíz, no repetir el bug)
- **`deviceId`**: la huella por hardware/navegador (userAgent+pantalla+idioma+núcleos)
  colisionaba entre teléfonos del mismo modelo y bloqueaba alumnos sin razón. Ahora
  `getDeviceId()` usa `crypto.randomUUID()` persistido en `localStorage`. La opción
  "📱 Un dispositivo = un alumno" (`cfgDevice` en `qr-session.js`) sigue **desactivada
  por defecto**; el docente la activa manualmente por sesión si la necesita.
- **Doble tap al aprobar solicitud** creaba alumnos duplicados → `aprobarSolicitud()`
  en `js/db.js` ahora usa `runTransaction` como reclamo atómico sobre el estado de la
  solicitud antes de crear nada.
- **Mismatch de email en Mi Perfil**: si el email con el que el alumno crea su cuenta no
  coincide exactamente (incluida mayúsc/minúsc) con `alumnos/{id}/email` puesto por el
  docente, la cuenta de Firebase Auth queda huérfana. `mi-perfil.js` ahora hace una
  lectura de prueba tras crear la cuenta y, si falla, borra la cuenta a medio crear y
  muestra un error claro en vez de dejarla rota en silencio.
- **Carné duplicado**: puede haber dos nodos `alumnos/` para el mismo carné si hubo un
  doble submit histórico. Si un alumno reporta perfil vacío o imposible de cargar,
  comparar `alumno_lookup/{carnet}.alumnoId` contra todos los nodos `alumnos` con ese
  carné — el huérfano puede tener el historial real que hay que fusionar a mano.

### 7.6 Workflow de trabajo esperado por el usuario
- Responder siempre en español.
- No pedir confirmación para `git commit` + `git push` + `firebase deploy --only hosting`
  al terminar una tarea — hacerlo en secuencia automáticamente.
- `git add` selectivo (nunca `-A`/`.`), porque el directorio de trabajo tiene muchos
  archivos sueltos sin trackear que no son parte del código (Excel, fotos, etc.).
- Diseño: paleta violeta-cyan-coral, estilo "gaming/tech" vibrante y bold (tokens en
  `css/main.css` y `CONSTITUTION.md`), desktop-first pero mobile-friendly.

---

## 8. Puntos de partida sugeridos para quien continúe

- Para tocar el expediente/notas: `js/views/expediente.js` + `js/db.js`.
- Para tocar el módulo QR: `js/qr-session.js`, `js/registro.js`, `registro.html`,
  `proyector.html`.
- Para cuestionarios: `js/views/cuestionarios.js`, `cuestionario.html`, `js/db.js`
  (sección `cuestionarios*`).
- Para reportes de laboratorio de texto: `js/views/lab-report-templates.js`,
  `lab-report.html`, `js/lab-report-export.js`.
- Para push/notificaciones: `js/push.js`, `js/mi-perfil.js`,
  `functions/src/triggers/*`, y primero verificar si `VAPID_KEY` ya tiene el valor real.
- Para desplegar cualquier cambio: seguir siempre la secuencia de la sección 7.2.
- Antes de asumir el alcance del proyecto por `TASKS.md`/`PLAN.md`/`SPEC.md`: esos
  documentos están desactualizados (ver sección 6, punto 4) — confiar en el código y en
  lo que indique el usuario en la conversación.
