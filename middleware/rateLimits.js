'use strict';

const rateLimit = require('express-rate-limit');
const config = require('../config');

function tooMany(message) {
  return (req, res, next) => {
    const error = new Error(message);
    error.status = 429;
    error.expose = true;
    next(error);
  };
}

const base = { standardHeaders: 'draft-7', legacyHeaders: false, skip: () => config.isTest };

/** Sign-in: per IP, generous enough for a shared school/CLC connection. */
const loginByIp = rateLimit({
  ...base,
  windowMs: 15 * 60 * 1000,
  limit: 100,
  handler: tooMany('Too many sign-in attempts from this network. Please wait a few minutes and try again.'),
});

/** Sign-in: per account, so one account cannot be password-guessed from many IPs. */
const loginByAccount = rateLimit({
  ...base,
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `acct:${String((req.body && req.body.email) || '').trim().toLowerCase().slice(0, 254)}`,
  handler: tooMany('Too many sign-in attempts for this account. Please wait 15 minutes and try again.'),
});

/** Registration has its own, separate budget from sign-in. */
const register = rateLimit({
  ...base,
  windowMs: 60 * 60 * 1000,
  limit: 30,
  handler: tooMany('Too many accounts were created from this network. Please try again later.'),
});

/** Activation code: 5 tries per learner per 15 minutes (the code is only six digits). */
const activate = rateLimit({
  ...base,
  windowMs: 15 * 60 * 1000,
  limit: 5,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `user:${req.user ? String(req.user._id) : 'anon'}`,
  handler: tooMany('Too many incorrect activation attempts. Please wait 15 minutes, or ask your administrator.'),
});

module.exports = { loginByIp, loginByAccount, register, activate };
