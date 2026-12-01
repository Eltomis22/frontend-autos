/* Extra #17 — Panel del asesor: mercado (precios por modelo, ventas,
   demanda, oportunidades) y gestión de sus recomendaciones. */

let misRecomendaciones = [];

document.addEventListener('DOMContentLoaded', () => {
    if (!Auth.isLoggedIn() || Auth.getRol() !== 'asesor') {
        document.querySelector('main .container').innerHTML = Components.emptyState({
            icon: '🔒',
            title: 'Sección exclusiva para asesores',
            message: 'Creá una cuenta de asesor para ver el panel de mercado y publicar recomendaciones.',
            action: `<a href="${route('consejos')}" class="btn btn-primary">Ver los consejos publicados</a>`,
        });
        return;
    }
    cargarMercado();
    cargarMisRecomendaciones();
    bindFormulario();
});

/* ---------- Mercado ---------- */

const numero = (n) => (n == null ? '—' : Number(n).toLocaleString('es-AR'));
const precio = (n) => (n == null ? '—' : formatPrice(n));

const DEMANDA = {
    alta: { texto: 'Alta', clase: 'is-alta' },
    media: { texto: 'Media', clase: 'is-media' },
    baja: { texto: 'Baja', clase: 'is-baja' },
};

async function cargarMercado() {
    const cont = document.getElementById('mercadoContent');
    let m;
    try {
        m = await apiCall('/asesor/mercado');
    } catch (err) {
        cont.innerHTML = Components.emptyState({ icon: '⚠️', title: 'No pudimos cargar el mercado', message: err.message });
        return;
    }
    const r = m.resumen;
    document.getElementById('mercadoSubtitulo').textContent =
        `Datos al ${new Date(m.generado).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · ventas de los últimos ${m.diasVentas} días · búsquedas de los últimos 30 días.`;

    cont.innerHTML = `
        <div class="asesor-kpis">
            ${kpi(numero(r.publicados), 'autos publicados', r.enSubasta ? `${r.enSubasta} en subasta` : '')}
            ${kpi(numero(r.modelosDistintos), 'modelos distintos')}
            ${kpi(precio(r.precioMediano), 'precio mediano', 'la mitad cuesta menos')}
            ${kpi(numero(r.ventas), `ventas en ${m.diasVentas} días`)}
            ${kpi(r.diasPromedioVenta == null ? '—' : `${numero(r.diasPromedioVenta)} d`, 'promedio hasta vender')}
        </div>

        <section class="asesor-seccion" aria-labelledby="oportunidadesTitulo">
            <h2 class="asesor-subtitulo" id="oportunidadesTitulo">Oportunidades</h2>
            <p class="asesor-ayuda">Autos a precio fijo que cuestan al menos un 15 % menos que la mediana de los demás del mismo modelo. Revisalos antes de recomendarlos: no se ajusta por año ni kilómetros.</p>
            ${m.oportunidades.length
                ? `<div class="oportunidades">${m.oportunidades.map(oportunidad).join('')}</div>`
                : '<p class="asesor-vacio">No hay autos muy por debajo de su precio habitual en este momento.</p>'}
        </section>

        <section class="asesor-seccion" aria-labelledby="modelosTitulo">
            <h2 class="asesor-subtitulo" id="modelosTitulo">Precios por modelo</h2>
            ${m.modelos.length ? tablaModelos(m.modelos) : '<p class="asesor-vacio">Todavía no hay autos publicados.</p>'}
        </section>

        ${m.sinOferta.length ? `
            <section class="asesor-seccion" aria-labelledby="sinOfertaTitulo">
                <h2 class="asesor-subtitulo" id="sinOfertaTitulo">Se buscan y no hay publicados</h2>
                <div class="sin-oferta">
                    ${m.sinOferta.map((s) => `
                        <button type="button" class="sin-oferta-chip" data-marca="${escapeHtml(s.marca || '')}" data-modelo="${escapeHtml(s.modelo)}" title="Escribir una recomendación sobre este modelo">
                            ${escapeHtml(s.marca ? `${s.marca} ${s.modelo}` : s.modelo)} <span>${s.busquedas} ${s.busquedas === 1 ? 'búsqueda' : 'búsquedas'}</span>
                        </button>`).join('')}
                </div>
            </section>` : ''}`;

    cont.querySelectorAll('[data-recomendar]').forEach((b) => {
        b.addEventListener('click', () => {
            const o = m.oportunidades.find((x) => x.idVehiculo === b.dataset.recomendar);
            prepararOportunidad(o);
        });
    });
    cont.querySelectorAll('[data-escribir-modelo]').forEach((b) => {
        b.addEventListener('click', () => prepararTema('tendencia', b.dataset.marca, b.dataset.modelo));
    });
    cont.querySelectorAll('.sin-oferta-chip').forEach((b) => {
        // Si la búsqueda no trae marca (texto libre de una marca que no está
        // en el catálogo), no precargamos el modelo solo: un modelo necesita marca.
        const marca = b.dataset.marca;
        b.addEventListener('click', () => prepararTema('tendencia', marca, marca ? b.dataset.modelo : '',
            `Mucha demanda de ${marca ? marca + ' ' : ''}${b.dataset.modelo} y pocos publicados`));
    });
}

