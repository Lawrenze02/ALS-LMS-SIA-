'use strict';

/**
 * Deleting content also removes the records that point at it, so no orphaned
 * quiz attempts or progress rows are left behind. The parent document is
 * deleted last so a failed run can simply be retried.
 */

const Course = require('../models/Course');
const Lesson = require('../models/Lesson');
const Quiz = require('../models/Quiz');
const QuizAttempt = require('../models/QuizAttempt');
const Progress = require('../models/Progress');
const Enrollment = require('../models/Enrollment');
const Announcement = require('../models/Announcement');
const Material = require('../models/Material');
const Assignment = require('../models/Assignment');
const Submission = require('../models/Submission');
const { removeFiles } = require('./fileStorage');

async function deleteQuizCascade(quizId) {
  await QuizAttempt.deleteMany({ quiz: quizId });
  await Quiz.deleteOne({ _id: quizId });
}

async function deleteLessonCascade(lessonId) {
  await Progress.deleteMany({ lesson: lessonId });
  // Quizzes attached to the lesson stay in the course, just unattached.
  await Quiz.updateMany({ lesson: lessonId }, { $set: { lesson: null } });
  await Lesson.deleteOne({ _id: lessonId });
}

/** Deletes an assignment, every submission to it and all of their files on disk. */
async function deleteAssignmentCascade(assignment) {
  const submissions = await Submission.find({ assignment: assignment._id }).select('files').lean();
  await Submission.deleteMany({ assignment: assignment._id });
  await Assignment.deleteOne({ _id: assignment._id });
  for (const submission of submissions) await removeFiles(submission.files);
  await removeFiles(assignment.files);
}

async function deleteCourseCascade(courseId) {
  const lessonIds = await Lesson.find({ course: courseId }).distinct('_id');
  const quizIds = await Quiz.find({ course: courseId }).distinct('_id');
  await QuizAttempt.deleteMany({ quiz: { $in: quizIds } });
  await Progress.deleteMany({ lesson: { $in: lessonIds } });
  // Collect files first; they are removed from disk once the records are gone.
  const materials = await Material.find({ course: courseId }).select('files').lean();
  const assignments = await Assignment.find({ course: courseId }).select('files').lean();
  const submissions = await Submission.find({ course: courseId }).select('files').lean();
  await Submission.deleteMany({ course: courseId });
  await Assignment.deleteMany({ course: courseId });
  await Material.deleteMany({ course: courseId });
  for (const group of [...materials, ...assignments, ...submissions]) await removeFiles(group.files);
  await Enrollment.deleteMany({ course: courseId });
  await Announcement.deleteMany({ course: courseId });
  await Quiz.deleteMany({ course: courseId });
  await Lesson.deleteMany({ course: courseId });
  await Course.deleteOne({ _id: courseId });
}

module.exports = { deleteQuizCascade, deleteLessonCascade, deleteCourseCascade, deleteAssignmentCascade };
