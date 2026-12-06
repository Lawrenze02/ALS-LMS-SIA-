'use strict';

const express = require('express');
const dashboard = require('../controllers/dashboardController');
const { requireAuth, requireLearnerActivated } = require('../middleware/auth');

const router = express.Router();
router.use(requireLearnerActivated);

router.get('/', requireAuth, dashboard.show);

module.exports = router;
