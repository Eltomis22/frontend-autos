/* =========================================================
   Cato Group — Lógica común del frontend
   ========================================================= */

/* ---------- Configuración del backend ----------
   El frontend es estático; para apuntar al backend correcto se usan, en orden:
     1. window.__API_BASE__     → override explícito (inyectable desde config.js
                                  o una etiqueta <script> previa).
     2. localhost / 127.0.0.1   → desarrollo local: http://localhost:3000
     3. cualquier otro host     → producción: se usa la constante PROD_API_BASE
                                  de abajo, que es la URL pública del backend
                                  NestJS desplegado en Render (sin barra final).
                                  El frontend se publica aparte, en Netlify.
   ------------------------------------------------- */
const PROD_API_BASE = 'https://cato-group.onrender.com';

const API_BASE = (() => {
    if (typeof window !== 'undefined' && window.__API_BASE__) {
        return String(window.__API_BASE__).replace(/\/$/, '');
    }
    const host = (typeof window !== 'undefined' && window.location)
        ? window.location.hostname
        : '';
    if (host === 'localhost' || host === '127.0.0.1' || host === '') {
        return 'http://localhost:3000';
    }
    return PROD_API_BASE.replace(/\/$/, '');
})();

/* ---------- Storage helpers ---------- */
/**
 * Reglas de las fotos de los autos (las mismas que valida el backend):
 * JPG, PNG o WebP, hasta 10 MB cada una, 10 por vez y 15 por auto.
 */
const Fotos = {
    TIPOS: ['image/jpeg', 'image/png', 'image/webp'],
    MAX_BYTES: 10 * 1024 * 1024,
    MAX_POR_VEZ: 10,
    MAX_POR_AUTO: 15,

    /** Separa las fotos válidas y devuelve un aviso por las que se descartan. */
    filtrar(fileList, cupo) {
        const aceptadas = [];
        const avisos = [];
        for (const f of Array.from(fileList || [])) {
            if (!this.TIPOS.includes(f.type)) {
                avisos.push(`"${f.name}" no es JPG, PNG ni WebP.`);
            } else if (f.size > this.MAX_BYTES) {
                avisos.push(`"${f.name}" pesa más de 10 MB.`);
            } else if (aceptadas.length >= cupo) {
                avisos.push(`"${f.name}" no se agregó: se alcanzó el máximo de fotos.`);
            } else {
                aceptadas.push(f);
            }
        }
        return { aceptadas, avisos };
    },
};

const Auth = {
    getToken: () => localStorage.getItem('token'),
    getRol:   () => localStorage.getItem('rol'),
    getUser:  () => {
        try { return JSON.parse(localStorage.getItem('user') || 'null'); }
        catch { return null; }
    },
    setSession: (token, rol, user) => {
        localStorage.setItem('token', token);
        if (rol)  localStorage.setItem('rol', rol);
        if (user) localStorage.setItem('user', JSON.stringify(user));
    },
    clear: () => {
        localStorage.removeItem('token');
        localStorage.removeItem('rol');
        localStorage.removeItem('user');
    },
    isLoggedIn: () => !!localStorage.getItem('token'),
};

/* ---------- API client ---------- */
async function apiCall(endpoint, options = {}) {
    const url = `${API_BASE}${endpoint}`;
    const token = Auth.getToken();

    const isFormData = options.body instanceof FormData;
    const headers = {
        ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
        ...(options.headers || {}),
    };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const response = await fetch(url, { ...options, headers });

    // Sesión vencida (el token dura 7 días): antes la interfaz seguía
    // mostrando al usuario logueado y todo fallaba. Se cierra la sesión y se
    // lleva al login. No aplica a /auth/* (ahí un 401 es "clave incorrecta").
    if (response.status === 401 && token && !endpoint.startsWith('/auth/')) {
        sesionVencida();
        throw new Error('Tu sesión venció. Volvé a iniciar sesión.');
    }

    if (!response.ok) {
        let msg = `Error ${response.status}`;
        try {
            const data = await response.json();
            if (data?.message) msg = Array.isArray(data.message) ? data.message.join(', ') : data.message;
        } catch { /* ignore */ }
        throw new Error(msg);
    }

    if (response.status === 204) return null;
    return response.json();
}

