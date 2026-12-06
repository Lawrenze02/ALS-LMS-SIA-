'use strict';

const User = require('../models/User');
const Course = require('../models/Course');
const CommunityLearningCenter = require('../models/CommunityLearningCenter');
const { ROLES } = require('../models/User');
const { GRADE_LEVELS, SHS_STRANDS, SHS_STRAND_VALUES } = require('../utils/subjects');
const { generateActivationCode, createLearnerWithActivationCode } = require('../services/activationCodeService');
const { audit } = require('../services/auditService');
const asyncHandler = require('../utils/asyncHandler');
const escapeRegex = require('../utils/escapeRegex');
const { notFound } = require('../utils/httpError');
const { sameId } = require('../utils/objectId');
const {
  errorsFrom,
  simpleErrors,
  fromMongooseError,
  isDuplicateKey,
  str,
} = require('../utils/validation');

const DUPLICATE_EMAIL = simpleErrors('An account with that email address already exists.', {
  email: 'This email address is already registered.',
});

async function loadTeachers() {
  return User.find({ role: 'teacher', active: true }).select('name email').sort({ name: 1 }).lean();
}

async function loadClcs() {
  return CommunityLearningCenter.find({ active: true }).select('name code').sort({ name: 1 }).lean();
}

function valuesFromBody(body) {
  return {
    name: str(body.name, 100).trim(),
    email: str(body.email, 254).trim().toLowerCase(),
    role: ROLES.includes(body.role) ? body.role : 'learner',
    active: body.active === 'true',
    assignedTeacher: str(body.assignedTeacher, 24),
    gradeLevel: str(body.gradeLevel, 2),
    seniorHighStrand: str(body.seniorHighStrand, 30),
    communityLearningCenter: str(body.communityLearningCenter, 24),
  };
}

function valuesFromUser(user) {
  return {
    name: user.name,
    email: user.email,
    role: user.role,
    active: user.active,
    assignedTeacher: user.assignedTeacher ? String(user.assignedTeacher) : '',
    gradeLevel: user.gradeLevel ? String(user.gradeLevel) : '',
    seniorHighStrand: user.seniorHighStrand || '',
    communityLearningCenter: user.communityLearningCenter ? String(user.communityLearningCenter) : '',
    activationCode: user.activationCode || '',
    activationVerified: user.activationVerified !== false,
  };
}

/**
 * Rules that stop an administrator locking everyone out of the system.
 * `change` may contain `role` and/or `active`.
 */
async function adminSafetyErrors(actor, target, change) {
  const errors = [];
  const isSelf = sameId(actor._id, target._id);
  const newRole = change.role === undefined ? target.role : change.role;
  const newActive = change.active === undefined ? target.active : change.active;

  if (isSelf && newRole !== target.role) errors.push('You cannot change your own role.');
  if (isSelf && newActive === false) errors.push('You cannot deactivate your own account.');

  if (target.role === 'admin' && target.active && (newRole !== 'admin' || newActive === false)) {
    const otherAdmins = await User.countDocuments({ role: 'admin', active: true, _id: { $ne: target._id } });
    if (otherAdmins === 0) errors.push('At least one active administrator account is required.');
  }

  if (newRole === 'learner' && target.role !== 'learner') {
    const owned = await Course.countDocuments({ owner: target._id });
    if (owned > 0) {
      errors.push(`This user owns ${owned} course(s). Reassign them before changing the role to learner.`);
    }
  }
  return errors;
}

exports.index = asyncHandler(async (req, res) => {
  const filter = {};
  const role = typeof req.query.role === 'string' && ROLES.includes(req.query.role) ? req.query.role : '';
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
  if (role) filter.role = role;
  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: pattern }, { email: pattern }];
  }

  const users = await User.find(filter)
    .populate('assignedTeacher', 'name')
    .sort({ role: 1, name: 1 })
    .limit(500)
    .lean();

  res.render('users/index', { title: 'Users', users, filters: { role, q }, ROLES });
});

