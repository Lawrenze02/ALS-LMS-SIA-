'use strict';

const mongoose = require('mongoose');

const { Schema } = mongoose;

const QUIZ_STATUSES = Object.freeze(['draft', 'published']);
// regular = a normal quiz; pretest/posttest = course-level tests used to measure learning gain.
const QUIZ_KINDS = Object.freeze(['regular', 'pretest', 'posttest']);

const questionSchema = new Schema({
  prompt: {
    type: String,
    required: [true, 'Each question needs text.'],
    trim: true,
    maxlength: [500, 'Question text must be 500 characters or fewer.'],
  },
  choices: {
    type: [String],
    validate: [
      {
        validator: (value) => Array.isArray(value) && value.length >= 2 && value.length <= 6,
        message: 'Each question needs between 2 and 6 answer choices.',
      },
      {
        validator: (value) =>
          value.every((choice) => typeof choice === 'string' && choice.trim().length > 0 && choice.length <= 200),
        message: 'Answer choices must be between 1 and 200 characters.',
      },
    ],
  },
  // Index into `choices` of the single correct answer.
  correctIndex: {
    type: Number,
    required: [true, 'Each question needs a correct answer.'],
    min: [0, 'The correct answer must match one of the choices.'],
    validate: {
      validator(value) {
        return Number.isInteger(value) && Array.isArray(this.choices) && value < this.choices.length;
      },
      message: 'The correct answer must match one of the choices.',
    },
  },
});

const quizSchema = new Schema(
  {
    course: {
      type: Schema.Types.ObjectId,
      ref: 'Course',
      required: [true, 'A quiz must belong to a course.'],
      index: true,
    },
    // Optional: attach the quiz to one lesson of the course.
    lesson: { type: Schema.Types.ObjectId, ref: 'Lesson', default: null },
    title: {
      type: String,
      required: [true, 'Title is required.'],
      trim: true,
      minlength: [3, 'Title must be at least 3 characters.'],
      maxlength: [150, 'Title must be 150 characters or fewer.'],
    },
    kind: {
      type: String,
      enum: { values: QUIZ_KINDS, message: 'Quiz type must be regular, pretest or posttest.' },
      default: 'regular',
    },
    status: {
      type: String,
      enum: { values: QUIZ_STATUSES, message: 'Status must be draft or published.' },
      default: 'draft',
      required: [true, 'Status is required.'],
    },
    // Percentage a learner must reach to pass (0 = no pass mark).
    passingScore: {
      type: Number,
      default: 70,
      min: [0, 'Pass mark must be between 0 and 100.'],
      max: [100, 'Pass mark must be between 0 and 100.'],
      validate: { validator: Number.isInteger, message: 'Pass mark must be a whole number.' },
    },
    // Maximum attempts per learner (0 = unlimited).
    maxAttempts: {
      type: Number,
      default: 0,
      min: [0, 'Attempt limit cannot be negative.'],
      max: [20, 'Attempt limit must be 20 or fewer (0 means unlimited).'],
      validate: { validator: Number.isInteger, message: 'Attempt limit must be a whole number.' },
    },
    questions: {
      type: [questionSchema],
      validate: {
        validator: (value) => Array.isArray(value) && value.length >= 1 && value.length <= 50,
        message: 'A quiz needs between 1 and 50 questions.',
      },
    },
  },
  { timestamps: true }
);

quizSchema.index({ lesson: 1 });

module.exports = mongoose.model('Quiz', quizSchema);
module.exports.QUIZ_STATUSES = QUIZ_STATUSES;
module.exports.QUIZ_KINDS = QUIZ_KINDS;
