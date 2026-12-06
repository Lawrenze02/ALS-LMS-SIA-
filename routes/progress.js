'use strict';

const express = require('express');
const progress = require('../controllers/progressController');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validateIdParam } = require('../utils/objectId');

const router = express.Router();

router.param('learnerId', validateIdParam);
router.param('lessonId', validateIdParam);
router.use(requireAuth);

// Learners: own progress. Staff are redirected to the learner overview.
router.get('/', progress.index);

// Teachers (assigned learners only) and administrators.
router.get('/learners', requireRole('teacher', 'admin'), progress.learners);
router.get('/learners/:learnerId', requireRole('teacher', 'admin'), progress.learnerDetail);
router.post('/learners/:learnerId/grade', requireRole('teacher', 'admin'), progress.updateLearnerGrade);

// Only learners record their own completion.
router.post('/lessons/:lessonId/complete', requireRole('learner'), progress.setCompletion(true));
router.post('/lessons/:lessonId/incomplete', requireRole('learner'), progress.setCompletion(false));

module.exports = router;
