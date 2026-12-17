const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { capturePage, CaptureError } = require('./capture');
const { parseTargetUrl, UrlError } = require('./url-guard');
const { fetchAsset, extensionFor, fileNameFromUrl } = require('./assets');
const { createZip } = require('./zip');
const { HttpError, readJsonBody, sendJson } = require('./http-helpers');
const { createRateLimiter } = require('./rate-limit');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const SHARED_DIR = path.join(__dirname, '..', 'shared');
const MAX_CONCURRENT_CAPTURES = 2;
const MAX_ZIP_ASSETS = 60;
const MAX_HTML_BYTES = 5 * 1024 * 1024;
const EXTRA_FILE_NAME = /^[a-z0-9_-]+\.(md|css|txt|json)$/i;
const MAX_EXTRA_FILES = 5;
const MAX_EXTRA_FILE_BYTES = 512 * 1024;
const USER_AGENT = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

const ONE_HOUR_MS = 60 * 60 * 1000;

function parseList(value) {
  return String(value || '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function clientIp(request) {
  if (process.env.TRUST_PROXY === '1') {
    const forwarded = String(request.headers['x-forwarded-for'] || '').split(',')[0].trim();
    if (forwarded) return forwarded;
  }
  return request.socket.remoteAddress;
}

function applyCors(request, response, allowedOrigins) {
  const origin = request.headers.origin;
  if (!origin || !allowedOrigins.includes(origin)) return;
  response.setHeader('Access-Control-Allow-Origin', origin);
  response.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  response.setHeader('Vary', 'Origin');
}

function createUxCaptureServer({
  allowPrivate = process.env.ALLOW_PRIVATE_HOSTS === '1',
  allowedOrigins = parseList(process.env.ALLOWED_ORIGINS),
  captureLimitPerHour = Number(process.env.CAPTURE_LIMIT_PER_HOUR) || 30,
} = {}) {
  let activeCaptures = 0;
  const limiter = createRateLimiter({ limit: captureLimitPerHour, windowMs: ONE_HOUR_MS });

  function enforceRateLimit(request) {
    if (!limiter.consume(clientIp(request))) {
      throw new HttpError(429, 'Has alcanzado el límite de capturas por hora. Inténtalo más tarde.');
    }
  }

  function serveStatic(request, response, pathname) {
    const isShared = pathname.startsWith('/shared/');
    const root = isShared ? SHARED_DIR : PUBLIC_DIR;
    const relative = pathname === '/' ? 'index.html' : pathname.replace(isShared ? '/shared/' : '/', '');
    const filePath = path.normalize(path.join(root, relative));
    if (!filePath.startsWith(root) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      sendJson(response, 404, { error: 'Recurso no encontrado.' });
      return;
    }
    response.writeHead(200, {
      'Content-Type': MIME_TYPES[path.extname(filePath)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    fs.createReadStream(filePath).pipe(response);
  }

  async function handleCapture(request, response) {
    enforceRateLimit(request);
    const body = await readJsonBody(request);
    const url = parseTargetUrl(body.url, { allowPrivate });
    if (activeCaptures >= MAX_CONCURRENT_CAPTURES) {
      throw new HttpError(429, 'Hay demasiadas capturas en curso. Inténtalo de nuevo en unos segundos.');
    }
    activeCaptures += 1;
    try {
      const capture = await capturePage(url.href, { viewport: body.viewport, removeOverlays: body.removeOverlays !== false });
      sendJson(response, 200, capture);
    } finally {
      activeCaptures -= 1;
    }
  }

  async function handleAsset(request, response, requestUrl) {
    const asset = await fetchAsset(requestUrl.searchParams.get('url'), { userAgent: USER_AGENT, allowPrivate });
    const extension = extensionFor(asset);
    response.writeHead(200, {
      'Content-Type': asset.contentType || 'application/octet-stream',
      'Content-Length': asset.buffer.length,
      'Content-Disposition': `attachment; filename="${fileNameFromUrl(asset.url, extension)}"`,
    });
    response.end(asset.buffer);
  }

  async function handleExportZip(request, response) {
    enforceRateLimit(request);
    const body = await readJsonBody(request);
    if (typeof body.html !== 'string' || body.html.length === 0) {
      throw new HttpError(400, 'Falta el HTML que se quiere exportar.');
    }
    if (Buffer.byteLength(body.html) > MAX_HTML_BYTES) {
      throw new HttpError(413, 'El HTML supera el tamaño máximo permitido.');
    }

    const urls = [...new Set(Array.isArray(body.assets) ? body.assets : [])].slice(0, MAX_ZIP_ASSETS);
    let html = body.html;
    const entries = [];
    let index = 0;

    for (const rawUrl of urls) {
      try {
        const asset = await fetchAsset(rawUrl, { userAgent: USER_AGENT, allowPrivate });
        index += 1;
        const name = `assets/${String(index).padStart(3, '0')}-${fileNameFromUrl(asset.url, extensionFor(asset))}`;
        entries.push({ name, data: asset.buffer });
        const escaped = String(rawUrl).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
        html = html.split(rawUrl).join(name).split(escaped).join(name);
      } catch {
        continue;
      }
    }

    const extraEntries = (Array.isArray(body.extraFiles) ? body.extraFiles : [])
      .filter((file) => EXTRA_FILE_NAME.test(file?.name) && typeof file.content === 'string' && file.content.length <= MAX_EXTRA_FILE_BYTES)
      .slice(0, MAX_EXTRA_FILES)
      .map((file) => ({ name: file.name, data: file.content }));
    const archive = createZip([
      { name: 'index.html', data: `<!DOCTYPE html>\n${html.replace(/^<!DOCTYPE html>\s*/i, '')}` },
      ...extraEntries,
      ...entries,
    ]);
    const fileName = String(body.name || 'captura').replace(/[^a-z0-9_-]+/gi, '-').slice(0, 60) || 'captura';
    response.writeHead(200, {
      'Content-Type': 'application/zip',
      'Content-Length': archive.length,
      'Content-Disposition': `attachment; filename="${fileName}.zip"`,
    });
    response.end(archive);
  }

  const routes = {
    'POST /api/capture': handleCapture,
    'POST /api/export-zip': handleExportZip,
  };

  return http.createServer(async (request, response) => {
    const requestUrl = new URL(request.url, 'http://localhost');
    const route = `${request.method} ${requestUrl.pathname}`;
    applyCors(request, response, allowedOrigins);

    try {
      if (request.method === 'OPTIONS') {
        response.writeHead(204);
        response.end();
      } else if (request.method === 'GET' && requestUrl.pathname === '/api/asset') {
        await handleAsset(request, response, requestUrl);
      } else if (routes[route]) {
        await routes[route](request, response, requestUrl);
      } else if (request.method === 'GET') {
        serveStatic(request, response, requestUrl.pathname);
      } else {
        sendJson(response, 405, { error: 'Método no permitido.' });
      }
    } catch (error) {
      if (error instanceof UrlError) {
        sendJson(response, 400, { error: error.message });
      } else if (error instanceof HttpError) {
        sendJson(response, error.status, { error: error.message });
      } else if (error instanceof CaptureError) {
        sendJson(response, 422, { error: error.message });
      } else {
        console.error(error);
        if (!response.headersSent) {
          sendJson(response, 500, { error: 'No se pudo completar la operación. Revisa la consola del servidor.' });
        }
      }
    }
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || '127.0.0.1';
  createUxCaptureServer().listen(port, host, () => {
    console.log(`UX Capture disponible en http://${host}:${port}`);
  });
}

module.exports = { createUxCaptureServer };
