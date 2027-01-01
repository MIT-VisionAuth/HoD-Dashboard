import { html, $, plural } from './utils.js';
import { formatPercent } from './calc.js';
const greeting = h => (h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening');
import { icon, set } from './ui.js';
import { state, loadData, pooled, pct, YEARS } from './hod-common.js';
import { chart } from './hod-charts.js';

export function subjectStats(d) {
  return d.subjects.map(s => {
    const recs = d.students.flatMap(st => st.records.filter(r => r.subjectId === s.id));
    return { s, percent: pct(recs.reduce((n, r) => n + r.attended, 0), recs.reduce((n, r) => n + r.conducted, 0)) };
  }).filter(x => x.percent !== null);
}

export async function overview({ el, alive }) {
  const d = await loadData();
  if (!alive()) return;
  const p = state.profile, overall = pooled(d.students), t = d.policy.regular;
  const below = d.students.filter(s => s.percent !== null && s.percent < t);
  const unmet = d.students.filter(s => s.percent !== null && !s.meets);
  const subjects = subjectStats(d).sort((a, b) => a.percent - b.percent);
  const divisions = d.divisions.map(x => ({ x, percent: pooled(d.students.filter(s => s.divisionId === x.id)), n: below.filter(s => s.divisionId === x.id).length }))
    .filter(x => x.percent !== null).sort((a, b) => b.n - a.n).slice(0, 3);
  const cats = [d.students.filter(s => s.percent >= 75).length, d.students.filter(s => s.percent >= 65 && s.percent < 75).length, d.students.filter(s => s.percent !== null && s.percent < 65).length];
  const years = YEARS.map(y => pooled(d.students.filter(s => s.year === y)));
  const stat = (ic, label, value, note) => html`<div class="stat"><span class="stat-label">${icon(ic)}${label}</span><strong>${value}</strong><small>${note}</small></div>`;

  set(el, html`
    <div class="page-head"><div><h1>${greeting(new Date().getHours())}, ${p.name}</h1><p class="muted">Here is the academic overview of your department.</p></div></div>
    <ul class="context-strip" aria-label="Department details"><li>${p.department.name}</li><li>Academic year ${state.year}</li><li>${d.semester}</li></ul>
    <section class="stats five" aria-label="Department summary">
      ${stat('users', 'Students', d.students.length, `across ${plural(YEARS.length, 'year')} of study`)}
      ${stat('graduation-cap', 'Faculty', d.faculty.length, `${d.faculty.filter(f => f.status === 'Active').length} active`)}
      ${stat('book-open', 'Subjects', d.subjects.length, `${d.subjects.filter(s => s.type === 'Lab').length} labs`)}
      ${stat('layout-grid', 'Divisions', d.divisions.length, plural(d.batches.length, 'batch', 'batches'))}
      <div class="stat"><span class="stat-label">${icon('percent')}Department attendance</span><strong>${formatPercent(overall)}</strong>
        <div class="progress" role="img" aria-label="${formatPercent(overall)} against ${t}% requirement"><span class="progress-fill fill-${overall < t ? 'low' : 'good'}" style="width:${overall || 0}%"></span><span class="progress-mark" style="left:${t}%"></span></div>
        <small>Requirement ${t}%</small></div>
    </section>
    <div class="grid dash">
      <section class="card span-2"><header class="card-head"><h2>Subject-wise attendance</h2><span class="muted small">Red bars are below ${t}%</span></header>
        <div class="chart" style="height:${Math.max(520, subjects.length * 26)}px"><canvas id="c-sub" role="img" aria-label="Lowest: ${subjects.slice(0, 3).map(x => `${x.s.name} ${formatPercent(x.percent)}`).join(', ')}"></canvas></div></section>
      <div class="grid" style="align-content:start">
        <section class="card"><header class="card-head"><h2>Students by category</h2></header>
          <div class="chart short"><canvas id="c-cat" role="img" aria-label="Good ${cats[0]}, Warning ${cats[1]}, Critical ${cats[2]}"></canvas></div>
          <p class="small muted">${d.students.length - unmet.length} meet their requirement (${t}%, or ${d.policy.exception}% with an approved exception); ${unmet.length} do not.</p></section>
        <section class="card"><header class="card-head"><h2>Year-wise attendance</h2></header>
          <div class="chart short"><canvas id="c-year" role="img" aria-label="${YEARS.map((y, i) => `${y} ${formatPercent(years[i])}`).join(', ')}"></canvas></div></section>
      </div>
      <section class="card"><header class="card-head"><h2>Lowest attendance subjects</h2></header><ul class="list">${subjects.slice(0, 3).map(x => html`<li><a class="insight" href="#/attendance?subject=${x.s.id}"><span><strong>${x.s.name}</strong><span class="sub">${x.s.year}</span></span><span>${formatPercent(x.percent)}</span></a></li>`)}</ul></section>
      <section class="card"><header class="card-head"><h2>Divisions needing attention</h2></header><ul class="list">${divisions.map(x => html`<li><a class="insight" href="#/attendance?year=${x.x.year}&division=${x.x.id}"><span><strong>${x.x.year} ${x.x.name}</strong><span class="sub">${x.n} below ${t}%</span></span><span>${formatPercent(x.percent)}</span></a></li>`)}</ul></section>
      <section class="card"><header class="card-head"><h2>Follow up</h2></header><ul class="list">
        <li><a class="insight" href="#/attendance?group=below75"><span><strong>Students below ${t}%</strong><span class="sub">${unmet.length} below their applicable requirement</span></span><span>${below.length}</span></a></li>
        <li><a class="insight" href="#/attendance"><span><strong>Incomplete records</strong><span class="sub">Classes with unfinalised sessions</span></span><span>${d.incomplete.length}</span></a></li></ul></section>
    </div>`);
  chart($('#c-sub', el), { horizontal: true, threshold: t, labels: subjects.map(x => `${x.s.name.replace('Laboratory', 'Lab')} (${x.s.year})`), values: subjects.map(x => x.percent) });
  chart($('#c-cat', el), { type: 'doughnut', labels: ['Good', 'Warning', 'Critical'], values: cats, colors: ['--success', '--warning', '--error'] });
  chart($('#c-year', el), { labels: YEARS, values: years.map(v => v || 0), threshold: t });
}
