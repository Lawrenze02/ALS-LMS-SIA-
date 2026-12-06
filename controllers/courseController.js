'use strict';

const Course = require('../models/Course');
const Lesson = require('../models/Lesson');
const Quiz = require('../models/Quiz');
const QuizAttempt = require('../models/QuizAttempt');
const Progress = require('../models/Progress');
const User = require('../models/User');
const Enrollment = require('../models/Enrollment');
const CommunityLearningCenter = require('../models/CommunityLearningCenter');
const Announcement = require('../models/Announcement');
const Material = require('../models/Material');
const Assignment = require('../models/Assignment');
const Submission = require('../models/Submission');
const { COURSE_STATUSES } = require('../models/Course');
const {
  GRADE_LEVELS,
  SUBJECTS_BY_GRADE,
  SHS_STRANDS,
  SHS_STRAND_VALUES,
  getSubjectsForGradeAndStrand,
  isSubjectForGradeAndStrand,
  getSubjectMetadata,
  teacherCanTeachGrade,
} = require('../utils/subjects');
const asyncHandler = require('../utils/asyncHandler');
const { notFound } = require('../utils/httpError');
const { idOf } = require('../utils/objectId');
const { errorsFrom, fromMongooseError, str } = require('../utils/validation');
const {
  courseAccess,
  courseMatchesLearnerStrand,
  learnerCourseStrandFilter,
} = require('../services/accessService');
const { courseProgressForLearner, countByCourse } = require('../services/progressService');
const { deleteCourseCascade } = require('../services/cascade');
const { courseCompletion } = require('../services/completionService');
const { gainForLearners } = require('../services/learningGainService');
const { LEARNING_STRANDS } = require('../utils/subjects');
const escapeRegex = require('../utils/escapeRegex');

/** Active teachers and admins an administrator may assign as course owner. */
async function loadOwnerChoices() {
  return User.find({ role: { $in: ['teacher', 'admin'] }, active: true })
    .select('name role teachingLevel')
    .sort({ name: 1 })
    .lean();
}

function ownerCanManageGrade(owner, gradeLevel) {
  return owner.role === 'admin' || teacherCanTeachGrade(owner, gradeLevel);
}

async function loadClcs() {
  return CommunityLearningCenter.find({ active: true }).select('name code').sort({ name: 1 }).lean();
}

async function loadCourse(id) {
  const course = await Course.findById(id);
  if (!course) throw notFound('That course could not be found.');
  return course;
}

async function renderForm(req, res, { status = 200, course = null, values, errors }) {
  const isAdmin = req.user.role === 'admin';
  const subjectOptions = Object.entries(SUBJECTS_BY_GRADE).flatMap(([gradeLevel, subjects]) => {
    if (Number(gradeLevel) < 11) {
      return subjects.map((subject) => ({
        gradeLevel,
        strand: '',
        subject,
        metadata: getSubjectMetadata(gradeLevel, subject),
      }));
    }
    return SHS_STRAND_VALUES.flatMap((strand) =>
      getSubjectsForGradeAndStrand(gradeLevel, strand).map((subject) => ({
        gradeLevel,
        strand,
        subject,
        metadata: getSubjectMetadata(gradeLevel, subject, strand),
      }))
    );
  });
  const options = {
    title: course ? `Edit ${course.title}` : 'New course',
    isEdit: Boolean(course),
    course,
    values,
    statuses: COURSE_STATUSES,
    gradeLevels: isAdmin
      ? GRADE_LEVELS
      : GRADE_LEVELS.filter((grade) => teacherCanTeachGrade(req.user, grade)),
    subjectOptions,
    shsStrands: SHS_STRANDS,
    owners: isAdmin ? await loadOwnerChoices() : [],
    clcs: await loadClcs(),
  };
  if (errors) options.errors = errors;
  return res.status(status).render('courses/form', options);
}

