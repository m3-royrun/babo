/* バボカ — 00-auth.js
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
<h1 class="logo"><span class="l1">${CFG.title}</span><span class="l2">${CFG.sub}</span></h1>
${CFG.env !== 'prod' ? '<p class="envtag">開発用</p>' : ''}
<label>ID<input id="aid" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="80" required></label>
<label>パスワード<input id="apw" name="password" type="password" autocomplete="current-password" maxlength="72" required></label>
<p class="bad" id="aerr"></p>
<button class="hot" id="ago">ログイン</button>
<p class="mute fs13">IDとパスワードは管理者から受け取ってください。1つのIDで、全部のゲームを遊べます。</p>
${CFG.maker ? `<p class="fanmade">ファンメイドの非公式ツールです。${CFG.maker}および公式とは関係ありません。</p>` : ''}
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
/* ---------- 各ゲームの公開スイッチ（管理者用ホームで切り替える。app_access_get） ----------
 * 止まっているゲームは、ユーザー用のどこからも開けず「○○は現在調整中です」と出す。
 * 「ゲームを隠す」のゲーム（'hide:id' も届く）は、一覧から消し、直接開いた時も名前を出さない。確かめられない時は、前に確かめた結果を使う */
let CLOSED = store.get('closed', []);
const isClosed = id => CLOSED.includes(id);
const isHidden = id => CLOSED.includes('hide:' + id);
/* ユーザー側の一覧に出すゲーム */
const shownApps = () => CFG.apps.filter(a => !isHidden(a.id));
const closedText = a => `${a.name}は現在調整中です`;
const myApp = () => CFG.apps.find(a => a.now);
async function loadClosed() {
  try {
    const r = await SB.rpc('app_access_get', {});
    CLOSED = (Array.isArray(r) ? r : []).filter(x => typeof x === 'string').slice(0, 60);
    store.set('closed', CLOSED);
    return true;
  } catch (e) {
    return false;
  }
}
let gateOn = false; /* 「調整中」の画面を出しているか */
function showClosed() {
  gateOn = true;
  document.body.classList.add('locked');
  const el = authEl();
  el.hidden = false;
  if (isHidden(myApp().id)) {
    document.title = 'ちゃむげーむ';
    el.innerHTML = `<div class="authbox closedbox"><h1 class="logo"><span class="l2">ちゃむげーむ</span></h1><p><b>このページは開けません</b></p><a class="btnlike" href="${esc(CFG.home)}">ホームに戻る</a></div>`;
    return;
  }
  el.innerHTML = `<div class="authbox closedbox"><h1 class="logo"><span class="l1">${CFG.title}</span><span class="l2">調整中</span></h1><p><b>${esc(closedText(myApp()))}</b></p><p class="mute">終わるまで、しばらくお待ちください。</p><a class="btnlike" href="${esc(CFG.home)}">ホームに戻る</a></div>`;
}
/* 開いている間も確かめる：止まったら「調整中」に、再開したら開き直す（対戦の途中は止めず、終わって対戦画面から出たあとに） */
async function closedTick() {
  if (CFG.app === 'admin' || !(appStarted || gateOn) || !SB.session || !navigator.onLine || !(await loadClosed())) return;
  if (CFG.app === 'home') return startApp();
  const c = isClosed(myApp().id);
  if (gateOn && !c) location.reload();
  else if (!gateOn && c && view !== 'game') showClosed();
}
setInterval(closedTick, 3 * 60 * 1000);
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && closedTick());
async function authCheck(fresh) {
  if (!SB.session) return showLogin();
  const access = CFG.app === 'admin' ? null : loadClosed();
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
    /* ログインは全部のゲームで共通なので、ここではログアウトさせない（管理者のIDで入り直すと切りかわる） */
    return showLogin('管理者のアカウントでログインしてください');
  }
  ME = { login_id: String(p.login_id), display_name: String(p.display_name || ''), role: p.role === 'admin' ? 'admin' : 'user' };
  store.set(PROF_KEY, ME);
  await access;
  if (CFG.app === 'app' && isClosed(myApp().id)) return showClosed();
  hideLogin();
  renderWho();
  if (!appStarted) {
    appStarted = true;
    startApp();
    backupOffer();
  }
}
/* 上のバーに出すのはユーザー名だけとプロフィール画像（タップで変える。16o-avatar.js）。ログアウトは「設定」の中（03c-nav.js） */
function renderWho() {
  const el = document.getElementById('who');
  if (!el || !ME) return;
  el.innerHTML = `${CFG.env !== 'prod' ? '<span class="envtag">開発用</span>' : ''}<button type="button" id="rnopen" class="who-name" title="プロフィールを変える">${typeof Avatar === 'undefined' ? '' : Avatar.mine()}<span>${esc(ME.display_name || ME.login_id)}</span></button>`;
}
/* ログインは全部のゲームで共通（00-sb.js）。どこかでログアウトすると、全部のゲームからログアウトする */
function logoutDlg() {
  if (typeof roomStop === 'function' && roomBusy()) return void roomStop();
  confirmDlg('ログアウトしますか？（ちゃむげーむ の全部のゲームからログアウトします。デッキや対戦記録は消えません）', async () => {
    if (typeof Push === 'object') await Push.bye(); // この端末への通知も止める（16u-push.js）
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
