'use strict';

const mongoose = require('mongoose');

const { Schema } = mongoose;

const announcementSchema = new Schema(
  {
    course: {
      type: Schema.Types.ObjectId,
      ref: 'Course',
      required: [true, 'An announcement must belong to a course.'],
      index: true,
    },
    author: { type: Schema.Types.ObjectId, ref: 'User', required: [true, 'An announcement needs an author.'] },
    title: {
      type: String,
      required: [true, 'Title is required.'],
      trim: true,
      minlength: [3, 'Title must be at least 3 characters.'],
      maxlength: [120, 'Title must be 120 characters or fewer.'],
    },
    // Plain text; escaped when rendered.
    message: {
      type: String,
      required: [true, 'Message is required.'],
      trim: true,
      maxlength: [2000, 'Message must be 2000 characters or fewer.'],
    },
  },
  { timestamps: true }
);

announcementSchema.index({ course: 1, createdAt: -1 });

module.exports = mongoose.model('Announcement', announcementSchema);