exports.newForm = asyncHandler(async (req, res) => {
  res.render('users/form', {
    title: 'New user',
    isEdit: false,
    targetUser: null,
    teachers: await loadTeachers(),
    values: { name: '', email: '', role: 'learner', active: true, assignedTeacher: '', gradeLevel: '', communityLearningCenter: '', activationVerified: true },
    gradeLevels: GRADE_LEVELS,
    shsStrands: SHS_STRANDS,
    shsStrandValues: SHS_STRAND_VALUES.filter((strand) => strand !== 'ALL'),
    ROLES,
    clcs: await loadClcs(),
  });
});

exports.create = asyncHandler(async (req, res) => {
  const validation = errorsFrom(req);
  const values = valuesFromBody(req.body);
  const fail = async (status, errors) =>
    res.status(status).render('users/form', {
      title: 'New user',
      isEdit: false,
      targetUser: null,
      teachers: await loadTeachers(),
      errors,
      values,
      gradeLevels: GRADE_LEVELS,
      shsStrands: SHS_STRANDS,
      shsStrandValues: SHS_STRAND_VALUES.filter((strand) => strand !== 'ALL'),
      ROLES,
      clcs: await loadClcs(),
    });

  if (validation.any) return fail(400, validation);
  if (values.communityLearningCenter) {
    const clc = await CommunityLearningCenter.findOne({ _id: values.communityLearningCenter, active: true }).select('_id').lean();
    if (!clc) return fail(400, { map: { communityLearningCenter: 'Choose an active Community Learning Center.' }, list: ['Choose an active Community Learning Center.'], any: true });
  }

  try {
    const fields = {
      name: values.name,
      email: values.email,
      passwordHash: await User.hashPassword(req.body.password),
      role: values.role,
      gradeLevel: values.role === 'learner' ? Number(values.gradeLevel) : null,
      seniorHighStrand: values.role === 'learner' && Number(values.gradeLevel) >= 11 ? values.seniorHighStrand : '',
      active: values.active,
      assignedTeacher: values.role === 'learner' && values.assignedTeacher ? values.assignedTeacher : null,
      communityLearningCenter: values.communityLearningCenter || null,
      activationVerified: values.role === 'learner' ? false : null,
    };
    const created = values.role === 'learner'
      ? await createLearnerWithActivationCode(fields)
      : await User.create(fields);
    await audit(req, 'user.create', { targetType: 'User', target: created._id, detail: `${values.email} as ${values.role}` });
  } catch (err) {
    if (isDuplicateKey(err)) return fail(409, DUPLICATE_EMAIL);
    const mongooseErrors = fromMongooseError(err);
    if (mongooseErrors) return fail(400, mongooseErrors);
    throw err;
  }

  req.flash('success', `Account created for ${values.name}.`);
  return res.redirect('/users');
});

exports.editForm = asyncHandler(async (req, res) => {
  const target = await User.findById(req.params.id).lean();
  if (!target) throw notFound('That user account could not be found.');
  res.render('users/form', {
    title: `Edit ${target.name}`,
    isEdit: true,
    targetUser: target,
    teachers: await loadTeachers(),
    values: valuesFromUser(target),
    gradeLevels: GRADE_LEVELS,
    shsStrands: SHS_STRANDS,
    shsStrandValues: SHS_STRAND_VALUES.filter((strand) => strand !== 'ALL'),
    ROLES,
    clcs: await loadClcs(),
  });
});

