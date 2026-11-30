/* =========================================================
   Mapa de vehículos (extra opcional #12)

   - Muestra en un mapa los autos que pasan los filtros del catálogo.
   - Usa Leaflet + OpenStreetMap (gratis, sin API key). Leaflet se
     carga recién cuando el usuario abre el mapa.
   - La ubicación de cada auto es texto libre ("Córdoba", "Rosario, Santa Fe"),
     así que se convierte a coordenadas con Nominatim (el buscador de
     OpenStreetMap). Cada ubicación se consulta una sola vez y se guarda
     en el navegador; se respeta el límite de 1 consulta por segundo.
   - Los autos de la misma ubicación comparten un marcador con contador.
   ========================================================= */

const CarsMap = (() => {
    const LEAFLET_VERSION = '1.9.4';
    const LEAFLET_CSS = `https://cdnjs.cloudflare.com/ajax/libs/leaflet/${LEAFLET_VERSION}/leaflet.min.css`;
    const LEAFLET_JS = `https://cdnjs.cloudflare.com/ajax/libs/leaflet/${LEAFLET_VERSION}/leaflet.min.js`;
    const NOMINATIM = 'https://nominatim.openstreetmap.org/search';
    const CACHE_KEY = 'geoCache:v1';
    const ESPERA_MS = 1100; // política de Nominatim: máximo 1 consulta por segundo
    const CENTRO_ARGENTINA = [-34.6, -63.6];

    let leafletPromise = null;
    let map = null;
    let capaMarcadores = null;
    let renderId = 0;
    let ultimaConsulta = 0;
    const memoria = leerCache();

    /* ---------- Carga perezosa de Leaflet ---------- */

    function cargarLeaflet() {
        if (window.L) return Promise.resolve(window.L);
        if (leafletPromise) return leafletPromise;
        leafletPromise = new Promise((resolve, reject) => {
            const css = document.createElement('link');
            css.rel = 'stylesheet';
            css.href = LEAFLET_CSS;
            document.head.appendChild(css);

            const js = document.createElement('script');
            js.src = LEAFLET_JS;
            js.onload = () => resolve(window.L);
            js.onerror = () => {
                leafletPromise = null;
                reject(new Error('No se pudo cargar la librería del mapa.'));
            };
            document.head.appendChild(js);
        });
        return leafletPromise;
    }

    /* ---------- Geocodificación con caché ---------- */

    function leerCache() {
        try {
            return JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') || {};
        } catch {
            return {};
        }
    }

    function guardarCache() {
        try {
            localStorage.setItem(CACHE_KEY, JSON.stringify(memoria));
        } catch { /* sin storage: la caché vive solo en memoria */ }
    }

    function claveUbicacion(texto) {
        return String(texto || '').trim().toLowerCase().replace(/\s+/g, ' ');
    }

    const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

    /** Devuelve [lat, lon] o null si no se encontró. */
    async function geocodificar(ubicacion) {
        const clave = claveUbicacion(ubicacion);
        if (!clave) return null;
        if (clave in memoria) return memoria[clave];

        const espera = ultimaConsulta + ESPERA_MS - Date.now();
        if (espera > 0) await esperar(espera);
        ultimaConsulta = Date.now();

        const params = new URLSearchParams({
            q: ubicacion,
            format: 'json',
            limit: '1',
            countrycodes: 'ar',
            'accept-language': 'es',
        });
        const res = await fetch(`${NOMINATIM}?${params}`, { headers: { Accept: 'application/json' } });
        if (!res.ok) throw new Error(`Nominatim respondió ${res.status}`);
        const data = await res.json();
        const punto = Array.isArray(data) && data[0]
            ? [Number(data[0].lat), Number(data[0].lon)]
            : null;

        memoria[clave] = punto;
        guardarCache();
        return punto;
    }

    /* ---------- Render ---------- */

    function agrupar(cars) {
        const grupos = new Map();
        cars.forEach((car) => {
            const clave = claveUbicacion(car.ubicacion);
            if (!clave) return;
            if (!grupos.has(clave)) grupos.set(clave, { nombre: car.ubicacion, cars: [] });
            grupos.get(clave).cars.push(car);
        });
        return [...grupos.entries()].map(([clave, g]) => ({ clave, ...g }));
    }

    function setEstado(texto) {
        const el = document.getElementById('carsMapStatus');
        if (el) el.textContent = texto;
    }

    function iconoGrupo(L, cantidad) {
        return L.divIcon({
            className: 'map-pin',
            html: `<span>${cantidad}</span>`,
            iconSize: [34, 34],
            iconAnchor: [17, 17],
            popupAnchor: [0, -16],
        });
    }

    function popupGrupo(grupo) {
        const MAX = 5;
        const items = grupo.cars.slice(0, MAX).map((car) => `
            <li>
                <a href="car-detail.html?id=${encodeURIComponent(car.idVehiculo)}">
                    ${escapeHtml(car.marca)} ${escapeHtml(car.modelo)} ${car.anio ? `(${escapeHtml(car.anio)})` : ''}
                </a>
                <span>${formatPrice(car.precio)}</span>
            </li>`).join('');
        const resto = grupo.cars.length > MAX
            ? `<li class="map-popup-more">y ${grupo.cars.length - MAX} más en el listado</li>`
            : '';
        return `
            <div class="map-popup">
                <strong>📍 ${escapeHtml(grupo.nombre)}</strong>
                <span class="map-popup-count">${grupo.cars.length} ${grupo.cars.length === 1 ? 'vehículo' : 'vehículos'}</span>
                <ul>${items}${resto}</ul>
            </div>`;
    }

    async function render(cars) {
        const id = ++renderId; // si llegan filtros nuevos, se descarta el render anterior
        const L = await cargarLeaflet();
        if (id !== renderId) return;

        if (!map) {
            map = L.map('carsMap', { scrollWheelZoom: false }).setView(CENTRO_ARGENTINA, 4);
            L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
                maxZoom: 18,
                attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
            }).addTo(map);
            capaMarcadores = L.layerGroup().addTo(map);
            map.on('focus', () => map.scrollWheelZoom.enable());
            map.on('blur', () => map.scrollWheelZoom.disable());
        }
        map.invalidateSize();
        capaMarcadores.clearLayers();

        const grupos = agrupar(cars);
        if (grupos.length === 0) {
            setEstado(cars.length ? 'Ninguno de estos vehículos tiene ubicación cargada.' : 'No hay vehículos para mostrar.');
            map.setView(CENTRO_ARGENTINA, 4);
            return;
        }

        const puntos = [];
        let sinUbicar = 0;
        let fallo = false;

        for (let i = 0; i < grupos.length; i++) {
            const g = grupos[i];
            if (!(g.clave in memoria)) setEstado(`Ubicando en el mapa... ${i + 1} de ${grupos.length}`);
            let punto = null;
            try {
                punto = await geocodificar(g.nombre);
            } catch (err) {
                console.warn('No se pudo ubicar', g.nombre, err.message);
                fallo = true;
            }
            if (id !== renderId) return;

            if (!punto) {
                sinUbicar += g.cars.length;
                continue;
            }
            puntos.push(punto);
            L.marker(punto, { icon: iconoGrupo(L, g.cars.length), title: g.nombre })
                .bindPopup(popupGrupo(g), { autoPanPaddingTopLeft: [60, 20] }) // no tapar los botones de zoom
                .addTo(capaMarcadores);
        }

        if (puntos.length) {
            map.fitBounds(puntos, { padding: [50, 50], maxZoom: 11 });
        }

        const total = cars.length - sinUbicar;
        let estado = `${total} ${total === 1 ? 'vehículo' : 'vehículos'} en ${puntos.length} ${puntos.length === 1 ? 'ubicación' : 'ubicaciones'}.`;
        if (sinUbicar) estado += ` ${sinUbicar} sin ubicar (dirección no reconocida).`;
        if (fallo) estado += ' El servicio de mapas no respondió para algunas ubicaciones; se reintenta al volver a abrir el mapa.';
        setEstado(estado);
    }

    return {
        /** Dibuja (o vuelve a dibujar) el mapa con esta lista de autos. */
        async mostrar(cars) {
            try {
                await render(cars);
            } catch (err) {
                console.error('Error en el mapa:', err);
                setEstado(`${err.message} Probá recargar la página.`);
            }
        },
    };
})();
