'use strict';

/** True for absolute http:// or https:// URLs only (no javascript:, data:, ...). */
function isHttpUrl(value) {
  if (typeof value !== 'string' || value.length === 0 || value.length > 500) return false;
  try {
    const url = new URL(value);
    return (url.protocol === 'http:' || url.protocol === 'https:') && Boolean(url.hostname);
  } catch (err) {
    return false;
  }
}

module.exports = { isHttpUrl };
