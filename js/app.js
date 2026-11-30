import * as CFG from './config.js';
import { termLabel, DEPARTMENTS, FACULTIES, FORUM_SPECIAL, CATALOGUE_URL, deptOf } from './warwick.js';
import { infoHtml } from './info.js';

/* ---------- backend: real Supabase or local demo ---------- */
const DEMO = !CFG.SUPABASE_URL || !CFG.SUPABASE_ANON_KEY;
let api, DEMO_CODE = '';
if (DEMO) {
  const m = await import('./api-demo.js');
  api = m.createDemoApi(); DEMO_CODE = m.DEMO_CODE;
} else {
  const m = await import('./api-supabase.js');
  api = m.createSupabaseApi(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);
}

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const app = $('#app'), dlg = $('#dlg'), dlgBody = $('#dlg-body');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAYS_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const KINDS = ['Seminar', 'Workshop', 'Lab', 'Tutorial', 'Lecture', 'Other'];
const t5 = s => String(s || '').slice(0, 5);
const mins = s => +t5(s).slice(0, 2) * 60 + +t5(s).slice(3, 5);
const norm = s => String(s || '').trim().toUpperCase();
const when = c => `${DAYS[c.day]} ${t5(c.start_time)}–${t5(c.end_time)}`;
const firstName = n => String(n || 'Student').split(' ')[0];
const yearLabel = y => (+y === 0 ? 'Foundation' : 'Year ' + y);
const DOMAINS = CFG.ALLOWED_EMAIL_DOMAINS || [];
const emailOk = e => DOMAINS.some(d => e.toLowerCase().endsWith('@' + d));

let toastT;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 3200);
}
async function run(btn, fn) {
  if (btn) btn.disabled = true;
  try { return await fn(); } catch (e) { toast(e.message || 'Something went wrong'); } finally { if (btn) btn.disabled = false; }
}

/* ---------- state ---------- */
const S = {
  user: null, profile: null, contact: null,
  classes: [], market: [], requests: [], contacts: new Map(),
  auth: { email: '', sent: false },
  find: { q: '', days: [], mine: true },
  seg: 'in', unsubReq: null, chatUnsub: null,
  stats: null, term: '', termLive: false,
  cat: 'modules', catQ: '', catFac: '', forum: null,
  catalogue: null, depts: null, forumStats: null, threads: null,
};
const TABS = ['timetable', 'find', 'catalogue', 'requests', 'profile', 'info', 'signin'];
const tab = () => (TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'timetable');

/* ---------- boot ---------- */
if (DEMO) {
  const bar = $('#demo-bar'); bar.hidden = false;
  bar.innerHTML = `<b>Demo mode</b> — 20 made-up students, everything stays in your browser. Sign in with any
    @${esc(DOMAINS[0] || 'warwick.ac.uk')} address and code <b>${esc(DEMO_CODE)}</b>.
    <button class="btn-g" data-act="reset-demo">Reset demo</button>`;
  bar.addEventListener('click', e => { if (e.target.closest('[data-act=reset-demo]')) { api.reset(); location.hash = ''; location.reload(); } });
}
/* counters + term (visible to everyone) */
let visitor;
try { visitor = localStorage.getItem('ugs-visitor'); if (!visitor) { visitor = crypto.randomUUID(); localStorage.setItem('ugs-visitor', visitor); } }
catch { visitor = crypto.randomUUID(); }
api.trackVisit(visitor).catch(() => {}).finally(refreshStats);
setInterval(refreshStats, 120000);
api.terms().then(r => { S.term = termLabel(r.terms); S.termLive = r.live; drawStats(); }).catch(() => {});
drawStats();

api.onAuth(u => { if (!u) { S.user = null; S.profile = null; stopLive(); render(); } });
window.addEventListener('hashchange', render);
start();

async function start() {
  S.user = await api.session();
  if (S.user) await afterLogin(); else render();
}
async function afterLogin() {
  const { profile, contact } = await api.getProfile();
  S.profile = profile; S.contact = contact;
  if (profile) { await loadAll(); startLive(); }
  render();
}
async function loadAll() {
  const [c, m, r] = await Promise.all([api.myClasses(), api.market(S.profile?.year ?? 1), api.requests()]);
  S.classes = c; S.market = m; S.requests = r;
  if (!S.classes.length) S.find.mine = false;
  S.catalogue = null; refreshStats();
}
async function refreshStats() {
  try { S.stats = await api.stats(); } catch {}
  drawStats();
}
function drawStats() {
  const s = S.stats || {}, f = v => (v == null ? '—' : Number(v).toLocaleString('en-GB'));
  const tip = s.simulated ? ' title="Simulated numbers in the demo"' : '';
  $('#stats').innerHTML = `
    <div${tip}><b>${f(s.today)}</b><span>visitors today</span></div>
    <div${tip}><b>${f(s.yesterday)}</b><span>yesterday</span></div>
    <div${tip}><b>${f(s.last30)}</b><span>last 30 days</span></div>
    <div class="hi"><b>${f(s.possible_swaps)}</b><span>possible swaps now</span></div>
    <div><b>${f(s.open_slots)}</b><span>open slots</span></div>
    ${S.term ? `<div class="term"><span title="${S.termLive ? 'Live from the University’s Tabula API' : 'From the University’s Tabula API (saved copy)'}">${esc(S.term)}</span></div>` : ''}`;
}
let refreshT;
function startLive() {
  stopLive();
  S.unsubReq = api.subscribeRequests(() => {
    clearTimeout(refreshT);
    refreshT = setTimeout(async () => { await loadAll(); render(); }, 250);
  });
}
function stopLive() { if (S.unsubReq) S.unsubReq(); S.unsubReq = null; }

