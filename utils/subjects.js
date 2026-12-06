'use strict';

const GRADE_LEVELS = Object.freeze([7, 8, 9, 10, 11, 12]);
const TEACHING_LEVELS = Object.freeze({
  'junior-high': 'Junior High (Grades 7–10)',
  'senior-high': 'Senior High (Grades 11–12)',
});

function teachingLevelForGrade(gradeLevel) {
  const grade = Number(gradeLevel);
  if (grade >= 7 && grade <= 10) return 'junior-high';
  if (grade === 11 || grade === 12) return 'senior-high';
  return '';
}

function teacherCanTeachGrade(teacher, gradeLevel) {
  return teacher && teacher.role === 'teacher' &&
    teacher.teachingLevel === teachingLevelForGrade(gradeLevel);
}

const JUNIOR_HIGH_SUBJECTS = Object.freeze([
  'Mathematics',
  'Filipino',
  'English',
  'Araling Panlipunan',
  'MAPEH',
  'TLE',
  'Science',
  'Values Education',
]);

const SENIOR_HIGH_SUBJECTS = Object.freeze([
  'Oral Communication in Context',
  'Reading and Writing Skills',
  'Komunikasyon at Pananaliksik sa Wika at Kulturang Pilipino',
  "Pagbasa at Pagsusuri ng Iba't Ibang Teksto Tungo sa Pananaliksik",
  '21st Century Literature from the Philippines and the World',
  'Contemporary Philippine Arts from the Regions',
  'Media and Information Literacy',
  'General Mathematics',
  'Statistics and Probability',
  'Earth and Life Science',
  'Physical Science',
  'Personal Development',
  'Understanding Culture, Society and Politics',
  'Introduction to the Philosophy of the Human Person',
  'Physical Education and Health',
  'Empowerment Technologies',
  'Entrepreneurship',
  'Research in Daily Life 1',
  'Research in Daily Life 2',
  'Filipino sa Piling Larangan',
  'English for Academic and Professional Purposes',
  'Applied Economics',
  'Business Math',
  'Organization and Management',
  'Principles of Marketing',
  'Work Immersion',
  'Bread and Pastry Production NC II',
  'Cookery NC II',
  'Computer Systems Servicing NC II',
  'Pre-Calculus',
  'Basic Calculus',
  'General Biology 1',
  'General Biology 2',
  'General Physics 1',
  'General Physics 2',
  'General Chemistry 1',
  'General Chemistry 2',
  'Business Finance',
  'Fundamentals of Accountancy, Business and Management 1',
  'Fundamentals of Accountancy, Business and Management 2',
  'Business Enterprise Simulation',
  'Creative Writing / Malikhaing Pagsulat',
  'Creative Nonfiction',
  'Disciplines and Ideas in the Social Sciences',
  'Disciplines and Ideas in the Applied Social Sciences',
  'Community Engagement, Solidarity, and Citizenship',
  'Humanities 1',
  'Humanities 2',
  'Social Science 1',
  'Social Science 2',
  'Creative Industries I: Arts and Design Appreciation and Production',
  'Creative Industries II: Performing Arts',
  'Sports Officiating and Activity Management',
  'Fitness, Sports and Recreation Leadership',
  'Coaching and Officiating',
]);

const SUBJECTS_BY_GRADE = Object.freeze({
  7: JUNIOR_HIGH_SUBJECTS,
  8: JUNIOR_HIGH_SUBJECTS,
  9: JUNIOR_HIGH_SUBJECTS,
  10: JUNIOR_HIGH_SUBJECTS,
  11: SENIOR_HIGH_SUBJECTS,
  12: SENIOR_HIGH_SUBJECTS,
});

function getSubjectsForGrade(gradeLevel) {
  return SUBJECTS_BY_GRADE[gradeLevel] || [];
}

function isSubjectForGrade(gradeLevel, subject) {
  return getSubjectsForGrade(Number(gradeLevel)).includes(subject);
}

const JHS_STRANDS = Object.freeze({
  Mathematics: 'LS3MP',
  Filipino: 'LS1CS',
  English: 'LS1CS',
  'Araling Panlipunan': 'LS5US',
  MAPEH: 'LS4LC',
  TLE: 'LS4LC',
  Science: 'LS2SC',
  'Values Education': 'LS5US',
});

