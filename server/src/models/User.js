import mongoose from 'mongoose';

export const USER_ROLES = ['Applicant', 'Admin'];

const userSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true, maxlength: 120 },
    mobileNumber: { type: String, required: true, trim: true },
    normalizedMobile: { type: String, required: true, select: false },
    email: { type: String, trim: true, lowercase: true, default: null },
    normalizedEmail: { type: String, select: false },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: USER_ROLES, default: 'Applicant', required: true },
    isActive: { type: Boolean, default: true, required: true }
  },
  { timestamps: true, versionKey: false }
);

userSchema.index({ normalizedMobile: 1 }, { unique: true });
userSchema.index(
  { normalizedEmail: 1 },
  { unique: true, partialFilterExpression: { normalizedEmail: { $type: 'string' } } }
);

userSchema.set('toJSON', {
  transform(_document, result) {
    delete result.passwordHash;
    delete result.normalizedMobile;
    delete result.normalizedEmail;
    delete result.__v;
    return result;
  }
});

export const User = mongoose.model('User', userSchema);
