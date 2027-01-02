/* ちゃむげーむ — home.js：全部のゲームの入口（ホーム）
 * ここで1回ログインすれば、どのゲームもそのまま開ける（ログインの控えは全部のゲームで共通。00-sb.js の C.ses）
 * ゲームの一覧（CFG.apps）は build.mjs が入れる。味（色）は下の TASTE */

/* 味：[ソースの色, 濃い色, のせるフルーツ]。カップにのせるのは、かならずフルーツ（ゲームの絵はカップの札のアイコンに出る） */
const TASTE = {
  app: ['#ff6b81', '#d6304c', '<path d="M80 6c9-6 21 0 20 11-1 12-12 21-20 25-8-4-19-13-20-25-1-11 11-17 20-11z" fill="#f2384f"/><path d="m80 9-9-7 7 1 2-4 2 4 7-1z" fill="#5fae4a"/><g fill="#ffd9a0"><circle cx="72" cy="18" r="1.500"/><circle cx="82" cy="16" r="1.500"/><circle cx="90" cy="20" r="1.500"/><circle cx="77" cy="27" r="1.500"/><circle cx="85" cy="29" r="1.500"/></g>'],
  horo: ['#8f7be8', '#5a45b8', '<g fill="#4f46b0"><circle cx="66" cy="28" r="12"/><circle cx="92" cy="29" r="12"/><circle cx="79" cy="14" r="12"/></g><g fill="none" stroke="#8f88e6" stroke-width="2.500"><circle cx="66" cy="25" r="4"/><circle cx="92" cy="26" r="4"/><circle cx="79" cy="11" r="4"/></g>'],
  niji: ['#6fcf97', '#23875a', '<g fill="#8edb6b"><circle cx="66" cy="16" r="10"/><circle cx="84" cy="13" r="10"/><circle cx="97" cy="24" r="10"/><circle cx="75" cy="30" r="10"/></g><g fill="#fff" opacity=".6"><circle cx="63" cy="13" r="2.500"/><circle cx="81" cy="10" r="2.500"/><circle cx="94" cy="21" r="2.500"/><circle cx="72" cy="27" r="2.500"/></g>'],
  autorica: ['#6f9fe8', '#2a5cb0', '<g fill="#4a78c8"><circle cx="66" cy="24" r="13"/><circle cx="92" cy="25" r="13"/></g><g fill="#8d97a5"><circle cx="79" cy="11" r="12"/></g><g fill="none" stroke="#dfe8f7" stroke-width="2.500"><circle cx="66" cy="20" r="4"/><circle cx="92" cy="21" r="4"/><circle cx="79" cy="7" r="4"/></g>'],
  naruto: ['#f59a3c', '#c2560f', '<path d="M57 22c0-14 10-21 23-21s23 7 23 21-10 21-23 21-23-7-23-21z" fill="#f2802b"/><path d="M62 20c1-8 7-13 15-14" fill="none" stroke="#ffc48a" stroke-width="3" stroke-linecap="round"/><path d="M80 7c-6-7-15-5-18-1 6 4 12 4 18 1zm0 0c6-7 15-5 18-1-6 4-12 4-18 1zm0 0c-3 5-1 9 0 11 1-2 3-6 0-11z" fill="#4f9a48"/>'],
  nyanko: ['#5cc79a', '#1f7a55', '<circle cx="80" cy="14" r="21" fill="#8a6238"/><circle cx="80" cy="14" r="18.500" fill="#8fce4a"/><circle cx="80" cy="14" r="13" fill="#b4e06c"/><circle cx="80" cy="14" r="5" fill="#f6f8d8"/><g fill="#2b2a22"><ellipse cx="89.5" cy="14.0" rx="1.300" ry="2.400" transform="rotate(90 89.5 14.0)"/><ellipse cx="87.7" cy="19.6" rx="1.300" ry="2.400" transform="rotate(126 87.7 19.6)"/><ellipse cx="82.9" cy="23.0" rx="1.300" ry="2.400" transform="rotate(162 82.9 23.0)"/><ellipse cx="77.1" cy="23.0" rx="1.300" ry="2.400" transform="rotate(198 77.1 23.0)"/><ellipse cx="72.3" cy="19.6" rx="1.300" ry="2.400" transform="rotate(234 72.3 19.6)"/><ellipse cx="70.5" cy="14.0" rx="1.300" ry="2.400" transform="rotate(270 70.5 14.0)"/><ellipse cx="72.3" cy="8.4" rx="1.300" ry="2.400" transform="rotate(306 72.3 8.4)"/><ellipse cx="77.1" cy="5.0" rx="1.300" ry="2.400" transform="rotate(342 77.1 5.0)"/><ellipse cx="82.9" cy="5.0" rx="1.300" ry="2.400" transform="rotate(378 82.9 5.0)"/><ellipse cx="87.7" cy="8.4" rx="1.300" ry="2.400" transform="rotate(414 87.7 8.4)"/></g>'],
  rokkoku: ['#9b5fc0', '#5b2d8e', '<path d="M61-7c2 7 14 13 14 26 0 11-7 17-15 17s-15-6-15-17C45 6 57 0 58-7z" fill="#6a3d92"/><path d="M61-7c2 7 14 13 14 26 0 11-7 17-15 17" fill="none" stroke="#8f63b8" stroke-width="2.500" stroke-linecap="round"/><path d="M97-9c2 7 17 14 17 28 0 12-8 18-18 18s-18-6-18-18c0-14 15-21 17-28z" fill="#6a3d92"/><path d="M96 1c3 5 13 10 13 19 0 9-6 13-13 13s-13-4-13-13c0-9 10-14 13-19z" fill="#fbeed8"/><path d="M96 9c2 3 8 6 8 12s-4 8-8 8-8-2-8-8 6-9 8-12z" fill="#e0566a"/><g fill="#ffe2a8"><circle cx="93" cy="18" r="1.200"/><circle cx="99" cy="18" r="1.200"/><circle cx="96" cy="22" r="1.200"/><circle cx="92" cy="24" r="1.200"/><circle cx="100" cy="24" r="1.200"/><circle cx="96" cy="27" r="1.200"/><circle cx="96" cy="15" r="1.200"/></g>'],
  debate: ['#f08a4b', '#b8431c', '<path d="M85-3c4-9 14-10 20-7-3 8-11 12-20 7z" fill="#5fae4a"/><circle cx="80" cy="16" r="21" fill="#f58a1f"/><circle cx="80" cy="16" r="17.500" fill="#fff1d2"/><path d="M82.0 18.0L92.6 23.2A14.500 14.500 0 0 1 87.2 28.6zM80.0 18.8L83.8 30.0A14.500 14.500 0 0 1 76.2 30.0zM78.0 18.0L72.8 28.6A14.500 14.500 0 0 1 67.4 23.2zM77.2 16.0L66.0 19.8A14.500 14.500 0 0 1 66.0 12.2zM78.0 14.0L67.4 8.8A14.500 14.500 0 0 1 72.8 3.4zM80.0 13.2L76.2 2.0A14.500 14.500 0 0 1 83.8 2.0zM82.0 14.0L87.2 3.4A14.500 14.500 0 0 1 92.6 8.8zM82.8 16.0L94.0 12.2A14.500 14.500 0 0 1 94.0 19.8z" fill="#ffab3d" stroke="#ffab3d" stroke-width="1.500" stroke-linejoin="round"/>'],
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
<img src="${esc(a.icon)}" alt=""><b>${esc(a.name)}</b>${off ? '<small>調整中</small>' : ''}</a>`.replace(/\.500/g, '.5');
}
/* カップの並べ方：出ているゲームの数で変える（1段に何個か）。少ないほど大きく、はしの段は真ん中にそろえる。大きさは home.css の --cw */
const ROWS = { 1: [1], 2: [2], 3: [3], 4: [2, 2], 5: [3, 2], 6: [3, 3], 7: [2, 3, 2], 8: [3, 2, 3] };
function cupRows(n) {
  return ROWS[n] || Array.from({ length: Math.ceil(n / 3) }, (_, i) => Math.min(3, n - i * 3));
}
function startApp() {
  const L = shownApps(),
    R = cupRows(L.length),
    el = $('#cups');
  let i = 0;
  el.style.setProperty('--n', Math.max(1, ...R)); /* いちばん多い段の数と、段の数 */
  el.style.setProperty('--r', Math.max(1, R.length));
  el.innerHTML = R.map(n => `<div class="cups-r">${L.slice(i, (i += n)).map(cupHTML).join('')}</div>`).join('');
}
/* 調整中のゲームは開かず、お知らせだけ出す */
const cupTap = e => {
  const c = e.target.closest('.cup.off');
  if (c && (e.type === 'click' || e.key === 'Enter')) toast(closedText(CFG.apps.find(a => a.id === c.dataset.app)));
};
$('#cups').addEventListener('click', cupTap);
$('#cups').addEventListener('keydown', cupTap);
$('#logout').addEventListener('click', logoutDlg);
keepFresh(() => true);
authCheck();
