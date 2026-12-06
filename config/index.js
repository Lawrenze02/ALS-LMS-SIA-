'use strict';

/**
 * Central, read-at-call-time configuration. Values come from environment
 * variables (loaded from .env by the entry points), so tests and scripts can
 * change them before use.
 */
const path = require('path');

module.exports = {
  get env() {
    return process.env.NODE_ENV || 'development';
  },
  get isProd() {
    return process.env.NODE_ENV === 'production';
  },
  get isTest() {
    return process.env.NODE_ENV === 'test';
  },
  get port() {
    const port = Number.parseInt(process.env.PORT, 10);
    return Number.isInteger(port) && port > 0 ? port : 3000;
  },
  get bcryptRounds() {
    const rounds = Number.parseInt(process.env.BCRYPT_ROUNDS, 10);
    return Number.isInteger(rounds) && rounds >= 4 && rounds <= 15 ? rounds : 12;
  },
  get cookieSecure() {
    if (process.env.COOKIE_SECURE === 'true') return true;
    if (process.env.COOKIE_SECURE === 'false') return false;
    return process.env.NODE_ENV === 'production';
  },
  /** Where uploaded files are stored (outside public/, never served directly). */
  get uploadDir() {
    return path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, '..', 'uploads'));
  },
  /** Where profile pictures are stored (inside public/, served as /avatars). */
  get avatarDir() {
    return path.resolve(path.join(__dirname, '..', 'public', 'avatars'));
  },
  /** Largest profile picture in bytes (5 MB). */
  get maxAvatarBytes() {
    return 5 * 1024 * 1024;
  },
  /** Largest single upload in bytes (MAX_UPLOAD_MB, default 10, allowed 1-100). */
  get maxUploadBytes() {
    const mb = Number.parseInt(process.env.MAX_UPLOAD_MB, 10);
    return (Number.isInteger(mb) && mb >= 1 && mb <= 100 ? mb : 10) * 1024 * 1024;
  },
  /** Session lifetime in milliseconds (8 hours). */
  sessionMaxAgeMs: 8 * 60 * 60 * 1000,
};
