/* =========================================================
   Catálogo de vehículos — filtros sidebar estilo Mercado Libre.

   - Cargamos UNA sola vez todos los vehículos del backend.
   - Las listas categóricas (marca, modelo, ubicación, combustible,
     transmisión) se calculan client-side con su conteo.
   - Cada click sobre un filtro re-renderiza la grilla al instante,
     sin pegar de nuevo al backend.
   - Mantenemos selección de autos para comparar y ❤ favoritos como
     antes.
   ========================================================= */

const FILTER_FIELDS = ['marca', 'modelo', 'ubicacion', 'tipoCombustible', 'transmision'];

// Cuántos items mostrar antes de "Mostrar más" en categorías largas.
const DEFAULT_VISIBLE = 6;

let allCars = [];
let selectedCars = [];
let favoritosSet = new Set();

// Estado de los filtros activos. Para campos categóricos guardamos un Set
// con los valores elegidos. Para los numéricos, un objeto {min, max}.
const filtros = {
    marca: new Set(),
    modelo: new Set(),
    ubicacion: new Set(),
    tipoCombustible: new Set(),
    transmision: new Set(),
    search: '',
    precioMin: null,
    precioMax: null,
    anioMin: null,
    anioMax: null,
    kmMax: null,
};

// Qué grupos categóricos están "expandidos" (mostrar todos los items).
const expandidos = new Set();

// Vista de resultados: 'lista' (grilla) o 'mapa' (extra #12).
const VISTA_KEY = 'catalogoVista';
let vista = 'lista';
let ultimosFiltrados = [];


document.addEventListener('DOMContentLoaded', async () => {
    renderNavbar('cars');
    await cargarFavoritos();
    await loadCars();
    aplicarFiltrosDesdeUrl();
    bindFiltrosListeners();
    bindCompareBtn();
    bindVistaToggle();
    cargarHistorial();
    cargarTendencias();
});


/* =========================================================
   Carga inicial
   ========================================================= */

async function loadCars() {
    const container = document.getElementById('carsContainer');
    container.innerHTML = Components.loading();
    document.getElementById('resultsCount').textContent = 'Cargando...';

    try {
        const cars = await apiCall('/vehiculos');
        allCars = Array.isArray(cars) ? cars : [];
        renderFiltrosCategoricos();
        aplicarFiltrosYRender();
    } catch (error) {
        console.error('Error cargando autos:', error);
        container.innerHTML = Components.emptyState({
            icon: '⚠️',
            title: 'No se pudieron cargar los vehículos',
            message: `${error.message}. Verificá que el backend esté corriendo.`,
        });
        document.getElementById('resultsCount').textContent = '';
    }
}

async function cargarFavoritos() {
    if (!Auth.isLoggedIn() || Auth.getRol() !== 'comprador') return;
    try {
        const ids = await apiCall('/favoritos/ids');
        favoritosSet = new Set((ids || []).map(String));
    } catch (err) {
        console.warn('No se pudieron cargar favoritos:', err.message);
    }
}


/* =========================================================
   Render del sidebar (listas categóricas con conteos)
   ========================================================= */

/**
 * Calcula los conteos de cada valor único para un campo dado, ordenados
 * de mayor a menor frecuencia. Devuelve [{ value, count }, ...].
 */
function calcularConteos(campo, cars) {
    const map = new Map();
    cars.forEach((car) => {
        const v = car[campo];
        if (!v) return;
        const key = String(v).trim();
        if (!key) return;
        map.set(key, (map.get(key) || 0) + 1);
    });
    return Array.from(map.entries())
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
}

/**
 * Pinta todas las listas categóricas del sidebar. Los conteos se calculan
 * sobre `allCars` (no sobre el filtrado actual, para que los filtros queden
 * fijos al cambiar selección — comportamiento estándar de Mercado Libre).
 */
