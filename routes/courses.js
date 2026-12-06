'use strict';

const express = require('express');
const courses = require('../controllers/courseController');
const lessons = require('../controllers/lessonController');
const quizzes = require('../controllers/quizController');
const enrollments = require('../controllers/enrollmentController');
const announcements = require('../controllers/announcementController');
const materials = require('../controllers/materialController');
const assignments = require('../controllers/assignmentController');
const { acceptFiles } = require('../middleware/upload');
const { requireAuth, requireRole } = require('../middleware/auth');
const { validateIdParam } = require('../utils/objectId');
const courseRules = require('../validators/course');
const lessonRules = require('../validators/lesson');
const quizRules = require('../validators/quiz');
const announcementRules = require('../validators/announcement');
const materialRules = require('../validators/material');
const assignmentRules = require('../validators/assignment');

const router = express.Router();
const staff = requireRole('teacher', 'admin');
const learner = requireRole('learner');

router.param('id', validateIdParam);
router.param('courseId', validateIdParam);
router.param('announcementId', validateIdParam);
router.param('enrollmentId', validateIdParam);

router.use(requireAuth);

router.get('/', courses.index);
router.get('/new', staff, courses.newForm);
router.post('/', staff, courseRules.course, courses.create);

router.get('/:id', courses.show);
router.get('/:id/edit', staff, courses.editForm);
router.post('/:id', staff, courseRules.course, courses.update);
router.post('/:id/delete', staff, courses.destroy);

// Enrolment (learners), certificate (learners), roster (staff).
router.post('/:id/enroll', learner, enrollments.enroll);
router.post('/:id/unenroll', learner, enrollments.unenroll);
router.get('/:id/certificate', learner, courses.certificate);
router.get('/:id/learners', staff, enrollments.roster);
router.post('/:id/enrollments/:enrollmentId/approve', staff, enrollments.approve);
router.post('/:id/enrollments/:enrollmentId/reject', staff, enrollments.reject);

// Materials and assignments (file uploads: the upload middleware runs before validation).
router.get('/:courseId/materials/new', staff, materials.newForm);
router.post('/:courseId/materials', staff, acceptFiles, materialRules.material, materials.create);
router.get('/:courseId/assignments/new', staff, assignments.newForm);
router.post('/:courseId/assignments', staff, acceptFiles, assignmentRules.assignment, assignments.create);

// Announcements are posted by the people who manage the course.
router.post('/:courseId/announcements', staff, announcementRules.announcement, announcements.create);
router.post('/:courseId/announcements/:announcementId/delete', staff, announcements.destroy);

// Lessons and quizzes are created inside a course.
router.get('/:courseId/lessons/new', staff, lessons.newForm);
router.post('/:courseId/lessons', staff, lessonRules.lesson, lessons.create);
router.get('/:courseId/quizzes/new', staff, quizzes.newForm);
router.post('/:courseId/quizzes', staff, quizRules.quiz, quizzes.create);

module.exports = router;
