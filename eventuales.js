// =====================================================================
// PORTAL G18 · Módulo de Eventuales
// =====================================================================

// ---------- Eventuales ----------
const DK = ['lun', 'mar', 'mie', 'jue', 'vie', 'sab', 'dom'];
const DC = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
const atrasado = (i) => !!i.semana_trabajada;
const nDias = (i) => DK.filter((k) => num(i[k]) > 0).length;
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
const diasTxt = (i) => { const base = i.semana_trabajada || S.semana; return DK.map((k, j) => (num(i[k]) > 0 ? `${DC[j]} ${pd(addD(base, j)).getUTCDate()}` : null)).filter(Boolean).join(', '); };

async function vistaEventuales() {
  // Solo unidades que registran eventuales (SHEVA Catering no, por ahora).
  const us = misUnidades().filter((u) => u.maneja_eventuales !== false);
  if (!us.length) return '<div class="card">Su unidad no registra Eventuales en el portal.</div>';
  if (!us.some((u) => u.codigo === S.unidad)) S.unidad = us[0].codigo;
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
  return `<div class="grid">${encabezado('Eventuales', us)}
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

async function pdfEventuales(modo) {
  if (modo !== 'blob') toast('Generando PDF…');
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
  return entregarPdf(doc, `Eventuales ${uni.nombre} semana ${S.semana}.pdf`, modo);
}
