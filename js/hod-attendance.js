/* Attendance analytics – strictly read-only. There is no mutation call on this page. */
import { html, $ } from './utils.js';
import { formatPercent } from './calc.js';
import { icon, set, pageHead } from './ui.js';
import { loadData, filterBar, academicDefs, attendanceRows, dataTable, ATT_COLUMNS, yearNotice } from './hod-common.js';

export async function attendancePage({ el, params, alive }) {
  const d = await loadData();
  if (!alive()) return;
  let group = params.get('group') || '', below = 101, subjectWise = Boolean(params.get('subject'));
  set(el, html`
    ${pageHead('Attendance Analytics', 'Department attendance. View only: corrections are made by faculty with a mandatory reason.', html`<a class="btn" href="#/reports">${icon('file-down')}Reports</a>`)}
    ${yearNotice()}
    <section class="card"><div class="filters" id="flt"></div>
      <div class="slider-row"><label for="below">Attendance below</label><input type="range" id="below" min="40" max="101" value="101"><output id="below-out" for="below">any</output>
        <label class="sr-only" for="group">Requirement group</label><select id="group" style="width:auto">
          ${[['', 'All students'], ['below75', `Below ${d.policy.regular}%`], ['exception', 'With approved exception'], ['unmet', 'Below applicable requirement']].map(([v, l]) => html`<option value="${v}" ${v === group ? 'selected' : ''}>${l}</option>`)}</select></div></section>
    <div id="summary" class="context-strip" role="status"></div>
    <div class="segmented" role="group" aria-label="Table view"><button type="button" data-view="student" aria-pressed="${String(!subjectWise)}">Per student</button><button type="button" data-view="subject" aria-pressed="${String(subjectWise)}">Per subject</button></div>
    <section class="card" id="tbl"></section>
    <p class="muted small" id="incomplete"></p>`);

  let values, table;
  const apply = () => {
    const all = attendanceRows(d, values, subjectWise);
    const count = (f) => new Set(all.filter(f).map(r => r.s.id)).size;
    const groups = { below75: r => r.percent < d.policy.regular, exception: r => r.s.approved, unmet: r => !r.meets };
    const rows = all.filter(r => (below > 100 || r.percent < below) && (!group || groups[group](r)));
    set($('#summary', el), html`<span>${new Set(rows.map(r => r.s.id)).size} students shown</span>&nbsp;·&nbsp;<span>${count(groups.below75)} below ${d.policy.regular}%</span>&nbsp;·&nbsp;<span>${count(groups.exception)} with approved exceptions</span>&nbsp;·&nbsp;<span>${count(groups.unmet)} below applicable requirement</span>`);
    table ? table.update(rows) : (table = dataTable($('#tbl', el), { columns: ATT_COLUMNS, rows, caption: 'Student attendance' }));
    const inc = d.incomplete.filter(i => (!values.subject || i.subjectId === values.subject) && (!values.division || i.divisionId === values.division) && (!values.year || d.div.get(i.divisionId).year === values.year));
    $('#incomplete', el).textContent = inc.length ? `Unfinalised sessions (not counted): ${inc.map(i => `${d.subject.get(i.subjectId).name} ${d.div.get(i.divisionId).year} ${d.div.get(i.divisionId).name} (${i.pendingSessions})`).join('; ')}` : '';
  };
  const initial = Object.fromEntries(params);
  if (initial.subject) { const s = d.subject.get(initial.subject); if (s) initial.year = s.year; }
  values = filterBar($('#flt', el), academicDefs(d, ['sem', 'year', 'division', 'batch', 'subject', 'type']), initial, apply);
  $('#below', el).addEventListener('input', e => { below = Number(e.target.value); $('#below-out', el).textContent = below > 100 ? 'any' : `${below}%`; apply(); });
  $('#group', el).addEventListener('change', e => { group = e.target.value; apply(); });
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-view]');
    if (!b) return;
    subjectWise = b.dataset.view === 'subject';
    el.querySelectorAll('[data-view]').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
    apply();
  });
  apply();
}
