const http = require('node:http');

const PAGE = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <title>Página de prueba</title>
  <link rel="stylesheet" href="/styles/main.css">
  <style>.inline-banner { color: rgb(10, 20, 30); background: url("/img/bg.png"); }</style>
  <script>window.__secret = true;</script>
</head>
<body>
  <div class="modal-backdrop" style="position:fixed;inset:0;background:rgba(0,0,0,.5)"><div role="dialog" aria-modal="true">Oferta</div></div>
  <header class="site-header"><h1>Hola mundo</h1><a href="/otra" onclick="alert(1)">Ir</a></header>
  <section class="hero"><p class="lead">Texto principal</p><img data-src="/img/photo.png" alt="Foto"></section>
  <div class="inline-banner">Banner</div>
  <svg width="24" height="24" aria-label="estrella"><circle cx="12" cy="12" r="10"></circle></svg>
  <script>document.querySelector('.lead').textContent = 'Texto cambiado por JS'; document.querySelector('img').src = '/img/photo.png';</script>
</body>
</html>`;

const CSS = `.hero { padding: 40px; background-image: url(../img/hero.png); }
.lead { font-size: 28px; color: rgb(200, 0, 0); }
.site-header h1 { color: rgb(205, 0, 3); }`;

const PNG_1PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64');

function startFixtureServer() {
  const server = http.createServer((request, response) => {
    if (request.url === '/') {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end(PAGE);
    } else if (request.url === '/styles/main.css') {
      response.writeHead(200, { 'Content-Type': 'text/css' });
      response.end(CSS);
    } else if (request.url.startsWith('/img/')) {
      response.writeHead(200, { 'Content-Type': 'image/png' });
      response.end(PNG_1PX);
    } else {
      response.writeHead(404);
      response.end();
    }
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ url: `http://127.0.0.1:${port}/`, close: () => new Promise((done) => server.close(done)) });
    });
  });
}

module.exports = { startFixtureServer };
