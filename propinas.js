// =====================================================================
// PORTAL G18 · Módulo de Propinas
// =====================================================================

// ---------- Propinas: motor de cálculo ----------
// Reglas: propina global (propinas + otros ingresos) menos comisión de tarjeta y reserva de vajilla = monto a repartir.
// Cada área recibe su porcentaje. Dentro del área, partes iguales entre las personas ACTIVAS (no plazas).
// Participación < 100 % y las incidencias son descuentos; los días no trabajados se dividen entre los días que el
// restaurante realmente operó. Lo descontado se reparte en partes iguales entre los compañeros de la misma área al 100 %
// y sin descuento (o va a la reserva si la unidad lo define así). Los centavos se reparten por mayor residuo: el cuadre es 0.
const sum = (a) => a.reduce((s, x) => s + x, 0);
function fixRound(items, key, target) {
  const T = Math.max(0, Math.round(target * 100)); const raw = items.map((i) => Math.max(0, i[key]) * 100);
  const fl = raw.map(Math.floor); let left = T - sum(fl);
  const ord = raw.map((v, j) => [v - fl[j], j]).sort((a, b) => b[0] - a[0]);
  for (let k = 0; left > 0 && items.length; k = (k + 1) % items.length, left--) fl[ord[k][1]]++;
  for (let k = items.length - 1, g = 0; left < 0 && items.length && g < items.length * 1000; g++, k = (k - 1 + items.length) % items.length) { if (fl[ord[k][1]] > 0) { fl[ord[k][1]]--; left++; } }
  items.forEach((i, j) => (i[key] = fl[j] / 100));
}
function calcPropinas(cfg, staff, wk) {
  const days = wk.days || [];
  const ops = Math.max(1, days.length ? days.filter((d) => !d.cerrado).length : 7);
  const tips = r2(sum(days.map((d) => num(d.propina))));
  const otros = r2(num(wk.otros));
  const global = r2(tips + otros), ventas = r2(sum(days.map((d) => num(d.venta))));
  const com = r2(global * num(cfg.com) / 100), vaj = r2(global * num(cfg.vaj) / 100);
  const reparto = r2(global - com - vaj);
  const areas = (cfg.areas || []).map((a) => ({ id: a.id, n: a.n, p: num(a.p), monto: reparto * num(a.p) / 100 }));
  if (areas.length) fixRound(areas, 'monto', r2(reparto * sum(areas.map((a) => a.p)) / 100));
  const inc = {}, aj = {};
  (wk.incid || []).forEach((x) => { (inc[x.sid] = inc[x.sid] || []).push(x); });
  (wk.ajustes || []).forEach((x) => { aj[x.sid] = r2((aj[x.sid] || 0) + num(x.monto)); });
  let sinAsignar = 0, descReserva = 0; const rows = [];
  areas.forEach((a) => {
    const mem = staff.filter((s) => s.area === a.id).map((s) => ({ sid: s.id, nombre: s.nombre, area: a.id, areaN: a.n, w: Math.min(1, Math.max(0, num(s.pct ?? 100) / 100)) }));
    a.n_p = mem.length;
    if (!mem.length) { sinAsignar += a.monto; a.pagado = 0; return; }
    mem.forEach((m) => (m.base = a.monto / mem.length));
    fixRound(mem, 'base', r2(a.monto));
    mem.forEach((m) => {
      const keep = m.base * m.w; m.part = m.base - keep; let d = 0;
      (inc[m.sid] || []).forEach((x) => { const v = num(x.valor);
        if (x.tipo === 'pct') d += keep * Math.min(100, v) / 100; else if (x.tipo === 'dias') d += keep * Math.min(ops, v) / ops; else d += v; });
      m.desc = r2(m.part + Math.min(keep, Math.max(0, d))); m.sob = 0;
    });
    const pool = r2(sum(mem.map((m) => m.desc))); let toRes = 0;
    if (pool > 0) {
      const rec = mem.filter((m) => m.desc <= 0 && m.w >= 1);
      if (cfg.dest !== 'reserva' && rec.length) { rec.forEach((m) => (m.sob = pool / rec.length)); fixRound(rec, 'sob', pool); } else toRes = pool;
    }
    descReserva += toRes;
    mem.forEach((m) => {
      m.net = r2(m.base - m.desc + m.sob); m.aj = aj[m.sid] || 0; m.total = r2(m.net + m.aj);
      m.motivos = [m.w < 1 ? `Participación ${Math.round(m.w * 100)}%` : ''].concat((inc[m.sid] || []).map((x) => x.motivo + (x.nota ? ' – ' + x.nota : ''))).filter(Boolean).join('; ');
    });
    a.pagado = r2(sum(mem.map((m) => m.total))); rows.push(...mem);
  });
  sinAsignar = r2(sinAsignar); descReserva = r2(descReserva);
  const ajustes = r2(sum(rows.map((r) => r.aj)));
  const pagado = r2(sum(rows.map((r) => r.total)));
  const fondo = r2(com + vaj + descReserva + sinAsignar);
  const cuadre = r2(global - pagado - (fondo - ajustes));
  return { ops, tips, otros, global, ventas, com, vaj, comPct: num(cfg.com), vajPct: num(cfg.vaj), reparto, areas, rows, sinAsignar, descReserva, ajustes, pagado,
    fondo, reservaNeta: r2(fondo - ajustes), cuadre, pctSum: r2(sum(areas.map((a) => a.p))), n: rows.length, prom: rows.length ? r2(pagado / rows.length) : 0 };
}
window.__calcPropinas = calcPropinas;

