/* ちゃむげーむ — home.js：全部のゲームの入口（ホーム）
 * ここで1回ログインすれば、どのゲームもそのまま開ける（ログインの控えは全部のゲームで共通。00-sb.js の C.ses）
 * ゲームの一覧（CFG.apps）は build.mjs が入れる。味（色）は下の TASTE */

/* 共用ファイル（ダイアログ・表示名）が使う名前 */
let G = null,
  toastT;
function toast(m) {
  let t = $('.toast');
  if (!t) {
    t = document.createElement('div');
    t.className = 'toast';
    t.setAttribute('role', 'status');
    document.body.appendChild(t);
  }
  t.textContent = m;
  t.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => (t.hidden = true), 2400);
}
function showDlg(D) {
  if (!D.open) D.showModal();
  D.tabIndex = -1;
  D.focus({ preventScroll: true });
}
function backupOffer() {}

/* 味：[ソースの色, 濃い色, のせるフルーツ] */
const TASTE = {
  app: ['#ff6b81', '#d6304c', '<path d="M80 6c9-6 21 0 20 11-1 12-12 21-20 25-8-4-19-13-20-25-1-11 11-17 20-11z" fill="#f2384f"/><path d="m80 9-9-7 7 1 2-4 2 4 7-1z" fill="#5fae4a"/><g fill="#ffd9a0"><circle cx="72" cy="18" r="1.500"/><circle cx="82" cy="16" r="1.500"/><circle cx="90" cy="20" r="1.500"/><circle cx="77" cy="27" r="1.500"/><circle cx="85" cy="29" r="1.500"/></g>'],
  horo: ['#8f7be8', '#5a45b8', '<g fill="#4f46b0"><circle cx="66" cy="28" r="12"/><circle cx="92" cy="29" r="12"/><circle cx="79" cy="14" r="12"/></g><g fill="none" stroke="#8f88e6" stroke-width="2.500"><circle cx="66" cy="25" r="4"/><circle cx="92" cy="26" r="4"/><circle cx="79" cy="11" r="4"/></g>'],
  niji: ['#6fcf97', '#23875a', '<g fill="#8edb6b"><circle cx="66" cy="16" r="10"/><circle cx="84" cy="13" r="10"/><circle cx="97" cy="24" r="10"/><circle cx="75" cy="30" r="10"/></g><g fill="#fff" opacity=".6"><circle cx="63" cy="13" r="2.500"/><circle cx="81" cy="10" r="2.500"/><circle cx="94" cy="21" r="2.500"/><circle cx="72" cy="27" r="2.500"/></g>'],
  autorica: ['#ffbe3d', '#b86a00', '<path d="M56 32c-4-18 12-32 30-30 14 2 20 12 16 22-6 14-30 20-46 8z" fill="#ff9f1c"/><path d="M66 24c2-8 10-14 18-14" fill="none" stroke="#ffd98a" stroke-width="4" stroke-linecap="round"/>'],
};
/* ヨーグルトのカップ1つ */
function cupHTML(a) {
  const [c, d, fruit] = TASTE[a.id] || TASTE.app;
  const off = isClosed(a.id);
  return `<a class="cup${off ? ' off' : ''}" ${off ? 'role="link" aria-disabled="true" tabindex="0"' : `href="${esc(a.url)}"`} data-app="${esc(a.id)}" style="--c:${c};--d:${d}"><svg viewBox="0 -4 160 196" aria-hidden="true">
<path d="M20 62c-8-14 6-26 20-24 4-14 24-20 40-14 16-6 36 0 40 14 14-2 28 10 20 24z" fill="#fff"/>
<path d="M36 50c6-14 24-20 44-18 20-2 38 4 44 18 3 8-5 9-7 3-3-8-9-3-9 4s-9 8-10 0-9-8-11-1-10 9-12 0-9-6-11 1-10 6-11-2-7-6-9-1-11 4-8-4z" fill="${c}"/>${fruit}
<path d="M16 66h128l-14 114a10 10 0 0 1-10 8H40a10 10 0 0 1-10-8z" fill="#fff"/><path d="M27.500 158 30 180a10 10 0 0 0 10 8h80a10 10 0 0 0 10-8l2.500-22c-12-10-22 6-35 0s-22-8-35 0-23 8-35 0z" fill="${c}"/>
<rect x="8" y="56" width="144" height="15" rx="7.500" fill="#fff" stroke="${c}" stroke-width="2.500"/></svg>
<img src="${esc(a.icon)}" alt=""><b>${esc(a.name)}</b><small>${off ? '調整中' : esc(a.sub)}</small></a>`.replace(/\.500/g, '.5');
}
function startApp() {
  $('#cups').innerHTML = CFG.apps.map(cupHTML).join('');
}
/* 調整中のゲームは開かず、お知らせだけ出す */
const cupTap = e => {
  const c = e.target.closest('.cup.off');
  if (c && (e.type === 'click' || e.key === 'Enter')) toast(closedText(CFG.apps.find(a => a.id === c.dataset.app)));
};
$('#cups').addEventListener('click', cupTap);
$('#cups').addEventListener('keydown', cupTap);
$('#logout').addEventListener('click', logoutDlg);
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
authCheck();
