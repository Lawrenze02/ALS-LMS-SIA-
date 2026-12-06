'use strict';

const express = require('express');

const router = express.Router();

router.get('/', (req, res) => {
  res.render('guidelines/als', { title: 'ALS Guidelines' });
});

module.exports = router;
