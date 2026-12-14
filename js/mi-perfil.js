// =============================================================================
// AcadVet USAM — Mi Perfil (portal del alumno, solo lectura)
// El alumno crea una cuenta con correo + contraseña (Firebase Auth) para ver
// su propio expediente. Nunca puede escribir notas, asistencias ni parciales
// — las reglas de Firebase (database.rules.json) solo conceden lectura de su
// propio registro, nunca escritura. Las observaciones del docente NO son
// visibles acá (viven en un nodo aparte, solo lectura del docente).
// =============================================================================

import { getDatabase, ref, get, set }
  from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  sendEmailVerification,
  signInAnonymously,
  onAuthStateChanged,
  signOut,
  deleteUser,
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import { app, auth } from './firebase-config.js';
import { activarPushParaAlumno, canUsePush, isIOS, isStandalone } from './push.js';
import { marcarAlumnoConectado, marcarAlumnoDesconectado } from './db.js';
import { MATERIA_GRUPO3_BACTERIO_ID, calcAsistPctGrupo3 } from './asistencia-grupo3.js';
import { MATERIA_GRUPO2_BACTERIO_ID, calcAsistPctGrupo2Area2, calcAsistPctGrupo2Area3 } from './asistencia-grupo2.js';

const db = getDatabase(app);
const CACHE_KEY = 'acadvet_mi_perfil';
let _presenceUnsub = null;

// --- Referencias DOM ---
const loadingOverlay = document.getElementById('loadingOverlay');
const loadingText    = document.getElementById('loadingText');
const authCard       = document.getElementById('authCard');
const profileView    = document.getElementById('profileView');
const tabLogin        = document.getElementById('tabLogin');
const tabSignup       = document.getElementById('tabSignup');
const formLogin        = document.getElementById('formLogin');
const formSignup        = document.getElementById('formSignup');
const authError       = document.getElementById('authError');
const authSuccess     = document.getElementById('authSuccess');
const btnForgotPassword = document.getElementById('btnForgotPassword');
const formForgotPanel   = document.getElementById('formForgotPanel');
const formForgot        = document.getElementById('formForgot');
const btnBackToLogin    = document.getElementById('btnBackToLogin');
const btnLogout       = document.getElementById('btnLogout');
const signupConfirm   = document.getElementById('signupConfirm');
const confirmNombre   = document.getElementById('confirmNombre');
const btnConfirmYes   = document.getElementById('btnConfirmYes');
const btnConfirmNo    = document.getElementById('btnConfirmNo');
const btnActivarPush  = document.getElementById('btnActivarPush');
const pushStatusText  = document.getElementById('pushStatusText');

let _booting = true;
let _pendingSignup   = null; // { alumnoId, carnet, email, pass }
let _currentAlumnoId = null;

// ---------------------------------------------------------------------------
// Tabs
// ---------------------------------------------------------------------------
tabLogin.addEventListener('click', () => switchTab('login'));
tabSignup.addEventListener('click', () => switchTab('signup'));

function switchTab(which) {
  const isLogin = which === 'login';
  tabLogin.classList.toggle('active', isLogin);
  tabSignup.classList.toggle('active', !isLogin);
  formLogin.classList.toggle('hidden', !isLogin);
  formSignup.classList.toggle('hidden', isLogin);
  btnForgotPassword.classList.toggle('hidden', !isLogin);
  formForgotPanel.classList.add('hidden');
  signupConfirm.classList.add('hidden');
  _pendingSignup = null;
  clearError();
  clearSuccess();
}

function showError(msg) {
  clearSuccess();
  authError.textContent = msg;
  authError.classList.remove('hidden');
}
function clearError() {
  authError.textContent = '';
  authError.classList.add('hidden');
}

function showSuccess(msg) {
  clearError();
  authSuccess.textContent = msg;
  authSuccess.classList.remove('hidden');
}
function clearSuccess() {
  authSuccess.textContent = '';
  authSuccess.classList.add('hidden');
}

