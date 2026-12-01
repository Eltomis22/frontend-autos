/* =========================================================
   Dashboard de estadísticas del vendedor (extra opcional #8)

   - Tarjetas con el resumen del período (visitas, consultas, favoritos…).
   - Gráfico de barras de visitas por día (SVG propio, sin librerías),
     con detalle al pasar el mouse y los mismos datos en una tabla.
   - Tabla con el rendimiento de cada publicación.
   Requiere app.js y components.js.
   ========================================================= */

const DIAS_KEY = 'dashboardDias';
let diasActuales = 30;

document.addEventListener('DOMContentLoaded', () => {
    renderNavbar('dashboard');

    if (!Auth.isLoggedIn()) {
        window.location.href = 'login.html';
        return;
    }
    if (Auth.getRol() !== 'vendedor') {
        document.getElementById('dashContent').innerHTML = Components.emptyState({
            icon: '🔒',
            title: 'Sección exclusiva para vendedores',
            message: 'Las estadísticas muestran el rendimiento de tus publicaciones.',
        });
        return;
    }

    try {
        const guardado = Number(localStorage.getItem(DIAS_KEY));
        if ([7, 30, 90].includes(guardado)) diasActuales = guardado;
    } catch { /* sin storage: queda 30 */ }

    document.querySelectorAll('[data-dias]').forEach((btn) => {
        btn.addEventListener('click', () => {
            diasActuales = Number(btn.dataset.dias);
            try { localStorage.setItem(DIAS_KEY, String(diasActuales)); } catch { /* ignorar */ }
            cargarDashboard();
        });
    });
    cargarDashboard();
});

async function cargarDashboard() {
    document.querySelectorAll('[data-dias]').forEach((btn) => {
        const activo = Number(btn.dataset.dias) === diasActuales;
        btn.classList.toggle('is-active', activo);
        btn.setAttribute('aria-pressed', String(activo));
    });

    const cont = document.getElementById('dashContent');
    cont.innerHTML = Components.loading();
    try {
        const data = await apiCall(`/estadisticas/vendedor?dias=${diasActuales}`);
        renderDashboard(data);
    } catch (err) {
        cont.innerHTML = Components.emptyState({
            icon: '⚠️',
            title: 'No se pudieron cargar las estadísticas',
            message: err.message,
        });
    }
}

/* ---------- Helpers de formato ---------- */

const numero = (n) => Number(n || 0).toLocaleString('es-AR');

function porcentaje(v) {
    return v == null ? '—' : `${String(v).replace('.', ',')} %`;
}

function fechaCorta(iso) {
    const [, m, d] = iso.split('-');
    return `${Number(d)}/${Number(m)}`;
}

function fechaLarga(iso) {
    return new Date(`${iso}T12:00:00`).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
}

/* ---------- Render ---------- */

function renderDashboard(data) {
    const cont = document.getElementById('dashContent');
    const { resumen, autos, visitasPorDia, periodoDias } = data;

    if (!autos.length) {
        cont.innerHTML = Components.emptyState({
            icon: '📊',
            title: 'Todavía no tenés publicaciones',
            message: 'Cuando publiques un auto vas a ver acá cuántas personas lo miran y lo consultan.',
            action: '<a href="publish.html" class="btn btn-primary">Publicar un auto</a>',
        });
        return;
    }

    cont.innerHTML = `
        ${renderTarjetas(resumen, periodoDias)}
        ${renderMasVisto(resumen)}
        <section class="dash-card" aria-labelledby="graficoTitulo">
            <div class="dash-card-head">
                <h2 id="graficoTitulo">Visitas por día</h2>
                <span class="dash-card-note">Últimos ${periodoDias} días · ${numero(resumen.visitasPeriodo)} en total</span>
            </div>
            <div class="dash-chart" id="dashChart"></div>
            <details class="dash-details">
                <summary>Ver los datos en una tabla</summary>
                ${renderTablaDias(visitasPorDia)}
            </details>
        </section>
        <section class="dash-card" aria-labelledby="autosTitulo">
            <div class="dash-card-head">
                <h2 id="autosTitulo">Rendimiento por publicación</h2>
                <span class="dash-card-note">Ordenado por visitas de los últimos ${periodoDias} días</span>
            </div>
            ${renderTablaAutos(autos, periodoDias)}
        </section>`;

    const chart = document.getElementById('dashChart');
    renderGrafico(chart, visitasPorDia);
    serieActual = visitasPorDia;
    if (!redibujoEnganchado) {
        redibujoEnganchado = true;
        let espera = null;
        window.addEventListener('resize', () => {
            clearTimeout(espera);
            espera = setTimeout(() => {
                const c = document.getElementById('dashChart');
                if (c && serieActual) renderGrafico(c, serieActual);
            }, 150);
        });
    }
}

