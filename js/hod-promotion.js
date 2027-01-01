/* Student promotion: bulk promote eligible students; non-promotion is individual with evidence. */
import { html, $, $$, plural } from './utils.js';
import { formatPercent } from './calc.js';
import { fmtStamp } from './calendar.js';
import { icon, set, pageHead, dialog, badge, toast } from './ui.js';
import { rpc, isDemo } from './hod-api.js';
import { state, loadData, filterBar, academicDefs, matchStudent, dataTable, person, excBadge, formDialog, readOnly, yearNotice, YEARS } from './hod-common.js';

export const ACCEPT = /\.(pdf|jpe?g|png)$/i;
export const checkFile = f => !ACCEPT.test(f.name) || !['application/pdf', 'image/jpeg', 'image/png'].includes(f.type) ? 'Upload a PDF, JPG or PNG.' : f.size > 5 * 1024 * 1024 ? 'The file must be 5 MB or smaller.' : '';
let tab = 'promote', year = 'SY';

export async function promotionPage({ el, alive, rerender }) {
  const d = await loadData();
  if (!alive()) return;
  const p = state.profile;
  const promoted = new Set(d.promotions.map(x => x.studentId)), held = new Set(d.nonPromotions.map(x => x.studentId));
  // The backend's eligibility wins; the fallback demo rule is "meets the applicable attendance requirement".
  const eligibility = s => promoted.has(s.id) ? ['info', 'Promoted'] : held.has(s.id) ? ['low', 'Not promoted'] : s.year === 'Final Year' ? ['none', 'Final year'] : (s.eligible ?? s.meets) ? ['good', 'Eligible'] : ['warn', 'Review required'];
  const can = s => !readOnly() && eligibility(s)[1] === 'Eligible';
  const selected = new Set();

  set(el, html`${pageHead('Student Promotion', 'FY → SY → TY → Final Year')}${yearNotice()}
    <div class="segmented" role="tablist">${[['promote', 'Promote'], ['held', `Non-promotion records (${d.nonPromotions.length})`], ['history', `History (${d.promotions.length})`]].map(([k, l]) => html`<button role="tab" data-tab="${k}" aria-selected="${String(tab === k)}">${l}</button>`)}</div>
    <div class="page" id="body"></div>`);

  function draw() {
    const body = $('#body', el);
    if (tab !== 'promote') {
      set(body, html`<section class="card" id="tbl"></section>`);
      const who = { label: 'Student', value: r => r.name, cell: r => person(r.name, r.prn) };
      const when = { label: tab === 'held' ? 'Recorded' : 'Promotion date', value: r => r.at, cell: r => fmtStamp(r.at) };
      dataTable($('#tbl', body), { caption: tab === 'held' ? 'Non-promotion records' : 'Promotion history', emptyText: 'No records yet.',
        rows: tab === 'held' ? d.nonPromotions : d.promotions,
        columns: tab === 'held' ? [who, { label: 'Year', value: r => r.year }, { label: 'Reason', value: r => r.reason }, { label: 'Supporting proof', value: r => r.fileName }, { label: 'Remarks', value: r => r.remarks || '—' }, when, { label: 'Recorded by', value: r => r.by }]
          : [who, { label: 'Previous year', value: r => r.from }, { label: 'New year', value: r => r.to }, { label: 'For academic year', value: r => r.academicYear }, when, { label: 'Approved by', value: r => r.by }, { label: 'Remarks', value: r => r.remarks || '—' }] });
      return;
    }
    const target = YEARS[YEARS.indexOf(year) + 1];
    set(body, html`
      <ul class="context-strip"><li>Current: ${year}, ${state.year}</li><li>Target: ${target || 'No further year'}, ${p.nextYear}</li></ul>
      <p class="muted small">Eligibility is decided by institutional policy on the server. ${isDemo ? 'Demo rule: meets the applicable attendance requirement. Students marked “Review required” cannot be bulk promoted.' : ''}</p>
      <section class="card"><div class="filters" id="flt"></div></section>
      <section class="card"><div class="bulk-bar"><button class="btn" id="all">Select all eligible</button><button class="btn" id="none">Clear selection</button><span id="count" role="status"></span>
        <button class="btn btn-primary" id="go">${icon('arrow-up-circle')}Promote Selected Students</button></div><div id="tbl"></div></section>`);
    const sync = () => {
      $('#count', body).textContent = `${plural(selected.size, 'student')} selected`;
      $('#go', body).disabled = !selected.size;
      $$('[data-pick]', body).forEach(c => { c.checked = selected.has(c.dataset.pick); });
    };
    let table, filtered = [];
    const apply = v => {
      filtered = d.students.filter(s => s.year === year && matchStudent(s, { ...v, year }) && (!v.elig || eligibility(s)[1] === v.elig));
      // Only visible-by-filter students can stay selected, so nothing hidden is ever promoted.
      for (const id of selected) if (!filtered.some(s => s.id === id)) selected.delete(id);
      table ? table.update(filtered) : (table = dataTable($('#tbl', body), { caption: 'Students for promotion', rows: filtered, onDraw: sync, columns: [
        { label: 'Select', nosort: true, cell: s => html`<input type="checkbox" data-pick="${s.id}" aria-label="Select ${s.name}" ${can(s) ? '' : 'disabled'}>` },
        { label: 'Student', value: s => s.name, cell: s => person(s.name) }, { label: 'PRN', value: s => s.prn }, { label: 'Current year', value: s => s.year },
        { label: 'Div', value: s => s.division }, { label: 'Batch', value: s => s.batchName },
        { label: 'Attendance', num: true, value: s => s.percent, cell: s => formatPercent(s.percent) },
        { label: 'Eligibility', value: s => eligibility(s)[1], cell: s => html`${badge(...eligibility(s))} ${excBadge(s)}` },
        { label: 'Action', nosort: true, cell: s => promoted.has(s.id) || held.has(s.id) || readOnly() || s.year === 'Final Year' ? '—' : html`<button class="btn btn-small" data-hold="${s.id}">Record Non-Promotion</button>` }] }));
      sync();
    };
    const defs = [{ key: 'q', label: 'Search', type: 'search', placeholder: 'Name or PRN' }, ...academicDefs(d, ['division', 'batch']),
      { key: 'elig', label: 'Eligibility', options: () => ['Eligible', 'Review required', 'Promoted', 'Not promoted'].map(x => [x, x]) }];
    // Year is chosen separately because promotion always works on one year at a time.
    const yearDef = { key: 'year', label: 'Current student year', options: () => YEARS.map(y => [y, y]) };
    const values = filterBar($('#flt', body), [yearDef, ...defs.map(f => f.key === 'division' || f.key === 'batch' ? { ...f, options: v => f.options({ ...v, year }) } : f)], { year }, v => {
      if (v.year && v.year !== year) { year = v.year; selected.clear(); draw(); $('[data-f="year"]', el).focus(); return; }
      apply(v);
    });
    apply(values);

    body.onchange = e => { const id = e.target.dataset.pick; if (id) { e.target.checked ? selected.add(id) : selected.delete(id); sync(); } };
    $('#all', body).onclick = () => { filtered.filter(can).forEach(s => selected.add(s.id)); sync(); };
    $('#none', body).onclick = () => { selected.clear(); sync(); };
    $('#go', body).onclick = () => {
      const ids = [...selected];
      formDialog({ title: 'Confirm promotion', submit: 'Promote',
        intro: html`<p>You are promoting <strong>${plural(ids.length, 'student')}</strong> from <strong>${year} (${state.year})</strong> to <strong>${target} (${p.nextYear})</strong>.</p>
          <p class="notice">${icon('info')}Their enrolment for the next academic year is created and recorded in the audit log. This cannot be undone from this dashboard.</p>`,
        fields: [{ key: 'ok', label: 'Confirmation', type: 'checks', required: true, options: () => [['yes', 'I have checked this list and confirm the promotion']] }],
        onSubmit: () => rpc('promote_students', { studentIds: ids }),
        done: () => { toast(`${plural(ids.length, 'student')} promoted`); rerender(); } });
    };
    body.onclick = e => {
      const b = e.target.closest('[data-hold]');
      if (!b) return;
      const s = d.students.find(x => x.id === b.dataset.hold);
      formDialog({ title: 'Record Non-Promotion', submit: 'Submit', intro: html`${person(s.name, `${s.prn} · ${s.year}`)}`,
        fields: [{ key: 'reason', label: 'Reason for non-promotion', type: 'textarea', required: true, check: v => v.length < 10 ? 'Enter at least 10 characters.' : '' },
          { key: 'file', label: 'Supporting document (PDF, JPG or PNG, up to 5 MB)', type: 'file', accept: '.pdf,.jpg,.jpeg,.png', required: true, check: checkFile },
          { key: 'remarks', label: 'Remarks', type: 'textarea' }],
        onSubmit: (v, files) => rpc('record_non_promotion', { studentId: s.id, reason: v.reason, remarks: v.remarks || '', fileName: files.file.name, ...(isDemo ? {} : { file: files.file }) }),
        done: () => { toast('Non-promotion recorded'); rerender(); } });
    };
  }
  el.addEventListener('click', e => {
    const t = e.target.closest('[data-tab]');
    if (!t) return;
    tab = t.dataset.tab; selected.clear();
    $$('[data-tab]', el).forEach(x => x.setAttribute('aria-selected', String(x === t)));
    draw();
  });
  draw();
}
