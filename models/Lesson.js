'use strict';

const mongoose = require('mongoose');
const { isHttpUrl } = require('../utils/url');

const { Schema } = mongoose;

const LESSON_STATUSES = Object.freeze(['draft', 'published']);
const MAX_LESSON_CONTENT_LENGTH = 50000;

const lessonSchema = new Schema(
  {
    course: {
      type: Schema.Types.ObjectId,
      ref: 'Course',
      required: [true, 'A lesson must belong to a course.'],
    },
    title: {
      type: String,
      required: [true, 'Title is required.'],
      trim: true,
      minlength: [3, 'Title must be at least 3 characters.'],
      maxlength: [150, 'Title must be 150 characters or fewer.'],
    },
    description: {
      type: String,
      required: [true, 'Description is required.'],
      trim: true,
      maxlength: [500, 'Description must be 500 characters or fewer.'],
    },
    // Plain text. It is HTML-escaped when rendered, never trusted as markup.
    content: {
      type: String,
      required: [true, 'Lesson content is required.'],
      trim: true,
      maxlength: [MAX_LESSON_CONTENT_LENGTH, `Lesson content must be ${MAX_LESSON_CONTENT_LENGTH} characters or fewer.`],
    },
    resourceUrl: {
      type: String,
      trim: true,
      default: '',
      validate: {
        validator: (value) => !value || isHttpUrl(value),
        message: 'Resource URL must be a valid http:// or https:// address.',
      },
    },
    status: {
      type: String,
      enum: { values: LESSON_STATUSES, message: 'Status must be draft or published.' },
      default: 'draft',
      required: [true, 'Status is required.'],
    },
    order: {
      type: Number,
      default: 0,
      min: [0, 'Order cannot be negative.'],
      max: [9999, 'Order must be 9999 or less.'],
      validate: { validator: Number.isInteger, message: 'Order must be a whole number.' },
    },
  },
  { timestamps: true }
);

lessonSchema.index({ course: 1, order: 1, createdAt: 1 });

module.exports = mongoose.model('Lesson', lessonSchema);
module.exports.LESSON_STATUSES = LESSON_STATUSES;
module.exports.MAX_LESSON_CONTENT_LENGTH = MAX_LESSON_CONTENT_LENGTH;
