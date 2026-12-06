'use strict';

const Course = require('../models/Course');
const Assignment = require('../models/Assignment');
const Enrollment = require('../models/Enrollment');
const Submission = require('../models/Submission');
const { audit } = require('../services/auditService');
const asyncHandler = require('../utils/asyncHandler');
const { notFound, forbidden } = require('../utils/httpError');
const { fromMongooseError, isDuplicateKey, str } = require('../utils/validation');
const { parseGrade } = require('../utils/grading');
const { courseAccess, canViewLearner } = require('../services/accessService');
const { ensureEnrolled } = require('../services/enrollmentService');
const { toFileRecords, removeFiles, sendFile } = require('../services/fileStorage');
const { sameId } = require('../utils/objectId');

/** Learner hands in (or updates) their work for a published assignment. */
exports.submit = asyncHandler(async (req, res) => {
  const records = toFileRecords(req.files);
  let saved = false;
  try {
    const assignment = await Assignment.findById(req.params.id);
    if (!assignment) throw notFound('That assignment could not be found.');
    const course = await Course.findById(assignment.course);
    if (!course || courseAccess(req.user, course) !== 'view' || assignment.status !== 'published') {
      throw notFound('That assignment could not be found.');
    }
    if (!(await ensureEnrolled(req, res, course))) return undefined;

    const back = `/assignments/${assignment._id}`;
    const fail = (message) => {
      req.flash('error', message);
      return res.redirect(back);
    };
    if (req.uploadError) return fail(req.uploadError);

    const existing = await Submission.findOne({ assignment: assignment._id, learner: req.user._id });
    if (existing && existing.gradedAt) {
      return fail('This submission has already been graded and can no longer be changed.');
    }

    const comment = str(req.body.comment, 1000).trim();
    const now = new Date();
    const late = Boolean(assignment.dueDate) && now > assignment.dueDate;
    // New files replace the previous ones; with no new files the earlier ones are kept.
    const replaced = existing && records.length > 0 ? existing.files.map((f) => f.toObject()) : [];
    const files = records.length > 0 ? records : existing ? existing.files : [];
    if (files.length === 0 && !comment) return fail('Attach at least one file or write a comment before submitting.');

    try {
      if (existing) {
        existing.files = files;
        existing.comment = comment;
        existing.submittedAt = now;
        existing.late = late;
        await existing.save();
      } else {
        await Submission.create({
          assignment: assignment._id,
          learner: req.user._id,
          course: course._id,
          files,
          comment,
          submittedAt: now,
          late,
        });
      }
    } catch (err) {
      const mongooseErrors = fromMongooseError(err);
      if (mongooseErrors) return fail(mongooseErrors.list.join(' '));
      if (isDuplicateKey(err)) return fail('You already submitted this assignment. Please reload and try again.');
      throw err;
    }
    saved = true;
    await removeFiles(replaced);
    req.flash('success', late ? 'Submitted. Note: it was handed in after the due date.' : 'Your work has been submitted.');
    return res.redirect(back);
  } finally {
    if (!saved) await removeFiles(records);
  }
});

/** Loads a submission for staff and enforces course ownership and learner assignment. */
async function loadForStaff(req) {
  const submission = await Submission.findById(req.params.id).populate(
    'learner',
    'name email active role assignedTeacher'
  );
  if (!submission || !submission.learner) throw notFound('That submission could not be found.');
  const assignment = await Assignment.findById(submission.assignment);
  const course = assignment ? await Course.findById(assignment.course) : null;
  if (!assignment || !course) throw notFound('That submission could not be found.');
  if (
    req.user.role === 'teacher' &&
    !sameId(course.owner, req.user._id) &&
    (course.status !== 'published' || assignment.status !== 'published')
  ) throw notFound('That submission could not be found.');
  if (
    req.user.role === 'teacher' &&
    !sameId(course.owner, req.user._id) &&
    !(await Enrollment.exists({
      learner: submission.learner._id,
      course: course._id,
      status: { $in: ['approved', null] },
    }))
  ) throw notFound('That submission could not be found.');
  if (!canViewLearner(req.user, submission.learner)) {
    throw forbidden('You can only review work from learners assigned to you.');
  }
  return { submission, assignment, course };
}

exports.review = asyncHandler(async (req, res) => {
  const { submission, assignment, course } = await loadForStaff(req);
  res.render('submissions/review', {
    title: `Review: ${assignment.title}`,
    submission,
    assignment,
    course,
    values: {
      grade: submission.grade === null || submission.grade === undefined ? '' : String(submission.grade),
      feedback: submission.feedback || '',
    },
  });
});

exports.grade = asyncHandler(async (req, res) => {
  const { submission, assignment } = await loadForStaff(req);
  const parsed = parseGrade(typeof req.body.grade === 'string' ? req.body.grade : '', assignment.maxPoints);
  const feedback = str(req.body.feedback, 2000).trim();

  if (parsed.error || feedback.length > 2000) {
    const message = parsed.error || 'Feedback must be 2000 characters or fewer.';
    return res.status(400).render('submissions/review', {
      title: `Review: ${assignment.title}`,
      submission,
      assignment,
      course: await Course.findById(assignment.course),
      values: { grade: str(req.body.grade, 8), feedback },
      errors: { map: parsed.error ? { grade: message } : { feedback: message }, list: [message], any: true },
    });
  }

  submission.grade = parsed.value;
  submission.feedback = feedback;
  submission.gradedAt = new Date();
  submission.gradedBy = req.user._id;
  await submission.save();
  await audit(req, 'submission.grade', { targetType: 'Submission', target: submission._id, detail: `${parsed.value}/${assignment.maxPoints}` });
  req.flash('success', `Graded ${submission.learner.name}: ${parsed.value}/${assignment.maxPoints}.`);
  return res.redirect(`/assignments/${assignment._id}`);
});

/** Returns graded work to the learner so they can submit again. */
exports.reopen = asyncHandler(async (req, res) => {
  const { submission, assignment } = await loadForStaff(req);
  submission.grade = null;
  submission.gradedAt = null;
  submission.gradedBy = null;
  await submission.save();
  req.flash('success', `${submission.learner.name} can now resubmit.`);
  res.redirect(`/assignments/${assignment._id}`);
});

exports.download = asyncHandler(async (req, res, next) => {
  const submission = await Submission.findById(req.params.id).populate('learner', 'role assignedTeacher');
  if (!submission || !submission.learner) throw notFound('That file could not be found.');

  if (req.user.role === 'learner') {
    if (!sameId(submission.learner, req.user._id)) throw forbidden('You can only open your own submissions.');
  } else {
    const assignment = await Assignment.findById(submission.assignment);
    const course = assignment ? await Course.findById(assignment.course) : null;
    if (!course) throw notFound();
    if (
      req.user.role === 'teacher' &&
      !sameId(course.owner, req.user._id) &&
      (course.status !== 'published' || assignment.status !== 'published')
    ) throw notFound();
    if (
      req.user.role === 'teacher' &&
      !sameId(course.owner, req.user._id) &&
      !(await Enrollment.exists({
        learner: submission.learner._id,
        course: course._id,
        status: { $in: ['approved', null] },
      }))
    ) throw notFound();
    if (!canViewLearner(req.user, submission.learner)) {
      throw forbidden('You can only open work from learners assigned to you.');
    }
  }
  const file = submission.files.id(req.params.fileId);
  if (!file) throw notFound('That file could not be found.');
  return sendFile(res, next, file);
});
