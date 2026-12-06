'use strict';

const mongoose = require('mongoose');
const fileSchema = require('./fileSchema');
const { MAX_FILES } = require('../utils/files');

const { Schema } = mongoose;

/** One learner's work for one assignment, with the teacher's grade and feedback. */
const submissionSchema = new Schema(
  {
    assignment: { type: Schema.Types.ObjectId, ref: 'Assignment', required: true },
    learner: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    course: { type: Schema.Types.ObjectId, ref: 'Course', required: true, index: true },
    files: {
      type: [fileSchema],
      default: [],
      validate: { validator: (v) => v.length <= MAX_FILES, message: `Attach at most ${MAX_FILES} files.` },
    },
    comment: { type: String, trim: true, default: '', maxlength: [1000, 'Comment must be 1000 characters or fewer.'] },
    submittedAt: { type: Date, default: Date.now },
    late: { type: Boolean, default: false },
    grade: { type: Number, default: null, min: 0 },
    feedback: { type: String, trim: true, default: '', maxlength: [2000, 'Feedback must be 2000 characters or fewer.'] },
    gradedAt: { type: Date, default: null },
    gradedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true }
);

submissionSchema.pre('validate', function requireWork(next) {
  if (this.files.length === 0 && !this.comment) {
    this.invalidate('files', 'Attach at least one file or write a comment.');
  }
  next();
});

// One submission per learner and assignment; resubmitting updates it.
submissionSchema.index({ assignment: 1, learner: 1 }, { unique: true });
submissionSchema.index({ learner: 1 });

module.exports = mongoose.model('Submission', submissionSchema);
