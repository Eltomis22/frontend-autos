/* =========================================================
   components.js — Funciones de renderizado reutilizables.

   Cada función devuelve un string de HTML listo para inyectar
   con .innerHTML. El módulo se publica como `Components` y
   centraliza los patrones que antes se copiaban en cars.js,
   mis-publicaciones.js, consultas.js, mis-consultas.js,
   car-detail.js y el script inline de index.html:

     - extracción de imágenes de un vehículo
     - estados visuales (loading, empty-state)
     - tarjeta de vehículo (catálogo / home / mis publicaciones)
     - chips de meta (año, kilometraje, ubicación)
     - encabezado de vehículo en una consulta
     - card de consulta (vendedor / comprador)

   Convención: los listeners (clicks, submits) se enganchan
   desde la página específica DESPUÉS de inyectar el HTML, vía
   selectores sobre data-attributes. components.js no engancha
   eventos para que estas funciones sigan siendo puras.

   Requiere app.js (escapeHtml, formatPrice, formatKm, route).
   Para consultaCard también requiere consultas-thread.js
   (renderThreadTimeline, renderReplyForm).
   ========================================================= */

const Components = (() => {

    /* ---------- Imágenes de un vehículo ---------- */

    /**
     * Devuelve un array (posiblemente vacío) con las URLs de imágenes
     * de un vehículo. Soporta los dos formatos que devuelve el backend:
     * strings sueltos o objetos `{ urlImagen }`.
     */
    function imageUrls(car) {
        if (!Array.isArray(car?.imagenes)) return [];
        return car.imagenes
            .map((i) => (typeof i === 'string' ? i : i?.urlImagen))
            .filter(Boolean);
    }

    /** URL de la primera foto, o '' si no hay ninguna. */
    function primaryImage(car) {
        return imageUrls(car)[0] || '';
    }


    /* ---------- Estados visuales ---------- */

    /**
     * Bloque genérico de "no hay nada" / "hubo un error" / "sección bloqueada".
     * Reemplaza el HTML que estaba copypasteado en cada vista.
     *
     * @param {object}  o
     * @param {string}  o.icon       Emoji o texto a mostrar grande.
     * @param {string}  o.title      Título principal.
     * @param {string}  o.message    Texto secundario (opcional).
     * @param {string}  o.action     HTML extra (ej. un botón) bajo el mensaje.
     * @param {boolean} o.fullSpan   Si está dentro de una grilla, ocupar todas las columnas.
     */
    function emptyState({ icon = 'ℹ', title = '', message = '', action = '', fullSpan = false } = {}) {
        const styleAttr = fullSpan ? ' style="grid-column: 1 / -1;"' : '';
        return `
            <div class="empty-state"${styleAttr}>
                <div class="empty-icon">${icon}</div>
                <h3>${escapeHtml(title)}</h3>
                ${message ? `<p>${escapeHtml(message)}</p>` : ''}
                ${action ? `<div style="margin-top: 1rem;">${action}</div>` : ''}
            </div>`;
    }

    /** Spinner centrado para placeholders de carga. */
    function loading() {
        return '<div class="loading"><div class="spinner"></div></div>';
    }


    /* ---------- Vendedores y calificaciones (extras #6 y #7) ---------- */

    /** "★★★★☆" a partir de un puntaje de 0 a 5 (se redondea). */
    function estrellas(puntaje) {
        const n = Math.max(0, Math.min(5, Math.round(Number(puntaje) || 0)));
        return '★'.repeat(n) + '☆'.repeat(5 - n);
    }

    /** Iniciales para el avatar: "Marcela Gómez" → "MG". */
    function iniciales(nombre) {
        return (nombre || '').trim().split(/\s+/)
            .map((p) => p.charAt(0).toUpperCase())
            .filter(Boolean).slice(0, 2).join('') || 'V';
    }

    /** Enlace al perfil público de un vendedor. */
    function vendedorHref(idVendedor) {
        return `${route('vendedor')}?id=${encodeURIComponent(idVendedor)}`;
    }

    /** "1 calificación" / "3 calificaciones". */
    function cantidadCalificaciones(n) {
        return n === 1 ? '1 calificación' : `${n} calificaciones`;
    }

    /* ---------- Recomendaciones del asesor (extra #17) ---------- */

    const TIPOS_RECOMENDACION = {
        oportunidad: { icono: '💡', texto: 'Oportunidad' },
        tendencia: { icono: '📈', texto: 'Tendencia' },
        precaucion: { icono: '⚠️', texto: 'Precaución' },
    };

    /**
     * Tarjeta de una recomendación. `acciones` (HTML) se agrega al pie: el
     * panel del asesor la usa para Editar / Eliminar.
     */
    function recomendacionCard(r, { acciones = '', compacta = false } = {}) {
        const tipo = TIPOS_RECOMENDACION[r.tipo] || { icono: '💬', texto: r.tipo };
        const tema = r.marca
            ? `<a class="reco-tema" href="${route('cars')}?marca=${encodeURIComponent(r.marca)}${r.modelo ? `&modelo=${encodeURIComponent(r.modelo)}` : ''}">${escapeHtml(r.marca)}${r.modelo ? ' ' + escapeHtml(r.modelo) : ''}</a>`
            : '<span class="reco-tema is-general">General</span>';
        const v = r.vehiculo;
        const auto = v ? `
            <a class="reco-auto" href="${route('car-detail')}?id=${encodeURIComponent(v.idVehiculo)}">
                <span class="reco-auto-foto">${v.imagen ? `<img src="${escapeHtml(v.imagen)}" alt="">` : ''}</span>
                <span class="reco-auto-texto">
                    <strong>${escapeHtml(v.marca)} ${escapeHtml(v.modelo)} ${escapeHtml(v.anio)}</strong>
                    <span>${formatPrice(v.precio)}${v.estado === 'vendido' ? ' · vendido' : ''}</span>
                </span>
            </a>` : '';
        const fecha = new Date(r.fecha).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
        return `
            <article class="reco-card reco-${escapeHtml(r.tipo)}${compacta ? ' is-compacta' : ''}">
                <div class="reco-top">
                    <span class="reco-tipo">${tipo.icono} ${tipo.texto}</span>
                    ${tema}
                </div>
                <h3 class="reco-titulo">${escapeHtml(r.titulo)}</h3>
                <p class="reco-contenido">${escapeHtml(r.contenido)}</p>
                ${auto}
                <div class="reco-pie">
                    <span>${escapeHtml(r.asesor.nombre)} · ${fecha}${r.fechaEdicion ? ' · editado' : ''}</span>
                    ${acciones}
                </div>
            </article>`;
    }

    /* ---------- Subastas (extra #16) ---------- */

    function esSubastaActiva(car) {
        return car && car.modalidad === 'subasta' && car.estado !== 'vendido' && !!car.subastaCierre;
    }

    /** Texto del tiempo que falta: "2 d 4 h", "3 h 12 min", "4 min 10 s". */
    function tiempoRestante(cierre, ahora = Date.now()) {
        const ms = new Date(cierre).getTime() - ahora;
        if (!(ms > 0)) return 'Terminó';
        const s = Math.floor(ms / 1000);
        const d = Math.floor(s / 86400);
        const h = Math.floor((s % 86400) / 3600);
        const m = Math.floor((s % 3600) / 60);
        if (d > 0) return `${d} d ${h} h`;
        if (h > 0) return `${h} h ${m} min`;
        return `${m} min ${s % 60} s`;
    }

    /** Fecha y hora de cierre legible: "vie 4/12, 18:30". */
    function fechaCierre(cierre) {
        const d = new Date(cierre);
        return d.toLocaleString('es-AR', { weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
    }

    /** Cuenta regresiva que se actualiza sola (ver iniciarCuentasRegresivas). */
    function cuentaRegresiva(cierre, prefijo = 'Cierra en ') {
        return `<span class="cuenta-regresiva" data-cierre="${escapeHtml(new Date(cierre).toISOString())}" data-prefijo="${escapeHtml(prefijo)}" title="${escapeHtml(fechaCierre(cierre))}">${escapeHtml(prefijo + tiempoRestante(cierre))}</span>`;
    }

    let relojSubastas = null;
    /**
     * Un solo intervalo para todas las cuentas regresivas de la página.
     * Cuando una llega a cero dispara el evento 'subasta:terminada' en
     * document (la ficha lo usa para recargar el estado).
     */
    function iniciarCuentasRegresivas() {
        if (relojSubastas) return;
        relojSubastas = setInterval(() => {
            document.querySelectorAll('.cuenta-regresiva[data-cierre]').forEach((el) => {
                const texto = tiempoRestante(el.dataset.cierre);
                const terminada = texto === 'Terminó';
                el.textContent = terminada ? 'Subasta terminada' : el.dataset.prefijo + texto;
                const ms = new Date(el.dataset.cierre).getTime() - Date.now();
                el.classList.toggle('is-urgente', ms > 0 && ms < 10 * 60 * 1000);
                if (terminada && !el.dataset.avisada) {
                    el.dataset.avisada = '1';
                    document.dispatchEvent(new CustomEvent('subasta:terminada', { detail: { cierre: el.dataset.cierre } }));
                }
            });
        }, 1000);
    }

    /** Bloque de precio de una tarjeta en subasta. */
    function precioSubasta(car) {
        const r = car.subasta || {};
        const hayOfertas = r.mejorOferta != null;
        iniciarCuentasRegresivas();
        return `
            <div class="car-card-subasta">
                <span class="car-card-subasta-label">${hayOfertas ? `Oferta actual · ${r.cantidadOfertas} ${r.cantidadOfertas === 1 ? 'oferta' : 'ofertas'}` : 'Precio base · sin ofertas'}</span>
                <div class="car-card-price">${formatPrice(hayOfertas ? r.mejorOferta : car.precio)}</div>
                ${cuentaRegresiva(car.subastaCierre)}
            </div>`;
    }

    /* ---------- Tarjeta de vehículo ---------- */

    /**
     * Chips compactos con los metadatos típicos del vehículo.
     * Se devuelve como una tira de <span> (sin contenedor) para
     * embeberlo dentro de un `.car-card-meta` u otro envoltorio.
     */
    function carMeta(car) {
        const items = [];
        items.push(`📅 ${car.anio || '—'}`);
        if (car.kilometraje != null) items.push(`🛣️ ${formatKm(car.kilometraje)}`);
        if (car.ubicacion) items.push(`📍 ${escapeHtml(car.ubicacion)}`);
        return items.map((t) => `<span>${t}</span>`).join('');
    }

    /**
     * Imagen + badge "Disponible" + checkbox opcional para comparar.
     * Se separa para poder reusarla en variantes futuras sin re-render
     * de toda la card.
     */
    /** Badge de la tarjeta según el estado (un favorito puede estar vendido). */
    function badgeEstado(car) {
        if (car.estado === 'vendido') return `<span class="car-card-badge is-vendido">Vendido</span>`;
        if (esSubastaActiva(car)) return `<span class="car-card-badge is-subasta">🔨 Subasta</span>`;
        return `<span class="car-card-badge">Disponible</span>`;
    }

    function carCardImage(car, { withCheckbox = false, withBadge = true } = {}) {
        const foto = primaryImage(car);
        const id = car.idVehiculo;
        return `
            <div class="car-card-image">
                ${foto
                    ? `<img src="${escapeHtml(foto)}" alt="${escapeHtml(car.marca)} ${escapeHtml(car.modelo)}" onerror="this.onerror=null; this.style.display='none'; this.parentElement.querySelector('.no-image').style.display='flex';">`
                    : ''}
                <div class="no-image" style="display: ${foto ? 'none' : 'flex'};">Sin foto disponible</div>
                ${withBadge ? badgeEstado(car) : ''}
                ${withCheckbox
                    ? `<label class="car-card-checkbox" title="Marcar para comparar">
                           <input type="checkbox" class="car-checkbox" data-id="${escapeHtml(String(id))}">
                       </label>`
                    : ''}
            </div>`;
    }

    /**
     * Tarjeta completa de vehículo. Variantes:
     *   - withCheckbox: true → suma el checkbox de comparación (catálogo)
     *   - withBadge: true (default) → muestra el badge "Disponible"
     *   - withFavorito: true → muestra un botón corazón. El estado inicial
     *     se determina por `favoritoIds` (Set o array de ids favoritados).
     *     El click dispara el evento `favorito:toggle` con detail.idVehiculo
     *     en window — la página decide qué hacer con el toggle.
     *   - motivos: ['...'] → muestra el primero como "por qué te lo
     *     recomendamos" (extra #1); el resto queda en el tooltip.
     *
     * El link "Ver detalles" usa route('car-detail') para resolver
     * automáticamente la ruta relativa correcta según la página actual.
     */
    function carCard(car, opts = {}) {
        const detailHref = `${route('car-detail')}?id=${encodeURIComponent(car.idVehiculo)}`;
        const favoritoBtn = opts.withFavorito ? favoritoButton(car, opts.favoritoIds) : '';
        return `
            <article class="car-card">
                ${carCardImage(car, opts)}
                ${favoritoBtn}
                <div class="car-card-body">
                    <h3 class="car-card-title">${escapeHtml(car.marca)} ${escapeHtml(car.modelo)}</h3>
                    ${opts.motivos && opts.motivos.length
                        ? `<p class="car-card-motivo" title="${escapeHtml(opts.motivos.join(' · '))}">✨ ${escapeHtml(opts.motivos[0])}</p>`
                        : ''}
                    <div class="car-card-meta">${carMeta(car)}</div>
                    ${esSubastaActiva(car) ? precioSubasta(car) : `<div class="car-card-price">${formatPrice(car.precio)}</div>`}
                    <div class="car-card-actions">
                        <a href="${detailHref}" class="btn btn-primary btn-block">Ver detalles</a>
                    </div>
                </div>
            </article>`;
    }

    /** Botón ❤ que se monta en la esquina de la card. */
    function favoritoButton(car, favoritoIds) {
        const id = String(car.idVehiculo);
        const set = favoritoIds instanceof Set
            ? favoritoIds
            : new Set((favoritoIds || []).map(String));
        const activo = set.has(id);
        return `
            <button type="button"
                    class="favorito-btn ${activo ? 'is-active' : ''}"
                    data-favorito="${escapeHtml(id)}"
                    aria-pressed="${activo}"
                    aria-label="${activo ? 'Quitar de favoritos' : 'Agregar a favoritos'}">
                ${activo ? '❤️' : '🤍'}
            </button>`;
    }


    /* ---------- Card de consulta ---------- */

    /**
     * Encabezado con título del vehículo + subtítulo (año / precio).
     * Compartido por la bandeja del vendedor y el historial del comprador.
     */
    function consultaVehiculoHeader(consulta) {
        const v = consulta.vehiculo || {};
        const title = `${escapeHtml(v.marca || '')} ${escapeHtml(v.modelo || '')}`.trim() || 'Vehículo';
        const subtitleParts = [
            v.anio ? `Año ${v.anio}` : null,
            v.precio != null ? formatPrice(v.precio) : null,
        ].filter(Boolean);
        const subtitle = subtitleParts.join(' · ');
        const detailHref = `${route('car-detail')}?id=${encodeURIComponent(v.idVehiculo)}`;
        return `
            <div class="consulta-vehiculo">
                <a href="${detailHref}" class="consulta-vehiculo-title">${title}</a>
                ${subtitle ? `<span class="consulta-vehiculo-meta">${subtitle}</span>` : ''}
            </div>`;
    }

    /**
     * Card completa de consulta con timeline y formulario de respuesta.
     * Recibe los pedazos variables (badge y footer) ya renderizados, así
     * cada vista controla su semántica:
     *   - vendedor: badge "Leída/Nueva" + footer con datos del comprador
     *   - comprador: badge "Respondida/Esperando" + sin footer
     *
     * @param {object} consulta
     * @param {object} o
     * @param {boolean} o.isResolved   Aplica clase visual "resuelto" (is-read).
     * @param {string}  o.badge        HTML del badge a la derecha del header.
     * @param {string}  o.footer       HTML del footer (opcional).
     */
    function consultaCard(consulta, { isResolved = false, badge = '', footer = '' } = {}) {
        const stateClass = isResolved ? 'is-read' : 'is-new';
        const currentUserId = (typeof Auth !== 'undefined' ? (Auth.getUser() || {}).idUsuario : undefined);
        const timeline = (typeof renderThreadTimeline === 'function')
            ? renderThreadTimeline(consulta, currentUserId)
            : '';
        const replyForm = (typeof renderReplyForm === 'function')
            ? renderReplyForm(consulta.idConsulta)
            : '';
        return `
            <article class="consulta-card ${stateClass}" data-consulta-id="${escapeHtml(consulta.idConsulta)}">
                <header class="consulta-header">
                    ${consultaVehiculoHeader(consulta)}
                    ${badge}
                </header>
                ${timeline}
                ${replyForm}
                ${footer}
            </article>`;
    }


    function publicacionCard(car, { actions = '', badge = '' } = {}) {
        const foto = primaryImage(car);
        const meta = [];
        if (car.anio) meta.push(`Año ${car.anio}`);
        if (car.kilometraje != null) meta.push(formatKm(car.kilometraje));
        return `
            <article class="publicacion-card${car.estado === 'vendido' ? ' is-vendido' : ''}">
                <div class="publicacion-image">
                    ${foto
                        ? `<img src="${escapeHtml(foto)}" alt="${escapeHtml(car.marca)} ${escapeHtml(car.modelo)}">`
                        : `<div class="no-image">Sin foto</div>`}
                </div>
                <div class="publicacion-body">
                    ${badge}
                    <h3 class="publicacion-title">${escapeHtml(car.marca)} ${escapeHtml(car.modelo)}</h3>
                    <span class="publicacion-meta">${meta.join(' · ') || 'Sin detalles'}</span>
                    <span class="publicacion-meta">📍 ${escapeHtml(car.ubicacion || 'Sin ubicación')}</span>
                    <span class="publicacion-price">${formatPrice(car.precio)}</span>
                </div>
                <div class="publicacion-actions">
                    ${actions}
                </div>
            </article>`;
    }


    /**
     * Botones ← → para mover una foto. El arrastre (drag-and-drop) no
     * funciona con el dedo en los celulares, así que estos botones son la
     * forma de reordenar ahí (y también sirven con teclado).
     */
    function photoMoveButtons(id, index, total) {
        if (total < 2) return '';
        const safeId = escapeHtml(String(id));
        return `
            <div class="photo-move">
                <button type="button" data-move="-1" data-id="${safeId}" aria-label="Mover la foto ${index + 1} hacia atrás" ${index === 0 ? 'disabled' : ''}>‹</button>
                <button type="button" data-move="1" data-id="${safeId}" aria-label="Mover la foto ${index + 1} hacia adelante" ${index === total - 1 ? 'disabled' : ''}>›</button>
            </div>`;
    }

    function photoTile(photo, index, total = 1) {
        return `
            <div class="photo-tile" draggable="true" data-id="${escapeHtml(photo.id)}">
                <img src="${escapeHtml(photo.url)}" alt="Foto ${index + 1}">
                ${index === 0 ? '<span class="photo-cover-badge">Portada</span>' : ''}
                <button type="button" class="photo-remove" data-remove="${escapeHtml(photo.id)}" aria-label="Quitar foto ${index + 1}">×</button>
                <span class="photo-order">${index + 1}</span>
                ${photoMoveButtons(photo.id, index, total)}
            </div>`;
    }

    function photosGrid(photos = []) {
        if (!Array.isArray(photos) || photos.length === 0) {
            return `
                <div class="photos-empty">
                    Todavía no agregaste fotos. Usá <strong>“+ Agregar fotos”</strong> para sumar imágenes.
                </div>`;
        }
        return photos.map((photo, idx) => photoTile(photo, idx, photos.length)).join('');
    }


    return {
        imageUrls,
        primaryImage,
        emptyState,
        loading,
        carMeta,
        carCardImage,
        carCard,
        favoritoButton,
        consultaVehiculoHeader,
        consultaCard,
        publicacionCard,
        estrellas,
        iniciales,
        recomendacionCard,
        TIPOS_RECOMENDACION,
        esSubastaActiva,
        tiempoRestante,
        fechaCierre,
        cuentaRegresiva,
        iniciarCuentasRegresivas,
        vendedorHref,
        cantidadCalificaciones,
        photosGrid,
        photoMoveButtons,
    };
})();
