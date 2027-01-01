import { html, $, validators } from './utils.js';
import { fmtDate, todayISO } from './calendar.js';
import { icon, set, pageHead, badge, toast, dialog } from './ui.js';
import { rpc } from './hod-api.js';
import { state, loadData, filterBar, dataTable, person, formDialog } from './hod-common.js';

const DESIGNATIONS = ['Assistant Professor', 'Associate Professor', 'Professor', 'Lab Instructor'];
const STATUSES = ['Active', 'On leave', 'Inactive'];
const phone = v => validators.mobile(v) ? '' : 'Enter a 10-digit Indian mobile number.';

export async function facultyPage({ el, alive, rerender }) {
  const d = await loadData();
  if (!alive()) return;
  const dept = state.profile.department.name;
  const subjectsOf = f => [...new Set(d.assignments.filter(a => a.facultyId === f.id).map(a => d.subject.get(a.subjectId).name))];
  set(el, html`${pageHead('Faculty Directory', `Faculty of ${dept}. System roles and permissions are managed by the administrator.`, html`<button class="btn btn-primary" data-add>${icon('user-plus')}Add Faculty</button>`)}
    <section class="card"><div class="filters" id="flt"></div></section><section class="card" id="tbl"></section>`);
  const done = m => () => { toast(m); rerender(); };
  const select = (key, label, list) => ({ key, label, type: 'select', required: true, options: () => list.map(x => [x, x]) });

  const add = () => formDialog({
    title: 'Add faculty', submit: 'Add Faculty', values: { department: dept },
    fields: [
      { key: 'name', label: 'Full name', required: true, check: v => validators.name(v) ? '' : 'Use letters, spaces, dots or hyphens.' },
      { key: 'regId', label: 'Registration ID', required: true, check: v => d.faculty.some(f => f.regId.toLowerCase() === v.toLowerCase()) ? 'This ID is already in use.' : '' },
      { key: 'email', label: 'College email', type: 'email', required: true, check: v => !validators.email(v) ? 'Enter a valid email address.' : !v.toLowerCase().endsWith(`@${state.profile.institutionDomain}`) ? `Use an address ending in @${state.profile.institutionDomain}.` : d.faculty.some(f => f.email.toLowerCase() === v.toLowerCase()) ? 'This email is already in use.' : '' },
      select('designation', 'Designation', DESIGNATIONS),
      { key: 'joiningDate', label: 'Joining date', type: 'date', required: true, check: v => v > todayISO() ? 'Joining date cannot be in the future.' : '' },
      { key: 'phone', label: 'Contact number (optional)', type: 'tel', check: phone },
      { key: 'department', label: 'Department', readonly: true }],
    onSubmit: ({ department, ...v }) => rpc('add_faculty', { ...v, phone: v.phone || '' }), done: done('Faculty member added')
  });
  const edit = f => formDialog({
    title: `Edit ${f.name}`, values: { ...f },
    intro: html`<p class="muted small">${f.regId} · ${f.email}. Identity fields are managed by the administrator.</p>`,
    fields: [select('designation', 'Designation', DESIGNATIONS), { key: 'phone', label: 'Contact number (optional)', type: 'tel', check: phone }, select('status', 'Status', STATUSES)],
    onSubmit: v => rpc('update_faculty', { id: f.id, designation: v.designation, phone: v.phone || '', status: v.status }), done: done('Faculty details updated')
  });
  let table;
  const apply = v => {
    const rows = d.faculty.filter(f => (!v.q || `${f.name} ${f.regId}`.toLowerCase().includes(v.q.toLowerCase())) && (!v.designation || f.designation === v.designation) && (!v.status || f.status === v.status));
    table ? table.update(rows) : (table = dataTable($('#tbl', el), { caption: 'Faculty', rows, columns: [
      { label: 'Faculty', value: f => f.name, cell: f => person(f.name, f.email) }, { label: 'Registration ID', value: f => f.regId }, { label: 'Designation', value: f => f.designation },
      { label: 'Department', value: () => dept }, { label: 'Joined', value: f => f.joiningDate, cell: f => fmtDate(f.joiningDate) },
      { label: 'Subjects', num: true, value: f => subjectsOf(f).length }, { label: 'Contact', value: f => f.phone || '—' },
      { label: 'Status', value: f => f.status, cell: f => badge(f.status === 'Active' ? 'good' : f.status === 'On leave' ? 'warn' : 'none', f.status) },
      { label: 'Actions', nosort: true, cell: f => html`<span class="nowrap"><button class="btn btn-small" data-view="${f.id}">View</button> <button class="btn btn-small" data-edit="${f.id}">Edit</button></span>` }] }));
  };
  apply(filterBar($('#flt', el), [{ key: 'q', label: 'Search', type: 'search', placeholder: 'Name or ID' }, { key: 'designation', label: 'Designation', options: () => DESIGNATIONS.map(x => [x, x]) }, { key: 'status', label: 'Status', options: () => STATUSES.map(x => [x, x]) }], {}, apply));
  el.addEventListener('click', e => {
    if (e.target.closest('[data-add]')) add();
    const ed = e.target.closest('[data-edit]');
    if (ed) edit(d.fac.get(ed.dataset.edit));
    const vw = e.target.closest('[data-view]');
    if (vw) {
      const f = d.fac.get(vw.dataset.view);
      dialog({ side: true, title: f.name, body: html`${person(f.name, f.email)}<dl class="details">${[['Registration ID', f.regId], ['Designation', f.designation], ['Department', dept], ['Joining date', fmtDate(f.joiningDate)], ['Contact', f.phone || '—'], ['Status', f.status]].map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>
        <h3>Assigned subjects (${state.year})</h3><ul class="list">${subjectsOf(f).length ? subjectsOf(f).map(n => html`<li>${n}</li>`) : html`<li class="muted">None</li>`}</ul>` });
    }
  });
}