function valuesFromBody(body, fallbackOwner) {
  return {
    title: str(body.title, 120).trim(),
    description: str(body.description, 2000).trim(),
    gradeLevel: str(body.gradeLevel, 2),
    seniorHighStrand: str(body.seniorHighStrand, 30),
    subject: str(body.subject, 120).trim(),
    status: COURSE_STATUSES.includes(body.status) ? body.status : 'draft',
    owner: str(body.owner, 24) || fallbackOwner,
    communityLearningCenter: str(body.communityLearningCenter, 24),
  };
}

function strandForExistingCourse(course) {
  if (course.gradeLevel < 11) return '';
  if (course.seniorHighStrand) return course.seniorHighStrand;
  if (isSubjectForGradeAndStrand(course.gradeLevel, course.subject, 'ALL')) return 'ALL';
  return SHS_STRAND_VALUES.find((strand) =>
    strand !== 'ALL' && isSubjectForGradeAndStrand(course.gradeLevel, course.subject, strand)
  ) || 'ALL';
}

exports.index = asyncHandler(async (req, res) => {
  const { user } = req;
  const isLearner = user.role === 'learner';

  let filter = {};
  if (isLearner) {
    const restrictions = [];
    if (user.communityLearningCenter) {
      restrictions.push({ $or: [{ communityLearningCenter: null }, { communityLearningCenter: user.communityLearningCenter }] });
    }
    const strandFilter = learnerCourseStrandFilter(user);
    if (strandFilter) restrictions.push(strandFilter);
    filter = user.gradeLevel
      ? { status: 'published', gradeLevel: user.gradeLevel, ...(restrictions.length ? { $and: restrictions } : {}) }
      : { _id: { $exists: false } };
  }
  else if (user.role === 'teacher') filter = { owner: user._id };

  // Optional ALS learning-strand filter (?strand=LS1CS).
  const strand = typeof req.query.strand === 'string' && LEARNING_STRANDS[req.query.strand] ? req.query.strand : '';
  if (strand) filter = { ...filter, learningStrand: strand };

  // Optional title search (?q=...), matched literally and case-insensitively.
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
  if (q) filter = { ...filter, title: { $regex: escapeRegex(q), $options: 'i' } };

  const courses = await Course.find(filter).populate('owner', 'name').sort({ title: 1 }).lean();
  const adviser = isLearner && user.assignedTeacher
    ? await User.findById(user.assignedTeacher).select('name').lean()
    : null;
  for (const course of courses) {
    const metadata = getSubjectMetadata(course.gradeLevel, course.subject, course.seniorHighStrand);
    if (!course.subjectCode && metadata) course.subjectCode = metadata.code;
    if (!course.learningStrand && metadata) course.learningStrand = metadata.learningStrand;
  }
  const ids = courses.map((course) => course._id);
  const enrollments = isLearner && ids.length
    ? await Enrollment.find({ learner: user._id, course: { $in: ids } }).select('course status').lean()
    : [];
  const enrolled = new Set(
    enrollments
      .filter((row) => row.status === 'approved' || !row.status)
      .map((row) => String(row.course))
  );
  const enrollmentStatus = new Map(enrollments.map((row) => [String(row.course), row.status || 'approved']));
  const visible = isLearner ? { status: 'published' } : {};

  const [lessonCounts, quizCounts, progress] = await Promise.all([
    countByCourse(Lesson, ids, visible),
    countByCourse(Quiz, ids, visible),
    isLearner ? courseProgressForLearner(user._id, ids) : Promise.resolve(null),
  ]);

  res.render('courses/index', {
    title: isLearner ? 'Courses' : user.role === 'teacher' ? 'My courses' : 'All courses',
    courses,
    adviser,
    lessonCounts,
    quizCounts,
    progress,
    enrolled,
    enrollmentStatus,
    q,
    strand,
  });
});

