// Real backend: Supabase (Postgres + e-mail one-time codes + realtime)
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
import { TERMS_SNAPSHOT, TERMDATES_URL, parseTerms, DEPARTMENTS } from './warwick.js';

export function createSupabaseApi(url, key) {
  const sb = createClient(url, key);
  let uid = null;
  const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data; };

  const REQ_SELECT = `*, offer:classes!sr_offer_fk(*), want:classes!sr_want_fk(*),
    from_p:profiles!sr_from_fk(full_name, course, year), to_p:profiles!sr_to_fk(full_name, course, year)`;

  return {
    demo: false,

    async session() {
      const { data } = await sb.auth.getSession();
      uid = data.session?.user?.id || null;
      return data.session?.user || null;
    },
    onAuth(cb) {
      sb.auth.onAuthStateChange((_e, s) => { uid = s?.user?.id || null; cb(s?.user || null); });
    },
    async sendCode(email) {
      ok(await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true } }));
    },
    async verifyCode(email, token) {
      const d = ok(await sb.auth.verifyOtp({ email, token, type: 'email' }));
      uid = d.user?.id || null;
      return d.user;
    },
    async signOut() { await sb.auth.signOut(); uid = null; },

    async getProfile() {
      const p = ok(await sb.from('profiles').select('*').eq('id', uid).maybeSingle());
      const c = ok(await sb.from('contacts').select('*').eq('user_id', uid).maybeSingle());
      return { profile: p, contact: c };
    },
    async saveProfile(profile, contact) {
      ok(await sb.from('profiles').upsert({ id: uid, ...profile }));
      ok(await sb.from('contacts').upsert({ user_id: uid, ...contact }));
    },

    async myClasses() {
      return ok(await sb.from('classes').select('*').eq('user_id', uid)
        .order('day').order('start_time'));
    },
    async addClass(c) { ok(await sb.from('classes').insert({ ...c, user_id: uid })); },
    async updateClass(id, patch) { ok(await sb.from('classes').update(patch).eq('id', id)); },
    async deleteClass(id) { ok(await sb.from('classes').delete().eq('id', id)); },

    // only students of the same year of study (also enforced by the database on requests)
    async market(year) {
      return ok(await sb.from('classes')
        .select('*, owner:profiles!inner(full_name, course, year)')
        .eq('open_to_swap', true).neq('user_id', uid).eq('owner.year', year)
        .order('module_code').order('day').order('start_time').limit(1000));
    },

    async requests() {
      return ok(await sb.from('swap_requests').select(REQ_SELECT)
        .order('updated_at', { ascending: false }).limit(200));
    },
    async createRequest(r) {
      ok(await sb.from('swap_requests').insert({ ...r, from_user: uid }));
    },
    async respond(id, action) {
      return ok(await sb.rpc('respond_request', { req: id, action }));
    },
    async contactOf(userId) {
      return ok(await sb.from('contacts').select('*').eq('user_id', userId).maybeSingle());
    },

    async messages(reqId) {
      return ok(await sb.from('messages').select('*').eq('request_id', reqId)
        .order('created_at').limit(300));
    },
    async sendMessage(reqId, body) {
      ok(await sb.from('messages').insert({ request_id: reqId, body, sender: uid }));
    },
    subscribeMessages(reqId, cb) {
      const ch = sb.channel('msg-' + reqId)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages',
          filter: 'request_id=eq.' + reqId }, () => cb())
        .subscribe();
      return () => sb.removeChannel(ch);
    },
    subscribeRequests(cb) {
      const ch = sb.channel('requests')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'swap_requests' }, () => cb())
        .subscribe();
      return () => sb.removeChannel(ch);
    },
    // ---- counters ----
    async trackVisit(visitor) { await sb.rpc('track_visit', { v: visitor }); },
    async stats() { return ok(await sb.rpc('site_stats')); },

    // ---- Warwick data ----
    async terms() {
      // 1) our edge function (server-side call to Tabula), 2) Tabula directly, 3) snapshot
      try {
        const { data, error } = await sb.functions.invoke('warwick', { body: { action: 'termdates' } });
        const t = !error && parseTerms(data); if (t) return { terms: t, live: true };
      } catch {}
      try {
        const r = await fetch(TERMDATES_URL); const t = parseTerms(await r.json());
        if (t) return { terms: t, live: true };
      } catch {}
      return { terms: TERMS_SNAPSHOT, live: false };
    },
    async departments() {
      const { data, error } = await sb.from('departments').select('*').order('name');
      return !error && data?.length ? data : DEPARTMENTS;
    },
    async moduleCatalogue() { return ok(await sb.rpc('module_catalogue')); },

    // ---- forums ----
    async forumStats() { return ok(await sb.rpc('forum_stats')); },
    async threads(forum) {
      return ok(await sb.from('forum_threads').select('*, author_p:profiles(full_name, course)')
        .eq('forum', forum).order('last_post_at', { ascending: false }).limit(100));
    },
    async createThread(forum, title, body) { ok(await sb.from('forum_threads').insert({ forum, title, body, author: uid })); },
    async deleteThread(id) { ok(await sb.from('forum_threads').delete().eq('id', id)); },
    async thread(id) {
      return ok(await sb.from('forum_threads').select('*, author_p:profiles(full_name, course)').eq('id', id).single());
    },
    async posts(threadId) {
      return ok(await sb.from('forum_posts').select('*, author_p:profiles(full_name, course)')
        .eq('thread_id', threadId).order('created_at').limit(500));
    },
    async createPost(threadId, body) { ok(await sb.from('forum_posts').insert({ thread_id: threadId, body, author: uid })); },
    async deletePost(id) { ok(await sb.from('forum_posts').delete().eq('id', id)); },

    async deleteAccount() { ok(await sb.rpc('delete_me')); await sb.auth.signOut(); uid = null; },

    me: () => uid,
  };
}
