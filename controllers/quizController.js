'use strict';

const Course = require('../models/Course');
const Lesson = require('../models/Lesson');
const Quiz = require('../models/Quiz');
const QuizAttempt = require('../models/QuizAttempt');
const { QUIZ_STATUSES, QUIZ_KINDS } = require('../models/Quiz');
const asyncHandler = require('../utils/asyncHandler');
const { notFound } = require('../utils/httpError');
const {
  errorsFrom,
  simpleErrors,
  fromMongooseError,
  str,
} = require('../utils/validation');
const { parseQuestions, toFormQuestions, blankQuestion } = require('../utils/quizForm');
const { scoreAttempt } = require('../utils/scoring');
const { courseAccess } = require('../services/accessService');
const { deleteQuizCascade } = require('../services/cascade');
const { ensureEnrolled } = require('../services/enrollmentService');

async function loadCourse(id) {
  const course = await Course.findById(id);
  if (!course) throw notFound('That course could not be found.');
  return course;
}

/**
 * Loads a quiz and its course and applies visibility rules. Learners can only
 * reach published quizzes in published courses (and published lessons).
 */
async function loadQuizContext(req) {
  const quiz = await Quiz.findById(req.params.id);
  if (!quiz) throw notFound('That quiz could not be found.');
  const course = await Course.findById(quiz.course);
  if (!course) throw notFound('That quiz could not be found.');

  const access = courseAccess(req.user, course);
  if (access === 'view') {
    if (quiz.status !== 'published') throw notFound();
    if (quiz.lesson) {
      const lesson = await Lesson.findById(quiz.lesson).select('status').lean();
      if (!lesson || lesson.status !== 'published') throw notFound();
    }
  }
  return { quiz, course, manage: access === 'manage' };
}

async function renderForm(res, { status = 200, course, quiz = null, values, formQuestions, errors }) {
  const lessons = await Lesson.find({ course: course._id }).sort({ order: 1, createdAt: 1 }).select('title').lean();
  const options = {
    title: quiz ? `Edit ${quiz.title}` : 'New quiz',
    isEdit: Boolean(quiz),
    course,
    quiz,
    lessons,
    values,
    formQuestions,
    statuses: QUIZ_STATUSES,
    kinds: QUIZ_KINDS,
  };
  if (errors) options.errors = errors;
  return res.status(status).render('quizzes/form', options);
}

function valuesFromBody(body) {
  return {
    title: str(body.title, 150).trim(),
    kind: QUIZ_KINDS.includes(body.kind) ? body.kind : 'regular',
    status: QUIZ_STATUSES.includes(body.status) ? body.status : 'draft',
    lesson: str(body.lesson, 24),
    passingScore: str(body.passingScore, 3).trim() || '70',
    maxAttempts: str(body.maxAttempts, 2).trim() || '0',
  };
}

/** The lesson, if any, must belong to the same course. */
async function resolveLesson(courseId, lessonId) {
  if (!lessonId) return { lesson: null, error: null };
  const lesson = await Lesson.findOne({ _id: lessonId, course: courseId }).select('_id').lean();
  if (!lesson) return { lesson: null, error: 'Choose a lesson from this course, or leave it blank.' };
  return { lesson: lesson._id, error: null };
}

/** Shared by create and update: validate the request and build quiz fields. */
async function buildQuizData(req, course, currentQuizId = null) {
  const validation = errorsFrom(req);
  const values = valuesFromBody(req.body);
  const parsed = parseQuestions(req.body);
  // Pre-tests and post-tests belong to the whole course, never to one lesson.
  const isTest = values.kind !== 'regular';
  const { lesson, error: lessonError } = isTest
    ? { lesson: null, error: null }
    : await resolveLesson(course._id, values.lesson);

  const list = [...validation.list, ...parsed.errors];
  const map = { ...validation.map };
  if (lessonError) {
    list.push(lessonError);
    map.lesson = lessonError;
  }
  if (isTest) {
    // One pre-test and one post-test per course keeps the learning-gain figure unambiguous.
    const clash = await Quiz.exists({
      course: course._id,
      kind: values.kind,
      ...(currentQuizId ? { _id: { $ne: currentQuizId } } : {}),
    });
    if (clash) {
      const message = `This course already has a ${values.kind === 'pretest' ? 'pre-test' : 'post-test'}. Edit that one, or change this quiz's type.`;
      list.push(message);
      map.kind = message;
    }
  }
  return {
    values,
    formQuestions: parsed.formQuestions.length ? parsed.formQuestions : [blankQuestion()],
    errors: { map, list, any: list.length > 0 },
    data: {
      title: values.title,
      kind: values.kind,
      status: values.status,
      lesson,
      questions: parsed.questions,
      passingScore: Number.parseInt(values.passingScore, 10),
      maxAttempts: Number.parseInt(values.maxAttempts, 10),
    },
  };
}

