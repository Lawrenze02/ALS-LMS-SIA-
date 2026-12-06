'use strict';

/**
 * Helpers for building the `errors` object that form views render:
 *   { map: { fieldName: 'message' }, list: ['message', ...], any: boolean }
 * This file has no dependencies so it can be unit-tested on its own.
 */

function simpleErrors(messages, map = {}) {
  const list = [].concat(messages).filter(Boolean);
  return { map, list, any: list.length > 0 };
}

/** Converts a Mongoose ValidationError into the same shape, or returns null. */
function fromMongooseError(err) {
  if (!err || err.name !== 'ValidationError' || !err.errors) return null;
  const map = {};
  const list = [];
  for (const [path, detail] of Object.entries(err.errors)) {
    const message = detail && detail.message ? detail.message : 'Invalid value.';
    if (!map[path]) map[path] = message;
    if (!list.includes(message)) list.push(message);
  }
  return { map, list, any: list.length > 0 };
}

function isDuplicateKey(err) {
  return Boolean(err) && (err.code === 11000 || err.code === 11001);
}

/** A string safe to echo back into a form (non-strings become ''). */
function str(value, max = 20000) {
  return typeof value === 'string' ? value.slice(0, max) : '';
}

/** Adds an upload problem (from the upload middleware) to a form's errors. */
function withUploadError(errors, message) {
  if (!message) return errors;
  return { map: { ...errors.map, files: message }, list: [...errors.list, message], any: true };
}

module.exports = { withUploadError, simpleErrors, fromMongooseError, isDuplicateKey, str };
