'use strict';

/**
 * Integration-test helpers: an in-memory (or MONGODB_URI_TEST) MongoDB, the
 * real Express app, and cookie-aware agents that handle the CSRF token.
 */

process.env.NODE_ENV = 'test';
process.env.BCRYPT_ROUNDS = '4';
process.env.SESSION_SECRET = 'test-secret';
// Uploads go to a throwaway folder that the tests inspect and delete.
process.env.UPLOAD_DIR = require('fs').mkdtempSync(require('path').join(require('os').tmpdir(), 'learnhub-uploads-'));

const mongoose = require('mongoose');
const request = require('supertest');

let memoryServer = null;

async function startDb() {
  let uri = process.env.MONGODB_URI_TEST;
  if (!uri) {
    const { MongoMemoryServer } = require('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    uri = memoryServer.getUri('learnhub_test');
  }
  const { connectDB } = require('../config/db');
  await connectDB(uri);
  await mongoose.connection.dropDatabase();
  for (const name of Object.keys(mongoose.models)) await mongoose.models[name].init();
}

async function stopDb() {
  await mongoose.disconnect();
  if (memoryServer) await memoryServer.stop();
}

function buildApp() {
  return require('../app').createApp();
}

const CSRF_RE = /name="_csrf" value="([a-f0-9]+)"/;

/** A supertest agent that remembers cookies and the latest CSRF token. */
function client(app) {
  const agent = request.agent(app);
  const api = {
    agent,
    async token(path = '/login') {
      const res = await agent.get(path);
      const match = CSRF_RE.exec(res.text);
      if (!match) throw new Error(`No CSRF token on ${path} (status ${res.status})`);
      return match[1];
    },
    get: (path) => agent.get(path),
    async post(path, fields = {}, tokenFrom = '/login') {
      const _csrf = await api.token(tokenFrom);
      return agent.post(path).type('form').send({ _csrf, ...fields });
    },
    /**
     * Multipart POST (file upload). The CSRF token goes in the query string,
     * exactly like the real forms. files = [{ name, content, field? }].
     */
    async upload(path, fields = {}, files = [], tokenFrom = '/dashboard') {
      const _csrf = await api.token(tokenFrom);
      let req = agent.post(`${path}?_csrf=${_csrf}`);
      for (const [key, value] of Object.entries(fields)) req = req.field(key, value);
      for (const file of files) req = req.attach(file.field || 'files', Buffer.from(file.content), file.name);
      return req;
    },
    async login(email, password) {
      const res = await api.post('/login', { email, password });
      if (res.status !== 302) throw new Error(`Login failed for ${email}: ${res.status}`);
      return res;
    },
  };
  return api;
}

async function createUser(fields) {
  const User = require('../models/User');
  const { password, ...rest } = fields;
  return User.create({
    ...rest,
    teachingLevel: rest.role === 'teacher' ? rest.teachingLevel || 'junior-high' : rest.teachingLevel,
    gradeLevel: rest.role === 'learner' && rest.gradeLevel === undefined ? 7 : rest.gradeLevel,
    passwordHash: await User.hashPassword(password),
  });
}

module.exports = { uploadDir: () => process.env.UPLOAD_DIR, startDb, stopDb, buildApp, client, createUser };
