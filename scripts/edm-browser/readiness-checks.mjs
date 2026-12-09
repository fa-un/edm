import { targets } from './targets.mjs';

export function inspectTargetIdentity(name, urlValue, title) {
  const target = targets[name];
  if (!target) return { ok: false, reason: 'unknown-target' };

  let actual;
  try {
    actual = new URL(urlValue);
  } catch {
    return { ok: false, reason: 'invalid-final-url' };
  }

  if (actual.protocol !== 'https:' || actual.hostname !== target.host) {
    return { ok: false, reason: 'unexpected-host' };
  }
  if (actual.port !== '') {
    return { ok: false, reason: 'unexpected-port' };
  }

  if (name === 'fresh' && actual.pathname === '/login') {
    return { ok: false, reason: 'login-required' };
  }

  if (actual.pathname !== target.path) {
    return { ok: false, reason: 'unexpected-path' };
  }

  if (name === 'its' && !title.includes(target.pageMarker)) {
    return { ok: false, reason: 'unexpected-page-title' };
  }

  if (name === 'fresh' && title !== target.pageTitle) {
    return { ok: false, reason: 'unexpected-page-title' };
  }

  return { ok: true, reason: 'target-identity-confirmed' };
}

export function inspectItsGlossaryBody({ frameStatus, rowCount, headers }) {
  if (frameStatus === 401) {
    return { ok: false, reason: 'glossary-frame-http-401' };
  }
  if (frameStatus !== 200) {
    return { ok: false, reason: 'glossary-frame-not-http-200' };
  }

  const normalizedHeaders = new Set(headers.map((header) => header.trim()));
  if (rowCount < 2 || !normalizedHeaders.has('Термин') || !normalizedHeaders.has('Определение')) {
    return { ok: false, reason: 'authenticated-glossary-rows-unavailable' };
  }

  return { ok: true, reason: 'authenticated-glossary-body-confirmed' };
}

export function inspectFreshBody({ responseStatus, bodyVisible, loginFormVisible }) {
  if (responseStatus !== 200) {
    return { ok: false, reason: 'fresh-page-not-http-200' };
  }
  if (loginFormVisible) {
    return { ok: false, reason: 'login-required' };
  }
  if (!bodyVisible) {
    return { ok: false, reason: 'fresh-app-body-unavailable' };
  }

  return { ok: true, reason: 'authenticated-fresh-body-confirmed' };
}