function setLoading(msg) {
  if (!msg) { loadingOverlay.classList.add('hidden'); return; }
  loadingText.textContent = msg;
  loadingOverlay.classList.remove('hidden');
}

// alumno_lookup ya no es de lectura pública (antes cualquiera podía listar
// todos los carnés y nombres sin autenticarse); como el alumno todavía no
// tiene sesión de correo/contraseña en este punto, necesita al menos una
// sesión anónima para poder leerlo.
async function ensureLookupAuth() {
  if (!auth.currentUser) { try { await signInAnonymously(auth); } catch (_) {} }
}

function sanitizeKey(s) {
  return String(s ?? '').toLowerCase().trim().replace(/[.#$\[\]\/\s]/g, '_');
}

function saveCache(alumnoId, carnet) {
  try { localStorage.setItem(CACHE_KEY, JSON.stringify({ alumnoId, carnet })); } catch (_) {}
}
function readCache() {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null'); } catch (_) { return null; }
}
function clearCache() {
  try { localStorage.removeItem(CACHE_KEY); } catch (_) {}
}

// ---------------------------------------------------------------------------
// Crear cuenta
// ---------------------------------------------------------------------------
formSignup.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearError();

  const carnet   = document.getElementById('suCarnet').value.trim();
  const email    = document.getElementById('suEmail').value.trim();
  const pass     = document.getElementById('suPass').value;
  const passConf = document.getElementById('suPassConfirm').value;

  if (!carnet || !email || !pass) return showError('Completá todos los campos.');
  if (pass.length < 6)            return showError('La contraseña debe tener al menos 6 caracteres.');
  if (pass !== passConf)          return showError('Las contraseñas no coinciden.');

  setLoading('Buscando tu carné…');
  try {
    await ensureLookupAuth();
    const lookupSnap = await get(ref(db, `alumno_lookup/${sanitizeKey(carnet)}`));
    if (!lookupSnap.exists()) {
      throw new Error('CARNET_NO_ENCONTRADO');
    }
    const { alumnoId, nombre } = lookupSnap.val();

    _pendingSignup = { alumnoId, carnet, email, pass };
    confirmNombre.textContent = nombre;
    formSignup.classList.add('hidden');
    signupConfirm.classList.remove('hidden');
  } catch (err) {
    handleAuthError(err);
  } finally {
    setLoading(null);
  }
});

btnConfirmNo.addEventListener('click', () => {
  _pendingSignup = null;
  signupConfirm.classList.add('hidden');
  formSignup.classList.remove('hidden');
});

btnConfirmYes.addEventListener('click', async () => {
  if (!_pendingSignup) return;
  const { carnet, email, pass } = _pendingSignup;

  setLoading('Creando tu cuenta…');
  try {
    await createUserWithEmailAndPassword(auth, email, pass);

    // No vinculamos el correo al expediente todavía. Como la cuenta se crea
    // sola con cualquier correo (sin verificarlo), alguien podría teclear el
    // correo real de OTRO alumno (uno que su docente aún no haya registrado)
    // y quedarse con el acceso a sus notas. Por eso las reglas de Firebase
    // ahora exigen auth.token.email_verified == true para esa escritura:
    // primero mandamos el enlace de verificación y recién cuando el alumno
    // vuelva a iniciar sesión (ya verificado) intentamos el vínculo — ver
    // el handler de formLogin más abajo.
    await sendEmailVerification(auth.currentUser);
    await signOut(auth);

    _pendingSignup = null;
    signupConfirm.classList.add('hidden');
    formSignup.classList.remove('hidden');
    formSignup.reset();
    switchTab('login');
    showSuccess(`Te enviamos un enlace de verificación a ${email}. Abrilo desde tu correo (revisá spam si no aparece) y después iniciá sesión acá con ese correo y tu contraseña.`);
  } catch (err) {
    signupConfirm.classList.add('hidden');
    formSignup.classList.remove('hidden');
    handleAuthError(err);
  } finally {
    setLoading(null);
  }
});

