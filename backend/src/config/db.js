/**
 * MongoDB connection helper (uses Mongoose).
 */
const mongoose = require('mongoose');

/**
 * Connect to MongoDB.
 * @param {string} uri - MongoDB connection string from MONGODB_URI.
 */
const connectDatabase = async (uri) => {
  if (!uri) {
    throw new Error('MONGODB_URI is not set. Copy backend/.env.example to backend/.env and configure it.');
  }
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  return mongoose.connection;
};

module.exports = { connectDatabase };
