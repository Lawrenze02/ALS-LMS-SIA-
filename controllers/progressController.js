'use strict';

const User = require('../models/User');
const Course = require('../models/Course');
const Lesson = require('../models/Lesson');
const Progress = require('../models/Progress');
const Quiz = require('../models/Quiz');
const QuizAttempt = require('../models/QuizAttempt');
const Enrollment = require('../models/Enrollment');
const Assignment = require('../models/Assignment');
const {
  GRADE_LEVELS,
  SHS_STRANDS,
  SHS_STRAND_VALUES,
  teachingLevelForGrade,
} = require('../utils/subjects');
const asyncHandler = require('../utils/asyncHandler');
const { notFound, forbidden } = require('../utils/httpError');
const { str } = require('../utils/validation');
const { canViewLearner, learnerCourseStrandFilter } = require('../services/accessService');
const { ensureEnrolled } = require('../services/enrollmentService');
const {
  courseProgressForLearner,
  overallFromProgress,
  summariesForLearners,
} = require('../services/progressService');

/** Enrolled, published courses with their published lessons and the learner's completion. */
async function buildLearnerProgress(learnerId) {
  const enrolledIds = await Enrollment.find({
    learner: learnerId,
    status: { $in: ['approved', null] },
  }).distinct('course');
  const learner = await User.findById(learnerId).select('gradeLevel seniorHighStrand').lean();
  const strandFilter = learner ? learnerCourseStrandFilter({ ...learner, role: 'learner' }) : null;
  const courses = await Course.find({
    _id: { $in: enrolledIds },
    status: 'published',
    gradeLevel: learner ? learner.gradeLevel : null,
    ...(strandFilter ? { $and: [strandFilter] } : {}),
  }).sort({ title: 1 }).lean();
  const courseIds = courses.map((course) => course._id);
  const assignments = await Assignment.find({ course: { $in: courseIds }, status: 'published' })
    .select('_id title course')
    .sort({ createdAt: -1 })
    .lean();
  const assignmentsByCourse = new Map(courseIds.map((id) => [String(id), []]));
  for (const assignment of assignments) {
    assignmentsByCourse.get(String(assignment.course)).push(assignment);
  }
  const lessons = await Lesson.find({ course: { $in: courseIds }, status: 'published' })
    .sort({ order: 1, createdAt: 1 })
    .select('title course')
    .lean();
  const done = await Progress.find({
    learner: learnerId,
    completed: true,
    lesson: { $in: lessons.map((lesson) => lesson._id) },
  })
    .select('lesson completedAt')
    .lean();

  const completed = new Map(done.map((row) => [String(row.lesson), row.completedAt]));
  const lessonsByCourse = new Map(courseIds.map((id) => [String(id), []]));
  for (const lesson of lessons) lessonsByCourse.get(String(lesson.course)).push(lesson);

  const progress = await courseProgressForLearner(learnerId, courseIds);
  return {
    courses,
    lessonsByCourse,
    assignmentsByCourse,
    completed,
    progress,
    overall: overallFromProgress(progress),
  };
}

/** Learners see their own progress; staff are sent to the learner overview. */
exports.index = asyncHandler(async (req, res) => {
  if (req.user.role !== 'learner') return res.redirect('/progress/learners');

  const data = await buildLearnerProgress(req.user._id);
  const attempts = await QuizAttempt.find({ learner: req.user._id })
    .sort({ submittedAt: -1 })
    .limit(10)
    .populate('quiz', 'title')
    .lean();

  return res.render('progress/me', { title: 'My progress', ...data, attempts });
});

exports.learners = asyncHandler(async (req, res) => {
  const filter = { role: 'learner' };
  if (req.user.role === 'teacher') filter.assignedTeacher = req.user._id;

  const learners = await User.find(filter)
    .select('name email active assignedTeacher gradeLevel seniorHighStrand')
    .populate('assignedTeacher', 'name')
    .sort({ name: 1 })
    .lean();
  const summaries = await summariesForLearners(learners.map((learner) => learner._id));

  res.render('progress/learners', { title: 'Learners', learners, summaries });
});

