/* =========================================================
   Consultas enviadas por el comprador: chat con cada vendedor.
   Se actualiza sola (ChatEnVivo, en consultas-thread.js).
   Requiere app.js y consultas-thread.js.
   ========================================================= */

let currentUser = null;

document.addEventListener('DOMContentLoaded', () => {
    renderNavbar('mis-consultas');

    if (!Auth.isLoggedIn()) {
        window.location.href = 'login.html';
        return;
    }
    currentUser = Auth.getUser() || {};
    loadMisConsultas();
});

function loadMisConsultas() {
    const container = document.getElementById('consultasContainer');
    ChatEnVivo.iniciar({
        container,
        fetch: () => apiCall('/consultas/mias'),
        render: (consultas) => renderLista(container, consultas),
        onError: (err) => {
            console.error('Error cargando mis consultas:', err);
            container.innerHTML = Components.emptyState({
                icon: '⚠️',
                title: 'No se pudieron cargar tus consultas',
                message: err.message,
            });
        },
    });
}

function renderLista(container, consultas) {
    if (consultas.length === 0) {
        container.innerHTML = Components.emptyState({
            icon: '💬',
            title: 'Todavía no enviaste ninguna consulta',
            message: 'Desde la ficha de cada vehículo podés consultar al vendedor. Las conversaciones van a aparecer acá.',
            action: '<a href="cars.html" class="btn btn-primary">Ver catálogo</a>',
        });
        return;
    }
    container.innerHTML = consultas.map(renderConsulta).join('');
    attachHandlers(container);
}

/**
 * Card de consulta para el COMPRADOR. Compone Components.consultaCard
 * con un único pedazo específico: el badge "Respondida/Esperando" según
 * si el vendedor ya contestó. No lleva footer.
 */
function renderConsulta(c) {
    const respuestas = Array.isArray(c.respuestas) ? c.respuestas : [];
    const respuestaVendedor = respuestas.some((r) => r.autor?.rol === 'vendedor');
    const badge = respuestaVendedor
        ? `<span class="consulta-badge leida">Respondida</span>`
        : `<span class="consulta-badge pendiente">Esperando respuesta</span>`;

    return Components.consultaCard(c, { isResolved: respuestaVendedor, badge });
}

function attachHandlers(container) {
    bindReplyForms(container, { onSent: ChatEnVivo.refrescar });
}