exports.show = asyncHandler(async (req, res) => {
  const course = await Course.findById(req.params.id).populate('owner', 'name');
  if (!course) throw notFound('That course could not be found.');
  const subjectMetadata = getSubjectMetadata(course.gradeLevel, course.subject, course.seniorHighStrand);
  if (!course.subjectCode && subjectMetadata) course.subjectCode = subjectMetadata.code;
  if (!course.learningStrand && subjectMetadata) course.learningStrand = subjectMetadata.learningStrand;

  const access = courseAccess(req.user, course);
  const manage = access === 'manage';
  if (
    req.user.role === 'learner' &&
    (
      course.status !== 'published' ||
      Number(req.user.gradeLevel) !== course.gradeLevel ||
      !courseMatchesLearnerStrand(req.user, course) ||
      (
        course.communityLearningCenter &&
        req.user.communityLearningCenter &&
        String(course.communityLearningCenter) !== String(req.user.communityLearningCenter)
      )
    )
  ) {
    throw notFound('That course could not be found.');
  }

  const enrollment = !manage
    ? await Enrollment.findOne({ learner: req.user._id, course: course._id }).select('status').lean()
    : null;
  const enrollmentStatus = enrollment ? enrollment.status || 'approved' : null;
  const enrolled = manage || enrollmentStatus === 'approved';
  const lessons = manage || enrolled
    ? await Lesson.find({ course: course._id, ...(manage ? {} : { status: 'published' }) })
        .sort({ order: 1, createdAt: 1 })
        .lean()
    : [];
  const lessonIds = new Set(lessons.map((lesson) => String(lesson._id)));

  let quizzes = manage || enrolled
    ? await Quiz.find({ course: course._id, ...(manage ? {} : { status: 'published' }) })
        .sort({ createdAt: 1 })
        .select('title status kind lesson questions')
        .lean()
    : [];
  // Learners never see a quiz that is attached to a lesson they cannot see.
  if (!manage) {
    quizzes = quizzes.filter((quiz) => !quiz.lesson || lessonIds.has(String(quiz.lesson)));
  }

  let completed = new Set();
  let quizStats = new Map();
  let progress = null;
  let completion = null;
  let gain = null;

  if (!manage) {
    const done = await Progress.find({
      learner: req.user._id,
      completed: true,
      lesson: { $in: lessons.map((lesson) => lesson._id) },
    })
      .select('lesson')
      .lean();
    completed = new Set(done.map((row) => String(row.lesson)));

    const rows = await QuizAttempt.aggregate([
      { $match: { learner: req.user._id, quiz: { $in: quizzes.map((quiz) => quiz._id) } } },
      { $group: { _id: '$quiz', best: { $max: '$percent' }, attempts: { $sum: 1 } } },
    ]);
    quizStats = new Map(rows.map((row) => [String(row._id), row]));
    progress = (await courseProgressForLearner(req.user._id, [course._id])).get(String(course._id));
    if (enrolled) {
      completion = await courseCompletion(req.user._id, course._id);
      const tests = await gainForLearners(course._id, [req.user._id]);
      if (tests.hasPre || tests.hasPost) gain = { ...tests.byLearner.get(String(req.user._id)), hasPre: tests.hasPre, hasPost: tests.hasPost };
    }
  }

  // Announcements are for course staff and enrolled learners.
  let announcements = [];
  let enrolledCount = null;
  let pendingEnrollmentCount = null;
  if (manage || enrolled) {
    announcements = await Announcement.find({ course: course._id })
      .sort({ createdAt: -1 })
      .limit(20)
      .populate('author', 'name')
      .lean();
  }
  if (manage) enrolledCount = await Enrollment.countDocuments({
    course: course._id,
    status: { $in: ['approved', null] },
  });
  if (manage) pendingEnrollmentCount = await Enrollment.countDocuments({ course: course._id, status: 'pending' });

  // Materials and assignments: staff see drafts too; learners only published, and only once enrolled.
  let materials = [];
  let assignments = [];
  let submissionBy = new Map();
  if (manage || enrolled) {
    const visibility = manage ? {} : { status: 'published' };
    materials = await Material.find({ course: course._id, ...visibility }).sort({ createdAt: -1 }).lean();
    assignments = await Assignment.find({ course: course._id, ...visibility })
      .sort({ createdAt: -1 })
      .select('title status dueDate maxPoints')
      .lean();
    if (!manage && assignments.length) {
      const mine = await Submission.find({
        learner: req.user._id,
        assignment: { $in: assignments.map((a) => a._id) },
      })
        .select('assignment grade gradedAt late')
        .lean();
      submissionBy = new Map(mine.map((row) => [String(row.assignment), row]));
    }
  }

  res.render('courses/show', {
    title: course.title,
    course,
    manage,
    lessons,
    quizzes,
    completed,
    quizStats,
    progress,
    enrolled,
    enrollmentStatus,
    completion,
    gain,
    announcements,
    enrolledCount,
    pendingEnrollmentCount,
    materials,
    assignments,
    submissionBy,
  });
});

