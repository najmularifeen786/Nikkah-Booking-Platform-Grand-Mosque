import { z } from 'zod';

const mobileSchema = z.string().trim().regex(/^03\d{9}$/, 'Use an 11-digit Pakistani mobile number starting with 03.');

export const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  mobileNumber: mobileSchema,
  email: z.union([z.string().trim().email().max(254), z.literal('')]).optional(),
  password: z.string().min(8).max(128)
}).strict();

export const loginSchema = z.object({
  identifier: z.string().trim().min(3).max(254),
  password: z.string().min(1).max(128)
}).strict();

export function normalizeIdentifier(identifier) {
  const value = identifier.trim();
  return value.includes('@') ? value.toLowerCase() : value.replace(/\D/g, '');
}
