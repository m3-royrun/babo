/* 全部のゲームで共用 — 03c-nav.js
 * 上のタブ（アイコン。開いているタブだけ広がって名前が出る）と、「設定」の画面
 *   ・フレンド（16n-friend.js）：ユーザー用だけ
 *   ・設定：ルールの説明（guide.js のあるゲームだけ）・更新履歴・バックアップ（保存）・ほかのアプリに切り替え・ホームに戻る・ログアウト
 *   ・管理者用アプリは、いちばん上に「どのゲームの管理か」を選ぶタブ（#apps）も出す
 *   ・管理者用アプリの「ホームに戻る」は管理者用ホーム（src/admin-home/）へ。ユーザー用の画面へは行かない
 * アプリの一覧（CFG.apps）とホームの場所（CFG.home）は build.mjs が入れる。本番に出していないゲームは一覧に入らない */
const ICON = {
  play: '<path d="M3.5 3.5h3L17 14l-3 3L3.5 6.5zM12.5 18.5l6-6M16.5 16.5l4 4"/><path d="M20.5 3.5h-3l-4 4M16.6 10.4l3.9-3.9v-3M10.4 10.6 7 14l3 3 3.4-3.4M5.5 12.5l6 6M7.5 16.5l-4 4"/>',
  clist: '<rect x="5" y="2.5" width="14" height="19" rx="2.5"/><path d="m12 7.5 3.2 4.5-3.2 4.5L8.8 12z"/>',
  decks: '<rect x="2.5" y="7.5" width="11" height="14" rx="2"/><path d="M6 7.5V6.5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2h-1.5"/><path d="M9.5 4.5v-.3a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v9.8a2 2 0 0 1-2 2H17"/>',
  friend: '<circle cx="9" cy="8" r="3.8"/><path d="M2 20.5c0-4 3-6.5 7-6.5s7 2.5 7 6.5M15.5 4.6a3.8 3.8 0 0 1 0 6.8M18 14.6c2.5.9 4 3 4 5.9"/>',
  recs: '<rect x="5" y="2.5" width="15" height="19" rx="2"/><path d="M9.5 2.5v19M13 8h4M13 12h4M3 7h3.5M3 12h3.5M3 17h3.5"/>',
  set: '<path d="M10.1 5.1L10.4 2.3L13.6 2.3L13.9 5.1L15.5 5.7L17.7 4.1L19.9 6.3L18.3 8.5L18.9 10.1L21.7 10.4L21.7 13.6L18.9 13.9L18.3 15.5L19.9 17.7L17.7 19.9L15.5 18.3L13.9 18.9L13.6 21.7L10.4 21.7L10.1 18.9L8.5 18.3L6.3 19.9L4.1 17.7L5.7 15.5L5.1 13.9L2.3 13.6L2.3 10.4L5.1 10.1L5.7 8.5L4.1 6.3L6.3 4.1L8.5 5.7Z"/><circle cx="12" cy="12" r="3.2"/>',
  cards: '<path d="M4 7h7M17 7h3M4 17h3M13 17h7"/><circle cx="14" cy="7" r="2.7"/><circle cx="10" cy="17" r="2.7"/>',
  log: '<path d="M4 10v4h3l8 4.5v-13L7 10zM18.5 9.5a4 4 0 0 1 0 5M7.5 14l1.5 5.5"/>',
  guide: '<path d="M12 6.5C10 4.8 7 4 3 4v14.5c4 0 7 .8 9 2.5 2-1.7 5-2.5 9-2.5V4c-4 0-7 .8-9 2.5zM12 6.5V21"/>',
  tut: '<path d="m2.5 9.5 9.5-4.5 9.5 4.5-9.5 4.5zM6.5 11.5V16c3.5 2.5 7.5 2.5 11 0v-4.5M21.5 9.5V15"/>',
  bk: '<path d="M7 18.5a4.5 4.5 0 0 1-.5-9 6 6 0 0 1 11.5 1.5 3.8 3.8 0 0 1 0 7.5M12 20v-8M9 14.5l3-3 3 3"/>',
  bell: '<path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 1.5h-15zM10 21h4"/>',
  data: '<path d="M4 4.5h6l2 2.5h8v12.5H4z"/>',
  home: '<path d="m3 11.5 9-8 9 8M5.5 9.5v11h13v-11M10 20.5v-6h4v6"/>',
  out: '<path d="M14 4H5v16h9M10 12h11M17 8l4 4-4 4"/>',
};
const icon = k => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;
const NAV_NAME = { play: CFG.app === 'admin' ? 'テスト' : '対戦', clist: 'カード', decks: 'デッキ', friend: 'フレンド', recs: '対戦記録', set: '設定', cards: '管理' };
/* 更新履歴は「設定」の中の画面なので、「設定」のタブを光らせる */
const navOf = v => (v === 'game' ? 'play' : v === 'log' || v === 'guide' ? 'set' : v);
{
  const has = v => document.getElementById('v-' + v);
  $('#nav').innerHTML = (CFG.app === 'admin' ? ['cards', 'play', 'decks', 'set'] : ['play', 'clist', 'decks', 'recs', 'friend', 'set'])
    .filter(has)
    .map((v, i) => `<button type="button" data-view="${v}" class="${i ? '' : 'on'}" aria-label="${NAV_NAME[v]}">${icon(v)}<span class="nn">${NAV_NAME[v]}</span></button>`)
    .join('');
  /*ADMIN*/
  const now = a => (a.now ? ' class="on" aria-current="page"' : '');
  if (CFG.app === 'admin')
    $('#apps').innerHTML = CFG.apps.map(a => `<a href="${esc(a.url)}"${now(a)} aria-label="${esc(a.name)}"><img src="${esc(a.icon)}" alt=""><span class="nn">${esc(a.name)}</span></a>`).join('');
  /*/ADMIN*/
}
/* ---------- 設定 ---------- */
const setRow = (id, ic, name, sub = '', cls = '') => `<button type="button" id="${id}" class="${cls}">${icon(ic)}<span class="sn">${esc(name)}</span><span class="sv mute">${sub}</span></button>`;
function renderSettings() {
  const el = $('#setlist');
  if (!el) return;
  const adm = CFG.app === 'admin',
    auto = typeof sync === 'function', /* デッキや記録がアカウントに自動で残るゲーム */
    n = adm ? 0 : badgeCounts().log;
  el.innerHTML = `<div class="setg">${adm || typeof GUIDE === 'undefined' ? '' : setRow('setguide', 'guide', GUIDE.name)}${adm || typeof Tutor === 'undefined' ? '' : setRow('settut', 'tut', 'チュートリアル')}${adm ? '' : setRow('setlog', 'log', '更新履歴', n ? `<span class="nbdg" aria-label="新着${n}件">${n > 99 ? '99+' : n}</span>` : '')}
${adm && !auto ? setRow('ldopen', 'data', 'データの書き出し・バックアップ') : adm && CFG.nobk ? '' : setRow('bkopen', 'bk', 'バックアップ', auto ? (SY.ok ? '自動で保存中' : '保存できていません') : '', auto && !SY.ok ? 'warn' : '')}${adm || typeof Friend === 'undefined' ? '' : setRow('sethide', 'friend', 'オンライン状態を隠す', Friend.hide ? 'オン' : 'オフ')}${adm || typeof Push === 'undefined' ? '' : setRow('setpush', 'bell', '通知', Push.app() ? 'オン' : 'オフ')}</div>
${!adm && shownApps().length > 1 ? `<h3>ほかのアプリに切り替え</h3><div class="setapps">${shownApps().map(a => `<a href="${esc(a.url)}" data-app="${esc(a.id)}"${a.now ? ' class="on" aria-current="page"' : ''}><img src="${esc(a.icon)}" alt=""><b>${esc(a.name).replace(/[ァ-ー](?=[ぁ-ん])|の(?=[ァ-ー])/g, '$&<wbr>')}</b>${!a.now && isClosed(a.id) ? '<small>調整中</small>' : ''}</a>`).join('')}</div>` : ''}
${adm || typeof Snd === 'undefined' ? '' : Snd.sliders()}<div class="setg">${setRow('sethome', 'home', adm ? '管理者用ホームに戻る' : 'ホームに戻る', adm ? '' : 'ちゃむげーむ')}${setRow('logout', 'out', 'ログアウト')}</div>`;
}
/* ほかのアプリ・ホームへ移る。オンライン対戦のルームに入っている間は移れない（16h-room.js の roomStop） */
function goApp(url) {
  if (typeof roomStop === 'function' && roomStop()) return;
  location.href = url;
}
document.addEventListener('click', e => {
  const t = e.target.closest('#setlist button, #setlist a, #apps a, #setback');
  if (!t) return;
  if (t.matches('a')) {
    e.preventDefault();
    const a = t.dataset.app && CFG.apps.find(x => x.id === t.dataset.app);
    if (a && isClosed(a.id)) toast(closedText(a));
    else if (!t.classList.contains('on')) goApp(t.href);
  } else if (t.id === 'setlog') show('log');
  else if (t.id === 'setback') show('set');
  else if (t.id === 'bkopen') backupDlg();
  else if (t.id === 'sethome') goApp(CFG.home);
  else if (t.id === 'logout') logoutDlg();
});
