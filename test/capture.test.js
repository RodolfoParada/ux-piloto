const { test } = require('node:test');
const assert = require('node:assert/strict');
const { capturePage } = require('../server/capture');
const { findChromeExecutable } = require('../server/chrome-path');
const { startFixtureServer } = require('./fixtures-server');

let chromeAvailable = true;
try {
  findChromeExecutable();
} catch {
  chromeAvailable = false;
}

test('captura una página renderizada con CSS externo, recursos y sin scripts', { skip: !chromeAvailable && 'Chrome no disponible' }, async () => {
  const fixture = await startFixtureServer();
  try {
    const capture = await capturePage(fixture.url, { viewport: 'desktop' });

    assert.equal(capture.title, 'Página de prueba');
    assert.equal(capture.width, 1440);
    assert.match(capture.html, /^<!DOCTYPE html>/);
    assert.doesNotMatch(capture.html, /<script/i);
    assert.doesNotMatch(capture.html, /onclick=/i);
    assert.doesNotMatch(capture.html, /modal-backdrop|role="dialog"/, 'quita las ventanas emergentes por defecto');
    assert.match(capture.html, /Texto cambiado por JS/, 'debe guardar el DOM ya renderizado');
    assert.match(capture.html, /\.lead \{ font-size: 28px/, 'debe incluir el CSS externo inlineado');
    assert.match(capture.html, new RegExp(`url\\(${fixture.url.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}img/hero\\.png\\)`), 'resuelve rutas relativas del CSS');
    assert.match(capture.html, /src="http:\/\/127\.0\.0\.1:\d+\/img\/photo\.png"/, 'la imagen lazy queda con URL absoluta');
    assert.equal(capture.assets.images.length >= 1, true);
    assert.equal(capture.assets.svgs.length, 1);
    assert.match(capture.assets.svgs[0].markup, /<svg xmlns=/);
  } finally {
    await fixture.close();
  }
});
