'use strict';

const express = require('express');
const attempts = require('../controllers/attemptController');
const { requireAuth } = require('../middleware/auth');
const { validateIdParam } = require('../utils/objectId');

const router = express.Router();

router.param('id', validateIdParam);
router.use(requireAuth);

router.get('/', attempts.index);
router.get('/:id', attempts.show);

module.exports = router;
