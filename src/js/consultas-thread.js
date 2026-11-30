/* =========================================================
   Cato Group — Helpers compartidos para el hilo de consulta.
   Usado por consultas.js (vendedor) y mis-consultas.js (comprador).
   Requiere app.js (apiCall, escapeHtml, setButtonLoading, showAlert,
   formatPrice).
   ========================================================= */

/**
 * Render del timeline de mensajes de un hilo: mensaje inicial del comprador
 * + todas las respuestas intercaladas cronológicamente, con burbujas
 * diferenciadas por autor.
 *
 * @param {object} consulta          Consulta con respuestas (response del backend).
 * @param {string} currentUserId     idUsuario de la sesión actual.
 * @returns {string} HTML
 */
function renderThreadTimeline(consulta, currentUserId) {
    const comprador = consulta.comprador || {};
    const respuestas = Array.isArray(consulta.respuestas) ? consulta.respuestas : [];

    // Mensaje inicial = lo que envió el comprador al crear la consulta.
    const mensajes = [
        {
            idAutor: comprador.idUsuario,
            nombreAutor: comprador.nombre || 'Comprador',
            rolAutor: 'comprador',
            mensaje: consulta.mensaje,
            fecha: consulta.fechaConsulta,
            esInicial: true,
        },
        ...respuestas.map((r) => ({
            idAutor: r.autor?.idUsuario,
            nombreAutor: r.autor?.nombre || (r.autor?.rol === 'vendedor' ? 'Vendedor' : 'Comprador'),
            rolAutor: r.autor?.rol || 'comprador',
            mensaje: r.mensaje,
            fecha: r.fechaCreacion,
            esInicial: false,
        })),
    ];

    return `
        <div class="thread-timeline">
            ${mensajes.map((m) => renderBurbuja(m, currentUserId)).join('')}
        </div>`;
}

function renderBurbuja(mensaje, currentUserId) {
    const mine = mensaje.idAutor && mensaje.idAutor === currentUserId;
    const rolLabel = mensaje.rolAutor === 'vendedor' ? 'Vendedor' : 'Comprador';
    const fecha = mensaje.fecha
        ? new Date(mensaje.fecha).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })
        : '';

    return `
        <div class="thread-message ${mine ? 'is-mine' : 'is-theirs'} rol-${escapeHtml(mensaje.rolAutor)}">
            <div class="thread-message-meta">
                <span class="thread-message-author">${escapeHtml(mensaje.nombreAutor)}</span>
                <span class="thread-message-role">${escapeHtml(rolLabel)}</span>
                ${fecha ? `<span class="thread-message-date">${fecha}</span>` : ''}
                ${mensaje.esInicial ? `<span class="thread-message-tag">Mensaje inicial</span>` : ''}
            </div>
            <div class="thread-message-body">${escapeHtml(mensaje.mensaje || '')}</div>
        </div>`;
}

/**
 * Render del formulario de respuesta al pie de un hilo. Se lo engancha
 * desde la página específica a un handler concreto.
 */
function renderReplyForm(idConsulta) {
    return `
        <form class="thread-reply" data-reply-for="${escapeHtml(idConsulta)}">
            <label class="thread-reply-label" for="reply-${escapeHtml(idConsulta)}">Tu mensaje</label>
            <textarea id="reply-${escapeHtml(idConsulta)}"
                      class="thread-reply-textarea"
                      rows="2"
                      maxlength="2000"
                      required
                      placeholder="Escribí tu mensaje..."></textarea>
            <div class="thread-reply-actions">
                <span class="thread-reply-hint">Enter para enviar · Shift + Enter para un salto de línea</span>
                <button type="submit" class="btn btn-primary btn-sm">Enviar</button>
            </div>
        </form>`;
}

/**
 * Intenta enviar una respuesta. Si sale bien, llama a onSuccess con la
 * respuesta nueva hidratada por el backend.
 */
