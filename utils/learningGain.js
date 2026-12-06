'use strict';

/**
 * Pure rules for the pre-test / post-test comparison shown to teachers and
 * learners.
 *
 *  - pre-test score  = the FIRST attempt (what the learner knew before the course)
 *  - post-test score = the BEST attempt (what the learner can do after the course)
 *  - gain            = post - pre, in percentage points
 *
 * Attempts are `{ percent, submittedAt }` rows. Scores are null until the
 * learner has taken the test.
 */
function learningGain(preAttempts = [], postAttempts = []) {
  let pre = null;
  if (preAttempts.length) {
    const first = [...preAttempts].sort((a, b) => new Date(a.submittedAt) - new Date(b.submittedAt))[0];
    pre = first.percent;
  }
  let post = null;
  if (postAttempts.length) post = Math.max(...postAttempts.map((attempt) => attempt.percent));

  const gain = pre !== null && post !== null ? post - pre : null;
  return { pre, post, gain, label: gainLabel(gain) };
}

function gainLabel(gain) {
  if (gain === null) return 'Not yet measured';
  if (gain >= 20) return 'Strong improvement';
  if (gain > 0) return 'Improved';
  if (gain === 0) return 'No change';
  return 'Needs support';
}

module.exports = { learningGain, gainLabel };
