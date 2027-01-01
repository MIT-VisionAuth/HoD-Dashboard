/* Shared HOD state, derived attendance figures and reusable table / filter / form components. */
import { html, $, $$, initials } from './utils.js';
import { formatPercent } from './calc.js';
import { icon, set, empty, dialog, badge, toast } from './ui.js';
import { rpc } from './hod-api.js';

export const YEARS = ['FY', 'SY', 'TY', 'Final Year'];
export const state = { year: null, profile: null };
export const readOnly = () => state.year !== state.profile.currentYear;
export const pct = (a, c) => (c ? (a / c) * 100 : null);
export const POLICY = { regular: 75, exception: 65 }; // defaults; the backend policy overrides them

export async function loadData() {
  const raw = await rpc('snapshot', { year: state.year });
  const policy = raw.policy || POLICY;
  const map = list => new Map(list.map(x => [x.id, x]));
  const d = { ...raw, policy, div: map(raw.divisions), batch: map(raw.batches), subject: map(raw.subjects), fac: map(raw.faculty) };
  const per = new Map(raw.students.map(s => [s.id, []]));
  raw.attendance.forEach(a => per.get(a.studentId)?.push(a));
  d.students = raw.students.map(s => {
    const records = per.get(s.id);
    const attended = records.reduce((n, r) => n + r.attended, 0), conducted = records.reduce((n, r) => n + r.conducted, 0);
    const approved = s.exception?.status === 'approved';
    const required = approved ? policy.exception : policy.regular;
    const percent = pct(attended, conducted);
    return { ...s, records, attended, conducted, percent, required, approved, meets: percent !== null && percent >= required,
      division: d.div.get(s.divisionId)?.name || '—', batchName: d.batch.get(s.batchId)?.name || '—' };
  });
  return d;
}

/** Visual category only. Whether a student meets the requirement also depends on approved exceptions. */
export const category = p => (p === null ? ['none', 'No records'] : p >= 75 ? ['good', 'Good'] : p >= 65 ? ['warn', 'Warning'] : ['low', 'Critical']);
export const catBadge = p => badge(category(p)[0], category(p)[1]);
export const excBadge = s => !s.exception ? '' : badge(s.exception.status === 'approved' ? 'info' : 'warn', `${s.exception.type} ${s.exception.status}`);
export const pooled = list => pct(list.reduce((n, x) => n + x.attended, 0), list.reduce((n, x) => n + x.conducted, 0));
export const person = (name, sub) => html`<span class="person"><span class="avatar" aria-hidden="true">${initials(name.replace(/^(Dr|Prof)\. /, ''))}</span><span><strong>${name}</strong>${sub ? html`<span class="sub">${sub}</span>` : ''}</span></span>`;
export const yearNotice = () => readOnly() ? html`<p class="notice">${icon('lock')}${state.year} is a past academic year and is read-only.</p>` : '';

/** Sortable, paginated table. columns: {label, value(row) for sorting, cell(row), num, nosort} */
export function dataTable(box, { columns, rows, pageSize = 12, caption, emptyText = 'No records match these filters.', onDraw }) {
  const st = { sort: -1, dir: 1, page: 0, rows };
  function draw() {
    const list = [...st.rows];
    if (st.sort >= 0) {
      const v = columns[st.sort].value;
      list.sort((a, b) => { const x = v(a), y = v(b); return st.dir * (typeof x === 'number' || x === null ? (x ?? -1) - (y ?? -1) : String(x).localeCompare(String(y), 'en', { numeric: true })); });
    }
    const pages = Math.max(1, Math.ceil(list.length / pageSize));
    st.page = Math.min(st.page, pages - 1);
    const shown = list.slice(st.page * pageSize, (st.page + 1) * pageSize);
    set(box, !list.length ? empty('search-x', 'Nothing to show', emptyText) : html`
      <div class="data-wrap" tabindex="0" role="region" aria-label="${caption}"><table class="data"><caption class="sr-only">${caption}</caption>
      <thead><tr>${columns.map((c, i) => html`<th scope="col" aria-sort="${st.sort === i ? (st.dir > 0 ? 'ascending' : 'descending') : 'none'}">${c.nosort ? c.label : html`<button type="button" data-sort="${i}">${c.label}${st.sort === i ? icon(st.dir > 0 ? 'arrow-up' : 'arrow-down') : ''}</button>`}</th>`)}</tr></thead>
      <tbody>${shown.map(r => html`<tr>${columns.map(c => html`<td class="${c.num ? 'num' : ''}">${c.cell ? c.cell(r) : c.value(r)}</td>`)}</tr>`)}</tbody></table></div>
      <div class="pager"><span>${st.page * pageSize + 1}–${st.page * pageSize + shown.length} of ${list.length}</span><div>
        <button class="btn btn-small" type="button" data-page="-1" ${st.page === 0 ? 'disabled' : ''}>Previous</button><span>Page ${st.page + 1} of ${pages}</span>
        <button class="btn btn-small" type="button" data-page="1" ${st.page >= pages - 1 ? 'disabled' : ''}>Next</button></div></div>`);
    onDraw?.(shown);
  }
  box.onclick = e => {
    const s = e.target.closest('[data-sort]'), p = e.target.closest('[data-page]');
    if (s) { const i = Number(s.dataset.sort); st.dir = st.sort === i ? -st.dir : 1; st.sort = i; draw(); $(`[data-sort="${i}"]`, box)?.focus(); }
    if (p) { st.page += Number(p.dataset.page); draw(); $(`[data-page="${p.dataset.page}"]:not([disabled])`, box)?.focus(); }
  };
  draw();
  return { update(next) { st.rows = next; st.page = 0; draw(); }, redraw: draw };
}