exports.learnerDetail = asyncHandler(async (req, res) => {
  const learner = await User.findById(req.params.learnerId)
    .select('name email role active assignedTeacher gradeLevel seniorHighStrand')
    .populate('assignedTeacher', 'name')
    .lean();
  if (!learner || learner.role !== 'learner') throw notFound('That learner could not be found.');

  // Teachers may only look at learners assigned to them.
  if (!canViewLearner(req.user, { ...learner, assignedTeacher: learner.assignedTeacher && learner.assignedTeacher._id })) {
    throw forbidden('This learner is not assigned to you.');
  }

  const data = await buildLearnerProgress(learner._id);
  const attempts = await QuizAttempt.find({ learner: learner._id })
    .sort({ submittedAt: -1 })
    .limit(50)
    .populate({ path: 'quiz', select: 'title course', populate: { path: 'course', select: 'title' } })
    .lean();

  res.render('progress/learner', {
    title: `${learner.name} — progress`,
    learner,
    gradeLevels: GRADE_LEVELS,
    shsStrands: SHS_STRANDS,
    shsStrandValues: SHS_STRAND_VALUES.filter((strand) => strand !== 'ALL'),
    attempts,
    ...data,
  });
});

exports.updateLearnerGrade = asyncHandler(async (req, res) => {
  const learner = await User.findById(req.params.learnerId);
  if (!learner || learner.role !== 'learner') throw notFound('That learner could not be found.');

  if (!canViewLearner(req.user, learner)) {
    throw forbidden('This learner is not assigned to you.');
  }

  const gradeLevel = Number(req.body.gradeLevel);
  if (!GRADE_LEVELS.includes(gradeLevel)) {
    req.flash('error', 'Choose a valid year level from Grade 7 to Grade 12.');
    return res.redirect(`/progress/learners/${learner._id}`);
  }

  const seniorHighStrand = str(req.body.seniorHighStrand, 30);
  if (
    gradeLevel >= 11 &&
    (!SHS_STRAND_VALUES.includes(seniorHighStrand) || seniorHighStrand === 'ALL')
  ) {
    req.flash('error', 'Choose a strand for Grade 11 or Grade 12.');
    return res.redirect(`/progress/learners/${learner._id}`);
  }

  if (learner.assignedTeacher) {
    const teacher = await User.findById(learner.assignedTeacher).select('teachingLevel').lean();
    if (teacher && teacher.teachingLevel && teacher.teachingLevel !== teachingLevelForGrade(gradeLevel)) {
      req.flash('error', 'Reassign this learner to a teacher for the new school level before changing the grade.');
      return res.redirect(`/progress/learners/${learner._id}`);
    }
  }

  learner.gradeLevel = gradeLevel;
  learner.seniorHighStrand = gradeLevel >= 11 ? seniorHighStrand : '';
  await learner.save();
  req.flash('success', `${learner.name}'s grade level was changed to Grade ${gradeLevel}${seniorHighStrand ? ` (${SHS_STRANDS[seniorHighStrand]})` : ''}.`);
  return res.redirect(`/progress/learners/${learner._id}`);
});

/** Factory for the "mark complete" / "mark not complete" actions. */
exports.setCompletion = (completed) =>
  asyncHandler(async (req, res) => {
    const lesson = await Lesson.findById(req.params.lessonId).populate('course', 'status gradeLevel');
    if (!lesson || lesson.status !== 'published' || !lesson.course || lesson.course.status !== 'published') {
      throw notFound('That lesson could not be found.');
    }
    if (!(await ensureEnrolled(req, res, lesson.course))) return undefined;

    if (completed) {
      const requiredQuizzes = await Quiz.find({
        course: lesson.course._id,
        lesson: lesson._id,
        status: 'published',
      }).select('_id').lean();
      if (requiredQuizzes.length) {
        const submittedQuizIds = await QuizAttempt.distinct('quiz', {
          learner: req.user._id,
          quiz: { $in: requiredQuizzes.map((quiz) => quiz._id) },
        });
        if (submittedQuizIds.length !== requiredQuizzes.length) {
          req.flash('error', 'Submit every published quiz for this lesson before marking it complete.');
          return res.redirect(`/lessons/${lesson._id}`);
        }
      }
    }

    await Progress.findOneAndUpdate(
      { learner: req.user._id, lesson: lesson._id },
      { $set: { course: lesson.course._id, completed, completedAt: completed ? new Date() : null } },
      { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true }
    );

    req.flash('success', completed ? 'Lesson marked as complete.' : 'Lesson marked as not complete.');
    return res.redirect(`/lessons/${lesson._id}`);
  });
