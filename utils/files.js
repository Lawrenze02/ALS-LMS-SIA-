'use strict';

/**
 * Upload rules that need no framework, so they can be unit-tested alone.
 * Only document, image and archive types are accepted. HTML, SVG, scripts and
 * executables are deliberately excluded because they can run code in a browser.
 */

const path = require('path');

const ALLOWED_EXTENSIONS = Object.freeze([
  '.pdf', '.doc', '.docx', '.ppt', '.pptx', '.xls', '.xlsx',
  '.txt', '.md', '.csv', '.png', '.jpg', '.jpeg', '.gif', '.zip',
]);

const MAX_FILES = 5;
const MAX_NAME_LENGTH = 150;

function extensionOf(name) {
  return path.extname(String(name || '')).toLowerCase();
}

function isAllowedUpload(name) {
  return ALLOWED_EXTENSIONS.includes(extensionOf(name));
}

/**
 * A safe display name for an uploaded file. Browsers send the name as UTF-8
 * but multipart parsers hand it over as latin1, so it is re-decoded first.
 * Path parts, control characters and characters that are special in file
 * names are removed. The result is only ever shown and used as the download
 * name; the file on disk gets a random name.
 */
function sanitizeFilename(name) {
  let value = String(name || '');
  const decoded = Buffer.from(value, 'latin1').toString('utf8');
  if (!decoded.includes('\uFFFD')) value = decoded;

  value = value.split(/[\\/]/).pop();
  // eslint-disable-next-line no-control-regex
  value = value.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '_').trim();
  if (!value || value === '.' || value === '..') value = 'file';

  if (value.length > MAX_NAME_LENGTH) {
    const ext = path.extname(value);
    value = value.slice(0, MAX_NAME_LENGTH - ext.length) + ext;
  }
  return value;
}

function formatBytes(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n < 0) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

module.exports = { ALLOWED_EXTENSIONS, MAX_FILES, extensionOf, isAllowedUpload, sanitizeFilename, formatBytes };
