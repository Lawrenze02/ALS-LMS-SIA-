'use strict';

const crypto = require('crypto');
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const session = require('express-session');
const MongoStore = require('connect-mongo');
const expressLayouts = require('express-ejs-layouts');
const mongoose = require('mongoose');

const config = require('./config');
const { sanitizeRequest } = require('./utils/sanitize');
const requestLogger = require('./middleware/requestLogger');
const flash = require('./middleware/flash');
const csrf = require('./middleware/csrf');
const locals = require('./middleware/locals');
const { attachUser } = require('./middleware/auth');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

/**
 * Builds the Express application. Mongoose must already be connected (the
 * session store reuses its connection).
 */
function createApp() {
  const app = express();

  let sessionSecret = process.env.SESSION_SECRET;
  if (!sessionSecret) {
    if (config.isProd) {
      throw new Error('SESSION_SECRET must be set when NODE_ENV=production.');
    }
    sessionSecret = crypto.randomBytes(32).toString('hex');
    if (!config.isTest) {
      console.warn('SESSION_SECRET is not set; using a temporary secret. Sessions end when the server restarts.');
    }
  }

  if (config.isProd && sessionSecret.length < 32) {
    throw new Error('SESSION_SECRET must be at least 32 characters long in production.');
  }

  app.disable('x-powered-by');
  if (config.isProd) app.set('trust proxy', 1);

  app.set('view engine', 'ejs');
  app.set('views', path.join(__dirname, 'views'));
  app.use(expressLayouts);
  app.set('layout', 'layouts/main');
  app.set('layout extractScripts', true);

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        // Plain-HTTP local development must keep working.
        directives: { 'upgrade-insecure-requests': null },
      },
    })
  );

  app.use(requestLogger);
  app.get('/health', (req, res) => {
    const up = mongoose.connection.readyState === 1;
    res.status(up ? 200 : 503).json({ status: up ? 'ok' : 'database unavailable' });
  });

  app.use(express.static(path.join(__dirname, 'public'), { maxAge: config.isProd ? '1d' : 0 }));
  app.use(locals);
  app.use(express.urlencoded({ extended: true, limit: '200kb', parameterLimit: 2000 }));

  app.use(
    session({
      name: 'lms.sid',
      secret: sessionSecret,
      resave: false,
      saveUninitialized: false,
      store: MongoStore.create({
        client: mongoose.connection.getClient(),
        collectionName: 'sessions',
        ttl: Math.floor(config.sessionMaxAgeMs / 1000),
        touchAfter: 15 * 60,
      }),
      cookie: {
        httpOnly: true,
        sameSite: 'lax',
        secure: config.cookieSecure,
        maxAge: config.sessionMaxAgeMs,
      },
    })
  );

  app.use(sanitizeRequest);
  app.use(flash);
  app.use(csrf);
  app.use(attachUser);

  app.use(require('./routes'));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
