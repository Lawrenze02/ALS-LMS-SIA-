'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { scoreAttempt } = require('../../utils/scoring');
const { parseQuestions } = require('../../utils/quizForm');
const { isHttpUrl } = require('../../utils/url');
const { safeLocalPath } = require('../../utils/safeRedirect');
const {
  canViewLearner,
  canManageCourse,
  courseAccess,
  courseMatchesLearnerStrand,
} = require('../../services/accessService');

const questions = [
  { _id: 'a1', prompt: 'Q1', choices: ['x', 'y', 'z'], correctIndex: 1 },
  { _id: 'b2', prompt: 'Q2', choices: ['x', 'y'], correctIndex: 0 },
];

test('scoreAttempt scores by question id', () => {
  const r = scoreAttempt(questions, { a1: '1', b2: '1' });
  assert.equal(r.score, 1);
  assert.equal(r.total, 2);
  assert.equal(r.percent, 50);
  assert.equal(r.errors.length, 0);
  assert.equal(r.answers[0].isCorrect, true);
  assert.equal(r.answers[1].isCorrect, false);
});

test('scoreAttempt reports unanswered and out-of-range answers', () => {
  const r = scoreAttempt(questions, { a1: '9' });
  assert.equal(r.errors.length, 2);
  assert.equal(scoreAttempt(questions, undefined).errors.length, 2);
  assert.equal(scoreAttempt(questions, { a1: '-1', b2: 'abc' }).errors.length, 2);
});

test('scoreAttempt ignores prototype-style keys', () => {
  const r = scoreAttempt(questions, { __proto__: { a1: '1' } });
  assert.equal(r.errors.length, 2);
});

test('parseQuestions accepts a valid quiz and drops blank choices', () => {
  const r = parseQuestions({
    questions: [{ prompt: 'Capital of France?', choices: ['Paris', '', 'Rome', ''], correctIndex: '2' }],
  });
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.questions[0].choices, ['Paris', 'Rome']);
  assert.equal(r.questions[0].correctIndex, 1);
});

test('parseQuestions rejects missing text, too few choices and blank correct answer', () => {
  const r = parseQuestions({ questions: [{ prompt: '', choices: ['only one'], correctIndex: '3' }] });
  assert.ok(r.errors.length >= 3);
  assert.ok(parseQuestions({}).errors.includes('Add at least one question.'));
});

test('isHttpUrl only allows http(s)', () => {
  assert.equal(isHttpUrl('https://example.com/a'), true);
  assert.equal(isHttpUrl('javascript:alert(1)'), false);
  assert.equal(isHttpUrl('data:text/html,x'), false);
  assert.equal(isHttpUrl('not a url'), false);
});

test('safeLocalPath blocks open redirects', () => {
  assert.equal(safeLocalPath('/courses/1'), '/courses/1');
  for (const bad of ['//evil.example', 'https://evil.example', '/\\evil.example', undefined]) {
    assert.equal(safeLocalPath(bad), '/dashboard');
  }
});

test('permission rules', () => {
  const admin = { _id: '1', role: 'admin' };
  const teacher = { _id: '2', role: 'teacher' };
  const other = { _id: '3', role: 'teacher' };
  const learner = { _id: '4', role: 'learner' };
  const mine = { _id: 'c1', owner: '2', status: 'draft' };

  assert.equal(canManageCourse(admin, mine), true);
  assert.equal(canManageCourse(teacher, mine), true);
  assert.equal(canManageCourse(other, mine), false);
  assert.equal(canManageCourse(learner, mine), false);

  assert.throws(() => courseAccess(learner, mine), (e) => e.status === 404);
  assert.throws(() => courseAccess(other, mine), (e) => e.status === 403);
  assert.equal(courseAccess(learner, { ...mine, status: 'published' }), 'view');
  assert.equal(courseMatchesLearnerStrand(
    { role: 'learner', gradeLevel: 11, seniorHighStrand: 'STEM' },
    { gradeLevel: 11, subject: 'Pre-Calculus', seniorHighStrand: 'STEM' }
  ), true);
  assert.equal(courseMatchesLearnerStrand(
    { role: 'learner', gradeLevel: 11, seniorHighStrand: 'STEM' },
    { gradeLevel: 11, subject: 'Business Finance', seniorHighStrand: 'ABM' }
  ), false);
  assert.equal(courseMatchesLearnerStrand(
    { role: 'learner', gradeLevel: 11, seniorHighStrand: 'STEM' },
    { gradeLevel: 11, subject: 'Applied Economics', seniorHighStrand: '' }
  ), false);

  const assigned = { _id: '4', role: 'learner', assignedTeacher: '2' };
  assert.equal(canViewLearner(teacher, assigned), true);
  assert.equal(canViewLearner(other, assigned), false);
  assert.equal(canViewLearner(admin, assigned), true);
  assert.equal(canViewLearner(learner, assigned), true);
  assert.equal(canViewLearner({ _id: '9', role: 'learner' }, assigned), false);
});

