/* ちゃむげーむ 管理者用ホーム — admin-home.js（/admin/）
 * どのゲームの管理を開くかを選ぶ画面と、ゲームごとの公開スイッチ（全部のゲームをここで切り替える。本番と開発は別々）
 * 「アカウント」は users.js、「更新履歴」は changelog.js、「ログ」は js/admin/24-playlog.js（全部のゲームの対戦のログを1つにまとめる）。ユーザー用の画面へのボタン・リンクは置かない */
/* 公開のしかた：公開中・非公開・限定公開（選んだ人だけ）。非公開と限定公開には「ゲームを隠す」もある。
 * 入れない人には「調整中」が出て、ゲームを隠すほうは一覧にも出ない（サーバーの app_access_get が決める） */
const ACC_MODE = { open: '公開中', closed: '非公開', closed_hidden: '非公開<small>ゲームを隠す</small>', limited: '限定公開', hidden: '限定公開<small>ゲームを隠す</small>' };
const isLim = m => m === 'limited' || m === 'hidden';
let accOk = false,
  accBusy = false,
  ACC = new Map(), // ゲームのid → { mode, users: [user_id] }。行が無いゲームは公開中
  ACCU = []; // 選べるユーザー { id, login, name, role, disabled }
const accOf = id => ACC.get(id) || { mode: 'open', users: [] };
const accName = u => u.name || u.login;
function drawHome() {
  $('#games').innerHTML = CFG.apps
    .map(a => {
      const x = accOf(a.id),
        us = ACCU.filter(u => x.users.includes(u.id));
      return `<div class="gm">${a.url ? `<a class="gh" href="${esc(a.url)}">` : '<div class="gh">'}<img src="${esc(a.icon)}" alt=""><span><b>${esc(a.name)}</b><small>${esc(a.sub)}</small></span>${a.url ? '<i>管理する</i></a>' : '</div>'}${
        accOk
          ? `<div class="gacc" role="group" aria-label="${esc(a.name)}の公開のしかた">${Object.entries(ACC_MODE)
              .map(([k, n]) => `<button type="button" class="m-${k}" data-acc="${esc(a.id)}" data-m="${k}" aria-pressed="${x.mode === k}">${n}</button>`)
              .join('')}</div>${
              isLim(x.mode) ? `<button type="button" class="gwho" data-acc="${esc(a.id)}" data-m="${x.mode}"><span><b>入れる人（${us.length}人）</b>${us.length ? us.map(u => esc(accName(u))).join('、') : 'だれもいません'}</span><i>選び直す</i></button>` : ''
            }`
          : ''
      }</div>`;
    })
    .join('');
  $('#accmsg').textContent = accOk ? '非公開のゲームは、ユーザー側に「○○は現在調整中です」と出て開けません。限定公開は、選んだ人だけが遊べます（ほかの人には「調整中」と出ます）。「ゲームを隠す」にすると、入れない人にはゲームそのものが表示されません。' : accOk === null ? '公開の状態を確認できませんでした。電波のよいところで開き直してください。' : '公開の状態を確認しています…';
}
async function drawAccess() {
  try {
    const r = await SB.rpc('app_access_all', {}),
      L = v => (Array.isArray(v) ? v : []);
    ACC = new Map(L(r.apps).filter(x => x && typeof x.app === 'string' && Object.hasOwn(ACC_MODE, x.mode)).map(x => [x.app, { mode: x.mode, users: L(x.users).map(String) }]));
    ACCU = L(r.users)
      .filter(u => u && /^[0-9a-f-]{36}$/.test(String(u.id)))
      .map(u => ({ id: String(u.id), login: String(u.login || ''), name: String(u.name || ''), role: u.role, disabled: !!u.disabled }));
    accOk = true;
  } catch (e) {
    accOk = null;
  }
  drawHome();
}
async function putAccess(a, mode, users) {
  if (accBusy) return;
  accBusy = true;
  try {
    await SB.rpc('app_access_put', { p_app: a.id, p_mode: mode, p_users: users || null });
    toast(mode === 'open' ? `${a.name}を公開しました` : !isLim(mode) ? `${a.name}を非公開にしました${mode === 'closed_hidden' ? '（ゲームも隠します）' : ''}` : `${a.name}を、選んだ${users.length}人だけに公開しました${mode === 'hidden' ? '（ほかの人には隠します）' : ''}`);
  } catch (x) {
    toast('切り替えられませんでした');
  }
  accBusy = false;
  drawAccess();
}
/* 限定公開で入れる人を選ぶ */
function limitDlg(a, mode) {
  const on = new Set(accOf(a.id).users),
    me = SB.session && SB.session.uid;
  openDlg(
    `<h3>「${esc(a.name)}」に入れる人</h3><p class="mute m0">選んだ人だけが遊べます。${mode === 'hidden' ? '選ばなかった人には、このゲームは表示されません。' : `選ばなかった人には「${esc(closedText(a))}」と表示されます。`}</p>
<div class="lusers">${ACCU.map(u => `<label><input type="checkbox" value="${esc(u.id)}"${on.has(u.id) ? ' checked' : ''}><span><b>${esc(accName(u))}</b><small class="mute">${esc(u.login)}${u.id === me ? '・あなた' : ''}${u.role === 'admin' ? '・管理者' : ''}${u.disabled ? '・停止中' : ''}</small></span></label>`).join('')}</div>
<div class="row"><button class="hot" id="lok" value="ok"></button><button type="button" id="lall">全員を選ぶ</button><button value="x">やめる</button></div>`,
    v => {
      if (v === 'ok') putAccess(a, mode, picked());
    },
  );
  const boxes = [...dlg.querySelectorAll('.lusers input')],
    picked = () => boxes.filter(b => b.checked).map(b => b.value),
    upd = () => {
      const n = picked().length;
      $('#lok').disabled = !n;
      $('#lok').textContent = n ? `${n}人に限定公開する${mode === 'hidden' ? '（隠す）' : ''}` : '1人以上選んでください';
      $('#lall').textContent = n === boxes.length ? '全部はずす' : '全員を選ぶ';
    };
  boxes.forEach(b => (b.onchange = upd));
  $('#lall').onclick = () => {
    const v = picked().length !== boxes.length;
    boxes.forEach(b => (b.checked = v));
    upd();
  };
  upd();
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-acc]'),
    a = b && CFG.apps.find(x => x.id === b.dataset.acc);
  if (!a || accBusy) return;
  const m = b.dataset.m;
  if (isLim(m)) return limitDlg(a, m);
  if (accOf(a.id).mode === m) return;
  confirmDlg(m === 'open' ? `「${a.name}」を全員に公開しますか？` : `「${a.name}」を非公開にしますか？ ${m === 'closed_hidden' ? 'ユーザー側には、このゲームは表示されません。' : `ユーザー側には「${closedText(a)}」と表示されます。`}`, () => putAccess(a, m));
});
/* 「ゲーム」「アカウント」「更新履歴」「ログ」の切り替え。ゲームのほかは、開くたびに読み直す */
$('#htabs').addEventListener('click', e => {
  const b = e.target.closest('[data-h]');
  if (!b) return;
  const h = b.dataset.h;
  document.querySelectorAll('#htabs [data-h]').forEach(x => x.setAttribute('aria-pressed', x === b));
  $('#hgames').hidden = h !== 'games';
  $('#ausers').hidden = h !== 'users';
  $('#ahist').hidden = h !== 'hist';
  $('#aplog').hidden = h !== 'log';
  if (h === 'users') renderUsers();
  if (h === 'hist') renderLogs();
  if (h === 'log') renderPlayLog();
});
function startApp() {
  drawHome();
  drawAccess();
}
$('#logout').addEventListener('click', logoutDlg);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
authCheck();
