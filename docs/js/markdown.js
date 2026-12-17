const SKIPPED_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'IFRAME', 'INPUT', 'SELECT']);
const BLOCK_TAGS = new Set(['DIV', 'P', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'MAIN', 'NAV', 'ASIDE', 'FIGURE', 'FIGCAPTION', 'FORM', 'LABEL', 'HTML', 'BODY', 'LI', 'DL', 'DT', 'DD']);

function collapse(text) {
  return text.replace(/\s+/g, ' ');
}

function isHidden(node) {
  const style = node.ownerDocument.defaultView.getComputedStyle(node);
  return style.display === 'none' || style.visibility === 'hidden' || node.getAttribute('aria-hidden') === 'true';
}

function childrenMarkdown(node) {
  return Array.from(node.childNodes).map(convert).join('');
}

function listMarkdown(node) {
  const ordered = node.tagName === 'OL';
  const items = Array.from(node.children).filter((child) => child.tagName === 'LI');
  const lines = items.map((item, index) => {
    const marker = ordered ? `${index + 1}. ` : '- ';
    const content = childrenMarkdown(item).trim().replace(/\n{2,}/g, '\n').replace(/\n/g, `\n${' '.repeat(marker.length)}`);
    return `${marker}${content}`;
  });
  return `\n\n${lines.join('\n')}\n\n`;
}

function tableMarkdown(node) {
  const rows = Array.from(node.querySelectorAll('tr')).map((row) =>
    Array.from(row.children).map((cell) => collapse(cell.textContent).trim().replace(/\|/g, '\\|'))
  );
  if (!rows.length) return '';
  const width = Math.max(...rows.map((row) => row.length));
  const pad = (row) => Array.from({ length: width }, (_, index) => row[index] || '');
  const [header, ...body] = rows.map(pad);
  const divider = Array(width).fill('---');
  const lines = [header, divider, ...body].map((row) => `| ${row.join(' | ')} |`);
  return `\n\n${lines.join('\n')}\n\n`;
}

function convert(node) {
  if (node.nodeType === Node.TEXT_NODE) {
    return collapse(node.textContent);
  }
  if (node.nodeType !== Node.ELEMENT_NODE || SKIPPED_TAGS.has(node.tagName) || isHidden(node)) {
    return '';
  }

  const tag = node.tagName;
  const headingLevel = Number(tag.match(/^H([1-6])$/)?.[1]);
  if (headingLevel) {
    return `\n\n${'#'.repeat(headingLevel)} ${childrenMarkdown(node).trim()}\n\n`;
  }
  if (BLOCK_TAGS.has(tag)) {
    return `\n${childrenMarkdown(node)}\n`;
  }

  switch (tag) {
    case 'P':
      return `\n\n${childrenMarkdown(node).trim()}\n\n`;
    case 'BR':
      return '  \n';
    case 'HR':
      return '\n\n---\n\n';
    case 'STRONG':
    case 'B': {
      const text = childrenMarkdown(node).trim();
      return text ? `**${text}**` : '';
    }
    case 'EM':
    case 'I': {
      const text = childrenMarkdown(node).trim();
      return text ? `*${text}*` : '';
    }
    case 'CODE':
      return node.parentElement?.tagName === 'PRE' ? node.textContent : `\`${node.textContent.trim()}\``;
    case 'PRE':
      return `\n\n\`\`\`\n${node.textContent.replace(/\n+$/, '')}\n\`\`\`\n\n`;
    case 'A': {
      const text = childrenMarkdown(node).trim() || node.getAttribute('aria-label') || node.href;
      return node.href ? `[${text}](${node.href})` : text;
    }
    case 'IMG':
      return node.src ? `![${node.alt || ''}](${node.src})` : '';
    case 'UL':
    case 'OL':
      return listMarkdown(node);
    case 'BLOCKQUOTE':
      return `\n\n${childrenMarkdown(node).trim().split('\n').map((line) => `> ${line}`).join('\n')}\n\n`;
    case 'TABLE':
      return tableMarkdown(node);
    case 'BUTTON':
      return `\n${childrenMarkdown(node).trim()}\n`;
    default:
      return childrenMarkdown(node);
  }
}

export function domToMarkdown(root) {
  return convert(root)
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .concat('\n');
}
