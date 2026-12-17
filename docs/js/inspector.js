import { el, clear, emptyState } from './dom.js';
import { rgbToHex, copyText } from './utils.js';
import { computedStyleOf, elementToCss, selectionLabel } from './element-export.js';
import { showToast } from './toast.js';

const originalStyles = new WeakMap();

function rememberOriginalStyle(element) {
  if (!originalStyles.has(element)) {
    originalStyles.set(element, element.getAttribute('style'));
  }
}

function resetStyle(element) {
  const original = originalStyles.get(element);
  if (original === null || original === undefined) {
    element.removeAttribute('style');
  } else {
    element.setAttribute('style', original);
  }
}

function describeRows(computed, rect) {
  return [
    ['Tamaño', `${Math.round(rect.width)} × ${Math.round(rect.height)} px`],
    ['Fuente', computed.fontFamily.split(',')[0].replace(/["']/g, '')],
    ['Tamaño de letra', computed.fontSize],
    ['Peso', computed.fontWeight],
    ['Interlineado', computed.lineHeight],
    ['Relleno', computed.padding],
    ['Margen', computed.margin],
    ['Radio de borde', computed.borderRadius],
    ['Mostrar', computed.display],
  ];
}

function swatchRow(label, color) {
  return el('div', { class: 'spec-row' }, [
    el('span', { class: 'spec-label', text: label }),
    el('span', { class: 'spec-value' }, [
      el('span', { class: 'swatch', style: `background:${color}`, 'aria-hidden': 'true' }),
      el('code', { text: color }),
    ]),
  ]);
}

export function createInspector(container, { onChange, onStyleChanged }) {
  let currentElement = null;

  function renderPageSummary(capture) {
    clear(container);
    if (!capture) {
      container.append(
        emptyState({
          icon: '◌',
          title: 'Sin captura todavía',
          text: 'Escribe una URL arriba y pulsa Capturar para ver aquí los datos de la página.',
        })
      );
      return;
    }
    container.append(
      el('h3', { class: 'panel-heading', text: 'Página completa' }),
      el('dl', { class: 'spec-list' }, [
        el('div', { class: 'spec-row' }, [el('dt', { text: 'Título' }), el('dd', { text: capture.title || 'Sin título' })]),
        el('div', { class: 'spec-row' }, [el('dt', { text: 'Dirección' }), el('dd', { text: capture.url })]),
        el('div', { class: 'spec-row' }, [el('dt', { text: 'Ancho capturado' }), el('dd', { text: `${capture.width} px` })]),
        el('div', { class: 'spec-row' }, [el('dt', { text: 'Elementos' }), el('dd', { text: String(capture.stats.nodes) })]),
        el('div', { class: 'spec-row' }, [el('dt', { text: 'Hojas de estilo' }), el('dd', { text: String(capture.stats.stylesheets) })]),
        el('div', { class: 'spec-row' }, [el('dt', { text: 'Imágenes' }), el('dd', { text: String(capture.stats.images) })]),
        el('div', { class: 'spec-row' }, [el('dt', { text: 'Iconos SVG' }), el('dd', { text: String(capture.stats.svgs) })]),
      ]),
      el('p', { class: 'panel-hint', text: 'Activa "Seleccionar elemento" y haz clic en cualquier bloque de la vista previa para inspeccionarlo y copiar solo esa parte.' })
    );
  }

  function renderElement(element) {
    clear(container);
    const computed = computedStyleOf(element);
    const rect = element.getBoundingClientRect();
    rememberOriginalStyle(element);

    const textColorInput = el('input', { type: 'color', value: rgbToHex(computed.color), 'aria-label': 'Color del texto' });
    const backgroundInput = el('input', { type: 'color', value: rgbToHex(computed.backgroundColor), 'aria-label': 'Color de fondo' });
    const fontSizeInput = el('input', { type: 'number', min: '6', max: '200', value: String(parseFloat(computed.fontSize)), 'aria-label': 'Tamaño de letra en píxeles' });

    const applyEdits = () => {
      element.style.color = textColorInput.value;
      element.style.backgroundColor = backgroundInput.value;
      if (fontSizeInput.value) element.style.fontSize = `${fontSizeInput.value}px`;
      onStyleChanged();
    };
    [textColorInput, backgroundInput, fontSizeInput].forEach((input) => input.addEventListener('input', applyEdits));

    container.append(
      el('h3', { class: 'panel-heading', text: `Elemento <${element.tagName.toLowerCase()}>` }),
      el('p', { class: 'panel-hint', text: selectionLabel(element) }),
      el('dl', { class: 'spec-list' }, describeRows(computed, rect).map(([label, value]) =>
        el('div', { class: 'spec-row' }, [el('dt', { text: label }), el('dd', { text: value })])
      )),
      swatchRow('Color', computed.color),
      swatchRow('Fondo', computed.backgroundColor),
      el('h4', { class: 'panel-subheading', text: 'Ajustes rápidos (solo en la vista previa)' }),
      el('div', { class: 'quick-edits' }, [
        el('label', { class: 'field' }, [el('span', { class: 'field-label', text: 'Color del texto' }), textColorInput]),
        el('label', { class: 'field' }, [el('span', { class: 'field-label', text: 'Color de fondo' }), backgroundInput]),
        el('label', { class: 'field' }, [el('span', { class: 'field-label', text: 'Tamaño de letra (px)' }), fontSizeInput]),
      ]),
      el('div', { class: 'inspector-actions' }, [
        el('button', {
          type: 'button',
          class: 'btn btn-ghost',
          text: 'Restablecer estilos',
          onclick: () => {
            resetStyle(element);
            onStyleChanged();
            onChange(element);
            showToast('Estilos restablecidos.', 'info');
          },
        }),
        el('button', {
          type: 'button',
          class: 'btn btn-secondary',
          text: 'Copiar CSS',
          onclick: async () => {
            await copyText(elementToCss(element)).then(() => showToast('CSS copiado al portapapeles.'), () => showToast('No se pudo copiar el CSS.', 'error'));
          },
        }),
      ])
    );
  }

  return {
    show(element, { capture }) {
      currentElement = element;
      if (!element) {
        renderPageSummary(capture);
        return;
      }
      renderElement(element);
    },
    get element() {
      return currentElement;
    },
  };
}
