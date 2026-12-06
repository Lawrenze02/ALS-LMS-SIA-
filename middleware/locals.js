'use strict';

const config = require('../config');
const { strandLabel, LEARNING_STRANDS } = require('../utils/subjects');
const { idOf, sameId } = require('../utils/objectId');
const { ALLOWED_EXTENSIONS, MAX_FILES, formatBytes } = require('../utils/files');

const dateFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const dateTimeFormat = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

/** Defaults and small helpers available in every EJS view. */
module.exports = function locals(req, res, next) {
  res.locals.appName = 'LearnHub';
  res.locals.isProd = config.isProd;
  // Safe defaults so any view (including error pages rendered before the
  // session or user are loaded) can be rendered. Later middleware overrides.
  res.locals.currentUser = null;
  res.locals.csrfToken = '';
  res.locals.flash = [];
  res.locals.errors = { map: {}, list: [], any: false };
  res.locals.values = {};
  res.locals.formatDate = (value) => (value ? dateFormat.format(new Date(value)) : '—');
  res.locals.formatDateTime = (value) => (value ? dateTimeFormat.format(new Date(value)) : '—');
  res.locals.formatBytes = formatBytes;
  res.locals.uploadAccept = ALLOWED_EXTENSIONS.join(',');
  res.locals.uploadMaxFiles = MAX_FILES;
  res.locals.uploadMaxMb = Math.round(config.maxUploadBytes / (1024 * 1024));
  res.locals.strandLabel = strandLabel;
  res.locals.LEARNING_STRANDS = LEARNING_STRANDS;
  res.locals.idOf = idOf;
  res.locals.sameId = sameId;
  res.locals.plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
  res.locals.scoreClass = (percent) => (percent >= 70 ? 'good' : percent >= 50 ? 'ok' : 'low');
  res.locals.navActive = (prefix) =>
    req.path === prefix || req.path.startsWith(`${prefix}/`) ? 'is-active' : '';
  next();
};
