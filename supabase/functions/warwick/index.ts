// Supabase Edge Function "warwick" — talks to the University of Warwick Tabula API server-side.
//
//   POST { "action": "termdates" }   → public term dates (no login needed at Warwick's side)
//   POST { "action": "sync" }        → copies departments + modules from Tabula into the database.
//                                       Needs secrets TABULA_USER / TABULA_PASSWORD (an External User
//                                       account for API access, issued by Warwick ITS) and the header
//                                       x-sync-secret matching secret SYNC_SECRET.
//
// Deploy:  supabase functions deploy warwick --no-verify-jwt
// Secrets: supabase secrets set TABULA_USER=... TABULA_PASSWORD=... SYNC_SECRET=...
import { createClient } from 'jsr:@supabase/supabase-js@2';

const TABULA = 'https://tabula.warwick.ac.uk/api/v1';
const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-sync-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json', ...extra } });

let termCache: { at: number; body: unknown } | null = null;

async function tabula(path: string, auth?: string) {
  const r = await fetch(TABULA + path, { headers: auth ? { authorization: 'Basic ' + btoa(auth) } : {} });
  if (!r.ok) throw new Error(`Tabula ${path} → HTTP ${r.status}`);
  return r.json();
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const { action = 'termdates' } = await req.json().catch(() => ({}));

  try {
    if (action === 'termdates') {
      if (!termCache || Date.now() - termCache.at > 6 * 3600e3) {
        termCache = { at: Date.now(), body: await tabula('/termdates') };
      }
      return json(termCache.body, 200, { 'cache-control': 'public, max-age=21600' });
    }

    if (action === 'sync') {
      const secret = Deno.env.get('SYNC_SECRET');
      if (!secret || req.headers.get('x-sync-secret') !== secret) return json({ error: 'forbidden' }, 403);
      const user = Deno.env.get('TABULA_USER'), pass = Deno.env.get('TABULA_PASSWORD');
      if (!user || !pass) return json({ error: 'TABULA_USER / TABULA_PASSWORD not set' }, 400);
      const auth = `${user}:${pass}`;
      const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

      const d = await tabula('/department', auth);
      const depts = (d.departments || []).map((x: any) => ({
        code: String(x.code).toUpperCase(), name: x.fullName || x.name, source: 'tabula',
      }));
      for (let i = 0; i < depts.length; i += 500) {
        const { error } = await db.from('departments').upsert(depts.slice(i, i + 500), { onConflict: 'code' });
        if (error) throw error;
      }

      const m = await tabula('/module', auth);
      const mods = (m.modules || []).map((x: any) => ({
        code: String(x.code).toUpperCase(), name: x.name, active: x.active !== false,
        department_code: x.adminDepartment?.code ? String(x.adminDepartment.code).toUpperCase() : null,
        source: 'tabula', updated_at: new Date().toISOString(),
      }));
      for (let i = 0; i < mods.length; i += 1000) {
        const { error } = await db.from('modules').upsert(mods.slice(i, i + 1000), { onConflict: 'code' });
        if (error) throw error;
      }
      return json({ ok: true, departments: depts.length, modules: mods.length });
    }

    return json({ error: 'unknown action' }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message || e) }, 502);
  }
});
