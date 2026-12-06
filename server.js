'use strict';

require('dotenv').config();

const mongoose = require('mongoose');
const config = require('./config');
const { connectDB } = require('./config/db');
const { createApp } = require('./app');

async function main() {
  await connectDB();
  const app = createApp();

  const server = app.listen(config.port, () => {
    console.log(`LearnHub is running at http://localhost:${config.port} (${config.env})`);
  });

  const shutdown = (signal) => {
    console.log(`${signal} received, shutting down...`);
    server.close(async () => {
      await mongoose.connection.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  // Print the message only: connection errors can echo connection details.
  console.error('Failed to start the server:', err.message);
  process.exit(1);
});
