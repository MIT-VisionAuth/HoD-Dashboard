/* HOD application shell. */
import { html, $, $$, prefs, initials } from './utils.js';
import { applyTheme } from './auth.js';
import { set, icon, paintIcons, dialog, confirmDialog, toast, empty } from './ui.js';
import { rpc, isDemo } from './hod-api.js';
import { state } from './hod-common.js';
import { clearCharts } from './hod-charts.js';
import { NAV, start, refresh } from './hod-router.js';

const shell = $('#shell'), sidebar = $('#sidebar'), mobile = matchMedia('(max-width: 900px)');
set($('#nav'), html`${NAV.map(([id, label, ic]) => html`<li><a href="#/${id}" data-nav="${id}" data-tooltip="${label}">${icon(ic)}<span class="label">${label}</span></a></li>`)}`);

function drawer(open) {
  shell.classList.toggle('drawer-open', open);
  sidebar.inert = mobile.matches && !open;
  $('#content').inert = mobile.matches && open;
  if (open) $('#nav a').focus();
}
const collapse = on => { shell.classList.toggle('collapsed', on); $('#menu-btn').setAttribute('aria-expanded', String(!on)); };
$('#menu-btn').addEventListener('click', () => {
  if (mobile.matches) return drawer(true);
  const on = !shell.classList.contains('collapsed'); collapse(on); prefs.set('hodSidebar', on ? 'collapsed' : 'open');
});
$('#scrim').addEventListener('click', () => drawer(false));
sidebar.addEventListener('click', e => { if (mobile.matches && e.target.closest('a,button')) drawer(false); });
mobile.addEventListener('change', () => drawer(false));
collapse(prefs.get('hodSidebar', innerWidth < 1100 ? 'collapsed' : 'open') === 'collapsed');
drawer(false);

const menus = [['#bell', '#bell-pop'], ['#avatar-btn', '#user-pop']];
const closeMenus = except => menus.forEach(([b, p]) => { if (p !== except) { $(p).hidden = true; $(b).setAttribute('aria-expanded', 'false'); } });
async function notes() {
  const list = await rpc('notifications').catch(() => []);
  const unread = list.filter(n => !n.read).length;
  $('#unread').textContent = unread; $('#unread').hidden = !unread;
  $('#bell').setAttribute('aria-label', `Notifications, ${unread} unread`);
  set($('#bell-pop'), html`<div class="pop-head"><strong>Notifications</strong>${unread ? html`<button class="btn btn-quiet btn-small" data-readall>Mark all as read</button>` : ''}</div>
    ${list.length ? html`<ul class="notes compact">${list.map(n => html`<li class="note ${n.read ? '' : 'unread'}"><span class="note-icon">${icon('bell')}</span><div><a href="${/^#\//.test(n.link) ? n.link : '#/overview'}"><strong>${n.title}</strong></a><p>${n.body}</p></div></li>`)}</ul>` : html`<p class="pad muted">Nothing new.</p>`}`);
}
menus.forEach(([b, p]) => $(b).addEventListener('click', () => { const open = $(p).hidden; closeMenus(p); $(p).hidden = !open; $(b).setAttribute('aria-expanded', String(open)); }));

async function logout() {
  if (!await confirmDialog('Log out?', 'You will need to sign in again.', 'Log out')) return;
  try {
    if (!isDemo) { const { api } = await import('./api.js'); await api.logout(); return location.assign(new URL(window.VISIONAUTH_CONFIG.loginUrl, location.href)); }
    set(document.body, empty('log-out', 'Signed out', 'This is demo mode; no password is needed.', html`<a class="btn btn-primary" href="./index.html">Return to demo</a>`));
  } catch { toast('Logout failed, so your session may still be active. Please retry.', 'error'); }
}
document.addEventListener('click', async e => {
  if (e.target.closest('[data-readall]')) { await rpc('read_notifications'); await notes(); return; }
  if (e.target.closest('[data-logout-shell]')) { closeMenus(); logout(); }
  if (e.target.isConnected && (!e.target.closest('.menu-wrap') || e.target.closest('.popover a, #view-profile'))) closeMenus();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('dialog[open]')) { closeMenus(); if (shell.classList.contains('drawer-open')) { drawer(false); $('#menu-btn').focus(); } } });
$('#view-profile').addEventListener('click', () => {
  const p = state.profile;
  dialog({ title: 'My profile', body: html`<dl class="details">${[['Name', p.name], ['Designation', p.designation], ['Department', p.department.name], ['College email', p.email]].map(([k, v]) => html`<div><dt>${k}</dt><dd>${v}</dd></div>`)}</dl><p class="muted small">Managed by the administrator.</p>` });
});
$('#skip').addEventListener('click', e => { e.preventDefault(); $('#main').focus(); });
$('#theme-btn').addEventListener('click', () => applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));
window.addEventListener('va:theme', () => { if (state.profile && /^#?\/?(overview|reports.*)?$/.test(location.hash)) refresh(); });
$('#year').addEventListener('change', e => { state.year = e.target.value; refresh(); });

(async function init() {
  $('#demo-flag').hidden = !isDemo;
  $('#institution').textContent = window.VISIONAUTH_CONFIG.institution;
  $('#version').textContent = `Version ${window.VISIONAUTH_CONFIG.appVersion}`;
  applyTheme();
  try { state.profile = await rpc('profile'); }
  catch (e) { return set($('#main'), empty('alert-octagon', 'Could not open the dashboard', e.message, html`<a class="btn" href="./login.html">Sign in</a>`)); }
  const p = state.profile;
  state.year = p.currentYear;
  set($('#year'), html`${p.years.map(y => html`<option value="${y}">AY ${y}</option>`)}`);
  $('#who').textContent = p.name;
  $('#who-role').textContent = `HOD, ${p.department.name}`;
  $('#av').textContent = initials(p.name.replace(/^(Dr|Prof)\. /, ''));
  $('#crumb-dept').textContent = p.department.name;
  notes();
  start((name, route) => {
    clearCharts();
    $$('[data-nav]').forEach(a => a.dataset.nav === name ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    $('#crumb').textContent = route?.title || 'Not found';
    document.title = `${route?.title || 'Not found'} · VisionAuth HOD`;
    closeMenus(); paintIcons();
  });
})();
