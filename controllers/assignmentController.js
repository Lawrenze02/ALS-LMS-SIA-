'use strict';

const Course = require('../models/Course');
const Assignment = require('../models/Assignment');
const Enrollment = require('../models/Enrollment');
const Submission = require('../models/Submission');
const User = require('../models/User');
const asyncHandler = require('../utils/asyncHandler');
const { notFound } = require('../utils/httpError');
const { errorsFrom, simpleErrors, fromMongooseError, withUploadError, str } = require('../utils/validation');
const { parseLocalDateTime, toInputValue } = require('../utils/dates');
const { MAX_FILES } = require('../utils/files');
const { courseAccess } = require('../services/accessService');
const { ensureEnrolled } = require('../services/enrollmentService');
const { loadManagedCourse } = require('../services/courseLoader');
const { deleteAssignmentCascade } = require('../services/cascade');
const { toFileRecords, removeFiles, sendFile } = require('../services/fileStorage');
const { sameId } = require('../utils/objectId');

function valuesFrom(body) {
  return {
    title: str(body.title, 150),
    instructions: str(body.instructions, 5000),
    dueDate: str(body.dueDate, 20),
    maxPoints: str(body.maxPoints, 4).trim() || '100',
    status: str(body.status, 20) || 'draft',
  };
}

function renderForm(res, status, { course, assignment, values, errors }) {
  return res.status(status).render('assignments/form', {
    title: assignment ? 'Edit assignment' : 'New assignment',
    isEdit: Boolean(assignment),
    course,
    assignment: assignment || null,
    values,
    errors: errors || { map: {}, list: [], any: false },
  });
}

exports.newForm = asyncHandler(async (req, res) => {
  const course = await loadManagedCourse(req, req.params.courseId);
  renderForm(res, 200, {
    course,
    values: { title: '', instructions: '', dueDate: '', maxPoints: '100', status: 'draft' },
  });
});

/** Shared by create and update: validation + due date parsing. */
function check(req, values) {
  let errors = withUploadError(errorsFrom(req), req.uploadError);
  const due = parseLocalDateTime(values.dueDate);
  if (due.error && !errors.map.dueDate) {
    errors = { map: { ...errors.map, dueDate: due.error }, list: [...errors.list, due.error], any: true };
  }
  return { errors, dueDate: due.value || null };
}

exports.create = asyncHandler(async (req, res) => {
  const records = toFileRecords(req.files);
  let saved = false;
  try {
    const course = await loadManagedCourse(req, req.params.courseId);
    const values = valuesFrom(req.body);
    const { errors, dueDate } = check(req, values);
    if (errors.any) return renderForm(res, 400, { course, values, errors });

    let assignment;
    try {
      assignment = await Assignment.create({
        course: course._id,
        createdBy: req.user._id,
        title: values.title,
        instructions: values.instructions,
        dueDate,
        maxPoints: Number.parseInt(values.maxPoints, 10),
        status: values.status,
        files: records,
      });
    } catch (err) {
      const mongooseErrors = fromMongooseError(err);
      if (mongooseErrors) return renderForm(res, 400, { course, values, errors: mongooseErrors });
      throw err;
    }
    saved = true;
    req.flash('success', 'Assignment created.');
    return res.redirect(`/assignments/${assignment._id}`);
  } finally {
    if (!saved) await removeFiles(records);
  }
});

async function loadManagedAssignment(req) {
  const assignment = await Assignment.findById(req.params.id);
  if (!assignment) throw notFound('That assignment could not be found.');
  const course = await loadManagedCourse(req, assignment.course);
  return { assignment, course };
}

exports.editForm = asyncHandler(async (req, res) => {
  const { assignment, course } = await loadManagedAssignment(req);
  renderForm(res, 200, {
    course,
    assignment,
    values: {
      title: assignment.title,
      instructions: assignment.instructions,
      dueDate: toInputValue(assignment.dueDate),
      maxPoints: String(assignment.maxPoints),
      status: assignment.status,
    },
  });
});

exports.update = asyncHandler(async (req, res) => {
  const records = toFileRecords(req.files);
  let saved = false;
  try {
    const { assignment, course } = await loadManagedAssignment(req);
    const values = valuesFrom(req.body);
    let { errors, dueDate } = check(req, values);

    // Files the teacher ticked "remove" for; unknown ids are ignored.
    const removeIds = new Set([].concat(req.body.removeFile || []).map(String));
    const removed = assignment.files.filter((file) => removeIds.has(String(file._id)));
    const kept = assignment.files.filter((file) => !removeIds.has(String(file._id)));
    if (!errors.any && kept.length + records.length > MAX_FILES) {
      errors = simpleErrors(`An assignment can have at most ${MAX_FILES} files. Remove some first.`, {
        files: `An assignment can have at most ${MAX_FILES} files. Remove some first.`,
      });
    }
    if (errors.any) return renderForm(res, 400, { course, assignment, values, errors });

    assignment.title = values.title;
    assignment.instructions = values.instructions;
    assignment.dueDate = dueDate;
    assignment.maxPoints = Number.parseInt(values.maxPoints, 10);
    assignment.status = values.status;
    assignment.files = [...kept, ...records];
    try {
      await assignment.save();
    } catch (err) {
      const mongooseErrors = fromMongooseError(err);
      if (mongooseErrors) return renderForm(res, 400, { course, assignment, values, errors: mongooseErrors });
      throw err;
    }
    saved = true;
    await removeFiles(removed);
    req.flash('success', 'Assignment updated.');
    return res.redirect(`/assignments/${assignment._id}`);
  } finally {
    if (!saved) await removeFiles(records);
  }
});

