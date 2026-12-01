/* Extra #7 — Ranking de vendedores mejor calificados.
   Los tres primeros van en tarjetas destacadas y el resto en una lista.
   El orden lo calcula el backend (promedio ponderado). */

document.addEventListener('DOMContentLoaded', cargarRanking);

async function cargarRanking() {
    const cont = document.getElementById('rankingContent');
    let ranking;
    try {
        ranking = await apiCall('/calificaciones/ranking?limite=50');
    } catch (err) {
        cont.innerHTML = Components.emptyState({
            icon: '⚠️',
            title: 'No pudimos cargar el ranking',
            message: err.message,
        });
        return;
    }
    if (!Array.isArray(ranking) || ranking.length === 0) {
        cont.innerHTML = Components.emptyState({
            icon: '🏆',
            title: 'Todavía no hay vendedores calificados',
            message: 'El ranking aparece cuando los compradores califican sus primeras compras.',
            action: `<a href="${route('cars')}" class="btn btn-primary">Ver el catálogo</a>`,
        });
        return;
    }
    const podio = ranking.slice(0, 3);
    const resto = ranking.slice(3);
    cont.innerHTML = `
        <div class="podio">${podio.map(tarjetaPodio).join('')}</div>
        ${resto.length ? `
            <ol class="ranking-lista" start="4">
                ${resto.map(filaRanking).join('')}
            </ol>` : ''}`;
}

const MEDALLAS = ['🥇', '🥈', '🥉'];

function datosVendedor(v) {
    const partes = [Components.cantidadCalificaciones(v.cantidad)];
    partes.push(v.ventas === 1 ? '1 venta' : `${v.ventas} ventas`);
    if (v.publicacionesActivas) {
        partes.push(v.publicacionesActivas === 1 ? '1 auto publicado' : `${v.publicacionesActivas} autos publicados`);
    }
    return partes.join(' · ');
}

function tarjetaPodio(v) {
    return `
        <a class="podio-card podio-${v.posicion}" href="${Components.vendedorHref(v.idVendedor)}">
            <span class="podio-medalla" aria-label="Puesto ${v.posicion}">${MEDALLAS[v.posicion - 1] || v.posicion}</span>
            <span class="vendedor-avatar" aria-hidden="true">${escapeHtml(Components.iniciales(v.nombre))}</span>
            <span class="podio-nombre">${escapeHtml(v.nombre)}</span>
            <span class="vendedor-estrellas" aria-label="Promedio ${v.promedio} de 5">
                <span class="stars" aria-hidden="true">${Components.estrellas(v.promedio)}</span>
                <strong>${v.promedio.toLocaleString('es-AR')}</strong>
            </span>
            <span class="podio-datos">${datosVendedor(v)}</span>
            ${v.miembroDesde ? `<span class="podio-miembro">Miembro desde ${v.miembroDesde}</span>` : ''}
        </a>`;
}

function filaRanking(v) {
    return `
        <li>
            <a class="ranking-fila" href="${Components.vendedorHref(v.idVendedor)}">
                <span class="ranking-pos">${v.posicion}</span>
                <span class="vendedor-avatar vendedor-avatar-sm" aria-hidden="true">${escapeHtml(Components.iniciales(v.nombre))}</span>
                <span class="ranking-cuerpo">
                    <span class="ranking-nombre">${escapeHtml(v.nombre)}</span>
                    <span class="ranking-datos">${datosVendedor(v)}</span>
                </span>
                <span class="vendedor-estrellas" aria-label="Promedio ${v.promedio} de 5">
                    <span class="stars" aria-hidden="true">${Components.estrellas(v.promedio)}</span>
                    <strong>${v.promedio.toLocaleString('es-AR')}</strong>
                </span>
            </a>
        </li>`;
}
