import { html, $, $$ } from './utils.js';
import { fmtDate, fmtStamp } from './calendar.js';
import { icon, set, pageHead, toast, confirmDialog } from './ui.js';
import { rpc } from './hod-api.js';
import { loadData, filterBar, academicDefs, dataTable, formDialog, readOnly, yearNotice, YEARS } from './hod-common.js';

let tab = 'current';
export async function assignmentsPage({ el, alive, rerender }) {
  const [d, audit] = await Promise.all([loadData(), rpc('audit_log')]);
  if (!alive()) return;
  const rows = d.assignments.map(a => ({ a, s: d.subject.get(a.subjectId), div: d.div.get(a.divisionId), batch: d.batch.get(a.batchId), f: d.fac.get(a.facultyId) }));
  set(el, html`${pageHead('Teaching Assignments', 'Theory is allocated by division, labs by batch', readOnly() ? '' : html`<button class="btn btn-primary" data-add>${icon('user-plus')}Assign Faculty</button>`)}${yearNotice()}
    <div class="segmented" role="tablist">${[['current', 'Allocation'], ['history', 'Assignment history']].map(([k, l]) => html`<button role="tab" data-tab="${k}" aria-selected="${String(tab === k)}">${l}</button>`)}</div>
    <div class="page" id="body"></div>`);

  const edit = r => formDialog({
    title: r ? 'Edit assignment' : 'Assign faculty', submit: r ? 'Save' : 'Assign',
    values: r ? { ...r.a, year: r.div.year, semester: r.s.semester } : { semester: 'Odd' },
    fields: [
      { key: 'semester', label: 'Semester', type: 'select', required: true, options: () => [['Odd', 'Odd'], ['Even', 'Even']] },
      { key: 'year', label: 'Year of study', type: 'select', required: true, options: () => YEARS.map(y => [y, y]) },
      { key: 'divisionId', label: 'Division', type: 'select', required: true, options: v => d.divisions.filter(x => x.year === v.year && x.status === 'Active').map(x => [x.id, x.name]) },
      { key: 'subjectId', label: 'Subject (type)', type: 'select', required: true, options: v => d.subjects.filter(s => s.divisionIds.includes(v.divisionId) && s.semester === v.semester && s.status === 'Active').map(s => [s.id, `${s.code} · ${s.name} (${s.type})`]) },
      { key: 'batchId', label: 'Batch', type: 'select', required: true, show: v => d.subject.get(v.subjectId)?.type === 'Lab', options: v => d.batches.filter(b => b.divisionId === v.divisionId && d.subject.get(v.subjectId)?.batchIds.includes(b.id)).map(b => [b.id, b.name]) },
      { key: 'facultyId', label: 'Faculty member', type: 'select', required: true, options: () => d.faculty.map(f => [f.id, `${f.name}${f.status === 'Active' ? '' : ` (${f.status})`}`]) }],
    onSubmit: v => rpc('save_assignment', { id: v.id, subjectId: v.subjectId, divisionId: v.divisionId, batchId: v.batchId || null, facultyId: v.facultyId }),
    done: () => { toast(r ? 'Assignment updated' : 'Faculty assigned'); rerender(); }
  });

  function draw() {
    const body = $('#body', el);
    if (tab === 'history') {
      set(body, html`<section class="card" id="tbl"></section>`);
      dataTable($('#tbl', body), { caption: 'Assignment history', rows: audit.filter(a => a.module === 'Teaching Assignments'), emptyText: 'No changes yet.', columns: [
        { label: 'When', value: a => a.at, cell: a => fmtStamp(a.at) }, { label: 'Action', value: a => a.action }, { label: 'Subject', value: a => a.description }, { label: 'From', value: a => a.before || '—' }, { label: 'To', value: a => a.after || '—' }, { label: 'By', value: a => a.user }] });
      return;
    }
    // Classes with no faculty are surfaced so they are not overlooked.
    const missing = d.subjects.filter(s => s.status === 'Active').flatMap(s => (s.type === 'Lab' ? s.batchIds.map(b => [s, d.batch.get(b).divisionId, b]) : s.divisionIds.map(x => [s, x, null]))
      .filter(([, x, b]) => !d.assignments.some(a => a.subjectId === s.id && a.divisionId === x && a.batchId === b)));
    set(body, html`${missing.length ? html`<p class="notice">${icon('alert-triangle')}<span>${missing.length} class(es) have no faculty: ${[...new Set(missing.map(([s, x]) => `${s.name} (${d.div.get(x).year} ${d.div.get(x).name})`))].join('; ')}</span></p>` : ''}
      <section class="card"><div class="filters" id="flt"></div></section><section class="card" id="tbl"></section>`);
    let table;
    const apply = v => {
      const list = rows.filter(r => (!v.year || r.div.year === v.year) && (!v.division || r.div.id === v.division) && (!v.type || r.s.type === v.type)
        && (!v.faculty || r.f.id === v.faculty) && (!v.q || `${r.s.code} ${r.s.name}`.toLowerCase().includes(v.q.toLowerCase())));
      table ? table.update(list) : (table = dataTable($('#tbl', body), { caption: 'Teaching assignments', rows: list, columns: [
        { label: 'Code', value: r => r.s.code, cell: r => html`<span class="nowrap">${r.s.code}</span>` }, { label: 'Subject', value: r => r.s.name },
        { label: 'Year', value: r => YEARS.indexOf(r.div.year), cell: r => r.div.year }, { label: 'Div', value: r => r.div.name }, { label: 'Batch', value: r => r.batch?.name || '—' },
        { label: 'Faculty', value: r => r.f.name }, { label: 'Type', value: r => r.s.type }, { label: 'Assigned', value: r => r.a.assignedOn, cell: r => fmtDate(r.a.assignedOn) },
        { label: 'Action', nosort: true, cell: r => readOnly() ? '—' : html`<span class="nowrap"><button class="btn btn-small" data-edit="${r.a.id}">Edit</button> <button class="btn btn-small" data-remove="${r.a.id}">Remove</button></span>` }] }));
    };
    apply(filterBar($('#flt', body), [{ key: 'q', label: 'Search subject', type: 'search' }, ...academicDefs(d, ['year', 'division', 'type']), { key: 'faculty', label: 'Faculty', options: () => d.faculty.map(f => [f.id, f.name]) }], {}, apply));
  }
  el.addEventListener('click', async e => {
    const t = e.target.closest('[data-tab]');
    if (t) { tab = t.dataset.tab; $$('[data-tab]', el).forEach(x => x.setAttribute('aria-selected', String(x === t))); draw(); }
    if (e.target.closest('[data-add]')) edit();
    const ed = e.target.closest('[data-edit]');
    if (ed) edit(rows.find(r => r.a.id === ed.dataset.edit));
    const rm = e.target.closest('[data-remove]');
    if (rm) {
      const r = rows.find(x => x.a.id === rm.dataset.remove);
      if (!await confirmDialog('Remove assignment?', `${r.f.name} will no longer be assigned to ${r.s.name}, ${r.div.year} ${r.batch?.name || r.div.name}.`, 'Remove')) return;
      try { await rpc('remove_assignment', { id: r.a.id }); toast('Assignment removed'); rerender(); }
      catch (x) { toast(x.message, 'error'); }
    }
  });
  draw();
}