function renderFiltrosCategoricos() {
    FILTER_FIELDS.forEach((campo) => {
        const ul = document.querySelector(`[data-filter-list="${campo}"]`);
        if (!ul) return;

        const conteos = calcularConteos(campo, allCars);
        const expandido = expandidos.has(campo);
        const visible = expandido ? conteos : conteos.slice(0, DEFAULT_VISIBLE);
        const seleccionados = filtros[campo];

        ul.innerHTML = visible.map((c) => {
            const activo = seleccionados.has(c.value);
            return `
                <li>
                    <button type="button"
                            class="filter-item ${activo ? 'is-active' : ''}"
                            data-filter="${escapeHtml(campo)}"
                            data-value="${escapeHtml(c.value)}">
                        <span class="filter-item-label">${escapeHtml(c.value)}</span>
                        <span class="filter-item-count">${c.count.toLocaleString('es-AR')}</span>
                    </button>
                </li>`;
        }).join('');

        // "Mostrar más" / "Mostrar menos" cuando hay overflow
        const moreBtn = document.querySelector(`[data-toggle-more="${campo}"]`);
        if (moreBtn) {
            if (conteos.length > DEFAULT_VISIBLE) {
                moreBtn.classList.remove('hidden');
                moreBtn.textContent = expandido
                    ? 'Mostrar menos'
                    : `Mostrar más (${conteos.length - DEFAULT_VISIBLE})`;
            } else {
                moreBtn.classList.add('hidden');
            }
        }
    });

    // Engancha los listeners (re-binding seguro porque los nodos son nuevos).
    document.querySelectorAll('.filter-item').forEach((btn) => {
        btn.addEventListener('click', () => {
            const campo = btn.dataset.filter;
            const valor = btn.dataset.value;
            toggleFiltroCategorico(campo, valor);
        });
    });

    document.querySelectorAll('[data-toggle-more]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const campo = btn.dataset.toggleMore;
            if (expandidos.has(campo)) expandidos.delete(campo);
            else expandidos.add(campo);
            renderFiltrosCategoricos();
        });
    });
}

function toggleFiltroCategorico(campo, valor) {
    const set = filtros[campo];
    if (set.has(valor)) set.delete(valor);
    else set.add(valor);
    renderFiltrosCategoricos();
    aplicarFiltrosYRender();
}


/* =========================================================
   Listeners de los inputs (search, rangos numéricos)
   ========================================================= */

function bindFiltrosListeners() {
    const searchInput = document.getElementById('searchInput');
    searchInput.addEventListener('input', () => {
        filtros.search = searchInput.value.trim().toLowerCase();
        aplicarFiltrosYRender();
    });

    const numFields = ['precioMin', 'precioMax', 'anioMin', 'anioMax', 'kmMax'];
    numFields.forEach((id) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('input', () => {
            const v = el.value === '' ? null : Number(el.value);
            filtros[id] = Number.isFinite(v) ? v : null;
            aplicarFiltrosYRender();
        });
    });

    document.getElementById('clearFiltersBtn').addEventListener('click', resetFiltros);

    // Toggle del sidebar en mobile.
    const toggle = document.getElementById('mobileFiltersToggle');
    const sidebar = document.getElementById('filtersSidebar');
    toggle.addEventListener('click', () => {
        sidebar.classList.toggle('is-open');
        toggle.classList.toggle('is-active');
    });
}

function resetFiltros() {
    FILTER_FIELDS.forEach((c) => filtros[c].clear());
    filtros.search = '';
    filtros.precioMin = filtros.precioMax = null;
    filtros.anioMin = filtros.anioMax = null;
    filtros.kmMax = null;
    document.getElementById('searchInput').value = '';
    ['precioMin', 'precioMax', 'anioMin', 'anioMax', 'kmMax'].forEach((id) => {
        document.getElementById(id).value = '';
    });
    renderFiltrosCategoricos();
    aplicarFiltrosYRender();
}


/* =========================================================
   Aplicación de filtros + render de resultados
   ========================================================= */

