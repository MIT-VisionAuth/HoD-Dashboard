/* HOD routes, served by the shared hash router (loading, errors, not-found). */
import { startRouter, refresh } from './router.js';
import { overview } from './hod-dashboard.js';
import { attendancePage } from './hod-attendance.js';
import { studentsPage } from './hod-students.js';
import { promotionPage } from './hod-promotion.js';
import { subjectsPage } from './hod-subjects.js';
import { divisionsPage } from './hod-divisions.js';
import { assignmentsPage } from './hod-assignments.js';
import { facultyPage } from './hod-faculty.js';
import { reportsPage } from './hod-reports.js';
import { auditPage } from './hod-audit.js';
import { settingsPage, helpPage } from './hod-settings.js';

export const NAV = [['overview', 'Overview', 'layout-dashboard', overview], ['attendance', 'Attendance Analytics', 'bar-chart-3', attendancePage], ['students', 'Students', 'users', studentsPage],
  ['promotion', 'Student Promotion', 'arrow-up-circle', promotionPage], ['subjects', 'Subjects', 'book-open', subjectsPage], ['divisions', 'Divisions & Batches', 'layout-grid', divisionsPage],
  ['assignments', 'Teaching Assignments', 'user-check', assignmentsPage], ['faculty', 'Faculty Directory', 'graduation-cap', facultyPage], ['reports', 'Reports', 'file-text', reportsPage], ['audit', 'Audit Logs', 'history', auditPage]];

const ROUTES = Object.fromEntries([...NAV, ['settings', 'Settings', '', settingsPage], ['help', 'Help & Support', '', helpPage]].map(([id, title, , render]) => [id, { title, render }]));
export const start = hook => startRouter(ROUTES, hook);
export { refresh };
