/**
 * Central application configuration.
 * All values come from environment variables (loaded from backend/.env in development).
 * No credentials or secrets are hardcoded in the source code.
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

/** Parse a positive number from an env var, falling back to a default. */
const toPositiveNumber = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const config = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: toPositiveNumber(process.env.PORT, 5000),
  mongoUri: process.env.MONGODB_URI,
  corsOrigins: (process.env.CORS_ORIGIN || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  rateLimit: {
    windowMs: toPositiveNumber(process.env.RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),
    max: toPositiveNumber(process.env.RATE_LIMIT_MAX, 100),
  },
};

module.exports = config;
