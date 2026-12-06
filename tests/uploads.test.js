'use strict';

/**
 * File uploads end to end: teacher materials, assignments, learner
 * submissions, grading, downloads and cleanup of files on disk.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const helpers = require('./helpers');

const PW = 'Passw0rd-test';
let app;
const w = {};

const onDisk = () => (fs.existsSync(helpers.uploadDir()) ? fs.readdirSync(helpers.uploadDir()).length : 0);
const models = () => ({
  User: require('../models/User'),
  Course: require('../models/Course'),
  Enrollment: require('../models/Enrollment'),
  Material: require('../models/Material'),
  Assignment: require('../models/Assignment'),
  Submission: require('../models/Submission'),
});

async function login(email) {
  const c = helpers.client(app);
  await c.login(email, PW);
  return c;
}

test.before(async () => {
  await helpers.startDb();
  app = helpers.buildApp();
  const { Course, Enrollment } = models();
  const admin = await helpers.createUser({ name: 'Ada Admin', email: 'admin@up.local', role: 'admin', password: PW });
  const tina = await helpers.createUser({ name: 'Tina Teacher', email: 'tina@up.local', role: 'teacher', password: PW });
  const tom = await helpers.createUser({ name: 'Tom Teacher', email: 'tom@up.local', role: 'teacher', password: PW });
  const leo = await helpers.createUser({ name: 'Leo Learner', email: 'leo@up.local', role: 'learner', password: PW, assignedTeacher: tina._id });
  const olive = await helpers.createUser({ name: 'Olive Other', email: 'olive@up.local', role: 'learner', password: PW, assignedTeacher: tom._id });
  const mia = await helpers.createUser({ name: 'Mia Unenrolled', email: 'mia@up.local', role: 'learner', password: PW, assignedTeacher: tina._id });
  const course = await Course.create({ title: 'Upload Course', description: 'x', gradeLevel: 7, subject: 'Mathematics', status: 'published', owner: tina._id });
  await Enrollment.create({ learner: leo._id, course: course._id });
  await Enrollment.create({ learner: olive._id, course: course._id });
  Object.assign(w, { admin, tina, tom, leo, olive, mia, course });
});
test.after(() => helpers.stopDb());

test('MATERIALS: teacher uploads files; validation and cleanup', async () => {
  const { Material } = models();
  const tina = await login('tina@up.local');
  const url = `/courses/${w.course._id}/materials`;

  // The token is mandatory, even for multipart forms.
  const noToken = await tina.agent.post(url).field('title', 'Week 1').attach('files', Buffer.from('x'), 'a.txt');
  assert.equal(noToken.status, 403);
  assert.equal(onDisk(), 0);

  // Page shows the multipart form.
  assert.match((await tina.get(`${url}/new`)).text, /enctype="multipart\/form-data"/);

  // Disallowed type: nothing stored.
  let res = await tina.upload(url, { title: 'Bad', status: 'published' }, [{ name: 'evil.html', content: '<script>1</script>' }]);
  assert.equal(res.status, 400);
  assert.match(res.text, /not an allowed file type/);
  assert.equal(onDisk(), 0);
  assert.equal(await Material.countDocuments({}), 0);

  // No file and no link.
  res = await tina.upload(url, { title: 'Empty', status: 'published' });
  assert.equal(res.status, 400);
  assert.match(res.text, /Attach at least one file or add a link/);

  // Too many files.
  res = await tina.upload(url, { title: 'Many', status: 'published' }, Array.from({ length: 6 }, (_, i) => ({ name: `f${i}.txt`, content: 'x' })));
  assert.equal(res.status, 400);
  assert.match(res.text, /at most 5 files/);
  assert.equal(onDisk(), 0);

  // Too large (limit lowered to 1 MB for this check).
  process.env.MAX_UPLOAD_MB = '1';
  try {
    res = await tina.upload(url, { title: 'Big', status: 'published' }, [{ name: 'big.txt', content: 'a'.repeat(1.2 * 1024 * 1024) }]);
  } finally {
    delete process.env.MAX_UPLOAD_MB;
  }
  assert.equal(res.status, 400);
  assert.match(res.text, /1 MB or smaller/);
  assert.equal(onDisk(), 0);

  // Valid upload: two files.
  res = await tina.upload(url, { title: 'Week 1 notes', description: 'Read before class', status: 'published' }, [
    { name: 'notes.txt', content: 'hello notes' },
    { name: '../../sneaky name.csv', content: 'a,b\n1,2' },
  ]);
  assert.equal(res.status, 302, res.text);
  assert.equal(onDisk(), 2);
  const material = await Material.findOne({ title: 'Week 1 notes' });
  assert.equal(material.files.length, 2);
  assert.equal(material.files[0].originalName, 'notes.txt');
  assert.equal(material.files[1].originalName, 'sneaky name.csv'); // path stripped
  for (const file of material.files) assert.match(file.storedName, /^[a-f0-9]{32}\.(txt|csv)$/);
  w.material = material;

  // A hidden (draft) material and a link-only material.
  await tina.upload(url, { title: 'Secret draft', status: 'draft' }, [{ name: 'draft.txt', content: 'draft body' }]);
  w.draft = await Material.findOne({ title: 'Secret draft' });
  res = await tina.upload(url, { title: 'Link only', status: 'published', resourceUrl: 'https://example.org/x' });
  assert.equal(res.status, 302);
  res = await tina.upload(url, { title: 'Bad link', status: 'published', resourceUrl: 'javascript:alert(1)' }, [{ name: 'a.txt', content: 'x' }]);
  assert.equal(res.status, 400);

  // Learners and other teachers cannot add materials.
  const leo = await login('leo@up.local');
  assert.equal((await leo.upload(url, { title: 'Nope', status: 'published' }, [{ name: 'a.txt', content: 'x' }])).status, 403);
  const tom = await login('tom@up.local');
  assert.equal((await tom.upload(url, { title: 'Nope', status: 'published' }, [{ name: 'a.txt', content: 'x' }])).status, 403);
  assert.equal(await Material.countDocuments({ title: 'Nope' }), 0);
});

test('DOWNLOADS: only enrolled learners and course staff, as attachments', async () => {
  const [f1] = w.material.files;
  const path = `/files/materials/${w.material._id}/${f1._id}`;

  const leo = await login('leo@up.local');
  const res = await leo.get(path);
  assert.equal(res.status, 200);
  assert.match(res.headers['content-disposition'], /^attachment; filename="notes\.txt"/);
  assert.equal(res.headers['x-content-type-options'], 'nosniff');
  assert.equal(res.text, 'hello notes');

  // Course page lists the material for the enrolled learner but hides drafts.
  const page = (await leo.get(`/courses/${w.course._id}`)).text;
  assert.match(page, /Week 1 notes/);
  assert.match(page, /notes\.txt/);
  assert.doesNotMatch(page, /Secret draft/);
  assert.equal((await leo.get(`/files/materials/${w.draft._id}/${w.draft.files[0]._id}`)).status, 404);

  // Not enrolled: bounced to the course page.
  const mia = await login('mia@up.local');
  const bounced = await mia.get(path);
  assert.equal(bounced.status, 302);
  assert.equal(bounced.headers.location, `/courses/${w.course._id}`);
  assert.doesNotMatch((await mia.get(`/courses/${w.course._id}`)).text, /Week 1 notes/);

  // Staff: owner and admin yes, other teacher no; anonymous goes to login.
  assert.equal((await (await login('tina@up.local')).get(path)).status, 200);
  assert.equal((await (await login('admin@up.local')).get(path)).status, 200);
  assert.equal((await (await login('tom@up.local')).get(path)).status, 403);
  const anon = await helpers.client(app).get(path);
  assert.equal(anon.status, 302);
  assert.equal(anon.headers.location, '/login');
  // Bad ids are a clean 404.
  assert.equal((await leo.get('/files/materials/nope/nope')).status, 404);

  // Teacher can hide a material again; learners then lose access.
  const tina = await login('tina@up.local');
  await tina.post(`/materials/${w.material._id}/toggle`, {}, '/dashboard');
  assert.equal((await leo.get(path)).status, 404);
  await tina.post(`/materials/${w.material._id}/toggle`, {}, '/dashboard');
  assert.equal((await leo.get(path)).status, 200);
});

test('ASSIGNMENTS: create, validate, edit files, visibility', async () => {
  const { Assignment } = models();
  const tina = await login('tina@up.local');
  const url = `/courses/${w.course._id}/assignments`;
  const base = { title: 'Essay one', instructions: 'Write 500 words.', maxPoints: '50', status: 'published', dueDate: '2020-01-01T10:00' };

  let res = await tina.upload(url, { ...base, dueDate: 'tomorrow' });
  assert.equal(res.status, 400);
  assert.match(res.text, /valid due date/);
  res = await tina.upload(url, { ...base, maxPoints: '5000' });
  assert.equal(res.status, 400);
  assert.match(res.text, /Points must be a whole number from 1 to 1000/);

  const before = onDisk();
  res = await tina.upload(url, base, [{ name: 'brief.txt', content: 'the brief' }]);
  assert.equal(res.status, 302, res.text);
  assert.equal(onDisk(), before + 1);
  const assignment = await Assignment.findOne({ title: 'Essay one' });
  assert.equal(assignment.maxPoints, 50);
  assert.equal(assignment.files.length, 1);
  w.assignment = assignment;

  // Edit: remove the brief and add a new file; the old file leaves the disk.
  const oldStored = assignment.files[0].storedName;
  res = await tina.upload(`/assignments/${assignment._id}`, { ...base, removeFile: String(assignment.files[0]._id) }, [{ name: 'rubric.txt', content: 'rubric' }], `/assignments/${assignment._id}/edit`);
  assert.equal(res.status, 302, res.text);
  const updated = await Assignment.findById(assignment._id);
  assert.deepEqual(updated.files.map((f) => f.originalName), ['rubric.txt']);
  assert.equal(fs.existsSync(`${helpers.uploadDir()}/${oldStored}`), false);
  assert.equal(onDisk(), before + 1);
  w.assignment = updated;

  // A draft assignment is invisible to learners.
  await tina.upload(url, { ...base, title: 'Hidden draft', status: 'draft' });
  const draft = await Assignment.findOne({ title: 'Hidden draft' });
  const leo = await login('leo@up.local');
  assert.equal((await leo.get(`/assignments/${draft._id}`)).status, 404);
  assert.doesNotMatch((await leo.get(`/courses/${w.course._id}`)).text, /Hidden draft/);
  assert.equal((await leo.upload(`/assignments/${draft._id}/submit`, {}, [{ name: 'a.txt', content: 'x' }])).status, 404);
  assert.equal(await models().Submission.countDocuments({ assignment: draft._id }), 0);

  // Learner view and to-do list.
  const show = (await leo.get(`/assignments/${assignment._id}`)).text;
  assert.match(show, /Write 500 words/);
  assert.match(show, /rubric\.txt/);
  assert.match(show, /overdue/);
  assert.match((await leo.get('/dashboard')).text, /Essay one/);
  // Staff-only pages are closed to learners.
  assert.equal((await leo.get(`/assignments/${assignment._id}/edit`)).status, 403);
});

test('SUBMISSIONS: hand in, resubmit, validation, access', async () => {
  const { Submission } = models();
  const leo = await login('leo@up.local');
  const submit = `/assignments/${w.assignment._id}/submit`;

  // Nothing to submit.
  let res = await leo.upload(submit, {}, []);
  assert.equal(res.status, 302);
  assert.match((await leo.get(`/assignments/${w.assignment._id}`)).text, /Attach at least one file or write a comment/);
  assert.equal(await Submission.countDocuments({ learner: w.leo._id }), 0);

  // A disallowed type is rejected and nothing is stored.
  const before = onDisk();
  res = await leo.upload(submit, { comment: 'x' }, [{ name: 'run.exe', content: 'MZ' }]);
  assert.equal(res.status, 302);
  assert.match((await leo.get(`/assignments/${w.assignment._id}`)).text, /not an allowed file type/);
  assert.equal(onDisk(), before);

  // First submission: two files, after the due date, so it is late.
  res = await leo.upload(submit, { comment: 'My essay' }, [
    { name: 'essay.txt', content: 'essay v1' },
    { name: 'sources.csv', content: 'a,b' },
  ]);
  assert.equal(res.status, 302, res.text);
  assert.equal(onDisk(), before + 2);
  let sub = await Submission.findOne({ learner: w.leo._id });
  assert.equal(sub.late, true);
  assert.equal(sub.files.length, 2);
  w.leoSub = sub;
  assert.match((await leo.get(`/assignments/${w.assignment._id}`)).text, /essay\.txt/);
  assert.doesNotMatch((await leo.get('/dashboard')).text, /Essay one/); // no longer "to do"

  // Resubmitting with new files replaces the old ones (old files leave the disk).
  const oldNames = sub.files.map((f) => f.storedName);
  res = await leo.upload(submit, { comment: 'Second try' }, [{ name: 'essay-v2.txt', content: 'essay v2' }]);
  assert.equal(res.status, 302);
  sub = await Submission.findOne({ learner: w.leo._id });
  assert.deepEqual(sub.files.map((f) => f.originalName), ['essay-v2.txt']);
  assert.equal(await Submission.countDocuments({ learner: w.leo._id }), 1);
  for (const name of oldNames) assert.equal(fs.existsSync(`${helpers.uploadDir()}/${name}`), false);
  assert.equal(onDisk(), before + 1);
  // Comment-only resubmission keeps the files.
  await leo.upload(submit, { comment: 'Just a note' }, []);
  sub = await Submission.findOne({ learner: w.leo._id });
  assert.equal(sub.files.length, 1);
  assert.equal(sub.comment, 'Just a note');
  w.leoSub = sub;

  // Olive (assigned to the other teacher) also submits.
  const olive = await login('olive@up.local');
  res = await olive.upload(submit, { comment: 'Olive here' }, [{ name: 'olive.txt', content: 'olive work' }]);
  assert.equal(res.status, 302);
  w.oliveSub = await Submission.findOne({ learner: w.olive._id });

  // Not enrolled and staff cannot submit.
  const mia = await login('mia@up.local');
  res = await mia.upload(submit, { comment: 'hi' }, [{ name: 'm.txt', content: 'm' }]);
  assert.equal(res.status, 302);
  assert.equal(await Submission.countDocuments({ learner: w.mia._id }), 0);
  const tina = await login('tina@up.local');
  assert.equal((await tina.upload(submit, { comment: 'hi' }, [{ name: 'm.txt', content: 'm' }])).status, 403);
});

test('GRADING: teachers see assigned learners only; grades reach the learner', async () => {
  const { Submission } = models();
  const tina = await login('tina@up.local');

  // Table lists Leo (assigned) and counts Olive as hidden.
  const table = (await tina.get(`/assignments/${w.assignment._id}`)).text;
  assert.match(table, /Leo Learner/);
  assert.doesNotMatch(table, /Olive Other/);
  assert.match(table, /1 other learner enrolled/);
  assert.match(table, /needs grading/);
  assert.match((await tina.get('/dashboard')).text, /Waiting for grading/);

  // Review and download access.
  assert.equal((await tina.get(`/submissions/${w.leoSub._id}`)).status, 200);
  assert.equal((await tina.get(`/submissions/${w.oliveSub._id}`)).status, 403);
  const leoFile = `/files/submissions/${w.leoSub._id}/${w.leoSub.files[0]._id}`;
  const oliveFile = `/files/submissions/${w.oliveSub._id}/${w.oliveSub.files[0]._id}`;
  assert.equal((await tina.get(leoFile)).status, 200);
  assert.equal((await tina.get(oliveFile)).status, 403);
  const admin = await login('admin@up.local');
  assert.equal((await admin.get(`/submissions/${w.oliveSub._id}`)).status, 200);
  assert.equal((await admin.get(oliveFile)).status, 200);
  assert.match((await admin.get(`/assignments/${w.assignment._id}`)).text, /Olive Other/);
  const tom = await login('tom@up.local');
  assert.equal((await tom.get(`/submissions/${w.oliveSub._id}`)).status, 200); // assigned adviser may review across subjects

  // Learners: own files only, and no review page.
  const leo = await login('leo@up.local');
  const olive = await login('olive@up.local');
  const ownFile = await leo.get(leoFile);
  assert.equal(ownFile.status, 200);
  assert.equal(ownFile.text, 'essay v2');
  assert.equal((await leo.get(oliveFile)).status, 403);
  assert.equal((await olive.get(leoFile)).status, 403);
  assert.equal((await leo.get(`/submissions/${w.leoSub._id}`)).status, 403);
  assert.equal((await leo.post(`/submissions/${w.leoSub._id}/grade`, { grade: '50' }, '/dashboard')).status, 403);

  // Invalid grades are rejected with a message.
  let res = await tina.post(`/submissions/${w.leoSub._id}/grade`, { grade: '80', feedback: 'x' }, '/dashboard');
  assert.equal(res.status, 400);
  assert.match(res.text, /between 0 and 50/);
  res = await tina.post(`/submissions/${w.leoSub._id}/grade`, { grade: 'abc' }, '/dashboard');
  assert.equal(res.status, 400);
  assert.equal((await Submission.findById(w.leoSub._id)).gradedAt, null);

  // A valid grade with feedback.
  res = await tina.post(`/submissions/${w.leoSub._id}/grade`, { grade: '45.5', feedback: 'Well argued.' }, '/dashboard');
  assert.equal(res.status, 302, res.text);
  const graded = await Submission.findById(w.leoSub._id);
  assert.equal(graded.grade, 45.5);
  assert.equal(String(graded.gradedBy), String(w.tina._id));
  const learnerView = (await leo.get(`/assignments/${w.assignment._id}`)).text;
  assert.match(learnerView, /45\.5/);
  assert.match(learnerView, /Well argued\./);
  assert.match((await leo.get(`/courses/${w.course._id}`)).text, /45\.5\/50/);

  // Graded work is locked until the teacher returns it.
  const filesBefore = onDisk();
  await leo.upload(`/assignments/${w.assignment._id}/submit`, { comment: 'late edit' }, [{ name: 'again.txt', content: 'again' }]);
  assert.equal(onDisk(), filesBefore);
  assert.equal((await Submission.findById(w.leoSub._id)).comment, 'Just a note');
  res = await tina.post(`/submissions/${w.leoSub._id}/reopen`, {}, '/dashboard');
  assert.equal(res.status, 302);
  assert.equal((await Submission.findById(w.leoSub._id)).grade, null);
  res = await leo.upload(`/assignments/${w.assignment._id}/submit`, { comment: 'revised' }, [{ name: 'again.txt', content: 'again' }]);
  assert.equal(res.status, 302);
  assert.equal((await Submission.findById(w.leoSub._id)).comment, 'revised');
});

test('CLEANUP: deleting an assignment or a course removes files from disk', async () => {
  const { Assignment, Material, Submission, Course } = models();
  const tina = await login('tina@up.local');

  const withSubs = await Submission.countDocuments({ assignment: w.assignment._id });
  assert.ok(withSubs >= 2);
  // Other teachers cannot delete it.
  const tom = await login('tom@up.local');
  assert.equal((await tom.post(`/assignments/${w.assignment._id}/delete`, {}, '/dashboard')).status, 403);
  assert.ok(await Assignment.exists({ _id: w.assignment._id }));

  const before = onDisk();
  const res = await tina.post(`/assignments/${w.assignment._id}/delete`, {}, '/dashboard');
  assert.equal(res.status, 302);
  assert.equal(await Submission.countDocuments({ assignment: w.assignment._id }), 0);
  assert.ok(onDisk() < before);

  // Deleting one material removes just its files.
  const mat = await Material.findOne({ title: 'Secret draft' });
  const stored = mat.files[0].storedName;
  await tina.post(`/materials/${mat._id}/delete`, {}, '/dashboard');
  assert.equal(fs.existsSync(`${helpers.uploadDir()}/${stored}`), false);

  // Deleting the course removes everything that is left.
  const admin = await login('admin@up.local');
  await admin.post(`/courses/${w.course._id}/delete`, {}, '/dashboard');
  assert.equal(await Course.countDocuments({ _id: w.course._id }), 0);
  assert.equal(await Material.countDocuments({}), 0);
  assert.equal(onDisk(), 0);
});