const { evaluateCompletion } = require('../../utils/completion');

test('evaluateCompletion: lessons and passed quizzes decide eligibility', () => {
  const lessons = [{ _id: 'l1' }, { _id: 'l2' }];
  const quizzes = [{ _id: 'q1' }];
  const done = (lesson, day) => ({ lesson, completedAt: new Date(`2026-01-0${day}T00:00:00Z`) });
  const attempt = (passed, day) => ({ quiz: 'q1', passed, submittedAt: new Date(`2026-01-0${day}T00:00:00Z`) });

  // Everything done and passed: eligible, dated by the latest milestone.
  let r = evaluateCompletion({ lessons, quizzes, progress: [done('l1', 1), done('l2', 2)], attempts: [attempt(false, 3), attempt(true, 5)] });
  assert.equal(r.eligible, true);
  assert.equal(r.completedOn.toISOString(), '2026-01-05T00:00:00.000Z');

  // A failed attempt only: not eligible.
  r = evaluateCompletion({ lessons, quizzes, progress: [done('l1', 1), done('l2', 2)], attempts: [attempt(false, 3)] });
  assert.equal(r.eligible, false);
  assert.equal(r.quizzesPassed, 0);

  // A missing lesson: not eligible.
  r = evaluateCompletion({ lessons, quizzes, progress: [done('l1', 1)], attempts: [attempt(true, 3)] });
  assert.equal(r.eligible, false);
  assert.equal(r.lessonsDone, 1);

  // Progress on a lesson that is not in the published set is ignored.
  r = evaluateCompletion({ lessons, quizzes: [], progress: [done('l1', 1), done('gone', 2)], attempts: [] });
  assert.equal(r.lessonsDone, 1);

  // No quizzes needed; no lessons never completes.
  assert.equal(evaluateCompletion({ lessons, quizzes: [], progress: [done('l1', 1), done('l2', 1)], attempts: [] }).eligible, true);
  assert.equal(evaluateCompletion({ lessons: [], quizzes: [], progress: [], attempts: [] }).eligible, false);
});

const { isAllowedUpload, sanitizeFilename, formatBytes, extensionOf } = require('../../utils/files');
const { parseGrade } = require('../../utils/grading');
const { parseLocalDateTime, toInputValue } = require('../../utils/dates');

test('upload type allow-list accepts documents and rejects anything executable in a browser', () => {
  for (const ok of ['a.pdf', 'Report.DOCX', 'x.png', 'notes.md', 'data.csv', 'bundle.zip']) {
    assert.equal(isAllowedUpload(ok), true, ok);
  }
  for (const bad of ['a.html', 'a.htm', 'a.svg', 'a.js', 'a.exe', 'a.php', 'a.pdf.exe', 'noextension', '.pdf.', '']) {
    assert.equal(isAllowedUpload(bad), false, bad);
  }
  assert.equal(extensionOf('Archive.TAR.GZ'), '.gz');
});

test('sanitizeFilename strips paths and unsafe characters, keeps unicode', () => {
  assert.equal(sanitizeFilename('../../etc/passwd'), 'passwd');
  assert.equal(sanitizeFilename('C:\\Users\\me\\essay.docx'), 'essay.docx');
  assert.equal(sanitizeFilename('a<b>:"c|d?.pdf'), 'a_b___c_d_.pdf');
  assert.equal(sanitizeFilename('..'), 'file');
  assert.equal(sanitizeFilename(''), 'file');
  assert.equal(sanitizeFilename('bad\u0000name\n.txt'), 'bad_name_.txt');
  // UTF-8 bytes delivered as latin1 (how multipart parsers present them).
  const asLatin1 = Buffer.from('résumé.pdf', 'utf8').toString('latin1');
  assert.equal(sanitizeFilename(asLatin1), 'résumé.pdf');
  const long = `${'a'.repeat(300)}.pdf`;
  const out = sanitizeFilename(long);
  assert.equal(out.length, 150);
  assert.ok(out.endsWith('.pdf'));
});

