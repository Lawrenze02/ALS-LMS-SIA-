'use strict';

const express = require('express');
const users = require('../controllers/userController');
const { requireRole } = require('../middleware/auth');
const { validateIdParam } = require('../utils/objectId');
const rules = require('../validators/user');

const router = express.Router();

router.param('id', validateIdParam);

// Account management is for administrators only.
router.use(requireRole('admin'));

router.get('/', users.index);
router.post('/assign-unassigned', users.assignUnassigned);
router.get('/new', users.newForm);
router.post('/', rules.create, users.create);
router.get('/:id/edit', users.editForm);
router.post('/:id', rules.update, users.update);
router.post('/:id/toggle-active', users.toggleActive);

module.exports = router;
