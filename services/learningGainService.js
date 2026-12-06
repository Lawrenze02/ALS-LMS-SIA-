'use strict';

const Quiz = require('../models/Quiz');
const QuizAttempt = require('../models/QuizAttempt');
const { learningGain } = require('../utils/learningGain');

/**
 * Pre-test / post-test results of the given learners in one course.
 * @returns {Promise<{ hasPre: boolean, hasPost: boolean, byLearner: Map<string, {pre, post, gain, label}> }>}
 */
async function gainForLearners(courseId, learnerIds) {
  const tests = await Quiz.find({ course: courseId, kind: { $in: ['pretest', 'posttest'] }, status: 'published' })
    .select('_id kind')
    .lean();
  const preIds = tests.filter((t) => t.kind === 'pretest').map((t) => t._id);
  const postIds = tests.filter((t) => t.kind === 'posttest').map((t) => t._id);
  const byLearner = new Map();
  const result = { hasPre: preIds.length > 0, hasPost: postIds.length > 0, byLearner };
  if (!tests.length || !learnerIds.length) return result;

  const attempts = await QuizAttempt.find({
    learner: { $in: learnerIds },
    quiz: { $in: [...preIds, ...postIds] },
  })
    .select('learner quiz percent submittedAt')
    .lean();

  const preSet = new Set(preIds.map(String));
  const groups = new Map(learnerIds.map((id) => [String(id), { pre: [], post: [] }]));
  for (const attempt of attempts) {
    const group = groups.get(String(attempt.learner));
    if (!group) continue;
    (preSet.has(String(attempt.quiz)) ? group.pre : group.post).push(attempt);
  }
  for (const [id, group] of groups) byLearner.set(id, learningGain(group.pre, group.post));
  return result;
}

module.exports = { gainForLearners };
