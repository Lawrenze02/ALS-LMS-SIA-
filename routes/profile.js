'use strict';

const express = require('express');
const profile = require('../controllers/profileController');
const { requireAuth } = require('../middleware/auth');
const { acceptAvatar } = require('../middleware/upload');

const router = express.Router();

router.use(requireAuth);
router.get('/', profile.show);
router.post('/avatar', acceptAvatar, profile.updateAvatar);
router.post('/avatar/remove', profile.removeAvatar);

module.exports = router;