let redirigiendoAlLogin = false;
function sesionVencida() {
    if (redirigiendoAlLogin) return; // varios pedidos pueden fallar a la vez
    redirigiendoAlLogin = true;
    Auth.clear();
    const volver = encodeURIComponent(window.location.pathname + window.location.search);
    window.location.href = `${route('login')}?sesion=vencida&volver=${volver}`;
}

/* ---------- Route helper (location-aware) ----------
   La estructura del proyecto es:
     frontend-autos/
     ├── index.html              (raíz)
     └── src/
         ├── js/  ├── css/  ├── assets/
         └── views/             (resto de los HTML)

   Las páginas cargan app.js desde dos ubicaciones distintas:
     - index.html (en la raíz)           → para ir a una view usa 'src/views/xxx.html'
     - src/views/*.html (en views/)      → para ir a una view usa 'xxx.html' (hermano)
                                           y para ir a index.html usa '../../index.html'

   route('index')          → devuelve el camino correcto a index.html desde la página actual
   route('cars')           → devuelve el camino correcto a src/views/cars.html
---------------------------------------------------- */
function route(name) {
    const isInViews = /\/src\/views\//.test(window.location.pathname);
    if (name === 'index') return isInViews ? '../../index.html' : 'index.html';
    return isInViews ? `${name}.html` : `src/views/${name}.html`;
}

/* ---------- Navbar rendering ---------- */
function updateFooterLinks() {
    const footer = document.querySelector('.site-footer');
    if (!footer) return;

    const loginHref = route('login');
    const registerHref = route('register');

    footer.querySelectorAll(`a[href="${loginHref}"]`).forEach((link) => {
        link.hidden = Auth.isLoggedIn();
    });
    footer.querySelectorAll(`a[href="${registerHref}"]`).forEach((link) => {
        link.hidden = Auth.isLoggedIn();
    });
}

function renderNavbar(current = '') {
    const menu = document.getElementById('navbarMenu');
    if (!menu) return;

    const rol = Auth.getRol();
    const logged = Auth.isLoggedIn();

    const link = (href, label, key, cls = '') => {
        const isCurrent = current === key;
        return `<li><a href="${href}" class="${isCurrent ? 'active' : ''} ${cls}"${isCurrent ? ' aria-current="page"' : ''}>${label}</a></li>`;
    };

    let html = '';
    html += link(route('index'), 'Inicio', 'home');
    html += link(route('cars'), 'Buscar autos', 'cars');
    // Extra #16: las subastas las ven visitantes y compradores (el vendedor
    // sigue las suyas desde "Mis publicaciones").
    if (!logged || rol === 'comprador') {
        html += link(route('subastas'), 'Subastas', 'subastas');
    }

    if (logged && rol === 'vendedor') {
        html += link(route('publish'), 'Publicar auto', 'publish');
        html += link(route('mis-publicaciones'), 'Mis publicaciones', 'mis-publicaciones');
        html += link(route('consultas'), 'Consultas', 'consultas');
        html += link(route('dashboard'), 'Estadísticas', 'dashboard');
    }

    // Extra #17: el asesor tiene su panel y la página pública de consejos.
    if (logged && rol === 'asesor') {
        html += link(route('asesor'), 'Panel del asesor', 'asesor');
        html += link(route('consejos'), 'Consejos', 'consejos');
    }

    if (logged && rol === 'comprador') {
        html += link(route('mis-favoritos'), 'Mis favoritos', 'mis-favoritos');
        html += link(route('mis-consultas'), 'Mis consultas', 'mis-consultas');
    }

    if (logged) {
        html += Notificaciones.itemMenu();
        html += link(route('mi-cuenta'), 'Mi cuenta', 'mi-cuenta');
        html += `<li><a href="#" id="logoutLink">Cerrar sesión</a></li>`;
    } else {
        html += link(route('login'), 'Iniciar sesión', 'login');
        html += link(route('register'), 'Registrarme', 'register', 'btn-nav-primary');
    }

    menu.innerHTML = html;
    menu.setAttribute('aria-hidden', String(!menu.classList.contains('open')));

    if (logged) Notificaciones.montar();
    else Notificaciones.detener();
    ajustarNavbar();

    const logoutLink = document.getElementById('logoutLink');
    if (logoutLink) {
        logoutLink.addEventListener('click', (e) => {
            e.preventDefault();
            Notificaciones.detener();
            Auth.clear();
            window.location.href = route('index');
        });
    }

    updateFooterLinks();

    const toggle = document.getElementById('navbarToggle');
    if (toggle && toggle.dataset.navReady !== '1') {
        toggle.dataset.navReady = '1';
        toggle.addEventListener('click', () => {
            const open = menu.classList.toggle('open');
            toggle.setAttribute('aria-expanded', String(open));
            menu.setAttribute('aria-hidden', String(!open));
        });
    }

    if (menu.dataset.menuReady !== '1') {
        menu.dataset.menuReady = '1';
        menu.addEventListener('click', (event) => {
            const anchor = event.target.closest('a');
            if (!anchor) return;
            if (!menu.classList.contains('open')) return;
            menu.classList.remove('open');
            if (toggle) toggle.setAttribute('aria-expanded', 'false');
            menu.setAttribute('aria-hidden', 'true');
        });
    }
}

