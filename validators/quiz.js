'use strict';

const { body } = require('express-validator');
const { QUIZ_STATUSES, QUIZ_KINDS } = require('../models/Quiz');

// The questions themselves are parsed and validated by utils/quizForm.js.
const quiz = [
  body('title')
    .isString().withMessage('Enter a title.').bail()
    .trim()
    .isLength({ min: 3, max: 150 }).withMessage('Title must be between 3 and 150 characters.'),
  body('kind').optional({ values: 'falsy' }).isIn(QUIZ_KINDS).withMessage('Choose a valid quiz type.'),
  body('status').isIn(QUIZ_STATUSES).withMessage('Choose a valid status.'),
  body('passingScore')
    .optional({ values: 'falsy' })
    .isInt({ min: 0, max: 100 }).withMessage('Pass mark must be a whole number from 0 to 100.'),
  body('maxAttempts')
    .optional({ values: 'falsy' })
    .isInt({ min: 0, max: 20 }).withMessage('Attempt limit must be a whole number from 0 to 20 (0 = unlimited).'),
  body('lesson').optional({ values: 'falsy' }).isMongoId().withMessage('Choose a valid lesson.'),
];

module.exports = { quiz };
