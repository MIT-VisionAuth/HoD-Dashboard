import { html, $ } from './utils.js';
import { icon, set, pageHead, badge, toast } from './ui.js';
import { rpc } from './hod-api.js';
import { state, loadData, filterBar, academicDefs, dataTable, formDialog, readOnly, yearNotice, YEARS } from './hod-common.js';

export async function subjectsPage({ el, alive, rerender }) {
  const d = await loadData();
  if (!alive()) return;
  const divName = id => { const x = d.div.get(id); return x ? x.name : '?'; };
  const faculty = s => [...new Set(d.assignments.filter(a => a.subjectId === s.id).map(a => d.fac.get(a.facultyId)?.name))];
  set(el, html`${pageHead('Subjects', 'Subjects of your department, configurable per division', readOnly() ? '' : html`<button class="btn btn-primary" data-add>${icon('plus')}Add Subject</button>`)}${yearNotice()}
    <section class="card"><div class="filters" id="flt"></div></section><section class="card" id="tbl"></section>`);

  const edit = (s) => formDialog({
    title: s ? 'Edit subject' : 'Add subject',
    values: s ? { ...s, credits: String(s.credits) } : { academicYear: state.year, semester: 'Odd', divisionIds: [], batchIds: [], status: 'Active' },
    fields: [
      { key: 'code', label: 'Subject code', required: true, check: (v, all) => !/^[A-Za-z0-9-]{3,20}$/.test(v) ? 'Use 3–20 letters, digits or hyphens.' : d.subjects.some(x => x.id !== all.id && x.code.toLowerCase() === v.toLowerCase()) ? 'This code already exists.' : '' },
      { key: 'name', label: 'Subject name', required: true },
      { key: 'description', label: 'Description', type: 'textarea' },
      { key: 'academicYear', label: 'Academic year', readonly: true },
      { key: 'semester', label: 'Semester', type: 'select', required: true, options: () => [['Odd', 'Odd'], ['Even', 'Even']] },
      { key: 'year', label: 'Year of study', type: 'select', required: true, options: () => YEARS.map(y => [y, y]) },
      { key: 'type', label: 'Subject type', type: 'select', required: true, options: () => [['Theory', 'Theory'], ['Lab', 'Lab']] },
      { key: 'credits', label: 'Credits', type: 'number', required: true, check: v => !/^\d+$/.test(v) || v < 1 || v > 6 ? 'Enter a whole number from 1 to 6.' : '' },
      { key: 'divisionIds', label: 'Applicable divisions', type: 'checks', required: true, options: v => d.divisions.filter(x => x.year === v.year && x.status === 'Active').map(x => [x.id, `${x.year} ${x.name}`]) },
      { key: 'batchIds', label: 'Applicable batches', type: 'checks', required: true, show: v => v.type === 'Lab', options: v => d.batches.filter(b => (v.divisionIds || []).includes(b.divisionId)).map(b => [b.id, b.name]) },
      ...(s ? [{ key: 'status', label: 'Status', type: 'select', required: true, options: () => [['Active', 'Active'], ['Inactive', 'Inactive']] }] : [])
    ],
    onSubmit: v => rpc('save_subject', { ...v, credits: Number(v.credits), batchIds: v.type === 'Lab' ? v.batchIds : [] }),
    done: () => { toast(s ? 'Subject updated' : 'Subject added'); rerender(); }
  });

  let table;
  const apply = v => {
    const rows = d.subjects.filter(s => (!v.q || `${s.code} ${s.name}`.toLowerCase().includes(v.q.toLowerCase())) && (!v.sem || s.semester === v.sem) && (!v.year || s.year === v.year)
      && (!v.division || s.divisionIds.includes(v.division)) && (!v.type || s.type === v.type));
    table ? table.update(rows) : (table = dataTable($('#tbl', el), { caption: 'Subjects', rows, columns: [
      { label: 'Code', value: s => s.code, cell: s => html`<span class="nowrap">${s.code}</span>` }, { label: 'Subject', value: s => s.name },
      { label: 'Academic year', value: s => s.academicYear }, { label: 'Semester', value: s => s.semester }, { label: 'Year', value: s => YEARS.indexOf(s.year), cell: s => s.year },
      { label: 'Divisions', value: s => s.divisionIds.map(divName).join(', ') }, { label: 'Type', value: s => s.type }, { label: 'Credits', num: true, value: s => s.credits },
      { label: 'Faculty', value: s => faculty(s).join(', '), cell: s => faculty(s).join(', ') || badge('warn', 'Unassigned') },
      { label: 'Status', value: s => s.status, cell: s => badge(s.status === 'Active' ? 'good' : 'none', s.status) },
      { label: 'Action', nosort: true, cell: s => readOnly() ? '—' : html`<button class="btn btn-small" data-edit="${s.id}">Edit<span class="sr-only"> ${s.name}</span></button>` }] }));
  };
  apply(filterBar($('#flt', el), [{ key: 'q', label: 'Search', type: 'search', placeholder: 'Code or name' }, ...academicDefs(d, ['sem', 'year', 'division', 'type'])], {}, apply));
  el.addEventListener('click', e => {
    if (e.target.closest('[data-add]')) edit();
    const b = e.target.closest('[data-edit]');
    if (b) edit(d.subject.get(b.dataset.edit));
  });
}
