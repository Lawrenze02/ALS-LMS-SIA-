'use strict';

/**
 * Parsing and validation of the quiz builder form. Pure functions, no
 * dependencies, so they can be unit-tested without a database.
 *
 * Form field names look like:
 *   questions[0][prompt]
 *   questions[0][choices][0] ... questions[0][choices][3]
 *   questions[0][correctIndex]        (index into the submitted choice fields)
 */

const LIMITS = Object.freeze({
  maxQuestions: 50,
  minChoices: 2,
  maxChoices: 6,
  maxChoiceFields: 12,
  promptMax: 500,
  choiceMax: 200,
  blankChoiceSlots: 4,
});

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** Normalises qs output (array, or object with numeric keys) to an array. */
function toArray(value) {
  if (value === undefined || value === null) return [];
  if (Array.isArray(value)) return value;
  if (isPlainObject(value)) {
    return Object.keys(value)
      .filter((key) => /^\d+$/.test(key))
      .sort((a, b) => Number(a) - Number(b))
      .map((key) => value[key]);
  }
  return [value];
}

/**
 * @returns {{
 *   questions: Array<{prompt: string, choices: string[], correctIndex: number}>,
 *   formQuestions: Array<{prompt: string, choices: string[], correctIndex: number}>,
 *   errors: string[]
 * }}
 *  - questions: cleaned data ready for Mongoose (blank choices removed).
 *  - formQuestions: what the user typed, for re-rendering the form.
 */
function parseQuestions(body) {
  const rawQuestions = toArray(body && body.questions);
  const errors = [];
  const questions = [];
  const formQuestions = [];

  if (rawQuestions.length === 0) errors.push('Add at least one question.');
  if (rawQuestions.length > LIMITS.maxQuestions) {
    errors.push(`A quiz can have at most ${LIMITS.maxQuestions} questions.`);
  }

  rawQuestions.slice(0, LIMITS.maxQuestions).forEach((raw, index) => {
    const number = index + 1;
    const source = isPlainObject(raw) ? raw : {};
    const prompt = typeof source.prompt === 'string' ? source.prompt.trim() : '';
    const rawChoices = toArray(source.choices)
      .slice(0, LIMITS.maxChoiceFields)
      .map((choice) => (typeof choice === 'string' ? choice : ''));
    const submittedCorrect = Number.parseInt(source.correctIndex, 10);

    const kept = [];
    rawChoices.forEach((choice, position) => {
      const text = choice.trim();
      if (text) kept.push({ text, position });
    });

    if (!prompt) errors.push(`Question ${number}: enter the question text.`);
    else if (prompt.length > LIMITS.promptMax) {
      errors.push(`Question ${number}: the text must be ${LIMITS.promptMax} characters or fewer.`);
    }
    if (kept.length < LIMITS.minChoices) {
      errors.push(`Question ${number}: provide at least ${LIMITS.minChoices} answer choices.`);
    }
    if (kept.length > LIMITS.maxChoices) {
      errors.push(`Question ${number}: at most ${LIMITS.maxChoices} answer choices are allowed.`);
    }
    if (kept.some((choice) => choice.text.length > LIMITS.choiceMax)) {
      errors.push(
        `Question ${number}: each answer choice must be ${LIMITS.choiceMax} characters or fewer.`
      );
    }

    const correctPosition = kept.findIndex((choice) => choice.position === submittedCorrect);
    if (correctPosition === -1) {
      errors.push(`Question ${number}: select which of the filled-in answers is correct.`);
    }

    questions.push({
      prompt,
      choices: kept.map((choice) => choice.text),
      correctIndex: correctPosition === -1 ? 0 : correctPosition,
    });

    const paddedChoices = rawChoices.slice();
    while (paddedChoices.length < LIMITS.blankChoiceSlots) paddedChoices.push('');
    formQuestions.push({
      prompt: typeof source.prompt === 'string' ? source.prompt : '',
      choices: paddedChoices,
      correctIndex: Number.isInteger(submittedCorrect) ? submittedCorrect : -1,
    });
  });

  return { questions, formQuestions, errors };
}

/** Converts stored questions into the shape used by the form partial. */
function toFormQuestions(questions) {
  return (questions || []).map((question) => {
    const choices = (question.choices || []).slice();
    while (choices.length < LIMITS.blankChoiceSlots) choices.push('');
    return {
      prompt: question.prompt || '',
      choices,
      correctIndex: Number.isInteger(question.correctIndex) ? question.correctIndex : -1,
    };
  });
}

/** One blank question for a brand-new quiz. */
function blankQuestion() {
  return {
    prompt: '',
    choices: Array.from({ length: LIMITS.blankChoiceSlots }, () => ''),
    correctIndex: -1,
  };
}

module.exports = { LIMITS, toArray, parseQuestions, toFormQuestions, blankQuestion };