const CORE_SUBJECTS = Object.freeze([
  'Oral Communication in Context',
  'Reading and Writing Skills',
  'Komunikasyon at Pananaliksik sa Wika at Kulturang Pilipino',
  "Pagbasa at Pagsusuri ng Iba't Ibang Teksto Tungo sa Pananaliksik",
  '21st Century Literature from the Philippines and the World',
  'Contemporary Philippine Arts from the Regions',
  'Media and Information Literacy',
  'General Mathematics',
  'Statistics and Probability',
  'Earth and Life Science',
  'Physical Science',
  'Personal Development',
  'Understanding Culture, Society and Politics',
  'Introduction to the Philosophy of the Human Person',
  'Physical Education and Health',
  'Empowerment Technologies',
]);

const APPLIED_SUBJECTS = Object.freeze([
  'English for Academic and Professional Purposes',
  'Filipino sa Piling Larangan',
  'Applied Economics',
  'Entrepreneurship',
  'Business Math',
  'Organization and Management',
  'Principles of Marketing',
  'Work Immersion',
]);

const TVL_SUBJECTS = Object.freeze([
  'Bread and Pastry Production NC II',
  'Cookery NC II',
  'Computer Systems Servicing NC II',
]);

const SHS_STRANDS = Object.freeze({
  ALL: 'All strands (common subjects)',
  STEM: 'STEM',
  ABM: 'ABM',
  HUMSS: 'HUMSS',
  GAS: 'GAS',
  TVL: 'TVL',
  ARTS_DESIGN: 'Arts and Design',
  SPORTS: 'Sports',
});

const SHS_STRAND_VALUES = Object.freeze(Object.keys(SHS_STRANDS));
const SHS_COMMON_SUBJECTS = Object.freeze([
  ...CORE_SUBJECTS,
  'English for Academic and Professional Purposes',
  'Filipino sa Piling Larangan',
  'Research in Daily Life 1',
  'Research in Daily Life 2',
]);

const SHS_STRAND_SUBJECTS = Object.freeze({
  STEM: Object.freeze([
    'Pre-Calculus', 'Basic Calculus', 'General Biology 1', 'General Biology 2',
    'General Physics 1', 'General Physics 2', 'General Chemistry 1', 'General Chemistry 2',
  ]),
  ABM: Object.freeze([
    'Applied Economics', 'Business Math', 'Organization and Management', 'Principles of Marketing',
    'Entrepreneurship', 'Business Finance',
    'Fundamentals of Accountancy, Business and Management 1',
    'Fundamentals of Accountancy, Business and Management 2', 'Business Enterprise Simulation',
  ]),
  HUMSS: Object.freeze([
    'Applied Economics', 'Creative Writing / Malikhaing Pagsulat', 'Creative Nonfiction',
    'Disciplines and Ideas in the Social Sciences', 'Disciplines and Ideas in the Applied Social Sciences',
    'Community Engagement, Solidarity, and Citizenship',
  ]),
  GAS: Object.freeze([
    'Applied Economics', 'Entrepreneurship', 'Humanities 1', 'Humanities 2',
    'Social Science 1', 'Social Science 2',
  ]),
  TVL: Object.freeze([
    'Entrepreneurship', 'Work Immersion', ...TVL_SUBJECTS,
  ]),
  ARTS_DESIGN: Object.freeze([
    'Creative Writing / Malikhaing Pagsulat', 'Creative Nonfiction',
    'Creative Industries I: Arts and Design Appreciation and Production',
    'Creative Industries II: Performing Arts',
  ]),
  SPORTS: Object.freeze([
    'Sports Officiating and Activity Management',
    'Fitness, Sports and Recreation Leadership',
    'Coaching and Officiating',
  ]),
});

function getSubjectsForGradeAndStrand(gradeLevel, strand) {
  const grade = Number(gradeLevel);
  if (grade < 11 || grade > 12) return getSubjectsForGrade(grade);
  if (!SHS_STRAND_VALUES.includes(strand)) return [];
  const specific = strand === 'ALL' ? [] : SHS_STRAND_SUBJECTS[strand] || [];
  return [...new Set([...SHS_COMMON_SUBJECTS, ...specific])];
}

function isSubjectForGradeAndStrand(gradeLevel, subject, strand) {
  const grade = Number(gradeLevel);
  if (grade < 11 || grade > 12) return isSubjectForGrade(grade, subject);
  return getSubjectsForGradeAndStrand(grade, strand).includes(subject);
}