const options = (list, current) => list.map(([v, l]) => html`<option value="${v}" ${String(v) === String(current ?? '') ? 'selected' : ''}>${l}</option>`);

/** Linked filters: each def's options(values) is recomputed, and invalid selections are reset. */
export function filterBar(box, defs, initial, onChange) {
  const values = Object.fromEntries(defs.map(f => [f.key, initial[f.key] ?? '']));
  function draw() {
    const lists = defs.map(f => {
      if (f.type === 'search') return null;
      const list = f.options(values);
      if (!list.some(([v]) => String(v) === String(values[f.key]))) values[f.key] = '';
      return list;
    });
    set(box, html`${defs.map((f, i) => html`<label>${f.label}${f.type === 'search' ? html`<input type="search" data-f="${f.key}" value="${values[f.key]}" placeholder="${f.placeholder || ''}">`
      : html`<select data-f="${f.key}"><option value="">All</option>${options(lists[i], values[f.key])}</select>`}</label>`)}`);
  }
  box.oninput = e => {
    const k = e.target.dataset.f;
    if (!k) return;
    values[k] = e.target.value;
    if (e.target.type !== 'search') { draw(); $(`[data-f="${k}"]`, box).focus(); }
    onChange(values);
  };
  draw();
  return values;
}

/** Year → division → batch → subject → type filters shared by attendance, students and reports. */
export function academicDefs(d, keys) {
  const divs = v => d.divisions.filter(x => !v.year || x.year === v.year);
  const all = {
    sem: { label: 'Semester', options: () => [['Odd', 'Odd'], ['Even', 'Even']] },
    year: { label: 'Year of study', options: () => YEARS.map(y => [y, y]) },
    division: { label: 'Division', options: v => divs(v).map(x => [x.id, v.year ? x.name : `${x.year} ${x.name}`]) },
    batch: { label: 'Batch', options: v => d.batches.filter(b => (!v.division || b.divisionId === v.division) && divs(v).some(x => x.id === b.divisionId)).map(b => [b.id, v.division ? b.name : `${d.div.get(b.divisionId).year} ${b.name}`]) },
    subject: { label: 'Subject', options: v => d.subjects.filter(s => (!v.year || s.year === v.year) && (!v.division || s.divisionIds.includes(v.division)) && (!v.type || s.type === v.type)).map(s => [s.id, s.name]) },
    type: { label: 'Subject type', options: () => [['Theory', 'Theory'], ['Lab', 'Lab']] }
  };
  return keys.map(key => ({ key, ...all[key] }));
}

export const matchStudent = (s, v) => (!v.year || s.year === v.year) && (!v.division || s.divisionId === v.division) && (!v.batch || s.batchId === v.batch)
  && (!v.q || `${s.name} ${s.prn}`.toLowerCase().includes(v.q.toLowerCase()));

/** One row per student (subjectWise=false) or per student and subject, honouring subject filters. */
export function attendanceRows(d, v, subjectWise) {
  const ok = r => { const s = d.subject.get(r.subjectId); return (!v.subject || s.id === v.subject) && (!v.type || s.type === v.type) && (!v.sem || s.semester === v.sem); };
  return d.students.filter(s => matchStudent(s, v)).flatMap(s => {
    const recs = s.records.filter(ok);
    if (!recs.length) return [];
    const make = (list, subjectName) => {
      const attended = list.reduce((n, r) => n + r.attended, 0), conducted = list.reduce((n, r) => n + r.conducted, 0), percent = pct(attended, conducted);
      return { s, subjectName, attended, conducted, absent: conducted - attended, percent, meets: percent !== null && percent >= s.required };
    };
    return subjectWise ? recs.map(r => make([r], d.subject.get(r.subjectId).name))
      : [make(recs, v.subject ? d.subject.get(v.subject).name : `All (${recs.length})`)];
  });
}

