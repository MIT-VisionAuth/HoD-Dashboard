# MIT-VisionAuth: HOD Dashboard

Department-level management and reporting for Heads of Department.

**Status:** requirements document. Items describe what the dashboard should do, not what is already built.

## Who can access
- The HOD of a department, signing in with a verified college email.
- Access is limited to **their own department**, enforced by the database (RLS and RPCs).
- Only an admin can grant or remove the HOD role.

## Required access

| Data (own department) | View | Add | Edit |
|---|---|---|---|
| Students | Yes | No | Promotion only |
| Faculty | Yes | Yes | Department details |
| Subjects | Yes | Yes | Yes |
| Divisions and batches | Yes | Yes | Yes |
| Teaching assignments | Yes | Yes | Yes |
| Attendance sessions and marks | Yes | No | No |
| Roles, system settings, other departments | No | No | No |

## What an HOD should be able to do

### Reports
- See subject-wise attendance across the department, with a slider to filter by attendance percentage.
- Filter by year, division, batch, subject and Theory/Lab.
- Identify students below the threshold (75%, or 65% with medical, OD or leave).

### Promotion
- Promote students in bulk (FY → SY → TY → Final Year) using checkboxes.
- Give a reason and proof for every student who is not promoted.

### Subjects and assignments
- Add subjects according to the timetable.
- Assign one or more faculty to a subject by year, division and, for labs, batch.
- Allow different subjects in different divisions of the same year.

### Faculty
- View the faculty directory: name, registration ID, designation and joining date.
- Add new faculty.

## Rules
- Attendance is read-only for the HOD. Faculty correct marks, with a reason.
- Record every promotion, assignment and faculty change in an audit log.
