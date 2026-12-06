'use strict';

const Course = require('../models/Course');
const Material = require('../models/Material');
const asyncHandler = require('../utils/asyncHandler');
const { notFound } = require('../utils/httpError');
const { errorsFrom, simpleErrors, fromMongooseError, withUploadError, str } = require('../utils/validation');
const { courseAccess } = require('../services/accessService');
const { ensureEnrolled } = require('../services/enrollmentService');
const { loadManagedCourse } = require('../services/courseLoader');
const { toFileRecords, removeFiles, sendFile } = require('../services/fileStorage');

function valuesFrom(body) {
  return {
    title: str(body.title, 150),
    description: str(body.description, 1000),
    resourceUrl: str(body.resourceUrl, 500),
    status: str(body.status, 20) || 'published',
  };
}

function renderForm(res, status, { course, values, errors }) {
  return res.status(status).render('materials/form', {
    title: 'Add material',
    course,
    values,
    errors: errors || { map: {}, list: [], any: false },
  });
}

exports.newForm = asyncHandler(async (req, res) => {
  const course = await loadManagedCourse(req, req.params.courseId);
  renderForm(res, 200, { course, values: { title: '', description: '', resourceUrl: '', status: 'published' } });
});

exports.create = asyncHandler(async (req, res) => {
  const records = toFileRecords(req.files);
  let saved = false;
  try {
    const course = await loadManagedCourse(req, req.params.courseId);
    const values = valuesFrom(req.body);
    let errors = withUploadError(errorsFrom(req), req.uploadError);
    if (!errors.any && records.length === 0 && !values.resourceUrl.trim()) {
      errors = simpleErrors('Attach at least one file or add a link.', { files: 'Attach at least one file or add a link.' });
    }
    if (errors.any) return renderForm(res, 400, { course, values, errors });

    try {
      await Material.create({
        course: course._id,
        author: req.user._id,
        title: values.title,
        description: values.description,
        resourceUrl: values.resourceUrl,
        status: values.status,
        files: records,
      });
    } catch (err) {
      const mongooseErrors = fromMongooseError(err);
      if (mongooseErrors) return renderForm(res, 400, { course, values, errors: mongooseErrors });
      throw err;
    }
    saved = true;
    req.flash('success', 'Material added.');
    return res.redirect(`/courses/${course._id}#materials`);
  } finally {
    // Nothing is kept on disk unless a record that points to it was saved.
    if (!saved) await removeFiles(records);
  }
});

async function loadMaterial(req) {
  const material = await Material.findById(req.params.id);
  if (!material) throw notFound('That material could not be found.');
  const course = await loadManagedCourse(req, material.course);
  return { material, course };
}

exports.toggle = asyncHandler(async (req, res) => {
  const { material, course } = await loadMaterial(req);
  material.status = material.status === 'published' ? 'draft' : 'published';
  await material.save();
  req.flash('success', material.status === 'published' ? 'Material published.' : 'Material hidden from learners.');
  res.redirect(`/courses/${course._id}#materials`);
});

exports.destroy = asyncHandler(async (req, res) => {
  const { material, course } = await loadMaterial(req);
  await material.deleteOne();
  await removeFiles(material.files);
  req.flash('success', 'Material deleted.');
  res.redirect(`/courses/${course._id}#materials`);
});

exports.download = asyncHandler(async (req, res, next) => {
  const material = await Material.findById(req.params.id);
  if (!material) throw notFound('That file could not be found.');
  const course = await Course.findById(material.course);
  if (!course) throw notFound('That file could not be found.');

  const access = courseAccess(req.user, course);
  if (access === 'view') {
    if (material.status !== 'published') throw notFound('That file could not be found.');
    if (!(await ensureEnrolled(req, res, course))) return undefined;
  }
  const file = material.files.id(req.params.fileId);
  if (!file) throw notFound('That file could not be found.');
  return sendFile(res, next, file);
});
