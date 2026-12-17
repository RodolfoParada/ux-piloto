import { el, clear, emptyState } from './dom.js';
import { collectTokens, findCoherenceIssues, analyzeComponent } from './analysis.js';

function swatch(color) {
  return el('li', { class: 'token-item' }, [
    el('span', { class: 'swatch', style: `background:${color.value}`, 'aria-hidden': 'true' }),
    el('code', { text: color.value }),
    el('span', { class: 'resource-sub', text: `${color.count} usos` }),
  ]);
}

function tokenList(title, items, format) {
  return el('section', { class: 'system-section' }, [
    el('h4', { class: 'panel-subheading', text: title }),
    el('ul', { class: 'token-list' }, items.map(format)),
  ]);
}

function coherenceSection(issues, onHighlight) {
  if (!issues.length) {
    return el('section', { class: 'system-section' }, [
      el('h3', { class: 'panel-heading', text: 'Coherencia' }),
      el('p', { class: 'panel-hint', text: 'No se han detectado incoherencias en colores, tipografías ni espaciados.' }),
    ]);
  }
  return el('section', { class: 'system-section' }, [
    el('h3', { class: 'panel-heading', text: `Coherencia (${issues.length})` }),
    el('ul', { class: 'issue-list' }, issues.map((issue) =>
      el('li', { class: 'issue-item' }, [
        el('span', { text: issue.text }),
        el('button', { type: 'button', class: 'btn btn-ghost btn-small', text: 'Ver', onclick: () => onHighlight(issue.element) }),
      ])
    )),
  ]);
}

function componentSection(selected, onSaveComponent) {
  if (!selected) {
    return el('section', { class: 'system-section' }, [
      el('h3', { class: 'panel-heading', text: 'Componentes' }),
      el('p', { class: 'panel-hint', text: 'Selecciona un elemento con clases (una tarjeta, un botón…) para detectar sus instancias repetidas en la página.' }),
    ]);
  }
  const info = analyzeComponent(selected);
  const children = [
    el('h3', { class: 'panel-heading', text: `Componente: ${info.name}` }),
    el('p', { class: 'panel-hint', text: `Aparece ${info.instances.length} vez(es) en la página.` }),
  ];
  if (info.variants.length) {
    children.push(el('ul', { class: 'issue-list' }, info.variants.map((variant) =>
      el('li', { class: 'issue-item' }, [el('code', { text: variant.property }), el('span', { class: 'resource-sub', text: variant.values.join(' · ') })])
    )));
  } else if (info.canUnify) {
    children.push(el('p', { class: 'panel-hint', text: 'Todas las instancias tienen el mismo aspecto visual.' }));
  }
  if (info.canUnify) {
    children.push(el('button', { type: 'button', class: 'btn btn-secondary', text: 'Guardar componente', onclick: () => onSaveComponent(selected, info) }));
  } else {
    children.push(el('p', { class: 'panel-hint', text: 'Este elemento solo aparece una vez, así que no hay nada que unificar.' }));
  }
  return el('section', { class: 'system-section' }, children);
}

export function renderSystemPanel(container, { doc, capture, selected, onHighlight, onSaveSystem, onSaveComponent }) {
  clear(container);
  if (!capture || !doc) {
    container.append(emptyState({ icon: '◇', title: 'Sin sistema de diseño todavía', text: 'Captura una web para extraer su paleta, tipografías y componentes.' }));
    return;
  }

  const tokens = collectTokens(doc);
  const issues = findCoherenceIssues(tokens);

  container.append(
    el('section', { class: 'system-section' }, [
      el('h3', { class: 'panel-heading', text: 'Tokens de diseño' }),
      tokenList('Paleta', tokens.colors.slice(0, 12), swatch),
      tokenList('Tipografías', tokens.fonts.slice(0, 3), (font) =>
        el('li', { class: 'token-item', text: `${font.value} · ${font.count} usos` })
      ),
      tokenList('Tamaños de letra', tokens.sizes.slice(0, 8), (size) =>
        el('li', { class: 'token-item', text: `${size.value} · ${size.count} usos` })
      ),
      el('button', { type: 'button', class: 'btn btn-secondary', text: 'Guardar sistema de diseño', onclick: () => onSaveSystem(tokens, issues) }),
    ]),
    coherenceSection(issues, onHighlight),
    componentSection(selected, onSaveComponent)
  );
}
