import assert from 'node:assert/strict';
import test from 'node:test';
import { inspectFreshBody, inspectItsGlossaryBody, inspectTargetIdentity } from './readiness-checks.mjs';

test('ITS readiness requires the exact HTTPS host, document path, and glossary page identity', () => {
  assert.deepEqual(
    inspectTargetIdentity('its', 'https://its.1c.ru/db/erp26doc#bookmark:Glossary:Glossary', '22. Глоссарий :: ERP 2.6'),
    { ok: true, reason: 'target-identity-confirmed' },
  );
  assert.equal(inspectTargetIdentity('its', 'https://evil.example/db/erp26doc', '22. Глоссарий').reason, 'unexpected-host');
  assert.equal(inspectTargetIdentity('its', 'http://its.1c.ru/db/erp26doc', '22. Глоссарий').reason, 'unexpected-host');
  assert.equal(inspectTargetIdentity('its', 'https://its.1c.ru:8443/db/erp26doc', '22. Глоссарий').reason, 'unexpected-port');
  assert.equal(inspectTargetIdentity('its', 'https://its.1c.ru:443/db/erp26doc', '22. Глоссарий').ok, true);
  assert.equal(inspectTargetIdentity('its', 'https://its.1c.ru/db/other', '22. Глоссарий').reason, 'unexpected-path');
  assert.equal(inspectTargetIdentity('its', 'https://its.1c.ru/db/erp26doc', 'Домашняя страница').reason, 'unexpected-page-title');
});

test('ITS readiness fails closed unless the glossary iframe returns a populated expected table', () => {
  assert.equal(inspectItsGlossaryBody({ frameStatus: 401, rowCount: 0, headers: [] }).reason, 'glossary-frame-http-401');
  assert.equal(inspectItsGlossaryBody({ frameStatus: 200, rowCount: 0, headers: [] }).reason, 'authenticated-glossary-rows-unavailable');
  assert.deepEqual(
    inspectItsGlossaryBody({ frameStatus: 200, rowCount: 2, headers: ['Термин', 'Определение'] }),
    { ok: true, reason: 'authenticated-glossary-body-confirmed' },
  );
});

test('Fresh readiness requires its exact HTTPS host, /my app route, and expected page identity', () => {
  assert.deepEqual(
    inspectTargetIdentity('fresh', 'https://edu.1cfresh.com/my', 'My Applications'),
    { ok: true, reason: 'target-identity-confirmed' },
  );
  assert.equal(inspectTargetIdentity('fresh', 'https://edu.1cfresh.com/login', '1C Fresh').reason, 'login-required');
  assert.equal(inspectTargetIdentity('fresh', 'https://other.example/my', 'My Applications').reason, 'unexpected-host');
  assert.equal(inspectTargetIdentity('fresh', 'https://edu.1cfresh.com:8443/my', 'My Applications').reason, 'unexpected-port');
  assert.equal(inspectTargetIdentity('fresh', 'https://edu.1cfresh.com:443/my', 'My Applications').ok, true);
  assert.equal(inspectTargetIdentity('fresh', 'https://edu.1cfresh.com/my', 'Главная').reason, 'unexpected-page-title');
});

test('Fresh readiness requires a successful app response, body, and no visible login form', () => {
  assert.deepEqual(
    inspectFreshBody({ responseStatus: 200, bodyVisible: true, loginFormVisible: false }),
    { ok: true, reason: 'authenticated-fresh-body-confirmed' },
  );
  assert.equal(inspectFreshBody({ responseStatus: 200, bodyVisible: true, loginFormVisible: true }).reason, 'login-required');
  assert.equal(inspectFreshBody({ responseStatus: 401, bodyVisible: true, loginFormVisible: false }).reason, 'fresh-page-not-http-200');
  assert.equal(inspectFreshBody({ responseStatus: 200, bodyVisible: false, loginFormVisible: false }).reason, 'fresh-app-body-unavailable');
});