/**
 * Si los enlaces del menú no entran en una línea, pasa la navbar a modo
 * compacto (menú desplegable ☰). Se mide al dibujar el menú y al cambiar
 * el tamaño de la ventana. En el celular (≤ 640 px) siempre es compacta.
 */
function ajustarNavbar() {
    const nav = document.querySelector('.navbar');
    const contenedor = nav?.querySelector('.navbar-container');
    const marca = nav?.querySelector('.navbar-brand');
    const menu = document.getElementById('navbarMenu');
    if (!nav || !contenedor || !marca || !menu) return;

    const estabaAbierto = menu.classList.contains('open');
    nav.classList.remove('is-compact');
    const compacta = window.innerWidth <= 640
        || menu.scrollWidth > contenedor.clientWidth - marca.offsetWidth - 48;
    nav.classList.toggle('is-compact', compacta);
    if (!compacta && estabaAbierto) {
        menu.classList.remove('open');
        document.getElementById('navbarToggle')?.setAttribute('aria-expanded', 'false');
    }

    if (!ajustarNavbar.escuchando) {
        ajustarNavbar.escuchando = true;
        let espera = null;
        window.addEventListener('resize', () => {
            clearTimeout(espera);
            espera = setTimeout(ajustarNavbar, 120);
        });
        // La tipografía web carga después y cambia el ancho de los textos.
        document.fonts?.ready.then(ajustarNavbar);
    }
}

/* =========================================================
   Notificaciones (extra #11)
   Campanita en el navbar con el contador de avisos sin leer.
   - El contador se consulta cada 30 s (pausa con la pestaña oculta).
   - Al abrirla muestra los últimos avisos; tocar uno lo marca como
     leído y lleva a la página correspondiente.
   - Si el backend falla, la campanita simplemente no muestra número:
     nunca rompe el resto de la página.
   ========================================================= */
