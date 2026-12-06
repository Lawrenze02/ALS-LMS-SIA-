# LearnHub

A small learning management system built with **Node.js, Express, MongoDB (Mongoose) and server-rendered EJS**. No frontend framework: plain HTML, CSS and a little browser JavaScript.

## Features

**Learning**
- Course catalogue with **title search**; courses are draft / published / archived
- **Enrolment**: learners request to join published courses, and the course teacher approves or declines requests before course activities become available; leaving keeps progress and results
- **Year levels and subjects**: learners select Grades 7–12; Grade 11–12 learners also choose a strand (STEM, ABM, HUMSS, GAS, TVL, Arts and Design, or Sports). The catalogue shows common subjects and courses for their selected strand. Course creation filters subjects by grade and strand, with server-side validation. Grades 7–10 use the Junior High School subject set. Each subject course includes three original, long-form text modules and a quiz for each module.
- **Teacher levels**: Junior High teachers can only be assigned to Grades 7–10 learners and courses; Senior High teachers can only be assigned to Grades 11–12 learners and courses. Elementary grades are not part of this app's current Grade 7–12 curriculum.
- **Single adviser per learner**: each learner has one `assignedTeacher` reference. Their adviser can see progress and quiz results across every enrolled subject and review that learner's submissions across courses; course ownership still controls shared course-content editing.
- Lessons with ordering, optional resource link, draft/published status, previous/next navigation
- **Progress tracking**: submit every published quiz attached to a lesson before marking it complete; view per-course and overall progress bars
- Multiple-choice **quizzes** with a configurable **pass mark** and **attempt limit**; instant server-side scoring, pass/fail result, per-question answer review, full attempt history
- **Certificate of completion** (printable / save as PDF) once every lesson is complete and every quiz is passed
- **Announcements** per course, shown to enrolled learners (course page and dashboard)
- **Course materials**: download files (documents, slides, spreadsheets, images, zips) and links that teachers post
- **Assignments**: see instructions, attachments, due date and points; **upload your work** (up to 5 files + comment), resubmit until graded, see late flag, grade and feedback; "To do" list on the dashboard

**ALS learning tools**
- Six ALS learning strands (LS1-LS6) shown on every course, with a catalogue filter
- Pre-test / post-test per course with a learning-gain report for learners and teachers

**Teaching**
- Course, lesson and quiz management with a dynamic quiz builder; draft → publish workflow
- **Course roster**: enrolled learners with lesson progress (teachers see only their assigned learners)
- Results and progress of assigned learners across their enrolled subjects; review and grade those learners' submissions across courses; per-quiz statistics (attempts, average score)
- Post and delete course announcements
- **Upload materials** (files and/or links, draft or published) and **create assignments** with attachments, due date and points
- **Grade submissions** with a score and written feedback, return work for resubmission; "Waiting for grading" list on the dashboard (assigned learners only)

**Administration**
- Create/edit users, change roles and teacher levels, assign/reassign learners only to teachers in the matching school level, see per-teacher assignment counts and unassigned learners, activate/deactivate accounts (takes effect immediately)
- Manage all courses and content, reassign course owners, view every result; dashboards for each role

**Accounts & security**
- Learner registration and sign in; Grade 11–12 learners select a strand during registration. Each new learner gets a unique, automatically generated six-digit activation code. An administrator shares it with the learner, and it can be used only once before learning features unlock.
- Learner profile displays grade level, enrolled subjects and course progress; name and grade changes are staff-managed, and password changes are not available on the profile page
- bcrypt password hashing, MongoDB-backed sessions, CSRF protection, role- and ownership-based access control, input validation/sanitising, rate-limited sign-in, safe error pages

The learner-to-adviser relationship is already stored as a single `User.assignedTeacher` reference with an index; subject courses have their own content owner and are not student-teacher assignment records. No destructive data migration is needed for adviser assignments.

## Roles

| Role | Can do |
|------|--------|
| **Learner** | Activate account with an administrator-issued code, then browse and search published courses for their year level and (in Grade 11–12) strand, request enrollment, read lessons after teacher approval, mark them complete, take quizzes, earn certificates, see their own progress and results |
| **Teacher** | Create/edit/delete their own grade-level and strand-filtered subject courses, lessons, quizzes and announcements (draft or published); approve enrollment requests and view the roster, progress and results of learners **assigned to them** |
| **Administrator** | Manage all accounts (create, edit, change role, assign learners to teachers, set learner activation codes, change grade level, deactivate) and all content; view all results |