/* ---------- render ---------- */
function render() {
  const nav = $('#nav');
  nav.querySelectorAll('[data-in]').forEach(a => (a.hidden = !(S.user && S.profile)));
  nav.querySelectorAll('[data-out]').forEach(a => (a.hidden = !!S.user));
  let t = tab();
  if (t === 'signin' && S.user) t = 'timetable';
  nav.querySelectorAll('a').forEach(a => a.classList.toggle('on', a.dataset.tab === t || (t !== 'info' && !S.user && a.dataset.tab === 'signin')));
  const pending = S.requests.filter(r => r.status === 'pending' && r.to_user === api.me()).length;
  const badge = $('#badge'); badge.hidden = !pending; badge.textContent = pending;

  if (t === 'info') return renderInfo();
  if (!S.user) return renderAuth();
  if (!S.profile) return renderProfile(true);
  ({ timetable: renderTimetable, find: renderFind, catalogue: renderCatalogue, requests: renderRequests,
     profile: () => renderProfile(false), signin: renderTimetable })[t]();
}

/* ---------- sign in ---------- */
function renderAuth() {
  const a = S.auth;
  app.innerHTML = `
  <section class="auth">
    <div>
      <h1>Swap your seminar slot with another student.</h1>
      <p class="muted">Got a seminar at a time that doesn’t work? Post it, find someone whose slot suits you, and agree the swap — in a couple of minutes.</p>
      <ul class="steps">
        <li><i>+</i><div><b>Add your timetable</b><br><span class="muted">Module, day and time of each class you’d like to swap.</span></div></li>
        <li><i>⇄</i><div><b>Find a better slot</b><br><span class="muted">See other students’ slots for the same module and send a request.</span></div></li>
        <li><i>✓</i><div><b>Agree and swap</b><br><span class="muted">Contact details are shared only once both of you say yes.</span></div></li>
      </ul>
      <p class="small" style="margin-top:18px"><a href="#info">What is this site, and how is my data used?</a></p>
    </div>
    <div class="card">
      ${!a.sent ? `
        <h2>Sign in</h2>
        <p class="muted small">Use your university e-mail. We’ll send you a one-time code — no password needed.</p>
        <form id="f-email">
          <label>University e-mail
            <input type="email" name="email" required autocomplete="email" placeholder="name@${esc(DOMAINS[0] || 'warwick.ac.uk')}" value="${esc(a.email)}">
          </label>
          <button class="btn-p" style="width:100%">Send code</button>
        </form>` : `
        <h2>Enter your code</h2>
        <p class="muted small">We sent a code to <b>${esc(a.email)}</b>. It expires in a few minutes.</p>
        <form id="f-code">
          <label>One-time code
            <input class="code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="10" required autofocus>
          </label>
          <button class="btn-p" style="width:100%">Sign in</button>
        </form>
        <div class="actions" style="margin-top:10px">
          <button class="btn-g" data-act="resend">Send again</button>
          <button class="btn-g" data-act="change-email">Use another e-mail</button>
        </div>`}
    </div>
  </section>`;
  $('#f-email')?.addEventListener('submit', e => {
    e.preventDefault();
    const email = e.target.email.value.trim();
    if (!emailOk(email)) return toast(`Please use your university e-mail (@${DOMAINS.join(' or @')})`);
    run(e.submitter, async () => { await api.sendCode(email); S.auth = { email, sent: true }; render(); });
  });
  $('#f-code')?.addEventListener('submit', e => {
    e.preventDefault();
    run(e.submitter, async () => {
      S.user = await api.verifyCode(S.auth.email, e.target.code.value.trim());
      S.auth = { email: '', sent: false };
      await afterLogin();
    });
  });
}

/* ---------- profile / onboarding ---------- */
function renderProfile(first) {
  const p = S.profile || {}, c = S.contact || {};
  app.innerHTML = `
  <section class="page" style="max-width:620px">
    <h1>${first ? 'Set up your profile' : 'Your profile'}</h1>
    <p class="muted">${first ? 'Other students will see your name and course next to your classes.' : ''}
      Your e-mail and phone stay hidden until you accept a swap with someone.
      You will only see and swap with students in the same year of study.</p>
    <form id="f-prof" class="card">
      <label>Full name<input name="full_name" required minlength="2" maxlength="80" value="${esc(p.full_name)}" autocomplete="name"></label>
      <div class="row">
        <label>Course<input name="course" maxlength="80" placeholder="e.g. Management" value="${esc(p.course)}"></label>
        <label>Year of study<select name="year" required>${p.year == null ? '<option value="" selected disabled>Choose…</option>' : ''}${[0, 1, 2, 3, 4].map(y => `<option value="${y}" ${p.year === y ? 'selected' : ''}>${yearLabel(y)}</option>`).join('')}</select></label>
      </div>
      <h3 style="margin-top:8px">Contact details <span class="muted small">— shared only after you accept a swap</span></h3>
      <label>E-mail<input name="email" type="email" maxlength="120" value="${esc(c.email || S.user?.email)}"></label>
      <div class="row">
        <label>Phone <span class="hint">(optional)</span><input name="phone" type="tel" maxlength="40" value="${esc(c.phone)}" autocomplete="tel"></label>
        <label>Other <span class="hint">(optional)</span><input name="other" maxlength="120" placeholder="WhatsApp / Telegram @name" value="${esc(c.other)}"></label>
      </div>
      <div class="actions"><button class="btn-p">${first ? 'Continue' : 'Save'}</button>
        ${first ? '' : '<button type="button" class="btn-s" data-act="signout">Sign out</button>'}</div>
    </form>
    ${first ? '' : `<div class="card" style="margin-top:20px">
      <h3>Delete my account</h3>
      <p class="small muted">Permanently removes your account, profile, contact details, classes, requests, messages and forum posts. This cannot be undone.</p>
      <button type="button" class="btn-bad" data-act="delete-account">Delete my account</button>
    </div>`}
  </section>`;
  $('#f-prof').addEventListener('submit', e => {
    e.preventDefault();
    const f = e.target;
    run(e.submitter, async () => {
      await api.saveProfile(
        { full_name: f.full_name.value.trim(), course: f.course.value.trim(), year: +f.year.value },
        { email: f.email.value.trim(), phone: f.phone.value.trim(), other: f.other.value.trim() });
      const was = !!S.profile, oldYear = S.profile?.year;
      const r = await api.getProfile(); S.profile = r.profile; S.contact = r.contact;
      if (was && oldYear !== S.profile.year) await loadAll();
      if (!was) { await loadAll(); startLive(); location.hash = 'timetable'; render(); toast(DEMO ? 'Welcome! We added a sample timetable for the demo.' : 'Profile saved — now add your classes'); }
      else toast('Saved');
    });
  });
}

