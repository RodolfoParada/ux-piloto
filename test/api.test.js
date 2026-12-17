const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createUxCaptureServer } = require('../server/index');
const { startFixtureServer } = require('./fixtures-server');
const { findChromeExecutable } = require('../server/chrome-path');

let chromeAvailable = true;
try {
  findChromeExecutable();
} catch {
  chromeAvailable = false;
}

async function withServer(run) {
  const fixture = await startFixtureServer();
  const server = createUxCaptureServer({ allowPrivate: true });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await run({ base, fixtureUrl: fixture.url });
  } finally {
    await fixture.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

test('la API rechaza URLs no válidas y peticiones sin JSON', async () => {
  await withServer(async ({ base }) => {
    const invalid = await fetch(`${base}/api/capture`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'file:///etc/passwd' }),
    });
    assert.equal(invalid.status, 400);

    const broken = await fetch(`${base}/api/capture`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{nope' });
    assert.equal(broken.status, 400);

    const missingAsset = await fetch(`${base}/api/asset`);
    assert.equal(missingAsset.status, 400);
  });
});

test('sirve la interfaz y bloquea rutas fuera de public', async () => {
  await withServer(async ({ base }) => {
    const index = await fetch(base + '/');
    assert.equal(index.status, 200);
    assert.match(await index.text(), /UX Capture/);

    const traversal = await fetch(`${base}/..%2fpackage.json`);
    assert.equal(traversal.status, 404);
  });
});

test('exporta un ZIP con index.html y los recursos descargados', { skip: !chromeAvailable && 'Chrome no disponible', timeout: 120000 }, async () => {
  await withServer(async ({ base, fixtureUrl }) => {
    const captureResponse = await fetch(`${base}/api/capture`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: fixtureUrl, viewport: 'mobile' }),
    });
    assert.equal(captureResponse.status, 200);
    const capture = await captureResponse.json();
    assert.equal(capture.width, 390);

    const zipResponse = await fetch(`${base}/api/export-zip`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ html: capture.html, assets: capture.assets.images.map((image) => image.url), name: 'prueba' }),
    });
    assert.equal(zipResponse.status, 200);
    assert.equal(zipResponse.headers.get('content-type'), 'application/zip');
    const archive = Buffer.from(await zipResponse.arrayBuffer());
    const names = [...archive.toString('latin1').matchAll(/assets\/\d{3}-[^\x00]+?\.png|index\.html/g)].map((match) => match[0]);
    assert.ok(names.includes('index.html'));
    assert.ok(names.some((name) => name.startsWith('assets/001-')), 'la imagen se incluye en assets/');
  });
});

test('responde a preflight CORS solo para orígenes permitidos', async () => {
  const server = createUxCaptureServer({ allowPrivate: true, allowedOrigins: ['https://usuario.github.io'] });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const allowed = await fetch(`${base}/api/capture`, { method: 'OPTIONS', headers: { Origin: 'https://usuario.github.io' } });
    assert.equal(allowed.status, 204);
    assert.equal(allowed.headers.get('access-control-allow-origin'), 'https://usuario.github.io');

    const denied = await fetch(`${base}/api/capture`, { method: 'OPTIONS', headers: { Origin: 'https://otro.example' } });
    assert.equal(denied.headers.get('access-control-allow-origin'), null);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('aplica el límite de capturas por IP con respuesta 429', async () => {
  const server = createUxCaptureServer({ allowPrivate: true, captureLimitPerHour: 1 });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = () => fetch(`${base}/api/capture`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: 'http://127.0.0.1:1/' }) });
  try {
    await post();
    const limited = await post();
    assert.equal(limited.status, 429);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('el ZIP incluye los archivos extra (brief y tokens) validados', async () => {
  await withServer(async ({ base }) => {
    const response = await fetch(`${base}/api/export-zip`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        html: '<p>hola</p>',
        assets: [],
        name: 'paquete',
        extraFiles: [
          { name: 'brief.md', content: '# Brief' },
          { name: 'tokens.css', content: ':root{}' },
          { name: '../evil.md', content: 'x' },
          { name: 'script.js', content: 'x' },
        ],
      }),
    });
    assert.equal(response.status, 200);
    const archive = Buffer.from(await response.arrayBuffer()).toString('latin1');
    assert.match(archive, /brief\.md/);
    assert.match(archive, /tokens\.css/);
    assert.doesNotMatch(archive, /evil\.md/);
    assert.doesNotMatch(archive, /script\.js/);
  });
});
