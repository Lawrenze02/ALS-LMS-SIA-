'use strict';

const express = require('express');
const quizzes = require('../controllers/quizController');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validateIdParam } = require('../utils/objectId');
const rules = require('../validators/quiz');

const router = express.Router();
const staff = requireRole('teacher', 'admin');

router.param('id', validateIdParam);
router.use(requireAuth);

router.get('/:id', quizzes.show);
router.get('/:id/edit', staff, quizzes.editForm);
router.post('/:id', staff, rules.quiz, quizzes.update);
router.post('/:id/delete', staff, quizzes.destroy);

// Only learners take quizzes.
router.post('/:id/attempts', requireRole('learner'), quizzes.submitAttempt);

module.exports = router;
