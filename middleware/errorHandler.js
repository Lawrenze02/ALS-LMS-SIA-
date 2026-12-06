'use strict';

const { notFound } = require('../utils/httpError');

const TITLES = {
  400: 'Bad request',
  403: 'Access denied',
  404: 'Page not found',
  409: 'Conflict',
  413: 'Submission too large',
  429: 'Too many requests',
  500: 'Something went wrong',
};

function notFoundHandler(req, res, next) {
  next(notFound());
}

/**
 * Final error handler. Details (including stack traces) are logged on the
 * server only; users see a short, safe message.
 */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  let status = Number(err.status || err.statusCode) || 500;
  let message = null;

  if (err.name === 'CastError') status = 404;
  if (err.type === 'entity.too.large') {
    status = 413;
    message = 'The submitted form was too large.';
  } else if (err.type === 'entity.parse.failed' || err.type === 'encoding.unsupported') {
    status = 400;
    message = 'The submitted data could not be read.';
  }

  if (status >= 500) {
    console.error(`[error] ${req.method} ${req.originalUrl}`, err);
    message = 'Something went wrong on our side. Please try again in a moment.';
  } else if (!message) {
    message = err.expose ? err.message : TITLES[status] || 'The request could not be completed.';
  }

  const title = TITLES[status] || 'Error';
  const fallback = () => {
    if (!res.headersSent) res.status(status).type('text/plain').send(`${status} ${title}\n${message}`);
  };

  try {
    return res.status(status).render('errors/error', { title, status, message }, (renderErr, html) => {
      if (renderErr) {
        console.error('[error] failed to render error page', renderErr);
        return fallback();
      }
      return res.send(html);
    });
  } catch (renderErr) {
    console.error('[error] failed to render error page', renderErr);
    return fallback();
  }
}

module.exports = { notFoundHandler, errorHandler };