// ---------------------------------------------------------------------------
// Iniciar sesión
// ---------------------------------------------------------------------------
formLogin.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearError();

  const carnet = document.getElementById('liCarnet').value.trim();
  const email  = document.getElementById('liEmail').value.trim();
  const pass   = document.getElementById('liPass').value;

  if (!carnet || !email || !pass) return showError('Completá todos los campos.');

  setLoading('Verificando…');
  try {
    await ensureLookupAuth();
    const lookupSnap = await get(ref(db, `alumno_lookup/${sanitizeKey(carnet)}`));
    if (!lookupSnap.exists()) throw new Error('CARNET_NO_ENCONTRADO');
    const { alumnoId } = lookupSnap.val();

    await signInWithEmailAndPassword(auth, email, pass);

    // emailVerified puede venir desactualizado si el usuario acaba de abrir
    // el enlace de verificación en otra pestaña: refrescamos el token antes
    // de decidir.
    await auth.currentUser.reload();
    if (!auth.currentUser.emailVerified) {
      offerResendVerification(email);
      await signOut(auth);
      setLoading(null);
      return;
    }

    // Primer login después de verificar: intenta vincular el correo al
    // expediente (write-once — si el docente ya puso uno distinto, esta
    // escritura es rechazada y lo detectamos con el "probe" de abajo). En
    // logins posteriores esta escritura simplemente vuelve a fallar sin
    // efecto porque el correo ya está vinculado.
    try {
      await set(ref(db, `alumnos/${alumnoId}/email`), email);
    } catch (_) { /* ya vinculado o no corresponde: seguimos al probe */ }

    const probe = await get(ref(db, `alumnos/${alumnoId}/nombre`)).catch(() => null);
    if (!probe?.exists()) {
      // Cuenta inservible (el correo no vinculó): la borramos para que el
      // alumno pueda volver a intentarlo con el correo correcto.
      await deleteUser(auth.currentUser).catch(() => signOut(auth));
      showError('El correo que ingresaste no coincide con el que tu docente tiene registrado para tu carné. Consultale a tu docente cuál correo usar (o pedile que lo actualice) y volvé a intentar.');
      return;
    }

    saveCache(alumnoId, carnet);
    await loadProfile(alumnoId);
  } catch (err) {
    handleAuthError(err);
  } finally {
    setLoading(null);
  }
});

/** Muestra el error de correo no verificado con un botón para reenviar el enlace. */
function offerResendVerification(email) {
  showError('Primero tenés que verificar tu correo. Revisá tu bandeja (y spam) y abrí el enlace que te enviamos.');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn btn--ghost btn--sm';
  btn.style.marginTop = '8px';
  btn.textContent = 'Reenviar correo de verificación';
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    btn.textContent = 'Enviando…';
    try {
      const pass = document.getElementById('liPass').value;
      await signInWithEmailAndPassword(auth, email, pass);
      await sendEmailVerification(auth.currentUser);
      await signOut(auth);
      showSuccess('Te reenviamos el enlace. Revisá tu correo (y spam).');
    } catch (_) {
      showError('No se pudo reenviar. Intentá iniciar sesión de nuevo en un momento.');
    }
  }, { once: true });
  authError.appendChild(document.createElement('br'));
  authError.appendChild(btn);
}

function handleAuthError(err) {
  const code = err?.code ?? err?.message;
  if (code === 'CARNET_NO_ENCONTRADO') {
    showError('No encontramos ese carné. Verificá con tu docente que ya te haya inscrito.');
  } else if (code === 'auth/email-already-in-use') {
    showError('Ese correo ya tiene una cuenta. Probá "Iniciar sesión".');
  } else if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    showError('Correo o contraseña incorrectos.');
  } else if (code === 'auth/invalid-email') {
    showError('Ese correo no es válido.');
  } else if (code === 'auth/weak-password') {
    showError('La contraseña es muy débil (mínimo 6 caracteres).');
  } else if (code === 'auth/too-many-requests') {
    showError('Demasiados intentos. Esperá unos minutos y volvé a intentar.');
  } else {
    console.error('[MiPerfil]', err);
    showError('Algo falló. Verificá tu conexión e intentá de nuevo.');
  }
}

