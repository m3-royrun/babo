/* ちゃむげーむ — home.js：全部のゲームの入口（ホーム）
 * ここで1回ログインすれば、どのゲームもそのまま開ける（ログインの控えは全部のゲームで共通。00-sb.js の C.ses）
 * ゲームの一覧（CFG.apps）は build.mjs が入れる。味（色）は下の TASTE */

/* 味：[ソースの色, 濃い色, のせるフルーツ] */
const TASTE = {
  app: ['#ff6b81', '#d6304c', '<path d="M80 6c9-6 21 0 20 11-1 12-12 21-20 25-8-4-19-13-20-25-1-11 11-17 20-11z" fill="#f2384f"/><path d="m80 9-9-7 7 1 2-4 2 4 7-1z" fill="#5fae4a"/><g fill="#ffd9a0"><circle cx="72" cy="18" r="1.500"/><circle cx="82" cy="16" r="1.500"/><circle cx="90" cy="20" r="1.500"/><circle cx="77" cy="27" r="1.500"/><circle cx="85" cy="29" r="1.500"/></g>'],
  horo: ['#8f7be8', '#5a45b8', '<g fill="#4f46b0"><circle cx="66" cy="28" r="12"/><circle cx="92" cy="29" r="12"/><circle cx="79" cy="14" r="12"/></g><g fill="none" stroke="#8f88e6" stroke-width="2.500"><circle cx="66" cy="25" r="4"/><circle cx="92" cy="26" r="4"/><circle cx="79" cy="11" r="4"/></g>'],
  niji: ['#6fcf97', '#23875a', '<g fill="#8edb6b"><circle cx="66" cy="16" r="10"/><circle cx="84" cy="13" r="10"/><circle cx="97" cy="24" r="10"/><circle cx="75" cy="30" r="10"/></g><g fill="#fff" opacity=".6"><circle cx="63" cy="13" r="2.500"/><circle cx="81" cy="10" r="2.500"/><circle cx="94" cy="21" r="2.500"/><circle cx="72" cy="27" r="2.500"/></g>'],
  autorica: ['#6f9fe8', '#2a5cb0', '<g fill="#4a78c8"><circle cx="66" cy="24" r="13"/><circle cx="92" cy="25" r="13"/></g><g fill="#8d97a5"><circle cx="79" cy="11" r="12"/></g><g fill="none" stroke="#dfe8f7" stroke-width="2.500"><circle cx="66" cy="20" r="4"/><circle cx="92" cy="21" r="4"/><circle cx="79" cy="7" r="4"/></g>'],
  nyanko: ['#5cc79a', '#1f7a55', '<path d="M60-2l5 14h12zM100-2l-5 14H83z" fill="#16262b"/><circle cx="80" cy="20" r="19" fill="#2f9c70"/><circle cx="80" cy="22" r="12.500" fill="#10191d"/><circle cx="75" cy="22" r="2.500" fill="#fff"/><circle cx="85" cy="22" r="2.500" fill="#fff"/>'],
  hyoten: ['#9fd3ec', '#1f5f8a', '<path d="M80-6 104 34H56z" fill="#5ea3cc"/><path d="M80-6 56 34h18l6-14z" fill="#a9d8ee"/><path d="m80-6-9 15 5 4 4-4 5 4 4-4z" fill="#fff"/>'],
  rokkoku: ['#9b5fc0', '#5b2d8e', '<circle cx="80" cy="14" r="21" fill="#2a1838"/><g fill="none" stroke="#d9b45a" stroke-width="2.500"><circle cx="80" cy="14" r="17"/><path d="M80-1 93 22H67zM80 29 67 6h26z"/></g><path d="m80 7 6 5-2 8h-8l-2-8z" fill="#e0405f"/>'],
  debate: ['#f08a4b', '#b8431c', '<path d="m56-10 34-4 4 40-34 4z" fill="#fffdf5" stroke="#26303a" stroke-width="2.5"/><path d="M52 14h56l-4 26H56z" fill="#fffdf5" stroke="#26303a" stroke-width="2.5"/><path d="M47 8h66v9H47z" fill="#fff" stroke="#26303a" stroke-width="2.5"/><circle cx="80" cy="28" r="7" fill="#d8232a"/>'],
  obake: ['#6d56c4', '#33256b', '<path d="M56 40C52 12 60-14 80-14s28 26 24 54q-6 8-12 0-6 8-12 0-6 8-12 0-6 8-12 0z" fill="#fffdf5" stroke="#26303a" stroke-width="2.5"/><path d="M69 8q4-6 8 0M83 8q4-6 8 0" fill="none" stroke="#26303a" stroke-width="2.5" stroke-linecap="round"/><path d="M75 15h10q-1 7-5 7t-5-7z" fill="#b23a4e"/><path d="M62 28h36q-2 14-18 14T62 28z" fill="#d9363a" stroke="#26303a" stroke-width="2.5"/>'],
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
