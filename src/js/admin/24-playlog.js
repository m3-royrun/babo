/* ばぼるーむ — 24-playlog.js（管理者用アプリだけ）
 * 「ログ」タブ：だれが・どのモードで・何回対戦したか（16f-playlog.js が送った記録）。
 * 管理者用ホーム（CFG.logAll）では、全部のゲームのログを1つにまとめて出す（1行＝人×アプリ。play_stats・horo_play_stats などを順に読む）。
 * 「最近の対戦」には、プレイ学習の記録（ばぼるーむ＝learn_games_all、ほか＝○○_learn_page）から、使ったデッキ・相手のデッキ・スコアをつないで出す（plogJoin）。
 *   オンライン対戦・おとるーむ・（ばぼるーむ以外の）途中でやめた対戦は、デッキの記録がないので出ない
 * 読めるのは管理者だけ（Supabase の関数 play_stats / play_recent で守っている）。表示名などは人が書いたデータなので esc() を通す */

/* 勝ち抜きバトルは、エンドレスだけ分けて記録される（回数を決めたものは「自分 vs CPU」に入る） */
const PLAY_MODES = { cpu: MODE_NAME.cpu, hot: MODE_NAME.hot, endless: 'エンドレス', duo: MODE_NAME.duo, online: 'オンライン' };
const PLAY_RES = { win: '勝ち', lose: '負け', draw: '引き分け', p1: 'P1の勝ち', p2: 'P2の勝ち' };
let plogDays = 7,
  plogApp = ''; /* ホーム：しぼりこむアプリの id（'' は全部） */
/* 読む先：ゲームの中ならそのゲームだけ、ホームなら全部のゲーム */
const PLOG_FN = ['play_stats', 'play_recent'];
const PLOG_SRC = CFG.logAll ? CFG.apps.filter(a => !a.solo).map(a => ({ id: a.id, name: a.sub, pre: a.id === 'app' ? '' : a.id + '_' })) : [{ id: CFG.game || 'app', name: '', pre: '' }];
const PLOG_STEP = 50; /* 「最近の対戦」を1度に出す数 */
let plogMax = PLOG_STEP;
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
<p class="mute fs13">対戦を始めた回数です（かっこの中は最後まで終わった回数）。エンドレスは1戦ごとに数えます。CPU同士・自己テストは数えません。</p>
<div id="plogs"><p class="mute">読み込み中…</p></div>
</div>
<div class="box mt10"><h3 class="mb6">最近の対戦</h3><div id="plogr"><p class="mute">読み込み中…</p></div></div>`;
  $('#plogd').onchange = e => {
    plogDays = +e.target.value || 0;
    plogMax = PLOG_STEP;
    loadPlayLog();
  };
  if (CFG.logAll)
    $('#ploga').onchange = e => {
      plogApp = e.target.value;
      plogMax = PLOG_STEP;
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
/* ---------- 使ったデッキ・スコア（プレイ学習の記録とつなぐ） ---------- 中身は人が書いたデータ：表示は esc() を通す */
const plogStr = (v, n) => (typeof v === 'string' || typeof v === 'number' ? String(v).slice(0, n) : '');
const plogObj = o => (o && typeof o === 'object' && !Array.isArray(o) ? o : {});
/* 記録1つを同じ形にそろえる：{ by, mode, at, end, res, names, decks, cpu, cards, score, note } */
function plogDetail(app, g) {
  if (!g || typeof g !== 'object') return null;
  const one = g.mode === 'hot' || g.mode === 'duo',
    res = w => (w === 0 ? (one ? 'p1' : 'win') : w === 1 ? (one ? 'p2' : 'lose') : w === 2 ? 'draw' : null),
    two = f => [0, 1].map(f);
  if (app.id === 'app') {
    const S = Array.isArray(g.sides) ? g.sides.map(plogObj) : [],
      nm = id => (typeof card === 'function' && card(id)?.name) || '';
    return {
      by: g.by, mode: g.mode, at: +g.at || 0, end: 0, res: res(g.result === 'win' ? 0 : g.result === 'lose' ? 1 : -1),
      names: two(k => plogStr(S[k]?.name, 30)),
      decks: two(k => plogStr(S[k]?.deck || [g.me, g.cpu][k], 60)),
      cards: two(k => Object.entries(plogObj(S[k]?.cards)).map(([id, n]) => [nm(id), id, +n || 0])),
      score: plogStr(g.score, 12), note: '',
    };
  }
  const N = new Map((Array.isArray(g.cards) ? g.cards : []).map(l => plogStr(l, 400).split('|')).map(a => [a[0], a[1] || '']));
  return {
    by: g.by, mode: g.mode, at: 0, end: +g.at || 0, res: res(g.winner),
    names: two(k => plogStr(g.names?.[k], 30)),
    decks: two(k => plogStr(g.dn?.[k], 60)),
    cards: two(k => Object.entries(plogObj(g.decks?.[k])).map(([id, n]) => [N.get(id) || '', id, +n || 0])),
    score: '', note: [g.round ? `${+g.round || 0}${app.id === 'horo' ? 'ラウンド' : 'ターン'}目に決着` : '', plogStr(g.reason, 80)].filter(Boolean).join('・'),
  };
}
/* アプリごとの記録を読む。読めなくても、ログそのものは出す */
async function plogLearn(app) {
  try {
    const L = app.id === 'app' ? await SB.rpc('learn_games_all', {}) : app.id === 'autorica' ? [] : await SB.rpc(app.id + '_learn_page', { p_offset: 0, p_limit: 200 });
    return (Array.isArray(L) ? L : []).map(g => plogDetail(app, g)).filter(Boolean);
  } catch (e) {
    return [];
  }
}
/* ログ1行に、同じ人・同じモードで、時刻がいちばん近い記録をつなぐ（端末の時計のずれを見て2分まで。1つの記録は1回だけ） */
function plogJoin(rows, L) {
  const near = [],
    lm = m => (m === 'endless' ? 'cpu' : m); /* プレイ学習の記録では、エンドレスも cpu */
  rows.forEach((r, i) =>
    L.forEach((d, k) => {
      if (d.by !== r.login_id || d.mode !== lm(r.mode)) return;
      if (r.ended_at && d.res && d.res !== r.result) return;
      const a = new Date(d.end ? r.ended_at || 0 : r.started_at).getTime(),
        gap = Math.abs(a - (d.end || d.at));
      if (gap < 120000) near.push([gap, i, k]);
    }),
  );
  const got = new Map(),
    used = new Set();
  for (const [, i, k] of near.sort((a, b) => a[0] - b[0])) if (!got.has(i) && !used.has(k)) (got.set(i, L[k]), used.add(k));
  return rows.map((r, i) => ({ r, d: got.get(i) || null }));
}
/* 1試合のくわしい内容 */
function plogDlg({ r, d, app }) {
  const one = r.mode === 'hot' || r.mode === 'duo',
    won = { win: 0, p1: 0, lose: 1, p2: 1 }[r.ended_at ? r.result : ''],
    res = r.ended_at ? esc(PLAY_RES[r.result] || '終了') : '途中まで';
  const cards = L => {
    const X = L.filter(x => x[2] > 0);
    if (!X.length) return '';
    /* ホームはカードの一覧を持っていないので、名前がわからない時は案内だけ出す */
    if (app.name && !X.some(x => x[0])) return `<p class="mute fs13 m0">カードの中身は「${esc(app.name)}」の管理の「ログ」で見られます</p>`;
    return `<details><summary class="fs13">カード ${X.reduce((t, x) => t + x[2], 0)}枚</summary><ul class="lgdeck">${X.sort((a, b) => (a[1] < b[1] ? -1 : 1)).map(([n, id, c]) => `<li><span>${esc(n || id)}${n ? ` <span class="mute">${esc(id)}</span>` : ''}</span><b>×${c}</b></li>`).join('')}</ul></details>`;
  };
  const side = k =>
    `<div class="lgside"><p class="m0 fs13 mute">${one ? `P${k + 1}` : k ? (r.mode === 'cpu' || r.mode === 'endless' ? 'CPU' : '相手') : '自分'}${d.names[k] && d.names[k] !== 'CPU' ? `：${esc(d.names[k])}` : ''}${won === k ? ' <b class="okc">勝ち</b>' : ''}</p><p class="m0"><b>${esc(d.decks[k] || '（デッキ名なし）')}</b></p>${cards(d.cards[k])}</div>`;
  openDlg(
    `<h3>試合のくわしい内容</h3><p class="m0">${plogWho(r)}</p><p class="mute fs13 m0">${esc(fmtDate(r.started_at))}・${app.name ? esc(app.name) + '・' : ''}${esc(PLAY_MODES[r.mode] || '')}</p>
