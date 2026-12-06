'use strict';

const { body } = require('express-validator');
const { ROLES } = require('../models/User');
const {
  GRADE_LEVELS,
  SHS_STRAND_VALUES,
  TEACHING_LEVELS,
} = require('../utils/subjects');
const { name, email, newPassword } = require('./auth');

const role = body('role').isIn(ROLES).withMessage('Choose a valid role.');
const teachingLevel = body('teachingLevel')
  .custom((level, { req }) => req.body.role !== 'teacher' || Object.prototype.hasOwnProperty.call(TEACHING_LEVELS, level))
  .withMessage('Choose a teaching level for teacher accounts.');

const assignedTeacher = body('assignedTeacher')
  .optional({ values: 'falsy' })
  .isMongoId().withMessage('Choose a valid teacher.');

const communityLearningCenter = body('communityLearningCenter')
  .optional({ values: 'falsy' })
  .isMongoId().withMessage('Choose a valid Community Learning Center.');

const gradeLevel = body('gradeLevel')
  .if((value, { req }) => req.body.role === 'learner')
  .isInt({ min: GRADE_LEVELS[0], max: GRADE_LEVELS[GRADE_LEVELS.length - 1] })
  .withMessage('Choose a year level from Grade 7 to Grade 12.');

const seniorHighStrand = body('seniorHighStrand')
  .custom((strand, { req }) => {
    if (req.body.role !== 'learner') return !strand;
    const grade = Number(req.body.gradeLevel);
    return grade !== 11 && grade !== 12
      ? !strand
      : SHS_STRAND_VALUES.includes(strand) && strand !== 'ALL';
  })
  .withMessage('Choose a strand for Grade 11 or Grade 12.');

const create = [name, email, newPassword('password'), role, teachingLevel, gradeLevel, seniorHighStrand, assignedTeacher, communityLearningCenter];

// On edit the password is optional; leaving it blank keeps the current one.
const update = [
  name,
  email,
  body('password').optional({ values: 'falsy' })
    .isString().withMessage('Enter a password.').bail()
    .isLength({ min: 8, max: 72 }).withMessage('Password must be between 8 and 72 characters long.').bail()
    .matches(/[A-Za-z]/).withMessage('Password must include at least one letter.').bail()
    .matches(/\d/).withMessage('Password must include at least one number.'),
  role,
  teachingLevel,
  gradeLevel,
  seniorHighStrand,
  assignedTeacher,
  communityLearningCenter,
];

module.exports = { create, update };
