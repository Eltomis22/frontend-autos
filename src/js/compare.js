/* =========================================================
   Comparador avanzado de vehículos (extra opcional #5)

   - Toma los autos elegidos en el catálogo (localStorage 'compareCars').
   - Pide al backend la ficha actualizada y la valoración de IA de cada uno.
   - Muestra una tabla por secciones y resalta el mejor valor de cada fila.
   - Resume qué auto gana en más criterios y permite ver solo las diferencias.
   ========================================================= */

const COMPARE_KEY = 'compareCars';
const SOLO_DIF_KEY = 'compareSoloDiferencias';
const ANIO_ACTUAL = new Date().getFullYear();

document.addEventListener('DOMContentLoaded', () => {
    renderNavbar('cars');
    initComparador();
});

async function initComparador() {
    const guardados = leerSeleccion();

    if (guardados.length < 2) {
        renderSinAutos();
        return;
    }

    const body = document.getElementById('compareBody');
    body.innerHTML = `<tr><td colspan="${guardados.length + 1}">${Components.loading()}</td></tr>`;

    const items = await cargarDatos(guardados);
    if (items.length < 2) {
        guardarSeleccion(items.map((i) => i.car));
        renderSinAutos();
        return;
    }

    bindSoloDiferencias(items);
    renderComparison(items);
}

/* ---------- Selección guardada ---------- */

function leerSeleccion() {
    try {
        const cars = JSON.parse(localStorage.getItem(COMPARE_KEY) || '[]');
        return Array.isArray(cars) ? cars : [];
    } catch (err) {
        console.warn('compareCars inválido en localStorage:', err);
        return [];
    }
}

function guardarSeleccion(cars) {
    try {
        localStorage.setItem(COMPARE_KEY, JSON.stringify(cars));
    } catch {
        /* storage no disponible: la comparación sigue funcionando en memoria */
    }
}

function renderSinAutos() {
    document.querySelector('main .container').innerHTML = Components.emptyState({
        icon: '⚖️',
        title: 'No hay vehículos para comparar',
        message: 'Volvé al catálogo, seleccioná al menos 2 autos y hacé clic en Comparar.',
        action: '<a href="cars.html" class="btn btn-primary">Ir al catálogo</a>',
    });
}

/**
 * Trae la ficha actualizada y la valoración de IA de cada auto.
 * Si la ficha falla (por ejemplo, el auto se borró) se descarta;
 * si falla solo la IA, el auto se compara igual sin esos datos.
 */
async function cargarDatos(guardados) {
    const resultados = await Promise.all(guardados.map(async (cached) => {
        const id = cached.idVehiculo;
        const [car, ia] = await Promise.all([
            apiCall(`/vehiculos/${id}`).catch(() => null),
            apiCall(`/ia/analizar/${id}`).catch(() => null),
        ]);
        return car ? { car, ia } : null;
    }));
    return resultados.filter(Boolean);
}

/* ---------- Definición de filas ---------- */

const ESTADO_RANK = { reparacion: 0, regular: 1, bueno: 2, excelente: 3 };

function claseEstado(ia) {
    const estado = (ia?.estadoGeneral || '').toLowerCase();
    if (estado.includes('excel')) return 'excelente';
    if (estado.includes('buen')) return 'bueno';
    if (estado.includes('regular')) return 'regular';
    if (estado.includes('reparac')) return 'reparacion';
    return null;
}

function observaciones(ia) {
    if (!ia || typeof ia.danosVisibles !== 'string') return [];
    return ia.danosVisibles.split('|').map((s) => s.trim()).filter(Boolean);
}

function antiguedad(car) {
    return Math.max(0, ANIO_ACTUAL - Number(car.anio));
}

function kmPorAnio(car) {
    if (car.kilometraje == null) return null;
    return Math.round(Number(car.kilometraje) / Math.max(1, antiguedad(car)));
}

/** Diferencia porcentual del precio publicado contra el centro del rango de la IA. */
function difVsMercado({ car, ia }) {
    const min = Number(ia?.precioEstimadoMin);
    const max = Number(ia?.precioEstimadoMax);
    if (!ia || isNaN(min) || isNaN(max) || ia.precioEstimadoMin == null) return null;
    const medio = (min + max) / 2;
    if (!medio) return null;
    return Math.round(((Number(car.precio) - medio) / medio) * 100);
}

function texto(v) {
    return v != null && v !== '' ? escapeHtml(String(v)) : '—';
}

/**
 * Cada fila define cómo mostrar el valor y, si corresponde, cómo elegir
 * el mejor: `best: 'min'` o `'max'` sobre lo que devuelve `score`.
 * Las filas sin `best` son informativas y no suman al resumen.
 */
