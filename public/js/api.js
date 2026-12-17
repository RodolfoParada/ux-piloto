async function postJson(path, body) {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || 'Ha ocurrido un error inesperado.');
  }
  return response;
}

export async function captureSite({ url, viewport, removeOverlays }) {
  const response = await postJson('/api/capture', { url, viewport, removeOverlays });
  return response.json();
}

export async function exportZip({ html, assets, name }) {
  const response = await postJson('/api/export-zip', { html, assets, name });
  return response.blob();
}

export function assetDownloadUrl(url) {
  return `/api/asset?url=${encodeURIComponent(url)}`;
}
