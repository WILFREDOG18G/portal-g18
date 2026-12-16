// =====================================================================
// PORTAL G18 · Configuración (Gerencia General y Administración)
// Porcentajes de propinas por área, comisión, vajilla, fondo de caja,
// correo desde el que sale el PDF de cada unidad y destinatarios del PDF.
// =====================================================================

async function vistaConfig() {
  const [uni, areas, cols, conf] = await Promise.all([
    q(sb.from('unidades').select('*').order('codigo')),
    q(sb.from('areas_propina').select('*').order('orden')),
    q(sb.from('colaboradores').select('unidad,area')),
    q(sb.from('configuracion').select('valor').eq('clave', 'destinatarios').maybeSingle()),
  ]);
  const nPers = {}; cols.forEach((c) => (nPers[c.unidad + ':' + c.area] = (nPers[c.unidad + ':' + c.area] || 0) + 1));
  S.cfg = { nPers };
  const dest = Array.isArray(conf?.valor) ? conf.valor : [];
  const filaArea = (u, a) => { const n = nPers[u + ':' + a.clave] || 0;
    return `<div class="arow" data-clave="${esc(a.clave)}"><input data-an value="${esc(a.nombre)}" aria-label="Nombre del área"><input data-ap inputmode="decimal" value="${num(a.porcentaje)}" aria-label="Porcentaje del área"><span class="mut xs">${n} pers.</span>
      <button type="button" class="g i d" data-qa ${n ? 'disabled title="Tiene personal: muévalo a otra área antes de quitarla"' : ''} aria-label="Quitar área">✕</button></div>`; };
  const tarjeta = (u) => `<section class="card grid" data-cu="${esc(u.codigo)}">
      <div class="row"><h2>${esc(u.nombre)}</h2><span class="mut sm">${esc(u.razon_social || '')}</span></div>
      <div class="f2"><label>Correo desde el que sale el PDF aprobado<input data-f="correo_envio" type="email" inputmode="email" value="${esc(u.correo_envio || '')}" placeholder="gerencia@grupodieciocho.com"></label></div>
      <p class="mut xs" style="margin-top:-6px">Para enviar desde este buzón de Zoho se necesita su contraseña de aplicación guardada en Supabase como <b>ZOHO_CLAVE_${esc(u.codigo)}</b>.</p>
      <div class="f3"><label>Fondo de caja menuda (B/.)<input data-f="caja_presupuesto" inputmode="decimal" value="${num(u.caja_presupuesto)}"></label></div>
      ${u.caja_cuentas?.length ? `<p class="mut xs" style="margin-top:-6px">Caja menuda separada por empresa: una caja semanal que se reporta a ${u.caja_cuentas.map(esc).join(' y otra a ')}, cada una con este fondo.</p>` : ''}
      ${u.maneja_propinas ? `<h3>Propinas</h3>
      <div class="f3"><label>Comisión de tarjeta (%)<input data-f="comision_tarjeta" inputmode="decimal" value="${num(u.comision_tarjeta)}"></label>
        <label>Reserva vajilla y cristalería (%)<input data-f="reserva_vajilla" inputmode="decimal" value="${num(u.reserva_vajilla)}"></label>
        <label class="w2">Lo descontado al personal<select data-f="destino_descuentos"><option value="redistribuir" ${u.destino_descuentos !== 'reserva' ? 'selected' : ''}>Se reparte en su misma área</option><option value="reserva" ${u.destino_descuentos === 'reserva' ? 'selected' : ''}>Va a la reserva</option></select></label></div>
      <div><div class="row"><b class="sm">Porcentaje del reparto por área</b><span class="sp"></span><span class="sm" data-suma></span></div>
        <div class="areas-cfg" data-areas>${areas.filter((a) => a.unidad === u.codigo).map((a) => filaArea(u.codigo, a)).join('')}</div>
        <button type="button" class="g i" data-na>+ Agregar área</button></div>` : ''}
      <div class="row"><span class="sp"></span><button class="p" data-gu>Guardar ${esc(u.nombre)}</button></div>
    </section>`;
  return `<div class="grid"><h1>Configuración</h1>
    <p class="note">Los cambios se aplican a las semanas en preparación. Las semanas de propinas que ya se enviaron a aprobación o se aprobaron conservan el cálculo con el que se enviaron.</p>
    <section class="card grid" id="cDest"><h2>Correo del PDF aprobado</h2>
      <p class="sm mut">Cuando Gerencia General y Administración aprueban un reporte, el PDF se envía a estos correos desde la dirección de la unidad. Escriba un correo por línea.</p>
      <textarea id="dLst" rows="4" aria-label="Destinatarios del PDF">${esc(dest.join('\n'))}</textarea>
      <div class="row"><span class="sp"></span><button class="p" id="dG">Guardar destinatarios</button></div></section>
    <div class="units cfg">${uni.filter((u) => u.activo).map(tarjeta).join('')}</div></div>`;
}

