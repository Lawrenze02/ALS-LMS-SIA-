'use strict';

const User = require('../models/User');
const { forbidden } = require('../utils/httpError');

/**
 * Loads the signed-in user from the session on every request. Because the
 * account is re-read each time, deactivating a user (or changing their role)
 * takes effect immediately, even for sessions that are already open.
 */
async function attachUser(req, res, next) {
  try {
    req.user = null;
    res.locals.currentUser = null;

    const userId = req.session && req.session.userId;
    if (userId) {
      const user = await User.findById(userId);
      if (user && user.active) {
        req.user = user;
        res.locals.currentUser = user;
      } else {
        delete req.session.userId;
        if (user && !user.active) {
          req.flash('error', 'Your account has been deactivated. Please contact an administrator.');
        }
      }
    }
    next();
  } catch (err) {
    next(err);
  }
}

function requireAuth(req, res, next) {
  if (req.user) return next();
  if (req.method === 'GET') req.session.returnTo = req.originalUrl;
  req.flash('error', 'Please sign in to continue.');
  return res.redirect('/login');
}

/** Allows only the listed roles; anonymous users are sent to the login page. */
function requireRole(...roles) {
  return function roleGuard(req, res, next) {
    if (!req.user) return requireAuth(req, res, next);
    if (!roles.includes(req.user.role)) return next(forbidden());
    return next();
  };
}

function guestOnly(req, res, next) {
  if (req.user) return res.redirect('/dashboard');
  return next();
}

function requireLearnerActivated(req, res, next) {
  if (!req.user) return requireAuth(req, res, next);
  if (
    req.user.role === 'learner' &&
    req.user.activationVerified === false
  ) {
    return res.redirect('/activate');
  }
  return next();
}

module.exports = { attachUser, requireAuth, requireRole, guestOnly, requireLearnerActivated };