// ---------- Propinas: vista ----------
const TIPO_INC = { dias: 'Días no trabajados', pct: 'Porcentaje', monto: 'Monto fijo' };
const MOTIVOS = ['Falta', 'Llegada tarde', 'Permiso', 'Incapacidad', 'Vacaciones', 'Sanción', 'Otro'];
const unidadesPropinas = () => misUnidades().filter((u) => u.maneja_propinas);
S.subP = 'semana';

async function cargarPropinas() {
  const u = S.unidad;
  const [areas, cols] = await Promise.all([
    q(sb.from('areas_propina').select('*').eq('unidad', u).order('orden')),
    q(sb.from('colaboradores').select('*').eq('unidad', u).order('nombre')),
  ]);
  await cargarRep('propinas', ['dia']);
  const dias = S.rep.items;
  let inc = [], ajs = [];
  if (S.rep.rep) {
    [inc, ajs] = await Promise.all([
      q(sb.from('propinas_incidencias').select('*').eq('reporte_id', S.rep.rep.id).order('creado_en')),
      q(sb.from('propinas_ajustes').select('*').eq('reporte_id', S.rep.rep.id).order('creado_en')),
    ]);
  }
  const uni = U(u);
  const cfg = { com: uni.comision_tarjeta, vaj: uni.reserva_vajilla, dest: uni.destino_descuentos, areas: areas.map((a) => ({ id: a.clave, n: a.nombre, p: a.porcentaje })) };
  const activos = cols.filter((c) => c.activo);
  const staff = activos.map((c) => ({ id: c.id, nombre: `${c.nombre} ${c.apellido || ''}`.trim(), area: c.area, pct: c.porcentaje }));
  const wk = { days: DK.map((_, j) => dias.find((d) => d.dia === j) || { dia: j }), otros: S.rep.rep?.otros_monto,
    incid: inc.map((x) => ({ sid: x.colaborador_id, tipo: x.tipo, valor: x.valor, motivo: x.motivo, nota: x.nota })),
    ajustes: ajs.map((x) => ({ sid: x.colaborador_id, monto: x.monto })) };
  const congelado = S.rep.rep && S.rep.rep.estado !== 'borrador' && S.rep.rep.resultado?.calc;
  const calc = congelado ? S.rep.rep.resultado.calc : calcPropinas(cfg, staff, wk);
  S.prop = { areas, cols, activos, dias: wk.days, inc, ajs, cfg, calc, congelado };
  return S.prop;
}
const nomCol = (id) => { const c = S.prop.cols.find((x) => x.id === id); return c ? `${c.nombre} ${c.apellido || ''}`.trim() : '—'; };

