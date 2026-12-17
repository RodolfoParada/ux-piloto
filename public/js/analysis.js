import { INLINE_PROPERTIES, selectionLabel } from './element-export.js';
import { rgbToHex } from './utils.js';

const SKIPPED_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'PATH', 'IFRAME', 'BR']);
const COLOR_DISTANCE_LIMIT = 18;
const MAX_COLOR_PAIRS_SOURCE = 40;
const MAX_FONT_FAMILIES = 2;
const MAX_FONT_SIZES = 8;
const MAX_RADII = 5;
const MAX_ISSUES = 30;
const TOKEN_COLORS = 12;

function parseRgba(value) {
  const match = String(value).match(/rgba?\(([^)]+)\)/);
  if (!match) return null;
  const [red, green, blue, alpha] = match[1].split(/[,\s/]+/).filter(Boolean);
  const parsedAlpha = alpha === undefined ? 1 : alpha.endsWith('%') ? parseFloat(alpha) / 100 : Number(alpha);
  return { r: Number(red), g: Number(green), b: Number(blue), a: parsedAlpha };
}

function hexToRgb(hex) {
  const number = parseInt(hex.slice(1), 16);
  return { r: (number >> 16) & 255, g: (number >> 8) & 255, b: number & 255 };
}

function colorDistance(first, second) {
  return Math.hypot(first.r - second.r, first.g - second.g, first.b - second.b);
}

