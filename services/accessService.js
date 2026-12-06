'use strict';

/**
 * Pure permission rules (no database access) so they are easy to test.
 *
 *  - admin:   manages everything
 *  - teacher: manages the courses they own (and the lessons/quizzes in them);
 *             sees results of learners assigned to them
 *  - learner: sees published content only; own progress and results only
 */

const { notFound, forbidden } = require('../utils/httpError');
const { idOf, sameId } = require('../utils/objectId');
const {
  getSubjectsForGradeAndStrand,
  isSubjectForGradeAndStrand,
} = require('../utils/subjects');

function canManageCourse(user, course) {
  if (!user || !course) return false;
  if (user.role === 'admin') return true;
  return user.role === 'teacher' && sameId(course.owner, user._id);
}

function courseMatchesLearnerStrand(user, course) {
  if (!user || !course || user.role !== 'learner' || Number(user.gradeLevel) < 11) return true;
  const learnerStrand = user.seniorHighStrand || 'ALL';
  if (!getSubjectsForGradeAndStrand(user.gradeLevel, learnerStrand).includes(course.subject)) return false;
  if (
    course.seniorHighStrand === 'ALL' &&
    !isSubjectForGradeAndStrand(course.gradeLevel, course.subject, 'ALL')
  ) return false;
  if (!course.seniorHighStrand || course.seniorHighStrand === 'ALL') return true;
  return course.seniorHighStrand === learnerStrand;
}

function learnerCourseStrandFilter(user) {
  if (Number(user.gradeLevel) < 11) return null;
  const learnerStrand = user.seniorHighStrand || 'ALL';
  const subjects = getSubjectsForGradeAndStrand(user.gradeLevel, learnerStrand);
  const allowed = [{ seniorHighStrand: { $in: [null, '', 'ALL'] } }];
  if (user.seniorHighStrand) allowed.push({ seniorHighStrand: user.seniorHighStrand });
  return { $and: [{ subject: { $in: subjects } }, { $or: allowed }] };
}

/**
 * @returns {'manage'|'view'} or throws 404/403
 *  - learners get 'view' on published courses and 404 on anything else
 *    (drafts are not revealed)
 *  - teachers who do not own the course get 403
 */
function courseAccess(user, course) {
  if (canManageCourse(user, course)) return 'manage';
  if (user.role === 'learner') {
    if (course.status === 'published') return 'view';
    throw notFound();
  }
  throw forbidden('You do not have permission to manage this course.');
}

/** Lesson access given the (already loaded) parent course. */
function lessonAccess(user, lesson, course) {
  const access = courseAccess(user, course);
  if (access === 'view' && lesson.status !== 'published') throw notFound();
  return access;
}

/** Can this user see results/progress of the given learner account? */
function canViewLearner(user, learner) {
  if (!user || !learner || learner.role !== 'learner') return false;
  if (user.role === 'admin') return true;
  if (user.role === 'teacher') return sameId(learner.assignedTeacher, user._id);
  if (user.role === 'learner') return sameId(learner._id, user._id);
  return false;
}

module.exports = {
  canManageCourse,
  courseMatchesLearnerStrand,
  learnerCourseStrandFilter,
  courseAccess,
  lessonAccess,
  canViewLearner,
  idOf,
};