const Notificaciones = (() => {
    const INTERVALO_MS = 30000;
    let timer = null;
    let total = 0;
    let abierta = false;

    const ICONOS = {
        consulta_nueva: '💬',
        respuesta_nueva: '↩️',
        baja_precio: '📉',
        compra_confirmada: '🤝',
        calificacion_nueva: '⭐',
        oferta_nueva: '🔨',
        oferta_superada: '⚠️',
        subasta_ganada: '🏆',
        subasta_finalizada: '🏁',
        recomendacion_asesor: '💡',
    };
    const CAMPANA = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>';

    function itemMenu() {
        return `
            <li class="nav-notif">
                <button type="button" class="notif-btn" id="notifBtn" aria-haspopup="true" aria-expanded="false" aria-controls="notifPanel" aria-label="Notificaciones">
                    ${CAMPANA}<span class="notif-label">Notificaciones</span>
                    <span class="notif-badge hidden" id="notifBadge"></span>
                </button>
                <div class="notif-panel hidden" id="notifPanel" role="region" aria-label="Notificaciones"></div>
            </li>`;
    }

    /** "car-detail.html?id=x" → ruta correcta desde la página actual. */
    function resolverEnlace(enlace) {
        if (!enlace) return null;
        const [pagina, query] = String(enlace).split('?');
        const nombre = pagina.replace(/\.html$/, '');
        if (!/^[a-z0-9-]+$/.test(nombre)) return null; // solo páginas propias
        return route(nombre) + (query ? `?${query}` : '');
    }

    function haceCuanto(fecha) {
        const seg = Math.max(0, (Date.now() - new Date(fecha).getTime()) / 1000);
        if (seg < 60) return 'recién';
        if (seg < 3600) return `hace ${Math.floor(seg / 60)} min`;
        if (seg < 86400) return `hace ${Math.floor(seg / 3600)} h`;
        return new Date(fecha).toLocaleDateString('es-AR');
    }

    function pintarContador() {
        const badge = document.getElementById('notifBadge');
        const btn = document.getElementById('notifBtn');
        if (!badge || !btn) return;
        badge.textContent = total > 9 ? '9+' : String(total);
        badge.classList.toggle('hidden', total === 0);
        btn.setAttribute('aria-label', total ? `Notificaciones: ${total} sin leer` : 'Notificaciones');
        document.getElementById('navbarToggle')?.classList.toggle('has-unread', total > 0);
    }

    async function actualizarContador() {
        if (!Auth.isLoggedIn() || document.hidden) return;
        try {
            const r = await apiCall('/notificaciones/no-leidas');
            total = Number(r?.total) || 0;
        } catch {
            total = 0; // sin backend o sin migración: la campanita queda en silencio
        }
        pintarContador();
    }

    async function cargarPanel() {
        const panel = document.getElementById('notifPanel');
        panel.innerHTML = '<p class="notif-empty">Cargando…</p>';
        let lista = [];
        try {
            lista = await apiCall('/notificaciones');
        } catch {
            panel.innerHTML = '<p class="notif-empty">No se pudieron cargar las notificaciones.</p>';
            return;
        }
        const items = Array.isArray(lista) ? lista : [];
        panel.innerHTML = `
            <div class="notif-head">
                <strong>Notificaciones</strong>
                ${items.some((n) => !n.leida) ? '<button type="button" class="notif-readall" id="notifReadAll">Marcar todas como leídas</button>' : ''}
            </div>
            ${items.length === 0
                ? '<p class="notif-empty">No tenés notificaciones todavía.</p>'
                : `<ul class="notif-list">${items.map((n) => `
                    <li>
                        <a href="${escapeHtml(resolverEnlace(n.enlace) || '#')}" class="notif-item ${n.leida ? '' : 'is-unread'}" data-notif="${escapeHtml(n.idNotificacion)}">
                            <span class="notif-icon" aria-hidden="true">${ICONOS[n.tipo] || '🔔'}</span>
                            <span class="notif-text">
                                <strong>${escapeHtml(n.titulo)}</strong>
                                <span>${escapeHtml(n.mensaje)}</span>
                                <small>${haceCuanto(n.fechaCreacion)}</small>
                            </span>
                        </a>
                    </li>`).join('')}</ul>`}`;

        panel.querySelectorAll('[data-notif]').forEach((a) => {
            a.addEventListener('click', async (e) => {
                e.preventDefault();
                const destino = a.getAttribute('href');
                try {
                    await apiCall(`/notificaciones/${a.dataset.notif}/leida`, { method: 'PATCH' });
                } catch { /* igual navegamos */ }
                if (destino && destino !== '#') window.location.href = destino;
                else { cerrar(); actualizarContador(); }
            });
        });
        document.getElementById('notifReadAll')?.addEventListener('click', async () => {
            try {
                await apiCall('/notificaciones/leer-todas', { method: 'PATCH' });
            } catch { /* ignorar */ }
            total = 0;
            pintarContador();
            cargarPanel();
        });
    }

    function abrir() {
        abierta = true;
        document.getElementById('notifPanel').classList.remove('hidden');
        document.getElementById('notifBtn').setAttribute('aria-expanded', 'true');
        cargarPanel();
    }

    function cerrar() {
        abierta = false;
        document.getElementById('notifPanel')?.classList.add('hidden');
        document.getElementById('notifBtn')?.setAttribute('aria-expanded', 'false');
    }

    /** Engancha la campanita recién dibujada. Se puede llamar varias veces. */
    function montar() {
        const btn = document.getElementById('notifBtn');
        if (!btn) return;
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (abierta) cerrar(); else abrir();
        });
        document.getElementById('notifPanel').addEventListener('click', (e) => e.stopPropagation());
        abierta = false;
        pintarContador();

        if (!timer) {
            actualizarContador();
            timer = setInterval(actualizarContador, INTERVALO_MS);
            document.addEventListener('visibilitychange', () => { if (!document.hidden) actualizarContador(); });
            document.addEventListener('click', () => { if (abierta) cerrar(); });
            document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && abierta) cerrar(); });
        }
    }

    function detener() {
        clearInterval(timer);
        timer = null;
        total = 0;
    }

    return { itemMenu, montar, detener, actualizar: actualizarContador };
})();

