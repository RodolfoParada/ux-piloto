const puppeteer = require('puppeteer-core');
const { findChromeExecutable } = require('./chrome-path');
const { resolveStylesheets } = require('./stylesheets');
const { serializeRenderedPage } = require('./snapshot-in-page');

const NAVIGATION_TIMEOUT_MS = 30000;
const CAPTURE_BUDGET_MS = 120000;
const LOW_MEMORY_ARGS = [
  '--disable-gpu',
  '--disable-extensions',
  '--disable-background-networking',
  '--disable-features=Translate,MediaRouter,OptimizationHints',
  '--renderer-process-limit=1',
  '--js-flags=--max-old-space-size=160',
];
const BLOCKED_RESOURCE_TYPES = new Set(['media', 'websocket', 'manifest', 'eventsource']);
const VIEWPORT_WIDTHS = { desktop: 1440, tablet: 768, mobile: 390 };
const VIEWPORT_HEIGHT = 900;

class CaptureError extends Error {}

function sandboxArgs() {
  return process.env.CHROME_NO_SANDBOX === '1' ? ['--no-sandbox', '--disable-setuid-sandbox'] : [];
}

function resolveWidth(viewport) {
  return VIEWPORT_WIDTHS[viewport] ?? VIEWPORT_WIDTHS.desktop;
}

async function scrollThroughPage(page) {
  await page.evaluate(async () => {
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const step = Math.max(200, Math.floor(window.innerHeight * 0.8));
    for (let i = 0; i < 40; i++) {
      window.scrollBy(0, step);
      await wait(120);
      if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2) break;
    }
    window.scrollTo(0, 0);
    await wait(300);
  });
  await page.waitForNetworkIdle({ idleTime: 800, timeout: 8000 }).catch(() => {});
}

function escapeStyleContent(css) {
  return css.replace(/<\/style/gi, '<\\/style');
}

function assembleDocument(snapshot, resolvedSheets) {
  let html = snapshot.html;
  for (const sheet of resolvedSheets) {
    const pattern = new RegExp(`<style data-ux-ref="${sheet.ref}"([^>]*)></style>`);
    html = html.replace(pattern, (_match, attributes) => `<style${attributes}>${escapeStyleContent(sheet.css)}</style>`);
  }
  return `<!DOCTYPE html>\n${html}`;
}

async function capturePage(targetUrl, { viewport = 'desktop', removeOverlays = true } = {}) {
  const width = resolveWidth(viewport);
  const browser = await puppeteer.launch({
    executablePath: findChromeExecutable(),
    headless: true,
    args: ['--disable-dev-shm-usage', '--hide-scrollbars', ...LOW_MEMORY_ARGS, ...sandboxArgs()],
  });

  let timedOut = false;
  const budget = setTimeout(() => {
    timedOut = true;
    browser.close().catch(() => {});
  }, CAPTURE_BUDGET_MS);

  try {
    const page = await browser.newPage();
    const userAgent = (await browser.userAgent()).replace('HeadlessChrome', 'Chrome');
    await page.setUserAgent(userAgent);
    await page.setViewport({ width, height: VIEWPORT_HEIGHT, deviceScaleFactor: 1 });
    await page.setRequestInterception(true);
    page.on('request', (request) => {
      if (BLOCKED_RESOURCE_TYPES.has(request.resourceType())) {
        request.abort();
      } else {
        request.continue();
      }
    });

    const response = await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: NAVIGATION_TIMEOUT_MS });
    if (!response) {
      throw new CaptureError('El sitio no devolvió respuesta.');
    }
    if (response.status() >= 400) {
      throw new CaptureError(`El sitio respondió con error ${response.status()}; no se puede capturar.`);
    }

    await scrollThroughPage(page);
    await page.evaluate(() => document.fonts.ready);

    const snapshot = await page.evaluate(serializeRenderedPage, removeOverlays);
    const resolvedSheets = await resolveStylesheets(snapshot.stylesheets, { pageUrl: page.url(), userAgent });
    const html = assembleDocument(snapshot, resolvedSheets);

    return {
      url: page.url(),
      title: snapshot.title,
      viewport,
      width,
      html,
      assets: snapshot.assets,
      stats: {
        nodes: snapshot.nodeCount,
        stylesheets: snapshot.stylesheets.length,
        images: snapshot.assets.images.length,
        svgs: snapshot.assets.svgs.length,
      },
      capturedAt: new Date().toISOString(),
    };
  } catch (error) {
    if (timedOut) {
      throw new CaptureError('La web tardó demasiado en cargarse. Prueba con una página más ligera.');
    }
    throw error;
  } finally {
    clearTimeout(budget);
    await browser.close().catch(() => {});
  }
}

module.exports = { capturePage, CaptureError, VIEWPORT_WIDTHS };
