import { captureSite, exportZip } from './api.js';
import { el } from './dom.js';
import { createPreview } from './preview.js';
import { createInspector } from './inspector.js';
import { renderResources } from './resources.js';
import { renderCodeView } from './code-view.js';
import { addCollectionItem, removeCollectionItem, renderCollections } from './collections.js';
import { showToast } from './toast.js';
import { openDialog, confirmAction } from './dialog.js';
import { domToMarkdown } from './markdown.js';
import { elementToInlineHtml, pageToHtml, collectAssetUrls, selectionLabel } from './element-export.js';
import { renderSystemPanel } from './system-panel.js';
import { collectTokens, findCoherenceIssues, buildAgentBrief, tokensToCss, componentMarkdown } from './analysis.js';
import { copyText, downloadBlob, downloadText, slugify } from './utils.js';

const SAMPLE_URLS = ['https://uxpilot.ai', 'https://example.com'];

const $ = (selector) => document.querySelector(selector);
const exportButtons = ['#copy-html', '#copy-markdown', '#download-html', '#download-zip', '#save-collection'].map($);
const selectionButtons = ['#toggle-select', '#toggle-edit'].map($);

const state = {
  capture: null,
  tab: 'element',
  codeFormat: 'html',
  codeSource: null,
  selectMode: false,
  editMode: false,
  busy: false,
};

const preview = createPreview({ canvas: $('#preview-canvas'), onSelectionChange: handleSelectionChange });
const inspector = createInspector($('#tab-element'), {
  onChange: renderActiveTab,
  onStyleChanged: () => {
    preview.refresh();
    if (state.tab === 'code') renderCodeTab();
  },
});

function currentOutput() {
  const selected = preview.getSelection();
  if (selected) {
    return {
      scope: 'elemento',
      html: elementToInlineHtml(selected),
      markdown: domToMarkdown(selected),
      assetRoot: selected,
      label: selectionLabel(selected),
    };
  }
  const doc = preview.getDocument();
  return {
    scope: 'pagina',
    html: pageToHtml(doc),
    markdown: domToMarkdown(doc.body),
    assetRoot: doc.documentElement,
    label: 'pagina',
  };
}

function fileBase(output) {
  const host = state.capture ? new URL(state.capture.url).hostname : 'captura';
  return slugify(output.scope === 'elemento' ? `${host}-${output.label}` : host);
}

function setBusy(busy) {
  state.busy = busy;
  $('#capture-button').disabled = busy;
  $('#capture-button').textContent = busy ? 'Capturando…' : 'Capturar';
  $('#stage-loading').hidden = !busy;
  if (busy) {
    $('#stage-empty').hidden = true;
    $('#preview-viewport').hidden = true;
  }
}

function setSelectMode(enabled) {
  state.selectMode = enabled;
  if (enabled && state.editMode) setEditMode(false);
  $('#toggle-select').setAttribute('aria-pressed', String(enabled));
  preview.setSelectMode(enabled);
}

function setEditMode(enabled) {
  state.editMode = enabled;
  if (enabled && state.selectMode) setSelectMode(false);
  $('#toggle-edit').setAttribute('aria-pressed', String(enabled));
  preview.setEditMode(enabled);
}

function updateScope(element) {
  $('#scope-name').textContent = element ? `Elemento <${element.tagName.toLowerCase()}>` : 'Página completa';
  $('#clear-selection').hidden = !element;
}

function renderCodeTab() {
  const source = state.codeSource;
  $('#code-notice').hidden = !source;
  if (source) {
    $('#code-notice-text').textContent = `Viendo la colección "${source.name}".`;
  }
  const output = source ? { html: source.html, markdown: source.markdown } : state.capture ? currentOutput() : null;
  const container = $('#code-content');
  if (!output) {
    container.replaceChildren(el('p', { class: 'panel-hint', text: 'Captura una web para ver aquí su código.' }));
    return;
  }
  renderCodeView(container, {
    format: state.codeFormat,
    html: output.html,
    markdown: output.markdown,
    onFormatChange: (format) => {
      state.codeFormat = format;
      renderCodeTab();
    },
  });
}

function renderActiveTab() {
  if (state.tab === 'element') {
    inspector.show(preview.getSelection(), { capture: state.capture });
  } else if (state.tab === 'resources') {
    renderResources($('#resources-content'), state.capture);
  } else if (state.tab === 'code') {
    renderCodeTab();
  } else if (state.tab === 'system') {
    renderSystemPanel($('#system-content'), {
      doc: state.capture ? preview.getDocument() : null,
      capture: state.capture,
      selected: preview.getSelection(),
      onHighlight: (element) => preview.selectElement(element),
      onSaveSystem: saveSystem,
      onSaveComponent: saveComponent,
    });
  } else if (state.tab === 'collections') {
    renderCollections($('#collections-content'), { onView: viewCollectionItem, onDelete: deleteCollectionItem });
  }
}

function showTab(name) {
  state.tab = name;
  document.querySelectorAll('.tab').forEach((tab) => {
    const active = tab.dataset.tab === name;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-selected', String(active));
  });
  document.querySelectorAll('.tab-content').forEach((section) => {
    section.hidden = section.id !== `tab-${name}`;
    section.classList.toggle('is-active', section.id === `tab-${name}`);
  });
  if (name !== 'code') state.codeSource = null;
  renderActiveTab();
}

function handleSelectionChange(element) {
  const hasCapture = Boolean(state.capture);
  exportButtons.forEach((button) => (button.disabled = !hasCapture));
  selectionButtons.forEach((button) => (button.disabled = !hasCapture));
  updateScope(element);
  if (element && state.tab !== 'element') showTab('element');
  renderActiveTab();
}

