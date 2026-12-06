'use strict';

const Lesson = require('../models/Lesson');
const Quiz = require('../models/Quiz');
const Progress = require('../models/Progress');
const QuizAttempt = require('../models/QuizAttempt');

const { evaluateCompletion } = require('../utils/completion');

const sid = (value) => String(value);

/** Loads the data for one learner and course and applies evaluateCompletion. */
async function courseCompletion(learnerId, courseId) {
  const lessons = await Lesson.find({ course: courseId, status: 'published' }).select('_id').lean();
  const lessonIds = new Set(lessons.map((lesson) => sid(lesson._id)));

  // A pre-test is a diagnostic taken before learning, so it never blocks completion or the certificate.
  const allQuizzes = await Quiz.find({ course: courseId, status: 'published', kind: { $ne: 'pretest' } }).select('_id lesson').lean();
  const quizzes = allQuizzes.filter((quiz) => !quiz.lesson || lessonIds.has(sid(quiz.lesson)));

  const [progress, attempts] = await Promise.all([
    Progress.find({ learner: learnerId, completed: true, lesson: { $in: lessons.map((l) => l._id) } })
      .select('lesson completedAt')
      .lean(),
    QuizAttempt.find({ learner: learnerId, quiz: { $in: quizzes.map((q) => q._id) } })
      .select('quiz passed submittedAt')
      .lean(),
  ]);

  return evaluateCompletion({ lessons, progress, quizzes, attempts });
}

module.exports = { evaluateCompletion, courseCompletion };
