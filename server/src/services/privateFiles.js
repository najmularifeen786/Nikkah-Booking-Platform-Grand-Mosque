import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fileTypeFromBuffer } from 'file-type';
import { HttpError } from '../utils/httpError.js';

const allowedTypes = new Map([
  ['application/pdf', 'pdf'],
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp']
]);
const privateStorageDirectory = resolve(fileURLToPath(new URL('../../storage/private/', import.meta.url)));

const storageCategories = new Set(['payment-proofs', 'identity-documents', 'certificates']);

export async function storePrivateFile(file, category, requiredLabel) {
  if (!storageCategories.has(category)) throw new Error('Unsupported private file storage category.');
  if (!file?.buffer?.length) throw new HttpError(400, `${requiredLabel} file is required.`);
  const detected = await fileTypeFromBuffer(file.buffer);
  const extension = detected && allowedTypes.get(detected.mime);
  if (!extension) {
    throw new HttpError(400, `${requiredLabel} must be a PDF, JPEG, PNG, or WebP file.`);
  }

  const categoryDirectory = resolve(join(privateStorageDirectory, category));
  await mkdir(categoryDirectory, { recursive: true, mode: 0o700 });
  const storageKey = `${randomUUID()}.${extension}`;
  const absolutePath = resolve(join(categoryDirectory, storageKey));
  if (!absolutePath.startsWith(`${categoryDirectory}\\`) && !absolutePath.startsWith(`${categoryDirectory}/`)) {
    throw new Error('Resolved private file path is outside its storage category.');
  }
  await writeFile(absolutePath, file.buffer, { flag: 'wx', mode: 0o600 });
  return {
    storageKey,
    absolutePath,
    mimeType: detected.mime,
    sizeBytes: file.size
  };
}

export function resolvePrivateFile(storageKey, category) {
  if (
    !storageCategories.has(category) ||
    !/^[\da-f-]{36}\.(pdf|jpg|png|webp)$/.test(storageKey || '')
  ) {
    throw new HttpError(404, 'Private file not found.');
  }
  return resolve(join(privateStorageDirectory, category, storageKey));
}

export async function removePrivateFile(storageKey, category) {
  if (!storageKey) return;
  await unlink(resolvePrivateFile(storageKey, category)).catch((error) => {
    if (error.code !== 'ENOENT') throw error;
  });
}

export async function storePaymentProof(file) {
  return storePrivateFile(file, 'payment-proofs', 'Payment proof');
}

export function resolvePaymentProof(storageKey) {
  return resolvePrivateFile(storageKey, 'payment-proofs');
}

export async function removeStoredProof(storageKey) {
  return removePrivateFile(storageKey, 'payment-proofs');
}
