'use strict';

const express = require('express');
const clcs = require('../controllers/clcController');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validateIdParam } = require('../utils/objectId');
const { clc } = require('../validators/clc');

const router = express.Router();
router.param('id', validateIdParam);
router.use(requireAuth, requireRole('admin'));

router.get('/', clcs.index);
router.get('/new', clcs.newForm);
router.post('/', clc, clcs.create);
router.get('/:id/edit', clcs.editForm);
router.post('/:id', clc, clcs.update);
router.post('/:id/delete', clcs.destroy);

module.exports = router;