/* ---------- UI helpers ---------- */
function showAlert(containerId, text, type = 'info') {
    const el = document.getElementById(containerId);
    if (!el) return;
    const icon = type === 'success' ? '✓' : type === 'error' ? '✕' : 'ℹ';
    el.innerHTML = `<div class="alert alert-${type}"><strong>${icon}</strong> ${escapeHtml(text)}</div>`;
}

function clearAlert(containerId) {
    const el = document.getElementById(containerId);
    if (el) el.innerHTML = '';
}

function setButtonLoading(btn, loading, loadingText = 'Procesando...') {
    if (!btn) return;
    if (loading) {
        btn.dataset.originalText = btn.textContent;
        btn.disabled = true;
        btn.textContent = loadingText;
    } else {
        btn.disabled = false;
        if (btn.dataset.originalText) btn.textContent = btn.dataset.originalText;
    }
}

function formatPrice(value) {
    if (value == null || isNaN(value)) return '—';
    return 'USD ' + Number(value).toLocaleString('es-AR');
}

function formatKm(value) {
    if (value == null || isNaN(value)) return '—';
    return Number(value).toLocaleString('es-AR') + ' km';
}

/**
 * Extra #2 — Estimador de precio (bajo / dentro / sobre el mercado).
 * Compara el precio publicado contra el rango que devuelve la IA.
 * Lo usan la ficha del vehículo y el comparador.
 * Los decimales de Postgres llegan como string, por eso se convierten a número.
 * Devuelve null si no hay datos suficientes.
 */
function priceVerdict(precio, ia) {
    const p = Number(precio);
    const min = ia ? Number(ia.precioEstimadoMin) : NaN;
    const max = ia ? Number(ia.precioEstimadoMax) : NaN;
    if (!p || !ia || ia.precioEstimadoMin == null || ia.precioEstimadoMax == null || isNaN(min) || isNaN(max)) {
        return null;
    }
    if (p < min) {
        return {
            tone: 'bajo',
            rank: 0,
            label: '🟢 Bajo el promedio del mercado',
            detail: 'El precio publicado está por debajo del rango estimado. Posible oportunidad.',
        };
    }
    if (p > max) {
        return {
            tone: 'sobre',
            rank: 2,
            label: '🔴 Sobrevalorado',
            detail: 'El precio publicado supera el rango estimado. Conviene negociar o comparar con otras unidades.',
        };
    }
    return {
        tone: 'medio',
        rank: 1,
        label: '🟡 Dentro del promedio',
        detail: 'El precio publicado coincide con el rango estimado de mercado.',
    };
}