## Setup

Requires Node.js 20+ and a MongoDB server (local install, Docker, or a MongoDB Atlas URI).

```bash
npm install
cp .env.example .env          # then edit .env
```

In `.env` set at least:

- `MONGODB_URI` — e.g. `mongodb://127.0.0.1:27017/learnhub` (for Atlas, put the real credentials only in your private `.env`)
- `SESSION_SECRET` — a long random string (`node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`)

Optional upload settings: `UPLOAD_DIR` (default `./uploads`; keep it outside the web root and **back it up** together with the database) and `MAX_UPLOAD_MB` (1–100, default 10 per file).

Start MongoDB locally if you need to, for example with Docker:

```bash
docker run -d --name learnhub-mongo -p 27017:27017 mongo:7
```

Seed demo data and start the server:

```bash
npm run seed        # sample accounts, subject courses with three original modules each, quizzes and demo activity
npm start           # http://localhost:3000   (or: npm run dev to auto-restart)
```

`npm run seed` adds missing demo accounts, including 120 deterministic sample learners, and subject courses/modules without clearing existing data. Each course has three long-form, 24-part reading modules with a quiz attached to each module. Seeding also upgrades the seed-generated generic subject lessons. `npm run seed -- --reset` **wipes the whole database** first; do not use it when existing data must be preserved. Seeding refuses to run when `NODE_ENV=production`.
Demo account and course/module seed definitions are in [`scripts/seed.js`](./scripts/seed.js).

## Demo accounts (local use only)

| Role | Email | Password |
|------|-------|----------|
| Administrator | `admin@demo.learnhub.test` | `DemoPass123` |
| Senior High teacher — Maria Santos | `teacher@demo.learnhub.test` | `DemoPass123` |
| Senior High teacher — Jose Reyes | `teacher2@demo.learnhub.test` | `DemoPass123` |
| Senior High teacher — Ana Cruz | `teacher3@demo.learnhub.test` | `DemoPass123` |
| Junior High teacher — Lourdes Dela Cruz | `teacher4@demo.learnhub.test` | `DemoPass123` |
| Junior High teacher — Ramon Garcia | `teacher5@demo.learnhub.test` | `DemoPass123` |
| Junior High teacher — Patricia Mendoza | `teacher6@demo.learnhub.test` | `DemoPass123` |
| Senior High teacher — Emmanuel Bautista | `teacher7@demo.learnhub.test` | `DemoPass123` |
| Senior High teacher — Teresa Villanueva | `teacher8@demo.learnhub.test` | `DemoPass123` |
| Senior High teacher — Andres Flores | `teacher9@demo.learnhub.test` | `DemoPass123` |
| Learner (assigned to teacher) | `learner@demo.learnhub.test` | `DemoPass123` |
| Learner (assigned to teacher) | `learner2@demo.learnhub.test` | `DemoPass123` |
| Learner (assigned to teacher 2) | `learner3@demo.learnhub.test` | `DemoPass123` |
| Grade 7 learner | `learner7@demo.learnhub.test` | `DemoPass123` |
| Grade 8 learner | `learner8@demo.learnhub.test` | `DemoPass123` |
| Grade 9 learner | `learner9@demo.learnhub.test` | `DemoPass123` |
| Grade 10 learner | `learner10@demo.learnhub.test` | `DemoPass123` |
| Grade 11 ABM learner | `learner-abm@demo.learnhub.test` | `DemoPass123` |
| Grade 11 HUMSS learner | `learner-humss@demo.learnhub.test` | `DemoPass123` |
| Grade 11 TVL learner | `learner-tvl@demo.learnhub.test` | `DemoPass123` |
| Grade 12 GAS learner | `learner-gas@demo.learnhub.test` | `DemoPass123` |
| Grade 12 Arts and Design learner | `learner-arts@demo.learnhub.test` | `DemoPass123` |
| Grade 12 Sports learner | `learner-sports@demo.learnhub.test` | `DemoPass123` |

