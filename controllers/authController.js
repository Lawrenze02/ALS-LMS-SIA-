'use strict';

const bcrypt = require('bcrypt');
const User = require('../models/User');
const config = require('../config');
const asyncHandler = require('../utils/asyncHandler');
const {
  errorsFrom,
  simpleErrors,
  fromMongooseError,
  isDuplicateKey,
  str,
} = require('../utils/validation');
const { safeLocalPath } = require('../utils/safeRedirect');
const { GRADE_LEVELS, SHS_STRANDS, SHS_STRAND_VALUES } = require('../utils/subjects');
const { audit } = require('../services/auditService');
const { createLearnerWithActivationCode } = require('../services/activationCodeService');

// Compared against when the email is unknown so response time does not reveal
// which addresses have accounts.
let dummyHash = null;
function getDummyHash() {
  if (!dummyHash) dummyHash = bcrypt.hashSync('not-a-real-password', config.bcryptRounds);
  return dummyHash;
}

function regenerateSession(req) {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => (err ? reject(err) : resolve()));
  });
}

/**
 * Starts a fresh session for the user (prevents session fixation) and returns
 * the page they originally asked for, if any.
 */
async function signIn(req, user) {
  const returnTo = req.session.returnTo;
  await regenerateSession(req);
  req.session.userId = String(user._id);
  return returnTo;
}

exports.showLogin = (req, res) => {
  res.render('auth/login', { title: 'Sign in', values: { email: '' } });
};

exports.login = asyncHandler(async (req, res) => {
  const validation = errorsFrom(req);
  const email = str(req.body.email, 254).trim().toLowerCase();
  if (validation.any) {
    return res.status(400).render('auth/login', { title: 'Sign in', errors: validation, values: { email } });
  }

  const user = await User.findOne({ email }).select('+passwordHash');
  const passwordOk = await bcrypt.compare(req.body.password, user ? user.passwordHash : getDummyHash());

  if (!user || !passwordOk) {
    return res.status(401).render('auth/login', {
      title: 'Sign in',
      errors: simpleErrors('Invalid email or password.'),
      values: { email },
    });
  }
  if (!user.active) {
    return res.status(403).render('auth/login', {
      title: 'Sign in',
      errors: simpleErrors('This account has been deactivated. Please contact an administrator.'),
      values: { email },
    });
  }

  const returnTo = await signIn(req, user);
  req.flash('success', `Welcome back, ${user.name}.`);
  if (user.role === 'learner' && user.activationVerified === false) {
    return res.redirect('/activate');
  }
  return res.redirect(safeLocalPath(returnTo, '/dashboard'));
});

exports.showRegister = (req, res) => {
  res.render('auth/register', {
    title: 'Create an account',
    values: { name: '', email: '', gradeLevel: '', seniorHighStrand: '' },
    gradeLevels: GRADE_LEVELS,
    shsStrands: SHS_STRANDS,
    shsStrandValues: SHS_STRAND_VALUES.filter((strand) => strand !== 'ALL'),
  });
};

exports.register = asyncHandler(async (req, res) => {
  const validation = errorsFrom(req);
  const values = {
    name: str(req.body.name, 100).trim(),
    email: str(req.body.email, 254).trim().toLowerCase(),
    gradeLevel: str(req.body.gradeLevel, 2),
    seniorHighStrand: str(req.body.seniorHighStrand, 30),
  };
  const fail = (status, errors) =>
    res.status(status).render('auth/register', {
      title: 'Create an account',
      errors,
      values,
      gradeLevels: GRADE_LEVELS,
      shsStrands: SHS_STRANDS,
      shsStrandValues: SHS_STRAND_VALUES.filter((strand) => strand !== 'ALL'),
    });

  if (validation.any) return fail(400, validation);

  if (await User.exists({ email: values.email })) {
    return fail(409, simpleErrors('An account with that email address already exists.', { email: 'This email address is already registered.' }));
  }

  let user;
  try {
    // Self-registration always creates a learner; a role in the form is ignored.
    user = await createLearnerWithActivationCode({
      name: values.name,
      email: values.email,
      passwordHash: await User.hashPassword(req.body.password),
      role: 'learner',
      gradeLevel: Number(values.gradeLevel),
      seniorHighStrand: values.seniorHighStrand,
      active: true,
      activationVerified: false,
    });
  } catch (err) {
    if (isDuplicateKey(err)) {
      return fail(409, simpleErrors('An account with that email address already exists.', { email: 'This email address is already registered.' }));
    }
    const mongooseErrors = fromMongooseError(err);
    if (mongooseErrors) return fail(400, mongooseErrors);
    throw err;
  }

  await signIn(req, user);
  req.flash('success', 'Your account has been created. Welcome to LearnHub!');
  return res.redirect('/activate');
});

exports.logout = asyncHandler(async (req, res) => {
  await regenerateSession(req);
  req.flash('success', 'You have been signed out.');
  res.redirect('/login');
});

exports.showActivate = (req, res) => {
  if (req.user.role !== 'learner' || req.user.activationVerified !== false) {
    return res.redirect('/dashboard');
  }
  return res.render('auth/activate', {
    title: 'Enter activation code',
    values: { code: '' },
  });
};

exports.activate = asyncHandler(async (req, res) => {
  if (req.user.role !== 'learner') return res.redirect('/dashboard');
  if (req.user.activationVerified !== false) return res.redirect('/dashboard');

  const code = str(req.body.code, 6).trim();
  if (!/^\d{6}$/.test(code)) {
    return res.status(400).render('auth/activate', {
      title: 'Enter activation code',
      values: { code },
      errors: simpleErrors('Enter the six-digit activation code given by the administrator.', {
        code: 'Activation codes contain exactly six digits.',
      }),
    });
  }

  const activated = await User.findOneAndUpdate(
    {
      _id: req.user._id,
      role: 'learner',
      activationCode: code,
      activationCodeUsed: { $ne: true },
      activationVerified: false,
    },
    { $set: { activationVerified: true, activationCodeUsed: true } },
    { new: true, runValidators: true }
  );
  if (!activated) {
    return res.status(400).render('auth/activate', {
      title: 'Enter activation code',
      values: { code: '' },
      errors: simpleErrors('The activation code is incorrect or has already been used.', {
        code: 'Enter the unused six-digit code assigned to your account.',
      }),
    });
  }

  await audit(req, 'account.activated', { targetType: 'User', target: req.user._id });
  req.flash('success', 'Your account has been activated.');
  return res.redirect('/dashboard');
});
