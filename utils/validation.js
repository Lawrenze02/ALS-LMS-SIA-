'use strict';

const { validationResult } = require('express-validator');
const { simpleErrors, fromMongooseError, isDuplicateKey, str, withUploadError } = require('./formErrors');

/** Collects express-validator results into the shape the form views expect. */
function errorsFrom(req) {
  const result = validationResult(req);
  const map = {};
  const list = [];
  for (const error of result.array({ onlyFirstError: true })) {
    if (!map[error.path]) map[error.path] = error.msg;
    list.push(error.msg);
  }
  return { map, list, any: list.length > 0 };
}

module.exports = { withUploadError, errorsFrom, simpleErrors, fromMongooseError, isDuplicateKey, str };
