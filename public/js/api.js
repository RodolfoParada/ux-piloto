import { downloadBlob } from './utils.js';

const API_BASE = (document.querySelector('meta[name="ux-capture-api-base"]')?.content || '').replace(/\/$/, '');
const CONNECTION_ERROR = 'No se pudo conectar con el servidor de captura. Comprueba que está en marcha.';

async function send(path, options) {
  try {
    return await fetch(`${API_BASE}${path}`, options);
  } catch {
    throw new Error(CONNECTION_ERROR);
  }
}

async function ensureOk(response) {
  if (response.ok) return response;
  const data = await response.json().catch(() => ({}));
  throw new Error(data.error || 'Ha ocurrido un error inesperado.');
}

async function postJson(path, body) {
  const response = await send(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return ensureOk(response);
}

function fileNameFrom(disposition) {
  return disposition?.match(/filename="([^"]+)"/)?.[1] || 'recurso';
}

export async function captureSite({ url, viewport, removeOverlays }) {
  const response = await postJson('/api/capture', { url, viewport, removeOverlays });
  return response.json();
}

export async function exportZip({ html, assets, name, extraFiles = [] }) {
  const response = await postJson('/api/export-zip', { html, assets, name, extraFiles });
  return response.blob();
}

export async function downloadAsset(url) {
  const response = await ensureOk(await send(`/api/asset?url=${encodeURIComponent(url)}`));
  downloadBlob(await response.blob(), fileNameFrom(response.headers.get('content-disposition')));
}
