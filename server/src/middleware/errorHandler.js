import mongoose from 'mongoose';
import multer from 'multer';
import { ZodError } from 'zod';
import { env } from '../config/env.js';

export function notFoundHandler(req, _res, next) {
  const error = new Error(`Route not found: ${req.method} ${req.path}`);
  error.status = 404;
  next(error);
}

export function errorHandler(error, _req, res, _next) {
  if (error instanceof ZodError) {
    return res.status(400).json({
      message: 'Please check the submitted information.',
      errors: error.issues.map(({ path, message }) => ({ field: path.join('.'), message }))
    });
  }

  if (error instanceof multer.MulterError) {
    const message = error.code === 'LIMIT_FILE_SIZE'
      ? 'Uploaded file exceeds the 5 MB limit.'
      : 'Uploaded file is invalid or exceeds the upload limits.';
    return res.status(400).json({ message });
  }

  if (error?.code === 11000) {
    return res.status(409).json({ message: 'A record with a conflicting unique value already exists.' });
  }

  if (error instanceof mongoose.Error.ValidationError) {
    return res.status(400).json({ message: 'Submitted data did not pass validation.' });
  }

  if (error instanceof mongoose.Error.CastError) {
    return res.status(400).json({ message: 'Invalid identifier.' });
  }

  const status = Number.isInteger(error.status) ? error.status : 500;
  if (status >= 500) console.error(error);
  return res.status(status).json({
    message: status >= 500 && env.nodeEnv === 'production' ? 'An unexpected server error occurred.' : error.message,
    ...(error.details ? { errors: error.details } : {})
  });
}
