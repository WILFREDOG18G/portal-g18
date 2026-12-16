// =====================================================================
// PORTAL G18 · Núcleo: conexión, utilidades, sesión, marco, inicio y flujo de aprobación
// Los módulos (caja.js, eventuales.js, propinas.js, admin.js) se cargan después y main.js arranca la app.
// =====================================================================

// Si llega desde el enlace de «olvidé mi contraseña», se recuerda antes de que la librería limpie la dirección.
const RECUP = /type=recovery/.test(location.hash + location.search);
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

// ---------- Utilidades ----------
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (v) => { const n = parseFloat(String(v ?? '').replace(/,/g, '')); return Number.isFinite(n) ? n : 0; };
const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const n2 = (n) => num(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fm = (n) => 'B/. ' + n2(n);
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const pd = (s) => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); };
const ymd = (d) => d.toISOString().slice(0, 10);
const addD = (s, n) => { const d = pd(s); d.setUTCDate(d.getUTCDate() + n); return ymd(d); };
const hoy = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Panama' }).format(new Date());
const lunes = (s) => { const d = pd(s); const w = (d.getUTCDay() + 6) % 7; return addD(s, -w); };
const fd = (s) => { const d = pd(s); return `${d.getUTCDate()} ${MES[d.getUTCMonth()]}`; };
const fdl = (s) => { const d = pd(s); return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`; };
const semanaTxt = (k) => `${fd(k)} – ${fd(addD(k, 6))} ${pd(addD(k, 6)).getUTCFullYear()}`;
const ts = (iso) => iso ? new Intl.DateTimeFormat('es-PA', { timeZone: 'America/Panama', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso)) : '—';
const ROL = { gg: 'Gerencia General', adm: 'Administración', gerente: 'Gerente de unidad' };
const ESTADO = { vacio: 'Sin registros', borrador: 'En preparación', revision: 'En aprobación', enviado: 'Aprobado · enviado' };
const chip = (e) => `<span class="chip ${e}">${ESTADO[e]}</span>`;
const MODULOS = { caja: { t: 'Caja menuda', tabla: 'caja_items' }, eventuales: { t: 'Eventuales', tabla: 'eventuales_items' }, propinas: { t: 'Propinas', tabla: 'propinas_dias' } };
const VISTAS = ['inicio', 'caja', 'eventuales', 'propinas', 'aprobaciones', 'usuarios', 'config'];

let tt;
function toast(m, ms = 3600) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), ms); }

// Traduce los errores de la base de datos a mensajes claros.
function msgError(e) {
  const m = String(e?.message || e || '');
  if (/Invalid login credentials/i.test(m)) return 'Correo o contraseña incorrectos.';
  if (/Email not confirmed/i.test(m)) return 'El correo aún no está confirmado.';
  if (/row-level security|permission denied|42501/i.test(m)) return 'No tiene permiso para esta acción, o el reporte ya no se puede modificar.';
  if (/JWT|session/i.test(m) && /expired|invalid/i.test(m)) return 'Su sesión expiró. Ingrese de nuevo.';
  if (/Failed to fetch|NetworkError|network/i.test(m)) return 'Sin conexión. Revise su internet e intente de nuevo.';
  if (/caja_items_monto_check/.test(m)) return 'El monto debe ser mayor que cero.';
  if (/unidades_correo_envio_check/.test(m)) return 'El correo de envío no es válido.';
  if (/password/i.test(m) && /least|short|weak/i.test(m)) return 'La contraseña es muy corta o débil: use al menos 8 caracteres.';
  if (/pwned|leaked|compromised/i.test(m)) return 'Esa contraseña apareció en filtraciones de internet. Elija otra.';
  return m.replace(/^ERROR:\s*/, '') || 'Ocurrió un error.';
}
async function q(p) { const { data, error } = await p; if (error) throw error; return data; }

// ---------- Estado ----------
const S = {
  user: null, me: null, unidades: [], dir: new Map(),
  unidad: null, semana: lunes(hoy()), vista: 'inicio', cuenta: null,
  rep: null, recovery: false,
};
const esAdmin = () => ['gg', 'adm'].includes(S.me?.rol);
const nombre = (id) => (id && S.dir.get(id)?.nombre) || '—';
const U = (c) => S.unidades.find((u) => u.codigo === c);
// Unidades cuya caja menuda se separa por empresa (SHEVA: una caja que se reporta a ARIA y otra a KAVA).
const cuentasDe = (c) => U(c)?.caja_cuentas || [];
const nomMod = (m, cuenta) => MODULOS[m].t + (cuenta ? ' → ' + cuenta : '');
const conEventuales = () => misUnidades().filter((u) => u.maneja_eventuales !== false);
const misUnidades = () => (esAdmin() ? S.unidades.filter((u) => u.activo) : S.unidades.filter((u) => u.codigo === S.me?.unidad));

// ---------- Arranque y sesión ----------
sb.auth.onAuthStateChange((ev, session) => {
  if (ev === 'PASSWORD_RECOVERY') { if (!S.recovery) { S.recovery = true; S.user = session?.user || null; pantallaClave(true); } return; }
  if (ev === 'SIGNED_OUT') { S.user = null; S.me = null; pantallaLogin(); }
});

async function iniciar() {
  const { data } = await sb.auth.getSession();
  if (!data.session) return pantallaLogin();
  S.user = data.session.user;
  if (S.recovery || RECUP) { S.recovery = true; return pantallaClave(true); }
  await cargarPerfil();
}

async function cargarPerfil() {
  try {
    S.me = await q(sb.from('perfiles').select('*').eq('id', S.user.id).maybeSingle());
    if (!S.me || !S.me.activo) return pantallaSinAcceso();
    if (S.user.user_metadata?.debe_cambiar) return pantallaClave(false);
    const [uni, dir] = await Promise.all([q(sb.from('unidades').select('*').order('codigo')), q(sb.rpc('directorio'))]);
    S.unidades = uni || [];
    S.dir = new Map((dir || []).map((p) => [p.id, p]));
    const guard = localStorage.getItem('g18.unidad');
    S.unidad = S.me.unidad || (U(guard) ? guard : misUnidades()[0]?.codigo) || null;
    const h = location.hash.replace('#', '');
    S.vista = VISTAS.includes(h) ? h : 'inicio';
    tiempoReal();
    render();
  } catch (e) { pantallaError(e); }
}

window.addEventListener('hashchange', () => {
  const h = location.hash.replace('#', '');
  if (S.me && h && h !== S.vista && VISTAS.includes(h)) { S.vista = h; render(); }
});

let canal, tRT;
function tiempoReal() {
  if (canal) sb.removeChannel(canal);
  const al = () => { clearTimeout(tRT); tRT = setTimeout(() => { const f = document.activeElement; if (S.vista !== 'config' && !$('dialog[open]') && !(f && f.closest('main') && /INPUT|SELECT|TEXTAREA/.test(f.tagName))) render(true); }, 700); };
  canal = sb.channel('g18')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'reportes' }, al)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'caja_items' }, al)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'eventuales_items' }, al)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'aprobaciones' }, al)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'propinas_dias' }, al)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'propinas_incidencias' }, al)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'propinas_ajustes' }, al)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'colaboradores' }, al)
    .subscribe();
}

// ---------- Pantallas de acceso ----------
function pantallaLogin(msg = '') {
  $('#app').innerHTML = `<main class="login"><form class="card" id="fL" novalidate>
    <div class="brand"><div class="logo">G18</div><div><b>Portal G18</b><span>Grupo Dieciocho · Administración</span></div></div>
    <h1>Ingresar</h1>
    ${msg ? `<p class="note ok sm">${esc(msg)}</p>` : ''}
    <label>Correo<input id="lE" type="email" autocomplete="username" inputmode="email" required></label>
    <label>Contraseña<input id="lP" type="password" autocomplete="current-password" required></label>
    <button class="p" id="lB">Ingresar</button>
    <button type="button" class="g sm" id="lO">¿Olvidó su contraseña?</button>
    <p class="mut xs">Acceso solo para personal autorizado de Grupo Dieciocho. v${VERSION}</p></form></main>`;
  $('#lE').focus();
  $('#fL').onsubmit = async (ev) => {
    ev.preventDefault();
    const email = $('#lE').value.trim(), password = $('#lP').value;
    if (!email || !password) return toast('Escriba su correo y contraseña.');
    $('#lB').disabled = true; $('#lB').textContent = 'Ingresando…';
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) { $('#lB').disabled = false; $('#lB').textContent = 'Ingresar'; return toast(msgError(error)); }
    S.user = data.user; cargarPerfil();
  };
  $('#lO').onclick = async () => {
    const email = $('#lE').value.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return toast('Escriba primero su correo arriba.');
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/' });
    if (error) return toast(msgError(error));
    toast('Si el correo está registrado, le llegará un enlace para crear una contraseña nueva.', 6000);
  };
}

function pantallaClave(desdeCorreo) {
  $('#app').innerHTML = `<main class="login"><form class="card" id="fC" novalidate>
    <div class="brand"><div class="logo">G18</div><div><b>Portal G18</b><span>Grupo Dieciocho · Administración</span></div></div>
    <h1>${desdeCorreo ? 'Nueva contraseña' : 'Cree su contraseña'}</h1>
    <p class="mut sm">${desdeCorreo ? 'Escriba su nueva contraseña.' : 'Por seguridad, reemplace la contraseña temporal por una propia que solo usted conozca.'} Mínimo 8 caracteres.</p>
    <label>Nueva contraseña<input id="cN" type="password" autocomplete="new-password" minlength="8"></label>
    <label>Repita la contraseña<input id="cR" type="password" autocomplete="new-password" minlength="8"></label>
    <button class="p" id="cB">Guardar y continuar</button>
    <button type="button" class="g sm" id="cX">Salir</button></form></main>`;
  $('#cN').focus();
  $('#cX').onclick = salir;
  $('#fC').onsubmit = async (ev) => {
    ev.preventDefault();
    const a = $('#cN').value, b = $('#cR').value;
    if (a.length < 8) return toast('Use al menos 8 caracteres.');
    if (a !== b) return toast('Las contraseñas no coinciden.');
    $('#cB').disabled = true;
    const { data, error } = await sb.auth.updateUser({ password: a, data: { debe_cambiar: false } });
    $('#cB').disabled = false;
    if (error) return toast(msgError(error));
    S.recovery = false; S.user = data.user;
    if (desdeCorreo) history.replaceState(null, '', location.pathname);
    toast('Contraseña guardada.');
    cargarPerfil();
  };
}

function pantallaSinAcceso() {
  $('#app').innerHTML = `<main class="login"><div class="card"><div class="brand"><div class="logo">G18</div><div><b>Portal G18</b></div></div>
    <h1>Sin acceso</h1><p>Su usuario no tiene acceso activo al portal. Comuníquese con Gerencia General o Administración.</p>
    <button class="p" id="sX">Salir</button></div></main>`;
  $('#sX').onclick = salir;
}
function pantallaError(e) {
  $('#app').innerHTML = `<main class="login"><div class="card"><h1>No se pudo cargar</h1><p class="bad">${esc(msgError(e))}</p>
    <div class="row"><button class="p" onclick="location.reload()">Reintentar</button><button id="sX">Salir</button></div></div></main>`;
  $('#sX').onclick = salir;
}
async function salir() { try { await sb.auth.signOut(); } catch {} S.user = null; S.me = null; S.rep = null; S.prop = null; S.subP = 'semana'; S.semana = lunes(hoy()); S.vista = 'inicio'; S.cuenta = null; proveedores = null; personas = null; location.hash = ''; pantallaLogin(); }

// ---------- Marco general ----------
function marco(contenido) {
  const tabs = [['inicio', 'Inicio'], ['caja', 'Caja menuda']];
  if (conEventuales().length) tabs.push(['eventuales', 'Eventuales']);
  if (misUnidades().some((u) => u.maneja_propinas)) tabs.push(['propinas', 'Propinas']);
  if (esAdmin()) tabs.push(['aprobaciones', 'Aprobaciones'], ['usuarios', 'Usuarios'], ['config', 'Configuración']);
  return `<header class="top"><div class="in">
      <div class="brand"><div class="logo">G18</div><div><b>Portal G18</b><span>Administración</span></div></div>
      <nav class="tabs" aria-label="Secciones">${tabs.map(([k, t]) => `<button data-v="${k}" ${S.vista === k ? 'aria-current="page"' : ''}>${t}</button>`).join('')}</nav>
      <span class="sp"></span>
      <div class="who">${esc(S.me.nombre)}<span>${ROL[S.me.rol]}${S.me.unidad ? ' · ' + esc(S.me.unidad) : ''}</span></div>
      <button class="g i" id="bCl" title="Cambiar contraseña" aria-label="Cambiar contraseña">🔑</button>
      <button class="g i" id="bOut">Salir</button></div></header>
    <main class="wrap" id="main">${contenido}</main>`;
}
function enlazarMarco() {
  $$('nav.tabs button').forEach((b) => (b.onclick = () => { S.vista = b.dataset.v; location.hash = S.vista; render(); }));
  $('#bOut').onclick = salir;
  $('#bCl').onclick = () => pantallaClave(true);
}

let renderando = false, pendiente = false;
async function render(silencioso) {
  if (!S.me) return;
  if (renderando) { pendiente = true; return; }
  renderando = true;
  try {
    if (!silencioso) $('#app').innerHTML = marco('<p class="mut">Cargando…</p>');
    let html = '';
    if (S.vista === 'caja') html = await vistaCaja();
    else if (S.vista === 'eventuales') html = await vistaEventuales();
    else if (S.vista === 'propinas') html = await vistaPropinas();
    else if (S.vista === 'aprobaciones' && esAdmin()) html = await vistaAprobaciones();
    else if (S.vista === 'usuarios' && esAdmin()) html = await vistaUsuarios();
    else if (S.vista === 'config' && esAdmin()) html = await vistaConfig();
    else { S.vista = 'inicio'; html = await vistaInicio(); }
    const foco = document.activeElement?.id;
    $('#app').innerHTML = marco(html);
    enlazarMarco();
    enlazar[S.vista]?.();
    if (foco && silencioso) { const el = document.getElementById(foco); if (el && el.closest('main')) { el.focus(); try { el.setSelectionRange?.(el.value.length, el.value.length); } catch {} } }
  } catch (e) {
    $('#app').innerHTML = marco(`<div class="card"><p class="bad">${esc(msgError(e))}</p><button class="p" id="bRe">Reintentar</button></div>`);
    enlazarMarco(); $('#bRe').onclick = () => render();
  } finally {
    renderando = false;
    if (pendiente) { pendiente = false; render(true); }
  }
}
const enlazar = {};

function selectorUnidad(us = misUnidades()) {
  if (us.length <= 1) return `<b>${esc(U(S.unidad)?.nombre || S.unidad || '—')}</b>`;
  return `<select id="selU" aria-label="Unidad" style="width:auto">${us.map((u) => `<option value="${u.codigo}" ${u.codigo === S.unidad ? 'selected' : ''}>${esc(u.nombre)}</option>`).join('')}</select>`;
}
function selectorSemana() {
  return `<div class="week"><button id="wP" aria-label="Semana anterior">‹</button><b>${semanaTxt(S.semana)}</b><button id="wN" aria-label="Semana siguiente">›</button>${S.semana !== lunes(hoy()) ? '<button id="wH" class="sm">Hoy</button>' : ''}</div>`;
}
function enlazarSelectores() {
  const su = $('#selU'); if (su) su.onchange = () => { S.unidad = su.value; localStorage.setItem('g18.unidad', S.unidad); render(); };
  $('#wP') && ($('#wP').onclick = () => { S.semana = addD(S.semana, -7); render(); });
  $('#wN') && ($('#wN').onclick = () => { S.semana = addD(S.semana, 7); render(); });
  $('#wH') && ($('#wH').onclick = () => { S.semana = lunes(hoy()); render(); });
}

// ---------- Inicio ----------
const semCorta = (k) => `${fd(k)} – ${fd(addD(k, 6))}`;
async function vistaInicio() {
  const act = lunes(hoy()), ant = addD(act, -7);
  const us = misUnidades();
  const reps = await q(sb.from('v_reportes').select('id,modulo,unidad,semana,estado,total,cuenta').in('semana', [ant, act]));
  const pend = esAdmin() ? await q(sb.from('v_reportes').select('id').eq('estado', 'revision')) : [];
  const fila = (u, m, k, et, c = null) => {
    const r = reps.find((x) => x.unidad === u.codigo && x.modulo === m && x.semana === k && (x.cuenta ?? null) === c);
    const e = r ? r.estado : 'vacio';
    return `<button class="mrow" data-u="${u.codigo}" data-m="${m}" data-k="${k}" data-c="${c || ''}"><span class="mrow-t"><span><b>${et}</b> <span class="mut xs">${semCorta(k)}</span></span>${chip(e)}</span><span class="mrow-n">${r ? fm(r.total) : '—'}</span></button>`;
  };
  const bloque = (u, m, c = null) => `<div class="mblk"><h3>${nomMod(m, c)}</h3>${fila(u, m, act, 'Esta semana', c)}${fila(u, m, ant, 'Semana anterior', c)}</div>`;
  const cajas = (u) => (u.caja_cuentas?.length ? u.caja_cuentas.map((c) => bloque(u, 'caja', c)).join('') : bloque(u, 'caja'));
  return `<div class="grid">
    <div><h1>Hola, ${esc(S.me.nombre.split(' ')[0])}</h1><p class="mut">${new Intl.DateTimeFormat('es-PA', { timeZone: 'America/Panama', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())}</p></div>
    ${esAdmin() && pend.length ? `<button class="note" id="irAp" style="text-align:start;min-height:0;border-width:0 0 0 3px"><b>${pend.length} reporte${pend.length > 1 ? 's' : ''} esperando aprobación.</b> Ver aprobaciones →</button>` : ''}
    <div class="units">${us.map((u) => `<section class="card"><div class="row"><h2>${esc(u.nombre)}</h2><span class="sp"></span><span class="mut xs">Fondo de caja ${fm(u.caja_presupuesto)}</span></div>
      ${cajas(u)}${u.maneja_eventuales !== false ? bloque(u, 'eventuales') : ''}${u.maneja_propinas ? bloque(u, 'propinas') : ''}</section>`).join('')}</div></div>`;
}
enlazar.inicio = () => {
  $$('.mrow').forEach((t) => (t.onclick = () => { S.unidad = t.dataset.u; S.semana = t.dataset.k; S.vista = t.dataset.m; S.cuenta = t.dataset.c || null; location.hash = S.vista; render(); }));
  $('#irAp') && ($('#irAp').onclick = () => { S.vista = 'aprobaciones'; location.hash = 'aprobaciones'; render(); });
};

// ---------- Reporte semanal (común a todos los módulos) ----------
async function cargarRep(m, orden) {
  // En unidades con caja por empresa se trabaja una caja a la vez (la empresa elegida en S.cuenta).
  const cs = m === 'caja' ? cuentasDe(S.unidad) : [];
  if (cs.length && !cs.includes(S.cuenta)) S.cuenta = cs[0];
  const cuenta = cs.length ? S.cuenta : null;
  let qr = sb.from('v_reportes').select('*').eq('modulo', m).eq('unidad', S.unidad).eq('semana', S.semana);
  qr = cuenta ? qr.eq('cuenta', cuenta) : qr.is('cuenta', null);
  const rep = await q(qr.maybeSingle());
  let items = [], hist = [], firmas = [];
  if (rep) {
    let qi = sb.from(MODULOS[m].tabla).select('*').eq('reporte_id', rep.id);
    orden.forEach((o) => (qi = qi.order(o)));
    [items, hist, firmas] = await Promise.all([
      q(qi),
      q(sb.from('historial').select('*').eq('reporte_id', rep.id).order('en')),
      q(sb.from('aprobaciones').select('*').eq('reporte_id', rep.id)),
    ]);
  }
  S.rep = { m, rep, items, hist, firmas, cuenta };
  return S.rep;
}
const estado = () => S.rep?.rep?.estado || 'vacio';
const editable = () => ['vacio', 'borrador'].includes(estado()) && (esAdmin() || S.me.unidad === S.unidad);
const firmo = (n) => S.rep.firmas.find((f) => f.nivel === n);
const totalItems = () => (S.rep.m === 'propinas' ? S.prop.calc.global : r2(S.rep.items.reduce((s, i) => s + num(S.rep.m === 'caja' ? i.monto : i.total), 0)));
async function idReporte() {
  const args = { p_modulo: S.rep.m, p_unidad: S.unidad, p_semana: S.semana };
  if (S.rep.cuenta) args.p_cuenta = S.rep.cuenta;
  return S.rep.rep?.id || q(sb.rpc('abrir_reporte', args));
}

function encabezado(titulo, us) {
  const { rep } = S.rep, e = estado();
  return `<div class="row"><h1>${titulo}</h1><span class="sp"></span>${selectorUnidad(us)}${selectorSemana()}</div>
    <div class="row">${chip(e)}${rep?.solicitado_en ? `<span class="mut sm">Solicitado por ${esc(nombre(rep.solicitado_por))} · ${ts(rep.solicitado_en)}</span>` : ''}</div>
    ${rep?.nota_devolucion && e === 'borrador' ? `<p class="note bad"><b>Devuelto para corrección:</b> ${esc(rep.nota_devolucion)}</p>` : ''}
    ${e === 'enviado' ? `<p class="note ok">Aprobado por Gerencia General y Administración el ${ts(rep.enviado_en)}. El reporte quedó cerrado.</p>` : ''}
    ${e === 'revision' && !esAdmin() ? '<p class="note">En aprobación: no se puede modificar mientras Gerencia General y Administración lo revisan.</p>' : ''}`;
}
function seccionAprobacion() {
  const { rep, items, hist } = S.rep, e = estado(), ed = editable();
  const puedoFirmar = e === 'revision' && esAdmin() && !firmo(S.me.rol);
  return `<section class="card grid"><h2>Aprobación</h2>
      <div class="firmas">
        <div class="firma ${rep?.solicitado_en ? 'si' : ''}"><span class="mut xs">Gerente de unidad</span><b>${rep?.solicitado_en ? esc(nombre(rep.solicitado_por)) : 'Pendiente de enviar'}</b>${rep?.solicitado_en ? `<span class="mut xs">${ts(rep.solicitado_en)}</span>` : ''}</div>
        ${['gg', 'adm'].map((n) => { const f = firmo(n); return `<div class="firma ${f ? 'si' : ''}"><span class="mut xs">${ROL[n]}</span><b>${f ? 'Aprobado · ' + esc(nombre(f.por)) : 'Pendiente'}</b>${f ? `<span class="mut xs">${ts(f.en)}</span>` : ''}</div>`; }).join('')}
      </div>
      ${e === 'enviado' ? `<p class="sm ${rep.pdf_enviado_en ? 'ok' : 'mut'}">${rep.pdf_enviado_en ? `✓ PDF enviado por correo el ${ts(rep.pdf_enviado_en)}${rep.pdf_desde ? ' desde ' + esc(rep.pdf_desde) : ''} a ${esc((rep.pdf_para || []).join(', '))}.` : 'El PDF todavía no se ha enviado por correo.'}</p>` : ''}
      <div class="row">
        ${ed && items.length ? '<button class="p" id="bSol">Enviar a aprobación</button>' : ''}
        ${puedoFirmar ? `<button class="ok" id="bApr">Aprobar como ${ROL[S.me.rol]}</button><button class="d" id="bDev">Devolver al gerente</button>` : ''}
        ${e === 'revision' && esAdmin() && firmo(S.me.rol) ? `<span class="mut sm">Usted ya aprobó. Falta ${firmo('gg') ? 'Administración' : 'Gerencia General'}.</span>` : ''}
        ${e === 'enviado' && esAdmin() ? `<button id="bMail">${rep.pdf_enviado_en ? 'Reenviar PDF por correo' : 'Enviar PDF por correo'}</button>` : ''}
        <span class="sp"></span>${items.length ? `<button id="bPdf">${e === 'enviado' ? 'Descargar PDF para imprimir' : 'Descargar PDF'}</button>` : ''}</div>
    </section>
    ${hist.length ? `<section class="card"><h2>Historial</h2><ul class="hist" style="margin-top:10px">${hist.map((h) => `<li><time>${ts(h.en)}</time><span>${esc(h.accion)}${h.por ? ` <span class="mut">· ${esc(nombre(h.por))}</span>` : ''}</span></li>`).join('')}</ul></section>` : ''}`;
}
function enlazarAprobacion(pdf) {
  $('#bSol') && ($('#bSol').onclick = solicitar);
  $('#bApr') && ($('#bApr').onclick = aprobar);
  $('#bDev') && ($('#bDev').onclick = devolver);
  $('#bPdf') && ($('#bPdf').onclick = () => pdf());
  $('#bMail') && ($('#bMail').onclick = () => enviarCorreo());
}

// Diálogo genérico
function dlg(html, onOpen) {
  const d = $('#dlg'); d.innerHTML = html; d.showModal(); onOpen?.(d);
  $$('[data-x]', d).forEach((b) => (b.onclick = () => d.close()));
  return d;
}
function confirmar(titulo, texto, si = 'Confirmar', clase = 'p') {
  return new Promise((res) => {
    const d = dlg(`<form method="dialog"><h2>${titulo}</h2><p>${texto}</p><div class="row"><span class="sp"></span><button value="no" data-x>Cancelar</button><button class="${clase}" value="si" id="dSi">${si}</button></div></form>`);
    $('#dSi', d).onclick = (e) => { e.preventDefault(); d.close(); res(true); };
    d.addEventListener('close', () => res(false), { once: true });
  });
}

// ---------- Acciones del flujo (comunes) ----------
async function solicitar() {
  const t = totalItems(), n = S.rep.items.length, mod = nomMod(S.rep.m, S.rep.cuenta);
  const det = S.rep.m === 'caja' ? `${n} documento${n > 1 ? 's' : ''}` : S.rep.m === 'propinas' ? `${S.prop.calc.n} colaboradores · total a pagar ${fm(S.prop.calc.pagado)}` : `${n} persona${n > 1 ? 's' : ''}`;
  if (!await confirmar('Enviar a aprobación', `Se enviará <b>${mod}</b> de <b>${esc(U(S.unidad).nombre)}</b>, semana ${semanaTxt(S.semana)}, por <b>${fm(t)}</b> (${det}).<br><br>Mientras esté en aprobación no se podrá modificar.`, 'Enviar')) return;
  const args = { p_reporte: S.rep.rep.id };
  if (S.rep.m === 'propinas') {
    if (Math.abs(S.prop.calc.cuadre) > 0.009) return toast('El reparto no cuadra. Revise antes de enviar.');
    args.p_resultado = { calc: S.prop.calc, generado: new Date().toISOString() };
  }
  try { await q(sb.rpc('solicitar_aprobacion', args)); toast('Enviado a Gerencia General y Administración'); render(true); }
  catch (e) { toast(msgError(e)); }
}
async function aprobar() {
  if (!await confirmar('Aprobar', `Aprobar <b>${nomMod(S.rep.m, S.rep.cuenta)}</b> de <b>${esc(U(S.unidad).nombre)}</b>, semana ${semanaTxt(S.semana)}, por <b>${fm(S.rep.rep.total)}</b> como ${ROL[S.me.rol]}.`, 'Aprobar', 'ok')) return;
  try {
    const r = await q(sb.rpc('aprobar', { p_reporte: S.rep.rep.id }));
    toast(r === 'enviado' ? 'Aprobado por ambos. El reporte quedó cerrado.' : 'Aprobado. Falta la otra firma.', 5000);
    await render(true);
    // Con la segunda firma, el PDF sale por correo desde la dirección del gerente de la unidad.
    if (r === 'enviado' && estado() === 'enviado') enviarCorreo();
  } catch (e) { toast(msgError(e)); }
}
function devolver() {
  const d = dlg(`<form id="fV"><h2>Devolver al gerente</h2><p class="sm mut">El reporte vuelve a preparación para que el gerente lo corrija. Las firmas se reinician.</p>
    <label>Motivo<textarea id="vN" rows="3" required placeholder="Qué debe corregir"></textarea></label>
    <div class="row"><span class="sp"></span><button type="button" data-x>Cancelar</button><button class="d" id="vB">Devolver</button></div></form>`);
  $('#vN', d).focus();
  $('#fV', d).onsubmit = async (ev) => {
    ev.preventDefault(); const nota = $('#vN', d).value.trim();
    if (nota.length < 3) return toast('Escriba el motivo.');
    try { await q(sb.rpc('devolver', { p_reporte: S.rep.rep.id, p_nota: nota })); d.close(); toast('Reporte devuelto al gerente'); render(true); }
    catch (e) { toast(msgError(e)); }
  };
}

// ---------- PDF (gris, una hoja) ----------
const libs = {};
function cargarScript(src) {
  return libs[src] ||= new Promise((ok, mal) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => mal(new Error('No se pudo cargar el generador de PDF. Revise su conexión.')); document.head.appendChild(s); });
}

// Entrega el PDF: lo descarga, o lo devuelve como archivo para enviarlo por correo.
function entregarPdf(doc, archivo, modo) {
  const blob = doc.output('blob');
  if (modo === 'blob') return { blob, archivo };
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = archivo; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

// ---------- Funciones del servidor ----------
async function llamarFuncion(nombreFn, cuerpo) {
  const { data, error } = await sb.functions.invoke(nombreFn, { body: cuerpo });
  if (error) {
    let m = error.message;
    try { const j = await error.context?.json?.(); if (j?.error) m = j.error; } catch {}
    throw new Error(m);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}

// ---------- Envío del PDF aprobado por correo ----------
const pdfDe = (m) => ({ caja: pdfCaja, eventuales: pdfEventuales, propinas: pdfPropinas }[m]);
const aBase64 = (blob) => new Promise((ok, mal) => { const f = new FileReader(); f.onload = () => ok(String(f.result).split(',')[1]); f.onerror = () => mal(new Error('No se pudo leer el PDF.')); f.readAsDataURL(blob); });
let enviando = false;
async function enviarCorreo() {
  if (enviando || estado() !== 'enviado') return;
  enviando = true; $('#bMail') && ($('#bMail').disabled = true);
  try {
    const r = await pdfDe(S.rep.m)('blob');
    if (!r) throw new Error('No se pudo generar el PDF.');
    toast('Enviando el PDF por correo…', 15000);
    const d = await llamarFuncion('correo', { reporte_id: S.rep.rep.id, pdf: await aBase64(r.blob), archivo: r.archivo });
    toast(`PDF enviado por correo a ${d.para.length} destinatario${d.para.length === 1 ? '' : 's'}.`, 5000);
  } catch (e) {
    toast(`No se pudo enviar el correo: ${msgError(e)} Puede reenviarlo con el botón «Enviar PDF por correo».`, 9000);
  } finally { enviando = false; render(true); }
}