// ---------------------------------------------------------------------------
// Olvidé mi contraseña
// ---------------------------------------------------------------------------
btnForgotPassword.addEventListener('click', () => {
  clearError();
  clearSuccess();
  document.getElementById('fpEmail').value = document.getElementById('liEmail').value.trim();
  formLogin.classList.add('hidden');
  btnForgotPassword.classList.add('hidden');
  formForgotPanel.classList.remove('hidden');
});

btnBackToLogin.addEventListener('click', () => {
  clearError();
  clearSuccess();
  formForgotPanel.classList.add('hidden');
  formLogin.classList.remove('hidden');
  btnForgotPassword.classList.remove('hidden');
});

formForgot.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearError();
  clearSuccess();

  const email = document.getElementById('fpEmail').value.trim();
  if (!email) return showError('Ingresá tu correo.');

  setLoading('Enviando enlace…');
  try {
    await sendPasswordResetEmail(auth, email);
    formForgot.reset();
    showSuccess('Listo. Revisá tu correo (y la carpeta de spam) y seguí el enlace para crear una nueva contraseña.');
  } catch (err) {
    if (err?.code === 'auth/user-not-found' || err?.code === 'auth/invalid-credential') {
      showError('No encontramos una cuenta con ese correo. Verificá que sea el que usaste al crear tu perfil.');
    } else {
      handleAuthError(err);
    }
  } finally {
    setLoading(null);
  }
});

// ---------------------------------------------------------------------------
// Cerrar sesión
// ---------------------------------------------------------------------------
btnLogout.addEventListener('click', async () => {
  _presenceUnsub?.();
  _presenceUnsub = null;
  if (_currentAlumnoId) await marcarAlumnoDesconectado(_currentAlumnoId).catch(() => {});
  clearCache();
  _currentAlumnoId = null;
  await signOut(auth);
  profileView.classList.add('hidden');
  authCard.classList.remove('hidden');
  formLogin.reset();
  formSignup.reset();
  switchTab('login');
});

// ---------------------------------------------------------------------------
// Activar notificaciones push
// ---------------------------------------------------------------------------
btnActivarPush?.addEventListener('click', async () => {
  if (!_currentAlumnoId) return;

  if (isIOS() && !isStandalone()) {
    pushStatusText.textContent =
      '📲 Para recibir notificaciones en iPhone: agregá esta página a tu pantalla de inicio (botón Compartir → "Agregar a inicio") y abrila desde ahí.';
    return;
  }

  if (!(await canUsePush())) {
    pushStatusText.textContent = '⚠️ Tu navegador no soporta notificaciones push.';
    return;
  }

  btnActivarPush.disabled = true;
  btnActivarPush.textContent = 'Activando…';
  try {
    await activarPushParaAlumno(_currentAlumnoId);
    setPushActivated();
  } catch (err) {
    btnActivarPush.disabled = false;
    btnActivarPush.textContent = 'Activar notificaciones';
    if (err.message === 'PERMISO_DENEGADO') {
      pushStatusText.textContent = '⚠️ Bloqueaste el permiso de notificaciones. Habilitalo en la configuración de tu navegador para este sitio.';
    } else {
      console.error('[MiPerfil] push', err);
      pushStatusText.textContent = '⚠️ No se pudo activar. Intentá de nuevo.';
    }
  }
});

function setPushActivated() {
  btnActivarPush.disabled = true;
  btnActivarPush.textContent = '✓ Activadas';
  pushStatusText.textContent = '🔔 Vas a recibir avisos de tareas, notas y recordatorios acá.';
}

