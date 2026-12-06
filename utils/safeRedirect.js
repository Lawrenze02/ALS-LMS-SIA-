'use strict';

/**
 * Only allow redirects to local paths ("/courses/1"), never to other sites
 * ("//evil.example", "https://evil.example", "/\\evil.example").
 */
function safeLocalPath(candidate, fallback = '/dashboard') {
  if (typeof candidate !== 'string') return fallback;
  if (!candidate.startsWith('/') || candidate.startsWith('//')) return fallback;
  if (candidate.includes('\\') || /[\u0000-\u001f\u007f]/.test(candidate)) return fallback;
  return candidate;
}

module.exports = { safeLocalPath };
