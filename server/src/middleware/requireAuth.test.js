import test from 'node:test';
import assert from 'node:assert/strict';
import { requireAdmin } from './requireAuth.js';

function authorize(role) {
  let error;
  let passed = false;
  requireAdmin({ user: { role } }, {}, (nextError) => {
    error = nextError;
    passed = !nextError;
  });
  return { error, passed };
}

test('Admin passes the admin authorization guard', () => {
  assert.deepEqual(authorize('Admin'), { error: undefined, passed: true });
});

test('Applicant is denied by the admin authorization guard', () => {
  const result = authorize('Applicant');
  assert.equal(result.passed, false);
  assert.equal(result.error.status, 403);
});
