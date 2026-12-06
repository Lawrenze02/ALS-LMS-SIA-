'use strict';

const { notFound } = require('./httpError');

const OBJECT_ID_RE = /^[a-f\d]{24}$/i;

function isObjectId(value) {
  return typeof value === 'string' && OBJECT_ID_RE.test(value);
}

/** `router.param` callback: unknown/invalid ids are treated as "not found". */
function validateIdParam(req, res, next, value) {
  if (!isObjectId(value)) return next(notFound());
  return next();
}

/** String form of either an ObjectId, a populated document, or null. */
function idOf(value) {
  if (value === null || value === undefined) return '';
  if (value._id !== undefined) return String(value._id);
  return String(value);
}

function sameId(a, b) {
  const left = idOf(a);
  return left !== '' && left === idOf(b);
}

module.exports = { isObjectId, validateIdParam, idOf, sameId };
