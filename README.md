# CATO Group — Frontend

Sitio web público de **CATO Group — Agencia Multimarca**: plataforma de compra y venta de vehículos usados y 0 km.

> Trabajo Práctico de Ingeniería Web II — UNDEF, 2026.

**Sitio publicado:** https://cato-group.netlify.app · **API:** https://cato-group.onrender.com · **Backend:** https://github.com/Eltomis22/backend-autos-proyecto

La documentación completa del sistema (arquitectura, modelo de datos, endpoints, integración con IA, tabla de los 20 extras y guion de la demo) está en el [repositorio del backend](https://github.com/Eltomis22/backend-autos-proyecto#documentación).

---

## ¿Qué hace?

Consume la API del backend y ofrece:

- Catálogo con filtros (marca, modelo, año, precio, km, ubicación).
- Ficha del vehículo con fotos, datos, vendedor, **valoración automática**, formulario de consulta, simulador de financiación, costos asociados e historial de precios.
- Comparador de varios autos lado a lado.
- Registro/login con tres roles:
  - **Comprador**: guardar vehículos en favoritos, contactar vendedor, historial de consultas.
  - **Vendedor**: publicar, editar, eliminar autos y responder consultas recibidas.
  - **Asesor**: analizar el mercado y publicar recomendaciones.
- Gestión del perfil (nombre, contraseña).
- Notificaciones: campanita en el navbar con avisos de consultas, respuestas y bajas de precio de favoritos.
- Historial de búsquedas: el catálogo recuerda las últimas búsquedas del usuario y permite repetirlas con un click.
- Venta y calificaciones: el vendedor marca un auto como vendido eligiendo al comprador entre quienes le consultaron; ese comprador califica al vendedor con 1 a 5 estrellas y un comentario, y el promedio se ve en la ficha de cada auto.
- Ranking de vendedores: página "Mejores vendedores" (también enlazada en el inicio y el pie de página) y perfil público de cada vendedor con su promedio, distribución de estrellas, comentarios y autos publicados. Se llega desde la tarjeta del vendedor en la ficha de cada auto.
- Subastas: al publicar, el vendedor elige precio fijo o subasta con fecha de cierre. Los compradores ofertan desde la ficha (con cuenta regresiva, botones de oferta rápida e historial que se actualiza solo) y siguen sus ofertas en la página "Subastas". Al cerrar, la mejor oferta queda como venta y el ganador puede escribirle al vendedor y calificarlo.
- Rol asesor: se elige al registrarse. Tiene un panel de mercado (precios por modelo, ventas, demanda según las búsquedas, oportunidades y modelos buscados sin oferta) desde donde publica recomendaciones. Las recomendaciones se ven en "Consejos del asesor", en el inicio y en la ficha de los autos a los que aplican.
- Dashboard del vendedor (Estadísticas): visitas por día, consultas, favoritos, tasa de consulta y rendimiento de cada publicación.
- Recomendados para vos: en el inicio, autos sugeridos según búsquedas, favoritos y consultas, cada uno con el motivo.
- Lo más buscado: ranking de marcas y modelos en el inicio y atajos en el catálogo. El catálogo acepta filtros por URL (`cars.html?marca=Fiat&modelo=Cronos`, `?q=4x4`).
- Además: vista mapa del catálogo (Leaflet + OpenStreetMap), chat de consultas que se actualiza en vivo, autocompletar marca y modelo con IA al publicar, reportes de publicaciones y aviso de fotos repetidas.

---

## Páginas

| Página | Quién | Qué tiene |
|---|---|---|
| `index.html` | Todos | Últimas publicaciones, recomendados, lo más buscado, mejores vendedores y consejos del asesor |
| `cars.html` | Todos | Catálogo con filtros, historial de búsquedas y vista mapa |
| `car-detail.html` | Todos | Ficha: fotos, valoración con IA, costos, financiación, historial de precios, subasta, calificación, consejos del asesor y consulta |
| `compare.html` | Todos | Comparador lado a lado |
| `subastas.html` | Todos | Subastas activas y, para compradores, "Mis ofertas" |
| `vendedores.html` / `vendedor.html` | Todos | Ranking de vendedores y perfil público de cada uno |
| `consejos.html` | Todos | Recomendaciones de los asesores |
| `login.html` / `register.html` | Visitantes | Ingreso y registro con los tres roles |
| `mis-favoritos.html` / `mis-consultas.html` | Comprador | Favoritos y consultas enviadas |
| `publish.html` / `mis-publicaciones.html` | Vendedor | Publicar (precio fijo o subasta), editar, marcar vendido |
| `consultas.html` / `dashboard.html` | Vendedor | Consultas recibidas y estadísticas |
| `asesor.html` | Asesor | Panel de mercado y gestión de recomendaciones |
| `mi-cuenta.html` | Con sesión | Perfil y cambio de contraseña |

---

## Stack

- HTML5 + CSS3 + JavaScript **vanilla** (ES2020+)
- Sin framework, sin build step, sin bundler
- Fetch API + `localStorage` para el JWT
- Tipografía Inter (Google Fonts)
- Deploy estático en **Render**

---

## Estructura

```
frontend-autos/
├── index.html              Landing (única página en la raíz)
├── README.md
├── netlify.toml            Configuración del deploy en Netlify
├── .gitignore
└── src/
    ├── assets/             logo.svg
    ├── css/
    │   ├── styles.css              Punto de entrada (@imports)
    │   ├── base/                   reset, variables, typography, utilities, responsive
    │   ├── layout/                 navbar, container, section, auth-layout, footer
    │   ├── components/             buttons, surface, cards, forms, alerts, states, modal, password-toggle, thread, favorito
    │   └── pages/                  home, cars, car-detail, compare, consultas, mis-publicaciones, mi-cuenta,
    │                               publish, dashboard, vendedores, subastas, asesor
    ├── js/
    │   ├── app.js                  Helpers compartidos (apiCall, Auth, route, renderNavbar)
    │   ├── components.js           Renderizado de componentes reutilizables de la UI (cards, states)
    │   ├── layout.js               Inyección dinámica de header y footer
    │   ├── consultas-thread.js     Render del hilo y chat en vivo (consultas y mis-consultas)
    │   ├── cars-map.js             Vista mapa del catálogo (Leaflet)
    │   └── <página>.js             Lógica específica de cada HTML (ver la tabla de Páginas)
    └── views/                      Resto de los HTML (ver la tabla de Páginas) y partials/ (header, footer)
```

`index.html` vive en la raíz porque es la URL de entrada del sitio; el resto de las vistas está en `src/views/`.

### Cómo se referencian los recursos

**Desde `index.html`** (raíz), paths con prefijo `src/`:

```html
<link rel="stylesheet" href="src/css/styles.css">
<script src="src/js/app.js"></script>
<a href="src/views/cars.html">Catálogo</a>
```

**Desde `src/views/*.html`**, subir un nivel y bajar:

```html
<link rel="stylesheet" href="../css/styles.css">
<script src="../js/app.js"></script>
<a href="../../index.html">Inicio</a>    <!-- volver a la raíz -->
<a href="cars.html">Catálogo</a>          <!-- hermano -->
```

### Helper `route(name)`

Como `app.js` corre desde dos ubicaciones distintas (`index.html` en la raíz y HTMLs en `src/views/`), expone un helper que genera la ruta correcta según dónde esté la página actual. Lo usan `renderNavbar()` y el redirect de logout:

```javascript
route('index')   // 'index.html' desde raíz, '../../index.html' desde views/
route('cars')    // 'src/views/cars.html' desde raíz, 'cars.html' desde views/
```

---

## Conexión con el backend

Todo pasa por `apiCall()` en `app.js`, que:

1. Detecta el backend automáticamente: `localhost` usa `http://localhost:3000`; en producción usa la constante `PROD_API_BASE` (arriba en `app.js`). Se puede forzar con `window.__API_BASE__`.
2. Agrega el header `Authorization: Bearer <token>` si hay sesión.
3. Maneja `FormData` dejando que el navegador arme el `Content-Type`.
4. Lanza `Error` con el mensaje del backend cuando la respuesta no es OK.

El token JWT se guarda en `localStorage` con el objeto `Auth` (`Auth.isLoggedIn()`, `Auth.getRol()`, `Auth.clear()`, etc.).

---

## Sesión vencida y reintentos

- **Sesión vencida:** la sesión dura 7 días. Si un pedido responde 401 con una sesión iniciada, `apiCall()` (en `app.js`) borra la sesión y lleva al login con el aviso "Tu sesión venció". Después de entrar, vuelve a la página donde estabas (solo si es una ruta del mismo sitio). No aplica a `/auth/*`, donde un 401 significa contraseña incorrecta.
- **Publicar con falla en las fotos:** si el auto se creó pero falló la subida de fotos, el botón pasa a "Reintentar subir las fotos" y el reintento sube solo las fotos, sin crear otro aviso.

## Valoración automática del vehículo

La ficha del auto (`car-detail.html`) incluye un panel con: **estado general**, **observaciones**, **rango de precio de mercado** y si el precio publicado está dentro, arriba o abajo de ese rango. Lo genera el backend con Gemini (ver la documentación de IA del backend).

En `car-detail.js`, la valoración **no frena la ficha**: primero se muestra todo lo demás con un panel "Analizando las fotos con IA…", y `cargarValoracion()` lo reemplaza cuando llega la respuesta (Gemini puede tardar varios segundos la primera vez). Si la respuesta es de respaldo (`fuente: "heuristica"`), el panel lo avisa. El vendedor dueño del auto ve además el botón "🔄 Volver a analizar".
---

## Navbar por rol

`renderNavbar()` en `app.js` detecta sesión y rol, y cambia los links:

- **No logueado**: Inicio · Buscar autos · Subastas · Iniciar sesión · Registrarme
- **Comprador**: Inicio · Buscar autos · Subastas · Mis favoritos · Mis consultas · 🔔 · Mi cuenta · Cerrar sesión
- **Vendedor**: Inicio · Buscar autos · Publicar auto · Mis publicaciones · Consultas · Estadísticas · 🔔 · Mi cuenta · Cerrar sesión
- **Asesor**: Inicio · Buscar autos · Panel del asesor · Consejos · 🔔 · Mi cuenta · Cerrar sesión

Si los enlaces no entran en una sola línea, el menú pasa a modo compacto (`ajustarNavbar()`). Mejores vendedores, Subastas y Consejos también están en el pie de página.

Las páginas protegidas redirigen a `login.html` si `Auth.isLoggedIn()` es `false`.

---

## Correr localmente

Es estático, basta con un servidor cualquiera:

```bash
cd frontend-autos
python -m http.server 5500
# o
npx serve .
```

Queda en `http://localhost:5500`. `app.js` detecta el hostname y apunta al backend local, así que antes de abrirlo asegurate de que el backend esté corriendo en `http://localhost:3000`.

---

## Deploy

Desplegado en **Netlify** (https://cato-group.netlify.app), conectado al repositorio: cada push a `main` se publica solo. La configuración está en [`netlify.toml`](netlify.toml):

| Parámetro | Valor |
|---|---|
| Publish directory | `.` (la raíz del repo) |
| Build command | (vacío: no hay bundler) |
| Encabezados | `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy` |

Funciona igual en **Vercel** o **GitHub Pages** sin cambios. Si cambia el dominio del frontend, actualizar `CORS_ORIGIN` en el backend. Si cambia el backend, actualizar `PROD_API_BASE` en `src/js/app.js`.

---

## Diseño

Tema claro con acentos navy. La paleta vive en `src/css/base/variables.css` — cambiar los custom properties ahí actualiza todo el sitio.

Tipografía Inter (400–800). Layout responsive con CSS Grid y Flexbox puros, sin framework.
