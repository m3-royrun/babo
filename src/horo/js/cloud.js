/* ほろるーむ — cloud.js：ログイン。ばぼるーむと同じアカウント（招待制）
 *   ・profiles に行があり、止められていない人だけが使える。管理者用は role = admin の人だけ（サーバーの関数でも確かめる）
 *   ・一度ログインした端末は、通信できないときも前回の情報で遊べる
 * 確かめてから、残りのスクリプト（data-files）を順に読み込む */
const HORO = {
  uid: '',
  who: '',
  async logout() {
    await SB.signOut();
    try { localStorage.removeItem(CFG.ns + 'profile'); } catch (e) {}
    location.reload();
  },
};
(() => {
  const PK = CFG.ns + 'profile', files = document.currentScript.dataset.files.split(' '), admin = CFG.app === 'horo-admin';
  const getP = () => { try { return JSON.parse(localStorage.getItem(PK) || 'null'); } catch (e) { return null; } };
  const setP = p => { try { p ? localStorage.setItem(PK, JSON.stringify(p)) : localStorage.removeItem(PK); } catch (e) {} };
  const okUid = u => typeof u === 'string' && /^[0-9a-f-]{36}$/.test(u);
  const el = (tag, attrs, text) => { const e = document.createElement(tag); for (const k in attrs || {}) e.setAttribute(k, attrs[k]); if (text) e.textContent = text; return e; };
  function showLogin(msg) {
    document.getElementById('auth')?.remove();
    const box = el('div', { id: 'auth' }), f = el('form', { autocomplete: 'on' });
    f.append(el('h1', {}, 'ほろるーむ'));
    const tag = el('div'); tag.append(el('span', { class: 'env' }, admin ? '開発用・管理者用' : '開発用')); f.append(tag);
    const l1 = el('label', { class: 'f' }, 'ID'), id = el('input', { name: 'username', autocomplete: 'username', autocapitalize: 'none', spellcheck: 'false', maxlength: '80', required: '' });
    const l2 = el('label', { class: 'f' }, 'パスワード'), pw = el('input', { name: 'password', type: 'password', autocomplete: 'current-password', maxlength: '72', required: '' });
    l1.append(id); l2.append(pw);
    const err = el('p', { class: 'bad', role: 'alert' }, msg || ''), go = el('button', { class: 'hot' }, 'ログイン');
    f.append(l1, l2, err, go, el('p', { class: 'mute' }, 'ばぼるーむ（開発用）と同じIDとパスワードで使えます。'));
    f.addEventListener('submit', async e => {
      e.preventDefault(); go.disabled = true; err.textContent = '';
      try { await SB.signIn(id.value, pw.value); pw.value = ''; await check(true); }
      catch (x) { err.textContent = x && x.code === 'offline' ? '通信できません。電波のよいところでもう一度試してください' : 'IDかパスワードがちがいます'; }
      finally { go.disabled = false; }
    });
    box.append(f); document.body.append(box); id.focus();
  }
  async function loadProfile() {
    const uid = SB.session && SB.session.uid; if (!okUid(uid)) return null;
    const rows = await SB.select('profiles', `select=login_id,display_name,role,disabled&user_id=eq.${uid}`);
    return rows && rows[0] ? rows[0] : null;
  }
  let started = false;
  async function check(fresh) {
    if (!SB.session) return showLogin();
    let p = null;
    try { p = await loadProfile(); }
    catch (e) {
      if (e && e.code === 'offline') { p = getP(); if (!p) return showLogin('通信できません。はじめてのログインは電波のあるところで行ってください'); }
      else if (e && e.status >= 500) { p = getP(); if (!p) return showLogin('サーバーにつながりません。少し待ってからもう一度試してください'); }
      else { await SB.signOut(); return showLogin(fresh ? 'ログインできませんでした' : 'もう一度ログインしてください'); }
    }
    if (!p || p.disabled) { await SB.signOut(); setP(null); return showLogin('このアカウントは使えません。管理者に確認してください'); }
    if (admin && p.role !== 'admin') { await SB.signOut(); setP(null); return showLogin('管理者のアカウントでログインしてください'); }
    setP({ login_id: String(p.login_id), display_name: String(p.display_name || ''), role: String(p.role), disabled: false });
    document.getElementById('auth')?.remove();
    if (started) return; started = true;
    HORO.uid = SB.session.uid; HORO.who = String(p.display_name || p.login_id || '').slice(0, 40);
    for (const src of files) { const s = document.createElement('script'); s.src = src; s.async = false; document.body.append(s); }
  }
  /* 開いている間も、ときどき確かめる（止められたアカウントを締め出す） */
  setInterval(async () => {
    if (!started || !navigator.onLine || !SB.session) return;
    try { const p = await loadProfile(); if (!p || p.disabled || (admin && p.role !== 'admin')) HORO.logout(); } catch (e) { if (e && e.status === 401) HORO.logout(); }
  }, 10 * 60 * 1000);
  if (!admin && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  check(false);
})();