function kpi(valor, etiqueta, detalle = '') {
    return `
        <div class="asesor-kpi">
            <strong>${valor}</strong>
            <span>${etiqueta}</span>
            ${detalle ? `<small>${detalle}</small>` : ''}
        </div>`;
}

function oportunidad(o) {
    return `
        <div class="oportunidad">
            <a class="oportunidad-auto" href="${route('car-detail')}?id=${encodeURIComponent(o.idVehiculo)}">
                <strong>${escapeHtml(o.marca)} ${escapeHtml(o.modelo)} ${escapeHtml(o.anio)}</strong>
                <span>${numero(o.kilometraje)} km</span>
            </a>
            <div class="oportunidad-precio">
                <strong>${precio(o.precio)}</strong>
                <span>Mediana de ${o.comparables} similares: ${precio(o.precioReferencia)}</span>
            </div>
            <span class="oportunidad-dif">${o.diferenciaPct} %</span>
            <button type="button" class="btn btn-ghost btn-sm" data-recomendar="${escapeHtml(o.idVehiculo)}">Recomendar</button>
        </div>`;
}

function tablaModelos(modelos) {
    return `
        <div class="dash-table-wrap">
            <table class="dash-table asesor-tabla">
                <thead>
                    <tr>
                        <th scope="col">Modelo</th>
                        <th scope="col" class="num">Publicados</th>
                        <th scope="col" class="num">Precio mín – máx</th>
                        <th scope="col" class="num">Mediana</th>
                        <th scope="col" class="num">Km mediano</th>
                        <th scope="col" class="num">Búsquedas</th>
                        <th scope="col">Demanda</th>
                        <th scope="col" class="num">Ventas</th>
                        <th scope="col" class="num">Días hasta vender</th>
                        <th scope="col"><span class="sr-only">Acciones</span></th>
                    </tr>
                </thead>
                <tbody>
                    ${modelos.map((x) => {
                        const d = DEMANDA[x.demanda] || DEMANDA.baja;
                        return `
                            <tr>
                                <th scope="row">
                                    <a href="${route('cars')}?marca=${encodeURIComponent(x.marca)}&modelo=${encodeURIComponent(x.modelo)}">${escapeHtml(x.marca)} ${escapeHtml(x.modelo)}</a>
                                    ${x.anioMediano ? `<span class="dash-sub">año mediano ${Math.round(x.anioMediano)}</span>` : ''}
                                </th>
                                <td class="num">${numero(x.publicados)}</td>
                                <td class="num">${x.precioMin == null ? '—' : `${precio(x.precioMin)} – ${precio(x.precioMax)}`}</td>
                                <td class="num"><strong>${precio(x.precioMediano)}</strong></td>
                                <td class="num">${numero(x.kmMediano)}</td>
                                <td class="num">${numero(x.busquedas)}</td>
                                <td><span class="demanda ${d.clase}">${d.texto}</span></td>
                                <td class="num">${numero(x.ventas)}${x.precioMedianoVenta != null ? `<span class="dash-sub">a ${precio(x.precioMedianoVenta)}</span>` : ''}</td>
                                <td class="num">${x.diasPromedioVenta == null ? '—' : numero(x.diasPromedioVenta)}</td>
                                <td><button type="button" class="btn btn-ghost btn-sm" data-escribir-modelo data-marca="${escapeHtml(x.marca)}" data-modelo="${escapeHtml(x.modelo)}">Escribir</button></td>
                            </tr>`;
                    }).join('')}
                </tbody>
            </table>
        </div>
        <p class="asesor-ayuda">Demanda = búsquedas de los últimos 30 días por cada auto publicado: alta con 3 o más, media con al menos 1, baja con menos de 1.</p>`;
}

