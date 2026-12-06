'use strict';

const { body } = require('express-validator');
const { COURSE_STATUSES } = require('../models/Course');
const {
  GRADE_LEVELS,
  SHS_STRAND_VALUES,
  isSubjectForGradeAndStrand,
} = require('../utils/subjects');

const course = [
  body('title')
    .isString().withMessage('Enter a title.').bail()
    .trim()
    .isLength({ min: 3, max: 120 }).withMessage('Title must be between 3 and 120 characters.'),
  body('description')
    .isString().withMessage('Enter a description.').bail()
    .trim()
    .isLength({ min: 1, max: 2000 }).withMessage('Description is required and must be 2000 characters or fewer.'),
  body('gradeLevel')
    .isInt({ min: GRADE_LEVELS[0], max: GRADE_LEVELS[GRADE_LEVELS.length - 1] })
    .withMessage('Choose a year level from Grade 7 to Grade 12.'),
  body('seniorHighStrand')
    .custom((strand, { req }) => {
      const grade = Number(req.body.gradeLevel);
      if (grade !== 11 && grade !== 12) return !strand;
      return SHS_STRAND_VALUES.includes(strand);
    })
    .withMessage('Choose a strand for Grade 11 or Grade 12.'),
  body('subject')
    .isString().withMessage('Choose a subject.').bail()
    .custom((subject, { req }) => {
      const grade = Number(req.body.gradeLevel);
      return grade === 11 || grade === 12
        ? isSubjectForGradeAndStrand(grade, subject, req.body.seniorHighStrand)
        : isSubjectForGradeAndStrand(grade, subject, '');
    })
    .withMessage('Choose a subject offered for the selected year level and strand.'),
  body('status').isIn(COURSE_STATUSES).withMessage('Choose a valid status.'),
  // Only administrators may choose the owner; the controller ignores it otherwise.
  body('owner').optional({ values: 'falsy' }).isMongoId().withMessage('Choose a valid owner.'),
  body('communityLearningCenter').optional({ values: 'falsy' }).isMongoId().withMessage('Choose a valid Community Learning Center.'),
];

module.exports = { course };
