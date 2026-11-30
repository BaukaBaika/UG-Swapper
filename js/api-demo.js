// DEMO backend: runs entirely in the browser with 20 made-up students.
// Nothing is sent anywhere. Used automatically when js/config.js has no Supabase keys.

const KEY = 'ugswapper-demo-v1';
export const DEMO_CODE = '123456';

const MODULES = [
  ['IB2B80', 'Operations Management'],
  ['IB2400', 'Managing Work and Employment'],
  ['IB2070', 'Marketing Management'],
  ['IB2170', 'Corporate Finance'],
  ['IB2560', 'Business Analytics'],
  ['IB2130', 'Organisational Behaviour'],
  ['EC2020', 'Macroeconomics 2'],
  ['IB2290', 'Entrepreneurship'],
];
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
    db.profiles[id] = { id, full_name: `${first} ${last}`, course: pick(COURSES), year: 1 + Math.floor(r() * 3) };
    db.contacts[id] = {
      user_id: id,
      email: `${first}.${last}@demo.ugswapper.test`.toLowerCase(),
      phone: '+44 7700 900' + String(100 + i * 37).padStart(3, '0'),
      other: r() > .5 ? 'WhatsApp' : 'Telegram @' + first.toLowerCase() + '_' + i,
    };
    const mods = [...MODULES].sort(() => r() - .5).slice(0, 3 + Math.floor(r() * 2));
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
    a.user_id = r.to_user; b.user_id = r.from_user; a.open_to_swap = b.open_to_swap = false;
    for (const o of db.requests) if (o !== r && ['pending','accepted'].includes(o.status) &&
      [r.offer_class, r.want_class].some(x => x === o.offer_class || x === o.want_class)) o.status = 'cancelled';
    setStatus(r, 'completed');
    return 'completed';
  }

  // first sign-in in demo: give the user a starter timetable + one incoming request
  function seedForNewUser() {
    const mine = [['IB2B80','Operations Management',1,'09:00','10:00',[2,3]],
                  ['IB2400','Managing Work and Employment',4,'16:00','17:00',[0,1,2]],
                  ['IB2070','Marketing Management',2,'13:00','14:00',[]]];
    const ids = mine.map(([code, name, day, s, e, w]) => {
      const c = { id: uuid(), user_id: uid, module_code: code, module_name: name, kind: 'Seminar', day,
        start_time: s, end_time: e, room: 'WBS 1.005', wanted_days: w, note: '', open_to_swap: true,
        created_at: new Date().toISOString() };
      db.classes.push(c); return c.id;
    });
    const theirs = db.classes.find(c => c.module_code === 'IB2400' && c.user_id !== uid && c.day !== 4);
    if (theirs) {
      const r = { id: uuid(), from_user: theirs.user_id, to_user: uid, offer_class: theirs.id, want_class: ids[1],
        note: 'Hi! Your Friday seminar would really help me — I work on that day. Happy to swap?',
        status: 'pending', from_confirmed: false, to_confirmed: false,
        created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
      db.requests.push(r);
      db.messages.push({ id: uuid(), request_id: r.id, sender: r.from_user,
        body: 'Hey, I sent you a swap request for IB2400 🙂', created_at: new Date().toISOString() });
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

    async market() {
      await wait(200);
      return db.classes.filter(c => c.open_to_swap && c.user_id !== uid)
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
    me: () => uid,
  };
}
