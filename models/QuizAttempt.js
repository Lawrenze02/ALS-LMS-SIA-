'use strict';

const mongoose = require('mongoose');

const { Schema } = mongoose;

// A snapshot of each answered question, so results stay accurate even if the
// quiz is edited later.
const answerSchema = new Schema(
  {
    prompt: { type: String, required: true },
    choices: { type: [String], required: true },
    selectedIndex: { type: Number, required: true, min: 0 },
    correctIndex: { type: Number, required: true, min: 0 },
    isCorrect: { type: Boolean, required: true },
  },
  { _id: false }
);

const quizAttemptSchema = new Schema({
  learner: {
    type: Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'An attempt must belong to a learner.'],
  },
  quiz: {
    type: Schema.Types.ObjectId,
    ref: 'Quiz',
    required: [true, 'An attempt must belong to a quiz.'],
  },
  answers: { type: [answerSchema], default: [] },
  score: { type: Number, required: true, min: 0 },
  total: { type: Number, required: true, min: 1 },
  percent: { type: Number, required: true, min: 0, max: 100 },
  // Snapshot of the pass mark when the quiz was taken, and the outcome.
  passingScore: { type: Number, default: 0, min: 0, max: 100 },
  passed: { type: Boolean, default: false },
  submittedAt: { type: Date, default: Date.now },
  // 1, 2, 3... per learner and quiz. The unique index below makes two
  // simultaneous submissions unable to both take the same attempt slot.
  attemptNo: { type: Number, min: 1 },
});

quizAttemptSchema.index({ learner: 1, submittedAt: -1 });
quizAttemptSchema.index({ quiz: 1, learner: 1 });
quizAttemptSchema.index(
  { quiz: 1, learner: 1, attemptNo: 1 },
  { unique: true, partialFilterExpression: { attemptNo: { $type: 'number' } } }
);

module.exports = mongoose.model('QuizAttempt', quizAttemptSchema);
