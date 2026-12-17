const net = require('node:net');

const LOCAL_HOSTNAMES = new Set(['localhost', 'localhost.localdomain']);

class UrlError extends Error {}

function isPrivateIpv4(host) {
  const [first, second] = host.split('.').map(Number);
  return (
    first === 0 ||
    first === 10 ||
    first === 127 ||
    (first === 169 && second === 254) ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168)
  );
}

function isPrivateAddress(host) {
  const version = net.isIP(host);
  if (version === 4) {
    return isPrivateIpv4(host);
  }
  if (version === 6) {
    return host === '::1' || /^(fc|fd|fe80)/i.test(host);
  }
  return false;
}

const SCHEME_PATTERN = /^[a-z][a-z0-9+.-]*:\/\//i;

function withDefaultScheme(input) {
  const raw = String(input ?? '').trim();
  return SCHEME_PATTERN.test(raw) ? raw : `https://${raw}`;
}

function parseTargetUrl(input, { allowPrivate = false } = {}) {
  let url;
  try {
    url = new URL(withDefaultScheme(input));
  } catch {
    throw new UrlError('La URL no es válida.');
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new UrlError('Solo se admiten URLs que empiecen por http:// o https://.');
  }

  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!allowPrivate && (LOCAL_HOSTNAMES.has(host) || isPrivateAddress(host))) {
    throw new UrlError('No se pueden capturar direcciones locales o privadas.');
  }

  return url;
}

module.exports = { parseTargetUrl, UrlError };
