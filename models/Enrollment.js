'use strict';

const mongoose = require('mongoose');

const { Schema } = mongoose;
const ENROLLMENT_STATUSES = Object.freeze(['pending', 'approved', 'rejected']);

const enrollmentSchema = new Schema(
  {
    learner: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'An enrollment must belong to a learner.'],
    },
    course: {
      type: Schema.Types.ObjectId,
      ref: 'Course',
      required: [true, 'An enrollment must reference a course.'],
    },
    status: {
      type: String,
      enum: { values: ENROLLMENT_STATUSES, message: 'Choose a valid enrollment status.' },
      default: 'approved',
      required: true,
    },
    requestedAt: { type: Date, default: Date.now },
    enrolledAt: {
      type: Date,
      default() {
        return this.status === 'approved' ? Date.now() : null;
      },
    },
  },
  { timestamps: true }
);

// A learner can be enrolled in a course only once.
enrollmentSchema.index({ learner: 1, course: 1 }, { unique: true });
enrollmentSchema.index({ course: 1 });

module.exports = mongoose.model('Enrollment', enrollmentSchema);
module.exports.ENROLLMENT_STATUSES = ENROLLMENT_STATUSES;
