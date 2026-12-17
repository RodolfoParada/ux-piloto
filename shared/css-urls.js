(function (root) {
  const URL_FUNCTION = /url\(\s*(['"]?)([^'")]+?)\1\s*\)/g;
  const UNTOUCHED_PREFIXES = ['data:', '#', 'javascript:', 'about:'];

  function escapeCssUrl(url) {
    return url.replace(/[\s"'()\\<>]/g, (char) => encodeURIComponent(char));
  }

  function absolutizeCssUrls(cssText, baseUrl) {
    return cssText.replace(URL_FUNCTION, (match, _quote, rawValue) => {
      const value = rawValue.trim();
      if (!value || UNTOUCHED_PREFIXES.some((prefix) => value.startsWith(prefix))) {
        return match;
      }
      try {
        return `url(${escapeCssUrl(new URL(value, baseUrl).href)})`;
      } catch {
        return match;
      }
    });
  }

  const api = { absolutizeCssUrls };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.CssUrls = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