export const ATT_COLUMNS = [
  { label: 'Student', value: r => r.s.name, cell: r => person(r.s.name, r.s.prn) },
  { label: 'Year', value: r => YEARS.indexOf(r.s.year), cell: r => r.s.year },
  { label: 'Div', value: r => r.s.division }, { label: 'Batch', value: r => r.s.batchName },
  { label: 'Subject', value: r => r.subjectName },
  { label: 'Conducted', num: true, value: r => r.conducted }, { label: 'Attended', num: true, value: r => r.attended }, { label: 'Absent', num: true, value: r => r.absent },
  { label: 'Attendance', num: true, value: r => r.percent, cell: r => formatPercent(r.percent) },
  { label: 'Status', value: r => r.percent, cell: r => html`${catBadge(r.percent)} ${excBadge(r.s)}${r.meets ? '' : html`<span class="sub">Below ${r.s.required}% requirement</span>`}` }
];

/** Modal form with validation. fields: {key,label,type,options(values),required,check(value,values),show(values),readonly,accept} */
export function formDialog({ title, fields, values = {}, intro = '', submit = 'Save', onSubmit, done }) {
  const v = { ...values };
  const d = dialog({ title, body: html`${intro}<form novalidate id="hf"></form>`, footer: html`<button class="btn" data-close type="button">Cancel</button><button class="btn btn-primary" type="submit" form="hf">${submit}</button>` });
  const form = $('form', d.el), files = {};
  function draw() {
    set(form, html`${fields.map(f => {
      if (f.show && !f.show(v)) return '';
      const id = `f-${f.key}`, err = html`<small class="error" data-error="${f.key}" role="alert"></small>`;
      if (f.type === 'checks') {
        const list = f.options(v);
        v[f.key] = (v[f.key] || []).filter(x => list.some(([o]) => o === x));
        return html`<fieldset id="${id}" tabindex="-1"><legend>${f.label}</legend><div class="checks">${list.length ? list.map(([o, l]) => html`<label class="check"><input type="checkbox" name="${f.key}" value="${o}" ${v[f.key].includes(o) ? 'checked' : ''}>${l}</label>`) : html`<span class="muted small">Nothing available yet.</span>`}</div>${err}</fieldset>`;
      }
      let control;
      if (f.type === 'select') {
        const list = f.options(v);
        if (!list.some(([o]) => String(o) === String(v[f.key] ?? ''))) v[f.key] = '';
        control = html`<select id="${id}" name="${f.key}" ${f.readonly ? 'disabled' : ''}><option value="">Select</option>${options(list, v[f.key])}</select>`;
      } else if (f.type === 'textarea') control = html`<textarea id="${id}" name="${f.key}" rows="3" maxlength="500">${v[f.key] || ''}</textarea>`;
      else if (f.type === 'file') control = html`<input id="${id}" name="${f.key}" type="file" accept="${f.accept}">`;
      else control = html`<input id="${id}" name="${f.key}" type="${f.type || 'text'}" value="${v[f.key] ?? ''}" maxlength="80" ${f.readonly ? 'readonly' : ''}>`;
      return html`<div class="field"><label for="${id}">${f.label}</label>${control}${err}</div>`;
    })}`);
  }
  form.addEventListener('change', e => {
    const { name, type } = e.target;
    if (type === 'file') { files[name] = e.target.files[0]; return; }
    if (type === 'checkbox') v[name] = $$(`[name="${name}"]:checked`, form).map(i => i.value);
    else v[name] = e.target.value;
    if (type === 'checkbox' || e.target.tagName === 'SELECT') {
      if (!fields.some(f => f.type === 'file')) { draw(); (type === 'checkbox' ? $(`[name="${name}"][value="${e.target.value}"]`, form) : $(`[name="${name}"]`, form))?.focus(); }
    }
  });
  form.addEventListener('input', e => { if (!['file', 'checkbox'].includes(e.target.type) && e.target.tagName !== 'SELECT') v[e.target.name] = e.target.value; });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    let first;
    for (const f of fields) {
      const out = $(`[data-error="${f.key}"]`, form);
      if (!out) continue;
      const val = f.type === 'file' ? files[f.key] : typeof v[f.key] === 'string' ? v[f.key].trim() : v[f.key];
      const msg = f.required && (!val || (Array.isArray(val) && !val.length)) ? `${f.label} is required.` : val && f.check ? f.check(val, v) : '';
      out.textContent = msg || '';
      $(`#f-${f.key}`, form)?.toggleAttribute('aria-invalid', Boolean(msg));
      if (msg) first ||= $(`#f-${f.key}`, form);
    }
    if (first) return first.focus();
    const btn = $('[type=submit]', d.el);
    btn.disabled = true; btn.classList.add('loading');
    try {
      const clean = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, typeof x === 'string' ? x.trim() : x]));
      await onSubmit(clean, files);
      d.close(); done?.();
    } catch (err) { btn.disabled = false; btn.classList.remove('loading'); toast(err.message, 'error'); }
  });
  draw();
  return d;
}
