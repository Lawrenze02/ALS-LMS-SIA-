'use strict';

const { body } = require('express-validator');
const { ASSIGNMENT_STATUSES } = require('../models/Assignment');

const assignment = [
  body('title')
    .isString().withMessage('Enter a title.').bail()
    .trim()
    .isLength({ min: 3, max: 150 }).withMessage('Title must be between 3 and 150 characters.'),
  body('instructions')
    .isString().withMessage('Enter the instructions.').bail()
    .trim()
    .isLength({ min: 1, max: 5000 }).withMessage('Instructions are required and must be 5000 characters or fewer.'),
  body('maxPoints')
    .optional({ values: 'falsy' })
    .isInt({ min: 1, max: 1000 }).withMessage('Points must be a whole number from 1 to 1000.'),
  body('dueDate').optional({ values: 'falsy' }).isString().withMessage('Enter a valid due date and time.'),
  body('status').isIn(ASSIGNMENT_STATUSES).withMessage('Choose a valid status.'),
];

module.exports = { assignment };
