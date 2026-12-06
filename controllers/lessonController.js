'use strict';

const Course = require('../models/Course');
const Lesson = require('../models/Lesson');
const { LESSON_STATUSES, MAX_LESSON_CONTENT_LENGTH } = require('../models/Lesson');
const Quiz = require('../models/Quiz');
const QuizAttempt = require('../models/QuizAttempt');
const Progress = require('../models/Progress');
const asyncHandler = require('../utils/asyncHandler');
const { notFound } = require('../utils/httpError');
const { errorsFrom, fromMongooseError, str } = require('../utils/validation');
const { courseAccess, lessonAccess } = require('../services/accessService');
const { deleteLessonCascade } = require('../services/cascade');
const { ensureEnrolled } = require('../services/enrollmentService');

async function loadCourse(id) {
  const course = await Course.findById(id);
  if (!course) throw notFound('That course could not be found.');
  return course;
}

async function loadLessonWithCourse(id) {
  const lesson = await Lesson.findById(id);
  if (!lesson) throw notFound('That lesson could not be found.');
  const course = await Course.findById(lesson.course);
  if (!course) throw notFound('That lesson could not be found.');
  return { lesson, course };
}

function renderForm(res, { status = 200, course, lesson = null, values, errors }) {
  const options = {
    title: lesson ? `Edit ${lesson.title}` : 'New lesson',
    isEdit: Boolean(lesson),
    course,
    lesson,
    values,
    statuses: LESSON_STATUSES,
    maxContentLength: MAX_LESSON_CONTENT_LENGTH,
  };
  if (errors) options.errors = errors;
  return res.status(status).render('lessons/form', options);
}

function valuesFromBody(body) {
  const order = Number.parseInt(body.order, 10);
  return {
    title: str(body.title, 150).trim(),
    description: str(body.description, 500).trim(),
    content: str(body.content, MAX_LESSON_CONTENT_LENGTH).trim(),
    resourceUrl: str(body.resourceUrl, 500).trim(),
    status: LESSON_STATUSES.includes(body.status) ? body.status : 'draft',
    order: Number.isInteger(order) ? order : 0,
  };
}

exports.newForm = asyncHandler(async (req, res) => {
  const course = await loadCourse(req.params.courseId);
  if (courseAccess(req.user, course) !== 'manage') throw notFound();
  const next = (await Lesson.countDocuments({ course: course._id })) + 1;
  renderForm(res, {
    course,
    values: { title: '', description: '', content: '', resourceUrl: '', status: 'draft', order: next },
  });
});

exports.create = asyncHandler(async (req, res) => {
  const course = await loadCourse(req.params.courseId);
  if (courseAccess(req.user, course) !== 'manage') throw notFound();

  const validation = errorsFrom(req);
  const values = valuesFromBody(req.body);
  if (validation.any) return renderForm(res, { status: 400, course, values, errors: validation });

  try {
    const lesson = await Lesson.create({ ...values, course: course._id });
    req.flash('success', `Lesson "${lesson.title}" created.`);
    return res.redirect(`/courses/${course._id}`);
  } catch (err) {
    const mongooseErrors = fromMongooseError(err);
    if (mongooseErrors) return renderForm(res, { status: 400, course, values, errors: mongooseErrors });
    throw err;
  }
});

exports.show = asyncHandler(async (req, res) => {
  const { lesson, course } = await loadLessonWithCourse(req.params.id);
  const manage = lessonAccess(req.user, lesson, course) === 'manage';
  if (!manage && !(await ensureEnrolled(req, res, course))) return undefined;

  const siblings = await Lesson.find({ course: course._id, ...(manage ? {} : { status: 'published' }) })
    .sort({ order: 1, createdAt: 1 })
    .select('title')
    .lean();
  const position = siblings.findIndex((sibling) => String(sibling._id) === String(lesson._id));

  const quizzes = await Quiz.find({ lesson: lesson._id, ...(manage ? {} : { status: 'published' }) })
    .sort({ createdAt: 1 })
    .select('title status questions')
    .lean();
  const submittedQuizIds = new Set(
    !manage && quizzes.length
      ? (await QuizAttempt.distinct('quiz', {
          learner: req.user._id,
          quiz: { $in: quizzes.map((quiz) => quiz._id) },
        })).map(String)
      : []
  );

  let completed = false;
  let completedAt = null;
  if (!manage) {
    const progress = await Progress.findOne({ learner: req.user._id, lesson: lesson._id, completed: true }).lean();
    completed = Boolean(progress);
    completedAt = progress ? progress.completedAt : null;
  }

  return res.render('lessons/show', {
    title: lesson.title,
    lesson,
    course,
    manage,
    quizzes,
    submittedQuizIds,
    completed,
    completedAt,
    previous: position > 0 ? siblings[position - 1] : null,
    next: position >= 0 && position < siblings.length - 1 ? siblings[position + 1] : null,
    position: position + 1,
    lessonCount: siblings.length,
  });
});

exports.editForm = asyncHandler(async (req, res) => {
  const { lesson, course } = await loadLessonWithCourse(req.params.id);
  if (courseAccess(req.user, course) !== 'manage') throw notFound();
  renderForm(res, {
    course,
    lesson,
    values: {
      title: lesson.title,
      description: lesson.description,
      content: lesson.content,
      resourceUrl: lesson.resourceUrl || '',
      status: lesson.status,
      order: lesson.order,
    },
  });
});

exports.update = asyncHandler(async (req, res) => {
  const { lesson, course } = await loadLessonWithCourse(req.params.id);
  if (courseAccess(req.user, course) !== 'manage') throw notFound();

  const validation = errorsFrom(req);
  const values = valuesFromBody(req.body);
  if (validation.any) return renderForm(res, { status: 400, course, lesson, values, errors: validation });

  lesson.set(values);
  try {
    await lesson.save();
  } catch (err) {
    const mongooseErrors = fromMongooseError(err);
    if (mongooseErrors) return renderForm(res, { status: 400, course, lesson, values, errors: mongooseErrors });
    throw err;
  }

  req.flash('success', 'Lesson updated.');
  return res.redirect(`/lessons/${lesson._id}`);
});

exports.destroy = asyncHandler(async (req, res) => {
  const { lesson, course } = await loadLessonWithCourse(req.params.id);
  if (courseAccess(req.user, course) !== 'manage') throw notFound();
  await deleteLessonCascade(lesson._id);
  req.flash('success', `Lesson "${lesson.title}" was deleted.`);
  res.redirect(`/courses/${course._id}`);
});
