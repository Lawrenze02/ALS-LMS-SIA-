'use strict';

const mongoose = require('mongoose');
const fileSchema = require('./fileSchema');
const { isHttpUrl } = require('../utils/url');
const { MAX_FILES } = require('../utils/files');

const { Schema } = mongoose;
const MATERIAL_STATUSES = ['draft', 'published'];

/** A course module/handout: files and/or a link a teacher shares with the class. */
const materialSchema = new Schema(
  {
    course: { type: Schema.Types.ObjectId, ref: 'Course', required: [true, 'A material must belong to a course.'], index: true },
    author: { type: Schema.Types.ObjectId, ref: 'User', required: [true, 'A material needs an author.'] },
    title: {
      type: String,
      required: [true, 'Title is required.'],
      trim: true,
      minlength: [3, 'Title must be at least 3 characters.'],
      maxlength: [150, 'Title must be 150 characters or fewer.'],
    },
    description: { type: String, trim: true, default: '', maxlength: [1000, 'Description must be 1000 characters or fewer.'] },
    resourceUrl: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Link must be 500 characters or fewer.'],
      validate: { validator: (v) => !v || isHttpUrl(v), message: 'Link must be a valid http:// or https:// address.' },
    },
    files: {
      type: [fileSchema],
      default: [],
      validate: { validator: (v) => v.length <= MAX_FILES, message: `Attach at most ${MAX_FILES} files.` },
    },
    status: { type: String, enum: { values: MATERIAL_STATUSES, message: 'Choose a valid status.' }, default: 'published' },
  },
  { timestamps: true }
);

materialSchema.pre('validate', function requireContent(next) {
  if (this.files.length === 0 && !this.resourceUrl) {
    this.invalidate('files', 'Attach at least one file or add a link.');
  }
  next();
});

materialSchema.index({ course: 1, createdAt: -1 });

module.exports = mongoose.model('Material', materialSchema);
module.exports.MATERIAL_STATUSES = MATERIAL_STATUSES;
