/* =========================================================
   Bandeja de consultas del vendedor: chat con cada comprador.
   Se actualiza sola (ChatEnVivo, en consultas-thread.js).
   Requiere app.js y consultas-thread.js.
   ========================================================= */

let currentUser = null;

document.addEventListener('DOMContentLoaded', () => {
    renderNavbar('consultas');

    if (!Auth.isLoggedIn()) {
        window.location.href = 'login.html';
        return;
    }
    if (Auth.getRol() !== 'vendedor') {
        document.getElementById('consultasContainer').innerHTML = Components.emptyState({
            icon: '🔒',
            title: 'Sección exclusiva para vendedores',
            message: 'Iniciá sesión con una cuenta de vendedor para ver tus consultas recibidas.',
        });
        return;
    }
    currentUser = Auth.getUser() || {};
    loadConsultas();
});

function loadConsultas() {
    const container = document.getElementById('consultasContainer');
    ChatEnVivo.iniciar({
        container,
        fetch: () => apiCall('/consultas/recibidas'),
        render: (consultas) => renderLista(container, consultas),
        onError: (err) => {
            console.error('Error cargando consultas:', err);
            container.innerHTML = Components.emptyState({
                icon: '⚠️',
                title: 'No se pudieron cargar las consultas',
                message: err.message,
            });
        },
    });
}

function renderLista(container, consultas) {
    if (consultas.length === 0) {
        container.innerHTML = Components.emptyState({
            icon: '📭',
            title: 'Todavía no tenés consultas',
            message: 'Cuando un comprador envíe un mensaje por alguna de tus publicaciones, lo vas a ver acá al instante.',
        });
        return;
    }
    container.innerHTML = consultas.map(renderConsulta).join('');
    attachHandlers(container);
}

/**
 * Card de consulta para el VENDEDOR. Compone Components.consultaCard
 * agregando los pedazos específicos del rol: badge "Leída/Nueva" y
 * footer con datos del comprador + botón "marcar como leída".
 */
function renderConsulta(c) {
    const comprador = c.comprador || {};
    const v = c.vehiculo || {};
    const vehiculoTitle = `${escapeHtml(v.marca || '')} ${escapeHtml(v.modelo || '')}`.trim() || 'Vehículo';

    const badge = c.leida
        ? `<span class="consulta-badge leida">Leída</span>`
        : `<span class="consulta-badge pendiente">Nueva</span>`;

    const emailLink = comprador.email
        ? `<a href="mailto:${encodeURIComponent(comprador.email)}?subject=${encodeURIComponent('Consulta por ' + vehiculoTitle)}" class="consulta-contact">✉ ${escapeHtml(comprador.email)}</a>`
        : '';

    const footer = `
        <footer class="consulta-footer">
            <div class="consulta-comprador">
                <span class="consulta-comprador-name">${escapeHtml(comprador.nombre || 'Comprador')}</span>
                ${emailLink}
            </div>
            <div class="consulta-actions">
                ${!c.leida ? `<button class="btn btn-ghost btn-sm" data-marcar-leida="${escapeHtml(c.idConsulta)}">Marcar como leída</button>` : ''}
            </div>
        </footer>`;

    return Components.consultaCard(c, { isResolved: c.leida, badge, footer });
}

function attachHandlers(container) {
    container.querySelectorAll('[data-marcar-leida]').forEach((btn) => {
        btn.addEventListener('click', () => marcarLeida(btn.dataset.marcarLeida, btn));
    });
    bindReplyForms(container, { onSent: ChatEnVivo.refrescar });
}

async function marcarLeida(idConsulta, btn) {
    setButtonLoading(btn, true, 'Actualizando...');
    try {
        await apiCall(`/consultas/${idConsulta}/leida`, { method: 'PATCH' });
        showAlert('feedback', 'Consulta marcada como leída.', 'success');
        await ChatEnVivo.refrescar();
    } catch (err) {
        showAlert('feedback', 'No se pudo actualizar: ' + err.message, 'error');
        setButtonLoading(btn, false);
    }
}
