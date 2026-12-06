'use strict';

const mongoose = require('mongoose');

const { Schema } = mongoose;

const progressSchema = new Schema(
  {
    learner: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Progress must belong to a learner.'],
    },
    lesson: {
      type: Schema.Types.ObjectId,
      ref: 'Lesson',
      required: [true, 'Progress must belong to a lesson.'],
    },
    // Denormalised from the lesson to make per-course queries cheap.
    course: {
      type: Schema.Types.ObjectId,
      ref: 'Course',
      required: [true, 'Progress must reference a course.'],
    },
    completed: { type: Boolean, default: false },
    completedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// One progress record per learner per lesson.
progressSchema.index({ learner: 1, lesson: 1 }, { unique: true });
progressSchema.index({ learner: 1, course: 1 });

module.exports = mongoose.model('Progress', progressSchema);
