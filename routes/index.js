'use strict';

const express = require('express');
const { home } = require('../controllers/homeController');
const { requireLearnerActivated } = require('../middleware/auth');

const router = express.Router();

router.get('/', home);
router.use(require('./auth'));
router.use('/dashboard', require('./dashboard'));
router.use('/users', require('./users'));
router.use('/clcs', require('./clcs'));
router.use('/als-guidelines', require('./alsGuidelines'));
router.use('/courses', requireLearnerActivated, require('./courses'));
router.use('/subjects', requireLearnerActivated, require('./subjects'));
router.use('/lessons', requireLearnerActivated, require('./lessons'));
router.use('/quizzes', requireLearnerActivated, require('./quizzes'));
router.use('/attempts', requireLearnerActivated, require('./attempts'));
router.use('/progress', requireLearnerActivated, require('./progress'));
router.use('/profile', requireLearnerActivated, require('./profile'));
router.use('/materials', requireLearnerActivated, require('./materials'));
router.use('/assignments', requireLearnerActivated, require('./assignments'));
router.use('/submissions', requireLearnerActivated, require('./submissions'));
router.use('/files', requireLearnerActivated, require('./files'));

module.exports = router;
