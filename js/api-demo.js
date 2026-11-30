// DEMO backend: runs entirely in the browser with 20 made-up students.
// Nothing is sent anywhere. Used automatically when js/config.js has no Supabase keys.

import { TERMS_SNAPSHOT, DEPARTMENTS } from './warwick.js';

const KEY = 'ugswapper-demo-v3';
export const DEMO_CODE = '123456';

// made-up modules by year of study (codes are illustrative only)
const MODULES = {
  0: [['FS0010', 'Foundation Mathematics'], ['FS0020', 'Academic English'], ['FS0030', 'Introduction to Business']],
  1: [['IB1210', 'Quantitative Analysis for Management'], ['IB1350', 'Accounting Fundamentals'], ['IB1430', 'Foundations of Management'], ['EC1020', 'Economics 1']],
  2: [['IB2B80', 'Operations Management'], ['IB2400', 'Managing Work and Employment'], ['IB2070', 'Marketing Management'], ['IB2170', 'Corporate Finance'], ['EC2020', 'Macroeconomics 2']],
  3: [['IB3A70', 'Strategic Management'], ['IB3J90', 'International Business Strategy'], ['IB3290', 'Entrepreneurship'], ['IB3560', 'Business Analytics']],
};
// 20 students: 3 foundation, 5 first-year, 8 second-year, 4 third-year
const YEARS = [0, 0, 0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3];
const FIRST = ['Amara','Leo','Priya','Tom','Sofia','Kenji','Hannah','Omar','Isla','Mateo','Chloe','Arjun',
  'Zara','Ben','Lina','Samuel','Mei','Daniel','Aisha','Lucas'];
const LAST = ['Okafor','Hartley','Raman','Whitfield','Moretti','Tanaka','Price','Haddad','Fraser','Silva',
  'Bennett','Kapoor','Ahmed','Clarke','Novak','Mensah','Lin','Evans','Rahman','Dubois'];
const COURSES = ['Management','Accounting & Finance','Economics','International Business','Management (with Year in Industry)'];
const SLOTS = [['09:00','10:00'],['10:00','11:00'],['11:00','12:00'],['12:00','13:00'],
  ['13:00','14:00'],['14:00','15:00'],['15:00','16:00'],['16:00','17:00'],['17:00','18:00']];
const ROOMS = ['WBS 0.004','WBS 1.005','WBS 2.006','S0.11','OC1.01','R0.12','FAB 1.15'];

function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646; }
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() :
  'id-' + Math.random().toString(36).slice(2) + Date.now().toString(36));