async function vistaPropinas() {
  const us = unidadesPropinas();
  if (!us.length) return '<div class="card">Su unidad no maneja propinas.</div>';
  if (!us.some((u) => u.codigo === S.unidad)) S.unidad = us[0].codigo;
  const p = await cargarPropinas(), c = p.calc, ed = editable(), rep = S.rep.rep;
  const sub = `<div class="seg" role="tablist"><button data-sp="semana" ${S.subP === 'semana' ? 'aria-current="page"' : ''}>Semana</button><button data-sp="personal" ${S.subP === 'personal' ? 'aria-current="page"' : ''}>Personal (${p.activos.length})</button></div>`;
  if (S.subP === 'personal') return `<div class="grid">${encabezado('Propinas', us)}${sub}${seccionPersonal()}</div>`;

  const diasHtml = p.dias.map((d, j) => `<tr class="${d.cerrado ? 'cerr' : ''}"><td data-l="Día"><b>${DIAS[j]}</b> <span class="mut xs">${fd(addD(S.semana, j))}</span></td>
      <td data-l="Abrió">${ed && rep ? `<label class="sw"><input type="checkbox" data-ab="${j}" ${d.cerrado ? '' : 'checked'}> ${d.cerrado ? 'Cerrado' : 'Abierto'}</label>` : (d.cerrado ? 'Cerrado' : 'Abierto')}</td>
      <td class="n" data-l="Venta">${ed && rep && !d.cerrado ? `<input class="numi" id="v${j}" data-dv="${j}" inputmode="decimal" value="${d.venta ?? ''}" placeholder="0.00">` : (d.venta != null ? n2(d.venta) : '—')}</td>
      <td class="n" data-l="Propina">${ed && rep && !d.cerrado ? `<input class="numi" id="p${j}" data-dp="${j}" inputmode="decimal" value="${d.propina ?? ''}" placeholder="0.00">` : (d.cerrado ? '—' : d.propina != null ? n2(d.propina) : '<span class="warn">Pendiente</span>')}</td></tr>`).join('');
  const faltan = p.dias.filter((d) => !d.cerrado && d.propina == null).length;
  const filaRes = (a, b, cl = '') => `<tr class="${cl}"><td>${a}</td><td class="n">${b}</td></tr>`;
  const porArea = c.areas.map((a) => {
    const rows = c.rows.filter((r) => r.area === a.id);
    return `<tbody><tr class="ahead"><td colspan="6"><b>${esc(a.n)}</b> <span class="mut xs">${a.p}% · ${a.n_p || 0} pers. · área ${fm(a.monto)}</span></td><td class="n"><b>${n2(a.pagado || 0)}</b></td></tr>
      ${rows.length ? rows.map((r) => `<tr><td data-l="Colaborador" class="pN">${esc(r.nombre)}${r.motivos ? `<div class="mut xs">${esc(r.motivos)}</div>` : ''}</td><td class="n" data-l="Part.">${Math.round(r.w * 100)}%</td><td class="n" data-l="Base">${n2(r.base)}</td>
        <td class="n" data-l="Desc.">${r.desc ? '<span class="bad">-' + n2(r.desc) + '</span>' : ''}</td><td class="n" data-l="Redist.">${r.sob ? '+' + n2(r.sob) : ''}</td><td class="n" data-l="Ajuste">${r.aj ? (r.aj > 0 ? '+' : '') + n2(r.aj) : ''}</td><td class="n pT" data-l="Total"><b>${n2(r.total)}</b></td></tr>`).join('')
      : '<tr><td colspan="7" class="mut sm">Sin personal activo: el monto del área va a la reserva.</td></tr>'}</tbody>`;
  }).join('');
  const incHtml = p.inc.length ? `<ul class="lst">${p.inc.map((x) => `<li><div><b>${esc(nomCol(x.colaborador_id))}</b> · ${esc(x.motivo)}<div class="mut xs">${TIPO_INC[x.tipo]}: ${x.tipo === 'monto' ? fm(x.valor) : x.tipo === 'pct' ? num(x.valor) + '%' : num(x.valor) + ' de ' + c.ops + ' días operados'}${x.nota ? ' · ' + esc(x.nota) : ''}</div></div>
      ${ed ? `<div class="row" style="gap:4px;flex-wrap:nowrap"><button class="g i" data-ie="${x.id}">Editar</button><button class="g i d" data-ix="${x.id}" aria-label="Eliminar">✕</button></div>` : ''}</li>`).join('')}</ul>` : '<p class="mut sm">Sin incidencias esta semana.</p>';
  const ajHtml = p.ajs.length ? `<ul class="lst">${p.ajs.map((x) => `<li><div><b>${esc(nomCol(x.colaborador_id))}</b> · ${num(x.monto) > 0 ? '+' : ''}${fm(x.monto)}<div class="mut xs">${esc(x.motivo)}</div></div>
      ${ed ? `<div class="row" style="gap:4px;flex-wrap:nowrap"><button class="g i" data-je="${x.id}">Editar</button><button class="g i d" data-jx="${x.id}" aria-label="Eliminar">✕</button></div>` : ''}</li>`).join('')}</ul>` : '<p class="mut sm">Sin ajustes esta semana.</p>';

  return `<div class="grid">${encabezado('Propinas', us)}${sub}
    ${p.congelado ? '<p class="note">Cálculo congelado al enviarse a aprobación: los cambios posteriores en el personal no lo alteran.</p>' : ''}
    ${Math.abs(c.pctSum - 100) > 0.01 && c.areas.length ? `<p class="note bad">Los porcentajes de las áreas suman ${c.pctSum}%, no 100%. Revise la configuración de la unidad.</p>` : ''}
    <div class="kpis">
      <div class="kpi hero"><span>Propina global</span><b>${fm(c.global)}</b></div>
      <div class="kpi"><span>A repartir</span><b>${fm(c.reparto)}</b></div>
      <div class="kpi"><span>Total a pagar</span><b>${fm(c.pagado)}</b></div>
      <div class="kpi"><span>Colaboradores · promedio</span><b>${c.n} · ${fm(c.prom)}</b></div></div>
    <div class="cols2">
      <section class="card"><div class="row"><h2>Venta y propina por día</h2><span class="sp"></span>${rep && ed && faltan ? `<span class="tag">${faltan} día${faltan > 1 ? 's' : ''} pendiente${faltan > 1 ? 's' : ''}</span>` : ''}</div>
        ${rep ? `<div class="scroll" style="margin-top:6px"><table class="stack dias"><thead><tr><th>Día</th><th>Estado</th><th class="n">Venta</th><th class="n">Propina</th></tr></thead><tbody>${diasHtml}</tbody>
          <tfoot><tr><td colspan="2">Total semana</td><td class="n">${n2(c.ventas)}</td><td class="n">${n2(c.tips)}</td></tr></tfoot></table></div>
          <div class="otros"><span class="sm">Otros ingresos de propina</span>${ed ? `<input id="oN" value="${esc(rep.otros_nota || '')}" placeholder="Concepto (opcional)"><input class="numi" id="oM" inputmode="decimal" value="${num(rep.otros_monto) || ''}" placeholder="0.00">` : `<span>${rep.otros_nota ? esc(rep.otros_nota) : ''}</span><b>${fm(rep.otros_monto)}</b>`}</div>
          ${ed ? '<p class="mut xs" style="margin-top:8px">Se guarda solo al salir de cada casilla. Si el restaurante no abrió, desmarque el día: cuenta para dividir los descuentos por días.</p>' : ''}`
          : `<div class="empty">Aún no se ha empezado el registro de esta semana.${ed ? '<br><br><button class="p" id="bIni">Empezar registro de la semana</button>' : ''}</div>`}
      </section>
      <section class="card"><h2>Resumen del reparto</h2><table class="res" style="margin-top:6px"><tbody>
        ${filaRes('Propinas de la semana', fm(c.tips))}${c.otros ? filaRes('Otros ingresos', fm(c.otros)) : ''}
        ${filaRes('<b>Propina global</b>', `<b>${fm(c.global)}</b>`)}
        ${filaRes(`Comisión de tarjeta (${c.comPct}%)`, '-' + fm(c.com))}${filaRes(`Reserva vajilla y cristalería (${c.vajPct}%)`, '-' + fm(c.vaj))}
        ${filaRes('<b>A repartir</b>', `<b>${fm(c.reparto)}</b>`)}
        ${c.descReserva ? filaRes('Descuentos que van a la reserva', fm(c.descReserva)) : ''}${c.sinAsignar ? filaRes('Áreas sin personal (a la reserva)', fm(c.sinAsignar)) : ''}
        ${c.ajustes ? filaRes('Ajustes y bonos', fm(c.ajustes)) : ''}
        ${filaRes('<b>Total a pagar</b>', `<b>${fm(c.pagado)}</b>`, 'tot')}
        ${filaRes('Reserva neta', fm(c.reservaNeta))}${filaRes('Días operados', `${c.ops} de 7`)}
        ${filaRes('Cuadre', Math.abs(c.cuadre) > 0.009 ? `<span class="bad">${fm(c.cuadre)}</span>` : '<span class="ok">0.00 ✓</span>')}
      </tbody></table></section>
    </div>
    ${rep ? `<div class="cols2">
      <section class="card"><div class="row"><h2>Incidencias</h2><span class="sp"></span>${ed ? '<button class="i" id="bInc">+ Incidencia</button>' : ''}</div>${incHtml}</section>
      <section class="card"><div class="row"><h2>Ajustes y bonos</h2><span class="sp"></span>${ed ? '<button class="i" id="bAj">+ Ajuste</button>' : ''}</div>${ajHtml}</section>
    </div>` : ''}
    ${rep ? `<section class="card"><h2>Reparto por colaborador</h2>
      <div class="scroll" style="margin-top:6px"><table class="stack prop"><thead><tr><th>Colaborador</th><th class="n">Part.</th><th class="n">Base</th><th class="n">Desc.</th><th class="n">Redist.</th><th class="n">Ajuste</th><th class="n">Total</th></tr></thead>
        ${porArea}<tfoot><tr><td>Total</td><td></td><td class="n">${n2(sum(c.rows.map((r) => r.base)))}</td><td class="n">${n2(sum(c.rows.map((r) => r.desc)))}</td><td class="n">${n2(sum(c.rows.map((r) => r.sob)))}</td><td class="n">${n2(c.ajustes)}</td><td class="n">${n2(c.pagado)}</td></tr></tfoot></table></div>
    </section>` : ''}
    ${seccionAprobacion()}
  </div>`;
}

