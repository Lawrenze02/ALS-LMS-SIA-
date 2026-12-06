'use strict';

const Course = require('../models/Course');
const { notFound } = require('../utils/httpError');
const { courseAccess } = require('./accessService');

/** A course the signed-in user may manage (owner teacher or admin); otherwise 404/403. */
async function loadManagedCourse(req, id) {
  const course = await Course.findById(id);
  if (!course) throw notFound('That course could not be found.');
  if (courseAccess(req.user, course) !== 'manage') throw notFound();
  return course;
}

/** A course the user may at least view (published for learners); returns { course, access }. */
async function loadViewableCourse(req, id) {
  const course = await Course.findById(id);
  if (!course) throw notFound('That course could not be found.');
  return { course, access: courseAccess(req.user, course) };
}

module.exports = { loadManagedCourse, loadViewableCourse };
