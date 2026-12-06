'use strict';

const pad = (n) => String(n).padStart(2, '0');

/**
 * Parses the value of an <input type="datetime-local"> ("2026-12-01T17:30").
 * Empty means "no date" ({ value: null }). The time is read in the server's
 * time zone, the same zone it is displayed in.
 */
function parseLocalDateTime(value) {
  if (typeof value !== 'string' || value.trim() === '') return { value: null };
  const error = 'Enter a valid due date and time.';
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());
  if (!m) return { error };
  const [year, month, day, hour, minute] = m.slice(1).map(Number);
  const date = new Date(year, month - 1, day, hour, minute);
  const valid =
    date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day &&
    date.getHours() === hour && date.getMinutes() === minute;
  return valid ? { value: date } : { error };
}

/** The reverse: a Date as the value of an <input type="datetime-local">. */
function toInputValue(date) {
  if (!date) return '';
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

module.exports = { parseLocalDateTime, toInputValue };
