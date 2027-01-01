# VisionAuth – HOD Dashboard

A standalone department-level dashboard. It has its own copy of the VisionAuth design system, so it runs
without the Student, Faculty or Admin dashboards.

## Run
In this folder:

    python -m http.server 5500

Open http://localhost:5500 (or VS Code: right-click `index.html` → Open with Live Server).

## Functional in demo mode
Overview, attendance analytics (read-only), students (read-only), promotion and non-promotion, subjects,
divisions and batches, teaching assignments, faculty, reports (PDF, CSV), audit log, settings, help.
All data is fictional, held in memory and reset on reload.

## Needs backend work
Nothing here is connected to a real backend, and **demo mode provides no security**.
- Authentication with a verified college email, HOD role checks, department scoping.
- The frontend calls `/api/hod/<name>` (see `js/hod-api.js`): reads `profile, snapshot?year=, audit_log,
  notifications, preferences`; writes `promote_students, record_non_promotion, save_subject, save_division,
  save_batch, assign_batch_students, save_assignment, remove_assignment, add_faculty, update_faculty,
  save_preferences, read_notifications, support_request`. Argument and response shapes are those in
  `js/hod-data.js`.
- `db/schema.sql` uses Supabase-style RPCs. Either expose them through an API at the paths above, or
  replace `rpc()` in `js/hod-api.js` with Supabase client calls. The SQL parameter names differ from the
  frontend's, so an adapter is required either way.
- The server must set `eligible`, apply approved exceptions, store evidence privately and write the audit log.
- `snapshot` returns the whole department at once; page it on the server if departments are large.

## Database changes (`db/schema.sql`, a proposal)
New or extended tables for departments, roles, faculty, students, enrollments, divisions, batches, subjects,
subject-division and subject-batch links, assignments, attendance summary, promotions, non-promotions and audit log;
row level security; audit triggers; RPCs for promotion, non-promotion, adding faculty and assignments.
Other write RPCs and evidence storage policies are **not yet written**. Reconcile with the existing schema first.

## Assumptions to confirm
- Requirement 75%, or 65% with an approved medical/OD/leave exception.
- Demo eligibility rule = meets that requirement. The real promotion rule is unknown.
- Final Year graduation is outside this module.
- Past academic years are read-only.
- No student photos: initials are shown until an authorised photo endpoint exists.

## Test results (1 January 2027)
- Browser (Chromium, 1440 px and 375 px): 32/32 checks passed, no console errors.
- Database (embedded PostgreSQL via PGlite, with a stand-in for Supabase auth): 10/10 isolation checks passed.
  Run `db/test-rls.mjs` after `npm i @electric-sql/pglite`.
- Not tested: a real backend or Supabase project, Safari, Firefox, real devices, screen readers.
