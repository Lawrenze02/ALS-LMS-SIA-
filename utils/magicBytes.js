'use strict';

/**
 * Checks that a file's first bytes match its extension, so a renamed
 * executable or script cannot pass as a document or image.
 * Dependency-free: only the formats the app allows are recognised.
 */
const fs = require('fs');
const path = require('path');

const startsWith = (buf, bytes) => bytes.every((b, i) => buf[i] === b);

const CHECKS = {
  '.pdf': (b) => startsWith(b, [0x25, 0x50, 0x44, 0x46]), // %PDF
  '.png': (b) => startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  '.jpg': (b) => startsWith(b, [0xff, 0xd8, 0xff]),
  '.jpeg': (b) => startsWith(b, [0xff, 0xd8, 0xff]),
  '.gif': (b) => b.slice(0, 6).toString('latin1') === 'GIF87a' || b.slice(0, 6).toString('latin1') === 'GIF89a',
  '.webp': (b) => b.slice(0, 4).toString('latin1') === 'RIFF' && b.slice(8, 12).toString('latin1') === 'WEBP',
  // Office Open XML and zip are ZIP containers.
  '.zip': (b) => startsWith(b, [0x50, 0x4b]),
  '.docx': (b) => startsWith(b, [0x50, 0x4b]),
  '.xlsx': (b) => startsWith(b, [0x50, 0x4b]),
  '.pptx': (b) => startsWith(b, [0x50, 0x4b]),
  // Legacy Office files are OLE2 containers.
  '.doc': (b) => startsWith(b, [0xd0, 0xcf, 0x11, 0xe0]),
  '.xls': (b) => startsWith(b, [0xd0, 0xcf, 0x11, 0xe0]),
  '.ppt': (b) => startsWith(b, [0xd0, 0xcf, 0x11, 0xe0]),
  // Plain-text types must not contain NUL bytes (i.e. not be binary).
  '.txt': (b) => !b.includes(0),
  '.csv': (b) => !b.includes(0),
  '.md': (b) => !b.includes(0),
};

/** True when `head` (first bytes of the file) is plausible for `ext` (e.g. ".pdf"). */
function matchesExtension(ext, head) {
  const check = CHECKS[String(ext || '').toLowerCase()];
  if (!check) return false;
  if (!head || head.length === 0) return false;
  return check(head);
}

async function readHead(filePath, length = 4096) {
  const handle = await fs.promises.open(filePath, 'r');
  try {
    const buf = Buffer.alloc(length);
    const { bytesRead } = await handle.read(buf, 0, length, 0);
    return buf.slice(0, bytesRead);
  } finally {
    await handle.close();
  }
}

/** Returns the first multer file whose content does not match its extension, or null. */
async function findMismatch(files) {
  for (const file of files || []) {
    const head = await readHead(file.path);
    if (!matchesExtension(path.extname(file.originalname), head)) return file;
  }
  return null;
}

module.exports = { matchesExtension, findMismatch };