function updatePushButtonState() {
  if (!btnActivarPush) return;
  if ('Notification' in window && Notification.permission === 'granted') {
    setPushActivated();
  }
}

// ---------------------------------------------------------------------------
// Carga y pinta el perfil (solo lectura)
// ---------------------------------------------------------------------------
async function loadProfile(alumnoId, attempt = 0) {
  setLoading('Cargando tu expediente…');
  _currentAlumnoId = alumnoId;
  try {
    const [nombreSnap, carnetSnap, lookupSnap] = await Promise.all([
      get(ref(db, `alumnos/${alumnoId}/nombre`)),
      get(ref(db, `alumnos/${alumnoId}/carnet`)),
      get(ref(db, `alumno_lookup/${sanitizeKey(readCache()?.carnet ?? '')}`)),
    ]);

    if (!nombreSnap.exists()) throw new Error('SIN_ACCESO');

    const materiaIds = Object.keys(lookupSnap.exists() ? (lookupSnap.val().materiaIds ?? {}) : {});

    const materias = await Promise.all(materiaIds.map(async (materiaId) => {
      const [materiaSnap, asistSnap, quizSnap, parcSnap, expoSnap] = await Promise.all([
        get(ref(db, `materias/${materiaId}`)),
        get(ref(db, `alumnos/${alumnoId}/inscripciones/${materiaId}/asistencias`)),
        get(ref(db, `alumnos/${alumnoId}/inscripciones/${materiaId}/quizzes`)),
        get(ref(db, `alumnos/${alumnoId}/inscripciones/${materiaId}/parciales`)),
        get(ref(db, `alumnos/${alumnoId}/inscripciones/${materiaId}/exposiciones`)),
      ]);

      return {
        materiaId,
        materia:  materiaSnap.exists() ? materiaSnap.val() : { nombre: 'Materia', ciclo: '' },
        asists:   snapToArray(asistSnap),
        quizzes:  snapToArray(quizSnap),
        parc:     parcSnap.exists() ? parcSnap.val() : {},
        expos:    snapToArray(expoSnap),
      };
    }));

    renderProfile({ nombre: nombreSnap.val(), carnet: carnetSnap.val() }, materias);

    authCard.classList.add('hidden');
    profileView.classList.remove('hidden');
    updatePushButtonState();

    _presenceUnsub?.();
    _presenceUnsub = marcarAlumnoConectado(alumnoId, { nombre: nombreSnap.val(), carnet: carnetSnap.val() });
  } catch (err) {
    // Justo después de iniciar sesión (o crear cuenta), la conexión de
    // Realtime Database a veces todavía no aplicó el token nuevo y esta
    // primera lectura choca con las reglas (permission-denied) aunque el
    // alumno sí tenga acceso. Reintentamos un par de veces con espera antes
    // de asumir que el error es real.
    if (err?.code === 'PERMISSION_DENIED' && attempt < 2) {
      await new Promise(resolve => setTimeout(resolve, 600 * (attempt + 1)));
      return loadProfile(alumnoId, attempt + 1);
    }
    console.error('[MiPerfil] loadProfile', err);
    clearCache();
    _currentAlumnoId = null;
    profileView.classList.add('hidden');
    authCard.classList.remove('hidden');
    switchTab('login');
    showError('No pudimos cargar tu expediente. Iniciá sesión de nuevo.');
  } finally {
    setLoading(null);
  }
}

function snapToArray(s) {
  if (!s.exists()) return [];
  return Object.entries(s.val()).map(([id, data]) => ({ id, ...data }));
}

