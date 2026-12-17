import { el, clear, emptyState } from './dom.js';
import { copyText, formatDate, shortUrl } from './utils.js';
import { showToast } from './toast.js';

const STORAGE_KEY = 'ux-capture.collections';
const KIND_LABELS = { pagina: 'Página', elemento: 'Elemento', componente: 'Componente', sistema: 'Sistema' };

export function loadCollections() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  } catch {
    return [];
  }
}

function persist(items) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    return true;
  } catch {
    showToast('No hay espacio suficiente en el navegador. Elimina elementos guardados.', 'error');
    return false;
  }
}

export function addCollectionItem(item) {
  const items = loadCollections();
  const saved = { id: crypto.randomUUID(), createdAt: new Date().toISOString(), ...item };
  return persist([saved, ...items]) ? saved : null;
}

export function removeCollectionItem(id) {
  return persist(loadCollections().filter((item) => item.id !== id));
}

export function renderCollections(container, { onView, onDelete }) {
  clear(container);
  const items = loadCollections();
  if (!items.length) {
    container.append(
      emptyState({
        icon: '▤',
        title: 'Todavía no tienes colecciones',
        text: 'Guarda capturas o elementos con una nota para reutilizarlos en tu próximo proyecto.',
      })
    );
    return;
  }

  container.append(
    el('p', { class: 'panel-hint', text: `${items.length} elemento(s) guardado(s) en este navegador.` }),
    ...items.map((item) =>
      el('article', { class: 'collection-card' }, [
        el('div', { class: 'collection-head' }, [
          el('strong', { text: item.name }),
          el('span', { class: 'badge', text: KIND_LABELS[item.kind] || 'Elemento' }),
        ]),
        el('p', { class: 'resource-sub', text: `${shortUrl(item.url)} · ${formatDate(item.createdAt)}` }),
        item.note ? el('p', { class: 'collection-note', text: item.note }) : null,
        el('div', { class: 'resource-actions' }, [
          el('button', { type: 'button', class: 'btn btn-ghost btn-small', text: 'Ver código', onclick: () => onView(item) }),
          el('button', {
            type: 'button',
            class: 'btn btn-ghost btn-small',
            text: 'Copiar HTML',
            onclick: () => copyText(item.html).then(() => showToast('HTML copiado.'), () => showToast('No se pudo copiar.', 'error')),
          }),
          el('button', { type: 'button', class: 'btn btn-danger-ghost btn-small', text: 'Eliminar', onclick: () => onDelete(item) }),
        ]),
      ])
    )
  );
}