/* ---------- Formulario ---------- */

let vehiculoElegido = null;

function bindFormulario() {
    const contenido = document.getElementById('recoContenido');
    contenido.addEventListener('input', () => {
        document.getElementById('recoContador').textContent = contenido.value.length;
    });
    document.getElementById('recoCancelar').addEventListener('click', limpiarFormulario);
    document.getElementById('recoForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        await guardar();
    });
}

function mostrarAutoElegido() {
    const caja = document.getElementById('recoAutoElegido');
    const marca = document.getElementById('recoMarca');
    const modelo = document.getElementById('recoModelo');
    if (!vehiculoElegido) {
        caja.classList.add('hidden');
        caja.innerHTML = '';
        marca.disabled = false;
        modelo.disabled = false;
        return;
    }
    const v = vehiculoElegido;
    caja.innerHTML = `
        <span>🚗 Recomendás este auto: <strong>${escapeHtml(v.marca)} ${escapeHtml(v.modelo)}${v.anio ? ' ' + escapeHtml(v.anio) : ''}</strong>${v.precio ? ` · ${formatPrice(v.precio)}` : ''}</span>
        <button type="button" class="btn btn-ghost btn-sm" id="quitarAuto">Quitar</button>`;
    caja.classList.remove('hidden');
    // Marca y modelo los completa el backend desde el auto.
    marca.value = v.marca;
    modelo.value = v.modelo;
    marca.disabled = true;
    modelo.disabled = true;
    document.getElementById('quitarAuto').addEventListener('click', () => {
        vehiculoElegido = null;
        mostrarAutoElegido();
    });
}

function irAlFormulario() {
    document.getElementById('nuevaRecomendacion').scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => document.getElementById('recoTitulo').focus({ preventScroll: true }), 400);
}

function prepararOportunidad(o) {
    limpiarFormulario();
    document.getElementById('recoTipo').value = 'oportunidad';
    vehiculoElegido = { idVehiculo: o.idVehiculo, marca: o.marca, modelo: o.modelo, anio: o.anio, precio: o.precio };
    mostrarAutoElegido();
    document.getElementById('recoTitulo').value =
        `${o.marca} ${o.modelo} ${o.anio} un ${Math.abs(o.diferenciaPct)} % debajo de su precio habitual`;
    const contenido = document.getElementById('recoContenido');
    contenido.value = `Está publicado a ${formatPrice(o.precio)}, cuando la mediana de los otros ${o.comparables} ${o.marca} ${o.modelo} publicados es ${formatPrice(o.precioReferencia)}. `;
    contenido.dispatchEvent(new Event('input'));
    irAlFormulario();
}

function prepararTema(tipo, marca, modelo, titulo = '') {
    limpiarFormulario();
    document.getElementById('recoTipo').value = tipo;
    document.getElementById('recoMarca').value = marca || '';
    document.getElementById('recoModelo').value = modelo || '';
    document.getElementById('recoTitulo').value = titulo;
    irAlFormulario();
}

function limpiarFormulario() {
    document.getElementById('recoForm').reset();
    document.getElementById('recoId').value = '';
    document.getElementById('recoContador').textContent = '0';
    document.getElementById('formTitulo').textContent = 'Nueva recomendación';
    document.getElementById('recoGuardar').textContent = 'Publicar recomendación';
    document.getElementById('recoCancelar').classList.add('hidden');
    clearAlert('recoFeedback');
    vehiculoElegido = null;
    mostrarAutoElegido();
}

