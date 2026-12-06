'use strict';

const crypto = require('crypto');
const fs = require('fs');
const multer = require('multer');
const config = require('../config');
const { cleanValue } = require('../utils/sanitize');
const { findMismatch } = require('../utils/magicBytes');
const { MAX_FILES, extensionOf, isAllowedUpload, sanitizeFilename } = require('../utils/files');

class UploadError extends Error {}

function uploader() {
  return multer({
    storage: multer.diskStorage({
      destination(req, file, cb) {
        fs.mkdir(config.uploadDir, { recursive: true }, (err) => cb(err, config.uploadDir));
      },
      // Random name + the (allow-listed) extension; the user's file name never touches the disk path.
      filename(req, file, cb) {
        cb(null, crypto.randomBytes(16).toString('hex') + extensionOf(file.originalname));
      },
    }),
    limits: { fileSize: config.maxUploadBytes, files: MAX_FILES, fields: 30, fieldSize: 100 * 1024, parts: 60 },
    fileFilter(req, file, cb) {
      if (!isAllowedUpload(file.originalname)) {
        return cb(new UploadError(`"${sanitizeFilename(file.originalname)}" is not an allowed file type. Allowed: PDF, Word, PowerPoint, Excel, text, CSV, images (PNG, JPG, GIF) and ZIP.`));
      }
      return cb(null, true);
    },
  });
}

const AVATAR_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp']);

function acceptAvatar(req, res, next) {
  if (!req.is('multipart/form-data')) {
    req.file = undefined;
    req.avatarError = 'Please choose an image file.';
    return next();
  }

  fs.mkdir(config.avatarDir, { recursive: true }, (mkdirErr) => {
    if (mkdirErr) {
      req.avatarError = 'The profile picture could not be saved. Please try again.';
      return next();
    }

    const uploader = multer({
      storage: multer.diskStorage({
        destination(reqFile, file, cb) {
          cb(null, config.avatarDir);
        },
        filename(reqFile, file, cb) {
          cb(null, crypto.randomBytes(16).toString('hex') + extensionOf(file.originalname));
        },
      }),
      limits: { fileSize: config.maxAvatarBytes, files: 1, fields: 10, fieldSize: 100 * 1024, parts: 12 },
      fileFilter(reqFile, file, cb) {
        const ext = extensionOf(file.originalname);
        if (!AVATAR_EXTENSIONS.has(ext) || !/^image\/(jpeg|png|gif|webp)$/.test(file.mimetype)) {
          return cb(new UploadError('Please choose a JPG, PNG, GIF or WebP image.'));
        }
        return cb(null, true);
      },
    });

    return uploader.single('avatar')(req, res, async (err) => {
      req.body = cleanValue(req.body) || {};
      if (!err && req.file) {
        try {
          if (await findMismatch([req.file])) {
            fs.unlink(req.file.path, () => {});
            req.file = undefined;
            req.avatarError = 'That file is not a real image. Please choose a JPG, PNG, GIF or WebP image.';
            return next();
          }
        } catch (checkErr) {
          return next(checkErr);
        }
      }
      if (err) {
        req.avatarError = err instanceof UploadError
          ? err.message
          : err.code === 'LIMIT_FILE_SIZE'
            ? 'Profile pictures must be 5 MB or smaller.'
            : 'The profile picture could not be uploaded. Please try again.';
        req.file = undefined;
      }
      return next();
    });
  });
}

function messageFor(err) {
  if (err instanceof UploadError) return err.message;
  const mb = Math.round(config.maxUploadBytes / (1024 * 1024));
  switch (err.code) {
    case 'LIMIT_FILE_SIZE': return `Each file must be ${mb} MB or smaller.`;
    case 'LIMIT_FILE_COUNT':
    case 'LIMIT_UNEXPECTED_FILE': return `Attach at most ${MAX_FILES} files.`;
    default: return 'The upload could not be processed. Please try again.';
  }
}

/**
 * Parses a multipart form with up to MAX_FILES files in the "files" field.
 * Never fails the request itself: on a problem `req.uploadError` holds a
 * message the controller shows next to the form (any files already written
 * are removed by multer). Afterwards `req.files` is always an array and the
 * text fields in `req.body` are sanitised like every other body.
 */
function acceptFiles(req, res, next) {
  if (!req.is('multipart/form-data')) {
    req.files = [];
    return next();
  }
  return uploader().array('files', MAX_FILES)(req, res, async (err) => {
    req.body = cleanValue(req.body) || {};
    if (err) {
      req.uploadError = messageFor(err);
      req.files = [];
      return next();
    }
    req.files = req.files || [];
    try {
      // The extension is only a claim: make sure the content agrees with it.
      const bad = await findMismatch(req.files);
      if (bad) {
        await Promise.all(req.files.map((f) => fs.promises.unlink(f.path).catch(() => {})));
        req.uploadError = `"${sanitizeFilename(bad.originalname)}" does not look like a real ${extensionOf(bad.originalname).slice(1).toUpperCase()} file.`;
        req.files = [];
      }
    } catch (checkErr) {
      return next(checkErr);
    }
    return next();
  });
}

module.exports = { acceptFiles, acceptAvatar };
