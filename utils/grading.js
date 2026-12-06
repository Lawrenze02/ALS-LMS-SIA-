'use strict';

/** Parses a grade typed into a form: 0 to max, at most one decimal place. */
function parseGrade(value, max) {
  const message = `Enter a grade between 0 and ${max} (one decimal place at most).`;
  if (typeof value !== 'string' || !/^\d{1,4}(\.\d)?$/.test(value.trim())) return { error: message };
  const number = Number(value.trim());
  if (number < 0 || number > max) return { error: message };
  return { value: number };
}

module.exports = { parseGrade };
