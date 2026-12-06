/* Small progressive enhancements. Every page works without this file. */
(function () {
  'use strict';

  // Mobile navigation toggle (menu button and the dark backdrop both toggle the sidebar).
  var toggles = document.querySelectorAll('[data-nav-toggle]');
  var nav = document.getElementById('site-nav');
  if (toggles.length && nav) {
    var setOpen = function (open) {
      nav.classList.toggle('is-open', open);
      document.body.classList.toggle('nav-open', open);
      toggles.forEach(function (t) { if (t.tagName === 'BUTTON') t.setAttribute('aria-expanded', String(open)); });
    };
    toggles.forEach(function (toggle) {
      toggle.addEventListener('click', function () { setOpen(!nav.classList.contains('is-open')); });
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') setOpen(false);
    });
  }

  // Dismissible alerts.
  document.addEventListener('click', function (event) {
    var button = event.target.closest('[data-dismiss]');
    if (!button) return;
    var alert = button.closest('.alert');
    if (alert) alert.remove();
  });

  // Confirmation prompts for destructive forms.
  document.addEventListener('submit', function (event) {
    var message = event.target.getAttribute && event.target.getAttribute('data-confirm');
    if (message && !window.confirm(message)) event.preventDefault();
  });

  // Print buttons (certificate page).
  document.addEventListener('click', function (event) {
    if (event.target.closest('[data-print]')) window.print();
  });

  // Quiz taking: live "answered x of y" counter.
  var quizForm = document.querySelector('[data-quiz-form]');
  if (quizForm) {
    var counter = quizForm.querySelector('[data-answered-count]');
    var update = function () {
      var groups = quizForm.querySelectorAll('fieldset');
      var answered = 0;
      groups.forEach(function (group) {
        if (group.querySelector('input[type="radio"]:checked')) answered += 1;
      });
      if (counter) counter.textContent = answered + ' of ' + groups.length + ' answered';
    };
    quizForm.addEventListener('change', update);
    update();
  }

  // User form: only learners can have an assigned teacher.
  var roleSelect = document.querySelector('[data-role-select]');
  var learnerOnly = document.querySelectorAll('[data-learner-only]');
  var teacherOnly = document.querySelectorAll('[data-teacher-only]');
  var userGrade = document.querySelector('[data-user-grade]');
  var userStrand = document.querySelector('[data-user-strand]');
  var userStrandField = document.querySelector('[data-user-strand-field]');
  var assignedTeacher = document.querySelector('#assignedTeacher');
  var teachingLevelSelect = document.querySelector('[data-teaching-level]');
  if (roleSelect && (learnerOnly.length || teacherOnly.length)) {
    var sync = function () {
      learnerOnly.forEach(function (field) {
        field.hidden = roleSelect.value !== 'learner';
      });
      teacherOnly.forEach(function (field) {
        field.hidden = roleSelect.value !== 'teacher';
      });
      if (teachingLevelSelect) {
        teachingLevelSelect.required = roleSelect.value === 'teacher';
        if (roleSelect.value !== 'teacher') teachingLevelSelect.value = '';
      }
      if (userStrandField && userGrade && userStrand) {
        var needsStrand = roleSelect.value === 'learner' && ['11', '12'].indexOf(userGrade.value) !== -1;
        userStrandField.hidden = !needsStrand;
        userStrand.required = needsStrand;
        if (!needsStrand) userStrand.value = '';
      }
      if (assignedTeacher && userGrade) {
        var learnerLevel = ['11', '12'].indexOf(userGrade.value) !== -1 ? 'senior-high' : 'junior-high';
        Array.prototype.forEach.call(assignedTeacher.options, function (option) {
          if (!option.value) return;
          var available = option.getAttribute('data-teaching-level') === learnerLevel;
          option.hidden = !available;
          option.disabled = !available;
        });
        var selectedOption = assignedTeacher.options[assignedTeacher.selectedIndex];
        if (selectedOption && selectedOption.value && selectedOption.disabled) assignedTeacher.value = '';
      }
    };
    roleSelect.addEventListener('change', sync);
    if (userGrade) userGrade.addEventListener('change', sync);
    sync();
  }

  // Grade 11-12 learners choose a strand at registration.
  var registerGrade = document.querySelector('[data-register-grade]');
  var registerStrand = document.querySelector('[data-register-strand]');
  var registerStrandField = document.querySelector('[data-register-strand-field]');
  if (registerGrade && registerStrand && registerStrandField) {
    var syncRegistrationStrand = function () {
      var needsStrand = ['11', '12'].indexOf(registerGrade.value) !== -1;
      registerStrandField.hidden = !needsStrand;
      registerStrand.required = needsStrand;
      if (!needsStrand) registerStrand.value = '';
    };
    registerGrade.addEventListener('change', syncRegistrationStrand);
    syncRegistrationStrand();
  }

  // Staff grade changes also set a strand when moving a learner to SHS.
  var gradeStrandGrade = document.querySelector('[data-grade-strand-grade]');
  var gradeStrand = document.querySelector('[data-grade-strand-select]');
  var gradeStrandField = document.querySelector('[data-grade-strand-field]');
  if (gradeStrandGrade && gradeStrand && gradeStrandField) {
    var syncGradeStrand = function () {
      var needsStrand = ['11', '12'].indexOf(gradeStrandGrade.value) !== -1;
      gradeStrandField.hidden = !needsStrand;
      gradeStrand.required = needsStrand;
      if (!needsStrand) gradeStrand.value = '';
    };
    gradeStrandGrade.addEventListener('change', syncGradeStrand);
    syncGradeStrand();
  }

  // Course subject choices follow both grade and senior-high strand.
  var courseGrade = document.querySelector('[data-course-grade]');
  var courseSubject = document.querySelector('[data-course-subject]');
  if (courseGrade && courseSubject) {
    var courseOwner = document.querySelector('#owner');
    var courseStrand = document.querySelector('[data-course-strand-select]');
    var courseStrandField = document.querySelector('[data-course-strand-field]');
    var syncSubjects = function () {
      var selected = courseSubject.value;
      var isSeniorHigh = ['11', '12'].indexOf(courseGrade.value) !== -1;
      if (courseStrand && courseStrandField) {
        courseStrandField.hidden = !isSeniorHigh;
        courseStrand.required = isSeniorHigh;
        if (!isSeniorHigh) courseStrand.value = '';
      }
      var selectedIndex = -1;
      Array.prototype.forEach.call(courseSubject.options, function (option) {
        if (!option.value) return;
        var available = option.getAttribute('data-grade') === courseGrade.value &&
          (!isSeniorHigh || option.getAttribute('data-shs-strand') === courseStrand.value);
        option.hidden = !available;
        option.disabled = !available;
        if (available && option.value === selected && selectedIndex === -1) {
          selectedIndex = Array.prototype.indexOf.call(courseSubject.options, option);
        }
      });
      if (selectedIndex === -1) courseSubject.value = '';
      else courseSubject.selectedIndex = selectedIndex;
    };
    var syncOwner = function () {
      if (!courseOwner) return;
      var level = ['11', '12'].indexOf(courseGrade.value) !== -1 ? 'senior-high' : 'junior-high';
      var firstAvailable = null;
      Array.prototype.forEach.call(courseOwner.options, function (option) {
        if (!option.value) return;
        var available = option.getAttribute('data-owner-role') === 'admin' ||
          option.getAttribute('data-teaching-level') === level;
        option.hidden = !available;
        option.disabled = !available;
        if (available && !firstAvailable) firstAvailable = option;
      });
      var selected = courseOwner.options[courseOwner.selectedIndex];
      if (selected && selected.disabled && firstAvailable) courseOwner.value = firstAvailable.value;
    };
    courseGrade.addEventListener('change', syncSubjects);
    courseGrade.addEventListener('change', syncOwner);
    if (courseStrand) courseStrand.addEventListener('change', syncSubjects);
    syncSubjects();
    syncOwner();
  }
})();
