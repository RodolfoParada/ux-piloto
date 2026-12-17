export function el(tag, attributes = {}, children = []) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value === undefined || value === null || value === false) continue;
    if (name === 'class') node.className = value;
    else if (name === 'text') node.textContent = value;
    else if (name === 'value') node.value = value;
    else if (name.startsWith('on') && typeof value === 'function') node.addEventListener(name.slice(2), value);
    else node.setAttribute(name, value === true ? '' : String(value));
  }
  node.append(...[].concat(children).filter((child) => child !== null && child !== undefined && child !== false));
  return node;
}

export function clear(node) {
  node.replaceChildren();
}

export function emptyState({ icon, title, text, children = [] }) {
  return el('div', { class: 'empty-state' }, [
    el('span', { class: 'empty-state-icon', 'aria-hidden': 'true', text: icon }),
    el('h3', { text: title }),
    text ? el('p', { text }) : null,
    ...children,
  ]);
}
