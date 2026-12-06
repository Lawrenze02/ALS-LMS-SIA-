'use strict';

const mongoose = require('mongoose');

/**
 * Metadata for one uploaded file. The bytes live on disk under
 * config.uploadDir with a random `storedName`; `originalName` is only the
 * (sanitised) name shown to people and used as the download name.
 */
module.exports = new mongoose.Schema({
  originalName: { type: String, required: true, trim: true, maxlength: 150 },
  storedName: { type: String, required: true, match: /^[a-f0-9]{32}\.[a-z0-9]{1,5}$/ },
  mimeType: { type: String, default: '', maxlength: 200 },
  size: { type: Number, required: true, min: 0 },
});