let serieActual = null;
let redibujoEnganchado = false;

function renderTarjetas(r, dias) {
    const tarjetas = [
        { label: `Visitas (${dias} días)`, valor: numero(r.visitasPeriodo), sub: `${numero(r.visitantesUnicos)} personas distintas` },
        { label: 'Consultas recibidas', valor: numero(r.consultas), sub: r.consultasSinLeer ? `<a href="consultas.html">${numero(r.consultasSinLeer)} sin leer →</a>` : 'Todas leídas' },
        { label: 'En favoritos', valor: numero(r.favoritos), sub: 'Compradores que guardaron tus autos' },
        { label: 'Tasa de consulta', valor: porcentaje(r.conversion), sub: 'Consultas cada 100 visitas (histórico)' },
        { label: 'Publicaciones', valor: numero(r.publicaciones), sub: `${numero(r.visitasTotales)} visitas desde que publicaste` },
    ];
    return `
        <div class="dash-kpis">
            ${tarjetas.map((t) => `
                <div class="dash-kpi">
                    <span class="dash-kpi-label">${t.label}</span>
                    <strong class="dash-kpi-value">${t.valor}</strong>
                    <span class="dash-kpi-sub">${t.sub}</span>
                </div>`).join('')}
        </div>`;
}

function renderMasVisto(r) {
    if (!r.masVisto) return '';
    return `
        <p class="dash-highlight">
            🏆 Tu publicación más vista es
            <a href="car-detail.html?id=${encodeURIComponent(r.masVisto.idVehiculo)}">${escapeHtml(r.masVisto.nombre)}</a>,
            con ${numero(r.masVisto.visitas)} ${r.masVisto.visitas === 1 ? 'visita' : 'visitas'} en el período.
        </p>`;
}

function renderTablaAutos(autos, dias) {
    return `
        <div class="dash-table-wrap">
            <table class="dash-table">
                <thead>
                    <tr>
                        <th scope="col">Vehículo</th>
                        <th scope="col" class="num">Precio</th>
                        <th scope="col" class="num">Visitas (${dias} d)</th>
                        <th scope="col" class="num">Visitas totales</th>
                        <th scope="col" class="num">Consultas</th>
                        <th scope="col" class="num">Favoritos</th>
                        <th scope="col" class="num">Tasa de consulta</th>
                    </tr>
                </thead>
                <tbody>
                    ${autos.map((a) => `
                        <tr>
                            <th scope="row">
                                <a href="car-detail.html?id=${encodeURIComponent(a.idVehiculo)}">${escapeHtml(a.marca)} ${escapeHtml(a.modelo)}</a>${a.vendido ? ' <span class="dash-badge dash-badge-vendido">Vendido</span>' : ''}
                                <span class="dash-sub">${escapeHtml(a.anio)} · publicado el ${new Date(a.fechaPublicacion).toLocaleDateString('es-AR')}</span>
                            </th>
                            <td class="num">${formatPrice(a.precio)}</td>
                            <td class="num"><strong>${numero(a.visitasPeriodo)}</strong></td>
                            <td class="num">${numero(a.visitasTotales)}</td>
                            <td class="num">${numero(a.consultas)}${a.consultasSinLeer ? ` <span class="dash-badge" title="Sin leer">${a.consultasSinLeer} nuevas</span>` : ''}</td>
                            <td class="num">${numero(a.favoritos)}</td>
                            <td class="num">${porcentaje(a.conversion)}</td>
                        </tr>`).join('')}
                </tbody>
            </table>
        </div>`;
}

function renderTablaDias(serie) {
    return `
        <div class="dash-table-wrap">
            <table class="dash-table dash-table-compact">
                <thead><tr><th scope="col">Día</th><th scope="col" class="num">Visitas</th></tr></thead>
                <tbody>
                    ${serie.slice().reverse().map((d) => `
                        <tr><th scope="row">${fechaLarga(d.fecha)}</th><td class="num">${numero(d.visitas)}</td></tr>`).join('')}
                </tbody>
            </table>
        </div>`;
}

/**
 * Gráfico de barras de una sola serie en SVG.
 * - Barras finas con la punta superior redondeada y 2 px de separación.
 * - Eje y con 3 líneas de guía tenues; etiquetas del eje x espaciadas.
 * - Cada día tiene un área de hover más grande que la barra, que muestra
 *   el detalle en un tooltip (y también funciona con teclado).
 */
