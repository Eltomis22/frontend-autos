/* Extra #17 — Página pública con las recomendaciones de los asesores. */

document.addEventListener('DOMContentLoaded', () => {
    const params = new URLSearchParams(window.location.search);
    const inicial = params.get('tipo') || '';
    const botones = document.querySelectorAll('.reco-filtros [data-tipo]');
    const marcar = (tipo) => botones.forEach((b) => {
        const activo = b.dataset.tipo === tipo;
        b.classList.toggle('is-active', activo);
        b.setAttribute('aria-pressed', String(activo));
    });
    botones.forEach((b) => b.addEventListener('click', () => {
        marcar(b.dataset.tipo);
        const url = new URL(window.location.href);
        if (b.dataset.tipo) url.searchParams.set('tipo', b.dataset.tipo);
        else url.searchParams.delete('tipo');
        history.replaceState(null, '', url);
        cargarConsejos(b.dataset.tipo);
    }));
    marcar(inicial);
    cargarConsejos(inicial);
});

async function cargarConsejos(tipo) {
    const cont = document.getElementById('consejosContainer');
    cont.innerHTML = Components.loading();
    try {
        const lista = await apiCall(`/asesor/recomendaciones?limite=50${tipo ? `&tipo=${encodeURIComponent(tipo)}` : ''}`);
        if (!Array.isArray(lista) || lista.length === 0) {
            cont.innerHTML = Components.emptyState({
                icon: '💡',
                title: tipo ? 'No hay consejos de este tipo todavía' : 'Todavía no hay consejos publicados',
                message: 'Los asesores publican recomendaciones a medida que analizan el mercado.',
            });
            return;
        }
        cont.innerHTML = `<div class="reco-grid">${lista.map((r) => Components.recomendacionCard(r)).join('')}</div>`;
    } catch (err) {
        cont.innerHTML = Components.emptyState({ icon: '⚠️', title: 'No pudimos cargar los consejos', message: err.message });
    }
}
