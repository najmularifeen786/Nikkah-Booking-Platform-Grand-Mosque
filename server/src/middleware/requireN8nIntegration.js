import { timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';
import { HttpError } from '../utils/httpError.js';

export function createN8nIntegrationAuth(secret) {
  return function requireN8nIntegration(req, _res, next) {
    if (!secret) return next(new HttpError(503, 'n8n integration authentication is not configured.'));
    const authorization = req.headers?.authorization || '';
    const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
    const actual = Buffer.from(token);
    const expected = Buffer.from(secret);
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      return next(new HttpError(401, 'Invalid integration credentials.'));
    }
    return next();
  };
}

export const requireN8nIntegration = createN8nIntegrationAuth(env.n8nIntegrationSecret);