enlazar.propinas = () => {
  enlazarSelectores();
  $$('[data-sp]').forEach((b) => (b.onclick = () => { S.subP = b.dataset.sp; render(); }));
  if (S.subP === 'personal') return enlazarPersonal();
  $('#bIni') && ($('#bIni').onclick = async () => { try { await idReporte(); toast('Semana abierta. Registre cada día la venta y la propina.'); render(true); } catch (e) { toast(msgError(e)); } });
  const guardarDia = async (j, campos) => {
    try { await q(sb.from('propinas_dias').update(campos).eq('reporte_id', S.rep.rep.id).eq('dia', j).select('dia')); render(true); }
    catch (e) { toast(msgError(e)); render(true); }
  };
  $$('[data-dv]').forEach((i) => (i.onchange = () => guardarDia(+i.dataset.dv, { venta: i.value.trim() === '' ? null : r2(num(i.value)) })));
  $$('[data-dp]').forEach((i) => (i.onchange = () => {
    const v = i.value.trim() === '' ? null : r2(num(i.value));
    if (v != null && v < 0) { toast('La propina no puede ser negativa.'); i.value = ''; return; }
    guardarDia(+i.dataset.dp, { propina: v });
  }));
  $$('[data-ab]').forEach((c) => (c.onchange = () => { const j = +c.dataset.ab; guardarDia(j, c.checked ? { cerrado: false, propina: null } : { cerrado: true, propina: 0 }); }));
  const om = $('#oM'), on = $('#oN');
  const guardarOtros = async () => { try { await q(sb.from('reportes').update({ otros_monto: r2(num(om.value)), otros_nota: on.value.trim() || null }).eq('id', S.rep.rep.id).select('id')); render(true); } catch (e) { toast(msgError(e)); } };
  if (om) { om.onchange = guardarOtros; on.onchange = guardarOtros; }
  $('#bInc') && ($('#bInc').onclick = () => dlgIncidencia());
  $$('[data-ie]').forEach((b) => (b.onclick = () => dlgIncidencia(S.prop.inc.find((x) => x.id === b.dataset.ie))));
  $$('[data-ix]').forEach((b) => (b.onclick = () => borrarDe('propinas_incidencias', b.dataset.ix, 'la incidencia')));
  $('#bAj') && ($('#bAj').onclick = () => dlgAjuste());
  $$('[data-je]').forEach((b) => (b.onclick = () => dlgAjuste(S.prop.ajs.find((x) => x.id === b.dataset.je))));
  $$('[data-jx]').forEach((b) => (b.onclick = () => borrarDe('propinas_ajustes', b.dataset.jx, 'el ajuste')));
  enlazarAprobacion(pdfPropinas);
};

