'use strict';

const { body } = require('express-validator');
const { name, newPassword } = require('./auth');

const profile = [name];

const password = [
  body('currentPassword')
    .isString().withMessage('Enter your current password.').bail()
    .notEmpty().withMessage('Enter your current password.').bail()
    .isLength({ max: 200 }).withMessage('Enter your current password.'),
  newPassword('newPassword'),
  body('confirmPassword')
    .custom((value, { req }) => value === req.body.newPassword)
    .withMessage('New passwords do not match.'),
];

module.exports = { profile, password };
