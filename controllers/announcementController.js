'use strict';

const Course = require('../models/Course');
const Announcement = require('../models/Announcement');
const asyncHandler = require('../utils/asyncHandler');
const { notFound } = require('../utils/httpError');
const { errorsFrom, fromMongooseError, str } = require('../utils/validation');
const { courseAccess } = require('../services/accessService');

async function loadManagedCourse(req, id) {
  const course = await Course.findById(id);
  if (!course) throw notFound('That course could not be found.');
  if (courseAccess(req.user, course) !== 'manage') throw notFound();
  return course;
}

exports.create = asyncHandler(async (req, res) => {
  const course = await loadManagedCourse(req, req.params.courseId);

  const validation = errorsFrom(req);
  if (validation.any) {
    req.flash('error', `Announcement not posted: ${validation.list.join(' ')}`);
    return res.redirect(`/courses/${course._id}#announcements`);
  }

  try {
    await Announcement.create({
      course: course._id,
      author: req.user._id,
      title: str(req.body.title, 120).trim(),
      message: str(req.body.message, 2000).trim(),
    });
  } catch (err) {
    const mongooseErrors = fromMongooseError(err);
    if (mongooseErrors) {
      req.flash('error', `Announcement not posted: ${mongooseErrors.list.join(' ')}`);
      return res.redirect(`/courses/${course._id}#announcements`);
    }
    throw err;
  }

  req.flash('success', 'Announcement posted. Enrolled learners will see it on the course page.');
  return res.redirect(`/courses/${course._id}#announcements`);
});

exports.destroy = asyncHandler(async (req, res) => {
  const course = await loadManagedCourse(req, req.params.courseId);
  // Scoped to the course so an id from another course can never be deleted here.
  await Announcement.deleteOne({ _id: req.params.announcementId, course: course._id });
  req.flash('success', 'Announcement deleted.');
  res.redirect(`/courses/${course._id}#announcements`);
});
