'use strict';

/**
 * End-to-end demonstration flows against the real app and a real MongoDB:
 *   1. Administrator: manage accounts, assign learners, oversee content
 *   2. Teacher: build a course (lesson + quiz), publish, review assigned learners
 *   3. Learner: register, read lessons, complete them, take a quiz, see progress
 *   4. Permission boundaries between the roles
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const helpers = require('./helpers');

const PW = 'Passw0rd-test';
let app;
const ids = {};

test.before(async () => {
  await helpers.startDb();
  app = helpers.buildApp();
});
test.after(() => helpers.stopDb());

const models = () => ({
  User: require('../models/User'),
  Course: require('../models/Course'),
  Lesson: require('../models/Lesson'),
  Quiz: require('../models/Quiz'),
  Progress: require('../models/Progress'),
  QuizAttempt: require('../models/QuizAttempt'),
  Enrollment: require('../models/Enrollment'),
  Assignment: require('../models/Assignment'),
  Submission: require('../models/Submission'),
  Announcement: require('../models/Announcement'),
});

test('passwords are stored as bcrypt hashes', async () => {
  const { User } = models();
  const admin = await helpers.createUser({ name: 'Ada Admin', email: 'admin@test.local', role: 'admin', password: PW });
  const raw = await User.findById(admin._id).select('+passwordHash').lean();
  assert.notEqual(raw.passwordHash, PW);
  assert.match(raw.passwordHash, /^\$2[aby]\$/);
});

test('anonymous users are sent to login; wrong password is rejected', async () => {
  const anon = helpers.client(app);
  const root = await anon.get('/');
  assert.equal(root.status, 302);
  assert.equal(root.headers.location, '/login');
  const res = await anon.get('/dashboard');
  assert.equal(res.status, 302);
  assert.equal(res.headers.location, '/login');

  const bad = await anon.post('/login', { email: 'admin@test.local', password: 'wrong-pass1' });
  assert.equal(bad.status, 401);
  assert.match(bad.text, /Invalid email or password/);
  assert.doesNotMatch(bad.text, /at .*\.js:\d+/); // no stack traces
});

test('POST without a CSRF token is rejected', async () => {
  const anon = helpers.client(app);
  const res = await anon.agent.post('/login').type('form').send({ email: 'admin@test.local', password: PW });
  assert.equal(res.status, 403);
});

test('ADMIN flow: creates teacher and learner accounts, assigns learner, deactivates', async () => {
  const admin = helpers.client(app);
  await admin.login('admin@test.local', PW);
  assert.match((await admin.get('/dashboard')).text, /Administrators/);

  let res = await admin.post('/users', { name: 'Tina Teacher', email: 'tina@test.local', password: PW, role: 'teacher', teachingLevel: 'junior-high', active: 'true' }, '/users/new');
  assert.equal(res.status, 302, res.text);
  const { User } = models();
  const teacher = await User.findOne({ email: 'tina@test.local' });
  ids.teacher = String(teacher._id);

  res = await admin.post('/users', {
    name: 'Senior Teacher',
    email: 'senior-teacher@test.local',
    password: PW,
    role: 'teacher',
    teachingLevel: 'senior-high',
    active: 'true',
  }, '/users/new');
  assert.equal(res.status, 302, res.text);
  const seniorTeacher = await User.findOne({ email: 'senior-teacher@test.local' });
  ids.seniorTeacher = String(seniorTeacher._id);

  res = await admin.post('/users', {
    name: 'Wrong Level Learner',
    email: 'wrong-level@test.local',
    password: PW,
    role: 'learner',
    gradeLevel: '7',
    assignedTeacher: ids.seniorTeacher,
    active: 'true',
  }, '/users/new');
  assert.equal(res.status, 400);
  assert.match(res.text, /school level/i);

  res = await admin.post('/users', {
    name: 'Senior Learner',
    email: 'senior-assigned@test.local',
    password: PW,
    role: 'learner',
    gradeLevel: '11',
    seniorHighStrand: 'STEM',
    assignedTeacher: ids.seniorTeacher,
    active: 'true',
  }, '/users/new');
  assert.equal(res.status, 302, res.text);
  const seniorLearner = await User.findOne({ email: 'senior-assigned@test.local' });
  ids.seniorLearner = String(seniorLearner._id);

  res = await admin.post(`/users/${ids.seniorTeacher}`, {
    name: 'Senior Teacher',
    email: 'senior-teacher@test.local',
    role: 'teacher',
    teachingLevel: 'junior-high',
    active: 'true',
  }, `/users/${ids.seniorTeacher}/edit`);
  assert.equal(res.status, 400);
  assert.match(res.text, /Reassign 1 learner/);

  res = await admin.post('/users', { name: 'Leo Learner', email: 'leo@test.local', password: PW, role: 'learner', gradeLevel: '7', assignedTeacher: ids.teacher, active: 'true' }, '/users/new');
  assert.equal(res.status, 302, res.text);
  const leo = await User.findOne({ email: 'leo@test.local' });
  ids.leo = String(leo._id);
  assert.equal(String(leo.assignedTeacher), ids.teacher);
  assert.equal(leo.activationVerified, false);
  assert.match(leo.activationCode, /^\d{6}$/);
  const learnerEdit = await admin.get(`/users/${leo._id}/edit`);
  assert.match(learnerEdit.text, new RegExp(leo.activationCode));
  assert.doesNotMatch(learnerEdit.text, /name="activationCode"/);
  const searchedUsers = await admin.get('/users?q=leo%40test.local');
  assert.match(searchedUsers.text, new RegExp(`<code>${leo.activationCode}</code>`));
  assert.match(learnerEdit.text, new RegExp(`<code>${leo.activationCode}</code>`));
  const leoActivation = helpers.client(app);
  await leoActivation.login('leo@test.local', PW);
  assert.equal((await leoActivation.get('/courses')).headers.location, '/activate');
  await leoActivation.post('/activate', { code: leo.activationCode }, '/activate');
  assert.equal((await User.findById(ids.leo)).activationVerified, true);

  res = await admin.post('/users', {
    name: 'Activation Learner',
    email: 'activation@test.local',
    password: PW,
    role: 'learner',
    gradeLevel: '7',
    active: 'true',
  }, '/users/new');
  assert.equal(res.status, 302);
  const activatedLearner = await User.findOne({ email: 'activation@test.local' });
  assert.match(activatedLearner.activationCode, /^\d{6}$/);
  assert.notEqual(activatedLearner.activationCode, leo.activationCode);
  const activationClient = helpers.client(app);
  await activationClient.login('activation@test.local', PW);
  assert.equal((await activationClient.get('/activate')).status, 200);
  assert.equal((await activationClient.get('/courses')).headers.location, '/activate');
  res = await activationClient.post('/activate', { code: '12345' }, '/activate');
  assert.equal(res.status, 400);
  res = await activationClient.post('/activate', { code: String((Number(activatedLearner.activationCode) % 900000) + 100000) }, '/activate');
  assert.equal(res.status, 400);
  res = await activationClient.post('/activate', { code: activatedLearner.activationCode }, '/activate');
  assert.equal(res.status, 302);
  assert.equal((await activationClient.get('/courses')).status, 200);
  const activationUsedUser = await User.findById(activatedLearner._id);
  assert.equal(activationUsedUser.activationVerified, true);
  assert.equal(activationUsedUser.activationCodeUsed, true);

  // Validation: weak password and duplicate email give messages, not crashes.
  res = await admin.post('/users', { name: 'X Y', email: 'leo@test.local', password: 'short', role: 'learner', gradeLevel: '7' }, '/users/new');
  assert.equal(res.status, 400);
  assert.match(res.text, /Password must be/);
  res = await admin.post('/users', { name: 'Dup Leo', email: 'leo@test.local', password: PW, role: 'learner', gradeLevel: '7' }, '/users/new');
  assert.equal(res.status, 409);
  assert.match(res.text, /already/i);

  // A second learner, not assigned to Tina, for the permission tests.
  const other = await helpers.createUser({ name: 'Olive Other', email: 'olive@test.local', role: 'learner', password: PW });
  ids.olive = String(other._id);

  const assignmentOverview = await admin.get('/dashboard');
  assert.match(assignmentOverview.text, /Adviser assignments/);
  assert.match(assignmentOverview.text, /View unassigned learners/);
  const unassignedUsers = await admin.get('/users?teacher=unassigned');
  assert.match(unassignedUsers.text, /Olive Other/);
  assert.match(unassignedUsers.text, /Assign adviser/);
  assert.doesNotMatch(unassignedUsers.text, /Leo Learner/);
  const tinaLearners = await admin.get(`/users?teacher=${ids.teacher}`);
  assert.match(tinaLearners.text, /Leo Learner/);
  assert.doesNotMatch(tinaLearners.text, /Olive Other/);

  // Deactivation blocks sign-in and kills open sessions.
  const victim = helpers.client(app);
  await victim.login('olive@test.local', PW);
  res = await admin.post(`/users/${ids.olive}/toggle-active`, {}, '/users');
  assert.equal(res.status, 302);
  assert.equal((await victim.get('/dashboard')).status, 302);
  const blocked = await helpers.client(app).post('/login', { email: 'olive@test.local', password: PW });
  assert.equal(blocked.status, 403);
  await admin.post(`/users/${ids.olive}/toggle-active`, {}, '/users');
  assert.equal((await User.findById(ids.olive)).active, true);
});

test('TEACHER flow: builds a course, lesson and quiz, then publishes', async () => {
  const t = helpers.client(app);
  await t.login('tina@test.local', PW);
  assert.match((await t.get('/dashboard')).text, /Assigned learners/);
  assert.doesNotMatch((await t.get('/courses/new')).text, /value="11">Grade 11/);
  let gradeRes = await t.post(`/progress/learners/${ids.leo}/grade`, { gradeLevel: '8' }, '/progress/learners');
  assert.equal(gradeRes.status, 302);
  assert.equal((await require('../models/User').findById(ids.leo)).gradeLevel, 8);
  await t.post(`/progress/learners/${ids.leo}/grade`, { gradeLevel: '7' }, '/progress/learners');
  gradeRes = await t.post(`/progress/learners/${ids.leo}/grade`, { gradeLevel: '11', seniorHighStrand: 'STEM' }, '/progress/learners');
  assert.equal(gradeRes.status, 302);
  assert.equal((await require('../models/User').findById(ids.leo)).gradeLevel, 7);

  // Validation error is shown and the form is re-rendered.
  let res = await t.post('/courses', { title: 'ab', description: '', status: 'draft' }, '/courses/new');
  assert.equal(res.status, 400);
  assert.match(res.text, /Title must be between 3 and 120/);
  res = await t.post('/courses', {
    title: 'Bad Grade Subject',
    description: 'Should be rejected.',
    gradeLevel: '7',
    subject: 'Oral Communication in Context',
    status: 'draft',
  }, '/courses/new');
  assert.equal(res.status, 400);
  assert.match(res.text, /subject offered for the selected year level/i);
  res = await t.post('/courses', {
    title: 'Missing SHS Strand',
    description: 'A Grade 11 course needs a strand.',
    gradeLevel: '11',
    subject: 'General Mathematics',
    status: 'draft',
  }, '/courses/new');
  assert.equal(res.status, 400);
  assert.match(res.text, /Choose a strand for Grade 11 or Grade 12/i);
  res = await t.post('/courses', {
    title: 'Wrong Strand Subject',
    description: 'Business subjects are not STEM subjects.',
    gradeLevel: '11',
    seniorHighStrand: 'STEM',
    subject: 'Business Finance',
    status: 'draft',
  }, '/courses/new');
  assert.equal(res.status, 400);
  assert.match(res.text, /subject offered for the selected year level and strand/i);

  res = await t.post('/courses', { title: 'Algebra Basics', description: 'Variables and equations.', gradeLevel: '7', subject: 'Mathematics', status: 'draft' }, '/courses/new');
  assert.equal(res.status, 302, res.text);
  const { Course, Lesson, Quiz } = models();
  const course = await Course.findOne({ title: 'Algebra Basics' });
  ids.course = String(course._id);
  assert.equal(String(course.owner), ids.teacher);
  const gradeEightCourse = await Course.create({
    title: 'Grade Eight Mathematics',
    description: 'Grade eight course.',
    gradeLevel: 8,
    subject: 'Mathematics',
    status: 'published',
    owner: ids.teacher,
  });
  ids.gradeEightCourse = String(gradeEightCourse._id);
  res = await t.post('/courses', {
    title: 'STEM Pre-Calculus',
    description: 'Functions and trigonometry.',
    gradeLevel: '11',
    seniorHighStrand: 'STEM',
    subject: 'Pre-Calculus',
    status: 'draft',
  }, '/courses/new');
  assert.equal(res.status, 400);
  assert.match(res.text, /assigned school level/i);

  const senior = helpers.client(app);
  await senior.login('senior-teacher@test.local', PW);
  assert.doesNotMatch((await senior.get('/courses/new')).text, /value="7">Grade 7/);
  res = await senior.post('/courses', {
    title: 'STEM Pre-Calculus',
    description: 'Functions and trigonometry.',
    gradeLevel: '11',
    seniorHighStrand: 'STEM',
    subject: 'Pre-Calculus',
    status: 'draft',
  }, '/courses/new');
  assert.equal(res.status, 302, res.text);
  const stemCourse = await Course.findOne({ title: 'STEM Pre-Calculus' });
  assert.equal(stemCourse.seniorHighStrand, 'STEM');
  assert.equal(String(stemCourse.owner), ids.seniorTeacher);

  const secondTeacher = await helpers.createUser({
    name: 'Another Teacher',
    email: 'another-teacher@test.local',
    role: 'teacher',
    password: PW,
  });
  const anotherTeacherCourse = await Course.create({
    title: 'Another Teacher Course',
    description: 'Owned by another teacher.',
    gradeLevel: 7,
    subject: 'English',
    status: 'published',
    owner: secondTeacher._id,
  });
  const { Assignment, Enrollment, Submission } = models();
  await Enrollment.create({
    learner: ids.leo,
    course: anotherTeacherCourse._id,
    status: 'approved',
  });
  const crossSubjectAssignment = await Assignment.create({
    course: anotherTeacherCourse._id,
    createdBy: secondTeacher._id,
    title: 'English writing task',
    instructions: 'Write a short response.',
    status: 'published',
  });
  const crossSubjectSubmission = await Submission.create({
    assignment: crossSubjectAssignment._id,
    learner: ids.leo,
    course: anotherTeacherCourse._id,
    comment: 'My response is ready.',
  });

  const learnerProgress = await t.get(`/progress/learners/${ids.leo}`);
  assert.match(learnerProgress.text, /English writing task/);
  const adviserAssignment = await t.get(`/assignments/${crossSubjectAssignment._id}?learner=${ids.leo}`);
  assert.equal(adviserAssignment.status, 200);
  assert.match(adviserAssignment.text, /Leo Learner/);
  const adviserDashboard = await t.get('/dashboard');
  assert.match(adviserDashboard.text, /English writing task/);

  const courseOwnerClient = helpers.client(app);
  await courseOwnerClient.login('another-teacher@test.local', PW);
  const courseOwnerAssignment = await courseOwnerClient.get(`/assignments/${crossSubjectAssignment._id}`);
  assert.equal(courseOwnerAssignment.status, 200);
  assert.doesNotMatch(courseOwnerAssignment.text, /Leo Learner/);
  assert.equal((await courseOwnerClient.get(`/submissions/${crossSubjectSubmission._id}`)).status, 403);

  const review = await t.get(`/submissions/${crossSubjectSubmission._id}`);
  assert.equal(review.status, 200);
  const gradeResponse = await t.post(`/submissions/${crossSubjectSubmission._id}/grade`, {
    grade: '87',
    feedback: 'Good work.',
  }, `/submissions/${crossSubjectSubmission._id}`);
  assert.equal(gradeResponse.status, 302, gradeResponse.text);
  assert.equal(String((await Submission.findById(crossSubjectSubmission._id)).gradedBy), ids.teacher);
  const dashboard = await t.get('/dashboard');
  assert.match(dashboard.text, /Algebra Basics/);
  assert.doesNotMatch(dashboard.text, /STEM Pre-Calculus/);
  assert.doesNotMatch(dashboard.text, /Another Teacher Course/);
  for (let index = 1; index <= 7; index += 1) {
    await Course.create({
      title: `Teacher Dashboard Course ${index}`,
      description: 'A course assigned to Tina.',
      gradeLevel: 7,
      subject: 'Mathematics',
      status: 'draft',
      owner: ids.teacher,
    });
  }
  assert.match((await senior.get('/dashboard')).text, /STEM Pre-Calculus/);
  const allCoursesDashboard = await t.get('/dashboard');
  for (let index = 1; index <= 7; index += 1) {
    assert.match(allCoursesDashboard.text, new RegExp(`Teacher Dashboard Course ${index}`));
  }
  const teacherCourses = await t.get('/courses');
  assert.doesNotMatch(teacherCourses.text, /Another Teacher Course/);

  const lessonBody = { title: 'What is a variable?', description: 'Intro', content: 'A variable stands for a number.', resourceUrl: '', status: 'published', order: '1' };
  res = await t.post(`/courses/${ids.course}/lessons`, { ...lessonBody, resourceUrl: 'javascript:alert(1)' }, `/courses/${ids.course}/lessons/new`);
  assert.equal(res.status, 400);
  assert.match(res.text, /Resource URL/);
  res = await t.post(`/courses/${ids.course}/lessons`, lessonBody, `/courses/${ids.course}/lessons/new`);
  assert.equal(res.status, 302, res.text);
  await t.post(`/courses/${ids.course}/lessons`, { ...lessonBody, title: 'Solving equations', order: '2' }, `/courses/${ids.course}/lessons/new`);
  const lessons = await Lesson.find({ course: ids.course }).sort({ order: 1 });
  assert.equal(lessons.length, 2);
  ids.lesson1 = String(lessons[0]._id);
  ids.lesson2 = String(lessons[1]._id);

  // Quiz via the same field names the builder form submits.
  const quizFields = {
    title: 'Variables quiz', status: 'published', lesson: ids.lesson1, passingScore: '60', maxAttempts: '2',
    'questions[0][prompt]': 'What does x represent?',
    'questions[0][choices][0]': 'A number', 'questions[0][choices][1]': 'A colour',
    'questions[0][choices][2]': 'A city', 'questions[0][choices][3]': '',
    'questions[0][correctIndex]': '0',
    'questions[1][prompt]': 'Solve: x + 2 = 5',
    'questions[1][choices][0]': '2', 'questions[1][choices][1]': '3',
    'questions[1][choices][2]': '5', 'questions[1][choices][3]': '7',
    'questions[1][correctIndex]': '1',
  };
  res = await t.post(`/courses/${ids.course}/quizzes`, { ...quizFields, 'questions[1][correctIndex]': '' }, `/courses/${ids.course}/quizzes/new`);
  assert.equal(res.status, 400);
  assert.match(res.text, /select which of the filled-in answers is correct/);
  res = await t.post(`/courses/${ids.course}/quizzes`, quizFields, `/courses/${ids.course}/quizzes/new`);
  assert.equal(res.status, 302, res.text);
  const quiz = await Quiz.findOne({ title: 'Variables quiz' });
  ids.quiz = String(quiz._id);
  assert.equal(quiz.questions.length, 2);
  assert.deepEqual(quiz.questions[0].choices, ['A number', 'A colour', 'A city']);
  assert.equal(quiz.questions[1].correctIndex, 1);
  assert.equal(quiz.passingScore, 60);
  assert.equal(quiz.maxAttempts, 2);

  // Out-of-range settings are rejected with a message.
  res = await t.post(`/courses/${ids.course}/quizzes`, { ...quizFields, title: 'Bad settings', passingScore: '150' }, `/courses/${ids.course}/quizzes/new`);
  assert.equal(res.status, 400);
  assert.match(res.text, /Pass mark must be a whole number from 0 to 100/);

  // Publish the course.
  res = await t.post(`/courses/${ids.course}`, { title: 'Algebra Basics', description: 'Variables and equations.', gradeLevel: '7', subject: 'Mathematics', status: 'published' }, `/courses/${ids.course}/edit`);
  assert.equal(res.status, 302, res.text);
  assert.equal((await Course.findById(ids.course)).status, 'published');
});

test('SHS learners only see common and strand-matched subjects', async () => {
  const { User, Course } = models();
  const learner = await helpers.createUser({
    name: 'STEM Learner',
    email: 'stem-learner@test.local',
    role: 'learner',
    gradeLevel: 11,
    seniorHighStrand: 'STEM',
    assignedTeacher: ids.seniorTeacher,
    activationVerified: true,
    password: PW,
  });
  const stemCourse = await Course.create({
    title: 'STEM Course for Filtering',
    description: 'STEM-only course.',
    gradeLevel: 11,
    seniorHighStrand: 'STEM',
    subject: 'Pre-Calculus',
    status: 'published',
    owner: ids.teacher,
  });
  const abmCourse = await Course.create({
    title: 'ABM Course for Filtering',
    description: 'ABM-only course.',
    gradeLevel: 11,
    seniorHighStrand: 'ABM',
    subject: 'Business Finance',
    status: 'published',
    owner: ids.teacher,
  });
  await Course.create({
    title: 'Common Course for Filtering',
    description: 'Common SHS course.',
    gradeLevel: 11,
    seniorHighStrand: 'ALL',
    subject: 'General Mathematics',
    status: 'published',
    owner: ids.teacher,
  });

  const student = helpers.client(app);
  await student.login(learner.email, PW);
  const guidelines = await student.get('/als-guidelines');
  assert.equal(guidelines.status, 200);
  assert.match(guidelines.text, /ALS Guidelines/);
  assert.match(guidelines.text, /Implementing Guidelines of the Enhanced Alternative Learning System/);
  assert.match(guidelines.text, /Alternative Learning System Act/);
  const courses = await student.get('/courses');
  assert.match(courses.text, /Only published courses applicable to your grade level and strand/);
  assert.match(courses.text, /Your adviser: Senior Teacher/);
  assert.doesNotMatch(courses.text, /by Tina Teacher/);
  assert.match(courses.text, /STEM Course for Filtering/);
  assert.match(courses.text, /Common Course for Filtering/);
  assert.doesNotMatch(courses.text, /ABM Course for Filtering/);
  assert.equal((await student.get(`/courses/${abmCourse._id}`)).status, 404);
  const subjects = await student.get('/subjects');
  assert.match(subjects.text, /Pre-Calculus/);
  assert.doesNotMatch(subjects.text, /Business Finance/);
  assert.ok(stemCourse);
  assert.ok(await User.findById(learner._id));
});

test('LEARNER flow: register, read, complete lessons, take quiz, see own results', async () => {
  const anon = helpers.client(app);
  let res = await anon.post('/register', {
    name: 'Senior No Strand',
    email: 'senior-no-strand@test.local',
    gradeLevel: '11',
    password: PW,
    confirmPassword: PW,
  }, '/register');
  assert.equal(res.status, 400);
  assert.match(res.text, /Choose a strand for Grade 11 or Grade 12/i);
  const senior = helpers.client(app);
  res = await senior.post('/register', {
    name: 'Senior Learner',
    email: 'senior-learner@test.local',
    gradeLevel: '11',
    seniorHighStrand: 'STEM',
    password: PW,
    confirmPassword: PW,
  }, '/register');
  assert.equal(res.status, 302, res.text);
  assert.equal((await models().User.findOne({ email: 'senior-learner@test.local' })).seniorHighStrand, 'STEM');

  res = await anon.post('/register', { name: 'Nina New', email: 'nina@test.local', gradeLevel: '7', password: PW, confirmPassword: PW }, '/register');
  assert.equal(res.status, 302, res.text);
  const { User } = models();
  const nina = await User.findOne({ email: 'nina@test.local' });
  assert.equal(nina.role, 'learner'); // cannot self-register as staff
  assert.match(nina.activationCode, /^\d{6}$/);
  assert.equal(nina.activationVerified, false);
  assert.equal((await anon.get('/courses')).headers.location, '/activate');
  res = await helpers.client(app).post('/register', {
    name: 'Invalid Grade',
    email: 'grade@test.local',
    gradeLevel: '6',
    password: PW,
    confirmPassword: PW,
  }, '/register');
  assert.equal(res.status, 400);
  assert.match(res.text, /year level from Grade 7 to Grade 12/i);

  const privilege = await helpers.client(app).post('/register', { name: 'Evil Eve', email: 'eve@test.local', gradeLevel: '7', password: PW, confirmPassword: PW, role: 'admin' }, '/register');
  assert.equal(privilege.status, 302);
  assert.equal((await User.findOne({ email: 'eve@test.local' })).role, 'learner');

  const leo = helpers.client(app);
  await leo.login('leo@test.local', PW);

  res = await leo.get('/courses');
  assert.match(res.text, /Algebra Basics/);
  assert.doesNotMatch(res.text, /Grade Eight Mathematics/);
  assert.equal((await leo.get(`/courses/${ids.gradeEightCourse}`)).status, 404);
  assert.equal((await leo.post(`/courses/${ids.gradeEightCourse}/enroll`, {}, '/dashboard')).status, 404);
  res = await leo.get(`/courses/${ids.course}`);
  assert.equal(res.status, 200);
  assert.doesNotMatch(res.text, /What is a variable\?/);
  assert.match(res.text, /Request enrollment/);

  // Not enrolled yet: lessons, quizzes and progress are gated.
  const { Progress: ProgressModel } = models();
  res = await leo.get(`/lessons/${ids.lesson1}`);
  assert.equal(res.status, 302);
  assert.equal(res.headers.location, `/courses/${ids.course}`);
  assert.equal((await leo.get(`/quizzes/${ids.quiz}`)).status, 302);
  assert.equal((await leo.post(`/progress/lessons/${ids.lesson1}/complete`, {}, '/dashboard')).status, 302);
  assert.equal(await ProgressModel.countDocuments({ learner: ids.leo }), 0);

  // Enrollment is pending until the course teacher approves it.
  res = await leo.post(`/courses/${ids.course}/enroll`, {}, '/dashboard');
  assert.equal(res.status, 302);
  await leo.post(`/courses/${ids.course}/enroll`, {}, '/dashboard');
  const { Enrollment } = models();
  let enrollment = await Enrollment.findOne({ learner: ids.leo, course: ids.course });
  assert.equal(enrollment.status, 'pending');
  assert.equal(await Enrollment.countDocuments({ learner: ids.leo, course: ids.course, status: 'approved' }), 0);
  assert.equal((await leo.get(`/lessons/${ids.lesson1}`)).status, 302);
  const teacher = helpers.client(app);
  await teacher.login('tina@test.local', PW);
  res = await teacher.post(`/courses/${ids.course}/enrollments/${enrollment._id}/approve`, {}, `/courses/${ids.course}/learners`);
  assert.equal(res.status, 302);
  enrollment = await Enrollment.findById(enrollment._id);
  assert.equal(enrollment.status, 'approved');
  assert.equal(await Enrollment.countDocuments({ learner: ids.leo, course: ids.course }), 1);
  assert.match((await leo.get('/dashboard')).text, /Algebra Basics/);
  res = await leo.get(`/lessons/${ids.lesson1}`);
  assert.equal(res.status, 200);
  assert.match(res.text, /Submit each quiz for this lesson/);
  assert.match(res.text, /Mark lesson as complete/);
  res = await leo.post(`/progress/lessons/${ids.lesson1}/complete`, {}, `/lessons/${ids.lesson1}`);
  assert.equal(res.status, 302);
  const { Progress } = models();
  assert.equal(await Progress.countDocuments({ learner: ids.leo, lesson: ids.lesson1 }), 0);

  // Quiz page never leaks correct answers.
  res = await leo.get(`/quizzes/${ids.quiz}`);
  assert.equal(res.status, 200);
  assert.match(res.text, /What does x represent\?/);
  assert.doesNotMatch(res.text, /correctIndex/);

  const { Quiz } = models();
  const quiz = await Quiz.findById(ids.quiz);
  const [q1, q2] = quiz.questions;

  // Incomplete submission is rejected and nothing is stored.
  res = await leo.post(`/quizzes/${ids.quiz}/attempts`, { [`answers[${q1._id}]`]: '0' }, `/quizzes/${ids.quiz}`);
  assert.equal(res.status, 400);
  assert.match(res.text, /answer every question/i);

  res = await leo.post(`/quizzes/${ids.quiz}/attempts`, { [`answers[${q1._id}]`]: '0', [`answers[${q2._id}]`]: '0' }, `/quizzes/${ids.quiz}`);
  assert.equal(res.status, 302);
  const { QuizAttempt } = models();
  const attempt = await QuizAttempt.findOne({ learner: ids.leo });
  assert.equal(attempt.score, 1);
  assert.equal(attempt.total, 2);
  assert.equal(attempt.percent, 50);
  assert.equal(attempt.passingScore, 60);
  assert.equal(attempt.passed, false); // 50% is below the 60% pass mark
  ids.attempt = String(attempt._id);

  // A submitted quiz attempt unlocks lesson completion even when the learner didn't pass.
  res = await leo.post(`/progress/lessons/${ids.lesson1}/complete`, {}, `/lessons/${ids.lesson1}`);
  assert.equal(res.status, 302);
  const row = await Progress.findOne({ learner: ids.leo, lesson: ids.lesson1 });
  assert.equal(row.completed, true);
  assert.ok(row.completedAt);
  // Idempotent: still one row.
  await leo.post(`/progress/lessons/${ids.lesson1}/complete`, {}, `/lessons/${ids.lesson1}`);
  assert.equal(await Progress.countDocuments({ learner: ids.leo }), 1);
  assert.match((await leo.get('/progress')).text, /1\/2|50%/);

  res = await leo.get(`/attempts/${ids.attempt}`);
  assert.equal(res.status, 200);
  assert.match(res.text, /50%/);
  assert.match((await leo.get('/attempts')).text, /Variables quiz/);
});

test('QUIZ rules and CERTIFICATE: pass mark, attempt limit, completion gate', async () => {
  const { Quiz, QuizAttempt } = models();
  const leo = helpers.client(app);
  await leo.login('leo@test.local', PW);
  const quiz = await Quiz.findById(ids.quiz);
  const [q1, q2] = quiz.questions;

  // Not complete yet: certificate is refused.
  let res = await leo.get(`/courses/${ids.course}/certificate`);
  assert.equal(res.status, 302);
  assert.equal(res.headers.location, `/courses/${ids.course}`);

  // Second (and last allowed) attempt: all correct, so it passes.
  res = await leo.post(`/quizzes/${ids.quiz}/attempts`, { [`answers[${q1._id}]`]: '0', [`answers[${q2._id}]`]: '1' }, '/dashboard');
  assert.equal(res.status, 302);
  const passed = await QuizAttempt.findOne({ learner: ids.leo, percent: 100 });
  assert.equal(passed.passed, true);
  assert.match((await leo.get(res.headers.location)).text, /Passed/);

  // Attempt limit (2) is enforced on the server.
  res = await leo.post(`/quizzes/${ids.quiz}/attempts`, { [`answers[${q1._id}]`]: '0', [`answers[${q2._id}]`]: '1' }, '/dashboard');
  assert.equal(res.status, 302);
  assert.equal(res.headers.location, `/quizzes/${ids.quiz}`);
  assert.equal(await QuizAttempt.countDocuments({ learner: ids.leo, quiz: ids.quiz }), 2);
  const page = (await leo.get(`/quizzes/${ids.quiz}`)).text;
  assert.match(page, /used all attempts/i);
  assert.doesNotMatch(page, /data-quiz-form/);

  // Quiz passed but lesson 2 still open: still no certificate.
  assert.equal((await leo.get(`/courses/${ids.course}/certificate`)).status, 302);
  await leo.post(`/progress/lessons/${ids.lesson2}/complete`, {}, '/dashboard');
  // Lesson 1 is already complete from the learner flow.
  res = await leo.get(`/courses/${ids.course}/certificate`);
  assert.equal(res.status, 200);
  assert.match(res.text, /Certificate of Completion/);
  assert.match(res.text, /Leo Learner/);
  assert.match(res.text, /Algebra Basics/);

  // A learner who is not enrolled / not finished gets nothing.
  const olive = helpers.client(app);
  await olive.login('olive@test.local', PW);
  assert.equal((await olive.get(`/courses/${ids.course}/certificate`)).status, 302);
  // Staff have no certificates.
  const tina = helpers.client(app);
  await tina.login('tina@test.local', PW);
  assert.equal((await tina.get(`/courses/${ids.course}/certificate`)).status, 403);
});

test('ANNOUNCEMENTS: staff post, enrolled learners read, others cannot', async () => {
  const { Announcement } = models();
  // A second teacher who does not own the course, used by several tests.
  await helpers.createUser({ name: 'Other Teacher', email: 'tom@test.local', role: 'teacher', password: PW });
  const tina = helpers.client(app);
  await tina.login('tina@test.local', PW);

  let res = await tina.post(`/courses/${ids.course}/announcements`, { title: 'ab', message: '' }, '/dashboard');
  assert.equal(res.status, 302);
  assert.equal(await Announcement.countDocuments({ course: ids.course }), 0);

  res = await tina.post(`/courses/${ids.course}/announcements`, { title: 'Exam week', message: 'Quiz closes <b>Friday</b>.' }, '/dashboard');
  assert.equal(res.status, 302);
  const row = await Announcement.findOne({ course: ids.course });
  assert.equal(String(row.author), ids.teacher);
  assert.match((await tina.get(`/courses/${ids.course}`)).text, /Exam week/);

  const leo = helpers.client(app);
  await leo.login('leo@test.local', PW);
  const coursePage = (await leo.get(`/courses/${ids.course}`)).text;
  assert.match(coursePage, /Exam week/);
  assert.match(coursePage, /&lt;b&gt;Friday&lt;\/b&gt;/); // escaped, never raw HTML
  assert.match((await leo.get('/dashboard')).text, /Exam week/);

  // A learner who is not enrolled cannot see announcements.
  const olive = helpers.client(app);
  await olive.login('olive@test.local', PW);
  assert.doesNotMatch((await olive.get(`/courses/${ids.course}`)).text, /Exam week/);

  // Permissions: learners and other teachers cannot post or delete.
  assert.equal((await leo.post(`/courses/${ids.course}/announcements`, { title: 'Hack', message: 'x' }, '/dashboard')).status, 403);
  const tom = helpers.client(app);
  await tom.login('tom@test.local', PW);
  assert.equal((await tom.post(`/courses/${ids.course}/announcements/${row._id}/delete`, {}, '/dashboard')).status, 403);
  assert.equal(await Announcement.countDocuments({ course: ids.course }), 1);

  res = await tina.post(`/courses/${ids.course}/announcements/${row._id}/delete`, {}, '/dashboard');
  assert.equal(res.status, 302);
  assert.equal(await Announcement.countDocuments({ course: ids.course }), 0);
  // Keep one for the cascade-delete check at the end.
  await Announcement.create({ course: ids.course, author: ids.teacher, title: 'Leftover', message: 'for cascade' });
});

test('ROSTER, SEARCH and LEAVING a course', async () => {
  const { Enrollment, Progress } = models();
  const olive = helpers.client(app);
  await olive.login('olive@test.local', PW);
  await olive.post(`/courses/${ids.course}/enroll`, {}, '/dashboard');
  let pending = await Enrollment.findOne({ learner: ids.olive, course: ids.course });
  const tinaApprover = helpers.client(app);
  await tinaApprover.login('tina@test.local', PW);
  const roster = await tinaApprover.get(`/courses/${ids.course}/learners`);
  assert.equal(roster.status, 200);
  const approvalAction = `/courses/${ids.course}/enrollments/${pending._id}/approve`;
  assert.ok(roster.text.includes(`action="${approvalAction}"`), 'approval form must include the enrollment id');
  const approval = await tinaApprover.post(approvalAction, {}, `/courses/${ids.course}/learners`);
  assert.equal(approval.status, 302, approval.text);
  pending = await Enrollment.findById(pending._id);
  assert.equal(pending.status, 'approved');

  // Teacher roster lists only assigned learners and counts the rest.
  const tina = helpers.client(app);
  await tina.login('tina@test.local', PW);
  let page = (await tina.get(`/courses/${ids.course}/learners`)).text;
  assert.match(page, /Leo Learner/);
  assert.doesNotMatch(page, /Olive Other/);
  assert.match(page, /1 other learner enrolled/);
  // Administrators see everyone.
  const admin = helpers.client(app);
  await admin.login('admin@test.local', PW);
  page = (await admin.get(`/courses/${ids.course}/learners`)).text;
  assert.match(page, /Leo Learner/);
  assert.match(page, /Olive Other/);
  // Learners and non-owner teachers cannot open it.
  const leo = helpers.client(app);
  await leo.login('leo@test.local', PW);
  assert.equal((await leo.get(`/courses/${ids.course}/learners`)).status, 403);
  const tom = helpers.client(app);
  await tom.login('tom@test.local', PW);
  assert.equal((await tom.get(`/courses/${ids.course}/learners`)).status, 403);

  // Search: literal, case-insensitive, regex characters are not special.
  assert.match((await leo.get('/courses?q=algebra')).text, /Algebra Basics/);
  assert.match((await leo.get('/courses?q=zzzz')).text, /No courses match/);
  assert.match((await leo.get('/courses?q=.*')).text, /No courses match/);
  assert.equal((await leo.get('/courses?q[$ne]=x')).status, 200);

  // Leaving keeps progress; learners cannot enrol in unpublished courses.
  const progressBefore = await Progress.countDocuments({ learner: ids.leo });
  let res = await leo.post(`/courses/${ids.course}/unenroll`, {}, '/dashboard');
  assert.equal(res.status, 302);
  assert.equal(await Enrollment.countDocuments({ learner: ids.leo, course: ids.course }), 0);
  assert.equal(await Progress.countDocuments({ learner: ids.leo }), progressBefore);
  assert.equal((await leo.get(`/lessons/${ids.lesson1}`)).status, 302);
  await leo.post(`/courses/${ids.course}/enroll`, {}, '/dashboard');
  const renewal = await Enrollment.findOne({ learner: ids.leo, course: ids.course });
  const approver = helpers.client(app);
  await approver.login('tina@test.local', PW);
  await approver.post(`/courses/${ids.course}/enrollments/${renewal._id}/approve`, {}, `/courses/${ids.course}/learners`);
  assert.equal(await Enrollment.countDocuments({ learner: ids.leo, course: ids.course }), 1);

  const { Course } = models();
  const draft = await Course.create({ title: 'Hidden Draft', description: 'x', gradeLevel: 7, subject: 'Mathematics', status: 'draft', owner: ids.teacher });
  assert.equal((await leo.post(`/courses/${draft._id}/enroll`, {}, '/dashboard')).status, 404);
  // Staff cannot enrol.
  assert.equal((await tina.post(`/courses/${ids.course}/enroll`, {}, '/dashboard')).status, 403);
});

test('PROFILE: read-only account details and learner progress', async () => {
  const { User } = models();
  const leo = helpers.client(app);
  await leo.login('leo@test.local', PW);
  assert.match((await leo.get('/profile')).text, /Overall course progress/);

  let upload = await leo.upload('/profile/avatar', {}, [{ name: 'leo.png', content: Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('test image body')]), field: 'avatar' }], '/profile');
  assert.equal(upload.status, 302, upload.text);
  let leoWithPicture = await User.findById(ids.leo);
  assert.match(leoWithPicture.profilePicture, /^\/avatars\/[^/]+\.png$/);
  assert.match((await leo.get('/profile')).text, /\/avatars\/[^" ]+\.png/);

  upload = await leo.post('/profile/avatar/remove', {}, '/profile');
  assert.equal(upload.status, 302);
  leoWithPicture = await User.findById(ids.leo);
  assert.equal(leoWithPicture.profilePicture, '');

  const profilePage = await leo.get('/profile');
  assert.equal(profilePage.status, 200);
  assert.match(profilePage.text, /Leo Learner/);
  assert.match(profilePage.text, /Tina Teacher/);
  assert.match(profilePage.text, /Account details/);
  assert.doesNotMatch(profilePage.text, /Change password/);
  assert.doesNotMatch(profilePage.text, /name="name"/);
  assert.doesNotMatch(profilePage.text, /name="gradeLevel"/);
  const protectedUser = await User.findById(ids.leo);
  assert.equal((await leo.post('/profile', { name: 'Tampered Name', gradeLevel: '12' }, '/profile')).status, 404);
  const unchangedUser = await User.findById(ids.leo);
  assert.equal(unchangedUser.name, protectedUser.name);
  assert.equal(unchangedUser.gradeLevel, protectedUser.gradeLevel);
  assert.equal((await helpers.client(app).get('/profile')).status, 302); // anonymous
});

test('PERMISSIONS: learners, teachers and anonymous users are kept in their lanes', async () => {
  const leo = helpers.client(app);
  await leo.login('leo@test.local', PW);
  for (const path of ['/users', '/users/new', `/courses/new`, `/courses/${ids.course}/edit`, `/quizzes/${ids.quiz}/edit`, '/progress/learners']) {
    assert.equal((await leo.get(path)).status, 403, `learner should be forbidden from ${path}`);
  }
  assert.equal((await leo.post(`/courses/${ids.course}/delete`, {}, '/courses')).status, 403);

  // Another learner cannot read Leo's result or progress.
  const olive = helpers.client(app);
  await olive.login('olive@test.local', PW);
  assert.equal((await olive.get(`/attempts/${ids.attempt}`)).status, 403);
  assert.doesNotMatch((await olive.get('/attempts')).text, /Variables quiz/);
  assert.equal((await olive.get(`/progress/learners/${ids.leo}`)).status, 403);

  // Teacher: sees assigned learner's result, not an unassigned learner's.
  const tina = helpers.client(app);
  await tina.login('tina@test.local', PW);
  assert.equal((await tina.get(`/attempts/${ids.attempt}`)).status, 200);
  assert.equal((await tina.get(`/progress/learners/${ids.leo}`)).status, 200);
  assert.equal((await tina.get(`/progress/learners/${ids.olive}`)).status, 403);
  const list = (await tina.get('/progress/learners')).text;
  assert.match(list, /Leo Learner/);
  assert.doesNotMatch(list, /Olive Other/);
  assert.equal((await tina.get('/users')).status, 403);
  // Teachers cannot record learner progress.
  assert.equal((await tina.post(`/progress/lessons/${ids.lesson1}/complete`, {}, '/dashboard')).status, 403);

  // A different teacher cannot manage Tina's course.
  const tom = helpers.client(app);
  await tom.login('tom@test.local', PW);
  assert.equal((await tom.get(`/courses/${ids.course}/edit`)).status, 403);
  assert.equal((await tom.post(`/courses/${ids.course}/delete`, {}, '/courses')).status, 403);
});

test('draft content is hidden from learners; unknown ids give a clean 404', async () => {
  const { Course, Lesson } = models();
  const draft = await Course.create({ title: 'Secret Draft', description: 'x', gradeLevel: 7, subject: 'Mathematics', status: 'draft', owner: ids.teacher });
  const leo = helpers.client(app);
  await leo.login('leo@test.local', PW);
  assert.equal((await leo.get(`/courses/${draft._id}`)).status, 404);
  assert.doesNotMatch((await leo.get('/courses')).text, /Secret Draft/);

  const hidden = await Lesson.create({ course: ids.course, title: 'Hidden lesson', description: 'd', content: 'c', status: 'draft' });
  assert.equal((await leo.get(`/lessons/${hidden._id}`)).status, 404);
  assert.equal((await leo.post(`/progress/lessons/${hidden._id}/complete`, {}, '/dashboard')).status, 404);

  const res = await leo.get('/courses/not-an-id');
  assert.equal(res.status, 404);
  assert.doesNotMatch(res.text, /node_modules|at \w+ \(/);
});

test('ADMIN can see all results and manage any course; cascade delete removes dependants', async () => {
  const admin = helpers.client(app);
  await admin.login('admin@test.local', PW);
  assert.match((await admin.get('/attempts')).text, /Variables quiz/);
  assert.equal((await admin.get(`/courses/${ids.course}/edit`)).status, 200);

  const res = await admin.post(`/courses/${ids.course}/delete`, {}, '/courses');
  assert.equal(res.status, 302);
  const { Lesson, Quiz, Progress, QuizAttempt, Enrollment, Announcement } = models();
  assert.equal(await Enrollment.countDocuments({ course: ids.course }), 0);
  assert.equal(await Announcement.countDocuments({ course: ids.course }), 0);
  assert.equal(await Lesson.countDocuments({ course: ids.course }), 0);
  assert.equal(await Quiz.countDocuments({ course: ids.course }), 0);
  assert.equal(await Progress.countDocuments({ course: ids.course }), 0);
  assert.equal(await QuizAttempt.countDocuments({ quiz: ids.quiz }), 0);
});

test('sign out ends the session', async () => {
  const leo = helpers.client(app);
  await leo.login('leo@test.local', PW);
  const res = await leo.post('/logout', {}, '/dashboard');
  assert.equal(res.status, 302);
  assert.equal((await leo.get('/dashboard')).headers.location, '/login');
});

test('ADMIN assigns unassigned learners only to teachers for their school level', async () => {
  const { User } = models();
  const juniorLearner = await helpers.createUser({
    name: 'Junior Unassigned',
    email: 'junior-unassigned@test.local',
    role: 'learner',
    gradeLevel: 8,
    password: PW,
  });
  const seniorLearner = await helpers.createUser({
    name: 'Senior Unassigned',
    email: 'senior-unassigned@test.local',
    role: 'learner',
    gradeLevel: 12,
    password: PW,
  });
  const admin = helpers.client(app);
  await admin.login('admin@test.local', PW);
  const res = await admin.post('/users/assign-unassigned', {}, '/users');
  assert.equal(res.status, 302);
  assert.equal(res.headers.location, '/users?teacher=unassigned');

  const [junior, senior, alreadyAssigned] = await Promise.all([
    User.findById(juniorLearner._id).populate('assignedTeacher', 'teachingLevel'),
    User.findById(seniorLearner._id).populate('assignedTeacher', 'teachingLevel'),
    User.findById(ids.leo),
  ]);
  assert.equal(junior.assignedTeacher.teachingLevel, 'junior-high');
  assert.equal(senior.assignedTeacher.teachingLevel, 'senior-high');
  assert.equal(String(alreadyAssigned.assignedTeacher), ids.teacher);
});