function renderGrafico(cont, serie) {
    const total = serie.reduce((t, d) => t + d.visitas, 0);
    if (total === 0) {
        cont.innerHTML = '<p class="dash-chart-empty">Todavía no hay visitas en este período. Compartí tus publicaciones para empezar a sumar.</p>';
        return;
    }

    // Se dibuja al ancho real del contenedor: así el texto de los ejes
    // queda siempre del mismo tamaño (no se estira con la pantalla).
    const W = Math.max(300, Math.round(cont.clientWidth || 720));
    const H = 220;
    const M = { top: 12, right: 8, bottom: 26, left: 34 };
    const ancho = W - M.left - M.right;
    const alto = H - M.top - M.bottom;
    const max = Math.max(...serie.map((d) => d.visitas));
    const paso = Math.max(1, Math.ceil(max / 3));
    const tope = paso * 3;
    const banda = ancho / serie.length;
    const anchoBarra = Math.max(2, Math.min(18, banda - 2));
    const y = (v) => M.top + alto - (v / tope) * alto;
    const cadaCuanto = serie.length <= 7 ? 1 : serie.length <= 31 ? 5 : 14;

    const grilla = [0, paso, paso * 2, tope].map((v) => `
        <line x1="${M.left}" x2="${W - M.right}" y1="${y(v)}" y2="${y(v)}" class="dash-grid${v === 0 ? ' is-base' : ''}"/>
        <text x="${M.left - 6}" y="${y(v) + 4}" text-anchor="end" class="dash-axis">${v}</text>`).join('');

    const barras = serie.map((d, i) => {
        const x = M.left + i * banda + (banda - anchoBarra) / 2;
        const h = (d.visitas / tope) * alto;
        const r = Math.min(4, anchoBarra / 2, h);
        const base = M.top + alto;
        // Rectángulo con solo las esquinas superiores redondeadas, apoyado en la base.
        const barra = d.visitas > 0
            ? `<path class="dash-bar" d="M${x},${base} V${base - h + r} Q${x},${base - h} ${x + r},${base - h} H${x + anchoBarra - r} Q${x + anchoBarra},${base - h} ${x + anchoBarra},${base - h + r} V${base} Z"/>`
            : '';
        const etiqueta = (serie.length - 1 - i) % cadaCuanto === 0
            ? `<text x="${M.left + i * banda + banda / 2}" y="${H - 8}" text-anchor="middle" class="dash-axis">${fechaCorta(d.fecha)}</text>`
            : '';
        return `
            <g class="dash-day" tabindex="0" data-i="${i}" aria-label="${fechaLarga(d.fecha)}: ${d.visitas} ${d.visitas === 1 ? 'visita' : 'visitas'}">
                <rect class="dash-hit" x="${M.left + i * banda}" y="${M.top}" width="${banda}" height="${alto}"/>
                ${barra}
            </g>${etiqueta}`;
    }).join('');

    cont.innerHTML = `
        <svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" class="dash-svg" role="img" aria-label="Visitas por día en los últimos ${serie.length} días">
            ${grilla}${barras}
        </svg>
        <div class="dash-tooltip hidden" role="status"></div>`;

    const tooltip = cont.querySelector('.dash-tooltip');
    const svg = cont.querySelector('svg');
    const mostrar = (g) => {
        const d = serie[Number(g.dataset.i)];
        tooltip.innerHTML = `<strong>${numero(d.visitas)} ${d.visitas === 1 ? 'visita' : 'visitas'}</strong><span>${fechaLarga(d.fecha)}</span>`;
        tooltip.classList.remove('hidden');
        const caja = g.querySelector('.dash-hit').getBoundingClientRect();
        const base = cont.getBoundingClientRect();
        const centro = caja.left - base.left + caja.width / 2;
        tooltip.style.left = `${Math.min(Math.max(centro, 70), base.width - 70)}px`;
        cont.querySelectorAll('.dash-day.is-hover').forEach((n) => n.classList.remove('is-hover'));
        g.classList.add('is-hover');
    };
    const ocultar = () => {
        tooltip.classList.add('hidden');
        cont.querySelectorAll('.dash-day.is-hover').forEach((n) => n.classList.remove('is-hover'));
    };
    svg.querySelectorAll('.dash-day').forEach((g) => {
        g.addEventListener('mouseenter', () => mostrar(g));
        g.addEventListener('focus', () => mostrar(g));
        g.addEventListener('blur', ocultar);
    });
    svg.addEventListener('mouseleave', ocultar);
}
