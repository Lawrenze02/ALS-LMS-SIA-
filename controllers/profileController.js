'use strict';

const fs = require('fs');
const path = require('path');
const config = require('../config');
const Course = require('../models/Course');
const User = require('../models/User');
const Enrollment = require('../models/Enrollment');
const asyncHandler = require('../utils/asyncHandler');
const { simpleErrors } = require('../utils/validation');
const { courseProgressForLearner, overallFromProgress } = require('../services/progressService');
const { learnerCourseStrandFilter } = require('../services/accessService');

async function loadAssignedTeacher(user) {
  if (user.role !== 'learner' || !user.assignedTeacher) return null;
  return User.findById(user.assignedTeacher).select('name').lean();
}

function render(res, status, { errors, section = '', gradeLevel, courses = [], progress = null, overall = null, assignedTeacher = null } = {}) {
  return res.status(status).render('profile/index', {
    title: 'My profile',
    errors: errors || { map: {}, list: [], any: false },
    errorSection: section || '',
    gradeLevel: gradeLevel || res.locals.currentUser.gradeLevel,
    courses,
    progress,
    overall,
    assignedTeacher,
  });
}

exports.show = asyncHandler(async (req, res) => {
  if (req.user.role !== 'learner') {
    return render(res, 200, { gradeLevel: null });
  }
  const enrolledIds = await Enrollment.find({
    learner: req.user._id,
    status: { $in: ['approved', null] },
  }).distinct('course');
  const courses = await Course.find({
    _id: { $in: enrolledIds },
    status: 'published',
    gradeLevel: req.user.gradeLevel,
    ...(learnerCourseStrandFilter(req.user)
      ? { $and: [learnerCourseStrandFilter(req.user)] }
      : {}),
  }).sort({ title: 1 }).lean();
  const assignedTeacher = await loadAssignedTeacher(req.user);
  const progress = await courseProgressForLearner(req.user._id, courses.map((course) => course._id));
  return render(res, 200, {
    gradeLevel: req.user.gradeLevel,
    courses,
    assignedTeacher,
    progress,
    overall: overallFromProgress(progress),
  });
});

exports.updateAvatar = asyncHandler(async (req, res) => {
  if (req.avatarError) {
    return render(res, 400, {
      errors: simpleErrors(req.avatarError, { avatar: req.avatarError }),
      nameValue: req.user.name,
      section: 'avatar',
      assignedTeacher: await loadAssignedTeacher(req.user),
    });
  }
  if (!req.file) {
    return render(res, 400, {
      errors: simpleErrors('Please choose an image file.', { avatar: 'Please choose an image file.' }),
      nameValue: req.user.name,
      section: 'avatar',
      assignedTeacher: await loadAssignedTeacher(req.user),
    });
  }

  const oldPicture = req.user.profilePicture;
  req.user.profilePicture = `/avatars/${path.basename(req.file.filename)}`;
  try {
    await req.user.save();
  } catch (err) {
    fs.unlink(req.file.path, () => {});
    throw err;
  }

  if (oldPicture && oldPicture.startsWith('/avatars/')) {
    fs.unlink(path.join(config.avatarDir, path.basename(oldPicture)), () => {});
  }
  req.flash('success', 'Your profile picture has been updated.');
  return res.redirect('/profile');
});

exports.removeAvatar = asyncHandler(async (req, res) => {
  const oldPicture = req.user.profilePicture;
  req.user.profilePicture = '';
  await req.user.save();

  if (oldPicture && oldPicture.startsWith('/avatars/')) {
    fs.unlink(path.join(config.avatarDir, path.basename(oldPicture)), () => {});
  }
  req.flash('success', 'Your profile picture has been removed.');
  return res.redirect('/profile');
});

