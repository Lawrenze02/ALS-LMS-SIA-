'use strict';

/** Escapes user text so it can be used literally inside a RegExp. */
module.exports = function escapeRegex(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};
