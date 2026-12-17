import { el } from './dom.js';
import { selectionLabel } from './element-export.js';

const PREVIEW_PADDING_PX = 32;
const IGNORED_TAGS = new Set(['HTML', 'BODY']);

export function createPreview({ canvas, onSelectionChange }) {
  const frame = el('iframe', { class: 'preview-frame', title: 'Vista previa de la captura', sandbox: 'allow-same-origin' });
  const hoverBox = el('div', { class: 'overlay overlay-hover', hidden: true });
  const selectedBox = el('div', { class: 'overlay overlay-selected', hidden: true }, [el('span', { class: 'overlay-label' })]);
  canvas.replaceChildren(frame, hoverBox, selectedBox);

  const state = {
    width: 1440,
    scale: 1,
    selectMode: false,
    editMode: false,
    hovered: null,
    selected: null,
  };

  function setScale() {
    const available = canvas.parentElement.clientWidth - PREVIEW_PADDING_PX;
    state.scale = Math.min(1, available / state.width);
    frame.style.transform = `scale(${state.scale})`;
    const height = frame.dataset.height ? Number(frame.dataset.height) : 0;
    canvas.style.width = `${state.width * state.scale}px`;
    canvas.style.height = `${height * state.scale}px`;
  }

  function placeBox(box, element) {
    const rect = element.getBoundingClientRect();
    Object.assign(box.style, {
      left: `${rect.left * state.scale}px`,
      top: `${rect.top * state.scale}px`,
      width: `${rect.width * state.scale}px`,
      height: `${rect.height * state.scale}px`,
    });
    box.hidden = false;
  }

  function refresh() {
    if (state.selected) {
      placeBox(selectedBox, state.selected);
      selectedBox.querySelector('.overlay-label').textContent = selectionLabel(state.selected);
    }
  }

  function pickTarget(node) {
    if (!node || node.nodeType !== Node.ELEMENT_NODE || IGNORED_TAGS.has(node.tagName)) return null;
    return node;
  }

  function select(element) {
    state.selected = element;
    refresh();
    onSelectionChange(element);
  }

  function clearSelection() {
    state.selected = null;
    selectedBox.hidden = true;
    onSelectionChange(null);
  }

  function attachDocumentBehavior(doc) {
    doc.addEventListener(
      'click',
      (event) => {
        if (event.target.closest('a, button, input, select, textarea, label')) {
          event.preventDefault();
        }
        if (!state.selectMode) return;
        event.preventDefault();
        event.stopPropagation();
        const target = pickTarget(event.target);
        if (target) select(target);
      },
      true
    );

    doc.addEventListener('submit', (event) => event.preventDefault(), true);

    doc.addEventListener('mousemove', (event) => {
      if (!state.selectMode) return;
      const target = pickTarget(event.target);
      if (target === state.hovered) return;
      state.hovered = target;
      if (target) {
        placeBox(hoverBox, target);
      } else {
        hoverBox.hidden = true;
      }
    });

    doc.addEventListener('mouseleave', () => {
      state.hovered = null;
      hoverBox.hidden = true;
    });
  }

  function load(html, width) {
    state.width = width;
    state.selected = null;
    state.hovered = null;
    selectedBox.hidden = true;
    hoverBox.hidden = true;
    frame.style.width = `${width}px`;
    frame.addEventListener(
      'load',
      () => {
        const doc = frame.contentDocument;
        frame.dataset.height = String(doc.documentElement.scrollHeight);
        frame.style.height = `${doc.documentElement.scrollHeight}px`;
        setScale();
        attachDocumentBehavior(doc);
        applyModes();
        onSelectionChange(null);
      },
      { once: true }
    );
    frame.srcdoc = html;
  }

  function applyModes() {
    const doc = frame.contentDocument;
    if (!doc) return;
    doc.body.contentEditable = String(state.editMode);
    canvas.classList.toggle('is-selecting', state.selectMode);
    if (!state.selectMode) hoverBox.hidden = true;
  }

  return {
    load,
    refresh,
    setScale,
    clearSelection,
    selectElement: select,
    getDocument: () => frame.contentDocument,
    getSelection: () => state.selected,
    setSelectMode(enabled) {
      state.selectMode = enabled;
      applyModes();
    },
    setEditMode(enabled) {
      state.editMode = enabled;
      applyModes();
    },
    isLoaded: () => Boolean(frame.contentDocument?.body),
    get scale() {
      return state.scale;
    },
  };
}
