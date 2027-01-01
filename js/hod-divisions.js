import { html, $, $$ } from './utils.js';
import { icon, set, pageHead, badge, toast, dialog } from './ui.js';
import { rpc } from './hod-api.js';
import { state, loadData, dataTable, formDialog, readOnly, yearNotice, YEARS } from './hod-common.js';

let tab = 'divisions';
const NAME = v => /^[A-Za-z0-9-]{1,10}$/.test(v) ? '' : 'Use up to 10 letters, digits or hyphens.';

export async function divisionsPage({ el, alive, rerender }) {
  const d = await loadData();
  if (!alive()) return;
  const inDiv = id => d.students.filter(s => s.divisionId === id), inBatch = id => d.students.filter(s => s.batchId === id);
  const labs = b => d.subjects.filter(s => s.batchIds.includes(b.id)).map(s => s.name).join(', ') || '—';
  const label = id => { const x = d.div.get(id); return `${x.year} ${x.name}`; };
  set(el, html`${pageHead('Divisions & Batches', 'Class structure of your department', html`<span id="add"></span>`)}${yearNotice()}
    <div class="segmented" role="tablist">${[['divisions', 'Divisions'], ['batches', 'Batches']].map(([k, l]) => html`<button role="tab" data-tab="${k}" aria-selected="${String(tab === k)}">${l}</button>`)}</div>
    <section class="card" id="tbl"></section>`);
  const done = msg => () => { toast(msg); rerender(); };

  const division = x => formDialog({
    title: x ? 'Edit division' : 'Add division', values: x ? { ...x } : { status: 'Active', academicYear: state.year },
    fields: [
      { key: 'name', label: 'Division name', required: true, check: NAME },
      { key: 'academicYear', label: 'Academic year', readonly: true },
      { key: 'year', label: 'Year of study', type: 'select', required: true, readonly: Boolean(x), options: () => YEARS.map(y => [y, y]) },
      { key: 'classTeacherId', label: 'Class teacher (optional)', type: 'select', options: () => d.faculty.map(f => [f.id, f.name]) },
      { key: 'status', label: 'Status', type: 'select', required: true, options: () => [['Active', 'Active'], ['Inactive', 'Inactive']] }],
    onSubmit: v => rpc('save_division', v), done: done(x ? 'Division updated' : 'Division added')
  });
  const batch = b => formDialog({
    title: b ? 'Edit batch' : 'Create batch', values: b ? { ...b } : {},
    fields: [
      { key: 'divisionId', label: 'Division', type: 'select', required: true, readonly: Boolean(b), options: () => d.divisions.filter(x => x.status === 'Active' || b).map(x => [x.id, label(x.id)]) },
      { key: 'name', label: 'Batch name', required: true, check: NAME }],
    onSubmit: v => rpc('save_batch', v), done: done(b ? 'Batch updated' : 'Batch created')
  });
  const assign = b => formDialog({
    title: `Move students into ${b.name}`, submit: 'Move students', values: { studentIds: [] },
    intro: html`<p class="muted small">Only students of ${label(b.divisionId)} who are not already in ${b.name} are listed. A student belongs to one batch.</p>`,
    fields: [{ key: 'studentIds', label: 'Students', type: 'checks', required: true, options: () => inDiv(b.divisionId).filter(s => s.batchId !== b.id).map(s => [s.id, `${s.name} · ${s.prn} (${s.batchName})`]) }],
    onSubmit: v => rpc('assign_batch_students', { batchId: b.id, studentIds: v.studentIds }), done: done('Students moved')
  });
  const view = (title, facts, students) => dialog({ side: true, title, body: html`
    <dl class="details">${facts.map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>
    <h3>Students (${students.length})</h3><ul class="list">${students.map(s => html`<li><div><strong>${s.name}</strong><span class="sub">${s.prn}</span></div><span class="muted">${s.batchName}</span></li>`)}</ul>` });
  const actions = (kind, id, extra = '') => html`<span class="nowrap"><button class="btn btn-small" data-view="${kind}:${id}">View</button> ${readOnly() ? '' : html`<button class="btn btn-small" data-edit="${kind}:${id}">Edit</button> ${extra}`}</span>`;

  function draw() {
    set($('#add', el), readOnly() ? '' : html`<button class="btn btn-primary" data-add>${icon('plus')}${tab === 'divisions' ? 'Add Division' : 'Create Batch'}</button>`);
    const box = $('#tbl', el);
    dataTable(box, tab === 'divisions' ? { caption: 'Divisions', rows: d.divisions, columns: [
      { label: 'Division', value: x => x.name }, { label: 'Academic year', value: x => x.academicYear }, { label: 'Year of study', value: x => YEARS.indexOf(x.year), cell: x => x.year },
      { label: 'Students', num: true, value: x => inDiv(x.id).length }, { label: 'Class teacher', value: x => d.fac.get(x.classTeacherId)?.name || '—' },
      { label: 'Status', value: x => x.status, cell: x => badge(x.status === 'Active' ? 'good' : 'none', x.status) }, { label: 'Actions', nosort: true, cell: x => actions('d', x.id) }] }
      : { caption: 'Batches', rows: d.batches, columns: [
        { label: 'Batch', value: b => b.name }, { label: 'Division', value: b => d.div.get(b.divisionId).name }, { label: 'Academic year', value: b => d.div.get(b.divisionId).academicYear },
        { label: 'Year of study', value: b => YEARS.indexOf(d.div.get(b.divisionId).year), cell: b => d.div.get(b.divisionId).year },
        { label: 'Students', num: true, value: b => inBatch(b.id).length }, { label: 'Lab subjects', value: labs },
        { label: 'Actions', nosort: true, cell: b => actions('b', b.id, html`<button class="btn btn-small" data-assign="${b.id}">Assign students</button>`) }] });
  }
  el.addEventListener('click', e => {
    const t = e.target.closest('[data-tab]');
    if (t) { tab = t.dataset.tab; $$('[data-tab]', el).forEach(x => x.setAttribute('aria-selected', String(x === t))); draw(); }
    if (e.target.closest('[data-add]')) tab === 'divisions' ? division() : batch();
    const ed = e.target.closest('[data-edit]')?.dataset.edit?.split(':');
    if (ed) ed[0] === 'd' ? division(d.div.get(ed[1])) : batch(d.batch.get(ed[1]));
    const a = e.target.closest('[data-assign]');
    if (a) assign(d.batch.get(a.dataset.assign));
    const v = e.target.closest('[data-view]')?.dataset.view.split(':');
    if (v?.[0] === 'd') { const x = d.div.get(v[1]); view(`Division ${label(x.id)}`, [['Class teacher', d.fac.get(x.classTeacherId)?.name || '—'], ['Status', x.status], ['Batches', d.batches.filter(b => b.divisionId === x.id).map(b => b.name).join(', ') || '—'], ['Subjects', d.subjects.filter(s => s.divisionIds.includes(x.id)).map(s => s.name).join(', ') || '—']], inDiv(x.id)); }
    if (v?.[0] === 'b') { const b = d.batch.get(v[1]); view(`Batch ${b.name}`, [['Division', label(b.divisionId)], ['Lab subjects', labs(b)]], inBatch(b.id)); }
  });
  draw();
}