/* ---------- timetable ---------- */
function renderTimetable() {
  const cs = S.classes;
  const days = cs.some(c => c.day > 4) ? 7 : 5;
  let lo = 9, hi = 18;
  cs.forEach(c => { lo = Math.min(lo, Math.floor(mins(c.start_time) / 60)); hi = Math.max(hi, Math.ceil(mins(c.end_time) / 60)); });
  const H = 56, total = (hi - lo) * H;
  const times = Array.from({ length: hi - lo + 1 }, (_, i) => `<span style="top:${i * H}px">${lo + i}:00</span>`).join('');
  const cols = Array.from({ length: days }, (_, d) => `<div class="col" style="height:${total}px">${
    cs.filter(c => c.day === d).map(c => {
      const top = (mins(c.start_time) - lo * 60) / 60 * H, h = Math.max(22, (mins(c.end_time) - mins(c.start_time)) / 60 * H - 3);
      return `<button class="blk ${c.open_to_swap ? 'open' : 'closed'}" style="top:${top + 1}px;height:${h}px" data-act="edit-class" data-id="${esc(c.id)}"
        title="${esc(c.module_code + ' ' + (c.module_name || ''))}"><b>${esc(c.module_code)}</b>${esc(c.kind)} · ${esc(t5(c.start_time))}</button>`;
    }).join('')}</div>`).join('');

  app.innerHTML = `
  <section class="page">
    <div class="head">
      <div><h1>My timetable</h1><p class="muted">Add the classes you have now. Switch on “open to swap” for the ones you’d like to change.</p></div>
      <button class="btn-p" data-act="add-class">+ Add class</button>
    </div>
    <div class="grid2">
      <div>
        <div class="week-wrap"><div class="week" style="grid-template-columns:44px repeat(${days},minmax(0,1fr))">
          <div class="dh"></div>${Array.from({ length: days }, (_, d) => `<div class="dh">${DAYS[d]}</div>`).join('')}
          <div class="times" style="height:${total}px">${times}</div>${cols}
        </div></div>
        <div class="legend"><span><i></i>Open to swap</span><span><i class="c"></i>Keeping</span></div>
      </div>
      <div class="card">
        <h2>Classes</h2>
        ${cs.length ? cs.map(c => `
          <div class="item">
            <div class="main">
              <div><span class="code-tag">${esc(c.module_code)}</span> ${esc(c.kind)}</div>
              <div class="small muted">${esc(when(c))}${c.room ? ' · ' + esc(c.room) : ''}</div>
              ${c.wanted_days?.length ? `<div class="small muted">Would move to: ${c.wanted_days.map(d => DAYS[d]).join(', ')}</div>` : ''}
            </div>
            <label class="toggle"><input type="checkbox" data-act="toggle-open" data-id="${esc(c.id)}" ${c.open_to_swap ? 'checked' : ''}> Open</label>
            <button class="btn-g" data-act="edit-class" data-id="${esc(c.id)}">Edit</button>
          </div>`).join('') : `<div class="empty">No classes yet.<br><button class="btn-p" style="margin-top:12px" data-act="add-class">Add your first class</button></div>`}
      </div>
    </div>
  </section>`;
}

