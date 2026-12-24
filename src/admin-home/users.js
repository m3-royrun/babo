/* ちゃむげーむ 管理者用ホーム — users.js：アカウント管理（IDは全部のゲームで共通なので、ここ1か所だけ）
 * アカウントの発行：友達のIDと初期パスワードを作って渡す。止める・パスワードを変える・消す
 * 実際の作成は Supabase の Edge Function（admin-users）が行い、そこで管理者かどうかを確かめる */

const ID_RE = /^[a-z0-9_]{3,20}$/;
function genPw() {
  /* まぎらわしい文字（0/O, 1/l/I）を除いた12文字 */
  const cs = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const a = new Uint32Array(12);
  crypto.getRandomValues(a);
  return [...a].map(x => cs[x % cs.length]).join('');
}
async function usersCall(body) {
  try {
    return await SB.fn('admin-users', body);
  } catch (e) {
    throw new Error(e && e.code === 'offline' ? '通信できません' : (e && e.message) || '失敗しました');
  }
}
async function renderUsers() {
  const el = $('#ausers');
  el.innerHTML = `<div class="box">
<h3 class="mb6">アカウントを発行</h3>
<p class="mute fs14">招待する人のIDと初期パスワードを作って、本人に伝えてください。IDは英小文字・数字・_ の3〜20文字です。</p>
<form id="uform" class="fgrid">
<label>ID<input id="uid" maxlength="20" autocapitalize="none" spellcheck="false" placeholder="例：tanaka" required></label>
<label>表示名<input id="uname" maxlength="20" placeholder="例：たなか"></label>
<label>初期パスワード<input id="upw" maxlength="72" autocomplete="new-password" required></label>
<label>役割<select id="urole"><option value="user">ユーザー</option><option value="admin">管理者</option></select></label>
</form>
<div class="row mt6"><button type="button" id="ugen">パスワードを作る</button><button type="button" id="umake" class="hot">発行する</button></div>
<p id="umsg" class="mute"></p>
</div>
<div class="box mt10"><h3 class="mb6">アカウント一覧</h3><div id="ulist"><p class="mute">読み込み中…</p></div></div>`;
  $('#upw').value = genPw();
  $('#ugen').onclick = () => ($('#upw').value = genPw());
  $('#umake').onclick = async () => {
    const login_id = $('#uid').value.trim().toLowerCase(),
      password = $('#upw').value,
      m = $('#umsg');
    if (!ID_RE.test(login_id)) return (m.textContent = 'IDは英小文字・数字・_ の3〜20文字にしてください');
    if (password.length < 8) return (m.textContent = 'パスワードは8文字以上にしてください');
    $('#umake').disabled = true;
    try {
      const r = await usersCall({ action: 'create', login_id, password, display_name: $('#uname').value, role: $('#urole').value });
      if (r.error) throw new Error(r.error);
      m.innerHTML = `<span class="ok">発行しました。</span> 本人に伝えてください：<br>アプリ：<b>${esc(appUrl())}</b><br>ID：<b>${esc(login_id)}</b>　パスワード：<b>${esc(password)}</b><br><button type="button" id="ucopy">まとめてコピー</button>`;
      const txt = `ちゃむげーむ\n${appUrl()}\nID：${login_id}\nパスワード：${password}`;
      $('#ucopy').onclick = () => navigator.clipboard.writeText(txt).then(() => toast('コピーしました'), () => toast('コピーできませんでした'));
      $('#uid').value = '';
      $('#uname').value = '';
      $('#upw').value = genPw();
      loadUsers();
    } catch (e) {
      m.textContent = '発行できませんでした：' + e.message;
    } finally {
      $('#umake').disabled = false;
    }
  };
  loadUsers();
}
/* 同じ環境（本番／開発）のユーザー用アプリの場所 */
const appUrl = () => new URL(CFG.share, location.href).href; /* 渡すのはホーム（ちゃむげーむ）のURL。1つのIDで全部のゲームに入れる */
/* 一覧で読んだアカウント（タップしたときの詳細に使う） */
const USERS = new Map();
/* ゲームごとの最後の保存（ゲームのid → user_id → { updated_at, source, bytes }。読めなかったゲームは null）
   中身は読まない（関数 backup_times・horo_save_times などは管理者だけ） */
