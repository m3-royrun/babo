// カード取り込みの入口。1回だけ使える合言葉（card_ticket）がある時だけ、新しいカードと画像を足せる
import { createClient } from 'npm:@supabase/supabase-js@2';
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const hex = async (b: BufferSource) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');
const out = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } });
const rpc = async (f: string, a: Record<string, unknown>) => { const { data, error } = await db.rpc(f, a); if (error) throw new Error(error.message); return data; };
Deno.serve(async req => {
  if (req.method !== 'POST') return out({ error: 'method' }, 405);
  try {
    const t = req.headers.get('x-ticket') || ''; if (!/^[0-9a-f]{64}$/.test(t)) return out({ error: 'ticket' }, 403);
    const h = await hex(new TextEncoder().encode(t)), g = await rpc('card_ticket_game', { p_hash: h }); if (!g) return out({ error: 'ticket' }, 403);
    const q = new URL(req.url).searchParams, a = q.get('a'), box = db.storage.from('master'), dir = g === 'app' ? 'img/' : g + '/img/';
    const list = async () => { const { data, error } = await box.download('cards.json'); if (error) throw new Error('cards.json'); const b = await data.arrayBuffer(), m = await rpc('card_app_meta', {}); if ((await hex(b)) !== m.sha256) throw new Error('版と中身がちがう'); return { version: m.version, j: JSON.parse(new TextDecoder().decode(b)) }; };
    if (a === 'list' && g === 'app') { const { version, j } = await list(); return out({ version, ...j }); }
    if (a === 'img') {
      const name = q.get('name') || '', b = await req.arrayBuffer(), u = new Uint8Array(b);
      if (b.byteLength > 400000 || u[0] !== 0xff || u[1] !== 0xd8 || name !== (await hex(b)) + '.jpg') return out({ error: 'image' }, 400);
      const { error } = await box.upload(dir + name, b, { contentType: 'image/jpeg', upsert: false }); if (error && !/exists|duplicate/i.test(error.message)) throw new Error(error.message);
      return out({ ok: name });
    }
    if (a === 'commit') {
      const { base, cards } = await req.json(), ids = Object.keys(cards || {}); if (!ids.length || ids.length > 300) return out({ error: 'cards' }, 400);
      if (g !== 'app') return out({ version: await rpc('card_ticket_commit', { p_hash: h, p_base: base, p_cards: cards }) });
      const { version, j } = await list(), have = new Set(j.cards.map((c: { id: string }) => c.id));
      if (version !== base) throw new Error('conflict'); if (ids.some(i => have.has(i) || cards[i].id !== i)) throw new Error('exists');
      const body = new TextEncoder().encode(JSON.stringify({ ...j, at: new Date().toISOString(), cards: [...j.cards, ...ids.map(i => cards[i])] })), put = async (p: string, upsert: boolean) => { const { error } = await box.upload(p, body, { contentType: 'application/json', upsert }); if (error) throw new Error(error.message); };
      await put(`history/${new Date().toISOString().replace(/[:.]/g, '-')}.json`, false); await put('cards.json', true);
      return out({ version: await rpc('card_ticket_commit_app', { p_hash: h, p_base: base, p_count: j.cards.length + ids.length, p_sha: await hex(body) }) });
    }
    return out({ error: 'action' }, 400);
  } catch (e) { return out({ error: String((e as Error).message).slice(0, 200) }, 400); }
});
