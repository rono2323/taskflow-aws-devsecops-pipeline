/**
 * Test database helper.
 * Uses TEST_MONGODB_URI when set (a dedicated test database), otherwise starts
 * an in-memory MongoDB with mongodb-memory-server so the tests need no setup.
 */
const mongoose = require('mongoose');

let memoryServer = null;

async function connectTestDb() {
  let uri = process.env.TEST_MONGODB_URI;
  if (!uri) {
    // Required lazily so the dev dependency is only loaded when needed
    const { MongoMemoryServer } = require('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    uri = memoryServer.getUri();
  }
  await mongoose.connect(uri);
}

async function clearDatabase() {
  const { collections } = mongoose.connection;
  await Promise.all(Object.values(collections).map((collection) => collection.deleteMany({})));
}

async function disconnectTestDb() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

module.exports = { connectTestDb, clearDatabase, disconnectTestDb };