const UBACK = new Map();
const loadBackupTimes = () =>
  Promise.all(
    CFG.apps.filter(a => !a.solo).map(async a => {
      try {
        const rows = await SB.rpc(a.id === 'app' ? 'backup_times' : a.id + '_save_times', {});
        UBACK.set(a.id, new Map((Array.isArray(rows) ? rows : []).filter(r => r && /^[0-9a-f-]{36}$/.test(String(r.user_id))).map(r => [r.user_id, r])));
      } catch (e) {
        UBACK.set(a.id, null);
      }
    }),
  );
/* 日時を「2026/12/20 12:34（3日前）」の形に */
function fmtWhen(t) {
  const d = new Date(t);
  if (isNaN(d)) return '';
  const p2 = n => String(n).padStart(2, '0'),
    s = Math.max(0, (Date.now() - d) / 1000),
    ago = s < 3600 ? `${Math.floor(s / 60)}分前` : s < 86400 ? `${Math.floor(s / 3600)}時間前` : `${Math.floor(s / 86400)}日前`;
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${p2(d.getHours())}:${p2(d.getMinutes())}（${ago}）`;
}
async function loadUsers() {
  const el = $('#ulist');
  let list;
  try {
    const [r] = await Promise.all([usersCall({ action: 'list' }), loadBackupTimes()]);
    if (r.error) throw new Error(r.error);
    list = r.users || [];
    USERS.clear();
    for (const u of list) USERS.set(u.user_id, u);
  } catch (e) {
    el.innerHTML = `<p class="bad">読み込めませんでした：${esc(e.message)}</p>`;
    return;
  }
  el.innerHTML = list.length
    ? `<div class="ulist">${list
        .map(
          u => `<div class="urow${u.disabled ? ' off' : ''}"><button type="button" class="uhead" data-ur="info" data-u="${esc(u.user_id)}"><b>${esc(u.display_name || u.login_id)}</b> <span class="mute">${esc(u.login_id)}</span>${u.role === 'admin' ? ' <span class="tag">管理者</span>' : ''}${u.disabled ? ' <span class="tag">停止中</span>' : ''}<span class="mute fs13">　詳しく ›</span></button>
${
            u.user_id === (SB.session && SB.session.uid)
              ? '<p class="mute fs13 m0">あなたのアカウントです（ここでは変更できません）</p></div>'
              : `<div class="row"><button type="button" data-ur="pw" data-u="${esc(u.user_id)}">パスワード再発行</button><button type="button" data-ur="dis" data-u="${esc(u.user_id)}" data-d="${u.disabled ? '0' : '1'}">${u.disabled ? '再開' : '停止'}</button><button type="button" class="ng" data-ur="del" data-u="${esc(u.user_id)}" data-n="${esc(u.login_id)}">削除</button></div></div>`
          }`,
        )
        .join('')}</div>`
    : '<p class="mute">まだアカウントがありません。</p>';
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-ur]');
  if (!b || !$('#ausers') || !$('#ausers').contains(b)) return;
  const user_id = b.dataset.u;
  if (!/^[0-9a-f-]{36}$/.test(user_id)) return;
  const act = b.dataset.ur;
  const run = async (body, done) => {
    try {
      const r = await usersCall({ ...body, user_id });
      if (r.error) throw new Error(r.error);
      done && done();
      loadUsers();
    } catch (er) {
      toast('できませんでした：' + er.message);
    }
  };
  if (act === 'info') return userInfoDlg(USERS.get(user_id));
  if (act === 'pw') {
    const pw = genPw(),
      u = USERS.get(user_id);
    confirmDlg('新しいパスワードを作って、いまのパスワードを使えなくします。よろしいですか？', () =>
      run({ action: 'reset_password', password: pw }, () => loginInfoDlg(u ? u.login_id : '', pw)),
    );
  }
  if (act === 'dis') {
    const d = b.dataset.d === '1';
    confirmDlg(d ? 'このアカウントを止めます（ログインできなくなります）。よろしいですか？' : 'このアカウントを使えるように戻しますか？', () =>
      run({ action: 'set_disabled', disabled: d }),
    );
  }
  if (act === 'del')
    confirmDlg(`アカウント「${b.dataset.n}」を削除します。元に戻せません。よろしいですか？`, () => run({ action: 'delete' }));
});

/* ログイン情報（IDとパスワード）を見せて、まとめてコピーできるようにする */
function loginInfoDlg(login_id, pw) {
  openDlg(
    `<h3>ログイン情報</h3><p>本人に伝えてください：</p>
<p>アプリ：<b>${esc(appUrl())}</b><br>ID：<b>${esc(login_id)}</b><br>パスワード：<b>${esc(pw)}</b></p>
<div class="row"><button type="button" id="licopy">まとめてコピー</button><button value="ok" class="pri">閉じる</button></div>`,
    () => {},
  );
  const txt = `ちゃむげーむ\n${appUrl()}\nID：${login_id}\nパスワード：${pw}`;
  $('#licopy').onclick = () => navigator.clipboard.writeText(txt).then(() => toast('コピーしました'), () => toast('コピーできませんでした'));
}
/* アカウントをタップしたときの詳細。
   パスワードはサーバーにも元の文字のままでは残していない（暗号化した形だけ）ので、あとから表示はできない。
   わからなくなったら「再発行」で新しいものを作り、その場で見せる */
function backupText(app, id) {
  const m = UBACK.get(app);
  if (!m) return '<span class="mute">読み込めませんでした</span>';
  const b = m.get(id);
  if (!b) return '<span class="mute">まだありません</span>';
  const kb = Math.max(1, Math.round((+b.bytes || 0) / 1024));
  return `${esc(fmtWhen(b.updated_at))}<br><span class="mute fs13">${b.source === 'admin' ? '管理者用アプリ' : 'ユーザー用アプリ'}から・${kb}KB</span>`;
}
function userInfoDlg(u) {
  if (!u) return;
  const me = u.user_id === (SB.session && SB.session.uid);
  const made = u.created_at ? new Date(u.created_at) : null;
  openDlg(
    `<h3>${esc(u.display_name || u.login_id)}</h3>
<dl class="uinfo">
<dt>ID</dt><dd><b>${esc(u.login_id)}</b> <button type="button" id="uicopy">コピー</button></dd>
<dt>パスワード</dt><dd>安全のため、パスワードは保存していないので表示できません。${me ? '' : '<br>わからなくなったときは「再発行」で新しいパスワードを作ると、ここに表示します。'}</dd>
<dt>役割</dt><dd>${u.role === 'admin' ? '管理者（ユーザー用でも遊べます）' : 'ユーザー'}</dd>
<dt>状態</dt><dd>${u.disabled ? '停止中' : '使えます'}</dd>
${made && !isNaN(made) ? `<dt>作成日</dt><dd>${made.getFullYear()}/${made.getMonth() + 1}/${made.getDate()}</dd>` : ''}
</dl>
<h4 class="mb6">最後にデータを保存した日時</h4>
<dl class="uinfo">${CFG.apps.filter(a => !a.solo).map(a => `<dt>${esc(a.name)}</dt><dd>${backupText(a.id, u.user_id)}</dd>`).join('')}</dl>
<div class="row">${me ? '' : `<button type="button" id="uipw" class="pri">パスワード再発行</button>`}<button value="ok">閉じる</button></div>`,
    () => {},
  );
  $('#uicopy').onclick = () => navigator.clipboard.writeText(u.login_id).then(() => toast('コピーしました'), () => toast('コピーできませんでした'));
  if (!me)
    $('#uipw').onclick = () => {
      const pw = genPw();
      confirmDlg('新しいパスワードを作って、いまのパスワードを使えなくします。よろしいですか？', async () => {
        try {
          const r = await usersCall({ action: 'reset_password', user_id: u.user_id, password: pw });
          if (r.error) throw new Error(r.error);
          loginInfoDlg(u.login_id, pw);
        } catch (er) {
          toast('できませんでした：' + er.message);
        }
      });
    };
}
