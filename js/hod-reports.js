/* Department attendance reports with PDF and CSV export. */
import { html, $, csvCell, download } from './utils.js';
import { formatPercent } from './calc.js';
import { fmtStamp, todayISO } from './calendar.js';
import { icon, set, pageHead, toast, empty } from './ui.js';
import { isDemo } from './hod-api.js';
import { state, loadData, filterBar, academicDefs, attendanceRows, pct, dataTable } from './hod-common.js';
import { chart, clearCharts } from './hod-charts.js';

const TYPES = { department: 'Department-wide attendance', subject: 'Subject-wise attendance', year: 'Year-wise attendance', division: 'Division-wise attendance', student: 'Student-wise attendance', below: 'Below-threshold students' };

export function buildReport(d, type, v, threshold) {
  const grouped = (key, head) => {
    const map = new Map();
    for (const r of attendanceRows(d, v, true)) {
      const k = key(r);
      const g = map.get(k) || { name: k, a: 0, c: 0, students: new Map() };
      g.a += r.attended; g.c += r.conducted;
      const s = g.students.get(r.s.id) || [0, 0]; s[0] += r.attended; s[1] += r.conducted; g.students.set(r.s.id, s);
      map.set(k, g);
    }
    const list = [...map.values()].map(g => ({ ...g, percent: pct(g.a, g.c), under: [...g.students.values()].filter(([a, c]) => pct(a, c) < threshold).length }));
    return { head: [head, 'Students', 'Conducted (student-sessions)', 'Attended', 'Attendance', `Below ${threshold}%`], rows: list.map(g => [g.name, g.students.size, g.c, g.a, formatPercent(g.percent), g.under]), chart: list.map(g => [g.name, g.percent]) };
  };
  const base = attendanceRows(d, v, false);
  const total = { students: base.length, percent: pct(base.reduce((n, r) => n + r.attended, 0), base.reduce((n, r) => n + r.conducted, 0)), below: base.filter(r => r.percent < threshold).length };
  let body;
  if (type === 'subject') body = grouped(r => `${r.subjectName} (${r.s.year})`, 'Subject');
  else if (type === 'year') body = grouped(r => r.s.year, 'Year');
  else if (type === 'division') body = grouped(r => `${r.s.year} ${r.s.division}`, 'Division');
  else if (type === 'department') body = grouped(() => state.profile.department.name, 'Department');
  else {
    const list = (type === 'below' ? base.filter(r => r.percent < threshold).sort((a, b) => a.percent - b.percent) : base);
    body = { head: ['Student', 'PRN', 'Year', 'Div', 'Batch', 'Conducted', 'Attended', 'Attendance', 'Requirement', 'Exception'],
      rows: list.map(r => [r.s.name, r.s.prn, r.s.year, r.s.division, r.s.batchName, r.conducted, r.attended, formatPercent(r.percent), `${r.s.required}%`, r.s.exception ? `${r.s.exception.type} (${r.s.exception.status})` : '—']),
      chart: [[`At or above ${threshold}%`, total.students ? (total.students - total.below) / total.students * 100 : 0], [`Below ${threshold}%`, total.students ? total.below / total.students * 100 : 0]], chartNote: 'Share of students' };
  }
  return { title: TYPES[type], total, ...body };
}

const script = src => new Promise((res, rej) => {
  if (document.querySelector(`script[src="${src}"]`)) return res();
  const s = Object.assign(document.createElement('script'), { src, onload: res, onerror: () => { s.remove(); rej(new Error('Could not load the PDF library.')); } });
  document.head.append(s);
});

