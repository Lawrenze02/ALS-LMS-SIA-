'use strict';

const { body } = require('express-validator');

const clc = [
  body('name').isString().trim().isLength({ min: 2, max: 120 }).withMessage('CLC name must be between 2 and 120 characters.'),
  body('code').isString().trim().isLength({ min: 2, max: 30 }).withMessage('CLC code must be between 2 and 30 characters.'),
  body('division').optional({ values: 'falsy' }).isString().trim().isLength({ max: 120 }).withMessage('Division must be 120 characters or fewer.'),
  body('address').optional({ values: 'falsy' }).isString().trim().isLength({ max: 300 }).withMessage('Address must be 300 characters or fewer.'),
];

module.exports = { clc };
