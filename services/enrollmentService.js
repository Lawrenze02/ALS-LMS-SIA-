'use strict';

const Enrollment = require('../models/Enrollment');
const { courseMatchesLearnerStrand } = require('./accessService');

async function isEnrolled(learnerId, courseId) {
  return Boolean(
    await Enrollment.exists({
      learner: learnerId,
      course: courseId,
      status: { $in: ['approved', null] },
    })
  );
}

/** Ids of the courses a learner is enrolled in. */
function enrolledCourseIds(learnerId) {
  return Enrollment.find({
    learner: learnerId,
    status: { $in: ['approved', null] },
  }).distinct('course');
}

/**
 * Route guard used by lesson/quiz/progress handlers. Learners must be enrolled
 * in the course; other roles always pass. When the learner is not enrolled the
 * response is already sent (redirect to the course page) and false is returned.
 */
async function ensureEnrolled(req, res, course) {
  if (req.user.role !== 'learner') return true;
  if (Number(req.user.gradeLevel) !== course.gradeLevel) {
    req.flash('error', 'This course is not available for your year level.');
    res.redirect('/courses');
    return false;
  }
  if (!courseMatchesLearnerStrand(req.user, course)) {
    req.flash('error', 'This course is not available for your senior high school strand.');
    res.redirect('/courses');
    return false;
  }
  if (await isEnrolled(req.user._id, course._id)) return true;
  req.flash('error', 'Enrol in this course to access its lessons and quizzes.');
  res.redirect(`/courses/${course._id}`);
  return false;
}

module.exports = { isEnrolled, enrolledCourseIds, ensureEnrolled };
