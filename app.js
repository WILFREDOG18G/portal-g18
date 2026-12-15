// =====================================================================
// PORTAL G18 · Grupo Dieciocho · Aplicación (versión Supabase)
// Módulos de esta versión: acceso, inicio, caja menuda, eventuales, aprobaciones y usuarios.
// =====================================================================
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { SUPABASE_URL, SUPABASE_KEY, VERSION } from './config.js';

// Si llega desde el enlace de «olvidé mi contraseña», se recuerda antes de que la librería limpie la dirección.
const RECUP = /type=recovery/.test(location.hash + location.search);
const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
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
const MODULOS = { caja: { t: 'Caja menuda', tabla: 'caja_items' }, eventuales: { t: 'Eventuales', tabla: 'eventuales_items' } };
const VISTAS = ['inicio', 'caja', 'eventuales', 'aprobaciones', 'usuarios'];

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
  if (/password/i.test(m) && /least|short|weak/i.test(m)) return 'La contraseña es muy corta o débil: use al menos 8 caracteres.';
  if (/pwned|leaked|compromised/i.test(m)) return 'Esa contraseña apareció en filtraciones de internet. Elija otra.';
  return m.replace(/^ERROR:\s*/, '') || 'Ocurrió un error.';
}
async function q(p) { const { data, error } = await p; if (error) throw error; return data; }

// ---------- Estado ----------
const S = {
  user: null, me: null, unidades: [], dir: new Map(),
  unidad: null, semana: lunes(hoy()), vista: 'inicio',
  rep: null, recovery: false,
};
const esAdmin = () => ['gg', 'adm'].includes(S.me?.rol);
const nombre = (id) => (id && S.dir.get(id)?.nombre) || '—';
const U = (c) => S.unidades.find((u) => u.codigo === c);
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
  const al = () => { clearTimeout(tRT); tRT = setTimeout(() => { if (!$('dialog[open]')) render(true); }, 700); };
  canal = sb.channel('g18')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'reportes' }, al)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'caja_items' }, al)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'eventuales_items' }, al)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'aprobaciones' }, al)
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
async function salir() { try { await sb.auth.signOut(); } catch {} S.user = null; S.me = null; S.rep = null; S.semana = lunes(hoy()); S.vista = 'inicio'; proveedores = null; personas = null; location.hash = ''; pantallaLogin(); }

// ---------- Marco general ----------
function marco(contenido) {
  const tabs = [['inicio', 'Inicio'], ['caja', 'Caja menuda'], ['eventuales', 'Eventuales']];
  if (esAdmin()) tabs.push(['aprobaciones', 'Aprobaciones'], ['usuarios', 'Usuarios']);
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
    else if (S.vista === 'aprobaciones' && esAdmin()) html = await vistaAprobaciones();
    else if (S.vista === 'usuarios' && esAdmin()) html = await vistaUsuarios();
    else { S.vista = 'inicio'; html = await vistaInicio(); }
    $('#app').innerHTML = marco(html);
    enlazarMarco();
    enlazar[S.vista]?.();
  } catch (e) {
    $('#app').innerHTML = marco(`<div class="card"><p class="bad">${esc(msgError(e))}</p><button class="p" id="bRe">Reintentar</button></div>`);
    enlazarMarco(); $('#bRe').onclick = () => render();
  } finally {
    renderando = false;
    if (pendiente) { pendiente = false; render(true); }
  }
}
const enlazar = {};