function showCapture(capture) {
  state.capture = capture;
  state.codeSource = null;
  setSelectMode(false);
  setEditMode(false);
  $('#stage-empty').hidden = true;
  $('#stage-loading').hidden = true;
  $('#preview-viewport').hidden = false;
  preview.load(capture.html, capture.width);
}

async function handleCapture(event) {
  event.preventDefault();
  const url = $('#url-input').value.trim();
  if (!url || state.busy) return;
  setBusy(true);
  try {
    const capture = await captureSite({
      url,
      viewport: $('#viewport-select').value,
      removeOverlays: $('#remove-overlays').checked,
    });
    setBusy(false);
    showCapture(capture);
    showToast(`Captura lista: ${capture.stats.nodes} elementos e ${capture.stats.images} imágenes.`);
  } catch (error) {
    setBusy(false);
    $('#stage-empty').hidden = Boolean(state.capture);
    $('#preview-viewport').hidden = !state.capture;
    showToast(error.message, 'error');
  }
}

function agentPackage() {
  const tokens = collectTokens(preview.getDocument());
  const issues = findCoherenceIssues(tokens);
  return {
    tokens,
    issues,
    brief: buildAgentBrief({ url: state.capture.url, title: state.capture.title, tokens, issues }),
    css: tokensToCss(tokens),
  };
}

async function handleDownloadZip() {
  const output = currentOutput();
  const pkg = agentPackage();
  showToast('Preparando el ZIP con las imágenes…', 'info');
  try {
    const blob = await exportZip({
      html: output.html,
      assets: collectAssetUrls(output.assetRoot),
      name: fileBase(output),
      extraFiles: [
        { name: 'brief.md', content: pkg.brief },
        { name: 'tokens.css', content: pkg.css },
      ],
    });
    downloadBlob(blob, `${fileBase(output)}.zip`);
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function askAndSave({ kind, defaultName, html, markdown }) {
  const values = await openDialog({
    title: 'Guardar en colección',
    message: 'Se guardará en este navegador para reutilizarlo más adelante.',
    fields: [
      { name: 'name', label: 'Nombre', value: defaultName, required: true },
      { name: 'note', label: 'Nota (opcional)', multiline: true, placeholder: 'Por ejemplo: tabla de precios para el panel de admin' },
    ],
    submitLabel: 'Guardar',
  });
  if (!values) return;
  const saved = addCollectionItem({
    name: values.name || defaultName,
    note: values.note,
    kind,
    url: state.capture.url,
    html,
    markdown,
  });
  if (saved) {
    showToast('Guardado en tus colecciones.');
    if (state.tab === 'collections') renderActiveTab();
  }
}

async function handleSaveCollection() {
  const output = currentOutput();
  const defaultName = output.scope === 'elemento' ? selectionLabel(preview.getSelection()) : new URL(state.capture.url).hostname;
  await askAndSave({
    kind: output.scope === 'elemento' ? 'elemento' : 'pagina',
    defaultName,
    html: output.html,
    markdown: output.markdown,
  });
}

function saveSystem(tokens, issues) {
  return askAndSave({
    kind: 'sistema',
    defaultName: `Sistema · ${new URL(state.capture.url).hostname}`,
    html: tokensToCss(tokens),
    markdown: buildAgentBrief({ url: state.capture.url, title: state.capture.title, tokens, issues }),
  });
}

function saveComponent(element, info) {
  return askAndSave({
    kind: 'componente',
    defaultName: info.name,
    html: elementToInlineHtml(element),
    markdown: componentMarkdown(info),
  });
}

function viewCollectionItem(item) {
  state.codeSource = item;
  showTab('code');
}

async function deleteCollectionItem(item) {
  const confirmed = await confirmAction({
    title: 'Eliminar elemento',
    message: `"${item.name}" se eliminará de este navegador. Esta acción no se puede deshacer.`,
    confirmLabel: 'Eliminar',
  });
  if (!confirmed) return;
  if (removeCollectionItem(item.id)) {
    showToast('Elemento eliminado.', 'info');
    renderActiveTab();
  }
}

function renderSampleChips() {
  const container = $('#sample-chips');
  container.replaceChildren(
    ...SAMPLE_URLS.map((url) =>
      el('button', {
        type: 'button',
        class: 'chip',
        text: url.replace('https://', ''),
        onclick: () => {
          $('#url-input').value = url;
          $('#capture-form').requestSubmit();
        },
      })
    )
  );
}

function bindEvents() {
  $('#capture-form').addEventListener('submit', handleCapture);
  document.querySelectorAll('.tab').forEach((tab) => tab.addEventListener('click', () => showTab(tab.dataset.tab)));
  $('#toggle-select').addEventListener('click', () => setSelectMode(!state.selectMode));
  $('#toggle-edit').addEventListener('click', () => setEditMode(!state.editMode));
  $('#clear-selection').addEventListener('click', () => preview.clearSelection());
  $('#copy-html').addEventListener('click', () => {
    copyText(currentOutput().html).then(() => showToast('HTML copiado al portapapeles.'), () => showToast('No se pudo copiar.', 'error'));
  });
  $('#copy-markdown').addEventListener('click', () => {
    copyText(currentOutput().markdown).then(() => showToast('Markdown copiado al portapapeles.'), () => showToast('No se pudo copiar.', 'error'));
  });
  $('#download-html').addEventListener('click', () => {
    const output = currentOutput();
    downloadText(output.html, `${fileBase(output)}.html`, 'text/html');
  });
  $('#download-zip').addEventListener('click', handleDownloadZip);
  $('#save-collection').addEventListener('click', handleSaveCollection);
  $('#code-notice-back').addEventListener('click', () => showTab('code'));
  window.addEventListener('resize', () => {
    preview.setScale();
    preview.refresh();
  });
}

renderSampleChips();
bindEvents();
showTab('element');
