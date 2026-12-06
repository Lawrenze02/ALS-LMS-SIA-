'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { learningGain, gainLabel } = require('../../utils/learningGain');
const { strandLabel, LEARNING_STRANDS } = require('../../utils/subjects');

test('pre-test uses the first attempt, post-test the best attempt', () => {
  const g = learningGain(
    [{ percent: 60, submittedAt: '2026-01-05' }, { percent: 20, submittedAt: '2026-01-01' }],
    [{ percent: 55, submittedAt: '2026-02-01' }, { percent: 85, submittedAt: '2026-02-03' }]
  );
  assert.equal(g.pre, 20);
  assert.equal(g.post, 85);
  assert.equal(g.gain, 65);
  assert.equal(g.label, 'Strong improvement');
});

test('gain is null until both tests are taken', () => {
  assert.equal(learningGain([], []).gain, null);
  assert.equal(learningGain([{ percent: 40, submittedAt: '2026-01-01' }], []).gain, null);
  assert.equal(learningGain([], [{ percent: 70, submittedAt: '2026-01-01' }]).pre, null);
  assert.equal(learningGain([], []).label, 'Not yet measured');
});

test('gain labels', () => {
  assert.equal(gainLabel(5), 'Improved');
  assert.equal(gainLabel(0), 'No change');
  assert.equal(gainLabel(-10), 'Needs support');
  assert.equal(learningGain([{ percent: 80, submittedAt: 1 }], [{ percent: 60, submittedAt: 2 }]).gain, -20);
});

test('all six ALS learning strands have readable names', () => {
  assert.equal(Object.keys(LEARNING_STRANDS).length, 6);
  assert.equal(strandLabel('LS1CS'), 'LS1 Communication Skills');
  assert.equal(strandLabel(''), '');
  assert.equal(strandLabel('unknown'), 'unknown');
});
