'use strict';

const express = require('express');
const submissions = require('../controllers/submissionController');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validateIdParam } = require('../utils/objectId');

const router = express.Router();
const staff = requireRole('teacher', 'admin');

router.param('id', validateIdParam);
router.use(requireAuth, staff);

router.get('/:id', submissions.review);
router.post('/:id/grade', submissions.grade);
router.post('/:id/reopen', submissions.reopen);

module.exports = router;