exports.newForm = asyncHandler(async (req, res) => {
  await renderForm(req, res, {
    values: { title: '', description: '', gradeLevel: '', seniorHighStrand: '', subject: '', status: 'draft', owner: idOf(req.user._id), communityLearningCenter: req.user.communityLearningCenter ? String(req.user.communityLearningCenter) : '' },
  });
});

exports.create = asyncHandler(async (req, res) => {
  const validation = errorsFrom(req);
  const values = valuesFromBody(req.body, idOf(req.user._id));
  if (validation.any) return renderForm(req, res, { status: 400, values, errors: validation });
  const subjectMetadata = getSubjectMetadata(values.gradeLevel, values.subject);
  if (values.communityLearningCenter) {
    const clc = await CommunityLearningCenter.findOne({ _id: values.communityLearningCenter, active: true }).select('_id').lean();
    if (!clc) return renderForm(req, res, {
      status: 400,
      values,
      errors: { map: { communityLearningCenter: 'Choose an active Community Learning Center.' }, list: ['Choose an active Community Learning Center.'], any: true },
    });
  }

  let ownerId = req.user._id;
  let owner = req.user;
  if (req.user.role === 'admin' && values.owner) {
    owner = await User.findOne({ _id: values.owner, role: { $in: ['teacher', 'admin'] }, active: true })
      .select('_id role teachingLevel')
      .lean();
    if (!owner) {
      return renderForm(req, res, {
        status: 400,
        values,
        errors: { map: { owner: 'Choose an active teacher or administrator.' }, list: ['Choose an active teacher or administrator.'], any: true },
      });
    }
    ownerId = owner._id;
  }
  if (!ownerCanManageGrade(owner, values.gradeLevel)) {
    return renderForm(req, res, {
      status: 400,
      values,
      errors: {
        map: { gradeLevel: 'Teachers can only manage courses for their assigned school level.' },
        list: ['Teachers can only manage courses for their assigned school level.'],
        any: true,
      },
    });
  }

  try {
    const course = await Course.create({
      title: values.title,
      description: values.description,
      gradeLevel: Number(values.gradeLevel),
      seniorHighStrand: values.seniorHighStrand,
      subject: values.subject,
      subjectCode: subjectMetadata ? subjectMetadata.code : '',
      learningStrand: subjectMetadata ? subjectMetadata.learningStrand : '',
      communityLearningCenter: values.communityLearningCenter || null,
      status: values.status,
      owner: ownerId,
    });
    req.flash('success', `Course "${course.title}" created. You can now add lessons and quizzes.`);
    return res.redirect(`/courses/${course._id}`);
  } catch (err) {
    const mongooseErrors = fromMongooseError(err);
    if (mongooseErrors) return renderForm(req, res, { status: 400, values, errors: mongooseErrors });
    throw err;
  }
});

exports.editForm = asyncHandler(async (req, res) => {
  const course = await loadCourse(req.params.id);
  if (courseAccess(req.user, course) !== 'manage') throw notFound();
  await renderForm(req, res, {
    course,
    values: {
      title: course.title,
      description: course.description,
      gradeLevel: String(course.gradeLevel || ''),
      seniorHighStrand: strandForExistingCourse(course),
      subject: course.subject || '',
      status: course.status,
      owner: idOf(course.owner),
      communityLearningCenter: course.communityLearningCenter ? String(course.communityLearningCenter) : '',
    },
  });
});

