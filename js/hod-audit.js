/* Audit log – read only. There is intentionally no edit or delete call. */
import { html, $ } from './utils.js';
import { fmtStamp, toISO } from './calendar.js';
import { set, pageHead } from './ui.js';
import { rpc } from './hod-api.js';
import { filterBar, dataTable } from './hod-common.js';

export async function auditPage({ el, alive }) {
  const log = await rpc('audit_log');
  if (!alive()) return;
  set(el, html`${pageHead('Audit Logs', 'Department changes. Entries cannot be edited or deleted.')}
    <section class="card"><div class="filters" id="flt"></div>
      <div class="filters" style="margin-top:8px"><label>From<input type="date" id="from"></label><label>To<input type="date" id="to"></label></div></section>
    <section class="card" id="tbl"></section>`);
  let table, values;
  const uniq = k => [...new Set(log.map(a => a[k]))].sort().map(x => [x, x]);
  const apply = () => {
    const from = $('#from', el).value, to = $('#to', el).value, q = values.q.toLowerCase();
    const rows = log.filter(a => (!values.module || a.module === values.module) && (!values.action || a.action === values.action)
      && (!from || toISO(new Date(a.at)) >= from) && (!to || toISO(new Date(a.at)) <= to)
      && (!q || `${a.user} ${a.action} ${a.recordId} ${a.description} ${a.before} ${a.after}`.toLowerCase().includes(q)));
    table ? table.update(rows) : (table = dataTable($('#tbl', el), { caption: 'Audit log', rows, emptyText: 'No matching entries.', columns: [
      { label: 'Timestamp', value: a => a.at, cell: a => html`<span class="nowrap">${fmtStamp(a.at)}</span>` }, { label: 'User', value: a => a.user }, { label: 'Action', value: a => a.action },
      { label: 'Module', value: a => a.module }, { label: 'Record ID', value: a => a.recordId }, { label: 'Description', value: a => a.description },
      { label: 'Previous value', value: a => a.before, cell: a => html`<div class="diff">${a.before || '—'}</div>` }, { label: 'New value', value: a => a.after, cell: a => html`<div class="diff">${a.after || '—'}</div>` }] }));
  };
  values = filterBar($('#flt', el), [{ key: 'q', label: 'Search', type: 'search' }, { key: 'module', label: 'Module', options: () => uniq('module') }, { key: 'action', label: 'Action', options: () => uniq('action') }], {}, apply);
  $('#from', el).addEventListener('change', apply); $('#to', el).addEventListener('change', apply);
  apply();
}