async function borrarDe(tabla, id, que) {
  if (!await confirmar('Eliminar', `¿Eliminar ${que}?`, 'Eliminar', 'd')) return;
  try { const r = await q(sb.from(tabla).delete().eq('id', id).select('id')); if (!r?.length) throw new Error('permission denied'); toast('Eliminado'); render(true); }
  catch (e) { toast(msgError(e)); }
}
const opcionesCol = (sel) => S.prop.areas.map((a) => {
  const cs = S.prop.activos.filter((c) => c.area === a.clave);
  return cs.length ? `<optgroup label="${esc(a.nombre)}">${cs.map((c) => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(c.nombre)} ${esc(c.apellido || '')}</option>`).join('')}</optgroup>` : '';
}).join('');

function dlgIncidencia(x) {
  const d = dlg(`<form id="fI" novalidate><h2>${x ? 'Editar incidencia' : 'Nueva incidencia'}</h2>
    <label>Colaborador<select id="iC">${opcionesCol(x?.colaborador_id)}</select></label>
    <div class="f2"><label>Motivo<select id="iM">${MOTIVOS.map((m) => `<option ${m === x?.motivo ? 'selected' : ''}>${m}</option>`).join('')}${x && !MOTIVOS.includes(x.motivo) ? `<option selected>${esc(x.motivo)}</option>` : ''}</select></label>
      <label>Tipo de descuento<select id="iT">${Object.entries(TIPO_INC).map(([k, v]) => `<option value="${k}" ${k === (x?.tipo || 'dias') ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
    <label><span id="iVl">Valor</span><input id="iV" inputmode="decimal" value="${x ? num(x.valor) : ''}" required></label>
    <p class="mut xs" id="iAy"></p>
    <label>Nota<input id="iN" value="${esc(x?.nota || '')}" placeholder="Opcional"></label>
    <div class="row"><span class="sp"></span><button type="button" data-x>Cancelar</button><button class="p" id="iG">Guardar</button></div></form>`);
  const ayuda = () => { const t = $('#iT', d).value; $('#iVl', d).textContent = t === 'dias' ? 'Días no trabajados' : t === 'pct' ? 'Porcentaje a descontar (%)' : 'Monto a descontar (B/.)';
    $('#iAy', d).textContent = t === 'dias' ? `Se descuenta la parte proporcional: días ÷ ${S.prop.calc.ops} días que operó el restaurante esta semana.` : t === 'pct' ? 'Porcentaje de su propina de la semana.' : 'Monto fijo, hasta el total de su propina.'; };
  $('#iT', d).onchange = ayuda; ayuda();
  $('#fI', d).onsubmit = async (ev) => {
    ev.preventDefault();
    const fila = { colaborador_id: $('#iC', d).value, motivo: $('#iM', d).value, tipo: $('#iT', d).value, valor: r2(num($('#iV', d).value)), nota: $('#iN', d).value.trim() || null };
    if (!fila.colaborador_id) return toast('Elija el colaborador.');
    if (!(fila.valor > 0)) return toast('Indique un valor mayor que cero.');
    if (fila.tipo === 'pct' && fila.valor > 100) return toast('El porcentaje no puede pasar de 100.');
    if (fila.tipo === 'dias' && fila.valor > 7) return toast('No puede haber más de 7 días.');
    $('#iG', d).disabled = true;
    try {
      if (x) await q(sb.from('propinas_incidencias').update(fila).eq('id', x.id).select('id'));
      else await q(sb.from('propinas_incidencias').insert({ ...fila, reporte_id: S.rep.rep.id }).select('id'));
      d.close(); toast(x ? 'Incidencia actualizada' : 'Incidencia registrada'); render(true);
    } catch (e) { $('#iG', d).disabled = false; toast(msgError(e)); }
  };
}
function dlgAjuste(x) {
  const d = dlg(`<form id="fJ" novalidate><h2>${x ? 'Editar ajuste' : 'Nuevo ajuste o bono'}</h2>
    <label>Colaborador<select id="jC">${opcionesCol(x?.colaborador_id)}</select></label>
    <label>Monto (B/.) <span class="xs">positivo suma, negativo resta</span><input id="jM" inputmode="decimal" value="${x ? num(x.monto) : ''}" placeholder="Ej.: 10 o -5" required></label>
    <label>Motivo<input id="jR" value="${esc(x?.motivo || '')}" required placeholder="Ej.: bono por evento"></label>
    <p class="mut xs">Los ajustes se pagan desde la reserva y no afectan el reparto de los demás.</p>
    <div class="row"><span class="sp"></span><button type="button" data-x>Cancelar</button><button class="p" id="jG">Guardar</button></div></form>`);
  $('#fJ', d).onsubmit = async (ev) => {
    ev.preventDefault();
    const fila = { colaborador_id: $('#jC', d).value, monto: r2(num($('#jM', d).value)), motivo: $('#jR', d).value.trim() };
    if (!fila.colaborador_id) return toast('Elija el colaborador.');
    if (!fila.monto) return toast('Indique el monto.');
    if (fila.motivo.length < 3) return toast('Escriba el motivo.');
    $('#jG', d).disabled = true;
    try {
      if (x) await q(sb.from('propinas_ajustes').update(fila).eq('id', x.id).select('id'));
      else await q(sb.from('propinas_ajustes').insert({ ...fila, reporte_id: S.rep.rep.id }).select('id'));
      d.close(); toast(x ? 'Ajuste actualizado' : 'Ajuste registrado'); render(true);
    } catch (e) { $('#jG', d).disabled = false; toast(msgError(e)); }
  };
}

