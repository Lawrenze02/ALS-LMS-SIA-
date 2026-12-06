# Changes in this revision

## New look and easier navigation
- **Colour palette (60-30-10):** about 60% neutral (light grey page, white cards), about 30% deep teal (sidebar, headings, links, progress bars, stats), about 10% amber (the main call-to-action button of each area and the active-menu marker). Red, green and yellow are kept only for status messages. All colours are variables at the top of `public/css/style.css`, so changing the theme means editing about 10 lines.
- **Sidebar menu** with icons and grouped sections (Learn / My record, Teach / My learners, Overview / Manage / Reports). The current page is highlighted, a main action button sits at the top (Find a course / New course / New user), and profile and Sign out are always at the bottom. On phones it becomes a slide-out menu.
- **Dashboard quick-action buttons** for each role, a *Continue learning* card for learners, and a count of submissions waiting for grading for teachers.
- **Course page:** lessons and quizzes now come first (they were at the bottom), with a jump bar (Lessons, Quizzes, Materials, Assignments, Announcements) and Add lesson / Add quiz buttons in each section.
- Table links such as Open / Edit / Learners are now real buttons. Guest pages (home, sign in) have a matching top bar, which also fixes the missing sign-in link on small screens.
- The printed certificate hides the sidebar.

## Security
- **Activation codes**: `POST /activate` is limited to 5 wrong tries per learner per 15 minutes (it was unlimited; the code is only six digits).
- **Sign-in**: added a per-account limit (10 failed tries / 15 min) on top of a per-IP limit (100 / 15 min, so a shared school or CLC connection is not locked out). Registration has its own limit. See `middleware/rateLimits.js`.
- **Uploads**: file content is now checked against the extension (`utils/magicBytes.js`) for documents and avatars. A renamed `.exe` or `.html` saved as `.png` / `.pdf` is rejected and deleted.
- **Quiz attempts**: attempt numbers are covered by a unique index, so two simultaneous submissions cannot exceed the attempt limit.
- **Session secret**: `.env.example` no longer contains a placeholder that was being used as the real secret. In production a secret under 32 characters is refused. The real `.env` was removed from the package.
- **Audit log**: user create/update/activate/deactivate, password reset by admin, grading and learner activation are recorded in the `auditlogs` collection (`services/auditService.js`).

## Operations
- Request logging (`middleware/requestLogger.js`) and a `GET /health` endpoint.

## Package hygiene
- Removed the duplicate nested `lms-app/lms-app/` folder, `node_modules/`, `uploads/` and `.env`.

## ALS features
- **Learning strands are visible and filterable.** The six ALS strands (LS1 Communication Skills ... LS6 Digital Citizenship) now show with full names everywhere, and the course catalogue has a *Learning strand* filter (`?strand=LS3MP`).
- **Pre-test and post-test.** A quiz now has a type: regular, pre-test or post-test (new *Quiz type* field on the quiz form; one of each per course, always course-wide). A pre-test never blocks lesson completion or the certificate.
- **Learning gain.** Pre-test = first attempt, post-test = best attempt, gain = post minus pre (`utils/learningGain.js`). Learners see it on their course page; teachers see Pre-test / Post-test / Change columns on the course roster.
- Existing quizzes are unaffected (a missing type counts as regular).

## Tests
- New `tests/unit/magic.test.js` and `tests/unit/gain.test.js`. The avatar test now uses a real PNG header.
- Unit tests: 24/24 pass. All 45 views compile and the changed pages were render-tested with sample data. The end-to-end tests (`npm test`) need MongoDB and could not be run in the environment where these changes were made: run them once on your machine.