The 120 additional learners use `student001@demo.learnhub.test` through `student120@demo.learnhub.test`; they are distributed across Grades 7–12 and all senior-high strands, and assigned only to teachers in the matching school level. Subject courses are also distributed among the teachers for their respective levels. `DemoPass123` is a local-only default for these accounts. Override it with `SEED_ADMIN_PASSWORD`, `SEED_TEACHER_PASSWORD` and `SEED_LEARNER_PASSWORD` in `.env`. Newly seeded demo learners can sign in without activation. Never reuse these accounts or passwords anywhere real. For a real first administrator use `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` and `npm run create-admin`.

## Suggested demonstration walk-throughs

**Learner** — sign in as `learner@demo…` (already enrolled; try enrolling in the other course) → Dashboard → *Courses* → open *Introduction to Web Development* → read the announcement and lesson → submit the lesson quiz before marking it complete → review the result with correct answers → *My progress* and *My results*. Sign in as `learner2@demo…` to see a completed course and its **certificate**.

**Teacher** — sign in as `teacher@demo…` → *My courses* → create a course → add a lesson and a quiz with the question builder → save as draft, then edit and publish → post an announcement → open the course's *Learners* roster → *My learners* shows only `learner` and `learner2`; open one to see lesson progress and quiz attempts. (`learner3` belongs to the other teacher and is not visible.)

**Administrator** — sign in as `admin@demo…` → *Users* → create a teacher and a learner, assign the learner to a teacher, deactivate an account (its open sessions stop working immediately) → *Courses* to edit or delete any course → *Results* to see every attempt.

## Project layout

```
app.js, server.js     Express app factory and entry point
config/               environment config, MongoDB connection
models/               User, Course, Lesson, Quiz, QuizAttempt, Progress
routes/               one router per area, mounted in routes/index.js
controllers/          request handlers
middleware/           auth/role guards, CSRF, flash messages, error handler, view locals
services/             access (permission) rules, progress calculations, cascade deletes
validators/           express-validator rules
utils/                scoring, quiz-form parsing, sanitising, URL/redirect safety
views/                EJS pages; layouts/main.ejs and partials/ for shared UI
public/               css/style.css, js/app.js, js/quiz-builder.js
scripts/              seed.js, create-admin.js
tests/                unit tests and end-to-end flow tests
```

## Security notes

- Passwords are hashed with bcrypt (`BCRYPT_ROUNDS`, default 12); only the hash is stored and it is never selected by default.
- Sessions use `express-session` with a MongoDB store; session ID is regenerated on login/logout; cookies are `httpOnly`, `sameSite=lax`, `secure` in production.
- Role checks happen on the server in route middleware and again per-record (ownership / assigned-teacher rules in `services/accessService.js`). The account is re-read on every request, so deactivation and role changes apply immediately.
- All state-changing requests need a CSRF token. Input is validated with express-validator and Mongoose schemas, and request bodies are sanitised against operator injection. EJS output is escaped; lesson content is treated as plain text.
- Helmet sets security headers; sign-in/registration are rate limited. Error pages never show stack traces or secrets.
- Quiz pages never send correct answers to learners; scoring happens on the server, and attempts store a snapshot of the questions.

## File uploads

- Allowed types: pdf, doc(x), ppt(x), xls(x), txt, csv, md, images, zip; up to 5 files per upload. Anything else (e.g. `.html`, `.exe`, `.svg`) is rejected.
- Files are stored on disk under random names; MongoDB holds only the metadata. They are never served statically: every download goes through an authenticated route that checks enrolment, course ownership or assigned-teacher rules, and is sent as an attachment with `nosniff`.
- Learners see only their own submissions; teachers see submissions of learners assigned to them; administrators see all. Deleting an assignment, material or course deletes its files from disk.
- Due dates use the server's time zone. After a submission is graded it is locked until the teacher returns it.

## Tests


```bash
npm run test:unit   # fast, no database
npm test            # unit + end-to-end flows (learner, teacher, administrator, permissions, uploads and grading)
```

The end-to-end tests use `mongodb-memory-server` (downloads a MongoDB binary on first run) or, if `MONGODB_URI_TEST` is set, a throwaway database of your choice whose contents are deleted.

## Production

Set `NODE_ENV=production`, a strong `SESSION_SECRET` and your `MONGODB_URI`; serve over HTTPS (cookies are `secure`, and one proxy hop is trusted). Do **not** run the demo seed there; use `npm run create-admin`.
