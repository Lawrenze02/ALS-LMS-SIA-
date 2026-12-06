/* Quiz builder: add/remove questions and choices, keeping field names in the
 * questions[i][...] shape that utils/quizForm.js parses. */
(function () {
  'use strict';

  var form = document.querySelector('[data-quiz-builder]');
  if (!form) return;

  var list = form.querySelector('[data-questions]');
  var template = document.getElementById('question-template');
  var MAX_CHOICES = 6;
  var MAX_QUESTIONS = 50;

  // Renumber every field so indexes are contiguous after adds/removes.
  function renumber() {
    var questions = list.querySelectorAll('[data-question]');
    questions.forEach(function (question, qi) {
      var number = question.querySelector('[data-q-number]');
      if (number) number.textContent = String(qi + 1);

      var prompt = question.querySelector('textarea');
      if (prompt) prompt.name = 'questions[' + qi + '][prompt]';

      question.querySelectorAll('[data-choice]').forEach(function (choice, ci) {
        var radio = choice.querySelector('input[type="radio"]');
        var text = choice.querySelector('input[type="text"]');
        var remove = choice.querySelector('[data-remove-choice]');
        if (radio) {
          radio.name = 'questions[' + qi + '][correctIndex]';
          radio.value = String(ci);
          radio.setAttribute('aria-label', 'Mark choice ' + (ci + 1) + ' as the correct answer');
        }
        if (text) {
          text.name = 'questions[' + qi + '][choices][' + ci + ']';
          text.placeholder = 'Answer choice ' + (ci + 1);
          text.setAttribute('aria-label', 'Answer choice ' + (ci + 1));
        }
        if (remove) remove.setAttribute('aria-label', 'Remove choice ' + (ci + 1));
      });
    });

    var removeButtons = list.querySelectorAll('[data-remove-question]');
    removeButtons.forEach(function (button) {
      button.hidden = questions.length <= 1;
    });
    var addQuestion = form.querySelector('[data-add-question]');
    if (addQuestion) addQuestion.disabled = questions.length >= MAX_QUESTIONS;
  }

  form.addEventListener('click', function (event) {
    var target = event.target;

    if (target.closest('[data-add-question]')) {
      if (!template) return;
      list.appendChild(template.content.cloneNode(true));
      renumber();
      var added = list.querySelector('[data-question]:last-child textarea');
      if (added) added.focus();
      return;
    }

    var removeQuestion = target.closest('[data-remove-question]');
    if (removeQuestion) {
      if (list.querySelectorAll('[data-question]').length > 1) {
        removeQuestion.closest('[data-question]').remove();
        renumber();
      }
      return;
    }

    var addChoice = target.closest('[data-add-choice]');
    if (addChoice) {
      var question = addChoice.closest('[data-question]');
      var choices = question.querySelector('[data-choices]');
      var existing = choices.querySelectorAll('[data-choice]');
      if (existing.length >= MAX_CHOICES) return;
      choices.appendChild(existing[existing.length - 1].cloneNode(true));
      var fresh = choices.lastElementChild;
      fresh.querySelector('input[type="text"]').value = '';
      fresh.querySelector('input[type="radio"]').checked = false;
      renumber();
      fresh.querySelector('input[type="text"]').focus();
      return;
    }

    var removeChoice = target.closest('[data-remove-choice]');
    if (removeChoice) {
      var group = removeChoice.closest('[data-choices]');
      if (group.querySelectorAll('[data-choice]').length > 2) {
        removeChoice.closest('[data-choice]').remove();
        renumber();
      }
    }
  });

  renumber();
})();