enlazar.config = () => {
  $('#dG').onclick = async () => {
    const lista = $('#dLst').value.split(/[\s,;]+/).map((x) => x.trim()).filter(Boolean);
    const malo = lista.find((x) => !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(x));
    if (malo) return toast(`Correo no válido: ${malo}`);
    if (!lista.length) return toast('Indique al menos un correo.');
    $('#dG').disabled = true;
    try { await q(sb.rpc('guardar_destinatarios', { p_lista: lista })); toast('Destinatarios guardados'); render(true); }
    catch (e) { $('#dG').disabled = false; toast(msgError(e)); }
  };
  $$('[data-cu]').forEach((card) => {
    const cont = $('[data-areas]', card);
    const suma = () => {
      if (!cont) return;
      const t = r2($$('[data-ap]', cont).reduce((s, i) => s + num(i.value), 0));
      const ok = Math.abs(t - 100) < 0.005;
      $('[data-suma]', card).innerHTML = ok ? `<span class="ok">Suma ${n2(t)} % ✓</span>` : `<span class="bad">Suma ${n2(t)} % · debe ser 100 %</span>`;
      return ok;
    };
    const quitar = (b) => (b.onclick = () => { b.closest('.arow').remove(); suma(); });
    if (cont) {
      cont.oninput = suma; $$('[data-qa]', cont).forEach(quitar); suma();
      $('[data-na]', card).onclick = () => {
        cont.insertAdjacentHTML('beforeend', '<div class="arow"><input data-an placeholder="Nombre del área" aria-label="Nombre del área"><input data-ap inputmode="decimal" value="0" aria-label="Porcentaje del área"><span class="mut xs">nueva</span><button type="button" class="g i d" data-qa aria-label="Quitar área">✕</button></div>');
        quitar($('.arow:last-child [data-qa]', cont)); $('.arow:last-child [data-an]', cont).focus(); suma();
      };
    }
    $('[data-gu]', card).onclick = async () => {
      const v = (k) => $(`[data-f="${k}"]`, card);
      const u = U(card.dataset.cu) || {};
      const datos = {
        correo_envio: v('correo_envio').value.trim(),
        caja_presupuesto: r2(num(v('caja_presupuesto').value)),
        comision_tarjeta: v('comision_tarjeta') ? r2(num(v('comision_tarjeta').value)) : num(u.comision_tarjeta),
        reserva_vajilla: v('reserva_vajilla') ? r2(num(v('reserva_vajilla').value)) : num(u.reserva_vajilla),
        destino_descuentos: v('destino_descuentos') ? v('destino_descuentos').value : u.destino_descuentos,
      };
      if (datos.correo_envio && !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(datos.correo_envio)) return toast('El correo de envío no es válido.');
      if (datos.caja_presupuesto < 0) return toast('El fondo de caja no puede ser negativo.');
      let areas = null;
      if (cont) {
        areas = $$('.arow', cont).map((f) => ({ clave: f.dataset.clave || null, nombre: $('[data-an]', f).value.trim(), porcentaje: r2(num($('[data-ap]', f).value)) }));
        if (areas.some((a) => !a.nombre)) return toast('Cada área necesita un nombre.');
        if (!suma()) return toast('Los porcentajes de las áreas deben sumar exactamente 100 %.');
        if (datos.comision_tarjeta + datos.reserva_vajilla >= 100) return toast('La comisión y la reserva deben sumar menos de 100 %.');
      }
      if (!await confirmar('Guardar configuración', `¿Guardar los cambios de <b>${esc(card.dataset.cu)}</b>? Se aplican desde ahora a las semanas en preparación.`, 'Guardar')) return;
      const b = $('[data-gu]', card); b.disabled = true;
      try {
        await q(sb.rpc('guardar_config_unidad', { p_unidad: card.dataset.cu, p_datos: datos, p_areas: areas }));
        S.unidades = await q(sb.from('unidades').select('*').order('codigo'));
        toast(`Configuración de ${card.dataset.cu} guardada`); render(true);
      } catch (e) { b.disabled = false; toast(msgError(e)); }
    };
  });
};
