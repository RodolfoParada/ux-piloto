const { test } = require('node:test');
const assert = require('node:assert/strict');
const puppeteer = require('puppeteer-core');
const { findChromeExecutable } = require('../server/chrome-path');
const { createUxCaptureServer } = require('../server/index');
const { startFixtureServer } = require('./fixtures-server');

let chromeAvailable = true;
try {
  findChromeExecutable();
} catch {
  chromeAvailable = false;
}

test('flujo completo en la interfaz: captura, selección, código y colecciones', { skip: !chromeAvailable && 'Chrome no disponible', timeout: 120000 }, async () => {
  const fixture = await startFixtureServer();
  const server = createUxCaptureServer({ allowPrivate: true });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const appUrl = `http://127.0.0.1:${server.address().port}/`;
  const browser = await puppeteer.launch({ executablePath: findChromeExecutable(), headless: true, args: ['--disable-dev-shm-usage'] });
  const errors = [];

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1400, height: 900 });
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(appUrl, { waitUntil: 'load' });

    await page.type('#url-input', fixture.url);
    await page.click('#capture-button');
    await page.waitForSelector('#preview-viewport:not([hidden]) iframe.preview-frame', { timeout: 60000 });
    await page.waitForFunction(() => document.querySelector('#toggle-select').disabled === false);
    await page.waitForFunction(() => document.querySelector('iframe.preview-frame').contentDocument.querySelector('.lead').textContent === 'Texto cambiado por JS');

    await page.click('#toggle-select');
    const leadBox = await page.evaluate(() => {
      const frameElement = document.querySelector('iframe.preview-frame');
      const lead = frameElement.contentDocument.querySelector('.lead');
      const rect = lead.getBoundingClientRect();
      const frame = frameElement.getBoundingClientRect();
      const scale = frame.width / frameElement.offsetWidth;
      return { x: frame.left + (rect.left + rect.width / 2) * scale, y: frame.top + (rect.top + rect.height / 2) * scale };
    });
    await page.mouse.click(leadBox.x, leadBox.y);
    await page.waitForFunction(() => document.querySelector('#scope-name').textContent.includes('<p>'));

    const inspectorText = await page.$eval('#tab-element', (node) => node.textContent);
    assert.match(inspectorText, /Elemento <p>/);
    assert.match(inspectorText, /28px/);

    await page.click('[data-tab="code"]');
    const codeHtml = await page.$eval('.code-output', (node) => node.value);
    assert.match(codeHtml, /^<p class="lead"/);
    assert.match(codeHtml, /font-size: 28px/, 'el HTML del elemento incluye estilos calculados inline');
    assert.doesNotMatch(codeHtml, /<script/);

    await page.click('.segment[aria-pressed="false"]');
    const markdown = await page.$eval('.code-output', (node) => node.value);
    assert.equal(markdown.trim(), 'Texto cambiado por JS');

    await page.click('[data-tab="resources"]');
    const resourceCount = await page.$$eval('.resource-card', (cards) => cards.length);
    assert.ok(resourceCount >= 2, `se esperaban imágenes y SVG, hay ${resourceCount}`);

    await page.click('#save-collection');
    await page.waitForSelector('#app-dialog[open] input[name], #app-dialog[open] input');
    await page.click('#app-dialog[open] button[type="submit"]');
    await page.click('[data-tab="collections"]');
    await page.waitForSelector('.collection-card');

    await page.click('#clear-selection');
    await page.waitForFunction(() => document.querySelector('#scope-name').textContent === 'Página completa');

    assert.deepEqual(errors, [], 'no debe haber errores de JavaScript en la página');
  } finally {
    await browser.close();
    await fixture.close();
    await new Promise((resolve) => server.close(resolve));
  }
});

test('pestaña Sistema: tokens, coherencia, componentes y guardado', { skip: !chromeAvailable && 'Chrome no disponible', timeout: 120000 }, async () => {
  const fixture = await startFixtureServer();
  const server = createUxCaptureServer({ allowPrivate: true });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const appUrl = `http://127.0.0.1:${server.address().port}/`;
  const browser = await puppeteer.launch({ executablePath: findChromeExecutable(), headless: true, args: ['--disable-dev-shm-usage'] });
  const errors = [];

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1400, height: 900 });
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(appUrl, { waitUntil: 'load' });
    await page.type('#url-input', fixture.url);
    await page.click('#capture-button');
    await page.waitForFunction(() => document.querySelector('#toggle-select').disabled === false, { timeout: 60000 });

    await page.click('[data-tab="system"]');
    const systemText = await page.$eval('#system-content', (node) => node.textContent);
    assert.match(systemText, /Tokens de diseño/);
    assert.match(systemText, /Paleta/);
    assert.match(systemText, /Tipografías/);
    assert.match(systemText, /Selecciona un elemento con clases/);
    assert.match(systemText, /Colores casi iguales: #(c80000|cd0003) \(\d+ usos\) y #(c80000|cd0003)/, 'detecta colores casi iguales');

    await page.click('#toggle-select');
    const target = await page.evaluate(() => {
      const frameElement = document.querySelector('iframe.preview-frame');
      const node = frameElement.contentDocument.querySelector('.lead');
      const rect = node.getBoundingClientRect();
      const frame = frameElement.getBoundingClientRect();
      const scale = frame.width / frameElement.offsetWidth;
      return { x: frame.left + (rect.left + rect.width / 2) * scale, y: frame.top + (rect.top + rect.height / 2) * scale };
    });
    await page.mouse.click(target.x, target.y);
    await page.waitForFunction(() => document.querySelector('#scope-name').textContent.includes('<p>'));
    await page.click('[data-tab="system"]');
    const componentText = await page.$eval('#system-content', (node) => node.textContent);
    assert.match(componentText, /Componente: p\.lead/);
    assert.match(componentText, /Aparece 1 vez/);
    assert.match(componentText, /solo aparece una vez/);

    await page.click('[data-tab="system"]');
    const buttons = await page.$$eval('#system-content button', (nodes) => nodes.map((node) => node.textContent));
    assert.ok(buttons.includes('Guardar sistema de diseño'));

    assert.deepEqual(errors, [], 'no debe haber errores de JavaScript');
  } finally {
    await browser.close();
    await fixture.close();
    await new Promise((resolve) => server.close(resolve));
  }
});
