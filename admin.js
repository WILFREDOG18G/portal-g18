// =====================================================================
// PORTAL G18 · Aprobaciones y Usuarios (Gerencia General y Administración)
// =====================================================================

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