exports.newForm = asyncHandler(async (req, res) => {
  const course = await loadCourse(req.params.courseId);
  if (courseAccess(req.user, course) !== 'manage') throw notFound();
  await renderForm(res, {
    course,
    values: { title: '', kind: QUIZ_KINDS.includes(req.query.kind) ? req.query.kind : 'regular', status: 'draft', lesson: str(req.query.lesson, 24), passingScore: '70', maxAttempts: '0' },
    formQuestions: [blankQuestion()],
  });
});

exports.create = asyncHandler(async (req, res) => {
  const course = await loadCourse(req.params.courseId);
  if (courseAccess(req.user, course) !== 'manage') throw notFound();

  const built = await buildQuizData(req, course);
  const fail = (status, errors) =>
    renderForm(res, { status, course, values: built.values, formQuestions: built.formQuestions, errors });
  if (built.errors.any) return fail(400, built.errors);

  try {
    const quiz = await Quiz.create({ ...built.data, course: course._id });
    req.flash('success', `Quiz "${quiz.title}" created.`);
    return res.redirect(`/quizzes/${quiz._id}`);
  } catch (err) {
    const mongooseErrors = fromMongooseError(err);
    if (mongooseErrors) return fail(400, mongooseErrors);
    throw err;
  }
});

exports.show = asyncHandler(async (req, res) => {
  const { quiz, course, manage } = await loadQuizContext(req);

  if (manage) {
    const [stats] = await QuizAttempt.aggregate([
      { $match: { quiz: quiz._id } },
      { $group: { _id: null, attempts: { $sum: 1 }, avg: { $avg: '$percent' } } },
    ]);
    const lesson = quiz.lesson ? await Lesson.findById(quiz.lesson).select('title').lean() : null;
    return res.render('quizzes/preview', {
      title: quiz.title,
      quiz,
      course,
      lesson,
      stats: stats ? { attempts: stats.attempts, avg: Math.round(stats.avg) } : { attempts: 0, avg: null },
    });
  }

  if (!(await ensureEnrolled(req, res, course))) return undefined;
  return res.render('quizzes/take', await takeViewData(req, { quiz, course, selected: {} }));
});

/** Data for the quiz-taking page, including pass mark and attempt limit. */
async function takeViewData(req, { quiz, course, selected, errors }) {
  const attempts = await QuizAttempt.find({ quiz: quiz._id, learner: req.user._id })
    .sort({ submittedAt: -1 })
    .limit(10)
    .lean();
  const used = await QuizAttempt.countDocuments({ quiz: quiz._id, learner: req.user._id });
  const data = {
    title: quiz.title,
    quiz: publicQuiz(quiz),
    course,
    attempts,
    selected,
    passingScore: quiz.passingScore || 0,
    maxAttempts: quiz.maxAttempts || 0,
    attemptsUsed: used,
    limitReached: Boolean(quiz.maxAttempts) && used >= quiz.maxAttempts,
  };
  if (errors) data.errors = errors;
  return data;
}

/** The learner-facing view of a quiz: never includes the correct answers. */
function publicQuiz(quiz) {
  return {
    _id: quiz._id,
    title: quiz.title,
    questions: quiz.questions.map((question) => ({
      _id: question._id,
      prompt: question.prompt,
      choices: question.choices.slice(),
    })),
  };
}

