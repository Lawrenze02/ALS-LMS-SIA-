'use strict';

const mongoose = require('mongoose');

/**
 * Connects Mongoose using MONGODB_URI (or an explicit URI, used by tests).
 * The connection string is never logged because it may contain credentials.
 */
async function connectDB(uri = process.env.MONGODB_URI) {
  if (!uri) {
    throw new Error(
      'MONGODB_URI is not set. Copy .env.example to .env and set MONGODB_URI.'
    );
  }
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 });
  return mongoose.connection;
}

async function disconnectDB() {
  await mongoose.disconnect();
}

module.exports = { connectDB, disconnectDB };