const SECCIONES = [
    {
        titulo: 'Precio y mercado',
        filas: [
            {
                label: 'Precio',
                score: ({ car }) => Number(car.precio),
                best: 'min',
                show: ({ car }) => `<strong>${formatPrice(car.precio)}</strong>`,
            },
            {
                label: 'Rango estimado (IA)',
                show: ({ ia }) => (ia && ia.precioEstimadoMin != null
                    ? `${formatPrice(ia.precioEstimadoMin)} – ${formatPrice(ia.precioEstimadoMax)}`
                    : '—'),
            },
            {
                label: 'Precio vs. mercado',
                score: ({ car, ia }) => priceVerdict(car.precio, ia)?.rank ?? null,
                best: 'min',
                show: ({ car, ia }) => {
                    const v = priceVerdict(car.precio, ia);
                    return v ? `<span class="compare-pill ${v.tone}">${v.label}</span>` : '—';
                },
            },
            {
                label: 'Diferencia con la media',
                score: difVsMercado,
                best: 'min',
                show: (item) => {
                    const d = difVsMercado(item);
                    if (d == null) return '—';
                    if (d === 0) return 'En la media';
                    return d > 0 ? `${d}% por encima` : `${Math.abs(d)}% por debajo`;
                },
            },
        ],
    },
    {
        titulo: 'Estado según la IA',
        filas: [
            {
                label: 'Estado general',
                score: ({ ia }) => {
                    const c = claseEstado(ia);
                    return c ? ESTADO_RANK[c] : null;
                },
                best: 'max',
                show: ({ ia }) => {
                    const c = claseEstado(ia);
                    return c
                        ? `<span class="ia-status ${c} compare-estado">${escapeHtml(ia.estadoGeneral)}</span>`
                        : '—';
                },
            },
            {
                label: 'Observaciones',
                show: ({ ia }) => {
                    const obs = observaciones(ia);
                    if (!obs.length) return '—';
                    const visibles = obs.slice(0, 2).map((o) => `<li>${escapeHtml(o)}</li>`).join('');
                    const resto = obs.length > 2 ? `<li class="compare-more">+${obs.length - 2} más en la ficha</li>` : '';
                    return `<ul class="compare-obs">${visibles}${resto}</ul>`;
                },
            },
        ],
    },
    {
        titulo: 'Uso',
        filas: [
            {
                label: 'Año',
                score: ({ car }) => Number(car.anio),
                best: 'max',
                show: ({ car }) => `${texto(car.anio)} <span class="compare-sub">(${antiguedad(car)} años)</span>`,
            },
            {
                label: 'Kilometraje',
                score: ({ car }) => (car.kilometraje != null ? Number(car.kilometraje) : null),
                best: 'min',
                show: ({ car }) => formatKm(car.kilometraje),
            },
            {
                label: 'Km por año',
                score: ({ car }) => kmPorAnio(car),
                best: 'min',
                show: ({ car }) => {
                    const v = kmPorAnio(car);
                    return v != null ? formatKm(v) : '—';
                },
            },
        ],
    },
    {
        titulo: 'Características',
        filas: [
            { label: 'Combustible', show: ({ car }) => texto(car.tipoCombustible) },
            { label: 'Transmisión', show: ({ car }) => texto(car.transmision) },
            { label: 'Ubicación', show: ({ car }) => texto(car.ubicacion) },
        ],
    },
    {
        titulo: 'Publicación',
        filas: [
            {
                label: 'Fotos',
                score: ({ car }) => (car.imagenes || []).length,
                best: 'max',
                show: ({ car }) => String((car.imagenes || []).length),
            },
            {
                label: 'Publicado',
                show: ({ car }) => (car.fechaPublicacion
                    ? new Date(car.fechaPublicacion).toLocaleDateString('es-AR')
                    : '—'),
            },
            { label: 'Vendedor', show: ({ car }) => texto(car.vendedor?.nombre) },
            {
                label: 'Descripción',
                show: ({ car }) => {
                    if (!car.descripcion) return '—';
                    const d = car.descripcion.length > 140
                        ? car.descripcion.slice(0, 140).trimEnd() + '…'
                        : car.descripcion;
                    return `<span class="compare-desc">${escapeHtml(d)}</span>`;
                },
            },
        ],
    },
];

/* ---------- Cálculo de ganadores ---------- */

/**
 * Para una fila con `best`, devuelve el índice de los autos que tienen el
 * mejor valor. Si todos empatan o hay menos de 2 valores, no hay ganador.
 */
function ganadoresDeFila(fila, items) {
    if (!fila.best) return [];
    const scores = items.map((it) => {
        const s = fila.score(it);
        return s == null || isNaN(s) ? null : s;
    });
    const validos = scores.filter((s) => s != null);
    if (validos.length < 2 || new Set(validos).size < 2) return [];
    const objetivo = fila.best === 'min' ? Math.min(...validos) : Math.max(...validos);
    return scores.map((s, i) => (s === objetivo ? i : -1)).filter((i) => i >= 0);
}

