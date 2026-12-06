'use strict';

const mongoose = require('mongoose');
const User = require('../models/User');
const Course = require('../models/Course');
const CommunityLearningCenter = require('../models/CommunityLearningCenter');
const { ROLES } = require('../models/User');
const {
  GRADE_LEVELS,
  SHS_STRANDS,
  SHS_STRAND_VALUES,
  TEACHING_LEVELS,
  teachingLevelForGrade,
} = require('../utils/subjects');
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
  return User.find({
    role: 'teacher',
    active: true,
    teachingLevel: { $in: Object.keys(TEACHING_LEVELS) },
  }).select('name email teachingLevel').sort({ name: 1 }).lean();
}

async function loadClcs() {
  return CommunityLearningCenter.find({ active: true }).select('name code').sort({ name: 1 }).lean();
}

function valuesFromBody(body) {
  return {
    name: str(body.name, 100).trim(),
    email: str(body.email, 254).trim().toLowerCase(),
    role: ROLES.includes(body.role) ? body.role : 'learner',
    teachingLevel: Object.prototype.hasOwnProperty.call(TEACHING_LEVELS, body.teachingLevel) ? body.teachingLevel : '',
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
    teachingLevel: user.teachingLevel || '',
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
  const newTeachingLevel = change.teachingLevel === undefined ? target.teachingLevel : change.teachingLevel;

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
  if (target.role === 'teacher' && newRole === 'teacher' && newTeachingLevel !== target.teachingLevel) {
    const conflictingGrades = GRADE_LEVELS.filter((grade) => teachingLevelForGrade(grade) !== newTeachingLevel);
    const [learners, courses] = await Promise.all([
      User.countDocuments({ role: 'learner', assignedTeacher: target._id, gradeLevel: { $in: conflictingGrades } }),
      Course.countDocuments({ owner: target._id, gradeLevel: { $in: conflictingGrades } }),
    ]);
    if (learners || courses) {
      errors.push(`Reassign ${learners} learner(s) and ${courses} course(s) outside this teaching level before changing it.`);
    }
  }
  return errors;
}

exports.index = asyncHandler(async (req, res) => {
  const filter = {};
  const role = typeof req.query.role === 'string' && ROLES.includes(req.query.role) ? req.query.role : '';
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 100) : '';
  const teacherFilter = typeof req.query.teacher === 'string' ? req.query.teacher : '';
  if (role) filter.role = role;
  if (teacherFilter === 'unassigned') {
    filter.role = 'learner';
    filter.assignedTeacher = null;
  } else if (mongoose.isValidObjectId(teacherFilter)) {
    filter.role = 'learner';
    filter.assignedTeacher = teacherFilter;
  }
  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: pattern }, { email: pattern }];
  }

  const users = await User.find(filter)
    .populate('assignedTeacher', 'name')
    .sort({ role: 1, name: 1 })
    .limit(500)
    .lean();

  const teachers = await User.find({ role: 'teacher' }).select('name').sort({ name: 1 }).lean();
  res.render('users/index', { title: 'Users', users, filters: { role, q, teacher: teacherFilter }, teachers, ROLES });
});

exports.assignUnassigned = asyncHandler(async (req, res) => {
  const [learners, teachers] = await Promise.all([
    User.find({ role: 'learner', assignedTeacher: null })
      .select('_id gradeLevel')
      .sort({ gradeLevel: 1, name: 1 })
      .lean(),
    User.find({
      role: 'teacher',
      active: true,
      teachingLevel: { $in: Object.keys(TEACHING_LEVELS) },
    })
      .select('_id name teachingLevel')
      .sort({ name: 1, _id: 1 })
      .lean(),
  ]);

  const teachersByLevel = new Map();
  for (const teacher of teachers) {
    const levelTeachers = teachersByLevel.get(teacher.teachingLevel) || [];
    levelTeachers.push(teacher);
    teachersByLevel.set(teacher.teachingLevel, levelTeachers);
  }

  const workloads = new Map();
  await Promise.all(teachers.map(async (teacher) => {
    const count = await User.countDocuments({ role: 'learner', assignedTeacher: teacher._id });
    workloads.set(String(teacher._id), count);
  }));

  const assignments = new Map();
  for (const learner of learners) {
    const level = teachingLevelForGrade(learner.gradeLevel);
    const candidates = teachersByLevel.get(level) || [];
    if (!candidates.length) continue;

    const adviser = candidates.reduce((leastLoaded, candidate) =>
      workloads.get(String(candidate._id)) < workloads.get(String(leastLoaded._id))
        ? candidate
        : leastLoaded
    );
    const key = String(adviser._id);
    const assignedLearners = assignments.get(key) || [];
    assignedLearners.push(learner._id);
    assignments.set(key, assignedLearners);
    workloads.set(key, workloads.get(key) + 1);
  }

  let assignedCount = 0;
  await Promise.all([...assignments.entries()].map(async ([teacherId, learnerIds]) => {
    const teacher = teachers.find((candidate) => String(candidate._id) === teacherId);
    const gradeLevels = GRADE_LEVELS.filter((grade) => teachingLevelForGrade(grade) === teacher.teachingLevel);
    const result = await User.updateMany(
      { _id: { $in: learnerIds }, role: 'learner', assignedTeacher: null, gradeLevel: { $in: gradeLevels } },
      { $set: { assignedTeacher: teacher._id } }
    );
    assignedCount += result.modifiedCount;
  }));

  if (assignedCount) {
    await audit(req, 'user.assign_unassigned_advisers', {
      targetType: 'User',
      detail: `Assigned advisers to ${assignedCount} previously unassigned learner(s).`,
    });
    req.flash('success', `Assigned advisers to ${assignedCount} learner(s), matching each learner to an active teacher for their school level.`);
  }

  const remainingCount = learners.length - assignedCount;
  if (remainingCount) {
    req.flash('error', `${remainingCount} learner(s) remain unassigned because no eligible active teacher was available or their record changed. Review the unassigned learner list.`);
  } else if (!assignedCount) {
    req.flash('success', 'No unassigned learners were found.');
  }

  return res.redirect('/users?teacher=unassigned');
});

exports.newForm = asyncHandler(async (req, res) => {
  res.render('users/form', {
    title: 'New user',
    isEdit: false,
    targetUser: null,
    teachers: await loadTeachers(),
    values: { name: '', email: '', role: 'learner', active: true, assignedTeacher: '', gradeLevel: '', seniorHighStrand: '', teachingLevel: '', communityLearningCenter: '', activationVerified: true },
    gradeLevels: GRADE_LEVELS,
    teachingLevels: TEACHING_LEVELS,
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
      teachingLevels: TEACHING_LEVELS,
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
      teachingLevel: values.role === 'teacher' ? values.teachingLevel : '',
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
    teachingLevels: TEACHING_LEVELS,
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
      teachingLevels: TEACHING_LEVELS,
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

  const safety = await adminSafetyErrors(req.user, target, {
    role: values.role,
    active: values.active,
    teachingLevel: values.teachingLevel,
  });
  if (safety.length) return fail(400, simpleErrors(safety));

  const wasLearner = target.role === 'learner';
  const before = `role=${target.role} active=${target.active}`;
  target.name = values.name;
  target.email = values.email;
  target.role = values.role;
  target.teachingLevel = values.role === 'teacher' ? values.teachingLevel : '';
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
