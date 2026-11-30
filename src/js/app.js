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

    if (logged && rol === 'vendedor') {
        html += link(route('publish'), 'Publicar auto', 'publish');
        html += link(route('mis-publicaciones'), 'Mis publicaciones', 'mis-publicaciones');
        html += link(route('consultas'), 'Consultas recibidas', 'consultas');
    }

    if (logged && rol === 'comprador') {
        html += link(route('mis-favoritos'), 'Mis favoritos', 'mis-favoritos');
        html += link(route('mis-consultas'), 'Mis consultas', 'mis-consultas');
    }

    if (logged) {
        html += link(route('mi-cuenta'), 'Mi cuenta', 'mi-cuenta');
        html += `<li><a href="#" id="logoutLink">Cerrar sesión</a></li>`;
    } else {
        html += link(route('login'), 'Iniciar sesión', 'login');
        html += link(route('register'), 'Registrarme', 'register', 'btn-nav-primary');
    }

    menu.innerHTML = html;
    menu.setAttribute('aria-hidden', String(!menu.classList.contains('open')));

    const logoutLink = document.getElementById('logoutLink');
    if (logoutLink) {
        logoutLink.addEventListener('click', (e) => {
            e.preventDefault();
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
        .replace(/"/g, '&quot;');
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
});
