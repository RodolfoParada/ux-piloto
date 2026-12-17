export const INLINE_PROPERTIES = [
  'display', 'position', 'top', 'right', 'bottom', 'left', 'z-index', 'box-sizing',
  'width', 'min-width', 'max-width', 'height', 'min-height', 'max-height', 'overflow',
  'margin', 'padding', 'border', 'border-radius', 'box-shadow', 'opacity',
  'background-color', 'background-image', 'background-size', 'background-position',
  'color', 'font-family', 'font-size', 'font-weight', 'font-style', 'line-height',
  'letter-spacing', 'text-align', 'text-transform', 'text-decoration', 'white-space',
  'flex-direction', 'flex-wrap', 'justify-content', 'align-items', 'gap',
  'grid-template-columns', 'grid-template-rows',
];

const SKIPPED_TAGS = ['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE'];

function computedStyleOf(node) {
  return node.ownerDocument.defaultView.getComputedStyle(node);
}

function selectorFor(element) {
  if (element.id) return `#${CSS.escape(element.id)}`;
  const parts = [];
  let node = element;
  while (node && node.nodeType === Node.ELEMENT_NODE && node.tagName !== 'HTML') {
    const siblings = Array.from(node.parentElement?.children || []).filter((child) => child.tagName === node.tagName);
    const index = siblings.indexOf(node) + 1;
    parts.unshift(`${node.tagName.toLowerCase()}${siblings.length > 1 ? `:nth-of-type(${index})` : ''}`);
    node = node.parentElement;
  }
  return parts.join(' > ');
}

function declarationsFor(computed) {
  return INLINE_PROPERTIES.map((property) => {
    const value = computed.getPropertyValue(property);
    return value ? `${property}: ${value};` : null;
  })
    .filter(Boolean)
    .join(' ');
}

export function elementToInlineHtml(element) {
  const clone = element.cloneNode(true);
  const liveNodes = [element, ...element.querySelectorAll('*')];
  const cloneNodes = [clone, ...clone.querySelectorAll('*')];

  cloneNodes.forEach((cloneNode, index) => {
    if (SKIPPED_TAGS.includes(cloneNode.tagName)) {
      cloneNode.remove();
      return;
    }
    const computed = computedStyleOf(liveNodes[index]);
    cloneNode.setAttribute('style', declarationsFor(computed));
    cloneNode.removeAttribute('contenteditable');
  });

  return clone.outerHTML;
}

export function elementToCss(element, className = 'elemento') {
  const computed = computedStyleOf(element);
  const declarations = INLINE_PROPERTIES.map((property) => {
    const value = computed.getPropertyValue(property);
    return value ? `  ${property}: ${value};` : null;
  }).filter(Boolean);
  return `/* Selector original: ${selectorFor(element)} */\n.${className} {\n${declarations.join('\n')}\n}\n`;
}

export function pageToHtml(doc) {
  const clone = doc.documentElement.cloneNode(true);
  clone.querySelectorAll('[contenteditable]').forEach((node) => node.removeAttribute('contenteditable'));
  return `<!DOCTYPE html>\n${clone.outerHTML}`;
}

export function collectAssetUrls(root) {
  const urls = new Set();
  root.querySelectorAll('img[src]').forEach((img) => {
    if (!img.src.startsWith('data:')) urls.add(img.src);
  });
  const nodes = [root, ...root.querySelectorAll('*')];
  const pattern = /url\((['"]?)(.*?)\1\)/g;
  nodes.forEach((node) => {
    const backgroundImage = computedStyleOf(node).backgroundImage;
    for (const match of backgroundImage.matchAll(pattern)) {
      if (match[2] && !match[2].startsWith('data:')) urls.add(match[2]);
    }
  });
  return [...urls];
}

export { computedStyleOf };

export function selectionLabel(element) {
  const classes = typeof element.className === 'string' ? element.className.trim().split(/\s+/).filter(Boolean) : [];
  return classes.length ? `${element.tagName.toLowerCase()}.${classes[0]}` : element.tagName.toLowerCase();
}