function escapeHtml(text) {
    if (text == null) return '';
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/* ---------- Toggle de visibilidad en inputs de contraseña ----------
   Convierte cualquier <input type="password" class="password-field"> en un
   campo con un botón de ojo que alterna entre type=password y type=text.
   Idempotente: si ya tiene el botón, no duplica.
------------------------------------------------------------------- */
function attachPasswordToggles(root = document) {
    const inputs = root.querySelectorAll('input[type="password"].password-field');
    inputs.forEach((input) => {
        if (input.dataset.pwToggleReady === '1') return;
        input.dataset.pwToggleReady = '1';

        const wrapper = document.createElement('div');
        wrapper.className = 'password-field-wrapper';
        input.parentNode.insertBefore(wrapper, input);
        wrapper.appendChild(input);

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'password-toggle';
        btn.setAttribute('aria-label', 'Mostrar contraseña');
        btn.innerHTML = eyeIcon(false);

        btn.addEventListener('click', () => {
            const visible = input.type === 'text';
            input.type = visible ? 'password' : 'text';
            btn.setAttribute('aria-label', visible ? 'Mostrar contraseña' : 'Ocultar contraseña');
            btn.innerHTML = eyeIcon(!visible);
            input.focus({ preventScroll: true });
        });

        wrapper.appendChild(btn);
    });
}

function eyeIcon(visible) {
    // Ícono SVG inline — no requiere librerías externas.
    return visible
        ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a19.4 19.4 0 0 1 5.06-5.94"/><path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c7 0 11 8 11 8a19.6 19.6 0 0 1-3.17 4.19"/><path d="M1 1l22 22"/><path d="M14.12 14.12a3 3 0 0 1-4.24-4.24"/></svg>`
        : `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
}

/* ---------- Init navbar y password toggles automáticamente ----------
   Si la página NO usa layout.js (Layout.init), igual queremos que el
   navbar se renderice y los password toggles se enganchen. Layout.init
   también vuelve a llamar a estas funciones después de inyectar el
   header — son idempotentes así que no pasa nada con la doble llamada.
-------------------------------------------------------------------- */
document.addEventListener('DOMContentLoaded', () => {
    const menu = document.getElementById('navbarMenu');
    if (menu && !menu.innerHTML.trim()) {
        renderNavbar();
    }
    attachPasswordToggles();
    vigilarTablasDeslizables();
});

/* ---------- Tablas más anchas que la pantalla ----------
   En el celular, las tablas de Estadísticas y del Panel del asesor se
   deslizan de costado. Si no entra, se esfuma el borde derecho y aparece
   la pista "Deslizá la tabla →" para que no parezca cortada.
------------------------------------------------------------------- */
function marcarTablasDeslizables() {
    document.querySelectorAll('.dash-table-wrap').forEach((wrap) => {
        const desliza = wrap.clientWidth > 0 && wrap.scrollWidth > wrap.clientWidth + 2;
        wrap.classList.toggle('is-deslizable', desliza);
        let pista = wrap.previousElementSibling;
        if (!pista || !pista.classList.contains('tabla-deslizar')) pista = null;
        if (desliza && !pista) {
            wrap.insertAdjacentHTML('beforebegin', '<p class="tabla-deslizar" aria-hidden="true">Deslizá la tabla para ver todas las columnas →</p>');
        } else if (!desliza && pista) {
            pista.remove();
        }
        if (desliza && !wrap.dataset.vigilada) {
            wrap.dataset.vigilada = '1';
            const alFinal = () => wrap.classList.toggle('al-final', wrap.scrollLeft + wrap.clientWidth >= wrap.scrollWidth - 4);
            wrap.addEventListener('scroll', alFinal, { passive: true });
            alFinal();
        }
    });
}

function vigilarTablasDeslizables() {
    let pendiente = false;
    const revisar = () => {
        if (pendiente) return;
        pendiente = true;
        requestAnimationFrame(() => { pendiente = false; marcarTablasDeslizables(); });
    };
    // Las tablas se dibujan después de cargar los datos: miramos cuando cambia la página.
    new MutationObserver((cambios) => {
        if (cambios.some((c) => [...c.addedNodes].some((n) => n.nodeType === 1 && (n.matches('.dash-table-wrap') || n.querySelector('.dash-table-wrap'))))) revisar();
    }).observe(document.body, { childList: true, subtree: true });
    window.addEventListener('resize', revisar);
    document.addEventListener('toggle', revisar, true); // <details> que se abre
    revisar();
}
