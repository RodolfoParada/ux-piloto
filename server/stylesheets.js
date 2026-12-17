const { absolutizeCssUrls } = require('../shared/css-urls');

const MAX_SHEETS = 80;
const MAX_SHEET_BYTES = 3 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 15000;

async function fetchStylesheet(href, userAgent) {
  const response = await fetch(href, {
    headers: { 'User-Agent': userAgent, Accept: 'text/css,*/*;q=0.1' },
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length > MAX_SHEET_BYTES) {
    throw new Error('la hoja de estilos supera el tamaño máximo');
  }
  return buffer.toString('utf8');
}

function toSafeComment(text) {
  return text.replace(/\*\//g, '* /');
}

async function resolveStylesheets(sheets, { pageUrl, userAgent }) {
  return Promise.all(
    sheets.slice(0, MAX_SHEETS).map(async (sheet) => {
      if (sheet.href === null) {
        return { ref: sheet.ref, css: absolutizeCssUrls(sheet.text, pageUrl) };
      }
      try {
        const css = await fetchStylesheet(sheet.href, userAgent);
        return { ref: sheet.ref, css: absolutizeCssUrls(css, sheet.href) };
      } catch (error) {
        return { ref: sheet.ref, css: `/* No se pudo descargar ${toSafeComment(sheet.href)}: ${toSafeComment(error.message)} */` };
      }
    })
  );
}

module.exports = { resolveStylesheets, fetchStylesheet };
