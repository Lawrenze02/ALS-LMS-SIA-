'use strict';

const User = require('../models/User');
const Course = require('../models/Course');
const Lesson = require('../models/Lesson');
const Quiz = require('../models/Quiz');
const QuizAttempt = require('../models/QuizAttempt');
const Enrollment = require('../models/Enrollment');
const Announcement = require('../models/Announcement');
const Assignment = require('../models/Assignment');
const Submission = require('../models/Submission');
const asyncHandler = require('../utils/asyncHandler');
const { courseProgressForLearner, overallFromProgress } = require('../services/progressService');
const { learnerCourseStrandFilter } = require('../services/accessService');

async function learnerDashboard(req, res) {
  const enrolledIds = await Enrollment.find({
    learner: req.user._id,
    status: { $in: ['approved', null] },
  }).distinct('course');
  const restrictions = [];
  if (req.user.communityLearningCenter) {
    restrictions.push({
      $or: [{ communityLearningCenter: null }, { communityLearningCenter: req.user.communityLearningCenter }],
    });
  }
  const strandFilter = learnerCourseStrandFilter(req.user);
  if (strandFilter) restrictions.push(strandFilter);
  const courses = await Course.find({
    _id: { $in: enrolledIds },
    status: 'published',
    gradeLevel: req.user.gradeLevel,
    ...(restrictions.length ? { $and: restrictions } : {}),
  }).sort({ title: 1 }).lean();
  const announcements = await Announcement.find({ course: { $in: courses.map((course) => course._id) } })
    .sort({ createdAt: -1 })
    .limit(5)
    .populate('course', 'title')
    .lean();
  const progress = await courseProgressForLearner(req.user._id, courses.map((course) => course._id));
  const recentAttempts = await QuizAttempt.find({ learner: req.user._id })
    .sort({ submittedAt: -1 })
    .limit(5)
    .populate('quiz', 'title')
    .lean();

  // Published assignments in enrolled courses that the learner has not handed in yet, soonest due first.
  const assignments = await Assignment.find({ course: { $in: courses.map((c) => c._id) }, status: 'published' })
    .select('title course dueDate maxPoints')
    .populate('course', 'title')
    .lean();
  const handedIn = new Set(
    (await Submission.find({ learner: req.user._id, assignment: { $in: assignments.map((a) => a._id) } })
      .select('assignment')
      .lean()).map((row) => String(row.assignment))
  );
  const todo = assignments
    .filter((a) => !handedIn.has(String(a._id)))
    .sort((a, b) => (a.dueDate ? a.dueDate.getTime() : Infinity) - (b.dueDate ? b.dueDate.getTime() : Infinity))
    .slice(0, 5);

  res.render('dashboard/learner', {
    title: 'Dashboard',
    courses,
    progress,
    overall: overallFromProgress(progress),
    recentAttempts,
    announcements,
    todo,
  });
}

async function teacherDashboard(req, res) {
  const courses = await Course.find({ owner: req.user._id }).sort({ updatedAt: -1 }).lean();
  const courseIds = courses.map((course) => course._id);
  const quizIds = await Quiz.distinct('_id', { course: { $in: courseIds } });
  const learners = await User.find({ role: 'learner', assignedTeacher: req.user._id })
    .select('name email active')
    .sort({ name: 1 })
    .lean();

  const [lessonCount, quizCount, recentAttempts] = await Promise.all([
    Lesson.countDocuments({ course: { $in: courseIds } }),
    Quiz.countDocuments({ course: { $in: courseIds } }),
    QuizAttempt.find({
      learner: { $in: learners.map((learner) => learner._id) },
      quiz: { $in: quizIds },
    })
      .sort({ submittedAt: -1 })
      .limit(8)
      .populate('learner', 'name')
      .populate('quiz', 'title')
      .lean(),
  ]);

  // Submitted work from assigned learners that has not been graded yet (oldest first).
  const toGrade = await Submission.find({
    learner: { $in: learners.map((learner) => learner._id) },
    gradedAt: null,
  })
    .sort({ submittedAt: 1 })
    .limit(8)
    .populate('learner', 'name')
    .populate('assignment', 'title')
    .lean();

  res.render('dashboard/teacher', {
    title: 'Dashboard',
    courses,
    learners,
    lessonCount,
    quizCount,
    recentAttempts,
    toGrade,
  });
}

async function adminDashboard(req, res) {
  const [learners, teachers, admins, inactive, courses, lessons, quizzes, attempts, recentUsers, teacherAccounts, teacherCounts, unassignedLearners] =
    await Promise.all([
      User.countDocuments({ role: 'learner' }),
      User.countDocuments({ role: 'teacher' }),
      User.countDocuments({ role: 'admin' }),
      User.countDocuments({ active: false }),
      Course.countDocuments({}),
      Lesson.countDocuments({}),
      Quiz.countDocuments({}),
      QuizAttempt.countDocuments({}),
      User.find({}).sort({ createdAt: -1 }).limit(6).select('name email role active createdAt').lean(),
      User.find({ role: 'teacher' }).select('name active teachingLevel').sort({ name: 1 }).lean(),
      User.aggregate([
        { $match: { role: 'learner', assignedTeacher: { $ne: null } } },
        { $group: { _id: '$assignedTeacher', learners: { $sum: 1 } } },
      ]),
      User.countDocuments({ role: 'learner', assignedTeacher: null }),
    ]);
  const countByTeacher = new Map(teacherCounts.map((row) => [String(row._id), row.learners]));
  const teacherAssignments = teacherAccounts.map((teacher) => ({
    ...teacher,
    learnerCount: countByTeacher.get(String(teacher._id)) || 0,
  }));

  res.render('dashboard/admin', {
    title: 'Dashboard',
    stats: { learners, teachers, admins, inactive, courses, lessons, quizzes, attempts },
    teacherAssignments,
    unassignedLearners,
    recentUsers,
  });
}

exports.show = asyncHandler(async (req, res) => {
  if (req.user.role === 'admin') return adminDashboard(req, res);
  if (req.user.role === 'teacher') return teacherDashboard(req, res);
  return learnerDashboard(req, res);
});