export async function reportsPage({ el, params, alive }) {
  const d = await loadData();
  if (!alive()) return;
  let type = TYPES[params.get('type')] ? params.get('type') : 'department', threshold = d.policy.regular, values, report, filterText;
  set(el, html`${pageHead('Reports', 'Department-level attendance reports')}
    <section class="card no-print"><div class="filters">
      <label>Report type<select id="type">${Object.entries(TYPES).map(([k, l]) => html`<option value="${k}" ${k === type ? 'selected' : ''}>${l}</option>`)}</select></label>
      <label>Academic year<input value="${state.year}" readonly title="Change with the selector in the top bar"></label>
      <label>Attendance threshold %<input type="number" id="th" min="0" max="100" value="${threshold}"></label></div>
      <div class="filters" id="flt" style="margin-top:8px"></div>
      <div class="actions"><button class="btn" id="csv">${icon('file-spreadsheet')}Export CSV</button><button class="btn btn-primary" id="pdf">${icon('file-down')}Export PDF</button></div></section>
    <section class="card report" id="out"></section>`);

  function draw() {
    clearCharts();
    report = buildReport(d, type, values, threshold);
    report.generated = fmtStamp(Date.now());
    const defs = academicDefs(d, ['sem', 'year', 'division', 'batch', 'subject', 'type']);
    filterText = [`Academic year: ${state.year}`, ...defs.filter(f => values[f.key]).map(f => `${f.label}: ${f.options(values).find(o => o[0] === values[f.key])[1]}`), `Threshold: ${threshold}%`].join(' · ');
    $('#csv', el).disabled = $('#pdf', el).disabled = !report.rows.length;
    const out = $('#out', el);
    set(out, html`<div><h2>VisionAuth · ${report.title}</h2><p class="muted small">${state.profile.department.name}${isDemo ? ' · DEMO DATA' : ''}<br>${filterText}<br>Generated ${report.generated}</p></div>
      <p><strong>Summary:</strong> ${report.total.students} students · ${formatPercent(report.total.percent)} attendance · ${report.total.below} below ${threshold}%</p>
      ${report.rows.length ? html`<div><p class="muted small">${report.chartNote || 'Attendance'}</p><div class="chart" style="height:${Math.max(180, report.chart.length * 24)}px"><canvas id="rc" role="img" aria-label="${report.chart.map(([n, v]) => `${n} ${formatPercent(v)}`).join(', ')}"></canvas></div></div><div id="rt"></div>` : empty('file-x', 'No data', 'No records match these filters.')}`);
    if (!report.rows.length) return;
    chart($('#rc', out), { horizontal: true, labels: report.chart.map(c => c[0]), values: report.chart.map(c => c[1]) });
    dataTable($('#rt', out), { caption: report.title, rows: report.rows, pageSize: 15, columns: report.head.map((h, i) => ({ label: h, value: r => r[i] })) });
  }
  const apply = () => draw();
  values = filterBar($('#flt', el), academicDefs(d, ['sem', 'year', 'division', 'batch', 'subject', 'type']), {}, apply);
  $('#type', el).addEventListener('change', e => { type = e.target.value; draw(); });
  $('#th', el).addEventListener('change', e => { threshold = Math.min(100, Math.max(0, Number(e.target.value) || 0)); e.target.value = threshold; draw(); });
  const name = () => `VisionAuth ${type} report ${todayISO()}`;
  $('#csv', el).addEventListener('click', () => {
    const lines = [['VisionAuth', report.title], [state.profile.department.name], ...(isDemo ? [['DEMO DATA']] : []), [filterText], ['Generated', report.generated], [], report.head, ...report.rows];
    download(`${name()}.csv`, `\ufeff${lines.map(l => l.map(csvCell).join(',')).join('\r\n')}`, 'text/csv;charset=utf-8');
    toast('CSV downloaded');
  });
  $('#pdf', el).addEventListener('click', async () => {
    try {
      await script('./assets/vendor/jspdf.umd.min.js');
      await script('./assets/vendor/jspdf.plugin.autotable.min.js');
      const doc = new window.jspdf.jsPDF({ orientation: 'landscape' });
      const a = t => String(t).replace(/[–—]/g, '-').replace(/·/g, '|');
      doc.setFillColor(15, 23, 42).rect(0, 0, 297, 18, 'F');
      doc.setTextColor(255).setFontSize(14).text(a(`VisionAuth | ${report.title}`), 14, 12);
      doc.setTextColor(30, 41, 59).setFontSize(9);
      const meta = [`${state.profile.department.name} | ${window.VISIONAUTH_CONFIG.institution}${isDemo ? ' | DEMO DATA' : ''}`, a(filterText), `Generated ${report.generated} by ${state.profile.name}`, `Summary: ${report.total.students} students, ${formatPercent(report.total.percent).replace('—', '-')} attendance, ${report.total.below} below ${threshold}%`];
      meta.forEach((t, i) => doc.text(t, 14, 26 + i * 5));
      const canvas = $('#rc', el);
      let y = 48;
      if (canvas) {
        const h = Math.min(report.chart.length > 14 ? 140 : 70, canvas.height * 260 / canvas.width);
        const flat = Object.assign(document.createElement('canvas'), { width: canvas.width, height: canvas.height });
        const g = flat.getContext('2d');
        g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--card'); g.fillRect(0, 0, flat.width, flat.height); g.drawImage(canvas, 0, 0);
        doc.addImage(flat.toDataURL('image/png'), 'PNG', 14, y, canvas.width * h / canvas.height, h);
        y += h + 6;
      }
      doc.autoTable({ startY: y, head: [report.head], body: report.rows.map(r => r.map(c => c === '—' ? '-' : a(c))), styles: { fontSize: 8 }, headStyles: { fillColor: [79, 70, 229] } });
      doc.save(`${name()}.pdf`);
      toast('PDF downloaded');
    } catch (e) { toast(e.message, 'error'); }
  });
  draw();
}
