'use strict';

const { body } = require('express-validator');

const announcement = [
  body('title')
    .isString().withMessage('Enter a title.').bail()
    .trim()
    .isLength({ min: 3, max: 120 }).withMessage('Title must be between 3 and 120 characters.'),
  body('message')
    .isString().withMessage('Enter a message.').bail()
    .trim()
    .isLength({ min: 1, max: 2000 }).withMessage('Message is required and must be 2000 characters or fewer.'),
];

module.exports = { announcement };