// ---------- Propinas: personal ----------
function seccionPersonal() {
  const p = S.prop;
  const grupo = (a) => {
    const cs = p.cols.filter((c) => c.area === a.clave).sort((x, y) => (y.activo - x.activo) || x.nombre.localeCompare(y.nombre));
    return `<section class="card"><div class="row"><h2>${esc(a.nombre)}</h2><span class="mut sm">${a.porcentaje}% del reparto · ${cs.filter((c) => c.activo).length} activos</span></div>
      ${cs.length ? `<ul class="lst">${cs.map((c) => `<li class="${c.activo ? '' : 'inact'}"><div><b>${esc(c.nombre)} ${esc(c.apellido || '')}</b>${c.porcentaje < 100 ? ` <span class="tag">${num(c.porcentaje)}%</span>` : ''}${c.activo ? '' : ' <span class="mut xs">Inactivo</span>'}
        ${c.nota ? `<div class="mut xs">${esc(c.nota)}</div>` : ''}</div><button class="g i" data-ce="${c.id}">Editar</button></li>`).join('')}</ul>` : '<p class="mut sm">Sin personal en esta área.</p>'}</section>`;
  };
  return `<div class="row"><p class="mut sm">El reparto se hace entre el personal <b>activo</b>. Desactive a quien ya no trabaja en la unidad; su historial se conserva.</p><span class="sp"></span><button class="p" id="bNc">+ Nuevo colaborador</button></div>
    <div class="grid g2">${p.areas.map(grupo).join('')}</div>`;
}
function enlazarPersonal() {
  $('#bNc').onclick = () => dlgColaborador();
  $$('[data-ce]').forEach((b) => (b.onclick = () => dlgColaborador(S.prop.cols.find((c) => c.id === b.dataset.ce))));
}
function dlgColaborador(c) {
  const d = dlg(`<form id="fC2" novalidate><h2>${c ? 'Editar colaborador' : 'Nuevo colaborador'}</h2>
    <div class="f2"><label>Nombre<input id="cNo" value="${esc(c?.nombre || '')}" required></label><label>Apellido<input id="cAp" value="${esc(c?.apellido || '')}"></label></div>
    <div class="f2"><label>Área<select id="cAr">${S.prop.areas.map((a) => `<option value="${a.clave}" ${a.clave === c?.area ? 'selected' : ''}>${esc(a.nombre)}</option>`).join('')}</select></label>
      <label>Participación (%)<input id="cPc" inputmode="decimal" value="${c ? num(c.porcentaje) : 100}"></label></div>
    <div class="f2"><label>Cédula<input id="cCe" value="${esc(c?.cedula || '')}" placeholder="Opcional"></label>
      <label>Estado<select id="cAc"><option value="1" ${!c || c.activo ? 'selected' : ''}>Activo</option><option value="0" ${c && !c.activo ? 'selected' : ''}>Inactivo</option></select></label></div>
    <label>Nota<input id="cNt" value="${esc(c?.nota || '')}" placeholder="Ej.: licencia de maternidad (50%)"></label>
    <p class="mut xs">Participación menor a 100% descuenta esa diferencia de su parte; lo descontado se reparte entre sus compañeros de área.</p>
    <div class="row"><span class="sp"></span><button type="button" data-x>Cancelar</button><button class="p" id="cG">Guardar</button></div></form>`);
  $('#cNo', d).focus();
  $('#fC2', d).onsubmit = async (ev) => {
    ev.preventDefault();
    const fila = { nombre: $('#cNo', d).value.trim(), apellido: $('#cAp', d).value.trim(), area: $('#cAr', d).value, porcentaje: r2(num($('#cPc', d).value)),
      cedula: $('#cCe', d).value.trim() || null, activo: $('#cAc', d).value === '1', nota: $('#cNt', d).value.trim() || null };
    if (fila.nombre.length < 2) return toast('Escriba el nombre.');
    if (fila.porcentaje < 0 || fila.porcentaje > 100) return toast('La participación va de 0 a 100%.');
    if (c && c.activo && !fila.activo) fila.fecha_baja = hoy();
    if (c && !c.activo && fila.activo) fila.fecha_baja = null;
    $('#cG', d).disabled = true;
    try {
      if (c) await q(sb.from('colaboradores').update(fila).eq('id', c.id).select('id'));
      else await q(sb.from('colaboradores').insert({ ...fila, unidad: S.unidad, fecha_ingreso: hoy() }).select('id'));
      d.close(); toast(c ? 'Colaborador actualizado' : 'Colaborador agregado'); render(true);
    } catch (e) { $('#cG', d).disabled = false; toast(msgError(e)); }
  };
}