function classForm(c) {
  c = c || { kind: 'Seminar', day: 0, start_time: '10:00', end_time: '11:00', wanted_days: [], open_to_swap: true };
  openDialog(`
    <div class="dlg-head"><h2>${c.id ? 'Edit class' : 'Add a class'}</h2><button class="x" data-close aria-label="Close">×</button></div>
    <form id="f-class">
      <div class="row">
        <label>Module code<input name="module_code" required maxlength="20" placeholder="IB2B80" value="${esc(c.module_code)}"></label>
        <label>Type<select name="kind">${KINDS.map(k => `<option ${k === c.kind ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
      </div>
      <label>Module name <span class="hint">(optional)</span><input name="module_name" maxlength="120" placeholder="Operations Management" value="${esc(c.module_name)}"></label>
      <div class="row">
        <label>Day<select name="day">${DAYS_LONG.map((d, i) => `<option value="${i}" ${i === c.day ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
        <label>Starts<input type="time" name="start_time" step="900" required value="${esc(t5(c.start_time))}"></label>
        <label>Ends<input type="time" name="end_time" step="900" required value="${esc(t5(c.end_time))}"></label>
      </div>
      <label>Room <span class="hint">(optional)</span><input name="room" maxlength="60" value="${esc(c.room)}"></label>
      <fieldset style="border:0;padding:0;margin:0 0 12px"><legend class="small" style="font-weight:700;padding:0">Days you’d prefer instead <span class="muted" style="font-weight:400">(helps others find a match)</span></legend>
        <div class="chips">${DAYS.slice(0, 5).map((d, i) => `<label class="chip" style="margin:0"><input type="checkbox" name="wd" value="${i}" ${c.wanted_days?.includes(i) ? 'checked' : ''}>${d}</label>`).join('')}</div>
      </fieldset>
      <label>Note <span class="hint">(optional)</span><input name="note" maxlength="300" placeholder="e.g. clashes with my part-time job" value="${esc(c.note)}"></label>
      <label class="toggle" style="margin-bottom:16px"><input type="checkbox" name="open" ${c.open_to_swap ? 'checked' : ''}> Open to swap — show it to other students</label>
      <div class="actions">
        <button class="btn-p">${c.id ? 'Save' : 'Add class'}</button>
        ${c.id ? `<button type="button" class="btn-bad" data-act="del-class" data-id="${esc(c.id)}">Delete</button>` : ''}
      </div>
    </form>`);
  $('#f-class').addEventListener('submit', e => {
    e.preventDefault();
    const f = e.target;
    const data = {
      module_code: norm(f.module_code.value), module_name: f.module_name.value.trim(), kind: f.kind.value,
      day: +f.day.value, start_time: f.start_time.value, end_time: f.end_time.value, room: f.room.value.trim(),
      wanted_days: [...f.querySelectorAll('[name=wd]:checked')].map(x => +x.value),
      note: f.note.value.trim(), open_to_swap: f.open.checked,
    };
    if (mins(data.end_time) <= mins(data.start_time)) return toast('End time must be after start time');
    run(e.submitter, async () => {
      if (c.id) await api.updateClass(c.id, data); else await api.addClass(data);
      S.classes = await api.myClasses(); dlg.close(); render(); toast(c.id ? 'Saved' : 'Class added');
    });
  });
}

/* ---------- find a swap ---------- */
function matchInfo(c) {
  const same = S.classes.filter(m => norm(m.module_code) === norm(c.module_code));
  const fit = same.some(m => m.wanted_days?.includes(c.day));
  const mutual = same.some(m => m.wanted_days?.includes(c.day) && c.wanted_days?.includes(m.day));
  return { same: same.length > 0, fit, mutual };
}
function renderFind() {
  const F = S.find, q = F.q.toLowerCase();
  const myMods = new Set(S.classes.map(c => norm(c.module_code)));
  let list = S.market.filter(c =>
    (!F.mine || myMods.has(norm(c.module_code))) &&
    (!F.days.length || F.days.includes(c.day)) &&
    (!q || [c.module_code, c.module_name, c.owner?.full_name].some(v => String(v || '').toLowerCase().includes(q))));
  list = list.map(c => ({ c, m: matchInfo(c) }))
    .sort((a, b) => (b.m.mutual - a.m.mutual) || (b.m.fit - a.m.fit));
  const sent = new Set(S.requests.filter(r => r.from_user === api.me() && ['pending', 'accepted'].includes(r.status)).map(r => r.want_class));

  app.innerHTML = `
  <section class="page">
    <div class="head"><div><h1>Find a swap</h1><p class="muted">Slots other <b>${esc(yearLabel(S.profile?.year))}</b> students are willing to give up. Swaps are only possible within the same year of study.</p></div></div>
    <div class="filters">
      <label>Search<input id="q" type="search" placeholder="Module code, name or student" value="${esc(F.q)}"></label>
      <div>
        <div class="small" style="font-weight:700">Day you want</div>
        <div class="chips">${DAYS.slice(0, 5).map((d, i) => `<button class="chip ${F.days.includes(i) ? 'on' : ''}" data-act="day" data-d="${i}" aria-pressed="${F.days.includes(i)}">${d}</button>`).join('')}</div>
      </div>
    </div>
    <div class="actions" style="justify-content:space-between;margin:8px 0 4px">
      <label class="toggle"><input type="checkbox" id="mine" ${F.mine ? 'checked' : ''} ${S.classes.length ? '' : 'disabled'}> Only modules I take</label>
      <span class="small muted">${list.length} slot${list.length === 1 ? '' : 's'}</span>
    </div>
    <div class="card">
      ${list.length ? list.map(({ c, m }) => `
        <div class="item">
          <div class="when">${esc(when(c))}</div>
          <div class="main">
            <div><span class="code-tag">${esc(c.module_code)}</span> ${esc(c.module_name || '')} <span class="muted">· ${esc(c.kind)}${c.room ? ' · ' + esc(c.room) : ''}</span></div>
            <div class="small muted">${esc(c.owner?.full_name || 'Student')}${c.owner?.course ? ' · ' + esc(c.owner.course) : ''}${c.owner?.year != null ? ', ' + esc(yearLabel(c.owner.year)) : ''}${c.note ? ' — “' + esc(c.note) + '”' : ''}</div>
          </div>
          ${m.mutual ? '<span class="tag mutual">Perfect match</span>' : m.fit ? '<span class="tag fit">Fits your wish</span>' : ''}
          ${sent.has(c.id) ? '<span class="tag pending">Requested</span>' :
            `<button class="btn-s" data-act="request" data-id="${esc(c.id)}">Request swap</button>`}
        </div>`).join('') :
        `<div class="empty">${S.classes.length ? 'Nothing matches yet. Try another day or turn off “Only modules I take”.' : 'Add your classes in “My timetable” to see matches for your modules.'}</div>`}
    </div>
  </section>`;
  const qi = $('#q');
  qi.addEventListener('input', () => { F.q = qi.value; const p = qi.selectionStart; renderFind(); const n = $('#q'); n.focus(); n.setSelectionRange(p, p); });
  $('#mine').addEventListener('change', e => { F.mine = e.target.checked; renderFind(); });
}

function requestForm(target) {
  const mine = [...S.classes].sort((a, b) => (norm(b.module_code) === norm(target.module_code)) - (norm(a.module_code) === norm(target.module_code)));
  if (!mine.length) {
    openDialog(`<div class="dlg-head"><h2>Add your class first</h2><button class="x" data-close>×</button></div>
      <p>To offer a swap you need to add the class you’d give in return.</p>
      <a class="btn btn-p" href="#timetable" data-close>Go to my timetable</a>`);
    return;
  }
  openDialog(`
    <div class="dlg-head"><h2>Request a swap</h2><button class="x" data-close aria-label="Close">×</button></div>
    <form id="f-req">
      <div class="swap">
        <div class="side"><small>You give</small><select name="offer" style="margin-top:4px">${mine.map(c => `<option value="${esc(c.id)}">${esc(c.module_code)} · ${esc(when(c))}</option>`).join('')}</select></div>
        <div class="arr">⇄</div>
        <div class="side"><small>You get · from ${esc(firstName(target.owner?.full_name))}</small><b>${esc(target.module_code)}</b> ${esc(when(target))}</div>
      </div>
      <label>Message <span class="hint">(optional)</span><textarea name="note" maxlength="500" placeholder="Hi! Your slot would fit my timetable much better…"></textarea></label>
      <p class="small muted">${esc(firstName(target.owner?.full_name))} will see your name and this message. Your contact details are shared only if they accept.</p>
      <button class="btn-p">Send request</button>
    </form>`);
  $('#f-req').addEventListener('submit', e => {
    e.preventDefault();
    run(e.submitter, async () => {
      await api.createRequest({ to_user: target.user_id, offer_class: e.target.offer.value, want_class: target.id, note: e.target.note.value.trim() });
      S.requests = await api.requests(); dlg.close(); render(); toast('Request sent');
    });
  });
}

/* ---------- requests ---------- */
const STATUS = { pending: 'Waiting for reply', accepted: 'Accepted', declined: 'Declined', cancelled: 'Cancelled', completed: 'Swapped' };
function renderRequests() {
  const me = api.me();
  const inc = S.requests.filter(r => r.to_user === me), out = S.requests.filter(r => r.from_user === me);
  const list = S.seg === 'in' ? inc : out;
  const order = { pending: 0, accepted: 1, completed: 2, declined: 3, cancelled: 4 };
  list.sort((a, b) => order[a.status] - order[b.status]);
  const pendIn = inc.filter(r => r.status === 'pending').length;

  app.innerHTML = `
  <section class="page" style="max-width:780px">
    <div class="head"><div><h1>Requests</h1><p class="muted">Accept a request to share contact details and agree the details.</p></div></div>
    <div class="seg" role="tablist">
      <button class="${S.seg === 'in' ? 'on' : ''}" data-act="seg" data-s="in">Received${pendIn ? ` (${pendIn})` : ''}</button>
      <button class="${S.seg === 'out' ? 'on' : ''}" data-act="seg" data-s="out">Sent</button>
    </div>
    <div class="stack">
      ${list.length ? list.map(r => requestCard(r, me)).join('') :
        `<div class="empty">${S.seg === 'in' ? 'No requests yet. When someone wants your slot, it appears here.' : 'You haven’t sent any requests. Find a slot in “Find a swap”.'}</div>`}
    </div>
  </section>`;
  list.filter(r => ['accepted', 'completed'].includes(r.status)).forEach(r => loadContact(r, me));
}
function requestCard(r, me) {
  const incoming = r.to_user === me;
  const other = incoming ? r.from_p : r.to_p;
  const give = incoming ? r.want : r.offer, get = incoming ? r.offer : r.want;
  const myConf = incoming ? r.to_confirmed : r.from_confirmed, theirConf = incoming ? r.from_confirmed : r.to_confirmed;
  const name = esc(other?.full_name || 'Student'), fn = esc(firstName(other?.full_name));
  const side = (label, c) => `<div class="side"><small>${label}</small>${c ? `<b>${esc(c.module_code)}</b> ${esc(when(c))}` : '<span class="muted">Class removed</span>'}</div>`;
  let actions = '';
  if (r.status === 'pending' && incoming) actions = `
    <button class="btn-ok" data-act="accept" data-id="${esc(r.id)}">Accept</button>
    <button class="btn-bad" data-act="decline" data-id="${esc(r.id)}">Decline</button>
    <button class="btn-s" data-act="chat" data-id="${esc(r.id)}">Message</button>`;
  if (r.status === 'pending' && !incoming) actions = `
    <button class="btn-s" data-act="chat" data-id="${esc(r.id)}">Message</button>
    <button class="btn-bad" data-act="cancel" data-id="${esc(r.id)}">Cancel request</button>`;
  if (r.status === 'accepted') actions = `
    ${myConf ? `<span class="small muted">Waiting for ${fn} to confirm…</span>` :
      `<button class="btn-p" data-act="confirm" data-id="${esc(r.id)}">We’ve swapped — update timetables</button>`}
    <button class="btn-s" data-act="chat" data-id="${esc(r.id)}">Message</button>
    <button class="btn-g" data-act="cancel" data-id="${esc(r.id)}">Call off</button>`;
  return `
  <article class="card">
    <div class="actions" style="justify-content:space-between">
      <h3 style="margin:0">${incoming ? `${name} wants your slot` : `Your request to ${name}`}</h3>
      <span class="tag ${esc(r.status)}">${STATUS[r.status] || esc(r.status)}</span>
    </div>
    <div class="small muted">${esc(other?.course || '')}${other?.year != null ? ', ' + esc(yearLabel(other.year)) : ''}</div>
    <div class="swap">${side('You give', give)}<div class="arr">⇄</div>${side('You get', get)}</div>
    ${r.note ? `<p class="small">“${esc(r.note)}”</p>` : ''}
    ${['accepted', 'completed'].includes(r.status) ? `<div class="contact" id="ct-${esc(r.id)}"><span class="muted small">Loading contact details…</span></div>` : ''}
    ${r.status === 'accepted' ? `<p class="small muted">Next: both of you apply for the change through your department’s usual process. When it’s approved, press the button — ${theirConf ? `${fn} has already confirmed.` : 'once you both confirm, the slots swap in your timetables.'}</p>` : ''}
    ${r.status === 'completed' ? '<p class="small muted">Done — the slots have been swapped in both timetables.</p>' : ''}
    <div class="actions">${actions}</div>
  </article>`;
}
async function loadContact(r, me) {
  const uid = r.to_user === me ? r.from_user : r.to_user;
  if (!S.contacts.has(uid)) {
    try { S.contacts.set(uid, await api.contactOf(uid)); } catch { S.contacts.set(uid, null); }
  }
  const box = document.getElementById('ct-' + r.id); if (!box) return;
  const c = S.contacts.get(uid);
  if (!c) { box.innerHTML = '<span class="small muted">Contact details not available.</span>'; return; }
  const mail = c.email ? `<div>E-mail: <a href="mailto:${esc(c.email)}">${esc(c.email)}</a></div>` : '';
  const tel = c.phone ? `<div>Phone: <a href="tel:${esc(c.phone.replace(/[^+\d]/g, ''))}">${esc(c.phone)}</a></div>` : '';
  const oth = c.other ? `<div>Also: ${esc(c.other)}</div>` : '';
  box.innerHTML = (mail || tel || oth)
    ? `<b>Contact ${esc(firstName((r.to_user === me ? r.from_p : r.to_p)?.full_name))}</b>${mail}${tel}${oth}`
    : '<span class="small muted">They haven’t added contact details — use Message.</span>';
}
function acceptForm(r) {
  const c = S.contact || {};
  const shared = [c.email && 'e-mail', c.phone && 'phone', c.other && 'other contact'].filter(Boolean);
  openDialog(`
    <div class="dlg-head"><h2>Accept this swap?</h2><button class="x" data-close>×</button></div>
    <p>${esc(firstName(r.from_p?.full_name))} will see your ${shared.length ? esc(shared.join(', ')) : 'name only — you have no contact details in your profile'}, and you’ll see theirs.</p>
    <p class="small muted">Accepting doesn’t change your timetable yet. The slots swap only after you both confirm the change has been approved.</p>
    <div class="actions"><button class="btn-ok" data-act="do-accept" data-id="${esc(r.id)}">Accept and share contacts</button>
      <a class="btn btn-s" href="#profile" data-close>Edit my contacts</a></div>`);
}

/* ---------- chat ---------- */
async function openChat(r) {
  const me = api.me();
  const other = r.to_user === me ? r.from_p : r.to_p;
  const open = ['pending', 'accepted'].includes(r.status);
  openDialog(`
    <div class="dlg-head"><div><h2 style="margin:0">${esc(other?.full_name || 'Student')}</h2>
      <div class="small muted">${esc(r.offer?.module_code || '')} swap · ${STATUS[r.status] || ''}</div></div>
      <button class="x" data-close aria-label="Close">×</button></div>
    <div class="chat" id="chat"><span class="muted small">Loading…</span></div>
    ${open ? `<form class="chat-form" id="f-msg"><input name="body" maxlength="1000" placeholder="Write a short message…" autocomplete="off" required><button class="btn-p">Send</button></form>`
      : '<p class="small muted">This conversation is closed.</p>'}`);
  const draw = async () => {
    const box = $('#chat'); if (!box) return;
    const ms = await api.messages(r.id);
    box.innerHTML = ms.length ? ms.map(m => `<div class="msg ${m.sender === me ? 'me' : ''}">${esc(m.body)}<time>${esc(new Date(m.created_at).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' }))}</time></div>`).join('')
      : '<span class="muted small">No messages yet. Say hi and agree the details.</span>';
    box.scrollTop = box.scrollHeight;
  };
  S.chatUnsub = api.subscribeMessages(r.id, draw);
  await draw();
  $('#f-msg')?.addEventListener('submit', e => {
    e.preventDefault();
    const inp = e.target.body, body = inp.value.trim(); if (!body) return;
    run(e.submitter, async () => { await api.sendMessage(r.id, body); inp.value = ''; await draw(); inp.focus(); });
  });
}

/* ---------- info ---------- */
function renderInfo() {
  app.innerHTML = infoHtml({ operator: CFG.OPERATOR_NAME, contact: CFG.CONTACT_EMAIL, esc, demo: DEMO });
  window.scrollTo(0, 0);
}

/* ---------- catalogue: modules, departments, forums ---------- */
const ago = iso => {
  if (!iso) return '';
  const m = Math.round((Date.now() - Date.parse(iso)) / 6e4);
  if (m < 1) return 'just now'; if (m < 60) return m + ' min ago';
  const h = Math.round(m / 60); if (h < 24) return h + ' h ago';
  const d = Math.round(h / 24); return d < 31 ? d + ' d ago' : new Date(iso).toLocaleDateString('en-GB');
};
const deptMap = () => new Map((S.depts || DEPARTMENTS).map(d => [String(d.code).toUpperCase(), d]));
const forumName = key => FORUM_SPECIAL.find(f => f.key === key)?.name || deptMap().get(key)?.name || key;

async function renderCatalogue() {
  const need = [];
  if (!S.depts) need.push(api.departments().then(d => (S.depts = d)));
  if (S.cat !== 'forums' && !S.catalogue) need.push(api.moduleCatalogue().then(d => (S.catalogue = d)));
  if (S.cat === 'forums' && !S.forumStats) need.push(api.forumStats().then(d => (S.forumStats = d)));
  if (S.cat === 'forums' && S.forum && !S.threads) need.push(api.threads(S.forum).then(d => (S.threads = d)));
  if (need.length) {
    app.innerHTML = '<p class="muted loading">Loading…</p>';
    try { await Promise.all(need); } catch (e) { toast(e.message); }
    if (tab() !== 'catalogue') return;
  }
  const body = S.cat === 'modules' ? catModules() : S.cat === 'departments' ? catDepartments() : S.forum ? forumPage() : catForums();
  app.innerHTML = `
  <section class="page">
    <div class="head"><div><h1>Catalogue</h1><p class="muted">Modules, departments and discussion forums.</p></div></div>
    <div class="seg" role="tablist">
      ${[['modules', 'Modules'], ['departments', 'Departments'], ['forums', 'Forums']].map(([k, l]) =>
        `<button class="${S.cat === k ? 'on' : ''}" data-act="cat" data-c="${k}">${l}</button>`).join('')}
    </div>
    ${body}
  </section>`;
  const q = $('#cq');
  q?.addEventListener('input', () => { S.catQ = q.value; const p = q.selectionStart; renderCatalogue(); const n = $('#cq'); n.focus(); n.setSelectionRange(p, p); });
  $('#cf')?.addEventListener('change', e => { S.catFac = e.target.value; renderCatalogue(); });
}

function catModules() {
  const dm = deptMap(), q = S.catQ.trim().toLowerCase();
  const rows = (S.catalogue || []).filter(m => {
    const d = dm.get(String(m.department_code || deptOf(m.code)).toUpperCase());
    if (S.catFac && d?.faculty !== S.catFac) return false;
    return !q || [m.code, m.name, d?.name, m.department_code].some(v => String(v || '').toLowerCase().includes(q));
  });
  const shown = rows.slice(0, 300), official = (S.catalogue || []).filter(m => m.official).length;
  return `
    <div class="filters">
      <label>Search<input id="cq" type="search" placeholder="Code, module or department" value="${esc(S.catQ)}"></label>
      <label>Faculty<select id="cf"><option value="">All faculties</option>${FACULTIES.map(f => `<option ${f === S.catFac ? 'selected' : ''}>${esc(f)}</option>`).join('')}</select></label>
    </div>
    <p class="small muted">${rows.length} module${rows.length === 1 ? '' : 's'}${rows.length > 300 ? ' — showing the first 300, refine your search' : ''}.
      ${official ? `${official} from the University’s Tabula API, the rest added by students.` : 'Modules appear here as students add them to their timetables.'}
      Full official details: <a href="${CATALOGUE_URL}" target="_blank" rel="noopener">Warwick module catalogue ↗</a></p>
    ${shown.length ? `<div class="card scroll" style="padding:0"><table class="data">
      <thead><tr><th>Code</th><th>Module</th><th>Department</th><th class="num">Students</th><th class="num">Open slots</th><th></th></tr></thead>
      <tbody>${shown.map(m => {
        const d = dm.get(String(m.department_code || deptOf(m.code)).toUpperCase());
        return `<tr><td><span class="code-tag">${esc(m.code)}</span></td><td>${esc(m.name || '—')}</td><td>${esc(d?.name || m.department_code || '—')}</td>
          <td class="num">${esc(m.students)}</td><td class="num">${esc(m.open_slots)}</td>
          <td>${+m.open_slots ? `<button class="btn-g" data-act="mod-find" data-code="${esc(m.code)}">Find swaps</button>` : ''}</td></tr>`;
      }).join('')}</tbody></table></div>` : '<div class="empty">No modules match.</div>'}`;
}

function catDepartments() {
  const counts = new Map();
  for (const m of S.catalogue || []) {
    const k = String(m.department_code || deptOf(m.code)).toUpperCase();
    const c = counts.get(k) || { modules: 0, open: 0 }; c.modules++; c.open += +m.open_slots || 0; counts.set(k, c);
  }
  const depts = S.depts || DEPARTMENTS;
  const groups = [...FACULTIES, 'Other'].map(f => [f, depts.filter(d => (d.faculty || 'Other') === f)]).filter(([, l]) => l.length);
  return `<p class="small muted">Grouped by faculty. ${depts.some(d => d.source === 'tabula') ? 'Names from the University’s Tabula API.' : 'Starter list — updated from the Tabula API when sync is configured.'}</p>
    ${groups.map(([f, list]) => `<div class="fac"><h2>${esc(f)}</h2><div class="card scroll" style="padding:0"><table class="data">
      <thead><tr><th>Department</th><th>Code</th><th class="num">Modules here</th><th class="num">Open slots</th><th></th></tr></thead>
      <tbody>${[...list].sort((a, b) => a.name.localeCompare(b.name)).map(d => {
        const c = counts.get(String(d.code).toUpperCase()) || { modules: 0, open: 0 };
        return `<tr><td><b>${esc(d.name)}</b></td><td>${esc(d.code)}</td><td class="num">${c.modules}</td><td class="num">${c.open}</td>
          <td><div class="actions">${c.modules ? `<button class="btn-g" data-act="dept-mods" data-code="${esc(d.code)}">Modules</button>` : ''}
          <button class="btn-g" data-act="forum" data-f="${esc(String(d.code).toUpperCase())}">Forum</button></div></td></tr>`;
      }).join('')}</tbody></table></div></div>`).join('')}`;
}

function catForums() {
  const st = new Map((S.forumStats || []).map(x => [x.forum, x]));
  const row = (key, name, desc) => {
    const x = st.get(key);
    return `<button class="forum-row" data-act="forum" data-f="${esc(key)}">
      <span class="t">${esc(name)}${desc ? `<br><span class="small muted" style="font-weight:400">${esc(desc)}</span>` : ''}</span>
      <span class="meta">${x ? `${x.threads} thread${x.threads == 1 ? '' : 's'} · ${x.posts} post${x.posts == 1 ? '' : 's'} · ${esc(ago(x.last_post_at))}` : 'No posts yet'}</span>
    </button>`;
  };
  const depts = S.depts || DEPARTMENTS;
  return `<p class="small muted">Ask about modules, seminar groups and swaps. Posts are visible to all signed-in students — please follow the rules in <a href="#info">Info</a>.</p>
    <div class="fac"><h2>Everyone</h2><div class="card">${FORUM_SPECIAL.map(f => row(f.key, f.name, f.desc)).join('')}</div></div>
    ${FACULTIES.map(f => [f, depts.filter(d => d.faculty === f)]).filter(([, l]) => l.length).map(([f, list]) =>
      `<div class="fac"><h2>${esc(f)}</h2><div class="card">${[...list].sort((a, b) => a.name.localeCompare(b.name))
        .map(d => row(String(d.code).toUpperCase(), d.name)).join('')}</div></div>`).join('')}`;
}

function forumPage() {
  const ts = S.threads || [];
  return `
    <div class="actions" style="justify-content:space-between;margin-bottom:12px">
      <div><button class="btn-g" data-act="forum-back">← All forums</button><h2 style="margin:4px 0 0">${esc(forumName(S.forum))}</h2></div>
      <button class="btn-p" data-act="new-thread">+ New thread</button>
    </div>
    <div class="card">${ts.length ? ts.map(t => `
      <button class="forum-row" data-act="open-thread" data-id="${esc(t.id)}">
        <span class="t">${esc(t.title)}<br><span class="small muted" style="font-weight:400">${esc(t.author_p?.full_name || 'Student')}${t.author_p?.course ? ' · ' + esc(t.author_p.course) : ''}</span></span>
        <span class="meta">${t.replies} repl${t.replies == 1 ? 'y' : 'ies'} · ${esc(ago(t.last_post_at))}</span>
      </button>`).join('') : '<div class="empty">No threads yet. Start the first one.</div>'}</div>`;
}

function threadForm() {
  openDialog(`
    <div class="dlg-head"><h2>New thread in ${esc(forumName(S.forum))}</h2><button class="x" data-close aria-label="Close">×</button></div>
    <form id="f-thread">
      <label>Title<input name="title" required minlength="3" maxlength="140"></label>
      <label>Message<textarea name="body" required maxlength="4000" style="min-height:140px"></textarea></label>
      <p class="small muted">Visible to all signed-in students. Don’t post phone numbers or other personal details here.</p>
      <button class="btn-p">Post</button>
    </form>`);
  $('#f-thread').addEventListener('submit', e => {
    e.preventDefault();
    run(e.submitter, async () => {
      await api.createThread(S.forum, e.target.title.value.trim(), e.target.body.value.trim());
      S.threads = null; S.forumStats = null; dlg.close(); renderCatalogue(); toast('Thread posted');
    });
  });
}

async function openThread(id) {
  const me = api.me();
  let t, ps;
  try { [t, ps] = await Promise.all([api.thread(id), api.posts(id)]); } catch (e) { return toast(e.message); }
  const by = (p, when) => `<div class="by"><b>${esc(p.author_p?.full_name || 'Student')}</b>${p.author_p?.course ? ' · ' + esc(p.author_p.course) : ''} · ${esc(ago(when))}</div>`;
  openDialog(`
    <div class="dlg-head"><div><div class="small muted">${esc(forumName(t.forum))}</div><h2 style="margin:0">${esc(t.title)}</h2></div>
      <button class="x" data-close aria-label="Close">×</button></div>
    <div class="thread-body">
      <div class="post" style="border-top:0">${by(t, t.created_at)}<p>${esc(t.body)}</p>
        ${t.author === me ? `<button class="btn-g small" data-act="del-thread" data-id="${esc(t.id)}">Delete thread</button>` : ''}</div>
      ${ps.map(p => `<div class="post">${by(p, p.created_at)}<p>${esc(p.body)}</p>
        ${p.author === me ? `<button class="btn-g small" data-act="del-post" data-id="${esc(p.id)}" data-t="${esc(t.id)}">Delete</button>` : ''}</div>`).join('')}
    </div>
    <form id="f-post" class="chat-form"><input name="body" required maxlength="4000" placeholder="Write a reply…" autocomplete="off"><button class="btn-p">Reply</button></form>`);
  const tb = dlgBody.querySelector('.thread-body'); tb.scrollTop = tb.scrollHeight;
  $('#f-post').addEventListener('submit', e => {
    e.preventDefault();
    run(e.submitter, async () => {
      await api.createPost(id, e.target.body.value.trim());
      S.threads = null; S.forumStats = null; await openThread(id); renderCatalogue();
    });
  });
}

/* ---------- dialog ---------- */
function openDialog(html) {
  dlgBody.innerHTML = html;
  if (!dlg.open) dlg.showModal();
  dlgBody.querySelector('input,select,textarea')?.focus();
}
dlg.addEventListener('close', () => { if (S.chatUnsub) { S.chatUnsub(); S.chatUnsub = null; } });
dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); });

