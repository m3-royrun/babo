// スマホへの通知（いまは「対戦の誘い」だけ）。呼べるのは、ログイン中のメンバーだけ
// だれに・何を送るかは、ここではなくデータベース（push_take_○○）が決める。呼ぶ側が文面や送り先を自由に選ぶことはできない
//   key … 通知を受け取る時に使う公開の鍵 ／ invite … いま送った誘いを、相手の端末に知らせる ／ test … 自分のこの端末に、ためしの通知
import { createClient } from 'npm:@supabase/supabase-js@2';
import { newKey, send, type Key, type Sub } from './webpush.ts';

const URL_ = Deno.env.get('SUPABASE_URL')!;
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!;
const ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') || 'https://m3-royrun.github.io').split(',').map(s => s.trim()).filter(Boolean);
const GAMES: Record<string, string> = { app: 'バボカ', horo: 'ホロビート', niji: 'にじなな', autorica: 'オートリカ', naruto: 'ナルトカード' };
const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

function cors(origin: string | null) {
  const ok = origin && (ORIGINS.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin));
  return {
    'Access-Control-Allow-Origin': ok ? origin! : ORIGINS[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}
const json = (o: unknown, status: number, h: Record<string, string>) => new Response(JSON.stringify(o), { status, headers: { ...h, 'Content-Type': 'application/json' } });

Deno.serve(async req => {
  const h = cors(req.headers.get('Origin'));
  if (req.method === 'OPTIONS') return new Response('ok', { headers: h });
  if (req.method !== 'POST') return json({ error: 'method' }, 405, h);

  const asCaller = createClient(URL_, ANON, { global: { headers: { Authorization: req.headers.get('Authorization') || '' } } });
  const { data: me } = await asCaller.auth.getUser();
  if (!me?.user) return json({ error: 'login' }, 401, h);
  const admin = createClient(URL_, SERVICE, { auth: { persistSession: false } });
  const { data: prof } = await admin.from('profiles').select('disabled').eq('user_id', me.user.id).maybeSingle();
  if (!prof || prof.disabled) return json({ error: 'forbidden' }, 403, h);

  const rpc = async (fn: string, args?: Record<string, unknown>) => {
    const { data, error } = await admin.rpc(fn, args);
    if (error) throw error;
    return data;
  };
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') return json({ error: 'bad json' }, 400, h);
    let key: Key | null = await rpc('push_key');
    if (!key) {
      const k = await newKey();
      key = (await rpc('push_key', { p_pub: k.pub, p_jwk: k.jwk })) as Key;
    }
    if (body.action === 'key') return json({ key: key.pub }, 200, h);

    let subs: Sub[] = [], text = '';
    if (body.action === 'invite') {
      if (!UUID_RE.test(String(body.to))) return json({ error: 'bad data' }, 400, h);
      const x = await rpc('push_take_invite', { p_from: me.user.id, p_to: body.to });
      if (!x || !GAMES[x.game]) return json({ sent: 0 }, 200, h);
      subs = x.subs;
      text = JSON.stringify({ t: `${String(x.name || 'フレンド').slice(0, 20)} さんから対戦の誘い`, b: `「${GAMES[x.game]}」のルームで待っています。タップすると参加できます`, u: `${x.game}/#room=${x.code}`, g: 'invite' });
    } else if (body.action === 'test') {
      subs = (await rpc('push_take_test', { p_user: me.user.id, p_endpoint: String(body.endpoint || '').slice(0, 1000) })) || [];
      text = JSON.stringify({ t: '通知のテスト', b: 'この端末に通知が届くようになっています', u: '', g: 'test' });
    } else return json({ error: 'bad data' }, 400, h);

    let sent = 0;
    await Promise.all(subs.map(async s => {
      try {
        const st = await send(s, text, key!, ORIGINS[0], 1800);
        if (st >= 200 && st < 300) sent++;
        else if (st === 404 || st === 410) await rpc('push_sub_gone', { p_endpoint: s.endpoint });
        else console.log('push', new URL(s.endpoint).host, st);
      } catch (e) {
        console.log('push', new URL(s.endpoint).host, (e as Error)?.name);
      }
    }));
    return json({ sent }, 200, h);
  } catch (e) {
    console.log('error', (e as Error)?.message);
    return json({ error: 'server' }, 500, h);
  }
});