function primaryFamily(fontFamily) {
  return fontFamily.split(',')[0].replace(/["']/g, '').trim();
}

function addUsage(usages, key, element) {
  const entry = usages.get(key) || { value: key, count: 0, element };
  entry.count += 1;
  usages.set(key, entry);
}

function ranked(usages) {
  return [...usages.values()].sort((first, second) => second.count - first.count);
}

export function collectTokens(doc) {
  const view = doc.defaultView;
  const colors = new Map();
  const fonts = new Map();
  const sizes = new Map();
  const radii = new Map();
  const paddings = new Map();

  doc.body.querySelectorAll('*').forEach((element) => {
    if (SKIPPED_TAGS.has(element.tagName) || element.closest('svg')) return;
    const style = view.getComputedStyle(element);
    if (style.display === 'none') return;

    [style.color, style.backgroundColor].forEach((value) => {
      const rgba = parseRgba(value);
      if (rgba && rgba.a > 0) addUsage(colors, rgbToHex(value), element);
    });
    addUsage(fonts, primaryFamily(style.fontFamily), element);
    addUsage(sizes, style.fontSize, element);
    if (style.borderTopLeftRadius !== '0px') addUsage(radii, style.borderTopLeftRadius, element);
    if (style.paddingTop !== '0px') addUsage(paddings, style.paddingTop, element);
  });

  return {
    colors: ranked(colors),
    fonts: ranked(fonts),
    sizes: ranked(sizes),
    radii: ranked(radii),
    paddings: ranked(paddings),
  };
}

export function findCoherenceIssues(tokens) {
  const issues = [];
  const palette = tokens.colors.slice(0, MAX_COLOR_PAIRS_SOURCE);

  for (let i = 0; i < palette.length; i++) {
    for (let j = i + 1; j < palette.length; j++) {
      if (colorDistance(hexToRgb(palette[i].value), hexToRgb(palette[j].value)) < COLOR_DISTANCE_LIMIT) {
        const weaker = palette[i].count >= palette[j].count ? palette[j] : palette[i];
        issues.push({
          text: `Colores casi iguales: ${palette[i].value} (${palette[i].count} usos) y ${palette[j].value} (${palette[j].count} usos). Conviene unificarlos.`,
          element: weaker.element,
        });
      }
    }
  }

  if (tokens.fonts.length > MAX_FONT_FAMILIES) {
    issues.push({
      text: `Hay ${tokens.fonts.length} tipografías distintas; lo habitual es usar una o dos.`,
      element: tokens.fonts[tokens.fonts.length - 1].element,
    });
  }
  if (tokens.sizes.length > MAX_FONT_SIZES) {
    issues.push({
      text: `Hay ${tokens.sizes.length} tamaños de letra distintos; una escala de 4 a 6 suele bastar.`,
      element: tokens.sizes[tokens.sizes.length - 1].element,
    });
  }
  if (tokens.radii.length > MAX_RADII) {
    issues.push({
      text: `Hay ${tokens.radii.length} radios de borde distintos; reduce el número para mantener la coherencia.`,
      element: tokens.radii[tokens.radii.length - 1].element,
    });
  }

  return issues.slice(0, MAX_ISSUES);
}

function sameClasses(node, classes) {
  const otherClasses = [...node.classList].sort();
  return otherClasses.length === classes.length && otherClasses.every((name, index) => name === classes[index]);
}

export function analyzeComponent(element) {
  const doc = element.ownerDocument;
  const view = doc.defaultView;
  const classes = [...element.classList].sort();
  const name = selectionLabel(element);

  if (!classes.length) {
    return { name, instances: [element], variants: [], canUnify: false };
  }

  const instances = [...doc.querySelectorAll(element.tagName)].filter((node) => sameClasses(node, classes));
  const variants = [];
  for (const property of INLINE_PROPERTIES) {
    const values = [...new Set(instances.map((node) => view.getComputedStyle(node).getPropertyValue(property)))];
    if (values.length > 1) variants.push({ property, values });
  }

  return { name, instances, variants, canUnify: instances.length > 1 };
}

export function componentMarkdown(info) {
  const lines = [`# Componente: ${info.name}`, '', `Aparece ${info.instances.length} vez(es) en la página.`, ''];
  if (info.variants.length) {
    lines.push('## Propiedades que varían entre instancias', '');
    info.variants.forEach((variant) => lines.push(`- \`${variant.property}\`: ${variant.values.join(' · ')}`));
  } else {
    lines.push('Todas las instancias tienen el mismo aspecto visual.');
  }
  return `${lines.join('\n')}\n`;
}

export function tokensToCss(tokens) {
  const lines = [':root {'];
  tokens.colors.slice(0, TOKEN_COLORS).forEach((color, index) => {
    lines.push(`  --color-${index + 1}: ${color.value}; /* ${color.count} usos */`);
  });
  tokens.fonts.slice(0, MAX_FONT_FAMILIES).forEach((font, index) => {
    lines.push(`  --font-${index + 1}: "${font.value}", sans-serif;`);
  });
  tokens.sizes.slice(0, MAX_FONT_SIZES).forEach((size, index) => {
    lines.push(`  --text-${index + 1}: ${size.value};`);
  });
  tokens.radii.slice(0, MAX_RADII).forEach((radius, index) => {
    lines.push(`  --radius-${index + 1}: ${radius.value};`);
  });
  lines.push('}');
  return `${lines.join('\n')}\n`;
}

export function buildAgentBrief({ url, title, tokens, issues }) {
  const colorLines = tokens.colors.slice(0, TOKEN_COLORS).map((color) => `- ${color.value} (${color.count} usos)`);
  const fontLines = tokens.fonts.slice(0, MAX_FONT_FAMILIES).map((font) => `- ${font.value}`);
  const issueLines = issues.length ? issues.map((issue) => `- ${issue.text}`) : ['- Sin incoherencias detectadas.'];
  return [
    `# Brief de diseño: ${title || url}`,
    '',
    `Fuente: ${url}`,
    '',
    '## Paleta de colores',
    ...colorLines,
    '',
    '## Tipografías',
    ...fontLines,
    '',
    '## Incoherencias a revisar',
    ...issueLines,
    '',
    '## Instrucciones para el agente',
    '- Usa las variables de `tokens.css` en lugar de valores fijos.',
    '- Reproduce la estructura de `index.html` manteniendo los mismos espaciados y jerarquía.',
    '- Mantén la paleta y las tipografías indicadas; no introduzcas colores nuevos sin motivo.',
    '',
  ].join('\n');
}
