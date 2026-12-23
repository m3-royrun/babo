/* ばぼるーむ — 24-playlog.js（管理者用アプリだけ）
 * 「ログ」タブ：だれが・どのモードで・何回対戦したか（16f-playlog.js が送った記録）。
 * 管理者用ホーム（CFG.logAll）では、全部のゲームのログを1つにまとめて出す（1行＝人×アプリ。play_stats・horo_play_stats などを順に読む）。
 * 読めるのは管理者だけ（Supabase の関数 play_stats / play_recent で守っている）。表示名などは人が書いたデータなので esc() を通す */

const PLAY_MODES = { cpu: '自分 vs CPU', hot: '自分 vs 自分', duo: '2人で対戦', online: 'オンライン' };
const PLAY_RES = { win: '勝ち', lose: '負け', draw: '引き分け', p1: 'P1の勝ち', p2: 'P2の勝ち' };
let plogDays = 7,
  plogApp = ''; /* ホーム：しぼりこむアプリの id（'' は全部） */
/* 読む先：ゲームの中ならそのゲームだけ、ホームなら全部のゲーム */
const PLOG_FN = ['play_stats', 'play_recent'];
const PLOG_SRC = CFG.logAll ? CFG.apps.map(a => ({ id: a.id, name: a.sub, pre: a.id === 'app' ? '' : a.id + '_' })) : [{ id: '', name: '', pre: '' }];
function renderPlayLog() {
  $('#aplog').innerHTML = `<div class="box">
<div class="row between mb6"><h3 class="m0">対戦のログ</h3>
<div class="row">${
    CFG.logAll
      ? `<select id="ploga" class="wauto" aria-label="アプリ"><option value="">全部のアプリ</option>${PLOG_SRC.map(a => `<option value="${esc(a.id)}"${a.id === plogApp ? ' selected' : ''}>${esc(a.name)}</option>`).join('')}</select>`
      : ''
  }
<select id="plogd" class="wauto" aria-label="期間">${[
    [1, '今日から24時間'],
    [7, '7日間'],
    [30, '30日間'],
    [0, 'ぜんぶ'],
  ]
    .map(([v, t]) => `<option value="${v}"${v === plogDays ? ' selected' : ''}>${t}</option>`)
    .join('')}</select></div></div>
<p class="mute fs13">対戦を始めた回数です（かっこの中は最後まで終わった回数）。CPU同士・自己テストは数えません。</p>
<div id="plogs"><p class="mute">読み込み中…</p></div>
</div>
<div class="box mt10"><h3 class="mb6">最近の対戦</h3><div id="plogr"><p class="mute">読み込み中…</p></div></div>`;
  $('#plogd').onchange = e => {
    plogDays = +e.target.value || 0;
    loadPlayLog();
  };
  if (CFG.logAll)
    $('#ploga').onchange = e => {
      plogApp = e.target.value;
      drawPlayStats();
      drawPlayRecent();
    };
  loadPlayLog();
}
/* 表示名とIDが同じ人は1回だけ出す */
const plogWho = r =>
  esc(r.display_name || r.login_id || '（不明）') +
  (r.display_name && r.login_id && r.display_name !== r.login_id ? ` <span class="mute fs13">${esc(r.login_id)}</span>` : '');
/* 表の並び順：見出しを押すとその項目で並べ替え（もう一度押すと逆順）。この端末に覚える */
const PLOG_FIRST = { k: CFG.logAll ? 'last' : 'all', d: -1 };
let plogSort = store.get('vbsim.plogSort', PLOG_FIRST),
  PLOG_USERS = [],
  PLOG_RECENT = [];
const PLOG_COLS = CFG.logAll
  ? [['who', '名前'], ['last', '最終'], ['app', 'アプリ名'], ...Object.entries(PLAY_MODES), ['all', '合計']]
  : [['who', '名前'], ['all', '合計'], ['last', '最終'], ...Object.entries(PLAY_MODES)];
if (!plogSort || !PLOG_COLS.some(c => c[0] === plogSort.k) || (plogSort.d !== 1 && plogSort.d !== -1)) plogSort = PLOG_FIRST;
const plogVal = (u, k) =>
  k === 'who' ? u.r.display_name || u.r.login_id || '' : k === 'app' ? u.app.name : k === 'all' ? u.all : k === 'last' ? u.last : u.m[k] ? +u.m[k].games : 0;