// ---------- Propinas: PDF (una hoja, gris) ----------
async function pdfPropinas() {
  toast('Generando PDF…');
  try {
    await cargarScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
    await cargarScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js');
  } catch (e) { return toast(e.message); }
  const { rep } = S.rep, uni = U(S.unidad), e = estado(), c = S.prop.calc, f = (n) => firmo(n);
  const { jsPDF } = window.jspdf; const GR = [105, 105, 105], GL = [238, 238, 238], R = { halign: 'right' };
  const dayRows = S.prop.dias.map((d, j) => [DIAS[j], fdl(addD(S.semana, j)), d.cerrado ? 'Cerrado' : n2(d.venta), d.cerrado ? '—' : n2(d.propina)]);
  if (c.otros) dayRows.push(['Otros ingresos', rep?.otros_nota || '', '', n2(c.otros)]);
  const build = (fs) => {
    const doc = new jsPDF({ unit: 'pt', format: 'letter' });
    const W = doc.internal.pageSize.getWidth(), M = 30, half = (W - 2 * M - 14) / 2;
    const base = { theme: 'grid', styles: { fontSize: fs, cellPadding: Math.max(1.5, fs / 4), lineColor: [215, 215, 215], lineWidth: 0.4, textColor: 30 },
      headStyles: { fillColor: GR, textColor: 255, fontStyle: 'bold' }, footStyles: { fillColor: GL, textColor: 20, fontStyle: 'bold' }, alternateRowStyles: { fillColor: [248, 248, 248] } };
    doc.setFillColor(...GR); doc.rect(0, 0, W, 56, 'F'); doc.setTextColor(255);
    doc.setFontSize(15); doc.text(`Propinas · ${uni.nombre}`, M, 23);
    doc.setFontSize(8.5); doc.text(uni.razon_social || 'Grupo Dieciocho', M, 37);
    doc.text(`Semana ${semanaTxt(S.semana)} · ${ESTADO[e]}`, M, 48);
    let y0 = 68;
    if (e !== 'enviado') { doc.setFontSize(9); doc.setTextColor(179, 38, 30); doc.text(e === 'revision' ? 'EN APROBACIÓN' : 'BORRADOR · PENDIENTE DE APROBACIÓN', W - M, y0, { align: 'right' }); y0 += 8; }
    doc.setTextColor(20);
    doc.autoTable({ ...base, startY: y0, margin: { left: M }, tableWidth: half, head: [['Día', 'Fecha', { content: 'Venta', styles: R }, { content: 'Propina', styles: R }]], body: dayRows,
      foot: [['Total', '', { content: n2(c.ventas), styles: R }, { content: n2(c.global), styles: R }]], columnStyles: { 2: R, 3: R } });
    const yL = doc.lastAutoTable.finalY;
    doc.autoTable({ ...base, startY: y0, margin: { left: M + half + 14 }, tableWidth: half, head: [['Resumen', '']],
      body: [['Propina global', fm(c.global)], [`Comisión de tarjeta (${c.comPct}%)`, '- ' + fm(c.com)], [`Vajilla y cristalería (${c.vajPct}%)`, '- ' + fm(c.vaj)], ['A repartir', fm(c.reparto)],
        ['Días operados', `${c.ops} de 7`], ['Colaboradores', String(c.n)], ['Reserva neta', fm(c.reservaNeta)], ['Cuadre', Math.abs(c.cuadre) > 0.009 ? fm(c.cuadre) : '0.00 OK']],
      foot: [['Total a pagar', { content: fm(c.pagado), styles: R }]], columnStyles: { 1: R } });
    const hs = { fillColor: [225, 225, 225], fontStyle: 'bold', textColor: 20 };
    doc.autoTable({ ...base, startY: Math.max(yL, doc.lastAutoTable.finalY) + 10, margin: { left: M, right: M },
      head: [['Área / colaborador', { content: '%', styles: R }, { content: 'Base', styles: R }, { content: 'Desc.', styles: R }, { content: 'Redist.', styles: R }, { content: 'Ajuste', styles: R }, { content: 'Total', styles: R }]],
      body: c.areas.filter((a) => c.rows.some((x) => x.area === a.id)).flatMap((a) => [
        [{ content: `${a.n.toUpperCase()}  ·  ${a.p}%  ·  ${a.n_p} pers.  ·  monto del área ${fm(a.monto)}`, colSpan: 6, styles: hs }, { content: n2(a.pagado), styles: { ...hs, halign: 'right' } }],
        ...c.rows.filter((x) => x.area === a.id).map((x) => ['   ' + x.nombre, Math.round(x.w * 100) + '%', n2(x.base), x.desc ? n2(x.desc) : '', x.sob ? n2(x.sob) : '', x.aj ? n2(x.aj) : '', n2(x.total)])]),
      foot: [['Total', '', ...[sum(c.rows.map((x) => x.base)), sum(c.rows.map((x) => x.desc)), sum(c.rows.map((x) => x.sob)), c.ajustes, c.pagado].map((v) => ({ content: n2(v), styles: R }))]],
      columnStyles: { 1: R, 2: R, 3: R, 4: R, 5: R, 6: { halign: 'right', fontStyle: 'bold' } } });
    doc.autoTable({ ...base, startY: doc.lastAutoTable.finalY + 10, margin: { left: M, right: M }, head: [['Aprobaciones', 'Nombre', 'Fecha']],
      body: [['Realizado por (Gerente de unidad)', rep?.solicitado_en ? nombre(rep.solicitado_por) : '—', rep?.solicitado_en ? ts(rep.solicitado_en) : '—'],
        ['Gerencia General', f('gg') ? 'Aprobado · ' + nombre(f('gg').por) : 'PENDIENTE', f('gg') ? ts(f('gg').en) : '—'],
        ['Administración', f('adm') ? 'Aprobado · ' + nombre(f('adm').por) : 'PENDIENTE', f('adm') ? ts(f('adm').en) : '—']] });
    doc.setFontSize(7); doc.setTextColor(140); doc.text(`Portal G18 · generado ${ts(new Date().toISOString())}`, M, doc.internal.pageSize.getHeight() - 14);
    return doc;
  };
  let doc; for (const fs of [9, 8.5, 8, 7.5, 7, 6.5, 6, 5.5, 5]) { doc = build(fs); if (doc.getNumberOfPages() === 1) break; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(doc.output('blob'));
  a.download = `Propinas ${uni.nombre} semana ${S.semana}.pdf`; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
