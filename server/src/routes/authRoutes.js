import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';
import { Session } from '../models/Session.js';
import { User } from '../models/User.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { createOpaqueToken, hashToken } from '../utils/crypto.js';
import { HttpError } from '../utils/httpError.js';
import { loginSchema, normalizeIdentifier, registerSchema } from '../validation/authSchemas.js';

const router = Router();
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { message: 'Too many authentication attempts. Try again in 15 minutes.' }
});

function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: env.nodeEnv === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: env.sessionTtlDays * 24 * 60 * 60 * 1000
  };
}

async function createSession(user, res) {
  const token = createOpaqueToken();
  const expiresAt = new Date(Date.now() + env.sessionTtlDays * 24 * 60 * 60 * 1000);
  await Session.create({ user: user._id, tokenHash: hashToken(token), expiresAt });
  res.cookie(env.sessionCookieName, token, sessionCookieOptions());
}

function userResponse(user) {
  return {
    _id: user._id,
    fullName: user.fullName,
    mobileNumber: user.mobileNumber,
    email: user.email,
    role: user.role
  };
}

router.post('/register', authLimiter, asyncHandler(async (req, res) => {
  const input = registerSchema.parse(req.body);
  const normalizedMobile = input.mobileNumber.replace(/\D/g, '');
  const normalizedEmail = input.email?.trim().toLowerCase() || undefined;
  const passwordHash = await bcrypt.hash(input.password, 12);

  const user = await User.create({
    fullName: input.fullName,
    mobileNumber: input.mobileNumber,
    normalizedMobile,
    email: normalizedEmail || null,
    normalizedEmail,
    passwordHash,
    role: 'Applicant'
  });
  await createSession(user, res);
  res.status(201).json({ user: userResponse(user) });
}));

router.post('/login', authLimiter, asyncHandler(async (req, res) => {
  const input = loginSchema.parse(req.body);
  const identifier = normalizeIdentifier(input.identifier);
  const lookup = identifier.includes('@')
    ? { normalizedEmail: identifier }
    : { normalizedMobile: identifier };
  const user = await User.findOne(lookup).select('+passwordHash');
  const passwordMatches = user ? await bcrypt.compare(input.password, user.passwordHash) : false;

  if (!user || !passwordMatches || !user.isActive) {
    throw new HttpError(401, 'Invalid email/mobile number or password.');
  }

  await createSession(user, res);
  res.json({ user: userResponse(user) });
}));

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: userResponse(req.user) });
});

router.post('/logout', asyncHandler(async (req, res) => {
  const token = req.cookies[env.sessionCookieName];
  if (token) {
    await Session.deleteOne({ tokenHash: hashToken(token) });
  }
  res.clearCookie(env.sessionCookieName, {
    httpOnly: true,
    secure: env.nodeEnv === 'production',
    sameSite: 'lax',
    path: '/'
  });
  res.json({ success: true });
}));

export default router;
