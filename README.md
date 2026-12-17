# UX Capture

Copia la interfaz de cualquier web (página completa o un bloque concreto) como HTML, Markdown, CSS, imágenes e iconos SVG, lista para pegarla en tu agente de programación. Es una aplicación web local: no necesitas instalar ninguna extensión.

## Requisitos

- Node.js 18 o superior.
- Google Chrome o Chromium instalado en el equipo. Si no está en una ruta estándar, define `CHROME_PATH`.

## Puesta en marcha

```bash
npm install
npm start
```

Abre http://127.0.0.1:3000 en el navegador.

Variables de entorno opcionales:

| Variable | Por defecto | Descripción |
| --- | --- | --- |
| `PORT` | `3000` | Puerto del servidor. |
| `HOST` | `127.0.0.1` | Interfaz de escucha. Cámbiala solo si entiendes los riesgos. |
| `CHROME_PATH` | autodetección | Ruta al ejecutable de Chrome. |
| `ALLOW_PRIVATE_HOSTS` | `0` | Pon `1` para permitir capturar `localhost` o redes privadas. |

## Despliegue gratuito: GitHub Pages + Hugging Face Spaces

Hugging Face Spaces (SDK Docker, hardware "CPU basic") es gratuito y tiene 2 vCPU y 16 GB de RAM, suficientes para webs pesadas. El plan gratuito de Render (0,1 CPU, 512 MB) no lo es.

1. Crea una cuenta en huggingface.co y un Space nuevo con SDK **Docker** y hardware **CPU basic**.
2. Sube el contenido del repositorio al Space, con `ALLOWED_ORIGINS=https://rodolfoparada.github.io` en *Settings → Variables*.
3. Genera la interfaz apuntando al Space y sube `docs/` a GitHub:

```bash
npm run build:pages -- https://TU-USUARIO-TU-SPACE.hf.space
```

El Dockerfile usa el puerto 7860 por defecto, que es el que espera Spaces.

## Despliegue: GitHub Pages + servidor propio

GitHub Pages solo sirve archivos estáticos, así que se separan dos piezas:

1. **Interfaz** → GitHub Pages (carpeta `docs/`, generada con `npm run build:pages`).
2. **Servidor de captura** → cualquier hosting que ejecute contenedores Docker (el `Dockerfile` incluido instala Chromium).

Pasos:

```bash
# 1. Despliega el servidor (ejemplo) y anota su URL pública, por ejemplo https://ux-capture.tu-hosting.example
#    En su configuración define ALLOWED_ORIGINS=https://rodolfoparada.github.io

# 2. Genera la interfaz apuntando a ese servidor
npm run build:pages -- https://ux-capture.tu-hosting.example

# 3. Sube docs/ al repositorio y en GitHub: Settings → Pages → Source: "Deploy from a branch",
#    rama main, carpeta /docs.
```

Variables adicionales del servidor público:

| Variable | Descripción |
| --- | --- |
| `ALLOWED_ORIGINS` | Orígenes del navegador permitidos (separados por comas). Obligatorio para Pages. |
| `CAPTURE_LIMIT_PER_HOUR` | Capturas por IP y hora (por defecto 30). |
| `TRUST_PROXY` | Pon `1` si el servidor está detrás de un proxy, para leer la IP real de `X-Forwarded-For`. |
| `CHROME_NO_SANDBOX` | Ya viene a `1` en el Dockerfile (necesario dentro de contenedores). |

> Un servidor de captura abierto a Internet puede usarse para hacer peticiones a otras webs. Por eso hay límite de capturas por IP; además, `ALLOWED_ORIGINS` impide que otras webs usen tu servidor desde el navegador. No sustituye a autenticación si lo necesitas más restringido.

## Qué hace

- **Captura de página completa** con scroll automático para cargar contenido diferido, con escritorio (1440 px), tablet (768 px) o móvil (390 px).
- **Quitar ventanas emergentes**: elimina popups, modales y superposiciones que tapan la página (opción activada por defecto).
- **Selección de elementos** en la vista previa: pasa el ratón y haz clic en cualquier bloque para copiarlo solo a él.
- **Inspector**: tamaño, tipografía, colores, espaciados y CSS del elemento, con ajustes rápidos de color y tamaño de letra que se previsualizan al instante.
- **Edición de texto** en la vista previa, para ajustar el contenido antes de copiarlo.
- **Exportación**: copiar o descargar como HTML (con estilos calculados en línea en el caso de los elementos), como Markdown, copiar el CSS del elemento, y descargar un ZIP con el HTML y todas sus imágenes.
- **Recursos**: lista de imágenes y iconos SVG, con búsqueda, copia de URL y descarga individual.
- **Colecciones**: guarda capturas o elementos con nombre y nota en el navegador para reutilizarlos.
- **Sistema de diseño**: extrae la paleta, tipografías, tamaños de letra y radios de la captura, y permite guardarlos como sistema reutilizable.
- **Comprobación de coherencia**: detecta colores casi iguales, demasiadas tipografías o tamaños de letra, y radios distintos. Cada incidencia tiene un botón «Ver» que señala el elemento en la vista previa.
- **Unificar componentes**: al seleccionar un elemento con clases, busca sus instancias repetidas en la página y muestra qué propiedades varían entre ellas. Se puede guardar como componente.
- **Paquete para agente**: el ZIP incluye `brief.md` (paleta, tipografías, incoherencias e instrucciones) y `tokens.css` con variables CSS.

## Cómo funciona

1. El servidor abre la web en Chrome sin interfaz gráfica (Puppeteer), espera a que termine de cargar y hace scroll para activar el contenido diferido.
2. Se serializa el DOM ya renderizado: se eliminan scripts y atributos `on*`, se descargan las hojas de estilo y se insertan en el HTML, y todas las URLs se convierten en absolutas.
3. La interfaz (HTML, CSS y JavaScript nativos, sin frameworks) muestra el resultado en un iframe sin scripts y permite seleccionar, inspeccionar y exportar.

## Estructura

```
server/   Captura con Chrome, inlining de CSS, ZIP, API HTTP
shared/   Utilidad de URLs de CSS usada por servidor y navegador
public/   Interfaz (index.html, css/, js/ en módulos ES)
test/     Pruebas unitarias, de integración y end-to-end
```

## Pruebas

```bash
npm test
```

Las pruebas de captura y de interfaz necesitan Chrome; se omiten si no lo encuentran.

## Limitaciones conocidas

- Las webs protegidas por login, por un muro de cookies bloqueante o por sistemas anti-bot (por ejemplo, Cloudflare) pueden no capturarse bien.
- Una captura tarda entre 10 y 40 segundos según la web.
- El Markdown es una aproximación del contenido textual; el HTML es la salida fiel.
- La protección contra direcciones privadas valida el nombre o la IP de la URL inicial. Si expones el servidor a Internet, añade autenticación y limitación de peticiones, porque una redirección podría apuntar a una red interna.
