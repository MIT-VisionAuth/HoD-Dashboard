import { html, $, $$ } from './utils.js';
import { theme, applyTheme } from './auth.js';
import { icon, set, pageHead, toast } from './ui.js';
import { rpc } from './hod-api.js';
import { formDialog } from './hod-common.js';

export async function settingsPage({ el, alive }) {
  const prefs = await rpc('preferences');
  if (!alive()) return;
  set(el, html`${pageHead('Settings', 'Your preferences. Roles and system settings are managed by the administrator.')}
    <section class="card"><header class="card-head"><h2>Appearance</h2></header><fieldset class="radios"><legend class="sr-only">Theme</legend>${[['light', 'Light mode'], ['dark', 'Dark mode'], ['system', 'System default']].map(([v, l]) => html`<label><input type="radio" name="theme" value="${v}" ${theme() === v ? 'checked' : ''}>${l}</label>`)}</fieldset></section>
    <section class="card"><header class="card-head"><h2>Notifications</h2></header>${[['attendanceAlerts', 'Low attendance alerts'], ['assignmentAlerts', 'Unassigned class alerts'], ['email', 'Email summaries']].map(([k, l]) => html`<label class="switch"><span>${l}</span><input type="checkbox" role="switch" data-pref="${k}" ${prefs[k] ? 'checked' : ''}></label>`)}</section>`);
  $$('[name=theme]', el).forEach(r => r.addEventListener('change', () => applyTheme(r.value)));
  $$('[data-pref]', el).forEach(c => c.addEventListener('change', async () => {
    try { await rpc('save_preferences', { [c.dataset.pref]: c.checked }); toast('Preference saved'); }
    catch (e) { c.checked = !c.checked; toast(e.message, 'error'); }
  }));
}

const FAQ = [['Can I correct a student’s attendance?', 'No. Faculty correct attendance with a mandatory reason. The HOD view is read-only.'],
  ['What does “Review required” mean in promotion?', 'The student is not marked eligible. Record a non-promotion with evidence, or resolve eligibility through the institution’s process.'],
  ['Why is a past year read-only?', 'Changes apply only to the current academic year.'],
  ['Who grants HOD access?', 'Only an administrator can grant or remove the HOD role.']];

export async function helpPage({ el }) {
  set(el, html`${pageHead('Help & Support', 'Common questions and support requests', html`<button class="btn btn-primary" id="contact">${icon('life-buoy')}Contact support</button>`)}
    <section class="card">${FAQ.map(([q, a]) => html`<details class="faq"><summary>${q}</summary><p>${a}</p></details>`)}</section>`);
  $('#contact', el).addEventListener('click', () => {
    let ref;
    formDialog({ title: 'Contact support', submit: 'Send', fields: [{ key: 'message', label: 'How can we help?', type: 'textarea', required: true, check: v => v.length < 10 ? 'Enter at least 10 characters.' : '' }],
      onSubmit: async v => { ref = await rpc('support_request', v); }, done: () => toast(`Request ${ref.id} sent`) });
  });
}
