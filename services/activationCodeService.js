'use strict';

const crypto = require('crypto');
const User = require('../models/User');

async function generateActivationCode() {
  for (let attempt = 0; attempt < 100; attempt++) {
    const code = String(crypto.randomInt(100000, 1000000));
    if (!(await User.exists({ activationCode: code }))) return code;
  }
  throw new Error('Could not generate an unused learner activation code.');
}

async function createLearnerWithActivationCode(fields) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const activationCode = await generateActivationCode();
    try {
      return await User.create({ ...fields, activationCode, activationCodeUsed: false });
    } catch (err) {
      const duplicateCode = err.code === 11000 && (
        (err.keyPattern && err.keyPattern.activationCode) ||
        (err.keyValue && err.keyValue.activationCode)
      );
      if (!duplicateCode) throw err;
    }
  }
  throw new Error('Could not save a learner with a unique activation code.');
}

module.exports = { generateActivationCode, createLearnerWithActivationCode };
