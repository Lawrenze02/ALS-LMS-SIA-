'use strict';

const CommunityLearningCenter = require('../models/CommunityLearningCenter');
const User = require('../models/User');
const Course = require('../models/Course');
const asyncHandler = require('../utils/asyncHandler');
const { notFound } = require('../utils/httpError');
const { str, errorsFrom, fromMongooseError, isDuplicateKey } = require('../utils/validation');

function valuesFromBody(body) {
  return {
    name: str(body.name, 120).trim(),
    code: str(body.code, 30).trim().toUpperCase(),
    division: str(body.division, 120).trim(),
    address: str(body.address, 300).trim(),
    active: body.active === 'true',
  };
}

exports.index = asyncHandler(async (req, res) => {
  const clcs = await CommunityLearningCenter.find({}).sort({ name: 1 }).lean();
  res.render('clcs/index', { title: 'Community Learning Centers', clcs });
});

exports.newForm = asyncHandler(async (req, res) => {
  res.render('clcs/form', {
    title: 'New Community Learning Center',
    isEdit: false,
    clc: null,
    values: { name: '', code: '', division: '', address: '', active: true },
  });
});

exports.create = asyncHandler(async (req, res) => {
  const validation = errorsFrom(req);
  const values = valuesFromBody(req.body);
  const fail = (status, errors) =>
    res.status(status).render('clcs/form', {
      title: 'New Community Learning Center',
      isEdit: false,
      clc: null,
      values,
      errors,
    });
  if (validation.any) return fail(400, validation);

  try {
    await CommunityLearningCenter.create(values);
  } catch (err) {
    if (isDuplicateKey(err)) return fail(409, { map: { code: 'This CLC code is already used.' }, list: ['This CLC code is already used.'], any: true });
    const mongooseErrors = fromMongooseError(err);
    if (mongooseErrors) return fail(400, mongooseErrors);
    throw err;
  }
  req.flash('success', `Community Learning Center "${values.name}" created.`);
  return res.redirect('/clcs');
});

exports.editForm = asyncHandler(async (req, res) => {
  const clc = await CommunityLearningCenter.findById(req.params.id).lean();
  if (!clc) throw notFound('That Community Learning Center could not be found.');
  res.render('clcs/form', {
    title: `Edit ${clc.name}`,
    isEdit: true,
    clc,
    values: {
      name: clc.name,
      code: clc.code,
      division: clc.division,
      address: clc.address,
      active: clc.active,
    },
  });
});

exports.update = asyncHandler(async (req, res) => {
  const clc = await CommunityLearningCenter.findById(req.params.id);
  if (!clc) throw notFound('That Community Learning Center could not be found.');
  const validation = errorsFrom(req);
  const values = valuesFromBody(req.body);
  const fail = (status, errors) =>
    res.status(status).render('clcs/form', {
      title: `Edit ${clc.name}`,
      isEdit: true,
      clc,
      values,
      errors,
    });
  if (validation.any) return fail(400, validation);

  clc.name = values.name;
  clc.code = values.code;
  clc.division = values.division;
  clc.address = values.address;
  clc.active = values.active;
  try {
    await clc.save();
  } catch (err) {
    if (isDuplicateKey(err)) return fail(409, { map: { code: 'This CLC code is already used.' }, list: ['This CLC code is already used.'], any: true });
    const mongooseErrors = fromMongooseError(err);
    if (mongooseErrors) return fail(400, mongooseErrors);
    throw err;
  }
  req.flash('success', `Community Learning Center "${clc.name}" updated.`);
  return res.redirect('/clcs');
});

exports.destroy = asyncHandler(async (req, res) => {
  const clc = await CommunityLearningCenter.findById(req.params.id);
  if (!clc) throw notFound('That Community Learning Center could not be found.');
  const [userCount, courseCount] = await Promise.all([
    User.countDocuments({ communityLearningCenter: clc._id }),
    Course.countDocuments({ communityLearningCenter: clc._id }),
  ]);
  if (userCount || courseCount) {
    req.flash('error', 'Cannot delete this CLC while users or courses are assigned to it.');
    return res.redirect('/clcs');
  }
  await clc.deleteOne();
  req.flash('success', `Community Learning Center "${clc.name}" deleted.`);
  return res.redirect('/clcs');
});
