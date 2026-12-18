// ばぼるーむ：アカウント発行（管理者だけ）
// 呼べるのは、ログイン中で profiles.role = 'admin' かつ止められていない人だけ。
// service role の鍵はこの関数の中（Supabase の環境変数）にだけあり、アプリには入れない。
import { createClient } from 'npm:@supabase/supabase-js@2';

const URL_ = Deno.env.get('SUPABASE_URL')!;
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const ANON = Deno.env.get('SUPABASE_ANON_KEY')!;
// 許可するアプリの置き場所（カンマ区切り）。未設定なら GitHub Pages を許可
const ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') || 'https://m3-royrun.github.io')
  .split(',')
  .map(s => s.trim())
  .filter(Boolean);

// ログインIDは英小文字・数字・_ の3〜20文字。Supabase Auth にはメール形式で渡す
export const LOGIN_DOMAIN = 'babo.invalid';
const ID_RE = /^[a-z0-9_]{3,20}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

function cors(origin: string | null) {
  const ok = origin && (ORIGINS.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin));
  return {
    'Access-Control-Allow-Origin': ok ? origin! : ORIGINS[0],
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}
const json = (o: unknown, status: number, h: Record<string, string>) =>
  new Response(JSON.stringify(o), { status, headers: { ...h, 'Content-Type': 'application/json' } });

function checkPw(pw: unknown): string | null {
  if (typeof pw !== 'string') return 'パスワードがありません';
  if (pw.length < 8 || pw.length > 72) return 'パスワードは8〜72文字にしてください';
  return null;
}
const cleanName = (s: unknown) =>
  String(s ?? '')
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .trim()
    .slice(0, 20);

Deno.serve(async req => {
  const h = cors(req.headers.get('Origin'));
  if (req.method === 'OPTIONS') return new Response('ok', { headers: h });
  if (req.method !== 'POST') return json({ error: 'method' }, 405, h);

  // 呼び出した人を確かめる
  const auth = req.headers.get('Authorization') || '';
  const asCaller = createClient(URL_, ANON, { global: { headers: { Authorization: auth } } });
  const { data: me } = await asCaller.auth.getUser();
  if (!me?.user) return json({ error: 'ログインしてください' }, 401, h);
  const admin = createClient(URL_, SERVICE, { auth: { persistSession: false } });
  const { data: prof } = await admin
    .from('profiles')
    .select('role, disabled')
    .eq('user_id', me.user.id)
    .maybeSingle();
  if (!prof || prof.disabled || prof.role !== 'admin') return json({ error: '管理者だけが使えます' }, 403, h);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'bad json' }, 400, h);
  }
  const action = String(body.action || '');

  try {
    if (action === 'list') {
      const { data, error } = await admin
        .from('profiles')
        .select('user_id, login_id, display_name, role, disabled, created_at')
        .order('created_at');
      if (error) throw error;
      return json({ users: data }, 200, h);
    }

    if (action === 'create') {
      const login_id = String(body.login_id || '').toLowerCase();
      if (!ID_RE.test(login_id)) return json({ error: 'IDは英小文字・数字・_ の3〜20文字にしてください' }, 400, h);
      const pe = checkPw(body.password);
      if (pe) return json({ error: pe }, 400, h);
      const role = body.role === 'admin' ? 'admin' : 'user';
      const email = `${login_id}@${LOGIN_DOMAIN}`;
      // 発行チケット：これが無いアカウント作成は、データベース側（トリガー）で断られる
      const { error: tErr } = await admin
        .from('signup_tickets')
        .upsert({ email, expires_at: new Date(Date.now() + 120000).toISOString() });
      if (tErr) return json({ error: '作成できませんでした' }, 500, h);
      const { data: made, error } = await admin.auth.admin.createUser({
        email,
        password: body.password as string,
        email_confirm: true,
        app_metadata: { invited: true },
      });
      if (error) {
        await admin.from('signup_tickets').delete().eq('email', email);
        const dup = /already|exists|registered/i.test(error.message);
        return json({ error: dup ? 'このIDはもう使われています' : '作成できませんでした' }, 400, h);
      }
      const { error: pErr } = await admin.from('profiles').insert({
        user_id: made.user.id,
        login_id,
        display_name: cleanName(body.display_name) || login_id,
        role,
      });
      if (pErr) {
        await admin.auth.admin.deleteUser(made.user.id);
        return json({ error: 'このIDはもう使われています' }, 400, h);
      }
      return json({ ok: true, user_id: made.user.id }, 200, h);
    }

    // ここから先は、相手（user_id）を指定する操作
    const uid = String(body.user_id || '');
    if (!UUID_RE.test(uid)) return json({ error: 'user_id' }, 400, h);
    if (uid === me.user.id && action !== 'reset_password')
      return json({ error: '自分自身は止めたり消したりできません' }, 400, h);

    if (action === 'reset_password') {
      const pe = checkPw(body.password);
      if (pe) return json({ error: pe }, 400, h);
      const { error } = await admin.auth.admin.updateUserById(uid, { password: body.password as string });
      if (error) throw error;
      return json({ ok: true }, 200, h);
    }
    if (action === 'set_disabled') {
      const disabled = body.disabled === true;
      const { error } = await admin.from('profiles').update({ disabled }).eq('user_id', uid);
      if (error) throw error;
      // 止めたらログイン中の端末からも追い出す（次のトークン更新で切れる）
      await admin.auth.admin.updateUserById(uid, { ban_duration: disabled ? '876000h' : 'none' });
      return json({ ok: true }, 200, h);
    }
    if (action === 'rename') {
      const { error } = await admin
        .from('profiles')
        .update({ display_name: cleanName(body.display_name) })
        .eq('user_id', uid);
      if (error) throw error;
      return json({ ok: true }, 200, h);
    }
    if (action === 'delete') {
      const { error } = await admin.auth.admin.deleteUser(uid);
      if (error) throw error;
      return json({ ok: true }, 200, h);
    }
    return json({ error: 'unknown action' }, 400, h);
  } catch (_e) {
    return json({ error: 'サーバーで失敗しました' }, 500, h);
  }
});
