import test from 'node:test';
import assert from 'node:assert/strict';
import { decryptPii, encryptPii, createBlindIndex, createOpaqueToken, hashToken } from '../utils/crypto.js';
import { loginSchema, normalizeIdentifier, registerSchema } from './authSchemas.js';

test('registration accepts optional email and rejects public role assignment', () => {
  const input = registerSchema.parse({
    fullName: 'Test Applicant',
    mobileNumber: '03001234567',
    password: 'a-secure-password'
  });
  assert.equal(input.fullName, 'Test Applicant');
  assert.throws(() => registerSchema.parse({
    fullName: 'Test Applicant',
    mobileNumber: '03001234567',
    password: 'a-secure-password',
    role: 'Admin'
  }));
});

test('registration rejects invalid Pakistani mobile numbers and short passwords', () => {
  assert.throws(() => registerSchema.parse({
    fullName: 'Test Applicant',
    mobileNumber: '12345',
    password: 'short'
  }));
});

test('login normalizes email and mobile identifiers', () => {
  assert.deepEqual(loginSchema.parse({ identifier: ' TEST@EXAMPLE.COM ', password: 'password' }), {
    identifier: 'TEST@EXAMPLE.COM',
    password: 'password'
  });
  assert.equal(normalizeIdentifier(' TEST@EXAMPLE.COM '), 'test@example.com');
  assert.equal(normalizeIdentifier('0300-123-4567'), '03001234567');
});

test('session tokens are opaque and only the digest is stored', () => {
  const token = createOpaqueToken();
  assert.notEqual(hashToken(token), token);
  assert.equal(hashToken(token).length, 64);
});

test('encrypted PII can be decrypted and has a stable lookup index', () => {
  const key = Buffer.from('0123456789abcdef0123456789abcdef').toString('base64');
  const encrypted = encryptPii('35202-1234567-1', key);
  assert.equal(decryptPii(encrypted, key), '35202-1234567-1');
  assert.equal(createBlindIndex('35202-1234567-1', key), createBlindIndex('35202-1234567-1', key));
  assert.throws(() => decryptPii(encrypted, Buffer.alloc(32, 1).toString('base64')));
});
