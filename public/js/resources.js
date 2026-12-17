import { el, clear, emptyState } from './dom.js';
import { downloadAsset } from './api.js';
import { copyText, downloadBlob } from './utils.js';
import { showToast } from './toast.js';

function fileNameOf(url) {
  return decodeURIComponent(url.split('?')[0].split('/').pop() || 'recurso');
}

function imageCard(image) {
  const dimensions = image.width ? `${image.width} × ${image.height}` : 'Tamaño no disponible';
  return el('article', { class: 'resource-card', 'data-search': image.url.toLowerCase() }, [
    el('div', { class: 'resource-thumb' }, [el('img', { src: image.url, alt: image.alt || '', loading: 'lazy', referrerpolicy: 'no-referrer' })]),
    el('div', { class: 'resource-meta' }, [
      el('strong', { class: 'resource-name', text: fileNameOf(image.url), title: image.url }),
      el('span', { class: 'resource-sub', text: dimensions }),
    ]),
    el('div', { class: 'resource-actions' }, [
      el('button', {
        type: 'button',
        class: 'btn btn-ghost btn-small',
        text: 'Copiar URL',
        onclick: () => copyText(image.url).then(() => showToast('URL copiada.'), () => showToast('No se pudo copiar la URL.', 'error')),
      }),
      el('button', {
        type: 'button',
        class: 'btn btn-ghost btn-small',
        text: 'Descargar',
        onclick: () => downloadAsset(image.url).catch((error) => showToast(error.message, 'error')),
      }),
    ]),
  ]);
}

function svgCard(svg, index) {
  const preview = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.markup)}`;
  const fileName = `${(svg.label || 'icono').replace(/[^a-z0-9_-]+/gi, '-')}-${index + 1}.svg`;
  return el('article', { class: 'resource-card', 'data-search': svg.label.toLowerCase() }, [
    el('div', { class: 'resource-thumb' }, [el('img', { src: preview, alt: svg.label })]),
    el('div', { class: 'resource-meta' }, [
      el('strong', { class: 'resource-name', text: svg.label }),
      el('span', { class: 'resource-sub', text: `${svg.width} × ${svg.height}` }),
    ]),
    el('div', { class: 'resource-actions' }, [
      el('button', {
        type: 'button',
        class: 'btn btn-ghost btn-small',
        text: 'Copiar SVG',
        onclick: () => copyText(svg.markup).then(() => showToast('SVG copiado.'), () => showToast('No se pudo copiar el SVG.', 'error')),
      }),
      el('button', {
        type: 'button',
        class: 'btn btn-ghost btn-small',
        text: 'Descargar',
        onclick: () => downloadBlob(new Blob([svg.markup], { type: 'image/svg+xml' }), fileName),
      }),
    ]),
  ]);
}

function section(title, count, grid) {
  return el('section', { class: 'resource-section' }, [
    el('h3', { class: 'panel-heading', text: `${title} (${count})` }),
    grid,
  ]);
}

export function renderResources(container, capture) {
  clear(container);
  if (!capture) {
    container.append(emptyState({ icon: '▧', title: 'Aún no hay recursos', text: 'Cuando captures una web verás aquí sus imágenes e iconos SVG.' }));
    return;
  }

  const { images, backgrounds, svgs } = capture.assets;
  const allImages = [...images, ...backgrounds];
  if (!allImages.length && !svgs.length) {
    container.append(emptyState({ icon: '▧', title: 'Esta web no tiene imágenes', text: 'No se encontraron imágenes ni iconos SVG visibles en la captura.' }));
    return;
  }

  const search = el('input', { type: 'search', class: 'resource-search', placeholder: 'Buscar por nombre o URL…', 'aria-label': 'Buscar recursos' });
  const imageGrid = el('div', { class: 'resource-grid' }, allImages.map(imageCard));
  const svgGrid = el('div', { class: 'resource-grid' }, svgs.map(svgCard));

  search.addEventListener('input', () => {
    const term = search.value.trim().toLowerCase();
    container.querySelectorAll('.resource-card').forEach((card) => {
      card.hidden = Boolean(term) && !card.dataset.search.includes(term);
    });
  });

  container.append(search, section('Imágenes', allImages.length, imageGrid), section('Iconos SVG', svgs.length, svgGrid));
}
