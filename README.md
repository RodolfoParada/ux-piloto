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

## Qué hace

- **Captura de página completa** con scroll automático para cargar contenido diferido, con escritorio (1440 px), tablet (768 px) o móvil (390 px).
- **Quitar ventanas emergentes**: elimina popups, modales y superposiciones que tapan la página (opción activada por defecto).
- **Selección de elementos** en la vista previa: pasa el ratón y haz clic en cualquier bloque para copiarlo solo a él.
- **Inspector**: tamaño, tipografía, colores, espaciados y CSS del elemento, con ajustes rápidos de color y tamaño de letra que se previsualizan al instante.
- **Edición de texto** en la vista previa, para ajustar el contenido antes de copiarlo.
- **Exportación**: copiar o descargar como HTML (con estilos calculados en línea en el caso de los elementos), como Markdown, copiar el CSS del elemento, y descargar un ZIP con el HTML y todas sus imágenes.
- **Recursos**: lista de imágenes y iconos SVG, con búsqueda, copia de URL y descarga individual.
- **Colecciones**: guarda capturas o elementos con nombre y nota en el navegador para reutilizarlos.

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
