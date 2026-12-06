'use strict';

/** An error whose message is safe to show to the user (status < 500). */
class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
    this.expose = status < 500;
  }
}

const notFound = (message = 'The page you were looking for could not be found.') =>
  new HttpError(404, message);
const forbidden = (message = 'You do not have permission to do that.') =>
  new HttpError(403, message);
const badRequest = (message = 'The request could not be processed.') =>
  new HttpError(400, message);

module.exports = { HttpError, notFound, forbidden, badRequest };
