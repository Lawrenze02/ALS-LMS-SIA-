'use strict';

const express = require('express');
const auth = require('../controllers/authController');
const { guestOnly, requireAuth } = require('../middleware/auth');
const rules = require('../validators/auth');
const limits = require('../middleware/rateLimits');

const router = express.Router();

router.get('/login', guestOnly, auth.showLogin);
router.post('/login', guestOnly, limits.loginByIp, limits.loginByAccount, rules.login, auth.login);
router.get('/register', guestOnly, auth.showRegister);
router.post('/register', guestOnly, limits.register, rules.register, auth.register);
router.post('/logout', requireAuth, auth.logout);
router.get('/activate', requireAuth, auth.showActivate);
router.post('/activate', requireAuth, limits.activate, auth.activate);

module.exports = router;
