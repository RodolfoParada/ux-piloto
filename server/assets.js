const { parseTargetUrl } = require('./url-guard');

const MAX_ASSET_BYTES = 10 * 1024 * 1024;
const ASSET_TIMEOUT_MS = 20000;

const EXTENSIONS_BY_TYPE = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/svg+xml': 'svg',
  'image/x-icon': 'ico',
  'image/vnd.microsoft.icon': 'ico',
  'font/woff2': 'woff2',
  'font/woff': 'woff',
};

async function fetchAsset(rawUrl, { userAgent, allowPrivate }) {
  const url = parseTargetUrl(rawUrl, { allowPrivate });
  const response = await fetch(url, {
    headers: { 'User-Agent': userAgent, Accept: 'image/*,*/*;q=0.5' },
    signal: AbortSignal.timeout(ASSET_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const contentType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length > MAX_ASSET_BYTES) {
    throw new Error('el recurso supera el tamaño máximo');
  }
  return { buffer, contentType, url };
}

function extensionFor({ contentType, url }) {
  if (EXTENSIONS_BY_TYPE[contentType]) {
    return EXTENSIONS_BY_TYPE[contentType];
  }
  const match = url.pathname.match(/\.([a-z0-9]{2,5})$/i);
  return match ? match[1].toLowerCase() : 'bin';
}

function fileNameFromUrl(url, extension) {
  const base = decodeURIComponent(url.pathname.split('/').pop() || 'recurso')
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/[^a-z0-9_-]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'recurso';
  return `${base}.${extension}`;
}

module.exports = { fetchAsset, extensionFor, fileNameFromUrl };
