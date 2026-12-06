'use strict';

const fs = require('fs');
const path = require('path');
const config = require('../config');
const { notFound } = require('../utils/httpError');
const { sanitizeFilename } = require('../utils/files');

/** Absolute path of a stored file. Only the base name is used, so a bad record cannot escape the upload folder. */
function pathFor(storedName) {
  return path.join(config.uploadDir, path.basename(String(storedName)));
}

/** Turns multer's file objects into the records saved in MongoDB. */
function toFileRecords(files) {
  return (files || []).map((file) => ({
    originalName: sanitizeFilename(file.originalname),
    storedName: file.filename,
    mimeType: String(file.mimetype || '').slice(0, 200),
    size: file.size,
  }));
}

/** Deletes stored files; missing files are ignored. Accepts records or multer files. */
async function removeFiles(files) {
  for (const file of files || []) {
    const name = file.storedName || file.filename;
    if (!name) continue;
    try {
      await fs.promises.unlink(pathFor(name));
    } catch (err) {
      if (err.code !== 'ENOENT') console.error('[files] could not delete', name, err.message);
    }
  }
}

/** Sends a stored file as a download (never displayed inline). */
async function sendFile(res, next, file) {
  const target = pathFor(file.storedName);
  try {
    await fs.promises.access(target, fs.constants.R_OK);
  } catch {
    return next(notFound('That file is no longer available.'));
  }
  return res.download(target, file.originalName, { headers: { 'X-Content-Type-Options': 'nosniff' } }, (err) => {
    if (err && !res.headersSent) next(err);
  });
}

module.exports = { pathFor, toFileRecords, removeFiles, sendFile };
