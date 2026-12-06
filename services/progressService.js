'use strict';

const Course = require('../models/Course');
const Lesson = require('../models/Lesson');
const Progress = require('../models/Progress');
const QuizAttempt = require('../models/QuizAttempt');
const Enrollment = require('../models/Enrollment');
const User = require('../models/User');
const { courseMatchesLearnerStrand } = require('./accessService');

/**
 * Per-course completion for one learner. Only published lessons count.
 * @returns {Promise<Map<string, {total:number, done:number, percent:number}>>}
 */
async function courseProgressForLearner(learnerId, courseIds) {
  const result = new Map(courseIds.map((id) => [String(id), { total: 0, done: 0, percent: 0 }]));
  if (courseIds.length === 0) return result;

  const lessons = await Lesson.find({ course: { $in: courseIds }, status: 'published' })
    .select('_id course')
    .lean();
  const completed = await Progress.find({
    learner: learnerId,
    completed: true,
    lesson: { $in: lessons.map((lesson) => lesson._id) },
  })
    .select('lesson')
    .lean();
  const completedIds = new Set(completed.map((row) => String(row.lesson)));

  for (const lesson of lessons) {
    const entry = result.get(String(lesson.course));
    entry.total += 1;
    if (completedIds.has(String(lesson._id))) entry.done += 1;
  }
  for (const entry of result.values()) {
    entry.percent = entry.total ? Math.round((entry.done / entry.total) * 100) : 0;
  }
  return result;
}

/** Sum of per-course progress into one overall figure. */
function overallFromProgress(progressMap) {
  let total = 0;
  let done = 0;
  for (const entry of progressMap.values()) {
    total += entry.total;
    done += entry.done;
  }
  return { total, done, percent: total ? Math.round((done / total) * 100) : 0 };
}

/**
 * Overall progress and quiz average for many learners (teacher/admin lists).
 * Progress is measured against the published lessons of the courses each
 * learner is enrolled in.
 * @returns {Promise<Map<string, {lessonsDone, totalLessons, percent, attempts, avgScore}>>}
 */
async function summariesForLearners(learnerIds) {
  const summaries = new Map();
  if (learnerIds.length === 0) return summaries;

  const enrollments = await Enrollment.find({
    learner: { $in: learnerIds },
    status: { $in: ['approved', null] },
  }).select('learner course').lean();
  const learners = await User.find({ _id: { $in: learnerIds } })
    .select('_id gradeLevel seniorHighStrand')
    .lean();
  const learnerById = new Map(learners.map((learner) => [String(learner._id), learner]));
  const gradeByLearner = new Map(learners.map((learner) => [String(learner._id), learner.gradeLevel]));
  const courseIds = [...new Set(enrollments.map((row) => String(row.course)))];
  const published = (
    await Course.find({ _id: { $in: courseIds }, status: 'published' })
      .select('_id gradeLevel seniorHighStrand')
      .lean()
  ).filter((course) => enrollments.some(
    (row) => {
      const learner = learnerById.get(String(row.learner));
      return String(row.course) === String(course._id) &&
        gradeByLearner.get(String(row.learner)) === course.gradeLevel &&
        courseMatchesLearnerStrand({ ...learner, role: 'learner' }, course);
    }
  ));
  const publishedCourseIds = published.map((course) => String(course._id));
  const gradeByCourse = new Map(published.map((course) => [String(course._id), course.gradeLevel]));
  const courseById = new Map(published.map((course) => [String(course._id), course]));

  const lessons = await Lesson.find({ course: { $in: publishedCourseIds }, status: 'published' })
    .select('_id course')
    .lean();
  const lessonsByCourse = new Map();
  for (const lesson of lessons) {
    const key = String(lesson.course);
    if (!lessonsByCourse.has(key)) lessonsByCourse.set(key, new Set());
    lessonsByCourse.get(key).add(String(lesson._id));
  }

  // Lessons each learner is expected to complete.
  const expected = new Map(learnerIds.map((id) => [String(id), new Set()]));
  for (const row of enrollments) {
    const learner = learnerById.get(String(row.learner));
    const course = courseById.get(String(row.course));
    if (
      gradeByLearner.get(String(row.learner)) !== gradeByCourse.get(String(row.course)) ||
      !course || !courseMatchesLearnerStrand({ ...learner, role: 'learner' }, course)
    ) continue;
    for (const lessonId of lessonsByCourse.get(String(row.course)) || []) {
      expected.get(String(row.learner)).add(lessonId);
    }
  }

  const [doneRows, attemptRows] = await Promise.all([
    Progress.find({ learner: { $in: learnerIds }, completed: true, lesson: { $in: lessons.map((l) => l._id) } })
      .select('learner lesson')
      .lean(),
    QuizAttempt.aggregate([
      { $match: { learner: { $in: learnerIds } } },
      { $group: { _id: '$learner', attempts: { $sum: 1 }, avg: { $avg: '$percent' } } },
    ]),
  ]);

  const doneBy = new Map(learnerIds.map((id) => [String(id), new Set()]));
  for (const row of doneRows) {
    const wanted = expected.get(String(row.learner));
    if (wanted && wanted.has(String(row.lesson))) doneBy.get(String(row.learner)).add(String(row.lesson));
  }
  const attemptsBy = new Map(attemptRows.map((row) => [String(row._id), row]));

  for (const id of learnerIds) {
    const key = String(id);
    const totalLessons = expected.get(key).size;
    const lessonsDone = doneBy.get(key).size;
    const attempts = attemptsBy.get(key);
    summaries.set(key, {
      lessonsDone,
      totalLessons,
      percent: totalLessons ? Math.round((lessonsDone / totalLessons) * 100) : 0,
      attempts: attempts ? attempts.attempts : 0,
      avgScore: attempts ? Math.round(attempts.avg) : null,
    });
  }
  return summaries;
}

/** Map of courseId -> number of documents of `Model`, optionally filtered. */
async function countByCourse(Model, courseIds, extraFilter = {}) {
  if (courseIds.length === 0) return new Map();
  const rows = await Model.aggregate([
    { $match: { course: { $in: courseIds }, ...extraFilter } },
    { $group: { _id: '$course', n: { $sum: 1 } } },
  ]);
  return new Map(rows.map((row) => [String(row._id), row.n]));
}

module.exports = {
  courseProgressForLearner,
  overallFromProgress,
  summariesForLearners,
  countByCourse,
};
