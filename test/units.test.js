const { test } = require('node:test');
const assert = require('node:assert/strict');
const { absolutizeCssUrls } = require('../shared/css-urls');
const { createZip, crc32 } = require('../server/zip');
const { parseTargetUrl, UrlError } = require('../server/url-guard');

test('absolutizeCssUrls resuelve rutas relativas y respeta data: y #', () => {
  const css = '.a{background:url(img/a.png)} .b{background:url("../b.png")} .c{background:url(data:image/png;base64,AAA)} .d{fill:url(#grad)}';
  const result = absolutizeCssUrls(css, 'https://site.test/css/main.css');
  assert.match(result, /url\(https:\/\/site\.test\/css\/img\/a\.png\)/);
  assert.match(result, /url\(https:\/\/site\.test\/b\.png\)/);
  assert.match(result, /url\(data:image\/png;base64,AAA\)/);
  assert.match(result, /url\(#grad\)/);
});

test('crc32 coincide con el valor conocido', () => {
  assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926);
});

test('createZip genera un archivo con cabeceras correctas', () => {
  const zip = createZip([{ name: 'index.html', data: '<p>hola</p>' }]);
  assert.equal(zip.readUInt32LE(0), 0x04034b50);
  assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50);
  assert.equal(zip.readUInt16LE(zip.length - 12), 1);
});

test('parseTargetUrl acepta http(s) y rechaza otros protocolos y hosts privados', () => {
  assert.equal(parseTargetUrl('https://example.com/x').hostname, 'example.com');
  assert.equal(parseTargetUrl('example.com').protocol, 'https:');
  assert.throws(() => parseTargetUrl('file:///etc/passwd'), UrlError);
  assert.throws(() => parseTargetUrl('http://localhost:3000'), UrlError);
  assert.throws(() => parseTargetUrl('http://192.168.1.10'), UrlError);
  assert.throws(() => parseTargetUrl('http://[::1]/'), UrlError);
  assert.throws(() => parseTargetUrl('no es una url'), UrlError);
  assert.equal(parseTargetUrl('http://127.0.0.1:8080', { allowPrivate: true }).port, '8080');
});

const { createRateLimiter } = require('../server/rate-limit');

test('createRateLimiter limita por clave dentro de la ventana', () => {
  let clock = 0;
  const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: () => clock });
  assert.equal(limiter.consume('a'), true);
  assert.equal(limiter.consume('a'), true);
  assert.equal(limiter.consume('a'), false);
  assert.equal(limiter.consume('b'), true);
  clock = 1500;
  assert.equal(limiter.consume('a'), true);
});
