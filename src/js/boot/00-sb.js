/* バボカ — 00-sb.js
 * Supabase との通信（ライブラリを使わず fetch だけで書いた小さな版）
 *   ・ログイン／ログアウト／トークン更新
 *   ・テーブルを読む（REST）・関数を呼ぶ（RPC）
 *   ・マスタ置き場（Storage）を読む・書く
 *   ・管理者用 Edge Function を呼ぶ
 * 使うのは CFG（00-config.js）の URL と公開キーだけ。service role の鍵はアプリに入れない */

/* C は { url, key, ns }。ふだんは CFG（この環境）。本番の管理者用だけ、開発用へのマスタ反映に CFG.mirror でもう1つ作る */
function makeSB(C) {
  const base = C.url.replace(/\/+$/, '');
  const KEY = C.key;
  /* ログインは同じ環境の全部のゲームで共通（C.ses）。前の版はゲームごとに別々だったので、C.old の場所にあれば引きつぐ */
  const SK = (C.ses || C.ns) + 'session';
  const LOGIN_DOMAIN = 'babo.invalid';
  let ses = null;
  try {
    ses = JSON.parse(localStorage.getItem(SK) || 'null');
    for (const k of C.old || []) {
      if (!ses) ses = JSON.parse(localStorage.getItem(k + 'session') || 'null');
      localStorage.removeItem(k + 'session');
    }
    if (ses) localStorage.setItem(SK, JSON.stringify(ses));
  } catch (e) {
    ses = null;
  }
  const saveSes = s => {
    ses = s;
    try {
      if (s) localStorage.setItem(SK, JSON.stringify(s));
      else localStorage.removeItem(SK);
    } catch (e) {}
  };

  class SbError extends Error {
    constructor(msg, status, code) {
      super(msg);
      this.status = status;
      this.code = code;
    }
  }
  async function req(path, opt = {}, auth = true) {
    const h = { apikey: KEY, ...(opt.headers || {}) };
    if (auth) {
      await ensureFresh();
      if (ses) h.Authorization = 'Bearer ' + ses.access_token;
    }
    let r;
    try {
      r = await fetch(base + path, { ...opt, headers: h, credentials: 'omit', cache: 'no-store' });
    } catch (e) {
      throw new SbError('offline', 0, 'offline');
    }
    if (!r.ok) {
      let j = null;
      try {
        j = await r.json();
      } catch (e) {}
      throw new SbError((j && (j.error_description || j.msg || j.message || j.error)) || 'HTTP ' + r.status, r.status, j && (j.error_code || j.code));
    }
    return r;
  }

  /* ---- ログイン ---- */
  /* ID（英小文字・数字・_）なら ID@babo.invalid、@ を含むならメールアドレスとしてそのまま使う */
  const toEmail = id => {
    id = String(id || '').trim();
    return id.includes('@') ? id.toLowerCase() : id.toLowerCase() + '@' + LOGIN_DOMAIN;
  };
  function keep(j) {
    saveSes({
      access_token: j.access_token,
      refresh_token: j.refresh_token,
      expires_at: j.expires_at || Math.floor(Date.now() / 1000) + (j.expires_in || 3600),
      uid: j.user && j.user.id,
    });
  }
  async function signIn(id, pw) {
    const r = await req(
      '/auth/v1/token?grant_type=password',
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: toEmail(id), password: pw }) },
      false,
    );
    keep(await r.json());
  }
  let refreshing = null;
  async function refresh() {
    /* 同じブラウザのほかのタブ（同じ環境のアプリ）が先に更新していたら、そちらの新しいトークンを使う */
    try {
      const st = JSON.parse(localStorage.getItem(SK) || 'null');
      if (st && st.refresh_token && (!ses || st.refresh_token !== ses.refresh_token)) {
        ses = st;
        if (ses.expires_at - 60 >= Date.now() / 1000) return;
      }
    } catch (e) {}
    if (!ses || !ses.refresh_token) throw new SbError('not signed in', 401);
    if (!refreshing)
      refreshing = (async () => {
        try {
          const r = await req(
            '/auth/v1/token?grant_type=refresh_token',
            { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: ses.refresh_token }) },
            false,
          );
          keep(await r.json());
        } catch (e) {
          /* 通信できないだけならセッションは残す（オフラインで遊べるように） */
          if (e.code !== 'offline') saveSes(null);
          throw e;
        } finally {
          refreshing = null;
        }
      })();
    return refreshing;
  }
  async function ensureFresh() {
    if (ses && ses.expires_at - 60 < Date.now() / 1000) await refresh();
  }
  async function signOut() {
    try {
      if (ses) await req('/auth/v1/logout', { method: 'POST' });
    } catch (e) {}
    saveSes(null);
  }

  /* ---- テーブル・RPC ---- */
  async function select(table, query) {
    const r = await req(`/rest/v1/${encodeURIComponent(table)}?${query}`, { headers: { Accept: 'application/json' } });
    return r.json();
  }
  async function update(table, query, row) {
    await req(`/rest/v1/${encodeURIComponent(table)}?${query}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify(row),
    });
  }
  async function insert(table, row) {
    const r = await req(`/rest/v1/${encodeURIComponent(table)}?select=*`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: JSON.stringify(row),
    });
    return r.json();
  }
  /* 同じ主キーなら上書き（onConflict は主キーの列名） */
  async function upsert(table, rows, onConflict) {
    await req(`/rest/v1/${encodeURIComponent(table)}?on_conflict=${encodeURIComponent(onConflict)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(rows),
    });
  }
  async function del(table, query) {
    await req(`/rest/v1/${encodeURIComponent(table)}?${query}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
  }
  /* たくさんある表を、1000行ずつ全部読む */
  async function selectAll(table, query, onPage) {
    const out = [];
    for (let from = 0; ; from += 1000) {
      const r = await req(`/rest/v1/${encodeURIComponent(table)}?${query}`, {
        headers: { Accept: 'application/json', 'Range-Unit': 'items', Range: `${from}-${from + 999}` },
      });
      const rows = await r.json();
      out.push(...rows);
      if (onPage) onPage(out.length);
      if (rows.length < 1000) return out;
    }
  }
  async function rpc(fn, args) {
    const r = await req(`/rest/v1/rpc/${encodeURIComponent(fn)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(args || {}),
    });
    if (r.status === 204) return null; /* 返すものがない関数 */
    return r.json();
  }

  /* ---- マスタ置き場 ---- */
  const okPath = p => /^[A-Za-z0-9_\-./]{1,200}$/.test(p) && !p.includes('..');
  async function download(path) {
    if (!okPath(path)) throw new SbError('bad path', 400);
    const r = await req('/storage/v1/object/authenticated/master/' + path);
    return r.blob();
  }
  async function upload(path, blob, upsert) {
    if (!okPath(path)) throw new SbError('bad path', 400);
    await req('/storage/v1/object/master/' + path, {
      method: 'POST',
      headers: { 'Content-Type': blob.type || 'application/octet-stream', 'x-upsert': upsert ? 'true' : 'false', 'Cache-Control': 'max-age=31536000' },
      body: blob,
    });
  }

  /* 置き場のファイル名の一覧（prefix の中だけ。1000件ずつ全部） */
  async function list(prefix) {
    if (!okPath(prefix)) throw new SbError('bad path', 400);
    const out = [];
    for (let offset = 0; ; offset += 1000) {
      const r = await req('/storage/v1/object/list/master', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prefix, limit: 1000, offset, sortBy: { column: 'name', order: 'asc' } }),
      });
      const rows = await r.json();
      for (const o of rows || []) if (o && typeof o.name === 'string') out.push(o.name);
      if (!rows || rows.length < 1000) return out;
    }
  }

  /*ADMIN*/
  /* 置き場のファイルをまとめて消す（管理者だけ。サーバーの決まりでも、管理者のほかは消せない） */
  async function removeFiles(paths) {
    if (!paths.every(okPath)) throw new SbError('bad path', 400);
    for (let i = 0; i < paths.length; i += 100)
      await req('/storage/v1/object/master', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: paths.slice(i, i + 100) }) });
  }
  /*/ADMIN*/

  /* ---- 管理者用の関数 ---- */
  async function fn(name, body) {
    const r = await req('/functions/v1/' + encodeURIComponent(name), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return r.json();
  }

  /* いまのアクセストークン（期限が近ければ先に更新する）。オンライン対戦の Realtime で使う */
  async function token() {
    await ensureFresh();
    return ses ? ses.access_token : null;
  }

  return {
    token,
    signIn,
    signOut,
    refresh,
    select,
    selectAll,
    insert,
    upsert,
    del,
    update,
    rpc,
    download,
    upload,
    list,
    /*ADMIN*/
    removeFiles,
    /*/ADMIN*/
    fn,
    SbError,
    get session() {
      return ses;
    },
  };
}
const SB = makeSB(CFG);