// ---------------------------------------------------------------------------
// Cálculos (misma fórmula que el expediente del docente)
// ---------------------------------------------------------------------------
// Agrupa por fecha: un día cuenta como una sola clase aunque tenga registro
// de inicio y de fin por separado. Si al menos uno de los dos quedó
// presente/justificado, el día completo cuenta como asistido.
function calcAsistPct(asists, areaNum, materiaId) {
  if (materiaId === MATERIA_GRUPO3_BACTERIO_ID) {
    return calcAsistPctGrupo3(asists.filter(a => Number(a.area ?? 1) === areaNum), areaNum);
  }
  if (materiaId === MATERIA_GRUPO2_BACTERIO_ID && areaNum === 2) {
    return calcAsistPctGrupo2Area2(asists.filter(a => Number(a.area ?? 1) === areaNum));
  }
  if (materiaId === MATERIA_GRUPO2_BACTERIO_ID && areaNum === 3) {
    return calcAsistPctGrupo2Area3(asists.filter(a => Number(a.area ?? 1) === areaNum));
  }
  const porFecha = new Map();
  asists.filter(a => Number(a.area ?? 1) === areaNum).forEach(a => {
    const f = a.fecha ?? `sin-fecha-${a.id}`;
    if (!porFecha.has(f)) porFecha.set(f, []);
    porFecha.get(f).push(a);
  });
  const total = porFecha.size;
  if (!total) return null;
  const ok = [...porFecha.values()]
    .filter(entries => entries.some(a => a.estado === 'presente' || a.estado === 'justificado')).length;
  return Math.round((ok / total) * 100);
}

function calcStats(m) {
  const numNotas = arr => arr.map(x => x.nota).filter(n => typeof n === 'number');
  const avg = arr => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null;

  const q1 = numNotas(m.quizzes.filter(q => Number(q.area) === 1));
  const examsQ2 = numNotas(m.quizzes.filter(q => Number(q.area) === 2));
  const q3 = numNotas(m.quizzes.filter(q => Number(q.area) === 3));

  // Área 2 = exámenes cortos de área 2 (5/15 del área) + nota final de exposición (10/15 del área).
  const expoFinal    = m.expos.find(x => x.tema === 'Nota final de exposición');
  const expoNota     = typeof expoFinal?.nota === 'number' ? expoFinal.nota : null;
  const promExamsQ2  = avg(examsQ2);
  const promQ2 = (promExamsQ2 !== null && expoNota !== null)
    ? promExamsQ2 * (5 / 15) + expoNota * (10 / 15)
    : null;

  const promQ1 = avg(q1), promQ3 = avg(q3);

  const p1 = typeof m.parc.parcial_1 === 'number' ? m.parc.parcial_1 / 10 : null;
  const p2 = typeof m.parc.parcial_2 === 'number' ? m.parc.parcial_2 / 10 : null;
  const p3 = typeof m.parc.parcial_3 === 'number' ? m.parc.parcial_3 / 10 : null;

  const allPresent = [promQ1, p1, promQ2, p2, promQ3, p3].every(v => v !== null);
  const notaFinal = allPresent
    ? promQ1 * 0.15 + p1 * 0.15 + promQ2 * 0.15 + p2 * 0.15 + promQ3 * 0.20 + p3 * 0.20
    : null;

  let estado = 'sin-datos', estadoLabel = 'Sin datos suficientes';
  if (notaFinal !== null) {
    if (notaFinal >= 6.0)      { estado = 'aprobado';  estadoLabel = 'Aprobado';  }
    else if (notaFinal >= 5.0) { estado = 'riesgo';    estadoLabel = 'En riesgo'; }
    else                        { estado = 'reprobado'; estadoLabel = 'Reprobado'; }
  }

  return {
    asistPct1: calcAsistPct(m.asists, 1, m.materiaId),
    asistPct2: calcAsistPct(m.asists, 2, m.materiaId),
    asistPct3: calcAsistPct(m.asists, 3, m.materiaId),
    notaFinal: notaFinal !== null ? notaFinal.toFixed(2) : null,
    estado, estadoLabel,
  };
}

