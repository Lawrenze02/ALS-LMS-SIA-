'use strict';

const User = require('../models/User');
const QuizAttempt = require('../models/QuizAttempt');
const asyncHandler = require('../utils/asyncHandler');
const { notFound, forbidden } = require('../utils/httpError');
const { canViewLearner } = require('../services/accessService');

/**
 * Learners see their own results; teachers see results of the learners
 * assigned to them; administrators see everything.
 */
exports.index = asyncHandler(async (req, res) => {
  let filter;
  if (req.user.role === 'learner') {
    filter = { learner: req.user._id };
  } else if (req.user.role === 'teacher') {
    const learnerIds = await User.find({ role: 'learner', assignedTeacher: req.user._id }).distinct('_id');
    filter = { learner: { $in: learnerIds } };
  } else {
    filter = {};
  }

  const attempts = await QuizAttempt.find(filter)
    .sort({ submittedAt: -1 })
    .limit(200)
    .populate('learner', 'name email')
    .populate({ path: 'quiz', select: 'title course', populate: { path: 'course', select: 'title' } })
    .lean();

  res.render('attempts/index', {
    title: req.user.role === 'learner' ? 'My results' : 'Quiz results',
    attempts,
  });
});

exports.show = asyncHandler(async (req, res) => {
  const attempt = await QuizAttempt.findById(req.params.id)
    .populate('learner', 'name email role assignedTeacher')
    .populate({ path: 'quiz', select: 'title course maxAttempts', populate: { path: 'course', select: 'title' } })
    .lean();
  if (!attempt || !attempt.learner) throw notFound('That result could not be found.');

  if (!canViewLearner(req.user, attempt.learner)) {
    throw forbidden('You do not have permission to view this result.');
  }

  res.render('attempts/show', {
    title: 'Quiz result',
    attempt,
    isOwner: String(attempt.learner._id) === String(req.user._id),
  });
});
