'use strict';

const { body } = require('express-validator');
const { MATERIAL_STATUSES } = require('../models/Material');
const { isHttpUrl } = require('../utils/url');

const material = [
  body('title')
    .isString().withMessage('Enter a title.').bail()
    .trim()
    .isLength({ min: 3, max: 150 }).withMessage('Title must be between 3 and 150 characters.'),
  body('description')
    .optional({ values: 'falsy' })
    .isString().withMessage('Enter a valid description.').bail()
    .trim()
    .isLength({ max: 1000 }).withMessage('Description must be 1000 characters or fewer.'),
  body('resourceUrl')
    .optional({ values: 'falsy' })
    .isString().withMessage('Enter a valid web address.').bail()
    .trim()
    .custom((value) => isHttpUrl(value))
    .withMessage('Link must be a valid http:// or https:// address.'),
  body('status').isIn(MATERIAL_STATUSES).withMessage('Choose a valid status.'),
];

module.exports = { material };
