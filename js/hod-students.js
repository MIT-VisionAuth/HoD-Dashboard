/* Student directory – view only. */
import { html, $ } from './utils.js';
import { formatPercent } from './calc.js';
import { set, pageHead, dialog, badge } from './ui.js';
import { loadData, filterBar, academicDefs, matchStudent, dataTable, person, catBadge, excBadge, yearNotice, YEARS } from './hod-common.js';

function profile(d, s) {
  dialog({ side: true, title: s.name, body: html`
    ${person(s.name, s.prn)}
    <dl class="details">${[['College email', s.email], ['Academic year', s.academicYear], ['Year of study', s.year], ['Division', s.division], ['Batch', s.batchName], ['Status', s.status], ['Overall attendance', formatPercent(s.percent)], ['Applicable requirement', `${s.required}%`]].map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>
    <p>${catBadge(s.percent)} ${excBadge(s)}</p>
    <h3>Subject-wise attendance</h3>
    <table class="table"><thead><tr><th>Subject</th><th>Attended</th><th>%</th></tr></thead><tbody>${s.records.map(r => html`<tr><td>${d.subject.get(r.subjectId).name}</td><td>${r.attended}/${r.conducted}</td><td>${formatPercent(r.conducted ? r.attended / r.conducted * 100 : null)}</td></tr>`)}</tbody></table>` });
}

export async function studentsPage({ el, params, alive }) {
  const d = await loadData();
  if (!alive()) return;
  set(el, html`${pageHead('Students', 'Department student directory. Student details cannot be added or edited here.')}${yearNotice()}
    <section class="card"><div class="filters" id="flt"></div></section><section class="card" id="tbl"></section>`);
  let table;
  const apply = v => {
    const rows = d.students.filter(s => matchStudent(s, v));
    table ? table.update(rows) : (table = dataTable($('#tbl', el), { caption: 'Students', rows, columns: [
      { label: 'Student', value: s => s.name, cell: s => person(s.name, s.email) }, { label: 'PRN', value: s => s.prn },
      { label: 'Academic year', value: s => s.academicYear }, { label: 'Year', value: s => YEARS.indexOf(s.year), cell: s => s.year },
      { label: 'Div', value: s => s.division }, { label: 'Batch', value: s => s.batchName },
      { label: 'Attendance', num: true, value: s => s.percent, cell: s => html`${formatPercent(s.percent)} ${catBadge(s.percent)}` },
      { label: 'Status', value: s => s.status, cell: s => badge(s.status === 'Not promoted' ? 'low' : 'good', s.status) },
      { label: 'Profile', nosort: true, cell: s => html`<button class="btn btn-small" data-student="${s.id}">View<span class="sr-only"> ${s.name}</span></button>` }] }));
  };
  const initial = Object.fromEntries(params);
  const values = filterBar($('#flt', el), [{ key: 'q', label: 'Search', type: 'search', placeholder: 'Name or PRN' }, ...academicDefs(d, ['year', 'division', 'batch'])], initial, apply);
  el.addEventListener('click', e => { const b = e.target.closest('[data-student]'); if (b) profile(d, d.students.find(s => s.id === b.dataset.student)); });
  apply(values);
}
