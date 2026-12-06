'use strict';

const { body } = require('express-validator');
const { LESSON_STATUSES, MAX_LESSON_CONTENT_LENGTH } = require('../models/Lesson');
const { isHttpUrl } = require('../utils/url');

const lesson = [
  body('title')
    .isString().withMessage('Enter a title.').bail()
    .trim()
    .isLength({ min: 3, max: 150 }).withMessage('Title must be between 3 and 150 characters.'),
  body('description')
    .isString().withMessage('Enter a short description.').bail()
    .trim()
    .isLength({ min: 1, max: 500 }).withMessage('Description is required and must be 500 characters or fewer.'),
  body('content')
    .isString().withMessage('Enter the lesson content.').bail()
    .trim()
    .isLength({ min: 1, max: MAX_LESSON_CONTENT_LENGTH })
    .withMessage(`Lesson content is required and must be ${MAX_LESSON_CONTENT_LENGTH} characters or fewer.`),
  body('resourceUrl')
    .optional({ values: 'falsy' })
    .isString().withMessage('Enter a valid web address.').bail()
    .trim()
    .custom((value) => isHttpUrl(value))
    .withMessage('Resource URL must be a valid http:// or https:// address.'),
  body('status').isIn(LESSON_STATUSES).withMessage('Choose a valid status.'),
  body('order')
    .optional({ values: 'falsy' })
    .isInt({ min: 0, max: 9999 }).withMessage('Order must be a whole number between 0 and 9999.')
    .toInt(),
];

module.exports = { lesson };