async function enviarRespuesta(idConsulta, mensaje, btn) {
    setButtonLoading(btn, true, 'Enviando...');
    try {
        const respuesta = await apiCall(`/consultas/${idConsulta}/respuestas`, {
            method: 'POST',
            body: JSON.stringify({ mensaje }),
        });
        return respuesta;
    } finally {
        setButtonLoading(btn, false);
    }
}


/**
 * Engancha los formularios de respuesta de un contenedor:
 * Enter envía, Shift + Enter agrega un salto de línea.
 * Después de enviar, llama a `onSent()` para refrescar el chat y
 * devuelve el foco al mismo campo para seguir escribiendo.
 */
function bindReplyForms(container, { onSent }) {
    container.querySelectorAll('form.thread-reply').forEach((form) => {
        const textarea = form.querySelector('textarea');

        textarea.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
                e.preventDefault();
                form.requestSubmit();
            }
        });

        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const idConsulta = form.dataset.replyFor;
            const mensaje = textarea.value.trim();
            const btn = form.querySelector('button[type="submit"]');
            if (!mensaje || btn.disabled) return;

            try {
                await enviarRespuesta(idConsulta, mensaje, btn);
                textarea.value = '';
                clearAlert('feedback');
                await onSent();
                const campo = document.getElementById(`reply-${idConsulta}`);
                if (campo) campo.focus();
            } catch (err) {
                showAlert('feedback', 'No se pudo enviar: ' + err.message, 'error');
            }
        });
    });
}

/* =========================================================
   Chat en vivo (extra opcional #10)

   Las conversaciones se actualizan solas: cada pocos segundos se vuelve
   a pedir la lista al backend y, solo si algo cambió, se redibuja.
   Al redibujar se conserva lo que el usuario estaba escribiendo, el foco
   y la posición del scroll de cada conversación.
   La actualización se pausa mientras la pestaña está oculta.
   ========================================================= */

