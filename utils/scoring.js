'use strict';

/**
 * Server-side scoring of a quiz attempt. Answers are read by question id
 * (`answers[<questionId>]=<choiceIndex>`), so unanswered questions can never
 * shift other answers onto the wrong question. Pure; no dependencies.
 *
 * @param {Array<{_id: any, prompt: string, choices: string[], correctIndex: number}>} questions
 * @param {object} submitted  the parsed `answers` field from the request body
 */
function scoreAttempt(questions, submitted) {
  const source = submitted && typeof submitted === 'object' && !Array.isArray(submitted) ? submitted : {};
  const errors = [];
  const answers = [];
  const selected = {};
  let score = 0;

  questions.forEach((question, index) => {
    const id = String(question._id);
    const raw = Object.prototype.hasOwnProperty.call(source, id) ? source[id] : undefined;
    const choice = typeof raw === 'string' && /^\d{1,2}$/.test(raw) ? Number(raw) : NaN;

    if (!Number.isInteger(choice) || choice >= question.choices.length) {
      errors.push(`Question ${index + 1}: choose an answer.`);
      return;
    }

    const isCorrect = choice === question.correctIndex;
    if (isCorrect) score += 1;
    selected[id] = choice;
    answers.push({
      prompt: question.prompt,
      choices: question.choices.slice(),
      selectedIndex: choice,
      correctIndex: question.correctIndex,
      isCorrect,
    });
  });

  const total = questions.length;
  const percent = total > 0 ? Math.round((score / total) * 100) : 0;
  return { answers, score, total, percent, errors, selected };
}

module.exports = { scoreAttempt };
