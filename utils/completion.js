'use strict';

const sid = (value) => String(value);

/**
 * Pure rule for course completion (and certificate eligibility):
 * every published lesson is completed AND every published quiz (that a
 * learner can see) has at least one passing attempt. A course with no
 * published lessons never completes.
 *
 * @param {object} data
 * @param {Array<{_id}>} data.lessons    published lessons
 * @param {Array<{lesson, completedAt}>} data.progress  completed progress rows
 * @param {Array<{_id}>} data.quizzes    published, learner-visible quizzes
 * @param {Array<{quiz, passed, submittedAt}>} data.attempts  learner's attempts
 */
function evaluateCompletion({ lessons, progress, quizzes, attempts }) {
  const lessonIds = new Set(lessons.map((lesson) => sid(lesson._id)));
  const doneRows = progress.filter((row) => lessonIds.has(sid(row.lesson)));
  const lessonsDone = new Set(doneRows.map((row) => sid(row.lesson))).size;

  const firstPass = new Map();
  for (const attempt of attempts) {
    if (!attempt.passed) continue;
    const key = sid(attempt.quiz);
    const at = new Date(attempt.submittedAt);
    if (!firstPass.has(key) || at < firstPass.get(key)) firstPass.set(key, at);
  }
  const quizIds = quizzes.map((quiz) => sid(quiz._id));
  const quizzesPassed = quizIds.filter((id) => firstPass.has(id)).length;

  const eligible =
    lessons.length > 0 && lessonsDone === lessons.length && quizzesPassed === quizIds.length;

  let completedOn = null;
  if (eligible) {
    const dates = [
      ...doneRows.map((row) => new Date(row.completedAt).getTime()),
      ...quizIds.map((id) => firstPass.get(id).getTime()),
    ].filter(Number.isFinite);
    completedOn = dates.length ? new Date(Math.max(...dates)) : null;
  }

  return {
    lessonsTotal: lessons.length,
    lessonsDone,
    quizzesTotal: quizIds.length,
    quizzesPassed,
    eligible,
    completedOn,
  };
}

module.exports = { evaluateCompletion };
