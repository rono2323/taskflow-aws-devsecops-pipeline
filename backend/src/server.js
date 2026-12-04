/**
 * TaskFlow server entry point.
 *  - Builds the Express app (security middleware, API routes, static frontend).
 *  - Connects to MongoDB and starts listening when run directly (node src/server.js).
 *  - Exports the app without listening, so tests can call it through Supertest.
 */
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const mongoose = require('mongoose');

const config = require('./config');
const { connectDatabase } = require('./config/db');
const taskRoutes = require('./routes/taskRoutes');
const { notFound, errorHandler } = require('./middleware/errorHandler');

// The frontend lives beside the backend folder: taskflow/frontend
const FRONTEND_DIR = path.join(__dirname, '..', '..', 'frontend');

const app = express();
app.disable('x-powered-by');

// Security headers
app.use(helmet());

// CORS: only origins listed in CORS_ORIGIN may call the API from a browser
app.use(
  cors({
    origin: config.corsOrigins.length > 0 ? config.corsOrigins : false,
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
  })
);

// Health check: outside the rate limiter so monitoring tools are never blocked
app.get('/health', (req, res) => {
  const dbConnected = mongoose.connection.readyState === 1;
  res.status(dbConnected ? 200 : 503).json({
    status: dbConnected ? 'ok' : 'degraded',
    database: dbConnected ? 'connected' : 'disconnected',
    uptime: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// Parse JSON bodies, with a small size cap
app.use(express.json({ limit: '10kb' }));

// Basic rate limiting for the API
const apiLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  limit: config.rateLimit.max,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests, please try again later.' },
});
app.use('/api', apiLimiter);

// API routes
app.use('/api/tasks', taskRoutes);

// Serve the plain HTML/CSS/JS frontend from the same origin
app.use(express.static(FRONTEND_DIR));

// Unknown routes and error handling (must be last)
app.use(notFound);
app.use(errorHandler);

const start = async () => {
  try {
    await connectDatabase(config.mongoUri);
    console.log('[TaskFlow] Connected to MongoDB');

    const server = app.listen(config.port, () => {
      console.log(`[TaskFlow] Server running on http://localhost:${config.port}`);
    });

    const shutdown = (signal) => {
      console.log(`[TaskFlow] ${signal} received, shutting down...`);
      server.close(async () => {
        await mongoose.disconnect();
        process.exit(0);
      });
    };
    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (error) {
    // Log the message only, so connection strings are never printed
    console.error('[TaskFlow] Failed to start server:', error.message);
    process.exit(1);
  }
};

if (require.main === module) {
  start();
}

module.exports = app;