/* ---------- actions ---------- */
const findReq = id => S.requests.find(r => r.id === id);
async function respond(btn, id, action, msg) {
  await run(btn, async () => {
    const res = await api.respond(id, action);
    if (dlg.open) dlg.close();
    await loadAll(); render();
    toast(res === 'completed' ? 'Swap complete — your timetable is updated' : msg);
  });
}
document.addEventListener('click', e => {
  const j = e.target.closest('[data-jump]');
  if (j) { e.preventDefault(); document.getElementById(j.dataset.jump)?.scrollIntoView({ behavior: 'smooth' }); return; }
  const b = e.target.closest('[data-act]'); if (!b) return;
  const id = b.dataset.id, act = b.dataset.act;
  if (act === 'toggle-open') {
    run(null, async () => { await api.updateClass(id, { open_to_swap: b.checked }); S.classes = await api.myClasses(); render(); });
    return;
  }
  if (act === 'add-class') return classForm();
  if (act === 'edit-class') return classForm(S.classes.find(c => c.id === id));
  if (act === 'del-class') {
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Click again to delete'; return; }
    return run(b, async () => { await api.deleteClass(id); S.classes = await api.myClasses(); dlg.close(); render(); toast('Class deleted'); });
  }
  if (act === 'day') { const d = +b.dataset.d, D = S.find.days; S.find.days = D.includes(d) ? D.filter(x => x !== d) : [...D, d]; return renderFind(); }
  if (act === 'request') return requestForm(S.market.find(c => c.id === id));
  if (act === 'seg') { S.seg = b.dataset.s; return renderRequests(); }
  if (act === 'accept') return acceptForm(findReq(id));
  if (act === 'do-accept') return respond(b, id, 'accept', 'Accepted — contact details shared');
  if (act === 'decline') return respond(b, id, 'decline', 'Declined');
  if (act === 'cancel') {
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Sure? Click again'; return; }
    return respond(b, id, 'cancel', 'Cancelled');
  }
  if (act === 'confirm') return respond(b, id, 'confirm', 'Confirmed — waiting for the other student');
  if (act === 'chat') return openChat(findReq(id));
  if (act === 'resend') return run(b, async () => { await api.sendCode(S.auth.email); toast('New code sent'); });
  if (act === 'change-email') { S.auth.sent = false; return render(); }
  if (act === 'delete-account') {
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Yes, delete everything permanently'; return; }
    return run(b, async () => {
      await api.deleteAccount(); stopLive();
      Object.assign(S, { user: null, profile: null, contact: null, classes: [], requests: [], market: [] });
      location.hash = ''; render(); refreshStats(); toast('Your account and data were deleted');
    });
  }
  if (act === 'cat') { S.cat = b.dataset.c; S.forum = null; return renderCatalogue(); }
  if (act === 'mod-find') { Object.assign(S.find, { q: b.dataset.code, mine: false, days: [] }); location.hash = 'find'; return; }
  if (act === 'dept-mods') { S.cat = 'modules'; S.catQ = b.dataset.code; S.catFac = ''; return renderCatalogue(); }
  if (act === 'forum') { S.cat = 'forums'; S.forum = b.dataset.f; S.threads = null; return renderCatalogue(); }
  if (act === 'forum-back') { S.forum = null; return renderCatalogue(); }
  if (act === 'new-thread') return threadForm();
  if (act === 'open-thread') return openThread(b.dataset.id);
  if (act === 'del-thread' || act === 'del-post') {
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Click again to delete'; return; }
    return run(b, async () => {
      if (act === 'del-thread') { await api.deleteThread(id); dlg.close(); }
      else { await api.deletePost(id); await openThread(b.dataset.t); }
      S.threads = null; S.forumStats = null; renderCatalogue();
    });
  }
  if (act === 'signout') return run(b, async () => { await api.signOut(); S.user = null; S.profile = null; stopLive(); location.hash = ''; render(); });
});
