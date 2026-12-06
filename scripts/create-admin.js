'use strict';

/**
 * Creates (or promotes) a real administrator from environment variables:
 *   ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD
 * Use this on a fresh production database instead of the demo seed.
 */

require('dotenv').config();

const mongoose = require('mongoose');
const { connectDB } = require('../config/db');
const User = require('../models/User');

async function main() {
  const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_NAME || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
    throw new Error('Set ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD (in .env or the environment).');
  }
  if (ADMIN_PASSWORD.length < 8 || ADMIN_PASSWORD.length > 72 || !/[A-Za-z]/.test(ADMIN_PASSWORD) || !/\d/.test(ADMIN_PASSWORD)) {
    throw new Error('ADMIN_PASSWORD must be 8-72 characters with at least one letter and one number.');
  }
  await connectDB();

  const email = ADMIN_EMAIL.trim().toLowerCase();
  const passwordHash = await User.hashPassword(ADMIN_PASSWORD);
  const existing = await User.findOne({ email });
  if (existing) {
    existing.role = 'admin';
    existing.active = true;
    existing.passwordHash = passwordHash;
    await existing.save();
    console.log(`Updated existing account ${email} to an active administrator.`);
  } else {
    await User.create({ name: ADMIN_NAME, email, role: 'admin', passwordHash });
    console.log(`Created administrator ${email}.`);
  }
}

main()
  .catch((err) => {
    console.error('create-admin failed:', err.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