exports.submitAttempt = asyncHandler(async (req, res) => {
  const { quiz, course, manage } = await loadQuizContext(req);
  if (manage) throw notFound();
  if (!(await ensureEnrolled(req, res, course))) return undefined;

  // Enforce the attempt limit on the server, whatever the page showed.
  const used = await QuizAttempt.countDocuments({ quiz: quiz._id, learner: req.user._id });
  if (quiz.maxAttempts && used >= quiz.maxAttempts) {
    req.flash('error', `You have used all ${quiz.maxAttempts} attempts for this quiz.`);
    return res.redirect(`/quizzes/${quiz._id}`);
  }

  const result = scoreAttempt(quiz.questions, req.body.answers);
  if (result.errors.length > 0) {
    return res.status(400).render(
      'quizzes/take',
      await takeViewData(req, {
        quiz,
        course,
        selected: result.selected,
        errors: simpleErrors(['Please answer every question before submitting.', ...result.errors]),
      })
    );
  }

  const passingScore = quiz.passingScore || 0;
  const passed = result.percent >= passingScore;
  let attempt;
  try {
    // attemptNo is covered by a unique index, so two simultaneous submissions
    // cannot both take the same slot (and cannot exceed the attempt limit).
    attempt = await QuizAttempt.create({
      learner: req.user._id,
      quiz: quiz._id,
      answers: result.answers,
      score: result.score,
      total: result.total,
      percent: result.percent,
      passingScore,
      passed,
      attemptNo: used + 1,
    });
  } catch (err) {
    if (err && err.code === 11000) {
      req.flash('error', 'Your quiz was already submitted. Check "My results" before trying again.');
      return res.redirect(`/quizzes/${quiz._id}`);
    }
    throw err;
  }
  const verdict = passingScore > 0 ? (passed ? ' You passed.' : ` The pass mark is ${passingScore}%.`) : '';
  req.flash('success', `Quiz submitted. You scored ${result.score} out of ${result.total} (${result.percent}%).${verdict}`);
  return res.redirect(`/attempts/${attempt._id}`);
});

exports.editForm = asyncHandler(async (req, res) => {
  const { quiz, course, manage } = await loadQuizContext(req);
  if (!manage) throw notFound();
  await renderForm(res, {
    course,
    quiz,
    values: {
      title: quiz.title,
      kind: quiz.kind || 'regular',
      status: quiz.status,
      lesson: quiz.lesson ? String(quiz.lesson) : '',
      passingScore: String(quiz.passingScore === undefined ? 70 : quiz.passingScore),
      maxAttempts: String(quiz.maxAttempts || 0),
    },
    formQuestions: toFormQuestions(quiz.questions),
  });
});

exports.update = asyncHandler(async (req, res) => {
  const { quiz, course, manage } = await loadQuizContext(req);
  if (!manage) throw notFound();

  const built = await buildQuizData(req, course, quiz._id);
  const fail = (status, errors) =>
    renderForm(res, { status, course, quiz, values: built.values, formQuestions: built.formQuestions, errors });
  if (built.errors.any) return fail(400, built.errors);

  quiz.title = built.data.title;
  quiz.kind = built.data.kind;
  quiz.status = built.data.status;
  quiz.lesson = built.data.lesson;
  quiz.questions = built.data.questions;
  quiz.passingScore = built.data.passingScore;
  quiz.maxAttempts = built.data.maxAttempts;

  try {
    await quiz.save();
  } catch (err) {
    const mongooseErrors = fromMongooseError(err);
    if (mongooseErrors) return fail(400, mongooseErrors);
    throw err;
  }

  req.flash('success', 'Quiz updated. Earlier results keep the questions as they were when taken.');
  return res.redirect(`/quizzes/${quiz._id}`);
});

exports.destroy = asyncHandler(async (req, res) => {
  const { quiz, course, manage } = await loadQuizContext(req);
  if (!manage) throw notFound();
  await deleteQuizCascade(quiz._id);
  req.flash('success', `Quiz "${quiz.title}" and its results were deleted.`);
  res.redirect(`/courses/${course._id}`);
});
