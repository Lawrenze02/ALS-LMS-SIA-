'use strict';

const config = require('../config');

/** One line per request: method, path (no query string), status, time. Silent in tests. */
module.exports = function requestLogger(req, res, next) {
  if (config.isTest) return next();
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    console.log(`${new Date().toISOString()} ${req.method} ${req.path} ${res.statusCode} ${ms.toFixed(0)}ms`);
  });
  return next();
};