exports.destroy = asyncHandler(async (req, res) => {
  const { assignment, course } = await loadManagedAssignment(req);
  await deleteAssignmentCascade(assignment);
  req.flash('success', 'Assignment and all of its submissions deleted.');
  res.redirect(`/courses/${course._id}#assignments`);
});

/** Learners see the brief and their own submission; staff see the submissions table. */
exports.show = asyncHandler(async (req, res) => {
  const assignment = await Assignment.findById(req.params.id).lean();
  if (!assignment) throw notFound('That assignment could not be found.');
  const course = await Course.findById(assignment.course).populate('owner', 'name');
  if (!course) throw notFound('That assignment could not be found.');

  const isLearner = req.user.role === 'learner';
  const isCourseManager = req.user.role === 'admin' ||
    (req.user.role === 'teacher' && sameId(course.owner, req.user._id));
  if (isLearner) {
    const access = courseAccess(req.user, course);
    if (assignment.status !== 'published') throw notFound('That assignment could not be found.');
    if (access !== 'view') throw notFound('That assignment could not be found.');
    if (!(await ensureEnrolled(req, res, course))) return undefined;
    const submission = await Submission.findOne({ assignment: assignment._id, learner: req.user._id }).lean();
    return res.render('assignments/show', {
      title: assignment.title,
      assignment,
      course,
      manage: false,
      reviewSubmissions: false,
      learnerContext: null,
      submission,
      rows: [],
      hiddenCount: 0,
    });
  }

  if (!isCourseManager && assignment.status !== 'published') {
    throw notFound('That assignment could not be found.');
  }

  // Staff: administrators see every enrolled learner, teachers only their assigned learners.
  const enrollments = await Enrollment.find({
    course: course._id,
    status: { $in: ['approved', null] },
  })
    .populate('learner', 'name email active assignedTeacher')
    .sort({ enrolledAt: 1 })
    .lean();
  const withLearner = enrollments.filter((row) => row.learner);
  const visible =
    req.user.role === 'admin'
      ? withLearner
      : withLearner.filter((row) => String(row.learner.assignedTeacher) === String(req.user._id));
  if (!isCourseManager && visible.length === 0) throw notFound('That assignment could not be found.');
  const learnerContext = visible.find((row) => String(row.learner._id) === String(req.query.learner));
  const submissions = await Submission.find({
    assignment: assignment._id,
    learner: { $in: visible.map((row) => row.learner._id) },
  })
    .select('learner submittedAt late grade gradedAt')
    .lean();
  const byLearner = new Map(submissions.map((s) => [String(s.learner), s]));
  const rows = visible.map((row) => ({ learner: row.learner, submission: byLearner.get(String(row.learner._id)) || null }));

  return res.render('assignments/show', {
    title: assignment.title,
    assignment,
    course,
    manage: isCourseManager,
    reviewSubmissions: true,
    learnerContext: learnerContext ? learnerContext.learner : null,
    submission: null,
    rows,
    hiddenCount: isCourseManager ? withLearner.length - visible.length : 0,
  });
});

exports.download = asyncHandler(async (req, res, next) => {
  const assignment = await Assignment.findById(req.params.id);
  if (!assignment) throw notFound('That file could not be found.');
  const course = await Course.findById(assignment.course);
  if (!course) throw notFound('That file could not be found.');
  if (req.user.role === 'learner') {
    const access = courseAccess(req.user, course);
    if (access !== 'view') throw notFound('That file could not be found.');
    if (assignment.status !== 'published') throw notFound('That file could not be found.');
    if (!(await ensureEnrolled(req, res, course))) return undefined;
  } else if (
    req.user.role === 'teacher' &&
    !sameId(course.owner, req.user._id)
  ) {
    if (course.status !== 'published' || assignment.status !== 'published') {
      throw notFound('That file could not be found.');
    }
    const learnerIds = await User.find({
      role: 'learner',
      assignedTeacher: req.user._id,
    }).distinct('_id');
    const enrolledLearner = learnerIds.length
      ? await Enrollment.exists({
        course: course._id,
        learner: { $in: learnerIds },
        status: { $in: ['approved', null] },
      })
      : null;
    if (!enrolledLearner) throw notFound('That file could not be found.');
  } else if (req.user.role !== 'admin') {
    courseAccess(req.user, course);
  }
  const file = assignment.files.id(req.params.fileId);
  if (!file) throw notFound('That file could not be found.');
  return sendFile(res, next, file);
});
