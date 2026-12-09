import test from 'node:test';
import assert from 'node:assert/strict';
import { createN8nIntegrationAuth } from './requireN8nIntegration.js';

function authenticate(middleware, authorization) {
  let error;
  let passed = false;
  middleware({ headers: { authorization } }, {}, (nextError) => {
    error = nextError;
    passed = !nextError;
  });
  return { error, passed };
}

test('n8n callback accepts the configured bearer token', () => {
  const secret = 'a'.repeat(32);
  assert.deepEqual(authenticate(createN8nIntegrationAuth(secret), `Bearer ${secret}`), {
    error: undefined,
    passed: true
  });
});

test('n8n callback rejects invalid and unconfigured credentials', () => {
  assert.equal(authenticate(createN8nIntegrationAuth('a'.repeat(32)), 'Bearer wrong').error.status, 401);
  assert.equal(authenticate(createN8nIntegrationAuth(null), 'Bearer anything').error.status, 503);
});