/* ---------- Render ---------- */

function nombreAuto(car) {
    return `${car.marca} ${car.modelo}`;
}

function renderComparison(items) {
    const soloDif = document.getElementById('soloDiferencias')?.checked;
    const victorias = items.map(() => 0);
    let criterios = 0;

    const filasHtml = SECCIONES.map((seccion) => {
        const filas = seccion.filas.map((fila) => {
            const valores = items.map((it) => fila.show(it));
            const iguales = new Set(valores).size === 1;
            if (soloDif && iguales) return '';

            const ganadores = ganadoresDeFila(fila, items);
            if (ganadores.length) {
                criterios += 1;
                ganadores.forEach((i) => { victorias[i] += 1; });
            }

            return `
                <tr>
                    <td class="feature-label">${fila.label}</td>
                    ${valores.map((v, i) => `
                        <td class="${ganadores.includes(i) ? 'is-best' : ''}">
                            ${v}${ganadores.includes(i) ? '<span class="best-mark" title="Mejor valor de la fila">★</span>' : ''}
                        </td>`).join('')}
                </tr>`;
        }).join('');

        if (!filas) return '';
        return `
            <tr class="compare-section">
                <th colspan="${items.length + 1}" scope="colgroup">${seccion.titulo}</th>
            </tr>${filas}`;
    }).join('');

    document.getElementById('compareHeader').innerHTML =
        '<th class="feature-label">Característica</th>' +
        items.map(({ car }, i) => renderCabecera(car, victorias[i], criterios)).join('');

    document.getElementById('compareBody').innerHTML = filasHtml || `
        <tr><td colspan="${items.length + 1}" class="compare-empty">
            Los autos seleccionados coinciden en todo lo comparable.
        </td></tr>`;

    renderResumen(items, victorias, criterios);
    bindQuitar(items);
}

function renderCabecera(car, ganadas, criterios) {
    const img = Components.primaryImage(car);
    return `
        <th class="compare-car">
            <div class="compare-car-head">
                ${img
                    ? `<img src="${escapeHtml(img)}" alt="${escapeHtml(nombreAuto(car))}" loading="lazy">`
                    : '<div class="compare-car-noimg">🚗</div>'}
                <a href="car-detail.html?id=${encodeURIComponent(car.idVehiculo)}" class="compare-car-name">
                    ${escapeHtml(nombreAuto(car))}
                </a>
                ${criterios ? `<span class="compare-score">${ganadas} de ${criterios} criterios</span>` : ''}
                <button type="button" class="btn btn-ghost btn-sm" data-quitar="${escapeHtml(car.idVehiculo)}">Quitar</button>
            </div>
        </th>`;
}

function renderResumen(items, victorias, criterios) {
    const box = document.getElementById('compareSummary');
    if (!criterios) {
        box.innerHTML = '';
        return;
    }
    const max = Math.max(...victorias);
    const lideres = items.filter((_, i) => victorias[i] === max).map(({ car }) => nombreAuto(car));

    const titulo = lideres.length === 1
        ? `🏆 ${escapeHtml(lideres[0])} es la mejor opción según los datos`
        : `🤝 Empate entre ${lideres.map(escapeHtml).join(' y ')}`;
    const detalle = lideres.length === 1
        ? `Gana en ${max} de ${criterios} criterios comparables (precio, estado según la IA, uso y fotos).`
        : `Cada uno gana en ${max} de ${criterios} criterios comparables. Mirá las filas resaltadas para decidir.`;

    box.innerHTML = `
        <div class="compare-summary-box">
            <strong>${titulo}</strong>
            <span>${detalle}</span>
        </div>`;
}

function bindSoloDiferencias(items) {
    const toggle = document.getElementById('soloDiferencias');
    if (!toggle) return;
    try {
        toggle.checked = localStorage.getItem(SOLO_DIF_KEY) === '1';
    } catch { /* sin storage: arranca desmarcado */ }

    toggle.addEventListener('change', () => {
        try {
            localStorage.setItem(SOLO_DIF_KEY, toggle.checked ? '1' : '0');
        } catch { /* ignorar */ }
        renderComparison(currentItems || items);
    });
}

let currentItems = null;

function bindQuitar(items) {
    currentItems = items;
    document.querySelectorAll('[data-quitar]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const id = btn.dataset.quitar;
            const restantes = currentItems.filter(({ car }) => String(car.idVehiculo) !== id);
            guardarSeleccion(restantes.map(({ car }) => car));
            if (restantes.length < 2) {
                renderSinAutos();
                return;
            }
            renderComparison(restantes);
        });
    });
}
