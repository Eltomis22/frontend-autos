/* Extra #7 — Perfil público de un vendedor: reputación, distribución de
   estrellas, últimas calificaciones y los autos que tiene publicados. */

document.addEventListener('DOMContentLoaded', () => {
    const id = new URLSearchParams(window.location.search).get('id');
    if (!id) {
        mostrarError('Falta indicar el vendedor.');
        return;
    }
    cargarPerfil(id);
});

function mostrarError(msg) {
    document.getElementById('perfilContent').innerHTML = Components.emptyState({
        icon: '⚠️',
        title: 'No pudimos mostrar este vendedor',
        message: msg,
        action: `<a href="vendedores.html" class="btn btn-primary">Ver el ranking</a>`,
    });
}

async function cargarPerfil(id) {
    let perfil;
    let autos;
    try {
        [perfil, autos] = await Promise.all([
            apiCall(`/calificaciones/vendedor/${encodeURIComponent(id)}`),
            apiCall(`/vehiculos?vendedor=${encodeURIComponent(id)}`).catch(() => []),
        ]);
    } catch (err) {
        mostrarError(err.message);
        return;
    }
    const nombre = perfil.vendedor.nombre;
    document.title = `${nombre} — CATO Group`;

    document.getElementById('perfilContent').innerHTML = `
        <section class="perfil-header">
            <span class="vendedor-avatar vendedor-avatar-lg" aria-hidden="true">${escapeHtml(Components.iniciales(nombre))}</span>
            <div class="perfil-info">
                <h1>${escapeHtml(nombre)}</h1>
                <span class="perfil-meta">
                    Vendedor${perfil.vendedor.miembroDesde ? ` · Miembro desde ${perfil.vendedor.miembroDesde}` : ''}
                </span>
                ${perfil.posicionRanking
                    ? `<a class="perfil-ranking" href="vendedores.html">🏆 Puesto ${perfil.posicionRanking} en el ranking de vendedores</a>`
                    : ''}
            </div>
            <div class="perfil-stats">
                ${stat(perfil.ventas, perfil.ventas === 1 ? 'venta' : 'ventas')}
                ${stat(perfil.publicacionesActivas, perfil.publicacionesActivas === 1 ? 'auto publicado' : 'autos publicados')}
                ${stat(perfil.cantidad, perfil.cantidad === 1 ? 'calificación' : 'calificaciones')}
            </div>
        </section>

        <div class="perfil-grid">
            <section class="perfil-card">
                <h2>Calificaciones</h2>
                ${renderResumen(perfil)}
            </section>
            <section class="perfil-card">
                <h2>Lo que dicen sus compradores</h2>
                ${renderComentarios(perfil.ultimas || [])}
            </section>
        </div>

        <section class="perfil-autos">
            <h2 class="section-title" style="font-size: 1.4rem;">Autos publicados</h2>
            ${Array.isArray(autos) && autos.length
                ? `<div class="cars-grid">${autos.map((a) => Components.carCard(a)).join('')}</div>`
                : '<p class="perfil-vacio">No tiene autos publicados en este momento.</p>'}
        </section>`;
}

function stat(valor, etiqueta) {
    return `
        <div class="perfil-stat">
            <strong>${Number(valor || 0).toLocaleString('es-AR')}</strong>
            <span>${etiqueta}</span>
        </div>`;
}

function renderResumen(perfil) {
    if (!perfil.cantidad) {
        return '<p class="perfil-vacio">Todavía no recibió calificaciones. Las califican los compradores después de concretar la compra.</p>';
    }
    const filas = [5, 4, 3, 2, 1].map((n) => {
        const c = perfil.distribucion[n] || 0;
        const pct = Math.round((c / perfil.cantidad) * 100);
        return `
            <div class="dist-fila">
                <span class="dist-label">${n} ★</span>
                <span class="dist-barra" role="img" aria-label="${c} de ${perfil.cantidad} calificaciones con ${n} estrellas"><span style="width: ${pct}%"></span></span>
                <span class="dist-valor">${c}</span>
            </div>`;
    }).join('');
    return `
        <div class="perfil-promedio">
            <strong>${perfil.promedio.toLocaleString('es-AR')}</strong>
            <div>
                <span class="stars" aria-hidden="true">${Components.estrellas(perfil.promedio)}</span>
                <span class="perfil-meta">${Components.cantidadCalificaciones(perfil.cantidad)}</span>
            </div>
        </div>
        <div class="dist">${filas}</div>`;
}

function renderComentarios(ultimas) {
    if (!ultimas.length) return '<p class="perfil-vacio">Todavía no hay comentarios.</p>';
    return `<ul class="comentarios">${ultimas.map((c) => `
        <li class="comentario">
            <div class="comentario-top">
                <span class="stars" aria-label="${c.puntaje} de 5 estrellas">${Components.estrellas(c.puntaje)}</span>
                <span class="comentario-fecha">${new Date(c.fecha).toLocaleDateString('es-AR')}</span>
            </div>
            ${c.comentario ? `<p>“${escapeHtml(c.comentario)}”</p>` : ''}
            <span class="comentario-autor">${escapeHtml(c.comprador)}${c.vehiculo ? ` · compró un ${escapeHtml(c.vehiculo)}` : ''}</span>
        </li>`).join('')}</ul>`;
}