function pasaFiltros(car) {
    // Categóricos: si hay selección, el valor del auto tiene que estar.
    for (const campo of FILTER_FIELDS) {
        const sel = filtros[campo];
        if (sel.size === 0) continue;
        const v = car[campo] ? String(car[campo]) : '';
        if (!sel.has(v)) return false;
    }

    // Búsqueda libre: matchea contra marca, modelo y ubicación.
    if (filtros.search) {
        const haystack = [
            car.marca, car.modelo, car.ubicacion,
        ].filter(Boolean).join(' ').toLowerCase();
        if (!haystack.includes(filtros.search)) return false;
    }

    // Rangos numéricos.
    const precio = Number(car.precio);
    if (filtros.precioMin != null && precio < filtros.precioMin) return false;
    if (filtros.precioMax != null && precio > filtros.precioMax) return false;

    if (filtros.anioMin != null && Number(car.anio) < filtros.anioMin) return false;
    if (filtros.anioMax != null && Number(car.anio) > filtros.anioMax) return false;

    if (filtros.kmMax != null && Number(car.kilometraje) > filtros.kmMax) return false;

    return true;
}

function aplicarFiltrosYRender() {
    const filtrados = allCars.filter(pasaFiltros);
    ultimosFiltrados = filtrados;

    renderActiveFiltersChips();
    renderResults(filtrados);
    if (vista === 'mapa') CarsMap.mostrar(filtrados);

    // Mostrar el botón "Limpiar todo" solo si hay algún filtro activo.
    const hayFiltros = FILTER_FIELDS.some((c) => filtros[c].size > 0)
        || filtros.search
        || ['precioMin', 'precioMax', 'anioMin', 'anioMax', 'kmMax'].some((k) => filtros[k] != null);
    document.getElementById('clearFiltersBtn').classList.toggle('hidden', !hayFiltros);
    programarRegistroBusqueda(hayFiltros);
    pintarTendencias();
}

function renderResults(cars) {
    const container = document.getElementById('carsContainer');
    const count = document.getElementById('resultsCount');

    // Reset selección de comparar cuando cambia la grilla.
    selectedCars = [];
    updateCompareBtn();

    if (cars.length === 0) {
        count.textContent = '0 vehículos';
        container.innerHTML = Components.emptyState({
            icon: '🚗',
            title: 'No encontramos vehículos con esos filtros',
            message: 'Probá ampliar los criterios o limpiar la selección.',
        });
        return;
    }

    count.textContent = `${cars.length} ${cars.length === 1 ? 'vehículo' : 'vehículos'}`;

    const mostrarFavorito = Auth.isLoggedIn() && Auth.getRol() === 'comprador';
    container.innerHTML = `
        <div class="cars-grid">
            ${cars.map((car) => Components.carCard(car, {
                withCheckbox: true,
                withFavorito: mostrarFavorito,
                favoritoIds: favoritosSet,
            })).join('')}
        </div>`;

    // Re-engancha los handlers de la grilla (checkbox y ❤).
    container.querySelectorAll('.car-checkbox').forEach((cb) => {
        cb.addEventListener('change', (e) => {
            const id = e.target.dataset.id;
            if (e.target.checked) {
                const car = cars.find((c) => String(c.idVehiculo) === id);
                if (car) selectedCars.push(car);
            } else {
                selectedCars = selectedCars.filter((c) => String(c.idVehiculo) !== id);
            }
            updateCompareBtn();
        });
    });

    container.querySelectorAll('[data-favorito]').forEach((btn) => {
        btn.addEventListener('click', async (e) => {
            e.preventDefault();
            e.stopPropagation();
            const id = btn.dataset.favorito;
            try {
                const r = await apiCall(`/favoritos/${id}`, { method: 'POST' });
                if (r.favorito) favoritosSet.add(id);
                else favoritosSet.delete(id);
                btn.classList.toggle('is-active', r.favorito);
                btn.setAttribute('aria-pressed', String(r.favorito));
                btn.innerHTML = r.favorito ? '❤️' : '🤍';
                btn.setAttribute(
                    'aria-label',
                    r.favorito ? 'Quitar de favoritos' : 'Agregar a favoritos',
                );
            } catch (err) {
                console.error('Error toggleando favorito:', err);
            }
        });
    });
}


