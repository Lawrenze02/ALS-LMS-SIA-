'use strict';

const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const config = require('../config');
const {
  GRADE_LEVELS,
  SHS_STRAND_VALUES,
  TEACHING_LEVELS,
  teachingLevelForGrade,
} = require('../utils/subjects');

const { Schema } = mongoose;

const ROLES = Object.freeze(['learner', 'teacher', 'admin']);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const userSchema = new Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required.'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters.'],
      maxlength: [100, 'Name must be 100 characters or fewer.'],
    },
    email: {
      type: String,
      required: [true, 'Email is required.'],
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: [254, 'Email is too long.'],
      match: [EMAIL_RE, 'Please enter a valid email address.'],
    },
    // bcrypt hash only. Excluded from queries unless explicitly selected.
    passwordHash: {
      type: String,
      required: [true, 'A password is required.'],
      select: false,
    },
    role: {
      type: String,
      enum: { values: ROLES, message: 'Role must be learner, teacher or admin.' },
      required: [true, 'Role is required.'],
      default: 'learner',
    },
    teachingLevel: {
      type: String,
      enum: { values: ['', ...Object.keys(TEACHING_LEVELS)], message: 'Choose a valid teaching level.' },
      default: '',
    },
    gradeLevel: {
      type: Number,
      required: function gradeRequiredForLearner() {
        return this.role === 'learner';
      },
      enum: { values: GRADE_LEVELS, message: 'Choose a year level from Grade 7 to Grade 12.' },
      default: null,
    },
    seniorHighStrand: {
      type: String,
      enum: { values: ['', ...SHS_STRAND_VALUES.filter((strand) => strand !== 'ALL')], message: 'Choose a valid senior high school strand.' },
      default: '',
    },
    active: { type: Boolean, default: true },
    profilePicture: {
      type: String,
      default: '',
      maxlength: [500, 'Profile picture URL is too long.'],
    },
    // One adviser per learner, responsible for the learner across enrolled subjects.
    assignedTeacher: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    communityLearningCenter: { type: Schema.Types.ObjectId, ref: 'CommunityLearningCenter', default: null },
    activationCode: {
      type: String,
      trim: true,
      uppercase: true,
      match: [/^\d{6}$/, 'Activation code must be exactly six digits.'],
      default: null,
    },
    activationCodeUsed: { type: Boolean, default: false },
    activationVerified: {
      type: Boolean,
      default: null,
    },
  },
  { timestamps: true }
);

userSchema.index({ role: 1, assignedTeacher: 1 });
userSchema.index(
  { activationCode: 1 },
  { unique: true, partialFilterExpression: { activationCode: { $type: 'string', $gt: '' } } }
);

// Keep assignedTeacher consistent: learners only, and it must be a teacher.
userSchema.pre('validate', async function enforceAssignment() {
  if (this.role !== 'learner') {
    this.assignedTeacher = null;
    this.gradeLevel = null;
    this.seniorHighStrand = '';
    if (this.role !== 'teacher') this.teachingLevel = '';
    return;
  }
  this.teachingLevel = '';
  if (this.assignedTeacher) {
    const teacher = await this.constructor
      .findOne({ _id: this.assignedTeacher, role: 'teacher' })
      .select('_id teachingLevel')
      .lean();
    if (!teacher) {
      this.invalidate('assignedTeacher', 'The assigned teacher must be an existing teacher account.');
    } else if (teacher.teachingLevel !== teachingLevelForGrade(this.gradeLevel)) {
      this.invalidate('assignedTeacher', 'The assigned teacher must teach the learner’s school level.');
    }
  }
});

userSchema.statics.hashPassword = function hashPassword(plain) {
  return bcrypt.hash(plain, config.bcryptRounds);
};

// Requires the document to have been loaded with .select('+passwordHash').
userSchema.methods.verifyPassword = function verifyPassword(plain) {
  return bcrypt.compare(plain, this.passwordHash);
};

userSchema.set('toJSON', {
  transform(doc, ret) {
    delete ret.passwordHash;
    return ret;
  },
});

module.exports = mongoose.model('User', userSchema);
module.exports.ROLES = ROLES;