test('formatBytes', () => {
  assert.equal(formatBytes(0), '0 B');
  assert.equal(formatBytes(1536), '1.5 KB');
  assert.equal(formatBytes(2 * 1024 * 1024), '2.0 MB');
  assert.equal(formatBytes(-1), '');
});

const {
  GRADE_LEVELS,
  getSubjectsForGrade,
  isSubjectForGrade,
  getSubjectMetadata,
  getSubjectsForGradeAndStrand,
  isSubjectForGradeAndStrand,
  SHS_STRAND_VALUES,
  SUBJECTS_BY_GRADE,
  CORE_SUBJECTS,
  APPLIED_SUBJECTS,
  TVL_SUBJECTS,
} = require('../../utils/subjects');

test('ALS subject catalog provides Grade 7-12 restrictions and subject codes', () => {
  assert.deepEqual(GRADE_LEVELS, [7, 8, 9, 10, 11, 12]);
  assert.equal(isSubjectForGrade(7, 'Mathematics'), true);
  assert.equal(isSubjectForGrade(11, 'Mathematics'), false);
  assert.equal(isSubjectForGrade(11, 'General Mathematics'), true);

  const grade11 = getSubjectsForGrade(11);
  assert.equal(grade11.length > CORE_SUBJECTS.length, true);
  assert.equal(CORE_SUBJECTS.length, 16);
  assert.equal(APPLIED_SUBJECTS.length, 8);
  assert.equal(TVL_SUBJECTS.length, 3);

  const metadata = getSubjectMetadata(11, 'General Mathematics');
  assert.match(metadata.code, /^ALS-SHS-G11-CORE-/);
  assert.equal(metadata.learningStrand, 'LS3MP');
});

test('Senior high subject choices include common subjects and only matching strand subjects', () => {
  const allStrands = getSubjectsForGradeAndStrand(11, 'ALL');
  const stem = getSubjectsForGradeAndStrand(11, 'STEM');
  const abm = getSubjectsForGradeAndStrand(11, 'ABM');

  assert.ok(allStrands.includes('General Mathematics'));
  assert.ok(!allStrands.includes('Pre-Calculus'));
  assert.ok(stem.includes('Pre-Calculus'));
  assert.ok(!stem.includes('Business Finance'));
  assert.ok(abm.includes('Business Finance'));
  assert.equal(isSubjectForGradeAndStrand(11, 'Business Finance', 'STEM'), false);
  assert.equal(isSubjectForGradeAndStrand(7, 'Mathematics', ''), true);
});

test('Demo catalog has three substantial subject-specific lessons for every subject', () => {
  const { catalogCourseFor } = require('../../scripts/seed');
  const subjects = [...new Set(Object.values(SUBJECTS_BY_GRADE).flat())];

  for (const subject of subjects) {
    const gradeLevel = SUBJECTS_BY_GRADE[7].includes(subject) ? 7 : 11;
    const strand = gradeLevel < 11
      ? ''
      : SHS_STRAND_VALUES.find((candidate) =>
        isSubjectForGradeAndStrand(gradeLevel, subject, candidate)
      );
    const course = catalogCourseFor(gradeLevel, subject, strand);

    assert.equal(course.lessons.length, 3, subject);
    assert.equal(new Set(course.lessons.map((lesson) => lesson.title)).size, 3, subject);
    for (const [index, lesson] of course.lessons.entries()) {
      assert.match(lesson.title, /^Module [1-3]: /, subject);
      assert.ok(lesson.content.length >= 20000, `${subject}: ${lesson.title} should contain a long-form lesson`);
      assert.ok(lesson.content.length <= 50000, `${subject}: ${lesson.title} must fit the lesson content limit`);
      assert.ok(lesson.content.includes(lesson.title.replace(/^Module \d+: /, '')), subject);
      assert.equal((lesson.content.match(/^Part \d{2}:/gm) || []).length, 24);
      assert.equal(lesson.quiz.title, `${subject}: Module ${index + 1} check`);
    }
  }
});

