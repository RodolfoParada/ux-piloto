function serializeRenderedPage(removeOverlays) {
  const doc = document;

  const removeBlockingOverlays = () => {
    const view = doc.defaultView;
    const viewportArea = view.innerWidth * view.innerHeight;
    doc.querySelectorAll('dialog[open], [role="dialog"], [aria-modal="true"]').forEach((node) => node.remove());
    doc.querySelectorAll('body *').forEach((node) => {
      if (getComputedStyle(node).position !== 'fixed') return;
      const rect = node.getBoundingClientRect();
      if (rect.width * rect.height >= viewportArea * 0.2) node.remove();
    });
  };
  if (removeOverlays) removeBlockingOverlays();

  const MAX_SVGS = 120;
  const MAX_BACKGROUNDS = 300;
  const MAX_SVG_BYTES = 200 * 1024;

  const sheetNodes = doc.querySelectorAll('style, link[rel~="stylesheet"]');
  const clone = doc.documentElement.cloneNode(true);
  const cloneSheetNodes = clone.querySelectorAll('style, link[rel~="stylesheet"]');
  const sheets = [];

  cloneSheetNodes.forEach((cloneNode, index) => {
    const liveNode = sheetNodes[index];
    const ref = sheets.length;
    const placeholder = doc.createElement('style');
    placeholder.setAttribute('data-ux-ref', String(ref));
    if (cloneNode.hasAttribute('media')) {
      placeholder.setAttribute('media', cloneNode.getAttribute('media'));
    }
    if (liveNode.tagName === 'LINK') {
      sheets.push({ ref, href: liveNode.href, text: '' });
    } else {
      const rules = liveNode.sheet ? Array.from(liveNode.sheet.cssRules).map((rule) => rule.cssText) : [];
      sheets.push({ ref, href: null, text: rules.length ? rules.join('\n') : liveNode.textContent });
    }
    cloneNode.replaceWith(placeholder);
  });

  clone
    .querySelectorAll('script, noscript, base, iframe, link[rel~="preload"], link[rel~="prefetch"], link[rel~="modulepreload"], meta[http-equiv="refresh"]')
    .forEach((node) => node.remove());

  clone.querySelectorAll('*').forEach((node) => {
    for (const attribute of Array.from(node.attributes)) {
      if (attribute.name.startsWith('on') || attribute.name === 'integrity' || attribute.name === 'nonce') {
        node.removeAttribute(attribute.name);
      }
    }
  });

  const absolute = (value) => new URL(value, doc.baseURI).href;
  clone.querySelectorAll('[src], [href], [poster]').forEach((node) => {
    for (const name of ['src', 'href', 'poster']) {
      if (!node.hasAttribute(name)) continue;
      const value = node.getAttribute(name).trim();
      if (/^(javascript:|mailto:|tel:|#)/i.test(value)) {
        if (/^javascript:/i.test(value)) node.removeAttribute(name);
        continue;
      }
      if (value.startsWith('data:') || value === '') continue;
      try {
        node.setAttribute(name, absolute(value));
      } catch {
        node.removeAttribute(name);
      }
    }
  });

  clone.querySelectorAll('[style]').forEach((node) => {
    const absoluteStyle = node.getAttribute('style').replace(/url\((['"]?)(.*?)\1\)/g, (match, _quote, value) => {
      if (!value || value.startsWith('data:')) return match;
      try {
        return `url("${absolute(value)}")`;
      } catch {
        return match;
      }
    });
    node.setAttribute('style', absoluteStyle);
  });

  const liveImages = doc.querySelectorAll('img');
  clone.querySelectorAll('img').forEach((node, index) => {
    const live = liveImages[index];
    const current = live && (live.currentSrc || live.src);
    if (current) node.setAttribute('src', current);
    node.removeAttribute('srcset');
    node.removeAttribute('sizes');
    node.removeAttribute('loading');
  });

  clone.querySelectorAll('source[srcset]').forEach((node) => {
    const absoluteSet = node
      .getAttribute('srcset')
      .split(',')
      .map((entry) => {
        const [url, descriptor] = entry.trim().split(/\s+/);
        return [absolute(url), descriptor].filter(Boolean).join(' ');
      });
    node.setAttribute('srcset', absoluteSet.join(', '));
  });

  const images = [];
  const seenImages = new Set();
  doc.querySelectorAll('img').forEach((img) => {
    const url = img.currentSrc || img.src;
    if (!url || url.startsWith('data:') || seenImages.has(url)) return;
    seenImages.add(url);
    images.push({ url, alt: img.alt || '', width: img.naturalWidth, height: img.naturalHeight });
  });

  const backgrounds = [];
  const seenBackgrounds = new Set();
  const urlPattern = /url\((['"]?)(.*?)\1\)/g;
  doc.querySelectorAll('body *').forEach((node) => {
    if (backgrounds.length >= MAX_BACKGROUNDS) return;
    const backgroundImage = getComputedStyle(node).backgroundImage;
    if (!backgroundImage || backgroundImage === 'none') return;
    for (const match of backgroundImage.matchAll(urlPattern)) {
      const url = match[2];
      if (url.startsWith('data:') || seenBackgrounds.has(url)) continue;
      seenBackgrounds.add(url);
      backgrounds.push({ url, alt: '', width: 0, height: 0 });
    }
  });

  const svgs = [];
  doc.querySelectorAll('svg').forEach((svg) => {
    if (svgs.length >= MAX_SVGS || svg.parentElement.closest('svg')) return;
    const box = svg.getBoundingClientRect();
    if (box.width === 0 || box.height === 0) return;
    const markup = svg.outerHTML.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
    if (markup.length > MAX_SVG_BYTES) return;
    svgs.push({
      markup,
      label: svg.getAttribute('aria-label') || svg.id || svg.getAttribute('class') || `icono-${svgs.length + 1}`,
      width: Math.round(box.width),
      height: Math.round(box.height),
    });
  });

  return {
    title: doc.title,
    htmlAttributes: Array.from(doc.documentElement.attributes).map((attr) => [attr.name, attr.value]),
    html: clone.outerHTML,
    stylesheets: sheets,
    assets: { images, backgrounds, svgs },
    nodeCount: doc.getElementsByTagName('*').length,
  };
}

module.exports = { serializeRenderedPage };