<p class="m0"><b>${res}</b>${d.score ? ` ${esc(d.score)}` : ''}${d.note ? `<br><span class="mute fs13">${esc(d.note)}</span>` : ''}</p><div class="lgsides">${side(0)}${side(1)}</div><div class="row"><button value="close">閉じる</button></div>`,
    () => {},
  );
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-plg]');
  if (b && $('#plogr')?.contains(b)) plogDlg(PLOG_RECENT[+b.dataset.plg]);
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
        const [stats, recent, learn] = await Promise.all([SB.rpc(app.pre + PLOG_FN[0], { p_days: days }), SB.rpc(app.pre + PLOG_FN[1], { p_limit: 200 }), plogLearn(app)]);
        return { app, stats, recent: plogJoin(Array.isArray(recent) ? recent : [], learn) };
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
    for (const x of recent || []) PLOG_RECENT.push({ ...x, app });
  }
  PLOG_RECENT.sort((a, b) => new Date(b.r.started_at) - new Date(a.r.started_at));
  PLOG_USERS = [...users.values()];
  drawPlayStats();
  drawPlayRecent();
}
function drawPlayRecent() {
  const er = $('#plogr');
  if (!er) return;
  const rows = PLOG_RECENT.map((x, i) => ({ ...x, i })).filter(x => !plogApp || x.app.id === plogApp);
  if (!rows.length) return void (er.innerHTML = '<p class="mute">まだ対戦の記録はありません。</p>');
  const deck = d => `<br><span class="plvs fs14"><b>${esc(d.decks[0] || '（デッキ名なし）')}</b> <span class="mute">vs</span> ${esc(d.decks[1] || '（デッキ名なし）')}</span>`;
  er.innerHTML = '<p class="mute fs13">デッキ名のある行を押すと、くわしい内容が見られます。</p><div class="ulist"></div>';
  endless(
    er.lastChild,
    rows,
    plogMax,
    PLOG_STEP,
    ({ r, d, app, i }) =>
      `<div class="urow${d ? ' plrow' : ''}"${d ? ` role="button" tabindex="0" data-plg="${i}"` : ''}><div>${plogWho(r)}${d ? deck(d) : ''}<br><span class="mute fs13">${esc(fmtDate(r.started_at))}・${app.name ? esc(app.name) + '・' : ''}${esc(PLAY_MODES[r.mode] || '')}</span></div><div class="fs14">${r.ended_at ? esc(PLAY_RES[r.result] || '終了') : '<span class="mute">途中まで</span>'}${d?.score ? `<br><b>${esc(d.score)}</b>` : ''}</div></div>`,
    n => (plogMax = n),
  );
}