function editar(r) {
    limpiarFormulario();
    document.getElementById('recoId').value = r.idRecomendacion;
    document.getElementById('recoTipo').value = r.tipo;
    document.getElementById('recoMarca').value = r.marca || '';
    document.getElementById('recoModelo').value = r.modelo || '';
    document.getElementById('recoTitulo').value = r.titulo;
    const contenido = document.getElementById('recoContenido');
    contenido.value = r.contenido;
    contenido.dispatchEvent(new Event('input'));
    vehiculoElegido = r.vehiculo ? { ...r.vehiculo } : null;
    mostrarAutoElegido();
    document.getElementById('formTitulo').textContent = 'Editar recomendación';
    document.getElementById('recoGuardar').textContent = 'Guardar cambios';
    document.getElementById('recoCancelar').classList.remove('hidden');
    irAlFormulario();
}

async function guardar() {
    const id = document.getElementById('recoId').value;
    const body = {
        tipo: document.getElementById('recoTipo').value,
        titulo: document.getElementById('recoTitulo').value.trim(),
        contenido: document.getElementById('recoContenido').value.trim(),
    };
    if (vehiculoElegido) {
        body.idVehiculo = vehiculoElegido.idVehiculo;
    } else {
        body.marca = document.getElementById('recoMarca').value.trim() || null;
        body.modelo = document.getElementById('recoModelo').value.trim() || null;
        if (id) body.idVehiculo = null; // al editar, quitar el auto si se sacó
    }
    if (body.titulo.length < 5) return showAlert('recoFeedback', 'El título tiene que tener al menos 5 caracteres.', 'error');
    if (body.contenido.length < 20) return showAlert('recoFeedback', 'La recomendación tiene que tener al menos 20 caracteres.', 'error');
    if (body.modelo && !body.marca) return showAlert('recoFeedback', 'Si indicás un modelo, indicá también la marca.', 'error');

    const btn = document.getElementById('recoGuardar');
    setButtonLoading(btn, true, 'Guardando...');
    try {
        await apiCall(id ? `/asesor/recomendaciones/${id}` : '/asesor/recomendaciones', {
            method: id ? 'PATCH' : 'POST',
            body: JSON.stringify(body),
        });
        limpiarFormulario();
        showAlert('recoFeedback', id ? 'Recomendación actualizada.' : '¡Publicada! Ya aparece en Consejos y en la ficha de los autos a los que aplica.', 'success');
        await cargarMisRecomendaciones();
    } catch (err) {
        showAlert('recoFeedback', err.message, 'error');
    } finally {
        setButtonLoading(btn, false);
    }
}

/* ---------- Mis recomendaciones ---------- */

async function cargarMisRecomendaciones() {
    const cont = document.getElementById('misRecomendaciones');
    try {
        misRecomendaciones = await apiCall('/asesor/recomendaciones/mias');
    } catch (err) {
        cont.innerHTML = `<p class="asesor-vacio">No pudimos cargar tus recomendaciones: ${escapeHtml(err.message)}</p>`;
        return;
    }
    if (!misRecomendaciones.length) {
        cont.innerHTML = '<p class="asesor-vacio">Todavía no publicaste recomendaciones. Empezá por una oportunidad de arriba.</p>';
        return;
    }
    cont.innerHTML = misRecomendaciones.map((r) => Components.recomendacionCard(r, {
        acciones: `
            <span class="reco-acciones">
                <button type="button" class="btn btn-ghost btn-sm" data-editar="${escapeHtml(r.idRecomendacion)}">Editar</button>
                <button type="button" class="btn btn-ghost btn-sm" data-borrar="${escapeHtml(r.idRecomendacion)}" style="color: var(--color-danger);">Eliminar</button>
            </span>`,
    })).join('');
    cont.querySelectorAll('[data-editar]').forEach((b) => b.addEventListener('click', () => {
        editar(misRecomendaciones.find((r) => r.idRecomendacion === b.dataset.editar));
    }));
    cont.querySelectorAll('[data-borrar]').forEach((b) => b.addEventListener('click', async () => {
        if (!confirm('¿Eliminar esta recomendación?')) return;
        try {
            await apiCall(`/asesor/recomendaciones/${b.dataset.borrar}`, { method: 'DELETE' });
            await cargarMisRecomendaciones();
        } catch (err) {
            showAlert('recoFeedback', err.message, 'error');
        }
    }));
}
