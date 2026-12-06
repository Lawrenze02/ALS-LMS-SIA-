'use strict';

const express = require('express');
const materials = require('../controllers/materialController');
const assignments = require('../controllers/assignmentController');
const submissions = require('../controllers/submissionController');
const { requireAuth } = require('../middleware/auth');
const { validateIdParam } = require('../utils/objectId');

const router = express.Router();

router.param('id', validateIdParam);
router.param('fileId', validateIdParam);
router.use(requireAuth);

// Files are never served from public/. Every download checks who is asking.
router.get('/materials/:id/:fileId', materials.download);
router.get('/assignments/:id/:fileId', assignments.download);
router.get('/submissions/:id/:fileId', submissions.download);

module.exports = router;
