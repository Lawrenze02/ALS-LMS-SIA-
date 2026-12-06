'use strict';

const express = require('express');
const subjects = require('../controllers/subjectController');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);
router.get('/', subjects.index);

module.exports = router;
