import bcrypt from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { User } from '../models/User.js';

const required = ['BOOTSTRAP_ADMIN_NAME', 'BOOTSTRAP_ADMIN_MOBILE', 'BOOTSTRAP_ADMIN_PASSWORD'];
const missing = required.filter((key) => !process.env[key]);
if (missing.length) {
  console.error(`Missing bootstrap environment variables: ${missing.join(', ')}`);
  process.exit(1);
}

const mobileNumber = process.env.BOOTSTRAP_ADMIN_MOBILE.trim();
const email = process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase() || undefined;
if (!/^03\d{9}$/.test(mobileNumber)) {
  console.error('BOOTSTRAP_ADMIN_MOBILE must be an 11-digit Pakistani mobile number starting with 03.');
  process.exit(1);
}
if (process.env.BOOTSTRAP_ADMIN_PASSWORD.length < 12) {
  console.error('BOOTSTRAP_ADMIN_PASSWORD must be at least 12 characters.');
  process.exit(1);
}

try {
  await connectDatabase();
  const normalizedMobile = mobileNumber.replace(/\D/g, '');
  const existing = await User.findOne({
    $or: [
      { normalizedMobile },
      ...(email ? [{ normalizedEmail: email }] : [])
    ]
  });
  if (existing) throw new Error('An account with the supplied mobile number or email already exists.');

  const passwordHash = await bcrypt.hash(process.env.BOOTSTRAP_ADMIN_PASSWORD, 12);
  await User.create({
    fullName: process.env.BOOTSTRAP_ADMIN_NAME.trim(),
    mobileNumber,
    normalizedMobile,
    email: email || null,
    normalizedEmail: email,
    passwordHash,
    role: 'Admin'
  });
  console.info('Admin account created.');
} catch (error) {
  console.error(`Could not create Admin: ${error.message}`);
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
