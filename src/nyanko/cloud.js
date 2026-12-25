/* ドロボーにゃんこ — cloud.js
 * ログインとセーブデータの置き場所（Supabase）。ばぼるーむと同じアカウントで遊べる（招待制）
 *   ・profiles に行があり、止められていない人だけが遊べる
 *   ・セーブデータは本人の分だけ。表は直接さわらず、関数 nyanko_load / nyanko_save だけを通す
 *   ・一度ログインした端末は、通信できないときも前回の情報で遊べる（その間は端末にだけ保存）
 * ログインを確かめてから game.js を読み込む */
const NYA = {
  api: null,
  key: '',
  who: '',
  cost: null /* ガチャの金額 { cat, cos }（管理者用アプリで変えられる） */,
  saveCost(c) {
    try {
      localStorage.setItem(CFG.ns + 'cost', JSON.stringify({ cat: c.cat, cos: c.cos }));
    } catch (e) {}
  },
  async logout() {
    await SB.signOut();
    try {
      localStorage.removeItem(CFG.ns + 'profile');
    } catch (e) {}
    location.reload();
  },
};

(() => {
  const PK = CFG.ns + 'profile';
  const boot = document.currentScript;
  const getP = () => {
    try {
      return JSON.parse(localStorage.getItem(PK) || 'null');
    } catch (e) {
      return null;
    }
  };
  const setP = p => {
    try {
      if (p) localStorage.setItem(PK, JSON.stringify(p));
      else localStorage.removeItem(PK);
    } catch (e) {}
  };
  const okUid = u => typeof u === 'string' && /^[0-9a-f-]{36}$/.test(u);

  function el(tag, attrs, text) {
    const e = document.createElement(tag);
    for (const k in attrs || {}) e.setAttribute(k, attrs[k]);
    if (text) e.textContent = text;
    return e;
  }

  function showLogin(msg) {
    let box = document.getElementById('auth');
    if (box) box.remove();
    box = el('div', { id: 'auth' });
    const f = el('form', { class: 'authbox glass', autocomplete: 'on' });
    f.append(el('h1', {}, 'ドロボーにゃんこ'));
    if (CFG.env !== 'prod') f.append(el('p', { class: 'envtag' }, '開発用'));
    const l1 = el('label', {}, 'ID');
    const id = el('input', { name: 'username', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', maxlength: '80', required: '' });
    l1.append(id);
    const l2 = el('label', {}, 'パスワード');
    const pw = el('input', { name: 'password', type: 'password', autocomplete: 'current-password', maxlength: '72', required: '' });
    l2.append(pw);
    const err = el('p', { class: 'bad' }, msg || '');
    const go = el('button', { class: 'go' }, 'ログイン');
    f.append(l1, l2, err, go, el('p', { class: 'note' }, 'ばぼるーむと同じIDとパスワードで遊べます。IDは管理者から受け取ってください。'));
    f.addEventListener('submit', async e => {
      e.preventDefault();
      go.disabled = true;
      err.textContent = '';
      try {
        await SB.signIn(id.value, pw.value);
        pw.value = '';
        await check(true);
      } catch (x) {
        err.textContent = x && x.code === 'offline' ? '通信できません。電波のよいところでもう一度試してください' : 'IDかパスワードがちがいます';
      } finally {
        go.disabled = false;
      }
    });
    box.append(f);
    document.body.append(box);
  }

  /* 公開スイッチ（管理者用ホームで切り替える）。確かめられない時は、前に確かめた結果を使う */
  const CK = CFG.ns + 'closed';
  const APP = CFG.apps.find(a => a.now);
  async function isClosed(online) {
    if (online)
      try {
        const r = await SB.rpc('app_access_get', {});
        const c = Array.isArray(r) && r.includes(APP.id) ? (r.includes('hide:' + APP.id) ? '2' : '1') : '';
        try {
          localStorage.setItem(CK, c);
        } catch (e) {}
        return c;
      } catch (e) {}
    try {
      return localStorage.getItem(CK) || '';
    } catch (e) {
      return '';
    }
  }
  let gate = false; /* 「調整中」の画面を出しているか */
  /* hid … 限定公開（ゲームを隠す）。名前を出さない */
  function showClosed(hid) {
    gate = true;
    const old = document.getElementById('auth');
    if (old) old.remove();
    const box = el('div', { id: 'auth' }),
      f = el('div', { class: 'authbox glass' });
    if (hid) document.title = 'ちゃむげーむ';
    f.append(...(hid ? [el('h1', {}, 'ちゃむげーむ'), el('p', { class: 'bad' }, 'このページは開けません')] : [el('h1', {}, APP.name), el('p', { class: 'bad' }, `${APP.name}は現在調整中です`), el('p', { class: 'note' }, '終わるまで、しばらくお待ちください。')]), el('a', { class: 'go golink', href: CFG.home }, 'ホームに戻る'));
    box.append(f);
    document.body.append(box);
  }

  async function loadProfile() {
    const uid = SB.session && SB.session.uid;
    if (!okUid(uid)) return null;
    const rows = await SB.select('profiles', `select=login_id,display_name,disabled&user_id=eq.${uid}`);
    return rows && rows[0] ? rows[0] : null;
  }

  let started = false;
  async function check(fresh) {
    if (!SB.session) return showLogin();
    let p = null,
      online = true;
    try {
      p = await loadProfile();
    } catch (e) {
      if (e && e.code === 'offline') {
        online = false;
        p = getP();
        if (!p) return showLogin('通信できません。はじめてのログインは電波のあるところで行ってください');
      } else {
        await SB.signOut();
        return showLogin(fresh ? 'ログインできませんでした' : 'もう一度ログインしてください');
      }
    }
    if (!p || p.disabled) {
      await SB.signOut();
      setP(null);
      return showLogin('このアカウントは使えません。管理者に確認してください');
    }
    const uid = SB.session.uid;
    setP({ login_id: String(p.login_id), display_name: String(p.display_name || ''), disabled: false });
    const c = !started && (await isClosed(online));
    if (c) return showClosed(c === '2');
    const a = document.getElementById('auth');
    if (a) a.remove();
    if (started) return;
    started = true;
    NYA.key = `${CFG.ns}save:${uid}`;
    NYA.who = String(p.display_name || p.login_id || '').slice(0, 40);
    if (online)
      NYA.api = {
        get: () => SB.rpc('nyanko_load'),
        set: d => SB.rpc('nyanko_save', { p_data: d }),
        cfg: () => SB.rpc('nyanko_config_get'),
        claim: () => SB.rpc('nyanko_claim'),
        log: (kind, stage, ok, coins, note) =>
          SB.rpc('nyanko_log_put', { p_kind: kind, p_stage: stage, p_ok: ok, p_coins: Math.round(coins || 0), p_note: String(note || '').slice(0, 120) }),
      };
    /* ガチャの金額：前に読んだもの → 通信できればサーバーの最新（3秒で待つのをやめる） */
    try {
      NYA.cost = JSON.parse(localStorage.getItem(CFG.ns + 'cost') || 'null');
    } catch (e) {}
    if (online) {
      try {
        const c = await Promise.race([SB.rpc('nyanko_config_get'), new Promise(r => setTimeout(() => r(null), 3000))]);
        if (c && typeof c === 'object') {
          NYA.cost = { cat: c.cat, cos: c.cos };
          NYA.saveCost(NYA.cost);
        }
      } catch (e) {}
    }
    const s = document.createElement('script');
    s.src = boot.dataset.game;
    document.body.append(s);
  }

  /* 開いている間も、ときどき確かめる（止められたアカウントを締め出す） */
  setInterval(
    async () => {
      if (!started || !navigator.onLine || !SB.session) return;
      try {
        const p = await loadProfile();
        if (!p || p.disabled) NYA.logout();
      } catch (e) {
        if (e && e.status === 401) NYA.logout();
      }
    },
    10 * 60 * 1000,
  );

  /* 調整中の間は、戻ってきた時に確かめて、再開していたら開き直す（遊んでいる途中では止めない） */
  document.addEventListener('visibilitychange', async () => {
    if (gate && document.visibilityState === 'visible' && navigator.onLine && !(await isClosed(true))) location.reload();
  });

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  check(false);
})();
