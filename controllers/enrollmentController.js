'use strict';

const Course = require('../models/Course');
const Lesson = require('../models/Lesson');
const Enrollment = require('../models/Enrollment');
const Progress = require('../models/Progress');
const User = require('../models/User');
const { gainForLearners } = require('../services/learningGainService');
const asyncHandler = require('../utils/asyncHandler');
const { notFound } = require('../utils/httpError');
const {
  courseAccess,
  courseMatchesLearnerStrand,
} = require('../services/accessService');

async function loadPublishedCourse(id) {
  const course = await Course.findById(id);
  // Drafts and archived courses are not revealed to learners.
  if (!course || course.status !== 'published') throw notFound('That course could not be found.');
  return course;
}

exports.enroll = asyncHandler(async (req, res) => {
  const course = await loadPublishedCourse(req.params.id);
  if (
    Number(req.user.gradeLevel) !== course.gradeLevel ||
    !courseMatchesLearnerStrand(req.user, course)
  ) throw notFound('That course could not be found.');

  let enrollment = await Enrollment.findOne({ learner: req.user._id, course: course._id });
  if (!enrollment) {
    enrollment = await Enrollment.create({
      learner: req.user._id,
      course: course._id,
      status: 'pending',
      requestedAt: new Date(),
    });
    req.flash('success', `Your request to join "${course.title}" has been sent to the teacher for approval.`);
  } else if (enrollment.status === 'approved' || !enrollment.status) {
    req.flash('success', 'You are already enrolled in this course.');
  } else if (enrollment.status === 'pending') {
    req.flash('success', 'Your enrollment request is awaiting teacher approval.');
  } else {
    enrollment.status = 'pending';
    enrollment.requestedAt = new Date();
    await enrollment.save();
    req.flash('success', `Your request to join "${course.title}" has been sent again for approval.`);
  }
  res.redirect(`/courses/${course._id}`);
});

exports.unenroll = asyncHandler(async (req, res) => {
  const course = await Course.findById(req.params.id);
  if (!course) throw notFound('That course could not be found.');
  await Enrollment.deleteOne({ learner: req.user._id, course: course._id });
  req.flash('success', `You have left "${course.title}". Your progress and quiz results are kept if you re-enrol.`);
  res.redirect(`/courses/${course._id}`);
});

/**
 * Course roster for staff. Administrators and the course owner see enrolled
 * learners; a teacher only sees those assigned to them (the rest are counted
 * but not listed).
 */
exports.roster = asyncHandler(async (req, res) => {
  const course = await Course.findById(req.params.id).populate('owner', 'name');
  if (!course) throw notFound('That course could not be found.');
  if (courseAccess(req.user, course) !== 'manage') throw notFound();

  const enrollments = await Enrollment.find({ course: course._id })
    .populate('learner', 'name email active assignedTeacher gradeLevel')
    .sort({ requestedAt: 1, enrolledAt: 1 })
    .lean();
  const withLearner = enrollments.filter((row) => row.learner);
  const visible =
    req.user.role === 'admin'
      ? withLearner
      : withLearner.filter(
          (row) =>
            row.status === 'pending' ||
            String(row.learner.assignedTeacher) === String(req.user._id)
        );
  const pendingCount = visible.filter((row) => row.status === 'pending').length;
  const activeRows = visible.filter((row) => row.status === 'approved' || !row.status);

  const totalLessons = await Lesson.countDocuments({ course: course._id, status: 'published' });
  const lessonIds = await Lesson.find({ course: course._id, status: 'published' }).distinct('_id');
  const doneRows = await Progress.aggregate([
    { $match: { course: course._id, completed: true, lesson: { $in: lessonIds }, learner: { $in: activeRows.map((row) => row.learner._id) } } },
    { $group: { _id: '$learner', n: { $sum: 1 } } },
  ]);
  const doneBy = new Map(doneRows.map((row) => [String(row._id), row.n]));

  const tests = await gainForLearners(course._id, activeRows.map((row) => row.learner._id));

  const rows = visible.map((row) => {
    const done = doneBy.get(String(row.learner._id)) || 0;
    return {
      _id: row._id,
      learner: row.learner,
      status: row.status || 'approved',
      requestedAt: row.requestedAt,
      enrolledAt: row.enrolledAt,
      done,
      total: totalLessons,
      percent: totalLessons ? Math.round((done / totalLessons) * 100) : 0,
      gain: tests.byLearner.get(String(row.learner._id)) || null,
    };
  });

  res.render('courses/roster', {
    title: `${course.title} — learners`,
    course,
    rows,
    pendingCount,
    showGain: tests.hasPre || tests.hasPost,
    enrolledCount: activeRows.length,
    hiddenCount: withLearner.filter((row) => row.status === 'approved' || !row.status).length - activeRows.length,
  });
});

async function updateRequest(req, res, status) {
  const course = await Course.findById(req.params.id);
  if (!course || courseAccess(req.user, course) !== 'manage') throw notFound();

  const enrollment = await Enrollment.findOne({
    _id: req.params.enrollmentId,
    course: course._id,
    status: 'pending',
  }).populate('learner', 'name role gradeLevel seniorHighStrand');
  if (!enrollment || !enrollment.learner || enrollment.learner.role !== 'learner') {
    throw notFound('That enrollment request could not be found.');
  }

  if (
    status === 'approved' &&
    (
      course.status !== 'published' ||
      enrollment.learner.gradeLevel !== course.gradeLevel ||
      !courseMatchesLearnerStrand(enrollment.learner, course)
    )
  ) {
    req.flash('error', 'This learner is no longer eligible for the course year level or strand. The request was not approved.');
    return res.redirect(`/courses/${course._id}/learners`);
  }

  enrollment.status = status;
  if (status === 'approved') enrollment.enrolledAt = new Date();
  await enrollment.save();
  req.flash('success', status === 'approved'
    ? `${enrollment.learner.name} is now enrolled in "${course.title}".`
    : `The enrollment request from ${enrollment.learner.name} was declined.`);
  return res.redirect(`/courses/${course._id}/learners`);
}

exports.approve = asyncHandler((req, res) => updateRequest(req, res, 'approved'));
exports.reject = asyncHandler((req, res) => updateRequest(req, res, 'rejected'));
