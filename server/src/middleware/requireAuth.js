import { Session } from '../models/Session.js';
import { User } from '../models/User.js';
import { env } from '../config/env.js';
import { hashToken } from '../utils/crypto.js';
import { HttpError } from '../utils/httpError.js';

export async function requireAuth(req, _res, next) {
  try {
    const token = req.cookies[env.sessionCookieName];
    if (!token) throw new HttpError(401, 'Authentication required.');

    const session = await Session.findOne({
      tokenHash: hashToken(token),
      expiresAt: { $gt: new Date() }
    }).select('+tokenHash');
    if (!session) throw new HttpError(401, 'Session expired. Please sign in again.');

    const user = await User.findById(session.user);
    if (!user || !user.isActive) {
      await Session.deleteOne({ _id: session._id });
      throw new HttpError(401, 'Account is unavailable.');
    }

    req.user = user;
    req.session = session;
    next();
  } catch (error) {
    next(error);
  }
}

export function requireRoles(...roles) {
  return function checkRole(req, _res, next) {
    if (!req.user) return next(new HttpError(401, 'Authentication required.'));
    if (!roles.includes(req.user.role)) return next(new HttpError(403, 'You do not have permission to perform this action.'));
    next();
  };
}

export const requireAdmin = requireRoles('Admin');