exports.update = asyncHandler(async (req, res) => {
  const target = await User.findById(req.params.id).select('+passwordHash');
  if (!target) throw notFound('That user account could not be found.');

  const validation = errorsFrom(req);
  const values = valuesFromBody(req.body);
  const fail = async (status, errors) =>
    res.status(status).render('users/form', {
      title: `Edit ${target.name}`,
      isEdit: true,
      targetUser: { _id: target._id, name: target.name, email: target.email, role: target.role },
      teachers: await loadTeachers(),
      errors,
      values,
      gradeLevels: GRADE_LEVELS,
      shsStrands: SHS_STRANDS,
      shsStrandValues: SHS_STRAND_VALUES.filter((strand) => strand !== 'ALL'),
      ROLES,
      clcs: await loadClcs(),
    });

  if (validation.any) return fail(400, validation);

  if (values.communityLearningCenter) {
    const clc = await CommunityLearningCenter.findOne({ _id: values.communityLearningCenter, active: true }).select('_id').lean();
    if (!clc) return fail(400, { map: { communityLearningCenter: 'Choose an active Community Learning Center.' }, list: ['Choose an active Community Learning Center.'], any: true });
  }

  const safety = await adminSafetyErrors(req.user, target, { role: values.role, active: values.active });
  if (safety.length) return fail(400, simpleErrors(safety));

  const wasLearner = target.role === 'learner';
  const before = `role=${target.role} active=${target.active}`;
  target.name = values.name;
  target.email = values.email;
  target.role = values.role;
  target.gradeLevel = values.role === 'learner' ? Number(values.gradeLevel) : null;
  target.seniorHighStrand = values.role === 'learner' && Number(values.gradeLevel) >= 11
    ? values.seniorHighStrand
    : '';
  target.active = values.active;
  target.assignedTeacher = values.role === 'learner' && values.assignedTeacher ? values.assignedTeacher : null;
  target.communityLearningCenter = values.communityLearningCenter || null;
  if (values.role === 'learner') {
    if (
      !/^\d{6}$/.test(target.activationCode || '') &&
      target.activationVerified === false
    ) {
      target.activationCode = await generateActivationCode();
      target.activationCodeUsed = false;
    } else if (!wasLearner && !target.activationCode) {
      target.activationCode = await generateActivationCode();
      target.activationCodeUsed = false;
      target.activationVerified = false;
    } else if (!/^\d{6}$/.test(target.activationCode || '')) {
      target.activationCode = await generateActivationCode();
      target.activationCodeUsed = true;
      target.activationVerified = true;
    } else if (target.activationVerified === true) {
      target.activationCodeUsed = true;
    }
  }
  if (req.body.password) target.passwordHash = await User.hashPassword(req.body.password);

  try {
    await target.save();
  } catch (err) {
    if (isDuplicateKey(err)) return fail(409, DUPLICATE_EMAIL);
    const mongooseErrors = fromMongooseError(err);
    if (mongooseErrors) return fail(400, mongooseErrors);
    throw err;
  }

  await audit(req, 'user.update', {
    targetType: 'User',
    target: target._id,
    detail: `${before} -> role=${target.role} active=${target.active}${req.body.password ? '; password reset' : ''}`,
  });

  // A user who is no longer a teacher cannot keep learners assigned to them.
  if (target.role !== 'teacher') {
    await User.updateMany({ assignedTeacher: target._id }, { $set: { assignedTeacher: null } });
  }

  req.flash('success', `Account for ${target.name} updated.`);
  return res.redirect('/users');
});

exports.toggleActive = asyncHandler(async (req, res) => {
  const target = await User.findById(req.params.id);
  if (!target) throw notFound('That user account could not be found.');

  const nextActive = !target.active;
  const safety = await adminSafetyErrors(req.user, target, { active: nextActive });
  if (safety.length) {
    req.flash('error', safety.join(' '));
    return res.redirect('/users');
  }

  target.active = nextActive;
  await target.save();
  await audit(req, nextActive ? 'user.activate' : 'user.deactivate', { targetType: 'User', target: target._id });
  req.flash('success', `${target.name} has been ${nextActive ? 'activated' : 'deactivated'}.`);
  return res.redirect('/users');
});
