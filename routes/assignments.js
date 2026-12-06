'use strict';

const express = require('express');
const assignments = require('../controllers/assignmentController');
const submissions = require('../controllers/submissionController');
const { requireAuth, requireRole } = require('../middleware/auth');
const { acceptFiles } = require('../middleware/upload');
const { validateIdParam } = require('../utils/objectId');
const assignmentRules = require('../validators/assignment');

const router = express.Router();
const staff = requireRole('teacher', 'admin');
const learner = requireRole('learner');

router.param('id', validateIdParam);
router.use(requireAuth);

router.get('/:id', assignments.show);
router.get('/:id/edit', staff, assignments.editForm);
router.post('/:id', staff, acceptFiles, assignmentRules.assignment, assignments.update);
router.post('/:id/delete', staff, assignments.destroy);
router.post('/:id/submit', learner, acceptFiles, submissions.submit);

module.exports = router;