const ChatEnVivo = (() => {
    const INTERVALO_MS = 5000;

    let opciones = null;
    let timer = null;
    let ultimaFirma = null;
    let mensajesPorConsulta = {};
    let ultimaActualizacion = null;
    let pendientesSinVer = 0;
    const tituloOriginal = document.title;

    /** Resumen de la lista: si no cambia, no hace falta redibujar. */
    function firma(consultas) {
        return JSON.stringify(consultas.map((c) => [
            c.idConsulta,
            c.leida,
            (c.respuestas || []).map((r) => r.idRespuesta || r.fechaCreacion),
        ]));
    }

    function capturarEstado(container) {
        const estado = { borradores: {}, foco: null, scrolls: {} };
        container.querySelectorAll('form.thread-reply').forEach((form) => {
            const ta = form.querySelector('textarea');
            if (ta && ta.value) estado.borradores[form.dataset.replyFor] = ta.value;
            if (ta && document.activeElement === ta) {
                estado.foco = { id: form.dataset.replyFor, inicio: ta.selectionStart, fin: ta.selectionEnd };
            }
        });
        container.querySelectorAll('.consulta-card').forEach((card) => {
            const tl = card.querySelector('.thread-timeline');
            if (!tl) return;
            const alFondo = tl.scrollHeight - tl.scrollTop - tl.clientHeight < 40;
            estado.scrolls[card.dataset.consultaId] = { top: tl.scrollTop, alFondo };
        });
        return estado;
    }

    function restaurarEstado(container, estado) {
        Object.entries(estado.borradores).forEach(([id, valor]) => {
            const ta = document.getElementById(`reply-${id}`);
            if (ta) ta.value = valor;
        });
        container.querySelectorAll('.consulta-card').forEach((card) => {
            const tl = card.querySelector('.thread-timeline');
            if (!tl) return;
            const previo = estado.scrolls[card.dataset.consultaId];
            // Conversación nueva o el usuario estaba abajo de todo: seguir el último mensaje.
            tl.scrollTop = !previo || previo.alFondo ? tl.scrollHeight : previo.top;
        });
        if (estado.foco) {
            const ta = document.getElementById(`reply-${estado.foco.id}`);
            if (ta) {
                ta.focus();
                ta.setSelectionRange(estado.foco.inicio, estado.foco.fin);
            }
        }
    }

    /** Marca las conversaciones que recibieron mensajes de la otra parte. */
    function detectarNuevos(consultas, container) {
        const miId = (Auth.getUser() || {}).idUsuario;
        const primeraCarga = Object.keys(mensajesPorConsulta).length === 0;
        let nuevos = 0;

        consultas.forEach((c) => {
            const respuestas = c.respuestas || [];
            const antes = mensajesPorConsulta[c.idConsulta];
            const recibidos = antes == null
                ? 0
                : respuestas.slice(antes).filter((r) => r.autor?.idUsuario !== miId).length;
            mensajesPorConsulta[c.idConsulta] = respuestas.length;

            if (!primeraCarga && (recibidos > 0 || antes == null)) {
                nuevos += Math.max(recibidos, 1);
                const card = container.querySelector(`.consulta-card[data-consulta-id="${CSS.escape(c.idConsulta)}"]`);
                if (card) {
                    card.classList.add('has-new-message');
                    setTimeout(() => card.classList.remove('has-new-message'), 4000);
                }
            }
        });

        if (nuevos > 0 && document.hidden) {
            pendientesSinVer += nuevos;
            document.title = `(${pendientesSinVer}) ${tituloOriginal}`;
        }
    }

    function pintarIndicador(estado) {
        const el = document.getElementById('chatStatus');
        if (!el) return;
        el.className = `chat-status ${estado}`;
        if (estado === 'offline') {
            el.innerHTML = '<span class="chat-dot"></span> Sin conexión · reintentando...';
            return;
        }
        const hora = ultimaActualizacion
            ? ultimaActualizacion.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
            : '';
        el.innerHTML = `<span class="chat-dot"></span> En vivo${hora ? ` · actualizado ${hora}` : ''}`;
    }

    async function refrescar({ forzar = false } = {}) {
        const container = opciones.container;
        try {
            const consultas = await opciones.fetch();
            const lista = Array.isArray(consultas) ? consultas : [];
            ultimaActualizacion = new Date();
            pintarIndicador('online');

            const nuevaFirma = firma(lista);
            if (!forzar && nuevaFirma === ultimaFirma) return;
            ultimaFirma = nuevaFirma;

            const estado = capturarEstado(container);
            opciones.render(lista);
            restaurarEstado(container, estado);
            detectarNuevos(lista, container);
        } catch (err) {
            if (ultimaFirma === null) {
                // Falló la primera carga: no hay nada que mostrar.
                opciones.onError(err);
            }
            pintarIndicador('offline');
        }
    }

    function programar() {
        clearInterval(timer);
        timer = setInterval(() => {
            if (!document.hidden) refrescar();
        }, INTERVALO_MS);
    }

    document.addEventListener('visibilitychange', () => {
        if (!opciones || document.hidden) return;
        pendientesSinVer = 0;
        document.title = tituloOriginal;
        refrescar();
    });

    return {
        /**
         * @param {object}   o
         * @param {HTMLElement} o.container  Donde se dibujan las conversaciones.
         * @param {Function} o.fetch         Devuelve la lista de consultas (promesa).
         * @param {Function} o.render        Dibuja la lista en el contenedor.
         * @param {Function} o.onError       Muestra el error si falla la primera carga.
         */
        iniciar(o) {
            opciones = o;
            refrescar({ forzar: true }).then(programar);
        },
        /** Refresca ya mismo (por ejemplo, después de enviar un mensaje). */
        refrescar: () => refrescar({ forzar: true }),
    };
})();
