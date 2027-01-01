/* Chart.js in the shared VisionAuth style: same tokens, tooltips and motion preference. */
const live = new Set();
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
export function clearCharts() { live.forEach(c => c.destroy()); live.clear(); }

export function chart(canvas, { type = 'bar', labels, values, colors, horizontal = false, threshold }) {
  const text = css('--text-2'), grid = css('--border'), ring = type === 'doughnut';
  const bar = values.map(v => css(threshold && v < threshold ? '--error' : '--primary'));
  const value = { min: 0, max: 100, grid: { color: grid }, ticks: { color: text, callback: v => `${v}%` } };
  const cat = { grid: { display: false }, ticks: { color: text, autoSkip: false, callback(i) { const l = this.getLabelForValue(i); return horizontal && innerWidth < 640 && l.length > 18 ? `${l.slice(0, 17)}…` : l; } } };
  const c = new window.Chart(canvas, {
    type,
    data: { labels, datasets: [{ data: values, backgroundColor: colors ? colors.map(css) : bar, borderRadius: ring ? 0 : 4, borderColor: css('--card'), borderWidth: ring ? 2 : 0, maxBarThickness: 30 }] },
    options: {
      maintainAspectRatio: false, indexAxis: horizontal ? 'y' : 'x',
      animation: matchMedia('(prefers-reduced-motion: reduce)').matches ? false : { duration: 200 },
      ...(ring ? { cutout: '68%' } : { scales: horizontal ? { x: value, y: cat } : { x: cat, y: value } }),
      plugins: { legend: { display: ring, position: 'bottom', labels: { color: text, boxWidth: 10, boxHeight: 10 } },
        tooltip: { callbacks: { label: x => ring ? `${x.label}: ${x.parsed} students` : `${Math.floor((horizontal ? x.parsed.x : x.parsed.y) * 10) / 10}%` } } }
    }
  });
  live.add(c);
}