/* =========================================================
   Chips de filtros activos arriba de los resultados
   ========================================================= */

function renderActiveFiltersChips() {
    const container = document.getElementById('activeFilters');
    const chips = [];

    FILTER_FIELDS.forEach((campo) => {
        filtros[campo].forEach((valor) => {
            chips.push({
                label: `${labelDeCampo(campo)}: ${valor}`,
                onClear: () => { filtros[campo].delete(valor); renderFiltrosCategoricos(); aplicarFiltrosYRender(); },
            });
        });
    });

    if (filtros.search) {
        chips.push({
            label: `Búsqueda: "${filtros.search}"`,
            onClear: () => {
                filtros.search = '';
                document.getElementById('searchInput').value = '';
                aplicarFiltrosYRender();
            },
        });
    }

    if (filtros.precioMin != null || filtros.precioMax != null) {
        const min = filtros.precioMin != null ? formatPrice(filtros.precioMin) : '—';
        const max = filtros.precioMax != null ? formatPrice(filtros.precioMax) : '—';
        chips.push({
            label: `Precio: ${min} a ${max}`,
            onClear: () => {
                filtros.precioMin = filtros.precioMax = null;
                document.getElementById('precioMin').value = '';
                document.getElementById('precioMax').value = '';
                aplicarFiltrosYRender();
            },
        });
    }

    if (filtros.anioMin != null || filtros.anioMax != null) {
        const min = filtros.anioMin ?? '—';
        const max = filtros.anioMax ?? '—';
        chips.push({
            label: `Año: ${min} a ${max}`,
            onClear: () => {
                filtros.anioMin = filtros.anioMax = null;
                document.getElementById('anioMin').value = '';
                document.getElementById('anioMax').value = '';
                aplicarFiltrosYRender();
            },
        });
    }

    if (filtros.kmMax != null) {
        chips.push({
            label: `Hasta ${formatKm(filtros.kmMax)}`,
            onClear: () => {
                filtros.kmMax = null;
                document.getElementById('kmMax').value = '';
                aplicarFiltrosYRender();
            },
        });
    }

    if (chips.length === 0) {
        container.innerHTML = '';
        return;
    }

    container.innerHTML = chips.map((c, i) => `
        <button type="button" class="filter-chip" data-chip="${i}">
            <span>${escapeHtml(c.label)}</span>
            <span class="filter-chip-x" aria-hidden="true">×</span>
        </button>
    `).join('');

    container.querySelectorAll('[data-chip]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const idx = Number(btn.dataset.chip);
            chips[idx].onClear();
        });
    });
}

function labelDeCampo(campo) {
    return {
        marca: 'Marca',
        modelo: 'Modelo',
        ubicacion: 'Ubicación',
        tipoCombustible: 'Combustible',
        transmision: 'Transmisión',
    }[campo] || campo;
}


/* =========================================================
   Comparar
   ========================================================= */

function bindCompareBtn() {
    document.getElementById('compareBtn').addEventListener('click', () => {
        if (selectedCars.length < 2) {
            alert('Seleccioná al menos 2 autos para comparar.');
            return;
        }
        localStorage.setItem('compareCars', JSON.stringify(selectedCars));
        window.location.href = 'compare.html';
    });
}

function updateCompareBtn() {
    const btn = document.getElementById('compareBtn');
    btn.textContent = `Comparar seleccionados (${selectedCars.length})`;
    btn.classList.toggle('hidden', selectedCars.length < 2 || vista === 'mapa');
}


/* =========================================================
   Vista lista / mapa (extra #12)
   ========================================================= */

function bindVistaToggle() {
    document.querySelectorAll('[data-vista]').forEach((btn) => {
        btn.addEventListener('click', () => cambiarVista(btn.dataset.vista));
    });
    let guardada = 'lista';
    try { guardada = localStorage.getItem(VISTA_KEY) || 'lista'; } catch { /* sin storage */ }
    if (guardada === 'mapa') cambiarVista('mapa');
}

