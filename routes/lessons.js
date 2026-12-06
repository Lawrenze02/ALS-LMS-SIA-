'use strict';

const express = require('express');
const lessons = require('../controllers/lessonController');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validateIdParam } = require('../utils/objectId');
const rules = require('../validators/lesson');

const router = express.Router();
const staff = requireRole('teacher', 'admin');

router.param('id', validateIdParam);
router.use(requireAuth);

router.get('/:id', lessons.show);
router.get('/:id/edit', staff, lessons.editForm);
router.post('/:id', staff, rules.lesson, lessons.update);
router.post('/:id/delete', staff, lessons.destroy);

module.exports = router;