exports.update = asyncHandler(async (req, res) => {
  const course = await loadCourse(req.params.id);
  if (courseAccess(req.user, course) !== 'manage') throw notFound();

  const validation = errorsFrom(req);
  const values = valuesFromBody(req.body, idOf(course.owner));
  if (validation.any) return renderForm(req, res, { status: 400, course, values, errors: validation });
  const subjectMetadata = getSubjectMetadata(values.gradeLevel, values.subject);
  if (values.communityLearningCenter) {
    const clc = await CommunityLearningCenter.findOne({ _id: values.communityLearningCenter, active: true }).select('_id').lean();
    if (!clc) return renderForm(req, res, {
      status: 400,
      course,
      values,
      errors: { map: { communityLearningCenter: 'Choose an active Community Learning Center.' }, list: ['Choose an active Community Learning Center.'], any: true },
    });
  }

  const ownerId = req.user.role === 'admin' ? values.owner : idOf(course.owner);
  const owner = req.user.role === 'admin'
    ? await User.findOne({ _id: ownerId, role: { $in: ['teacher', 'admin'] }, active: true })
      .select('_id role teachingLevel')
      .lean()
    : req.user;
  if (!owner) {
    return renderForm(req, res, {
      status: 400,
      course,
      values,
      errors: { map: { owner: 'Choose an active teacher or administrator.' }, list: ['Choose an active teacher or administrator.'], any: true },
    });
  }
  if (!ownerCanManageGrade(owner, values.gradeLevel)) {
    return renderForm(req, res, {
      status: 400,
      course,
      values,
      errors: {
        map: { gradeLevel: 'Teachers can only manage courses for their assigned school level.' },
        list: ['Teachers can only manage courses for their assigned school level.'],
        any: true,
      },
    });
  }
  if (req.user.role === 'admin') course.owner = owner._id;

  course.title = values.title;
  course.description = values.description;
  course.gradeLevel = Number(values.gradeLevel);
  course.seniorHighStrand = values.seniorHighStrand;
  course.subject = values.subject;
  course.subjectCode = subjectMetadata ? subjectMetadata.code : '';
  course.learningStrand = subjectMetadata ? subjectMetadata.learningStrand : '';
  course.communityLearningCenter = values.communityLearningCenter || null;
  course.status = values.status;

  try {
    await course.save();
  } catch (err) {
    const mongooseErrors = fromMongooseError(err);
    if (mongooseErrors) return renderForm(req, res, { status: 400, course, values, errors: mongooseErrors });
    throw err;
  }

  req.flash('success', 'Course updated.');
  return res.redirect(`/courses/${course._id}`);
});

exports.destroy = asyncHandler(async (req, res) => {
  const course = await loadCourse(req.params.id);
  if (courseAccess(req.user, course) !== 'manage') throw notFound();
  await deleteCourseCascade(course._id);
  req.flash('success', `Course "${course.title}" and all of its lessons, quizzes and results were deleted.`);
  res.redirect('/courses');
});

/** Printable certificate for a learner who has completed the course. */
exports.certificate = asyncHandler(async (req, res) => {
  const course = await Course.findById(req.params.id).populate('owner', 'name');
  if (!course || course.status !== 'published') throw notFound('That course could not be found.');

  const enrolled = await Enrollment.exists({
    learner: req.user._id,
    course: course._id,
    status: { $in: ['approved', null] },
  });
  if (
    Number(req.user.gradeLevel) !== course.gradeLevel ||
    !courseMatchesLearnerStrand(req.user, course) ||
    !enrolled
  ) {
    req.flash('error', 'Only an enrolled learner in the matching year level and strand can access this certificate.');
    return res.redirect(`/courses/${course._id}`);
  }
  const completion = await courseCompletion(req.user._id, course._id);
  if (!completion || !completion.eligible) {
    req.flash('error', 'Complete every lesson and pass every quiz to earn your certificate.');
    return res.redirect(`/courses/${course._id}`);
  }

  return res.render('courses/certificate', {
    title: `Certificate — ${course.title}`,
    course,
    completedOn: completion.completedOn,
  });
});
