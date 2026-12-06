'use strict';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_DEPTH = 8;

/**
 * Recursively removes keys that could be used for NoSQL operator injection
 * (`$gt`, `a.b`) or prototype pollution, and strips NUL characters from
 * strings. Returns a new value; the input is not modified.
 */
function cleanValue(value, depth = 0) {
  if (depth > MAX_DEPTH) return undefined;
  if (Array.isArray(value)) return value.map((item) => cleanValue(item, depth + 1));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, item] of Object.entries(value)) {
      if (key.startsWith('$') || key.includes('.') || FORBIDDEN_KEYS.has(key)) continue;
      out[key] = cleanValue(item, depth + 1);
    }
    return out;
  }
  if (typeof value === 'string') return value.replace(/\u0000/g, '');
  return value;
}

/** Express middleware applying cleanValue to the body and query string. */
function sanitizeRequest(req, res, next) {
  req.body = cleanValue(req.body) || {};
  req.query = cleanValue(req.query) || {};
  next();
}

module.exports = { cleanValue, sanitizeRequest };