function cambiarVista(nueva) {
    vista = nueva === 'mapa' ? 'mapa' : 'lista';
    try { localStorage.setItem(VISTA_KEY, vista); } catch { /* sin storage */ }

    document.querySelectorAll('[data-vista]').forEach((btn) => {
        const activo = btn.dataset.vista === vista;
        btn.classList.toggle('is-active', activo);
        btn.setAttribute('aria-pressed', String(activo));
    });
    document.getElementById('carsContainer').classList.toggle('hidden', vista === 'mapa');
    document.getElementById('carsMapWrap').classList.toggle('hidden', vista !== 'mapa');
    updateCompareBtn();

    if (vista === 'mapa') CarsMap.mostrar(ultimosFiltrados);
}


/* =========================================================
   Historial de búsquedas (extra #4)
   - Cuando el usuario deja de tocar los filtros por 2 segundos, la
     búsqueda se registra en el backend (con o sin sesión: las anónimas
     solo cuentan para el ranking de lo más buscado).
   - Con sesión iniciada, el sidebar muestra las últimas búsquedas y un
     click las vuelve a aplicar.
   ========================================================= */

const ESPERA_REGISTRO_MS = 2000;
let timerRegistro = null;
let ultimaFirmaRegistrada = null;

/** Convierte el estado de los filtros al formato que espera POST /busquedas. */
function filtrosAPayload() {
    const payload = {};
    if (filtros.search) payload.texto = filtros.search.slice(0, 100);
    FILTER_FIELDS.forEach((campo) => {
        if (filtros[campo].size) payload[campo] = [...filtros[campo]].sort();
    });
    ['precioMin', 'precioMax', 'anioMin', 'anioMax', 'kmMax'].forEach((k) => {
        if (filtros[k] != null && Number.isInteger(filtros[k]) && filtros[k] >= 0) payload[k] = filtros[k];
    });
    return payload;
}

function programarRegistroBusqueda(hayFiltros) {
    clearTimeout(timerRegistro);
    if (!hayFiltros) return;
    timerRegistro = setTimeout(registrarBusqueda, ESPERA_REGISTRO_MS);
}

async function registrarBusqueda() {
    const payload = filtrosAPayload();
    const firma = JSON.stringify(payload);
    if (firma === '{}' || firma === ultimaFirmaRegistrada) return;
    ultimaFirmaRegistrada = firma;
    try {
        await apiCall('/busquedas', { method: 'POST', body: firma });
        if (Auth.isLoggedIn()) cargarHistorial();
    } catch (err) {
        // El historial es un extra: si falla, la búsqueda funciona igual.
        console.warn('No se pudo registrar la búsqueda:', err.message);
    }
}

async function cargarHistorial() {
    const grupo = document.getElementById('grpHistorial');
    if (!grupo || !Auth.isLoggedIn()) return;
    try {
        const lista = await apiCall('/busquedas/mias');
        renderHistorial(Array.isArray(lista) ? lista : []);
    } catch {
        grupo.classList.add('hidden');
    }
}

function renderHistorial(lista) {
    const grupo = document.getElementById('grpHistorial');
    const ul = document.getElementById('historialList');
    grupo.classList.toggle('hidden', lista.length === 0);
    if (!lista.length) return;

    ul.innerHTML = lista.map((b, i) => `
        <li class="busq-item">
            <button type="button" class="busq-apply" data-aplicar="${i}" title="Repetir esta búsqueda">
                <span aria-hidden="true">🕘</span>
                <span class="busq-text">${escapeHtml(b.resumen)}</span>
            </button>
            <button type="button" class="busq-remove" data-borrar="${escapeHtml(b.idBusqueda)}" aria-label="Quitar del historial">×</button>
        </li>`).join('');

    ul.querySelectorAll('[data-aplicar]').forEach((btn) => {
        btn.addEventListener('click', () => aplicarBusquedaGuardada(lista[Number(btn.dataset.aplicar)].filtros));
    });
    ul.querySelectorAll('[data-borrar]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            try {
                await apiCall(`/busquedas/${btn.dataset.borrar}`, { method: 'DELETE' });
            } catch { /* si falla, se recarga igual */ }
            cargarHistorial();
        });
    });

    const borrarTodo = document.getElementById('borrarHistorialBtn');
    if (borrarTodo.dataset.ready !== '1') {
        borrarTodo.dataset.ready = '1';
        borrarTodo.addEventListener('click', async () => {
            try {
                await apiCall('/busquedas/mias', { method: 'DELETE' });
            } catch { /* ignorar */ }
            ultimaFirmaRegistrada = null;
            renderHistorial([]);
        });
    }
}