function build() {
  const r = rng(20261130);
  const pick = a => a[Math.floor(r() * a.length)];
  const now = Date.now();
  const db = { profiles: {}, contacts: {}, classes: [], requests: [], messages: [] };
  for (let i = 0; i < 20; i++) {
    const id = 'demo-' + i;
    const first = FIRST[i], last = LAST[i];
    const year = YEARS[i];
    db.profiles[id] = { id, full_name: `${first} ${last}`, course: year === 0 ? 'Warwick Foundation Studies' : pick(COURSES), year };
    db.contacts[id] = {
      user_id: id,
      email: `${first}.${last}@demo.ugswapper.test`.toLowerCase(),
      phone: '+44 7700 900' + String(100 + i * 37).padStart(3, '0'),
      other: r() > .5 ? 'WhatsApp' : 'Telegram @' + first.toLowerCase() + '_' + i,
    };
    const pool = MODULES[year];
    const mods = [...pool].sort(() => r() - .5).slice(0, Math.min(pool.length, 3 + Math.floor(r() * 2)));
    for (const [code, name] of mods) {
      const s = pick(SLOTS); const day = Math.floor(r() * 5);
      const wanted = [0,1,2,3,4].filter(d => d !== day && r() > .55);
      db.classes.push({
        id: uuid(), user_id: id, module_code: code, module_name: name, kind: r() > .15 ? 'Seminar' : 'Workshop',
        day, start_time: s[0], end_time: s[1], room: pick(ROOMS), wanted_days: wanted,
        note: r() > .75 ? pick(['Clashes with my society training', 'Prefer mornings', 'Part-time job on this day', 'Any day works except Friday']) : '',
        open_to_swap: r() > .1, created_at: new Date(now - r() * 6e8).toISOString(),
      });
    }
  }
  db.threads = []; db.posts = [];
  const T = (forum, author, title, body, replies, hoursAgo) => {
    const at = new Date(now - hoursAgo * 36e5).toISOString();
    const t = { id: uuid(), forum, title, body, author: 'demo-' + author, replies: replies.length, last_post_at: at, created_at: at };
    db.threads.push(t);
    replies.forEach(([a, b], i) => db.posts.push({ id: uuid(), thread_id: t.id, body: b, author: 'demo-' + a,
      created_at: new Date(now - (hoursAgo - i - 1) * 36e5).toISOString() }));
  };
  T('swaps', 3, 'How do I make a swap official?', 'Agreed a swap with someone here — what’s the next step with the department?', [
    [7, 'Both of you e-mail your department’s UG office with the module code and both group times. Ours approved it in two days.'],
    [12, 'Do it early in term, they are much stricter after week 3.']], 20);
  T('general', 1, 'Anyone else have 9am seminars every day?', 'Trying to get at least one lie-in a week 😅', [
    [9, 'Same. Swapped my Friday one through this site last term.'], [15, 'Put “Prefer afternoons” in the note, it helps.']], 30);
  T('IB', 0, 'IB2B80 group presentation — swapping seminars mid-term?', 'If I swap seminar groups, do I keep my presentation group?', [
    [4, 'Ask the module team first — the groups are usually tied to the seminar.']], 8);
  T('IB', 6, 'IB2400 essay — study group on Wednesdays', 'Looking for 2–3 people to meet in the library on Wednesday afternoons.', [], 50);
  T('EC', 11, 'EC2020 problem set seminars — which group is best?', 'Thinking of moving to a later slot. Any tutor recommendations?', [
    [2, 'The Thursday afternoon group is really good.']], 70);
  T('general', 18, 'Welcome! Introduce yourself', 'Say hi, your course and year 👋', [
    [5, 'Hi! Accounting & Finance, year 2.'], [10, 'Economics, first year here.'], [16, 'International Business, year 3.']], 200);
  return db;
}