function selectorUnidad() {
  const us = misUnidades();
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
async function vistaInicio() {
  const act = lunes(hoy()), ant = addD(act, -7);
  const us = misUnidades();
  const reps = await q(sb.from('v_reportes').select('id,modulo,unidad,semana,estado,total')
    .in('modulo', ['caja', 'eventuales']).in('semana', [ant, act]));
  const pend = esAdmin() ? await q(sb.from('v_reportes').select('id').eq('estado', 'revision')) : [];
  const fila = (u, m, k) => {
    const r = reps.find((x) => x.unidad === u.codigo && x.modulo === m && x.semana === k);
    const e = r ? r.estado : 'vacio';
    return `<tr class="click" data-u="${u.codigo}" data-m="${m}" data-k="${k}"><td data-l="Módulo">${MODULOS[m].t}</td><td data-l="Semana">${semanaTxt(k)}</td><td data-l="Estado">${chip(e)}</td><td class="n" data-l="Total">${r ? fm(r.total) : '—'}</td></tr>`;
  };
  return `<div class="grid">
    <div class="row"><div><h1>Hola, ${esc(S.me.nombre.split(' ')[0])}</h1><p class="mut">${new Intl.DateTimeFormat('es-PA', { timeZone: 'America/Panama', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date())}</p></div></div>
    ${esAdmin() && pend.length ? `<button class="note" id="irAp" style="text-align:start;min-height:0;border-width:0 0 0 3px"><b>${pend.length} reporte${pend.length > 1 ? 's' : ''} esperando aprobación.</b> Ver aprobaciones →</button>` : ''}
    <div class="grid g2">${us.map((u) => `<section class="card"><div class="row"><h2>${esc(u.nombre)}</h2><span class="sp"></span><span class="mut sm">Fondo de caja ${fm(u.caja_presupuesto)}</span></div>
      <table class="stack" style="margin-top:8px"><tbody>${fila(u, 'caja', act)}${fila(u, 'caja', ant)}${fila(u, 'eventuales', act)}${fila(u, 'eventuales', ant)}</tbody></table></section>`).join('')}</div></div>`;
}
enlazar.inicio = () => {
  $$('tr[data-u]').forEach((t) => (t.onclick = () => { S.unidad = t.dataset.u; S.semana = t.dataset.k; S.vista = t.dataset.m; location.hash = S.vista; render(); }));
  $('#irAp') && ($('#irAp').onclick = () => { S.vista = 'aprobaciones'; location.hash = 'aprobaciones'; render(); });
};

// ---------- Reporte semanal (común a todos los módulos) ----------
async function cargarRep(m, orden) {
  const rep = await q(sb.from('v_reportes').select('*').eq('modulo', m).eq('unidad', S.unidad).eq('semana', S.semana).maybeSingle());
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
  S.rep = { m, rep, items, hist, firmas };
  return S.rep;
}
const estado = () => S.rep?.rep?.estado || 'vacio';
const editable = () => ['vacio', 'borrador'].includes(estado()) && (esAdmin() || S.me.unidad === S.unidad);
const firmo = (n) => S.rep.firmas.find((f) => f.nivel === n);
const totalItems = () => r2(S.rep.items.reduce((s, i) => s + num(S.rep.m === 'caja' ? i.monto : i.total), 0));
async function idReporte() {
  return S.rep.rep?.id || q(sb.rpc('abrir_reporte', { p_modulo: S.rep.m, p_unidad: S.unidad, p_semana: S.semana }));
}

function encabezado(titulo) {
  const { rep } = S.rep, e = estado();
  return `<div class="row"><h1>${titulo}</h1><span class="sp"></span>${selectorUnidad()}${selectorSemana()}</div>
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
      <div class="row">
        ${ed && items.length ? '<button class="p" id="bSol">Enviar a aprobación</button>' : ''}
        ${puedoFirmar ? `<button class="ok" id="bApr">Aprobar como ${ROL[S.me.rol]}</button><button class="d" id="bDev">Devolver al gerente</button>` : ''}
        ${e === 'revision' && esAdmin() && firmo(S.me.rol) ? `<span class="mut sm">Usted ya aprobó. Falta ${firmo('gg') ? 'Administración' : 'Gerencia General'}.</span>` : ''}
        <span class="sp"></span>${items.length ? `<button id="bPdf">${e === 'enviado' ? 'Descargar PDF para imprimir' : 'Descargar PDF'}</button>` : ''}</div>
    </section>
    ${hist.length ? `<section class="card"><h2>Historial</h2><ul class="hist" style="margin-top:10px">${hist.map((h) => `<li><time>${ts(h.en)}</time><span>${esc(h.accion)}${h.por ? ` <span class="mut">· ${esc(nombre(h.por))}</span>` : ''}</span></li>`).join('')}</ul></section>` : ''}`;
}
function enlazarAprobacion(pdf) {
  $('#bSol') && ($('#bSol').onclick = solicitar);
  $('#bApr') && ($('#bApr').onclick = aprobar);
  $('#bDev') && ($('#bDev').onclick = devolver);
  $('#bPdf') && ($('#bPdf').onclick = pdf);
}

// ---------- Caja menuda ----------
async function vistaCaja() {
  if (!S.unidad) return '<div class="card">No tiene una unidad asignada.</div>';
  const { items } = await cargarRep('caja', ['fecha', 'creado_en']);
  const uni = U(S.unidad), b = num(uni?.caja_presupuesto);
  const t = totalItems(), saldo = r2(b - t), ed = editable();
  const porPago = {};
  items.forEach((i) => (porPago[i.forma_pago] = r2((porPago[i.forma_pago] || 0) + num(i.monto))));
  const fuera = (f) => f < S.semana || f > addD(S.semana, 6);
  return `<div class="grid">${encabezado('Caja menuda')}
    <div class="kpis">
      <div class="kpi hero"><span>Total reembolso</span><b>${fm(t)}</b></div>
      <div class="kpi"><span>${saldo < 0 ? 'Excedente' : 'Fondo a favor'}</span><b class="${saldo < 0 ? 'bad' : ''}">${fm(Math.abs(saldo))}</b></div>
      <div class="kpi"><span>Fondo de caja</span><b>${fm(b)}</b></div>
      <div class="kpi"><span>Documentos</span><b>${items.length}</b></div></div>
    <section class="card"><div class="row"><h2>Documentos de la semana</h2><span class="sp"></span>
      ${ed ? '<button class="p" id="bAdd">+ Agregar documento</button>' : ''}</div>
      ${items.length ? `<div class="scroll" style="margin-top:8px"><table class="stack docs"><thead><tr><th>Fecha</th><th>N.º doc.</th><th>Forma de pago</th><th>Proveedor</th><th>Descripción</th><th class="n">Monto</th>${ed ? '<th></th>' : ''}</tr></thead><tbody>
        ${items.map((i) => `<tr><td class="cF" data-l="Fecha">${fdl(i.fecha)} ${fuera(i.fecha) ? '<span class="tag" title="Fecha fuera de esta semana">otra semana</span>' : ''}</td><td class="cN" data-l="N.º doc." data-p="${esc(i.forma_pago)}">${esc(i.documento || '—')}</td><td class="cP" data-l="Forma de pago">${esc(i.forma_pago)}</td><td class="cV" data-l="Proveedor">${esc(i.proveedor)}</td><td class="cD" data-l="Descripción">${esc(i.descripcion)}</td><td class="n cM" data-l="Monto">${n2(i.monto)}</td>
          ${ed ? `<td class="cA"><div class="row" style="gap:4px;flex-wrap:nowrap"><button class="g i" data-ed="${i.id}">Editar</button><button class="g i d" data-del="${i.id}" aria-label="Eliminar">✕</button></div></td>` : ''}</tr>`).join('')}
        </tbody><tfoot><tr><td colspan="5">Total reembolso</td><td class="n">${n2(t)}</td>${ed ? '<td></td>' : ''}</tr></tfoot></table></div>
        <p class="mut sm" style="margin-top:8px">${Object.entries(porPago).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${esc(k)}: ${fm(v)}`).join(' · ')}</p>`
        : `<div class="empty">Aún no hay documentos registrados en esta semana.${ed ? '<br>Puede ir registrándolos día a día; todo queda guardado al instante.' : ''}</div>`}
    </section>
    ${seccionAprobacion()}
  </div>`;
}

enlazar.caja = () => {
  enlazarSelectores();
  $('#bAdd') && ($('#bAdd').onclick = () => dlgDoc());
  $$('[data-ed]').forEach((b) => (b.onclick = () => dlgDoc(S.rep.items.find((i) => i.id === b.dataset.ed))));
  $$('[data-del]').forEach((b) => (b.onclick = () => borrarDoc(S.rep.items.find((i) => i.id === b.dataset.del))));
  enlazarAprobacion(pdfCaja);
};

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

let proveedores = null;
async function listaProveedores() {
  if (proveedores?.u === S.unidad) return proveedores.l;
  try {
    const d = await q(sb.from('caja_items').select('proveedor, reportes!inner(unidad)').eq('reportes.unidad', S.unidad).limit(1000));
    proveedores = { u: S.unidad, l: [...new Set(d.map((x) => x.proveedor))].sort() };
  } catch { proveedores = { u: S.unidad, l: [] }; }
  return proveedores.l;
}

async function dlgDoc(it) {
  const uni = U(S.unidad), provs = await listaProveedores();
  const f0 = it?.fecha || (hoy() >= S.semana && hoy() <= addD(S.semana, 6) ? hoy() : S.semana);
  const d = dlg(`<form id="fD" novalidate><h2>${it ? 'Editar documento' : 'Agregar documento'}</h2>
    <div class="f2"><label>Fecha<input id="dF" type="date" value="${f0}" required></label>
      <label>N.º documento<input id="dN" value="${esc(it?.documento || '')}" placeholder="Factura o recibo"></label></div>
    <div class="f2"><label>Forma de pago<select id="dP">${uni.caja_formas_pago.map((p) => `<option ${p === (it?.forma_pago || 'Efectivo') ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></label>
      <label>Monto (B/.)<input id="dM" inputmode="decimal" value="${it ? n2(it.monto).replace(/,/g, '') : ''}" placeholder="0.00" required></label></div>
    <label>Proveedor<input id="dV" list="dlP" value="${esc(it?.proveedor || '')}" autocomplete="off" required></label>
    <datalist id="dlP">${provs.map((p) => `<option value="${esc(p)}">`).join('')}</datalist>
    <label>Descripción<input id="dD" value="${esc(it?.descripcion || '')}" required></label>
    <div class="row"><span class="sp"></span><button type="button" data-x>Cancelar</button><button class="p" id="dG">Guardar</button></div></form>`);
  $('#dM', d).focus();
  $('#fD', d).onsubmit = async (ev) => {
    ev.preventDefault();
    const fila = {
      fecha: $('#dF', d).value, documento: $('#dN', d).value.trim() || null, forma_pago: $('#dP', d).value,
      proveedor: $('#dV', d).value.trim().toUpperCase(), descripcion: $('#dD', d).value.trim().toUpperCase(), monto: r2(num($('#dM', d).value)),
    };
    if (!fila.fecha) return toast('Indique la fecha.');
    if (!(fila.monto > 0)) return toast('El monto debe ser mayor que cero.');
    if (!fila.proveedor || !fila.descripcion) return toast('Complete proveedor y descripción.');
    $('#dG', d).disabled = true;
    try {
      if (it) await q(sb.from('caja_items').update(fila).eq('id', it.id).select('id'));
      else await q(sb.from('caja_items').insert({ ...fila, reporte_id: await idReporte() }).select('id'));
      d.close(); toast(it ? 'Documento actualizado' : 'Documento guardado'); proveedores = null; render(true);
    } catch (e) { $('#dG', d).disabled = false; toast(msgError(e)); }
  };
}

async function borrarDoc(it) {
  if (!await confirmar('Eliminar documento', `¿Eliminar ${esc(it.proveedor)} · ${fm(it.monto)}?`, 'Eliminar', 'd')) return;
  try { const r = await q(sb.from('caja_items').delete().eq('id', it.id).select('id')); if (!r?.length) throw new Error('permission denied'); toast('Documento eliminado'); render(true); }
  catch (e) { toast(msgError(e)); }
}

// ---------- Acciones del flujo (comunes) ----------
async function solicitar() {
  const t = totalItems(), n = S.rep.items.length, mod = MODULOS[S.rep.m].t;
  const det = S.rep.m === 'caja' ? `${n} documento${n > 1 ? 's' : ''}` : `${n} persona${n > 1 ? 's' : ''}`;
  if (!await confirmar('Enviar a aprobación', `Se enviará <b>${mod}</b> de <b>${esc(U(S.unidad).nombre)}</b>, semana ${semanaTxt(S.semana)}, por <b>${fm(t)}</b> (${det}).<br><br>Mientras esté en aprobación no se podrá modificar.`, 'Enviar')) return;
  try { await q(sb.rpc('solicitar_aprobacion', { p_reporte: S.rep.rep.id })); toast('Enviado a Gerencia General y Administración'); render(true); }
  catch (e) { toast(msgError(e)); }
}
async function aprobar() {
  if (!await confirmar('Aprobar', `Aprobar <b>${MODULOS[S.rep.m].t}</b> de <b>${esc(U(S.unidad).nombre)}</b>, semana ${semanaTxt(S.semana)}, por <b>${fm(S.rep.rep.total)}</b> como ${ROL[S.me.rol]}.`, 'Aprobar', 'ok')) return;
  try {
    const r = await q(sb.rpc('aprobar', { p_reporte: S.rep.rep.id }));
    toast(r === 'enviado' ? 'Aprobado por ambos. El reporte quedó cerrado y enviado a Administración.' : 'Aprobado. Falta la otra firma.', 5000);
    render(true);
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

// ---------- Eventuales ----------
const DK = ['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom'];
const DC = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const atrasado = (i) => !!i.semana_trabajada;
const nDias = (i) => DK.filter((k) => num(i[k]) > 0).length;
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
const diasTxt = (i) => { const base = i.semana_trabajada || S.semana; return DK.map((k, j) => (num(i[k]) > 0 ? `${DC[j]} ${pd(addD(base, j)).getUTCDate()}` : null)).filter(Boolean).join(', '); };

async function vistaEventuales() {
  if (!S.unidad) return '<div class="card">No tiene una unidad asignada.</div>';
  const { items } = await cargarRep('eventuales', ['nombre', 'creado_en']);
  const ed = editable(), t = totalItems();
  const suma = (f) => r2(items.filter(f).reduce((s, i) => s + num(i.total), 0));
  const oc = suma((i) => i.tipo !== 'Profesional'), pr = suma((i) => i.tipo === 'Profesional');
  const porPago = {}; items.forEach((i) => (porPago[i.forma_pago] = r2((porPago[i.forma_pago] || 0) + num(i.total))));
  const porArea = {}; items.forEach((i) => (porArea[i.area] = r2((porArea[i.area] || 0) + num(i.total))));
  const normales = items.filter((i) => !atrasado(i)), atr = items.filter(atrasado);
  const totDia = (k) => r2(normales.reduce((s, i) => s + num(i[k]), 0));
  const fila = (i) => `<tr><td class="eN" data-l="Nombre"><b>${esc(i.nombre)}</b>${i.cedula ? ` <span class="mut xs">${esc(i.cedula)}</span>` : ''}<div class="mut xs">${esc(i.area)} · ${esc(i.actividad || '—')}${i.observaciones ? ' · ' + esc(i.observaciones) : ''}</div>
      ${atrasado(i) ? `<div class="xs"><span class="tag">pago atrasado</span> Semana ${semanaTxt(i.semana_trabajada)}: ${esc(diasTxt(i))} · ${esc(i.justificacion)}</div>` : `<div class="eMob">${esc(diasTxt(i))}</div>`}
      <div class="eMob mut">${nDias(i)} día${nDias(i) === 1 ? '' : 's'} · ${esc(i.tipo)} · ${esc(i.forma_pago)}</div></td>
    ${DK.map((k, j) => `<td class="n eD" data-l="${DC[j]}">${atrasado(i) ? '' : num(i[k]) ? n2(i[k]).replace('.00', '') : ''}</td>`).join('')}
    <td class="n eX" data-l="Días">${nDias(i)}</td><td class="eX" data-l="Tipo">${esc(i.tipo)}</td><td class="eX" data-l="Pago">${esc(i.forma_pago)}</td><td class="n eT" data-l="Total"><b>${n2(i.total)}</b></td>
    ${ed ? `<td class="cA"><div class="row" style="gap:4px;flex-wrap:nowrap"><button class="g i" data-ee="${i.id}">Editar</button><button class="g i d" data-ex="${i.id}" aria-label="Eliminar">✕</button></div></td>` : ''}</tr>`;
  return `<div class="grid">${encabezado('Eventuales')}
    <div class="kpis">
      <div class="kpi hero"><span>Total a pagar</span><b>${fm(t)}</b></div>
      <div class="kpi"><span>Servicios ocasionales</span><b>${fm(oc)}</b></div>
      <div class="kpi"><span>Servicios profesionales</span><b>${fm(pr)}</b></div>
      <div class="kpi"><span>Personas</span><b>${items.length}</b></div></div>
    ${items.length ? `<p class="mut sm">Por forma de pago: ${Object.entries(porPago).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<b>${esc(k)}</b> ${fm(v)}`).join(' · ')} &nbsp;|&nbsp; Por área: ${Object.entries(porArea).map(([k, v]) => `${esc(k)} ${fm(v)}`).join(' · ')}</p>` : ''}
    <section class="card"><div class="row"><h2>Personal eventual de la semana</h2><span class="sp"></span>
      ${ed ? '<button class="p" id="bAddE">+ Registrar eventual</button>' : ''}</div>
      ${items.length ? `<div class="scroll" style="margin-top:8px"><table class="stack ev"><thead><tr><th>Nombre</th>${DC.map((d, j) => `<th class="n">${d}<br><span class="xs">${pd(addD(S.semana, j)).getUTCDate()}</span></th>`).join('')}<th class="n">Días</th><th>Tipo</th><th>Pago</th><th class="n">Total</th>${ed ? '<th></th>' : ''}</tr></thead>
        <tbody>${normales.map(fila).join('')}${atr.map(fila).join('')}</tbody>
        <tfoot><tr><td>Total por día</td>${DK.map((k) => `<td class="n">${totDia(k) ? n2(totDia(k)) : ''}</td>`).join('')}<td class="n">${items.reduce((s, i) => s + nDias(i), 0)}</td><td></td><td></td><td class="n">${n2(t)}</td>${ed ? '<td></td>' : ''}</tr></tfoot></table></div>
        ${atr.length ? '<p class="mut xs" style="margin-top:6px">Los pagos atrasados se incluyen en el total de la semana, pero no en el total por día.</p>' : ''}`
        : `<div class="empty">Aún no hay eventuales registrados en esta semana.${ed ? '<br>Puede registrarlos día a día: si la persona ya está en la semana, el día se agrega a su misma línea.' : ''}</div>`}
    </section>
    ${seccionAprobacion()}
  </div>`;
}
enlazar.eventuales = () => {
  enlazarSelectores();
  $('#bAddE') && ($('#bAddE').onclick = () => dlgEventual());
  $$('[data-ee]').forEach((b) => (b.onclick = () => dlgEventual(S.rep.items.find((i) => i.id === b.dataset.ee))));
  $$('[data-ex]').forEach((b) => (b.onclick = () => borrarEventual(S.rep.items.find((i) => i.id === b.dataset.ex))));
  enlazarAprobacion(pdfEventuales);
};

let personas = null;
async function listaPersonas() {
  if (personas?.u === S.unidad) return personas.m;
  const m = new Map();
  try {
    const d = await q(sb.from('eventuales_items').select('nombre,cedula,area,actividad,tipo,forma_pago,creado_en, reportes!inner(unidad)').eq('reportes.unidad', S.unidad).order('creado_en', { ascending: false }).limit(800));
    d.forEach((x) => { const k = norm(x.nombre); if (!m.has(k)) m.set(k, x); });
  } catch {}
  personas = { u: S.unidad, m };
  return m;
}

async function dlgEventual(it) {
  const uni = U(S.unidad), pers = await listaPersonas();
  const tarifas = (uni.ev_tarifas?.length ? uni.ev_tarifas : [15, 25, 30, 35, 40]).map(Number);
  const areas = uni.ev_areas?.length ? uni.ev_areas : ['Front', 'Cocina / Sushi / Steward'];
  const pagos = uni.ev_formas_pago?.length ? uni.ev_formas_pago : ['ACH', 'Efectivo', 'Yappy'];
  const hoyIdx = hoy() >= S.semana && hoy() <= addD(S.semana, 6) ? DK[(pd(hoy()).getUTCDay() + 6) % 7] : null;
  const sem = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => addD(S.semana, -7 * n));
  const opt = (v) => { const vs = [...new Set([...tarifas, num(v)].filter((x) => x > 0))].sort((a, b) => a - b); return `<option value="">—</option>${vs.map((x) => `<option value="${x}" ${num(v) === x ? 'selected' : ''}>${x}</option>`).join('')}<option value="otro">Otro…</option>`; };
  const d = dlg(`<form id="fE" novalidate><h2>${it ? 'Editar eventual' : 'Registrar eventual'}</h2>
    <div class="f2"><label>Nombre y apellido<input id="eN" list="dlE" value="${esc(it?.nombre || '')}" autocomplete="off" required></label>
      <label>Cédula<input id="eC" value="${esc(it?.cedula || '')}" placeholder="Opcional"></label></div>
    <datalist id="dlE">${[...pers.values()].map((p) => `<option value="${esc(p.nombre)}">`).join('')}</datalist>
    <div class="f2"><label>Área<select id="eA">${areas.map((a) => `<option ${a === it?.area ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select></label>
      <label>Actividad realizada<input id="eT" value="${esc(it?.actividad || '')}" placeholder="Ej.: apoyo en part time"></label></div>
    <div class="f2"><label>Tipo de servicio<select id="eS">${['Ocasional', 'Profesional'].map((x) => `<option ${x === (it?.tipo || 'Ocasional') ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
      <label>Forma de pago<select id="eP">${pagos.map((x) => `<option ${x === (it?.forma_pago || 'ACH') ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label></div>
    <label style="flex-direction:row;display:flex;gap:8px;align-items:center;color:var(--ink)"><input type="checkbox" id="eR" style="width:auto" ${it?.semana_trabajada ? 'checked' : ''}> Pago de una semana anterior (olvido u ocasión especial)</label>
    <div id="eRbox" class="f2" ${it?.semana_trabajada ? '' : 'hidden'}><label>Semana trabajada<select id="eW">${sem.map((w) => `<option value="${w}" ${w === it?.semana_trabajada ? 'selected' : ''}>${semanaTxt(w)}</option>`).join('')}</select></label>
      <label>Justificación<input id="eJ" value="${esc(it?.justificacion || '')}" placeholder="Por qué se paga en esta semana"></label></div>
    <div><p class="mut sm" id="eDl">Monto por día (B/.)</p><div class="dias7" id="eDias">${DK.map((k, j) => `<label>${DC[j]} <span class="xs" data-dn="${j}">${pd(addD(it?.semana_trabajada || S.semana, j)).getUTCDate()}</span><select data-k="${k}">${opt(it ? it[k] : (k === hoyIdx && !it ? '' : ''))}</select></label>`).join('')}</div></div>
    <label>Observaciones<input id="eO" value="${esc(it?.observaciones || '')}" placeholder="Opcional"></label>
    <p class="sm" id="eTot"></p>
    <div class="row"><span class="sp"></span><button type="button" data-x>Cancelar</button><button class="p" id="eG">Guardar</button></div></form>`);
  const sumar = () => { const t = $$('[data-k]', d).reduce((s, x) => s + num(x.value), 0); $('#eTot', d).innerHTML = `Total: <b>${fm(t)}</b> · ${$$('[data-k]', d).filter((x) => num(x.value) > 0).length} día(s)`; };
  const fechas = () => { const base = $('#eR', d).checked ? $('#eW', d).value : S.semana; $$('[data-dn]', d).forEach((s) => (s.textContent = pd(addD(base, +s.dataset.dn)).getUTCDate())); };
  $$('[data-k]', d).forEach((s) => (s.onchange = () => {
    if (s.value === 'otro') { const v = num(prompt('Monto para este día (B/.)', '')); if (v > 0) { const o = document.createElement('option'); o.value = v; o.textContent = v; o.selected = true; s.insertBefore(o, s.lastElementChild); } else s.value = ''; }
    sumar();
  }));
  $('#eR', d).onchange = () => { $('#eRbox', d).hidden = !$('#eR', d).checked; fechas(); };
  $('#eW', d).onchange = fechas;
  $('#eN', d).oninput = () => { const p = pers.get(norm($('#eN', d).value)); if (p && !it) { $('#eC', d).value ||= p.cedula || ''; $('#eA', d).value = p.area; $('#eT', d).value ||= p.actividad || ''; $('#eS', d).value = p.tipo; $('#eP', d).value = p.forma_pago; } };
  sumar(); $('#eN', d).focus();
  $('#fE', d).onsubmit = async (ev) => {
    ev.preventDefault();
    const fila = {
      nombre: $('#eN', d).value.trim().toUpperCase().replace(/\s+/g, ' '), cedula: $('#eC', d).value.trim() || null, area: $('#eA', d).value,
      actividad: $('#eT', d).value.trim().toUpperCase() || null, tipo: $('#eS', d).value, forma_pago: $('#eP', d).value,
      observaciones: $('#eO', d).value.trim() || null,
      semana_trabajada: $('#eR', d).checked ? $('#eW', d).value : null, justificacion: $('#eR', d).checked ? $('#eJ', d).value.trim() : null,
    };
    DK.forEach((k) => (fila[k] = r2(num($(`[data-k="${k}"]`, d).value))));
    if (fila.nombre.length < 3) return toast('Escriba el nombre y apellido.');
    if (!DK.some((k) => fila[k] > 0)) return toast('Indique al menos un día con monto.');
    if (fila.semana_trabajada && fila.justificacion.length < 3) return toast('Escriba la justificación del pago atrasado.');
    // Si la persona ya tiene línea en esta semana (y no es pago atrasado), se une a esa misma línea.
    const igual = !it && S.rep.items.find((x) => norm(x.nombre) === norm(fila.nombre) && (x.semana_trabajada || null) === fila.semana_trabajada);
    $('#eG', d).disabled = true;
    try {
      if (igual) {
        const choque = DK.filter((k) => fila[k] > 0 && num(igual[k]) > 0);
        if (choque.length && !confirm(`${fila.nombre} ya tiene registrado ${choque.map((k) => DC[DK.indexOf(k)]).join(', ')}. ¿Reemplazar esos montos?`)) { $('#eG', d).disabled = false; return; }
        const upd = {}; DK.forEach((k) => { if (fila[k] > 0) upd[k] = fila[k]; });
        await q(sb.from('eventuales_items').update(upd).eq('id', igual.id).select('id'));
        d.close(); toast(`Se agregó a la línea de ${fila.nombre} en esta semana`);
      } else if (it) {
        await q(sb.from('eventuales_items').update(fila).eq('id', it.id).select('id'));
        d.close(); toast('Eventual actualizado');
      } else {
        await q(sb.from('eventuales_items').insert({ ...fila, reporte_id: await idReporte() }).select('id'));
        d.close(); toast('Eventual registrado');
      }
      personas = null; render(true);
    } catch (e) { $('#eG', d).disabled = false; toast(msgError(e)); }
  };
}
async function borrarEventual(it) {
  if (!await confirmar('Eliminar registro', `¿Eliminar a ${esc(it.nombre)} (${fm(it.total)}) de esta semana?`, 'Eliminar', 'd')) return;
  try { const r = await q(sb.from('eventuales_items').delete().eq('id', it.id).select('id')); if (!r?.length) throw new Error('permission denied'); toast('Registro eliminado'); render(true); }
  catch (e) { toast(msgError(e)); }
}

// ---------- PDF (gris, una hoja) ----------
const libs = {};
function cargarScript(src) {
  return libs[src] ||= new Promise((ok, mal) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => mal(new Error('No se pudo cargar el generador de PDF. Revise su conexión.')); document.head.appendChild(s); });
}
async function pdfCaja() {
  toast('Generando PDF…');
  try {
    await cargarScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
    await cargarScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js');
  } catch (e) { return toast(e.message); }
  const { rep, items, firmas } = S.rep, uni = U(S.unidad), e = estado();
  const b = num(uni.caja_presupuesto), t = r2(items.reduce((s, i) => s + num(i.monto), 0)), sal = r2(b - t);
  const porPago = {}; items.forEach((i) => (porPago[i.forma_pago] = r2((porPago[i.forma_pago] || 0) + num(i.monto))));
  const f = (n) => firmas.find((x) => x.nivel === n);
  const { jsPDF } = window.jspdf; const GR = [105, 105, 105], GL = [238, 238, 238], R = { halign: 'right' };
  const build = (fs) => {
    const doc = new jsPDF({ unit: 'pt', format: 'letter' });
    const W = doc.internal.pageSize.getWidth(), M = 30, half = (W - 2 * M - 14) / 2;
    const base = { theme: 'grid', styles: { fontSize: fs, cellPadding: Math.max(1.5, fs / 4), lineColor: [215, 215, 215], lineWidth: 0.4, textColor: 30 },
      headStyles: { fillColor: GR, textColor: 255, fontStyle: 'bold' }, footStyles: { fillColor: GL, textColor: 20, fontStyle: 'bold' }, alternateRowStyles: { fillColor: [248, 248, 248] } };
    doc.setFillColor(...GR); doc.rect(0, 0, W, 56, 'F'); doc.setTextColor(255);
    doc.setFontSize(15); doc.text(`Caja menuda · ${uni.nombre}`, M, 23);
    doc.setFontSize(8.5); doc.text(uni.razon_social || 'Grupo Dieciocho', M, 37);
    doc.text(`Semana ${semanaTxt(S.semana)} · ${ESTADO[e]}`, M, 48);
    let y0 = 68;
    if (e !== 'enviado') { doc.setFontSize(9); doc.setTextColor(179, 38, 30); doc.text(e === 'revision' ? 'EN APROBACIÓN' : 'BORRADOR · PENDIENTE DE APROBACIÓN', W - M, y0, { align: 'right' }); y0 += 8; }
    doc.setTextColor(20);
    doc.autoTable({ ...base, startY: y0, margin: { left: M }, tableWidth: half, head: [['Resumen', '']],
      body: [['Fondo de caja', fm(b)], ['Total reembolso', fm(t)], ['N.º de documentos', String(items.length)]],
      foot: [[sal < 0 ? 'Excedente' : 'Fondo a favor', { content: fm(Math.abs(sal)), styles: R }]], columnStyles: { 1: R } });
    const yL = doc.lastAutoTable.finalY;
    doc.autoTable({ ...base, startY: y0, margin: { left: M + half + 14 }, tableWidth: half, head: [['Por forma de pago', '']],
      body: Object.entries(porPago).sort((a, c) => c[1] - a[1]).map(([c, v]) => [c, n2(v)]), foot: [['Total', { content: n2(t), styles: R }]], columnStyles: { 1: R } });
    doc.autoTable({ ...base, startY: Math.max(yL, doc.lastAutoTable.finalY) + 10, margin: { left: M, right: M },
      head: [['Fecha', 'N.º documento', 'Forma de pago', 'Proveedor', 'Descripción', { content: 'Monto', styles: { halign: 'right' } }]],
      body: items.map((i) => [fdl(i.fecha), i.documento || '—', i.forma_pago, i.proveedor, i.descripcion, n2(i.monto)]),
      foot: [['', '', '', '', 'Total reembolso', { content: n2(t), styles: R }], ['', '', '', '', sal < 0 ? 'Excedente' : 'Fondo a favor', { content: n2(Math.abs(sal)), styles: R }]],
      columnStyles: { 0: { cellWidth: 58 }, 1: { cellWidth: 62 }, 2: { cellWidth: 62 }, 5: { halign: 'right', fontStyle: 'bold', cellWidth: 58 } } });
    doc.autoTable({ ...base, startY: doc.lastAutoTable.finalY + 10, margin: { left: M, right: M }, head: [['Aprobaciones', 'Nombre', 'Fecha']],
      body: [['Realizado por (Gerente de unidad)', rep?.solicitado_en ? nombre(rep.solicitado_por) : '—', rep?.solicitado_en ? ts(rep.solicitado_en) : '—'],
        ['Gerencia General', f('gg') ? 'Aprobado · ' + nombre(f('gg').por) : 'PENDIENTE', f('gg') ? ts(f('gg').en) : '—'],
        ['Administración', f('adm') ? 'Aprobado · ' + nombre(f('adm').por) : 'PENDIENTE', f('adm') ? ts(f('adm').en) : '—']] });
    doc.setFontSize(7); doc.setTextColor(140); doc.text(`Portal G18 · generado ${ts(new Date().toISOString())}`, M, doc.internal.pageSize.getHeight() - 16);
    return doc;
  };
  let doc; for (const fs of [9, 8.5, 8, 7.5, 7, 6.5, 6, 5.5]) { doc = build(fs); if (doc.getNumberOfPages() === 1) break; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(doc.output('blob'));
  a.download = `Caja menuda ${uni.nombre} semana ${S.semana}.pdf`; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

async function pdfEventuales() {
  toast('Generando PDF…');
  try {
    await cargarScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
    await cargarScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js');
  } catch (e) { return toast(e.message); }
  const { rep } = S.rep, uni = U(S.unidad), e = estado();
  const items = [...S.rep.items.filter((i) => !atrasado(i)), ...S.rep.items.filter(atrasado)];
  const t = totalItems(), f = (n) => firmo(n);
  const grp = (fn) => { const o = {}; items.forEach((i) => { const k = fn(i) || '—'; o[k] = r2((o[k] || 0) + num(i.total)); }); return o; };
  const oc = r2(items.filter((i) => i.tipo !== 'Profesional').reduce((s, i) => s + num(i.total), 0)), pr = r2(t - oc);
  const totDia = (k) => r2(items.filter((i) => !atrasado(i)).reduce((s, i) => s + num(i[k]), 0));
  const hayAtr = items.some(atrasado);
  const { jsPDF } = window.jspdf; const GR = [105, 105, 105], GL = [238, 238, 238], R = { halign: 'right' }, C = { halign: 'center' };
  const build = (fs) => {
    const doc = new jsPDF({ unit: 'pt', format: 'letter', orientation: 'landscape' });
    const W = doc.internal.pageSize.getWidth(), M = 30, th = (W - 2 * M - 20) / 3;
    const base = { theme: 'grid', styles: { fontSize: fs, cellPadding: Math.max(1.5, fs / 4), lineColor: [215, 215, 215], lineWidth: 0.4, textColor: 30 },
      headStyles: { fillColor: GR, textColor: 255, fontStyle: 'bold' }, footStyles: { fillColor: GL, textColor: 20, fontStyle: 'bold' }, alternateRowStyles: { fillColor: [248, 248, 248] } };
    doc.setFillColor(...GR); doc.rect(0, 0, W, 56, 'F'); doc.setTextColor(255);
    doc.setFontSize(15); doc.text(`Eventuales · ${uni.nombre}`, M, 23);
    doc.setFontSize(8.5); doc.text(uni.razon_social || 'Grupo Dieciocho', M, 37);
    doc.text(`Semana ${semanaTxt(S.semana)} · ${ESTADO[e]}`, M, 48);
    let y0 = 68;
    if (e !== 'enviado') { doc.setFontSize(9); doc.setTextColor(179, 38, 30); doc.text(e === 'revision' ? 'EN APROBACIÓN' : 'BORRADOR · PENDIENTE DE APROBACIÓN', W - M, y0, { align: 'right' }); y0 += 8; }
    doc.setTextColor(20);
    const tb3 = (x, h, rows) => { doc.autoTable({ ...base, startY: y0, margin: { left: M + x * (th + 10) }, tableWidth: th, head: [[h, '']], body: rows, foot: [['Total', { content: fm(t), styles: R }]], columnStyles: { 1: R } }); return doc.lastAutoTable.finalY; };
    const yL = Math.max(
      tb3(0, 'Por área', Object.entries(grp((i) => i.area)).map(([k, v]) => [k, n2(v)])),
      tb3(1, 'Por tipo de servicio', [['Servicios ocasionales', n2(oc)], ['Servicios profesionales', n2(pr)]]),
      tb3(2, 'Por forma de pago', Object.entries(grp((i) => i.forma_pago)).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, n2(v)])));
    const dh = DC.map((dd, j) => ({ content: `${dd}\n${pd(addD(S.semana, j)).getUTCDate()}`, styles: C }));
    const dc = {}; for (let j = 0; j < 7; j++) dc[4 + j] = { halign: 'center', cellWidth: 30 };
    doc.autoTable({ ...base, startY: yL + 10, margin: { left: M, right: M },
      head: [[{ content: 'N.º', styles: C }, 'Nombre y apellido', 'Área', 'Actividad realizada', ...dh, { content: 'Días', styles: C }, { content: 'Serv.\nocasional', styles: R }, { content: 'Serv.\nprofesional', styles: R }, 'Pago']],
      body: items.map((i, j) => { const a = atrasado(i); return [String(j + 1) + (a ? ' (*)' : ''), i.nombre + (i.cedula ? '\n' + i.cedula : ''), i.area,
        [i.actividad, i.observaciones, a ? `(*) Semana ${semanaTxt(i.semana_trabajada)}: ${diasTxt(i)} · ${i.justificacion}` : ''].filter(Boolean).join(' · '),
        ...DK.map((k) => (!a && num(i[k]) ? n2(i[k]).replace('.00', '') : '')), String(nDias(i)),
        i.tipo !== 'Profesional' ? n2(i.total) : '', i.tipo === 'Profesional' ? n2(i.total) : '', i.forma_pago]; }),
      foot: [['', '', '', 'Total por día', ...DK.map((k) => ({ content: totDia(k) ? n2(totDia(k)) : '', styles: C })), { content: String(items.reduce((s, i) => s + nDias(i), 0)), styles: C }, { content: n2(oc), styles: R }, { content: n2(pr), styles: R }, { content: n2(t), styles: R }]],
      headStyles: { fillColor: GR, textColor: 255, fontStyle: 'bold', valign: 'middle' },
      columnStyles: { 0: { cellWidth: 26, halign: 'center' }, ...dc, 11: { halign: 'center', cellWidth: 28 }, 12: R, 13: R } });
    if (hayAtr) { doc.setFontSize(Math.max(6, fs - 1)); doc.setTextColor(120); doc.text('(*) Pago de una semana anterior, incluido en este reporte con justificación. No suma en el total por día.', M, doc.lastAutoTable.finalY + 10); doc.setTextColor(20); doc.lastAutoTable.finalY += 8; }
    doc.autoTable({ ...base, startY: doc.lastAutoTable.finalY + 10, margin: { left: M, right: M }, head: [['Aprobaciones', 'Nombre', 'Fecha']],
      body: [['Realizado por (Gerente de unidad)', rep?.solicitado_en ? nombre(rep.solicitado_por) : '—', rep?.solicitado_en ? ts(rep.solicitado_en) : '—'],
        ['Gerencia General', f('gg') ? 'Aprobado · ' + nombre(f('gg').por) : 'PENDIENTE', f('gg') ? ts(f('gg').en) : '—'],
        ['Administración', f('adm') ? 'Aprobado · ' + nombre(f('adm').por) : 'PENDIENTE', f('adm') ? ts(f('adm').en) : '—']] });
    doc.setFontSize(7); doc.setTextColor(140); doc.text(`Portal G18 · generado ${ts(new Date().toISOString())}`, M, doc.internal.pageSize.getHeight() - 14);
    return doc;
  };
  let doc; for (const fs of [9, 8.5, 8, 7.5, 7, 6.5, 6, 5.5, 5]) { doc = build(fs); if (doc.getNumberOfPages() === 1) break; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(doc.output('blob'));
  a.download = `Eventuales ${uni.nombre} semana ${S.semana}.pdf`; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

// ---------- Aprobaciones (Gerencia General y Administración) ----------
const MOD = { caja: 'Caja menuda', propinas: 'Propinas', eventuales: 'Eventuales' };
async function vistaAprobaciones() {
  const [pend, rec] = await Promise.all([
    q(sb.from('v_reportes').select('id,modulo,unidad,semana,estado,total,solicitado_por,solicitado_en,aprobado_gg,aprobado_adm').eq('estado', 'revision').order('solicitado_en')),
    q(sb.from('v_reportes').select('id,modulo,unidad,semana,estado,total,enviado_en').eq('estado', 'enviado').order('enviado_en', { ascending: false }).limit(10)),
  ]);
  const mia = (r) => (S.me.rol === 'gg' ? r.aprobado_gg : r.aprobado_adm);
  return `<div class="grid"><h1>Aprobaciones</h1>
    <section class="card"><h2>Pendientes</h2>
      ${pend.length ? `<div class="scroll"><table class="stack" style="margin-top:8px"><thead><tr><th>Unidad</th><th>Módulo</th><th>Semana</th><th>Solicitado</th><th>Firmas</th><th class="n">Total</th></tr></thead><tbody>
      ${pend.map((r) => `<tr class="click" data-id="${r.id}" data-m="${r.modulo}" data-u="${r.unidad}" data-k="${r.semana}"><td data-l="Unidad"><b>${esc(r.unidad)}</b></td><td data-l="Módulo">${MOD[r.modulo]}</td><td data-l="Semana">${semanaTxt(r.semana)}</td>
        <td data-l="Solicitado">${esc(nombre(r.solicitado_por))} <span class="mut xs">${ts(r.solicitado_en)}</span></td>
        <td data-l="Firmas">${r.aprobado_gg ? '✓' : '○'} GG · ${r.aprobado_adm ? '✓' : '○'} Adm ${mia(r) ? '' : '<span class="tag">falta su firma</span>'}</td><td class="n" data-l="Total">${fm(r.total)}</td></tr>`).join('')}
      </tbody></table></div>` : '<div class="empty">No hay reportes esperando aprobación.</div>'}</section>
    <section class="card"><h2>Aprobados recientemente</h2>
      ${rec.length ? `<div class="scroll"><table class="stack" style="margin-top:8px"><tbody>${rec.map((r) => `<tr class="click" data-id="${r.id}" data-m="${r.modulo}" data-u="${r.unidad}" data-k="${r.semana}"><td data-l="Unidad"><b>${esc(r.unidad)}</b></td><td data-l="Módulo">${MOD[r.modulo]}</td><td data-l="Semana">${semanaTxt(r.semana)}</td><td data-l="Aprobado">${ts(r.enviado_en)}</td><td class="n" data-l="Total">${fm(r.total)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Todavía no hay reportes aprobados.</div>'}</section></div>`;
}
enlazar.aprobaciones = () => {
  $$('tr[data-id]').forEach((t) => (t.onclick = () => {
    if (!MODULOS[t.dataset.m]) return toast(`${MOD[t.dataset.m]} todavía no está disponible en esta versión.`);
    S.unidad = t.dataset.u; S.semana = t.dataset.k; S.vista = t.dataset.m; location.hash = S.vista; render();
  }));
};

// ---------- Usuarios (Gerencia General y Administración) ----------
async function vistaUsuarios() {
  const us = await q(sb.from('perfiles').select('*').order('rol').order('nombre'));
  S.usuarios = us;
  return `<div class="grid"><div class="row"><h1>Usuarios</h1><span class="sp"></span><button class="p" id="bNu">+ Nuevo usuario</button></div>
    <section class="card"><div class="scroll"><table class="stack"><thead><tr><th>Nombre</th><th>Correo</th><th>Rol</th><th>Unidad</th><th>WhatsApp</th><th>Estado</th><th></th></tr></thead><tbody>
    ${us.map((u) => `<tr><td data-l="Nombre"><b>${esc(u.nombre)}</b> <span class="mut xs">${esc(u.usuario)}</span></td><td data-l="Correo">${esc(u.email || '—')}</td><td data-l="Rol">${ROL[u.rol]}</td><td data-l="Unidad">${esc(u.unidad || 'Todas')}</td>
      <td data-l="WhatsApp">${esc(u.telefono || '—')}</td><td data-l="Estado">${u.activo ? '<span class="ok">Activo</span>' : '<span class="mut">Inactivo</span>'}</td>
      <td><div class="row" style="gap:4px;flex-wrap:nowrap">${u.id === S.me.id || (u.rol === 'gg' && S.me.rol !== 'gg') ? '' : `<button class="g i" data-ue="${u.id}">Editar</button><button class="g i" data-ur="${u.id}">Restablecer clave</button>`}</div></td></tr>`).join('')}
    </tbody></table></div></section>
    <p class="mut sm">Al crear un usuario o restablecer su clave, el sistema genera una contraseña temporal. Entréguela a la persona: al ingresar por primera vez deberá crear la suya.</p></div>`;
}
enlazar.usuarios = () => {
  $('#bNu').onclick = () => dlgUsuario();
  $$('[data-ue]').forEach((b) => (b.onclick = () => dlgUsuario(S.usuarios.find((u) => u.id === b.dataset.ue))));
  $$('[data-ur]').forEach((b) => (b.onclick = () => restablecer(S.usuarios.find((u) => u.id === b.dataset.ur))));
};

async function llamarUsuarios(cuerpo) {
  const { data, error } = await sb.functions.invoke('usuarios', { body: cuerpo });
  if (error) {
    let m = error.message;
    try { const j = await error.context?.json?.(); if (j?.error) m = j.error; } catch {}
    throw new Error(m);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}
function mostrarClave(titulo, email, clave) {
  dlg(`<form method="dialog"><h2>${titulo}</h2><p>Entregue estos datos a la persona. La contraseña temporal solo se muestra esta vez.</p>
    <div class="card" style="box-shadow:none"><p class="mut sm">Correo</p><p><b>${esc(email)}</b></p><p class="mut sm" style="margin-top:8px">Contraseña temporal</p><p style="font-size:22px;letter-spacing:1px"><b id="cT">${esc(clave)}</b></p></div>
    <p class="mut sm">Enlace del portal: <b>${esc(location.origin)}</b></p>
    <div class="row"><span class="sp"></span><button type="button" id="cCp">Copiar</button><button class="p" data-x>Listo</button></div></form>`, (d) => {
    $('#cCp', d).onclick = async () => { try { await navigator.clipboard.writeText(`Portal G18: ${location.origin}\nCorreo: ${email}\nContraseña temporal: ${clave}`); toast('Copiado'); } catch { toast('No se pudo copiar'); } };
  });
}
function dlgUsuario(u) {
  const roles = S.me.rol === 'gg' ? ['gerente', 'adm', 'gg'] : ['gerente', 'adm'];
  const d = dlg(`<form id="fU" novalidate><h2>${u ? 'Editar usuario' : 'Nuevo usuario'}</h2>
    <div class="f2"><label>Nombre completo<input id="uN" value="${esc(u?.nombre || '')}" required></label>
      <label>Usuario (corto)<input id="uU" value="${esc(u?.usuario || '')}" ${u ? 'disabled' : ''} placeholder="jairo" autocapitalize="none"></label></div>
    <label>Correo${u ? ' <span class="xs">(no se cambia aquí)</span>' : ''}<input id="uE" type="email" value="${esc(u?.email || '')}" ${u ? 'disabled' : ''} required></label>
    <div class="f2"><label>Rol<select id="uR">${roles.map((r) => `<option value="${r}" ${r === (u?.rol || 'gerente') ? 'selected' : ''}>${ROL[r]}</option>`).join('')}</select></label>
      <label>Unidad<select id="uX">${S.unidades.map((x) => `<option value="${x.codigo}" ${x.codigo === u?.unidad ? 'selected' : ''}>${esc(x.nombre)}</option>`).join('')}</select></label></div>
    <div class="f2"><label>Celular WhatsApp<input id="uT" inputmode="tel" value="${esc(u?.telefono || '')}" placeholder="6123-4567"></label>
      ${u ? `<label>Estado<select id="uA"><option value="1" ${u.activo ? 'selected' : ''}>Activo</option><option value="0" ${!u.activo ? 'selected' : ''}>Inactivo (sin acceso)</option></select></label>` : ''}</div>
    <div class="row"><span class="sp"></span><button type="button" data-x>Cancelar</button><button class="p" id="uG">${u ? 'Guardar' : 'Crear usuario'}</button></div></form>`);
  const syncU = () => { $('#uX', d).disabled = $('#uR', d).value !== 'gerente'; };
  $('#uR', d).onchange = syncU; syncU();
  if (!u) $('#uN', d).oninput = () => { if (!$('#uU', d).dataset.t) $('#uU', d).value = $('#uN', d).value.trim().split(/\s+/)[0].normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, ''); };
  if (!u) $('#uU', d).oninput = () => { $('#uU', d).dataset.t = 1; };
  $('#uN', d).focus();
  $('#fU', d).onsubmit = async (ev) => {
    ev.preventDefault();
    const rol = $('#uR', d).value, unidad = rol === 'gerente' ? $('#uX', d).value : null;
    let tel = $('#uT', d).value.replace(/\D/g, ''); if (tel.length === 8) tel = '507' + tel;
    if (tel && !/^[0-9]{10,15}$/.test(tel)) return toast('Celular inválido.');
    $('#uG', d).disabled = true;
    try {
      if (u) {
        await q(sb.from('perfiles').update({ nombre: $('#uN', d).value.trim(), rol, unidad, telefono: tel || null, activo: $('#uA', d).value === '1' }).eq('id', u.id).select('id'));
        d.close(); toast('Usuario actualizado'); render(true);
      } else {
        const r = await llamarUsuarios({ accion: 'crear', nombre: $('#uN', d).value.trim(), usuario: $('#uU', d).value.trim(), email: $('#uE', d).value.trim(), rol, unidad, telefono: tel || null });
        d.close(); await render(true); mostrarClave('Usuario creado', r.email, r.clave);
      }
    } catch (e) { $('#uG', d).disabled = false; toast(msgError(e)); }
  };
}
async function restablecer(u) {
  if (!await confirmar('Restablecer contraseña', `Se generará una contraseña temporal nueva para <b>${esc(u.nombre)}</b>. La actual dejará de funcionar.`, 'Restablecer')) return;
  try { const r = await llamarUsuarios({ accion: 'restablecer', id: u.id }); mostrarClave('Contraseña restablecida', r.email, r.clave); }
  catch (e) { toast(msgError(e)); }
}

iniciar();
