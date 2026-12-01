/* =========================================================
   Publicación de vehículos (sólo vendedores).

   Selección de fotos:
     El input file nativo REEMPLAZA su contenido en cada change,
     así que mantenemos nuestra propia lista (selectedPhotos) como
     única fuente de verdad. Cada vez que el usuario elige fotos
     nuevas, las APENDEAMOS a esa lista y reseteamos el input para
     que el próximo `change` dispare aunque elija el mismo archivo.

     Las miniaturas se reordenan por drag-and-drop (HTML5). La
     primera de la lista queda marcada como "Portada". Al enviar
     el formulario, las fotos se suben en el orden actual.
   ========================================================= */

/* ---------- Estado del selector de fotos ---------- */
let selectedPhotos = []; // [{ id, file, url }]
/** id del auto ya creado cuando falló la subida de fotos (para reintentar sin duplicar). */
let vehiculoCreado = null;
let dragPhotoId = null;

document.addEventListener('DOMContentLoaded', () => {
    renderNavbar('publish');

    if (!Auth.isLoggedIn()) {
        window.location.href = 'login.html';
        return;
    }
    if (Auth.getRol() !== 'vendedor') {
        showAlert('message', 'Solo los usuarios con rol Vendedor pueden publicar autos.', 'error');
        document.getElementById('publishForm').classList.add('hidden');
        return;
    }

    bindPhotoSelector();
    bindDeteccionIa();
    renderPhotosGrid();

    document.getElementById('publishForm').addEventListener('submit', handlePublish);
});


/* =========================================================
   Selector de fotos
   ========================================================= */

function bindPhotoSelector() {
    const input = document.getElementById('imagenes');
    const addBtn = document.getElementById('addPhotosBtn');

    addBtn.addEventListener('click', () => input.click());

    input.addEventListener('change', () => {
        addPhotos(input.files);
        // Reset del input para que se pueda volver a seleccionar el mismo
        // archivo después (sin esto, elegir el mismo archivo dos veces no
        // dispararía el evento `change`).
        input.value = '';
    });
}

