'use strict';

const express = require('express');
const materials = require('../controllers/materialController');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validateIdParam } = require('../utils/objectId');

const router = express.Router();
const staff = requireRole('teacher', 'admin');

router.param('id', validateIdParam);
router.use(requireAuth);

router.post('/:id/toggle', staff, materials.toggle);
router.post('/:id/delete', staff, materials.destroy);

module.exports = router;
