/* ばぼるーむ — 00-auth.js
 * ログインの入口。招待された人（profiles に行があり、止められていない人）だけがアプリを開ける。
 * 管理者アプリは role = admin の人だけ。
 * 一度ログインした端末は、通信できないときも前回の情報で遊べる（PWA のオフライン用） */

let ME = null; /* { login_id, display_name, role } */
const PROF_KEY = 'profile';

function authEl() {
  let el = document.getElementById('auth');
  if (!el) {
    el = document.createElement('div');
    el.id = 'auth';
    document.body.appendChild(el);
  }
  return el;
}
function showLogin(msg) {
  document.body.classList.add('locked');
  const el = authEl();
  el.hidden = false;
  el.innerHTML = `<form class="authbox" id="authf" autocomplete="on">
<h1 class="logo"><span class="l1">バボカ!!BREAK</span><span class="l2">${CFG.app === 'admin' ? '管理者用' : '対戦シミュレーター'}</span></h1>
${CFG.env !== 'prod' ? '<p class="envtag">開発用</p>' : ''}
<label>ID<input id="aid" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="80" required></label>
<label>パスワード<input id="apw" name="password" type="password" autocomplete="current-password" maxlength="72" required></label>
<p class="bad" id="aerr"></p>
<button class="hot" id="ago">ログイン</button>
<p class="mute fs13">IDとパスワードは管理者から受け取ってください。招待された人だけが使えます。</p>
<p class="fanmade">ファンメイドの非公式ツールです。株式会社タカラトミーおよび公式とは関係ありません。</p>
</form>`;
  document.getElementById('aerr').textContent = msg || '';
  document.getElementById('authf').addEventListener('submit', async e => {
    e.preventDefault();
    const b = document.getElementById('ago');
    b.disabled = true;
    document.getElementById('aerr').textContent = '';
    try {
      await SB.signIn(document.getElementById('aid').value, document.getElementById('apw').value);
      document.getElementById('apw').value = '';
      await authCheck(true);
    } catch (err) {
      document.getElementById('aerr').textContent =
        err && err.code === 'offline'
          ? '通信できません。電波のよいところでもう一度試してください'
          : 'IDかパスワードがちがいます';
    } finally {
      b.disabled = false;
    }
  });
}
function hideLogin() {
  document.body.classList.remove('locked');
  const el = document.getElementById('auth');
  if (el) {
    el.hidden = true;
    el.innerHTML = '';
  }
}
async function loadProfile() {
  const uid = SB.session && SB.session.uid;
  if (!uid || !/^[0-9a-f-]{36}$/.test(uid)) return null;
  const rows = await SB.select('profiles', `select=login_id,display_name,role,disabled&user_id=eq.${uid}`);
  return rows && rows[0] ? rows[0] : null;
}
let appStarted = false;
async function authCheck(fresh) {
  if (!SB.session) return showLogin();
  let p = null;
  try {
    p = await loadProfile();
  } catch (e) {
    if (e && e.code === 'offline') {
      /* オフライン：前回この端末で確かめた情報で開く */
      p = store.get(PROF_KEY, null);
      if (!p) return showLogin('通信できません。はじめてのログインは電波のあるところで行ってください');
    } else {
      await SB.signOut();
      return showLogin(fresh ? 'ログインできませんでした' : 'もう一度ログインしてください');
    }
  }
  if (!p || p.disabled) {
    await SB.signOut();
    store.set(PROF_KEY, null);
    return showLogin('このアカウントは使えません。管理者に確認してください');
  }
  if (CFG.app === 'admin' && p.role !== 'admin') {
    await SB.signOut();
    return showLogin('管理者のアカウントでログインしてください');
  }
  ME = { login_id: String(p.login_id), display_name: String(p.display_name || ''), role: p.role === 'admin' ? 'admin' : 'user' };
  store.set(PROF_KEY, ME);
  hideLogin();
  renderWho();
  if (!appStarted) {
    appStarted = true;
    startApp();
    backupOffer();
  }
}
function renderWho() {
  const el = document.getElementById('who');
  if (!el || !ME) return;
  el.innerHTML = `${CFG.env !== 'prod' ? '<span class="envtag">開発用</span>' : ''}<button type="button" id="rnopen" class="who-name" title="表示名を変える">${esc(ME.display_name || ME.login_id)}</button>${CFG.app === 'admin' ? '<button type="button" id="ldopen">データ</button>' : '<button type="button" id="bkopen">バックアップ</button>'}<button type="button" id="logout">ログアウト</button>`;
  document.getElementById('logout').onclick = () =>
    confirmDlg('ログアウトしますか？（この端末のデッキや対戦記録は消えません）', async () => {
      await SB.signOut();
      store.set(PROF_KEY, null);
      location.reload();
    });
}
/* アプリを開いている間も、ときどき確かめる（止められたアカウントを締め出す） */
setInterval(() => {
  if (appStarted && navigator.onLine && SB.session) authCheckQuiet();
}, 10 * 60 * 1000);
async function authCheckQuiet() {
  try {
    const p = await loadProfile();
    if (!p || p.disabled || (CFG.app === 'admin' && p.role !== 'admin')) {
      await SB.signOut();
      location.reload();
    }
  } catch (e) {
    if (e && e.status === 401) {
      await SB.signOut();
      location.reload();
    }
  }
}