function addPhotos(fileList) {
    const { aceptadas, avisos } = Fotos.filtrar(fileList, Fotos.MAX_POR_VEZ - selectedPhotos.length);
    if (avisos.length) showAlert('message', avisos.join(' '), 'error');
    aceptadas.forEach((file) => {
        // Evita duplicar la misma foto (por ejemplo, la que se usó para la IA).
        const repetida = selectedPhotos.some((p) => p.file.name === file.name
            && p.file.size === file.size && p.file.lastModified === file.lastModified);
        if (repetida) return;
        selectedPhotos.push({
            id: `photo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            file,
            url: URL.createObjectURL(file),
        });
    });
    renderPhotosGrid();
}

function removePhoto(id) {
    const idx = selectedPhotos.findIndex((p) => p.id === id);
    if (idx === -1) return;
    URL.revokeObjectURL(selectedPhotos[idx].url); // liberamos el blob
    selectedPhotos.splice(idx, 1);
    renderPhotosGrid();
}

function clearPhotos() {
    selectedPhotos.forEach((p) => URL.revokeObjectURL(p.url));
    selectedPhotos = [];
    renderPhotosGrid();
}

function renderPhotosGrid() {
    const grid = document.getElementById('photosGrid');
    if (!grid) return;

    grid.innerHTML = Components.photosGrid(selectedPhotos);
    bindPhotoTileEvents(grid);
}

function bindPhotoTileEvents(grid) {
    grid.querySelectorAll('[data-remove]').forEach((btn) => {
        btn.addEventListener('click', () => removePhoto(btn.dataset.remove));
    });

    grid.querySelectorAll('[data-move]').forEach((btn) => {
        btn.addEventListener('click', () => moverFoto(btn.dataset.id, Number(btn.dataset.move)));
    });

    grid.querySelectorAll('.photo-tile').forEach((tile) => {
        tile.addEventListener('dragstart', onPhotoDragStart);
        tile.addEventListener('dragover', onPhotoDragOver);
        tile.addEventListener('dragleave', onPhotoDragLeave);
        tile.addEventListener('drop', onPhotoDrop);
        tile.addEventListener('dragend', onPhotoDragEnd);
    });
}


/* ---------- Drag & drop ----------
   API HTML5 estándar. Guardamos el id de la tile origen en una
   variable de módulo (dragPhotoId) en vez de en dataTransfer
   porque algunos navegadores no exponen el contenido durante
   `dragover`. */

function onPhotoDragStart(e) {
    dragPhotoId = e.currentTarget.dataset.id;
    e.currentTarget.classList.add('is-dragging');
    if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        // Algunos navegadores requieren setData para que el drag arranque.
        try { e.dataTransfer.setData('text/plain', dragPhotoId); } catch { /* ignore */ }
    }
}

function onPhotoDragOver(e) {
    if (!dragPhotoId) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    const tile = e.currentTarget;
    if (tile.dataset.id !== dragPhotoId) {
        tile.classList.add('is-drop-target');
    }
}

function onPhotoDragLeave(e) {
    e.currentTarget.classList.remove('is-drop-target');
}

function onPhotoDrop(e) {
    e.preventDefault();
    const targetId = e.currentTarget.dataset.id;
    const sourceId = dragPhotoId;
    if (!sourceId || !targetId || sourceId === targetId) return;

    const fromIdx = selectedPhotos.findIndex((p) => p.id === sourceId);
    const toIdx   = selectedPhotos.findIndex((p) => p.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;

    const [moved] = selectedPhotos.splice(fromIdx, 1);
    selectedPhotos.splice(toIdx, 0, moved);
    renderPhotosGrid();
}

/** Mueve una foto un lugar (botones ← →, pensados para el celular). */
function moverFoto(id, delta) {
    const from = selectedPhotos.findIndex((p) => p.id === id);
    const to = from + delta;
    if (from === -1 || to < 0 || to >= selectedPhotos.length) return;
    const [moved] = selectedPhotos.splice(from, 1);
    selectedPhotos.splice(to, 0, moved);
    renderPhotosGrid();
    document.querySelector(`#photosGrid [data-move="${delta}"][data-id="${CSS.escape(id)}"]:not([disabled])`)?.focus();
}

function onPhotoDragEnd() {
    document.querySelectorAll('.photo-tile').forEach((t) => {
        t.classList.remove('is-dragging', 'is-drop-target');
    });
    dragPhotoId = null;
}


/* =========================================================
   Autocompletar con IA (extra #9)
   El vendedor elige una foto, se achica en el navegador para que
   viaje rápido y el backend se la pasa a Gemini, que responde
   marca, modelo, rango de años, carrocería y color.
   Nada se completa solo: el vendedor confirma con "Usar estos datos".
   ========================================================= */

const MAX_LADO_FOTO_IA = 1280;

function bindDeteccionIa() {
    const btn = document.getElementById('iaDetectBtn');
    const input = document.getElementById('iaDetectInput');
    btn.addEventListener('click', () => input.click());
    input.addEventListener('change', () => {
        const file = input.files && input.files[0];
        input.value = '';
        if (file) detectarConIa(file);
    });
}

/** Reduce la foto a máx. 1280 px de lado en JPEG. Si falla, usa el original. */
async function reducirImagen(file) {
    try {
        const bitmap = await createImageBitmap(file);
        const escala = Math.min(1, MAX_LADO_FOTO_IA / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(bitmap.width * escala);
        canvas.height = Math.round(bitmap.height * escala);
        canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close?.();
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
        return blob || file;
    } catch {
        return file;
    }
}

async function detectarConIa(file) {
    const result = document.getElementById('iaDetectResult');
    const btn = document.getElementById('iaDetectBtn');

    if (!file.type || !file.type.startsWith('image/')) {
        result.innerHTML = '<p class="ia-detect-msg error">El archivo tiene que ser una imagen.</p>';
        return;
    }

    // La foto también va a la galería, así no hay que subirla dos veces.
    addPhotos([file]);

    setButtonLoading(btn, true, 'Analizando...');
    result.innerHTML = '<p class="ia-detect-msg"><span class="ia-detect-spinner"></span> La IA está mirando la foto...</p>';

    try {
        const formData = new FormData();
        formData.append('imagen', await reducirImagen(file), 'foto.jpg');
        const det = await apiCall('/ia/detectar-vehiculo', { method: 'POST', body: formData });
        renderDeteccion(det);
    } catch (err) {
        result.innerHTML = `<p class="ia-detect-msg error">${escapeHtml(err.message)}</p>`;
    } finally {
        setButtonLoading(btn, false);
    }
}

function rangoAnios(det) {
    if (!det.anioDesde) return null;
    return det.anioDesde === det.anioHasta ? String(det.anioDesde) : `${det.anioDesde}–${det.anioHasta}`;
}

function renderDeteccion(det) {
    const result = document.getElementById('iaDetectResult');

    if (!det || !det.esVehiculo) {
        result.innerHTML = `<p class="ia-detect-msg error">
            ${escapeHtml(det?.comentario || 'No se reconoce un auto en la foto.')} Probá con otra foto donde se vea el auto completo.
        </p>`;
        return;
    }

    const pct = Math.round((det.confianza || 0) * 100);
    const datos = [
        ['Marca', det.marca],
        ['Modelo', det.modelo],
        ['Años', rangoAnios(det)],
        ['Carrocería', det.carroceria],
        ['Color', det.color],
    ].filter(([, v]) => v);

    result.innerHTML = `
        <div class="ia-detect-card">
            <dl class="ia-detect-datos">
                ${datos.map(([k, v]) => `<div><dt>${k}</dt><dd>${escapeHtml(v)}</dd></div>`).join('')}
                <div><dt>Confianza</dt><dd>${pct}%</dd></div>
            </dl>
            ${det.comentario ? `<p class="ia-detect-comment">${escapeHtml(det.comentario)}</p>` : ''}
            ${pct < 50 ? '<p class="ia-detect-msg warn">La IA no está muy segura: revisá los datos antes de publicar.</p>' : ''}
            <div class="ia-detect-actions">
                <button type="button" class="btn btn-primary btn-sm" id="iaApplyBtn">Usar estos datos</button>
                <button type="button" class="btn btn-ghost btn-sm" id="iaDismissBtn">Descartar</button>
            </div>
        </div>`;

    document.getElementById('iaApplyBtn').addEventListener('click', () => aplicarDeteccion(det));
    document.getElementById('iaDismissBtn').addEventListener('click', () => { result.innerHTML = ''; });
}

function aplicarDeteccion(det) {
    const completar = (id, valor) => {
        if (valor == null || valor === '') return;
        const el = document.getElementById(id);
        el.value = valor;
        el.classList.add('is-autofilled');
        setTimeout(() => el.classList.remove('is-autofilled'), 2500);
    };
    completar('marca', det.marca);
    completar('modelo', det.modelo);

    const anio = document.getElementById('anio');
    if (det.anioDesde && det.anioDesde === det.anioHasta) {
        completar('anio', det.anioDesde);
    } else if (det.anioDesde) {
        // Con un rango no adivinamos: sugerimos y dejamos que el vendedor elija.
        anio.placeholder = `Entre ${det.anioDesde} y ${det.anioHasta}`;
    }

    document.getElementById('iaDetectResult').innerHTML = `
        <p class="ia-detect-msg ok">✓ Datos completados. ${det.anioDesde && det.anioDesde !== det.anioHasta
            ? `Indicá el año exacto (la IA estima entre ${det.anioDesde} y ${det.anioHasta}).`
            : 'Revisalos y completá el resto del formulario.'}</p>`;
    (anio.value ? document.getElementById('kilometraje') : anio).focus();
}


/* =========================================================
   Submit del formulario
   ========================================================= */

async function handlePublish(e) {
    e.preventDefault();
    const btn = document.getElementById('submitBtn');
    clearAlert('message');

    const datos = {
        marca: document.getElementById('marca').value.trim(),
        modelo: document.getElementById('modelo').value.trim(),
        anio: Number(document.getElementById('anio').value),
        kilometraje: Number(document.getElementById('kilometraje').value),
        tipoCombustible: document.getElementById('combustible').value.trim(),
        transmision: document.getElementById('transmision').value.trim(),
        precio: Number(document.getElementById('precio').value),
        ubicacion: document.getElementById('ubicacion').value.trim(),
        descripcion: document.getElementById('descripcion').value.trim(),
    };

    // Extra #16: subasta con fecha de cierre.
    const modalidad = document.querySelector('input[name="modalidad"]:checked')?.value || 'venta';
    if (modalidad === 'subasta') {
        const valor = document.getElementById('subastaCierre').value;
        const cierre = valor ? new Date(valor) : null;
        const error = Subasta.errorCierre(cierre);
        if (error) {
            showAlert('message', error, 'error');
            return;
        }
        datos.modalidad = 'subasta';
        datos.subastaCierre = cierre.toISOString();
    }

    // Validaciones mínimas
    const requeridos = ['marca', 'modelo', 'tipoCombustible', 'transmision', 'ubicacion'];
    for (const c of requeridos) {
        if (!datos[c]) {
            showAlert('message', `El campo "${c}" es obligatorio.`, 'error');
            return;
        }
    }
    if (!Number.isInteger(datos.anio) || datos.anio < 1900) {
        showAlert('message', 'Ingresá un año válido.', 'error');
        return;
    }
    if (!Number.isFinite(datos.precio) || datos.precio < 0) {
        showAlert('message', 'Ingresá un precio válido mayor o igual a 0.', 'error');
        return;
    }
    if (!Number.isFinite(datos.kilometraje) || datos.kilometraje < 0) {
        showAlert('message', 'Ingresá un kilometraje válido mayor o igual a 0.', 'error');
        return;
    }

    setButtonLoading(btn, true, 'Publicando...');

    try {
        // 1. Crear el vehículo
        // Si en un intento anterior el auto se creó pero fallaron las fotos,
        // no se crea otro aviso: solo se reintentan las fotos.
        if (!vehiculoCreado) {
            const nuevo = await apiCall('/vehiculos', {
                method: 'POST',
                body: JSON.stringify(datos),
            });
            vehiculoCreado = nuevo.idVehiculo;
        }
        const idVehiculo = vehiculoCreado;

        // 2. Subir las fotos del usuario, EN EL ORDEN ELEGIDO.
        if (selectedPhotos.length > 0 && idVehiculo) {
            const formData = new FormData();
            selectedPhotos.forEach((p) => formData.append('imagenes', p.file));
            try {
                await apiCall(`/vehiculos/${idVehiculo}/imagenes`, {
                    method: 'POST',
                    body: formData,
                });
            } catch (err) {
                // setButtonLoading(btn, false) restaura este texto en el finally.
                btn.dataset.originalText = 'Reintentar subir las fotos';
                showAlert('message',
                    `El auto ya quedó publicado, pero las fotos no se subieron: ${err.message} ` +
                    'Tocá "Reintentar subir las fotos" (no se crea otro aviso) o agregalas después desde Mis publicaciones.',
                    'error');
                return;
            }
        }
        vehiculoCreado = null;

        // 3. Disparar valoración técnica (endpoint interno)
        if (idVehiculo) {
            // Disparamos en segundo plano sin "await" para no bloquear 
            // la redirección si la IA tarda mucho en responder.
            apiCall(`/ia/analizar/${idVehiculo}`, { method: 'POST' }).catch(() => {});
        }

        showAlert('message', '¡Vehículo publicado correctamente! Redirigiendo al catálogo...', 'success');
        document.getElementById('publishForm').reset();
        clearPhotos(); // libera blobs y resetea la grilla
        setTimeout(() => window.location.href = 'cars.html', 1400);
    } catch (err) {
        console.error('Error publicando:', err);
        showAlert('message', 'No se pudo publicar: ' + err.message, 'error');
    } finally {
        setButtonLoading(btn, false);
    }
}


/* =========================================================
   Extra #16 — Modalidad de venta: precio fijo o subasta.
   ========================================================= */
const Subasta = {
    HORA_MS: 60 * 60 * 1000,
    MAX_MS: 30 * 24 * 60 * 60 * 1000,

    /** Mismo criterio que el backend: entre 1 hora y 30 días. */
    errorCierre(cierre) {
        if (!cierre || Number.isNaN(cierre.getTime())) return 'Elegí la fecha y hora de cierre de la subasta.';
        const dif = cierre.getTime() - Date.now();
        if (dif < this.HORA_MS) return 'La subasta tiene que durar al menos 1 hora.';
        if (dif > this.MAX_MS) return 'La subasta puede durar como máximo 30 días.';
        return null;
    },

    /** Date → valor para <input type="datetime-local"> en hora local. */
    aInputLocal(fecha) {
        const d = new Date(fecha.getTime() - fecha.getTimezoneOffset() * 60000);
        return d.toISOString().slice(0, 16);
    },
};

document.addEventListener('DOMContentLoaded', () => {
    const opciones = document.querySelectorAll('input[name="modalidad"]');
    const grupo = document.getElementById('cierreGroup');
    const input = document.getElementById('subastaCierre');
    const label = document.getElementById('precioLabel');
    if (!opciones.length || !grupo || !input) return;

    // Por defecto: en 7 días a las 20:00.
    const sugerido = new Date();
    sugerido.setDate(sugerido.getDate() + 7);
    sugerido.setHours(20, 0, 0, 0);
    input.value = Subasta.aInputLocal(sugerido);
    input.min = Subasta.aInputLocal(new Date(Date.now() + Subasta.HORA_MS + 60000));
    input.max = Subasta.aInputLocal(new Date(Date.now() + Subasta.MAX_MS - 60000));

    const actualizar = () => {
        const esSubasta = document.querySelector('input[name="modalidad"]:checked')?.value === 'subasta';
        grupo.classList.toggle('hidden', !esSubasta);
        input.required = esSubasta;
        if (label) label.textContent = esSubasta ? 'Precio base (USD)' : 'Precio (USD)';
    };
    opciones.forEach((o) => o.addEventListener('change', actualizar));
    actualizar();
});
