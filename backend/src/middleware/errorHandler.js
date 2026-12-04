/**
 * Centralised error handling.
 *  - ApiError: a deliberate, client-safe error with an HTTP status code.
 *  - asyncHandler: forwards rejected promises from async route handlers to the error handler.
 *  - notFound: responds with 404 for unknown routes.
 *  - errorHandler: converts any error into a consistent JSON response.
 *    Internal details (stack traces, database messages) are logged on the server only,
 *    never sent to the client.
 */
const config = require('../config');

class ApiError extends Error {
  /**
   * @param {number} statusCode - HTTP status code to return.
   * @param {string} message - Client-safe message.
   * @param {string[]} [details] - Optional list of validation messages.
   */
  constructor(statusCode, message, details) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const notFound = (req, res, next) => {
  next(new ApiError(404, 'Route not found'));
};

// Express identifies error middleware by its four-argument signature, so `next` must stay.
// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  let statusCode = err.statusCode || err.status || 500;
  let message = err.message;
  let details = err.details;

  if (err.type === 'entity.parse.failed') {
    statusCode = 400;
    message = 'Malformed JSON in request body';
  } else if (err.type === 'entity.too.large') {
    statusCode = 413;
    message = 'Request body is too large';
  } else if (err.name === 'CastError') {
    statusCode = 400;
    message = 'Invalid identifier or value';
  } else if (err.name === 'ValidationError') {
    statusCode = 400;
    message = 'Validation failed';
    details = Object.values(err.errors).map((item) => item.message);
  }

  if (statusCode >= 500) {
    if (config.nodeEnv !== 'test') {
      console.error('[TaskFlow] Unhandled error:', err);
    }
    statusCode = 500;
    message = 'Internal server error';
    details = undefined;
  }

  const body = { success: false, message };
  if (Array.isArray(details) && details.length > 0) {
    body.errors = details;
  }
  return res.status(statusCode).json(body);
};

module.exports = { ApiError, asyncHandler, notFound, errorHandler };
