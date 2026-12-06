'use strict';

const asyncHandler = require('../utils/asyncHandler');
const {
  GRADE_LEVELS,
  SUBJECTS_BY_GRADE,
  SHS_STRANDS,
  getSubjectsForGradeAndStrand,
  getSubjectMetadata,
  CORE_SUBJECTS,
  APPLIED_SUBJECTS,
  TVL_SUBJECTS,
} = require('../utils/subjects');

exports.index = asyncHandler(async (req, res) => {
  const learner = req.user.role === 'learner';
  const visibleGrades = learner ? [Number(req.user.gradeLevel)] : GRADE_LEVELS;
  const strand = req.user.seniorHighStrand || 'ALL';
  const grades = visibleGrades.map((grade) => ({
    grade,
    subjects: (
      learner
        ? getSubjectsForGradeAndStrand(grade, strand)
        : SUBJECTS_BY_GRADE[grade]
    ).map((subject) => getSubjectMetadata(grade, subject, learner && grade >= 11 ? strand : '')),
  }));
  res.render('subjects/index', {
    title: 'ALS Subject Catalog',
    grades,
    learner,
    seniorHighStrandLabel: SHS_STRANDS[strand] || '',
    coreCount: CORE_SUBJECTS.length,
    appliedCount: APPLIED_SUBJECTS.length,
    tvlCount: TVL_SUBJECTS.length,
  });
});