/** Vuelve a cargar en el sidebar una búsqueda del historial. */
function aplicarBusquedaGuardada(guardados = {}) {
    FILTER_FIELDS.forEach((campo) => {
        filtros[campo] = new Set(Array.isArray(guardados[campo]) ? guardados[campo] : []);
    });
    filtros.search = guardados.texto || '';
    document.getElementById('searchInput').value = filtros.search;
    ['precioMin', 'precioMax', 'anioMin', 'anioMax', 'kmMax'].forEach((k) => {
        filtros[k] = guardados[k] != null ? Number(guardados[k]) : null;
        document.getElementById(k).value = filtros[k] ?? '';
    });
    renderFiltrosCategoricos();
    aplicarFiltrosYRender();
}


/* =========================================================
   Filtros desde la URL y "Lo más buscado" (extra #20)
   ========================================================= */

/**
 * Permite llegar al catálogo ya filtrado, por ejemplo desde el ranking del
 * inicio: cars.html?marca=Fiat&modelo=Cronos o cars.html?q=4x4.
 * Los valores se emparejan sin distinguir mayúsculas con los del catálogo.
 */
function aplicarFiltrosDesdeUrl() {
    const params = new URLSearchParams(window.location.search);
    let cambio = false;

    FILTER_FIELDS.forEach((campo) => {
        const pedidos = params.getAll(campo).map((v) => v.trim().toLowerCase()).filter(Boolean);
        if (!pedidos.length) return;
        const existentes = new Map(allCars.map((c) => [String(c[campo] || '').trim().toLowerCase(), String(c[campo] || '').trim()]));
        pedidos.forEach((p) => {
            if (existentes.has(p)) {
                filtros[campo].add(existentes.get(p));
                cambio = true;
            }
        });
    });

    const q = (params.get('q') || '').trim();
    if (q) {
        filtros.search = q.toLowerCase();
        document.getElementById('searchInput').value = q;
        cambio = true;
    }

    if (cambio) {
        renderFiltrosCategoricos();
        aplicarFiltrosYRender();
    }
}

let marcasTendencia = [];

async function cargarTendencias() {
    try {
        const ranking = await apiCall('/busquedas/ranking?dias=30&limite=8');
        const enCatalogo = new Map(allCars.map((c) => [String(c.marca || '').toLowerCase(), c.marca]));
        // Solo marcas con autos publicados ahora mismo (si no, el chip daría 0 resultados).
        marcasTendencia = (ranking?.marcas || [])
            .map((m) => enCatalogo.get(m.marca.toLowerCase()))
            .filter(Boolean)
            .slice(0, 6);
    } catch {
        marcasTendencia = [];
    }
    pintarTendencias();
}

function pintarTendencias() {
    const grupo = document.getElementById('grpTendencias');
    const cont = document.getElementById('tendenciasChips');
    if (!grupo || !cont) return;
    grupo.classList.toggle('hidden', marcasTendencia.length === 0);
    cont.innerHTML = marcasTendencia.map((marca) => `
        <button type="button" class="trend-chip ${filtros.marca.has(marca) ? 'is-active' : ''}" data-trend="${escapeHtml(marca)}">
            ${escapeHtml(marca)}
        </button>`).join('');
    cont.querySelectorAll('[data-trend]').forEach((btn) => {
        btn.addEventListener('click', () => toggleFiltroCategorico('marca', btn.dataset.trend));
    });
}
