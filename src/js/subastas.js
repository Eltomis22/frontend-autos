/* Extra #16 — Subastas activas y, para compradores, "Mis ofertas". */

document.addEventListener('DOMContentLoaded', () => {
    cargarSubastas();
    if (Auth.isLoggedIn() && Auth.getRol() === 'comprador') cargarMisOfertas();
});

async function cargarSubastas() {
    const cont = document.getElementById('subastasContainer');
    try {
        const lista = await apiCall('/subastas');
        if (!Array.isArray(lista) || lista.length === 0) {
            cont.innerHTML = Components.emptyState({
                icon: '🔨',
                title: 'No hay subastas activas en este momento',
                message: 'Volvé más tarde o mirá los autos con precio fijo del catálogo.',
                action: `<a href="${route('cars')}" class="btn btn-primary">Ver el catálogo</a>`,
            });
            return;
        }
        cont.innerHTML = `<div class="cars-grid">${lista.map((v) => Components.carCard(v)).join('')}</div>`;
    } catch (err) {
        cont.innerHTML = Components.emptyState({
            icon: '⚠️',
            title: 'No pudimos cargar las subastas',
            message: err.message,
        });
    }
}

const RESULTADOS = {
    ganando: { texto: 'Vas ganando', clase: 'is-ganando' },
    superada: { texto: 'Te superaron', clase: 'is-superada' },
    ganada: { texto: '🏆 Ganaste', clase: 'is-ganada' },
    perdida: { texto: 'No ganaste', clase: 'is-perdida' },
};

async function cargarMisOfertas() {
    let lista;
    try {
        lista = await apiCall('/subastas/mis-ofertas');
    } catch {
        return; // es un complemento: si falla, la sección queda oculta
    }
    if (!Array.isArray(lista) || lista.length === 0) return;

    document.getElementById('misOfertasContainer').innerHTML = lista.map(({ vehiculo: v, miMejorOferta, resultado }) => {
        const r = RESULTADOS[resultado] || { texto: resultado, clase: '' };
        const foto = Components.imageUrls(v)[0] || '';
        const mejor = v.subasta && v.subasta.mejorOferta != null ? v.subasta.mejorOferta : null;
        const terminada = resultado === 'ganada' || resultado === 'perdida';
        return `
            <a class="mi-oferta" href="${route('car-detail')}?id=${encodeURIComponent(v.idVehiculo)}">
                <span class="mi-oferta-foto">${foto ? `<img src="${escapeHtml(foto)}" alt="">` : ''}</span>
                <span class="mi-oferta-cuerpo">
                    <span class="mi-oferta-titulo">${escapeHtml(v.marca)} ${escapeHtml(v.modelo)} ${escapeHtml(v.anio)}</span>
                    <span class="mi-oferta-datos">
                        Tu mejor oferta: <strong>${formatPrice(miMejorOferta)}</strong>
                        ${mejor != null && mejor !== miMejorOferta ? ` · ${terminada ? 'Ganadora' : 'Actual'}: ${formatPrice(mejor)}` : ''}
                    </span>
                    <span class="mi-oferta-datos">
                        ${terminada
                            ? `Cerró el ${escapeHtml(Components.fechaCierre(v.subastaCierre))}`
                            : Components.cuentaRegresiva(v.subastaCierre)}
                    </span>
                </span>
                <span class="mi-oferta-estado ${r.clase}">${r.texto}</span>
            </a>`;
    }).join('');
    Components.iniciarCuentasRegresivas();
    document.getElementById('misOfertasSection').classList.remove('hidden');
}