function drawPlayStats() {
  const es = $('#plogs');
  if (!es) return;
  const { k, d } = plogSort;
  const list = PLOG_USERS.filter(u => !plogApp || u.app.id === plogApp).sort((a, b) => {
    const x = plogVal(a, k),
      y = plogVal(b, k);
    const c = typeof x === 'string' ? x.localeCompare(y, 'ja') : x - y;
    return c * d || (a.last < b.last ? 1 : a.last > b.last ? -1 : 0);
  });
  const cell = x => (x ? `${+x.games}<span class="mute fs13">（${+x.finished}）</span>` : '<span class="mute">－</span>');
  const sum = mode => list.reduce((s, u) => s + (u.m[mode] ? +u.m[mode].games : 0), 0);
  /* 列ごとの中身と、いちばん下の合計 */
  const td = (u, c) =>
    c === 'who' ? plogWho(u.r) : c === 'all' ? `<b>${u.all}</b>` : c === 'last' ? `<span class="mute fs13">${esc(fmtDate(u.last))}</span>` : c === 'app' ? esc(u.app.name) : cell(u.m[c]);
  const foot = c => (c === 'who' ? '合計' : c === 'all' ? list.reduce((s, u) => s + u.all, 0) : PLAY_MODES[c] ? sum(c) : '');
  es.innerHTML = list.length
    ? `<div class="plscroll"><table class="ltab"><tr>${PLOG_COLS.map(
        ([key, t]) =>
          `<th><button type="button" class="plsort${key === k ? ' on' : ''}" data-plsort="${key}" aria-label="${t}で並べ替え">${t}${key === k ? (d > 0 ? ' ▲' : ' ▼') : ''}</button></th>`,
      ).join('')}</tr>${list
        .map(u => `<tr>${PLOG_COLS.map(([c]) => `<td>${td(u, c)}</td>`).join('')}</tr>`)
        .join('')}<tr>${PLOG_COLS.map(([c]) => `<th>${foot(c)}</th>`).join('')}</tr></table></div>`
    : '<p class="mute">この期間の対戦はありません。</p>';
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-plsort]');
  if (!b || !$('#plogs') || !$('#plogs').contains(b)) return;
  const k = b.dataset.plsort;
  if (!PLOG_COLS.some(c => c[0] === k)) return;
  /* 新しい項目は、名前なら五十音順・数や日時なら多い順（新しい順）から */
  plogSort = plogSort.k === k ? { k, d: -plogSort.d } : { k, d: k === 'who' || k === 'app' ? 1 : -1 };
  store.set('vbsim.plogSort', plogSort);
  drawPlayStats();
});
async function loadPlayLog() {
  const es = $('#plogs'),
    er = $('#plogr'),
    days = plogDays;
  if (!es || !er) return;
  /* アプリごとに読む。1つ読めなくても、ほかは出す */
  const got = await Promise.all(
    PLOG_SRC.map(async app => {
      try {
        const [stats, recent] = await Promise.all([SB.rpc(app.pre + PLOG_FN[0], { p_days: days }), SB.rpc(app.pre + PLOG_FN[1], { p_limit: 50 })]);
        return { app, stats, recent };
      } catch (e) {
        return { app, e };
      }
    }),
  );
  if (days !== plogDays || $('#plogs') !== es) return; /* 読んでいる間に期間や画面が変わった */
  const bad = got.filter(x => x.e);
  if (bad.length === got.length) {
    const m = loadErrHTML(bad[0].e);
    es.innerHTML = m;
    er.innerHTML = m;
    return;
  }
  if (bad.length) toast(`${bad.map(x => x.app.name).join('・')}は読み込めませんでした`);
  /* 人ごと（ホームでは人×アプリごと）にまとめる */
  const users = new Map();
  PLOG_RECENT = [];
  for (const { app, stats, recent } of got) {
    for (const r of Array.isArray(stats) ? stats : []) {
      if (!PLAY_MODES[r.mode]) continue;
      const k = app.id + '|' + (r.login_id || r.display_name);
      const u = users.get(k) || { r, app, m: {}, all: 0, last: '' };
      u.m[r.mode] = r;
      u.all += +r.games || 0;
      if (String(r.last_at) > u.last) u.last = String(r.last_at);
      users.set(k, u);
    }
    for (const r of Array.isArray(recent) ? recent : []) PLOG_RECENT.push({ r, app });
  }
  PLOG_RECENT.sort((a, b) => new Date(b.r.started_at) - new Date(a.r.started_at));
  PLOG_USERS = [...users.values()];
  drawPlayStats();
  drawPlayRecent();
}
function drawPlayRecent() {
  const er = $('#plogr');
  if (!er) return;
  const rows = PLOG_RECENT.filter(x => !plogApp || x.app.id === plogApp).slice(0, 50);
  er.innerHTML = rows.length
    ? `<div class="ulist">${rows
        .map(
          ({ r, app }) =>
            `<div class="urow"><div>${plogWho(r)}<br><span class="mute fs13">${esc(fmtDate(r.started_at))}・${app.name ? esc(app.name) + '・' : ''}${esc(PLAY_MODES[r.mode] || '')}</span></div><div class="fs14">${r.ended_at ? esc(PLAY_RES[r.result] || '終了') : '<span class="mute">途中まで</span>'}</div></div>`,
        )
        .join('')}</div>`
    : '<p class="mute">まだ対戦の記録はありません。</p>';
}
