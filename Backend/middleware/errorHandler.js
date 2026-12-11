import mongoose from 'mongoose';
import { ApiError } from '../utils/ApiError.js';

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);

  let statusCode = error instanceof ApiError ? error.statusCode : 500;
  let message = error instanceof ApiError ? error.message : 'An unexpected server error occurred';
  let errors = error instanceof ApiError ? error.errors : [];

  if (error instanceof mongoose.Error.ValidationError) {
    statusCode = 400;
    message = 'Database validation failed';
    errors = Object.values(error.errors).map(({ path, message: detail }) => ({ path, message: detail }));
  } else if (error?.code === 11000) {
    statusCode = 409;
    message = 'A record with these details already exists';
  } else if (error instanceof mongoose.Error.CastError) {
    statusCode = 400;
    message = 'Invalid identifier';
  }

  if (statusCode >= 500) console.error(error);
  return res.status(statusCode).json({ success: false, message, errors });
}
