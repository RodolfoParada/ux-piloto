import { el, clear } from './dom.js';

export function renderCodeView(container, { format, html, markdown, onFormatChange }) {
  clear(container);
  const content = format === 'markdown' ? markdown : html;
  const tabs = ['html', 'markdown'].map((value) =>
    el('button', {
      type: 'button',
      class: `segment ${value === format ? 'is-active' : ''}`,
      'aria-pressed': String(value === format),
      text: value === 'html' ? 'HTML' : 'Markdown',
      onclick: () => onFormatChange(value),
    })
  );
  container.append(
    el('div', { class: 'segmented', role: 'group', 'aria-label': 'Formato del código' }, tabs),
    el('textarea', { class: 'code-output', readonly: true, spellcheck: false, 'aria-label': 'Código exportado', value: content }),
    el('p', { class: 'panel-hint', text: `${new Blob([content]).size.toLocaleString('es-ES')} bytes · se copia tal cual para pegarlo en tu agente.` })
  );
}
