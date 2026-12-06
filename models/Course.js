'use strict';

const mongoose = require('mongoose');
const {
  GRADE_LEVELS,
  SHS_STRAND_VALUES,
  isSubjectForGrade,
  isSubjectForGradeAndStrand,
  getSubjectMetadata,
} = require('../utils/subjects');

const { Schema } = mongoose;

const COURSE_STATUSES = Object.freeze(['draft', 'published', 'archived']);

const courseSchema = new Schema(
  {
    title: {
      type: String,
      required: [true, 'Title is required.'],
      trim: true,
      minlength: [3, 'Title must be at least 3 characters.'],
      maxlength: [120, 'Title must be 120 characters or fewer.'],
    },
    description: {
      type: String,
      required: [true, 'Description is required.'],
      trim: true,
      maxlength: [2000, 'Description must be 2000 characters or fewer.'],
    },
    gradeLevel: {
      type: Number,
      required: [true, 'A year level is required.'],
      enum: { values: GRADE_LEVELS, message: 'Choose a year level from Grade 7 to Grade 12.' },
    },
    seniorHighStrand: {
      type: String,
      enum: { values: ['', ...SHS_STRAND_VALUES], message: 'Choose a valid senior high school strand.' },
      default: '',
    },
    subject: {
      type: String,
      required: [true, 'A subject is required.'],
      trim: true,
      validate: {
        validator(value) {
          if (Number(this.gradeLevel) >= 11 && this.seniorHighStrand) {
            return isSubjectForGradeAndStrand(this.gradeLevel, value, this.seniorHighStrand);
          }
          return isSubjectForGrade(this.gradeLevel, value);
        },
        message: 'Choose a subject offered for the selected year level.',
      },
    },
    subjectCode: {
      type: String,
      trim: true,
      maxlength: [60, 'Subject code is too long.'],
      default: '',
    },
    learningStrand: {
      type: String,
      trim: true,
      enum: { values: ['', 'LS1CS', 'LS2SC', 'LS3MP', 'LS4LC', 'LS5US', 'LS6DL'], message: 'Choose a valid ALS learning strand.' },
      default: '',
    },
    status: {
      type: String,
      enum: { values: COURSE_STATUSES, message: 'Status must be draft, published or archived.' },
      default: 'draft',
      required: [true, 'Status is required.'],
    },
    // The teacher (or admin) who manages this course.
    owner: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'A course owner is required.'],
      index: true,
    },
    communityLearningCenter: { type: Schema.Types.ObjectId, ref: 'CommunityLearningCenter', default: null, index: true },
  },
  { timestamps: true }
);

courseSchema.index({ status: 1, title: 1 });

courseSchema.pre('validate', function deriveSubjectMetadata() {
  const metadata = getSubjectMetadata(this.gradeLevel, this.subject, this.seniorHighStrand);
  if (metadata) {
    this.subjectCode = metadata.code;
    this.learningStrand = metadata.learningStrand;
  }
});

module.exports = mongoose.model('Course', courseSchema);
module.exports.COURSE_STATUSES = COURSE_STATUSES;
