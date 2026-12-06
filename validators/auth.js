'use strict';

const { body } = require('express-validator');
const { GRADE_LEVELS, SHS_STRAND_VALUES } = require('../utils/subjects');

const name = body('name')
  .isString().withMessage('Enter your name.').bail()
  .trim()
  .isLength({ min: 2, max: 100 }).withMessage('Name must be between 2 and 100 characters.');

const email = body('email')
  .isString().withMessage('Enter your email address.').bail()
  .trim()
  .toLowerCase()
  .isLength({ max: 254 }).withMessage('Email is too long.').bail()
  .isEmail().withMessage('Enter a valid email address.');

/** Password policy for new passwords. bcrypt only uses the first 72 bytes. */
function newPassword(field = 'password') {
  return body(field)
    .isString().withMessage('Enter a password.').bail()
    .isLength({ min: 8, max: 72 }).withMessage('Password must be between 8 and 72 characters long.').bail()
    .matches(/[A-Za-z]/).withMessage('Password must include at least one letter.').bail()
    .matches(/\d/).withMessage('Password must include at least one number.');
}

const login = [
  email,
  body('password')
    .isString().withMessage('Enter your password.').bail()
    .notEmpty().withMessage('Enter your password.').bail()
    .isLength({ max: 200 }).withMessage('Enter your password.'),
];

const register = [
  name,
  email,
  body('gradeLevel')
    .isInt({ min: GRADE_LEVELS[0], max: GRADE_LEVELS[GRADE_LEVELS.length - 1] })
    .withMessage('Choose a year level from Grade 7 to Grade 12.'),
  body('seniorHighStrand')
    .custom((strand, { req }) => {
      const grade = Number(req.body.gradeLevel);
      return grade !== 11 && grade !== 12
        ? !strand
        : SHS_STRAND_VALUES.includes(strand) && strand !== 'ALL';
    })
    .withMessage('Choose a strand for Grade 11 or Grade 12.'),
  newPassword('password'),
  body('confirmPassword')
    .custom((value, { req }) => value === req.body.password)
    .withMessage('Passwords do not match.'),
];

module.exports = { name, email, newPassword, login, register };