function strandForSubject(subject) {
  for (const [strand, subjects] of Object.entries(SHS_STRAND_SUBJECTS)) {
    if (subjects.includes(subject)) return strand;
  }
  return '';
}

const SYSTEM_SUBJECT_CODE_PREFIX = 'ALS';

function subjectCodeFor(gradeLevel, subject, selectedStrand = '') {
  const grade = Number(gradeLevel);
  if (grade >= 7 && grade <= 10) {
    const index = JUNIOR_HIGH_SUBJECTS.indexOf(subject);
    if (index >= 0) return `${SYSTEM_SUBJECT_CODE_PREFIX}-JHS-G${grade}-LS${index + 1}-${String(index + 1).padStart(2, '0')}`;
  }

  if (grade === 11 || grade === 12) {
    const index = SENIOR_HIGH_SUBJECTS.indexOf(subject);
    if (index >= 0) {
      const strand = selectedStrand !== 'ALL' &&
        SHS_STRAND_SUBJECTS[selectedStrand] &&
        SHS_STRAND_SUBJECTS[selectedStrand].includes(subject)
        ? selectedStrand
        : strandForSubject(subject);
      const category = CORE_SUBJECTS.includes(subject)
        ? 'CORE'
        : TVL_SUBJECTS.includes(subject)
          ? 'TVL'
          : strand || 'APPLIED';
      return `${SYSTEM_SUBJECT_CODE_PREFIX}-SHS-G${grade}-${category}-${String(index + 1).padStart(2, '0')}`;
    }
  }
  return '';
}

function learningStrandFor(gradeLevel, subject) {
  if (Number(gradeLevel) >= 7 && Number(gradeLevel) <= 10) {
    return JHS_STRANDS[subject] || '';
  }

  if (CORE_SUBJECTS.includes(subject) || APPLIED_SUBJECTS.includes(subject) || TVL_SUBJECTS.includes(subject)) {
    if (subject === 'General Mathematics' || subject === 'Statistics and Probability' || subject === 'Business Math') return 'LS3MP';
    if (subject.includes('Science') || subject === 'Earth and Life Science' || subject === 'Physical Science') return 'LS2SC';
    if (subject.includes('Communication') || subject.includes('Reading') || subject.includes('Literature') || subject.includes('Wika') || subject.includes('Pagsusuri') || subject.includes('English') || subject.includes('Filipino')) return 'LS1CS';
    if (TVL_SUBJECTS.includes(subject) || subject === 'Work Immersion' || subject === 'Empowerment Technologies') return 'LS4LC';
    if (subject === 'Personal Development' || subject === 'Understanding Culture, Society and Politics') return 'LS5US';
  }
  return 'LS4LC';
}

function getSubjectMetadata(gradeLevel, subject, strand) {
  if (strand && !isSubjectForGradeAndStrand(gradeLevel, subject, strand)) return null;
  if (!isSubjectForGrade(gradeLevel, subject)) return null;
  return {
    name: subject,
    code: subjectCodeFor(gradeLevel, subject, strand),
    learningStrand: learningStrandFor(gradeLevel, subject),
    seniorHighStrand: strand || '',
  };
}

/** The six ALS learning strands (codes are what the database stores). */
const LEARNING_STRANDS = Object.freeze({
  LS1CS: 'LS1 Communication Skills',
  LS2SC: 'LS2 Scientific Literacy and Critical Thinking',
  LS3MP: 'LS3 Mathematical and Problem Solving Skills',
  LS4LC: 'LS4 Life and Career Skills',
  LS5US: 'LS5 Understanding the Self and Society',
  LS6DL: 'LS6 Digital Citizenship',
});

/** Readable name for a strand code; unknown or empty codes are returned as they are. */
function strandLabel(code) {
  return LEARNING_STRANDS[code] || code || '';
}

module.exports = {
  LEARNING_STRANDS,
  strandLabel,
  GRADE_LEVELS,
  TEACHING_LEVELS,
  teachingLevelForGrade,
  teacherCanTeachGrade,
  SUBJECTS_BY_GRADE,
  getSubjectsForGrade,
  isSubjectForGrade,
  SHS_STRANDS,
  SHS_STRAND_VALUES,
  getSubjectsForGradeAndStrand,
  isSubjectForGradeAndStrand,
  subjectCodeFor,
  learningStrandFor,
  getSubjectMetadata,
  CORE_SUBJECTS,
  APPLIED_SUBJECTS,
  TVL_SUBJECTS,
};