test('Demo accounts include teachers and learner examples across grades and SHS strands', () => {
  const { demoUsers, catalogCourseFor } = require('../../scripts/seed');
  const { teachingLevelForGrade } = require('../../utils/subjects');
  const accounts = demoUsers();
  const teachers = accounts.filter((account) => account.role === 'teacher');
  const teachersByKey = new Map(teachers.map((teacher) => [teacher.key, teacher]));
  const learners = accounts.filter((account) => account.role === 'learner');
  const sampleLearners = learners.filter((learner) => learner.key.startsWith('sampleLearner'));

  assert.equal(teachers.length, 9);
  assert.equal(new Set(teachers.map((teacher) => teacher.name)).size, teachers.length);
  assert.ok(teachers.every((teacher) => !teacher.name.startsWith('Demo Teacher')));
  assert.equal(sampleLearners.length, 120);
  assert.ok(learners.length >= 100);
  assert.equal(new Set(learners.map((learner) => learner.email)).size, learners.length);
  assert.equal(new Set(sampleLearners.map((learner) => learner.name)).size, sampleLearners.length);
  assert.ok(sampleLearners.every((learner) => !learner.name.startsWith('Sample Learner ')));
  assert.ok(sampleLearners.every((learner) => learner.teacher));
  assert.ok(learners.every((learner) =>
    teachersByKey.get(learner.teacher).teachingLevel === teachingLevelForGrade(learner.gradeLevel)
  ));
  for (const [gradeLevel, subjects] of Object.entries(SUBJECTS_BY_GRADE)) {
    const levelOwners = new Set(subjects.map((subject) => {
      const grade = Number(gradeLevel);
      const strand = grade < 11
        ? ''
        : getSubjectsForGradeAndStrand(grade, 'ALL').includes(subject)
          ? 'ALL'
          : SHS_STRAND_VALUES.find((candidate) => isSubjectForGradeAndStrand(grade, subject, candidate));
      return catalogCourseFor(grade, subject, strand).teacher;
    }));
    assert.ok(levelOwners.size > 1, `Grade ${gradeLevel} subjects should be spread across teachers`);
    for (const key of levelOwners) {
      assert.equal(
        teachersByKey.get(key).teachingLevel,
        teachingLevelForGrade(gradeLevel),
        `Grade ${gradeLevel} course owner ${key} should match the teaching level`
      );
    }
  }
  assert.deepEqual(
    [...new Set(learners.map((learner) => learner.gradeLevel))].sort((a, b) => a - b),
    [7, 8, 9, 10, 11, 12]
  );
  for (const strand of ['STEM', 'ABM', 'HUMSS', 'TVL', 'GAS', 'ARTS_DESIGN', 'SPORTS']) {
    assert.ok(learners.some((learner) => learner.seniorHighStrand === strand), strand);
  }
});

test('parseGrade accepts 0..max with one decimal and rejects the rest', () => {
  assert.deepEqual(parseGrade('85', 100), { value: 85 });
  assert.deepEqual(parseGrade('0', 100), { value: 0 });
  assert.deepEqual(parseGrade('72.5', 100), { value: 72.5 });
  assert.deepEqual(parseGrade('100', 100), { value: 100 });
  for (const bad of ['101', '-1', '1e2', '12.55', 'abc', '', ' ', undefined, '7.']) {
    assert.ok(parseGrade(bad, 100).error, String(bad));
  }
  assert.ok(parseGrade('21', 20).error);
});

test('due date parsing round-trips and rejects impossible dates', () => {
  assert.deepEqual(parseLocalDateTime(''), { value: null });
  assert.deepEqual(parseLocalDateTime(undefined), { value: null });
  const r = parseLocalDateTime('2026-12-01T17:30');
  assert.equal(toInputValue(r.value), '2026-12-01T17:30');
  for (const bad of ['2026-02-30T10:00', '2026-13-01T10:00', 'tomorrow', '2026-12-01', '2026-12-01T25:00']) {
    assert.ok(parseLocalDateTime(bad).error, bad);
  }
  assert.equal(toInputValue(null), '');
});