// ---------------------------------------------------------------------------
// Render
// ---------------------------------------------------------------------------
function renderProfile(alumno, materias) {
  document.getElementById('profNombre').textContent = alumno.nombre;
  document.getElementById('profCarnet').textContent  = `Carné: ${alumno.carnet}`;

  const cont = document.getElementById('materiasCont');
  if (!materias.length) {
    cont.innerHTML = `<div class="empty">Todavía no estás inscrito en ninguna materia. Consultá con tu docente.</div>`;
    return;
  }

  cont.innerHTML = materias.map(m => {
    const s = calcStats(m);
    return `
      <div class="mat-card">
        <div class="mat-head">
          <div>
            <div class="mat-name">${escHtml(m.materia.nombre)}</div>
            <div class="mat-ciclo">${escHtml(m.materia.ciclo ?? '')}</div>
          </div>
          <span class="estado-badge estado-badge--${s.estado}">${s.estadoLabel}</span>
        </div>
        <div class="mat-stats">
          <div class="mat-stat">
            <span class="mat-stat-num">${s.asistPct1 !== null ? s.asistPct1 + '%' : '—'}</span>
            <span class="mat-stat-label">Asist. Área 1</span>
          </div>
          <div class="mat-stat">
            <span class="mat-stat-num">${s.asistPct2 !== null ? s.asistPct2 + '%' : '—'}</span>
            <span class="mat-stat-label">Asist. Área 2</span>
          </div>
          <div class="mat-stat">
            <span class="mat-stat-num">${s.asistPct3 !== null ? s.asistPct3 + '%' : '—'}</span>
            <span class="mat-stat-label">Asist. Área 3</span>
          </div>
          <div class="mat-stat">
            <span class="mat-stat-num">${fmtParcial(m.parc.parcial_1)}</span>
            <span class="mat-stat-label">Parcial I</span>
          </div>
          <div class="mat-stat">
            <span class="mat-stat-num">${fmtParcial(m.parc.parcial_2)}</span>
            <span class="mat-stat-label">Parcial II</span>
          </div>
          <div class="mat-stat">
            <span class="mat-stat-num">${fmtParcial(m.parc.parcial_3)}</span>
            <span class="mat-stat-label">Parcial III</span>
          </div>
          <div class="mat-stat mat-stat--wide">
            <span class="mat-stat-num">${s.notaFinal ?? '—'}</span>
            <span class="mat-stat-label">Nota final (/10)</span>
          </div>
        </div>
        ${m.quizzes.length ? `
          <div class="mat-detail-title">Exámenes cortos</div>
          <div class="mat-list">
            ${m.quizzes.map(q => `<div class="mat-list-row"><span>${escHtml(q.nombre)}</span><strong>${fmtNota(q.nota)}</strong></div>`).join('')}
          </div>` : ''}
        ${m.expos.length ? `
          <div class="mat-detail-title">Exposiciones</div>
          <div class="mat-list">
            ${m.expos.map(x => `<div class="mat-list-row"><span>${escHtml(x.tema)}</span><strong>${fmtNota(x.nota)}</strong></div>`).join('')}
          </div>` : ''}
      </div>
    `;
  }).join('');
}

function fmtParcial(n) { return typeof n === 'number' ? n.toFixed(1) : '—'; }
function fmtNota(n)    { return typeof n === 'number' ? n.toFixed(1) : '—'; }

function escHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

// ---------------------------------------------------------------------------
// Arranque: si ya hay sesión + carné en caché, entrar directo al perfil
// ---------------------------------------------------------------------------
onAuthStateChanged(auth, async (user) => {
  if (!_booting) return; // evita re-disparar en cada cambio posterior (logout ya se maneja aparte)
  _booting = false;

  const cache = readCache();
  if (user && user.email && cache?.alumnoId) {
    await loadProfile(cache.alumnoId);
  } else {
    setLoading(null);
    authCard.classList.remove('hidden');
  }
});