/* ---------- アプリ本体の自動更新（全部のアプリで共通） ----------
 * 開いた時・戻ってきた時・電波が戻った時・30分ごとに新しい版を確かめ、届いたら、じゃまにならない時に自動で開き直す
 * free … いま開き直してよいか（対戦中・入力中などは false。よくなるまで待つ） */
function keepFresh(free) {
  if (!('serviceWorker' in navigator) || !isSecureContext) return;
  const SW = navigator.serviceWorker;
  const mine = [...document.scripts].filter(s => s.src).map(s => new URL(s.src).pathname.split('/').slice(-3).join('/')); // 開いた時の本体（中身が変わると、フォルダの名前が変わる）
  let reg = null, last = Date.now(), timer = 0;
  const typing = () => document.activeElement?.matches('input:not([type=range],[type=checkbox],[type=radio]),textarea,select') || !!document.querySelector('dialog[open]');
  const check = () => {
    if (document.visibilityState !== 'visible' || !navigator.onLine || Date.now() - last < 5000) return;
    last = Date.now();
    reg?.update().catch(() => {});
  };
  const arrived = async () => {
    /* 合図は、前の版の控えが消えるより先に届くことがあるので、何回か見くらべる */
    for (const ms of [300, 1500, 5000, 15000]) {
      await new Promise(r => setTimeout(r, ms));
      if (timer) return;
      const t = await caches.match('./index.html').then(r => (r ? r.text() : '')).catch(() => ''); // 届いた新しい画面（CSP で自分のサイトへの fetch は止めてあるので、控えから読む）
      if (t && !mine.every(p => t.includes(p))) break;
      if (ms === 15000) return; // もう新しい本体で開いている
    }
    if (timer) return;
    const go = () => { if (typing() || !free()) return; clearInterval(timer); location.reload(); };
    timer = setInterval(go, 1500);
    go();
  };
  SW.addEventListener('controllerchange', arrived);
  SW.register('./sw.js', { scope: './', updateViaCache: 'none' }).then(r => (reg = r)).catch(() => {});
  document.addEventListener('visibilitychange', check);
  addEventListener('pageshow', e => e.persisted && check());
  addEventListener('online', check);
  setInterval(check, 30 * 60 * 1000);
}
