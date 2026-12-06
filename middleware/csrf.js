'use strict';

const crypto = require('crypto');
const { HttpError } = require('../utils/httpError');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function tokensMatch(expected, received) {
  if (typeof expected !== 'string' || typeof received !== 'string') return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Synchroniser-token CSRF protection. Every form includes
 * `<input type="hidden" name="_csrf" value="<%= csrfToken %>">`; every
 * state-changing request must send the token stored in the session.
 * Must run after the session and body-parser middleware.
 */
module.exports = function csrf(req, res, next) {
  if (!req.session.csrfToken) {
    req.session.csrfToken = crypto.randomBytes(32).toString('hex');
  }
  res.locals.csrfToken = req.session.csrfToken;

  if (SAFE_METHODS.has(req.method)) return next();

  // Multipart (file upload) forms cannot be read before routing, so their
  // action URL carries the token as ?_csrf=... instead of a hidden field.
  const received = (req.body && req.body._csrf) || req.query._csrf || req.get('x-csrf-token');
  if (!tokensMatch(req.session.csrfToken, received)) {
    return next(
      new HttpError(
        403,
        'Your form session has expired or is invalid. Please go back, reload the page and try again.'
      )
    );
  }
  return next();
};