export function createDemoApi() {
  let db;
  try { db = JSON.parse(localStorage.getItem(KEY)); } catch { db = null; }
  if (!db || !db.profiles) db = build();
  let uid = null; try { uid = localStorage.getItem(KEY + '-uid'); } catch {}
  const authCbs = [], reqCbs = new Set(), msgCbs = new Map();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch {} };
  const wait = (ms = 120) => new Promise(r => setTimeout(r, ms));
  const emitReq = () => reqCbs.forEach(cb => cb());
  const emitMsg = id => (msgCbs.get(id) || new Set()).forEach(cb => cb());
  const cls = id => db.classes.find(c => c.id === id);
  const prof = id => db.profiles[id] || null;
  const later = (ms, fn) => setTimeout(() => { fn(); save(); }, ms);

  function addMsg(request_id, sender, body) {
    db.messages.push({ id: uuid(), request_id, sender, body, created_at: new Date().toISOString() });
    emitMsg(request_id);
  }
  function setStatus(r, status) { r.status = status; r.updated_at = new Date().toISOString(); emitReq(); }

  function complete(r) {
    const a = cls(r.offer_class), b = cls(r.want_class);
    if (!a || !b || a.user_id !== r.from_user || b.user_id !== r.to_user) { setStatus(r, 'cancelled'); return 'cancelled'; }
    a.user_id = r.to_user; b.user_id = r.from_user;
    for (const x of [a, b]) { x.open_to_swap = false; x.note = ''; x.wanted_days = []; }
    for (const o of db.requests) if (o !== r && ['pending','accepted'].includes(o.status) &&
      [r.offer_class, r.want_class].some(x => x === o.offer_class || x === o.want_class)) o.status = 'cancelled';
    setStatus(r, 'completed');
    return 'completed';
  }

  // first sign-in in demo: give the user a starter timetable + one incoming request
  function seedForNewUser() {
    const year = db.profiles[uid].year;
    const pool = MODULES[year] || MODULES[2];
    const days = [1, 4, 2], times = [['09:00', '10:00'], ['16:00', '17:00'], ['13:00', '14:00']], wants = [[2, 3], [0, 1, 2], []];
    const ids = pool.slice(0, 3).map(([code, name], k) => {
      const c = { id: uuid(), user_id: uid, module_code: code, module_name: name, kind: 'Seminar', day: days[k],
        start_time: times[k][0], end_time: times[k][1], room: 'WBS 1.005', wanted_days: wants[k], note: '', open_to_swap: true,
        created_at: new Date().toISOString() };
      db.classes.push(c); return c;
    });
    // an incoming request from a made-up student of the SAME year, same module
    const mine = ids[1] || ids[0];
    const theirs = db.classes.find(c => c.module_code === mine.module_code && c.user_id !== uid &&
      db.profiles[c.user_id]?.year === year && c.day !== mine.day);
    if (theirs) {
      const r = { id: uuid(), from_user: theirs.user_id, to_user: uid, offer_class: theirs.id, want_class: mine.id,
        note: `Hi! Your ${['Monday','Tuesday','Wednesday','Thursday','Friday'][mine.day]} seminar would really help me — I work on the day of mine. Happy to swap?`,
        status: 'pending', from_confirmed: false, to_confirmed: false,
        created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
      db.requests.push(r);
      db.messages.push({ id: uuid(), request_id: r.id, sender: r.from_user,
        body: `Hey, I sent you a swap request for ${mine.module_code} 🙂`, created_at: new Date().toISOString() });
    }
  }

  return {
    demo: true,
    async session() { return uid ? { id: uid, email: db.contacts[uid]?.email || '' } : null; },
    onAuth(cb) { authCbs.push(cb); },
    async sendCode() { await wait(400); },
    async verifyCode(email, token) {
      await wait(300);
      if (token !== DEMO_CODE) throw new Error('Wrong code. In the demo the code is always ' + DEMO_CODE);
      uid = 'me-' + email.toLowerCase().replace(/[^a-z0-9]/g, '');
      try { localStorage.setItem(KEY + '-uid', uid); } catch {}
      db.contacts[uid] = db.contacts[uid] || { user_id: uid, email, phone: '', other: '' };
      save();
      return { id: uid, email };
    },
    async signOut() { uid = null; try { localStorage.removeItem(KEY + '-uid'); } catch {} authCbs.forEach(cb => cb(null)); },
    reset() { try { localStorage.removeItem(KEY); localStorage.removeItem(KEY + '-uid'); } catch {} },

    async getProfile() { await wait(); return { profile: db.profiles[uid] || null, contact: db.contacts[uid] || null }; },
    async saveProfile(profile, contact) {
      await wait();
      const isNew = !db.profiles[uid];
      db.profiles[uid] = { id: uid, ...profile };
      db.contacts[uid] = { user_id: uid, ...contact };
      if (isNew) seedForNewUser();
      save();
    },

    async myClasses() {
      await wait();
      return db.classes.filter(c => c.user_id === uid)
        .sort((a, b) => a.day - b.day || a.start_time.localeCompare(b.start_time));
    },
    async addClass(c) { await wait(); db.classes.push({ ...c, id: uuid(), user_id: uid, created_at: new Date().toISOString() }); save(); },
    async updateClass(id, patch) { await wait(); const c = cls(id); if (c && c.user_id === uid) Object.assign(c, patch); save(); },
    async deleteClass(id) {
      await wait();
      db.classes = db.classes.filter(c => !(c.id === id && c.user_id === uid));
      db.requests = db.requests.filter(r => r.offer_class !== id && r.want_class !== id);
      save(); emitReq();
    },

    async market(year) {
      await wait(200);
      return db.classes.filter(c => c.open_to_swap && c.user_id !== uid && db.profiles[c.user_id]?.year === year)
        .map(c => ({ ...c, owner: prof(c.user_id) }))
        .sort((a, b) => a.module_code.localeCompare(b.module_code) || a.day - b.day || a.start_time.localeCompare(b.start_time));
    },

    async requests() {
      await wait();
      return db.requests.filter(r => r.from_user === uid || r.to_user === uid)
        .map(r => ({ ...r, offer: cls(r.offer_class), want: cls(r.want_class), from_p: prof(r.from_user), to_p: prof(r.to_user) }))
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    },
    async createRequest({ to_user, offer_class, want_class, note }) {
      await wait();
      if (db.requests.some(r => r.from_user === uid && r.offer_class === offer_class && r.want_class === want_class
        && ['pending','accepted'].includes(r.status))) throw new Error('You already sent this request');
      if (db.profiles[to_user]?.year !== db.profiles[uid]?.year) throw new Error('Swaps are only possible within the same year of study');
      const r = { id: uuid(), from_user: uid, to_user, offer_class, want_class, note, status: 'pending',
        from_confirmed: false, to_confirmed: false, created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
      db.requests.push(r); save(); emitReq();
      // the made-up student answers after a few seconds
      const yes = Math.random() > .2;
      later(3500, () => {
        if (r.status !== 'pending') return;
        if (yes) { setStatus(r, 'accepted'); addMsg(r.id, to_user, 'Hi! Yes, that time works for me. Let’s both request the change with the Undergraduate Office.'); }
        else { setStatus(r, 'declined'); }
      });
    },
    async respond(id, action) {
      await wait();
      const r = db.requests.find(x => x.id === id);
      if (!r) throw new Error('Request not found');
      let res;
      if (action === 'accept' && r.to_user === uid && r.status === 'pending') {
        setStatus(r, 'accepted'); res = 'accepted';
        later(2500, () => addMsg(r.id, r.from_user, 'Thank you so much! I’ll message you on WhatsApp.'));
      } else if (action === 'decline' && r.to_user === uid && r.status === 'pending') { setStatus(r, 'declined'); res = 'declined'; }
      else if (action === 'cancel' && (r.status === 'accepted' || (r.status === 'pending' && r.from_user === uid))) { setStatus(r, 'cancelled'); res = 'cancelled'; }
      else if (action === 'confirm' && r.status === 'accepted') {
        if (r.from_user === uid) r.from_confirmed = true; else r.to_confirmed = true;
        res = 'confirmed'; emitReq();
        const other = r.from_user === uid ? 'to_confirmed' : 'from_confirmed';
        later(2000, () => { r[other] = true; if (r.status === 'accepted') complete(r); });
      } else throw new Error('This action is not allowed');
      save(); return res;
    },
    async contactOf(userId) {
      await wait();
      const ok = db.requests.some(r => ['accepted','completed'].includes(r.status) &&
        ((r.from_user === uid && r.to_user === userId) || (r.to_user === uid && r.from_user === userId)));
      return ok ? db.contacts[userId] : null;
    },

    async messages(reqId) {
      await wait(60);
      return db.messages.filter(m => m.request_id === reqId).sort((a, b) => a.created_at.localeCompare(b.created_at));
    },
    async sendMessage(reqId, body) {
      await wait(60);
      const r = db.requests.find(x => x.id === reqId);
      if (!r || !['pending','accepted'].includes(r.status)) throw new Error('This chat is closed');
      addMsg(reqId, uid, body); save();
      const other = r.from_user === uid ? r.to_user : r.from_user;
      const msgs = db.messages.filter(m => m.request_id === reqId && m.sender === other).length;
      if (msgs < 3) later(2200, () => addMsg(reqId, other, ['Sounds good 👍', 'Sure, see you then!', 'Perfect, thanks!'][msgs]));
    },
    subscribeMessages(reqId, cb) {
      if (!msgCbs.has(reqId)) msgCbs.set(reqId, new Set());
      msgCbs.get(reqId).add(cb); return () => msgCbs.get(reqId).delete(cb);
    },
    subscribeRequests(cb) { reqCbs.add(cb); return () => reqCbs.delete(cb); },
    // ---- counters (simulated in the demo) ----
    async trackVisit() {},
    async stats() {
      await wait(80);
      const day = Math.floor(Date.now() / 864e5), r = rng(day);
      const open = db.classes.filter(c => c.open_to_swap);
      let pairs = 0;
      for (let i = 0; i < open.length; i++) for (let j = i + 1; j < open.length; j++) {
        const a = open[i], b = open[j];
        if (a.module_code.toUpperCase() === b.module_code.toUpperCase() && a.user_id !== b.user_id &&
          db.profiles[a.user_id]?.year === db.profiles[b.user_id]?.year &&
          (a.day !== b.day || a.start_time !== b.start_time)) pairs++;
      }
      return { today: 30 + Math.floor(r() * 40), yesterday: 45 + Math.floor(r() * 40), last30: 600 + Math.floor(r() * 200),
        students: Object.keys(db.profiles).length, open_slots: open.length, possible_swaps: pairs, simulated: true };
    },

    // ---- Warwick data (snapshot from the public Tabula API) ----
    async terms() { return { terms: TERMS_SNAPSHOT, live: false }; },
    async departments() { return DEPARTMENTS; },
    async moduleCatalogue() {
      await wait(80);
      const m = new Map();
      for (const c of db.classes) {
        const code = c.module_code.toUpperCase();
        const e = m.get(code) || { code, name: c.module_name, department_code: code.slice(0, 2), open_slots: 0, students: new Set(), official: false };
        if (c.open_to_swap) e.open_slots++; e.students.add(c.user_id); if (!e.name) e.name = c.module_name;
        m.set(code, e);
      }
      return [...m.values()].map(e => ({ ...e, students: e.students.size })).sort((a, b) => a.code.localeCompare(b.code));
    },

    // ---- forums ----
    async forumStats() {
      await wait(60);
      const m = new Map();
      for (const t of db.threads) {
        const e = m.get(t.forum) || { forum: t.forum, threads: 0, posts: 0, last_post_at: '' };
        e.threads++; e.posts += 1 + t.replies; if (t.last_post_at > e.last_post_at) e.last_post_at = t.last_post_at;
        m.set(t.forum, e);
      }
      return [...m.values()];
    },
    async threads(forum) {
      await wait(80);
      return db.threads.filter(t => t.forum === forum).map(t => ({ ...t, author_p: prof(t.author) }))
        .sort((a, b) => b.last_post_at.localeCompare(a.last_post_at));
    },
    async thread(id) { const t = db.threads.find(x => x.id === id); if (!t) throw new Error('Thread not found'); return { ...t, author_p: prof(t.author) }; },
    async createThread(forum, title, body) {
      await wait();
      const at = new Date().toISOString();
      db.threads.push({ id: uuid(), forum, title, body, author: uid, replies: 0, last_post_at: at, created_at: at }); save();
    },
    async deleteThread(id) {
      await wait();
      db.threads = db.threads.filter(t => !(t.id === id && t.author === uid));
      db.posts = db.posts.filter(p => db.threads.some(t => t.id === p.thread_id)); save();
    },
    async posts(threadId) {
      await wait(60);
      return db.posts.filter(p => p.thread_id === threadId).map(p => ({ ...p, author_p: prof(p.author) }))
        .sort((a, b) => a.created_at.localeCompare(b.created_at));
    },
    async createPost(threadId, body) {
      await wait();
      const t = db.threads.find(x => x.id === threadId); if (!t) throw new Error('Thread not found');
      db.posts.push({ id: uuid(), thread_id: threadId, body, author: uid, created_at: new Date().toISOString() });
      t.replies++; t.last_post_at = new Date().toISOString(); save();
    },
    async deletePost(id) {
      await wait();
      const p = db.posts.find(x => x.id === id && x.author === uid); if (!p) return;
      db.posts = db.posts.filter(x => x !== p);
      const t = db.threads.find(x => x.id === p.thread_id); if (t) t.replies = Math.max(0, t.replies - 1); save();
    },

    async deleteAccount() {
      await wait();
      const mine = new Set(db.classes.filter(c => c.user_id === uid).map(c => c.id));
      db.classes = db.classes.filter(c => c.user_id !== uid);
      db.requests = db.requests.filter(r => r.from_user !== uid && r.to_user !== uid && !mine.has(r.offer_class) && !mine.has(r.want_class));
      db.messages = db.messages.filter(m => db.requests.some(r => r.id === m.request_id));
      const gone = new Set(db.threads.filter(t => t.author === uid).map(t => t.id));
      db.threads = db.threads.filter(t => !gone.has(t.id));
      db.posts = db.posts.filter(p => p.author !== uid && !gone.has(p.thread_id));
      delete db.profiles[uid]; delete db.contacts[uid]; save();
      uid = null; try { localStorage.removeItem(KEY + '-uid'); } catch {}
    },

    me: () => uid,
  };
}
