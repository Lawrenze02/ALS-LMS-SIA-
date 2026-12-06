'use strict';

const mongoose = require('mongoose');
const fileSchema = require('./fileSchema');
const { MAX_FILES } = require('../utils/files');

const { Schema } = mongoose;
const ASSIGNMENT_STATUSES = ['draft', 'published'];

const assignmentSchema = new Schema(
  {
    course: { type: Schema.Types.ObjectId, ref: 'Course', required: [true, 'An assignment must belong to a course.'], index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: [true, 'An assignment needs an author.'] },
    title: {
      type: String,
      required: [true, 'Title is required.'],
      trim: true,
      minlength: [3, 'Title must be at least 3 characters.'],
      maxlength: [150, 'Title must be 150 characters or fewer.'],
    },
    // Plain text; escaped when rendered.
    instructions: {
      type: String,
      required: [true, 'Instructions are required.'],
      trim: true,
      maxlength: [5000, 'Instructions must be 5000 characters or fewer.'],
    },
    dueDate: { type: Date, default: null },
    maxPoints: {
      type: Number,
      default: 100,
      min: [1, 'Points must be between 1 and 1000.'],
      max: [1000, 'Points must be between 1 and 1000.'],
      validate: { validator: Number.isInteger, message: 'Points must be a whole number.' },
    },
    // Reference files from the teacher (brief, template, rubric).
    files: {
      type: [fileSchema],
      default: [],
      validate: { validator: (v) => v.length <= MAX_FILES, message: `Attach at most ${MAX_FILES} files.` },
    },
    status: { type: String, enum: { values: ASSIGNMENT_STATUSES, message: 'Choose a valid status.' }, default: 'draft' },
  },
  { timestamps: true }
);

assignmentSchema.index({ course: 1, createdAt: -1 });

module.exports = mongoose.model('Assignment', assignmentSchema);
module.exports.ASSIGNMENT_STATUSES = ASSIGNMENT_STATUSES;
