/* ちゃむげーむ 管理者用ホーム — admin-home.js（/admin/）
 * どのゲームの管理を開くかを選ぶ画面と、ゲームごとの公開スイッチ（全部のゲームをここで切り替える。本番と開発は別々）
 * 「アカウント」は users.js、「ログ」は js/admin/24-playlog.js（全部のゲームの対戦のログを1つにまとめる）。ユーザー用の画面へのボタン・リンクは置かない */
let accOk = false,
  accBusy = false;
function drawHome() {
  $('#games').innerHTML = CFG.apps
    .map(a => {
      const off = isClosed(a.id);
      return `<div class="gm"><a href="${esc(a.url)}"><img src="${esc(a.icon)}" alt=""><span><b>${esc(a.name)}</b><small>${esc(a.sub)}</small></span><i>管理する</i></a>${
        accOk ? `<button type="button" role="switch" aria-checked="${!off}" data-acc="${esc(a.id)}"><span>ユーザー用アプリ</span><b class="${off ? 'bad' : 'ok'}">${off ? '調整中' : '公開中'}</b><i class="swt"></i></button>` : ''
      }</div>`;
    })
    .join('');
  $('#accmsg').textContent = accOk ? 'スイッチを切ると、ユーザー用では開けなくなり「○○は現在調整中です」と出ます。' : accOk === null ? '公開の状態を確認できませんでした。電波のよいところで開き直してください。' : '公開の状態を確認しています…';
}
async function drawAccess() {
  accOk = (await loadClosed()) || null;
  drawHome();
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-acc]'),
    a = b && CFG.apps.find(x => x.id === b.dataset.acc);
  if (!a || accBusy) return;
  const open = isClosed(a.id);
  confirmDlg(open ? `「${a.name}」を公開しますか？` : `「${a.name}」を止めますか？ ユーザー側には「${closedText(a)}」と表示されます。`, async () => {
    accBusy = true;
    try {
      await SB.rpc('app_access_set', { p_app: a.id, p_open: open });
      toast(open ? `${a.name}を公開しました` : `${a.name}を調整中にしました`);
    } catch (x) {
      toast('切り替えられませんでした');
    }
    accBusy = false;
    drawAccess();
  });
});
/* 「ゲーム」「アカウント」「ログ」の切り替え。アカウントとログは、開くたびに読み直す */
$('#htabs').addEventListener('click', e => {
  const b = e.target.closest('[data-h]');
  if (!b) return;
  const h = b.dataset.h;
  document.querySelectorAll('#htabs [data-h]').forEach(x => x.setAttribute('aria-pressed', x === b));
  $('#hgames').hidden = h !== 'games';
  $('#ausers').hidden = h !== 'users';
  $('#aplog').hidden = h !== 'log';
  if (h === 'users') renderUsers();
  if (h === 'log') renderPlayLog();
});
function startApp() {
  drawHome();
  drawAccess();
}
$('#logout').addEventListener('click', logoutDlg);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
authCheck();
