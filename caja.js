// =====================================================================
// PORTAL G18 · Módulo de Caja menuda
// =====================================================================

// ---------- Caja menuda ----------
async function vistaCaja() {
  if (!S.unidad) return '<div class="card">No tiene una unidad asignada.</div>';
  const { items } = await cargarRep('caja', ['fecha', 'creado_en']);
  const uni = U(S.unidad), b = num(uni?.caja_presupuesto);
  const t = totalItems(), saldo = r2(b - t), ed = editable();
  const porPago = {};
  items.forEach((i) => (porPago[i.forma_pago] = r2((porPago[i.forma_pago] || 0) + num(i.monto))));
  const fuera = (f) => f < S.semana || f > addD(S.semana, 6);
  const cs = cuentasDe(S.unidad), cu = S.rep.cuenta ? U(S.rep.cuenta) : null;
  const selCuenta = cs.length ? `<div class="row"><span class="sm mut">Se reporta a:</span><div class="seg" role="tablist" aria-label="Empresa a la que se reporta">${cs.map((c) => `<button data-cta="${esc(c)}" ${c === S.rep.cuenta ? 'aria-current="page"' : ''}>${esc(U(c)?.nombre || c)}</button>`).join('')}</div>
      ${cu?.razon_social ? `<span class="sm mut">Pagos de ${esc(cu.razon_social)}</span>` : ''}</div>` : '';
  return `<div class="grid">${encabezado('Caja menuda')}${selCuenta}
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
  $$('[data-cta]').forEach((b) => (b.onclick = () => { S.cuenta = b.dataset.cta; render(); }));
  $('#bAdd') && ($('#bAdd').onclick = () => dlgDoc());
  $$('[data-ed]').forEach((b) => (b.onclick = () => dlgDoc(S.rep.items.find((i) => i.id === b.dataset.ed))));
  $$('[data-del]').forEach((b) => (b.onclick = () => borrarDoc(S.rep.items.find((i) => i.id === b.dataset.del))));
  enlazarAprobacion(pdfCaja);
};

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

async function pdfCaja(modo) {
  if (modo !== 'blob') toast('Generando PDF…');
  try {
    await cargarScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
    await cargarScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js');
  } catch (e) { return toast(e.message); }
  const { rep, items, firmas, cuenta } = S.rep, uni = U(S.unidad), e = estado(), cu = cuenta ? U(cuenta) : null;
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
    doc.setFontSize(15); doc.text(`Caja menuda · ${uni.nombre}${cu ? ' (' + cu.nombre + ')' : ''}`, M, 23); // sin flecha: la letra del PDF no la tiene
    doc.setFontSize(8.5); doc.text(cu ? `Se reporta a ${cu.nombre}${cu.razon_social ? ' · ' + cu.razon_social : ''}` : uni.razon_social || 'Grupo Dieciocho', M, 37);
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
  return entregarPdf(doc, `Caja menuda ${uni.nombre}${cu ? ' a ' + cu.nombre : ''} semana ${S.semana}.pdf`, modo);
}
