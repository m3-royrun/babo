/* バボカ — 24-playlog.js（管理者用アプリだけ）
 * 「ログ」タブ：だれが・どのモードで・何回対戦したか（16f-playlog.js が送った記録）。
 * 管理者用ホーム（CFG.logAll）では、全部のゲームのログを1つにまとめて出す（play_stats・horo_play_stats などを順に読む）。
 * まとめ方（PLOG_BY … 名前・アプリ・モード・名前×アプリ）と、しぼりこみ（plogF … アプリ・名前・モード）を選べる。表の名前やアプリを押すと、それでしぼって中の内訳を出す。
 * 「最近の対戦」には、プレイ学習の記録（バボカ＝learn_games_all、ほか＝○○_learn_page）から、使ったデッキ・相手のデッキ・スコアをつないで出す（plogJoin）。
 *   オンライン対戦・オートリカ・（バボカ以外の）途中でやめた対戦は、デッキの記録がないので出ない
 * 氷点・六刻の魔宴（build.mjs の SOLO_GAMES の log）も、管理者用ホームの一覧に入る。
 * 読めるのは管理者だけ（Supabase の関数 play_stats / play_recent で守っている）。表示名などは人が書いたデータなので esc() を通す */

/* 勝ち抜きバトルは、エンドレスだけ分けて記録される（回数を決めたものは「自分 vs CPU」に入る） */
const PLAY_MODES = { cpu: MODE_NAME.cpu, hot: MODE_NAME.hot, endless: 'エンドレス', duo: MODE_NAME.duo, online: 'オンライン', ...(CFG.logAll ? { climb: '山に登る', trek: '縦走', daily: '今日の山' } : {}) };
/* 氷点（1人用）の結果 */
const plogRes = (app, r) => (app.id === 'hyoten' ? { win: '登頂', lose: '力つきた' }[r] : PLAY_RES[r]) || '終了';
const PLOG_SOLO = ['climb', 'trek', 'daily']; /* 氷点だけのモード（記録がある時だけ、表の列に出す） */
const PLAY_RES = { win: '勝ち', lose: '負け', draw: '引き分け', p1: 'P1の勝ち', p2: 'P2の勝ち' };
let plogDays = 7;
const plogF = { app: '', who: '', mode: '' }; /* しぼりこみ（'' は全部。app … アプリの id、who … 人の目印、mode … 対戦モード） */
/* 読む先：ゲームの中ならそのゲームだけ、ホームなら全部のゲーム */
const PLOG_FN = ['play_stats', 'play_recent'];
const PLOG_SRC = CFG.logAll ? CFG.apps.filter(a => !a.solo || a.log).map(a => ({ id: a.id, name: a.name, pre: a.id === 'app' ? '' : a.id + '_' })) : [{ id: CFG.game || 'app', name: '', pre: '' }];
const PLOG_STEP = 50; /* 「最近の対戦」を1度に出す数 */
let plogMax = PLOG_STEP;
/* まとめ方：[ボタンの名前, 行の見出し（目印の項目）, 横に並べる内訳] */
const PLOG_BY = CFG.logAll
  ? { who: ['名前', ['who'], 'app'], app: ['アプリ', ['app'], 'mode'], mode: ['モード', ['mode'], 'app'], both: ['名前×アプリ', ['who', 'app'], 'mode'] }
  : { who: ['名前', ['who'], 'mode'], mode: ['モード', ['mode'], ''] };
let plogBy = store.get('plogBy', 'who');
if (!Object.hasOwn(PLOG_BY, plogBy)) plogBy = 'who';
function renderPlayLog() {
  $('#aplog').innerHTML = `<div class="box"><h3 class="mb6">対戦のログ</h3>
<div class="rtabs plby" role="group" aria-label="まとめ方">${Object.entries(PLOG_BY).map(([k, [t]]) => `<button type="button" data-plby="${k}">${t}${k === 'both' ? '' : 'ごと'}</button>`).join('')}</div>
<div class="plflt" id="plogf"></div>
<p class="mute fs13">対戦を始めた回数です（かっこの中は最後まで終わった回数）。エンドレスは1戦ごとに数えます。CPU同士・自己テストは数えません。${CFG.logAll ? '氷点は、1回の冒険を1回と数えます。' : ''}</p>
<div id="plogs"><p class="mute">読み込み中…</p></div>
</div>
<div class="box mt10"><h3 class="mb6">最近の対戦</h3><div id="plogr"><p class="mute">読み込み中…</p></div></div>`;
  drawPlogFlt();
  loadPlayLog();
}
/* しぼりこみの欄。名前は、読みこんだログに出てくる人だけ */
function drawPlogFlt() {
  const el = $('#plogf');
  if (!el) return;
  const who = new Map(PLOG_USERS.map(u => [plogId(u.r), u.r.display_name || u.r.login_id || '（不明）']));
  if (plogF.who && PLOG_USERS.length && !who.has(plogF.who)) plogF.who = '';
  const sel = (k, all, L) => `<select data-plf="${k}" aria-label="${all}">${[['', all], ...L].map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(plogF[k]) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  el.innerHTML = `<select data-plf="days" aria-label="期間">${[[1, '今日から24時間'], [7, '7日間'], [30, '30日間'], [0, '全部の期間']].map(([v, t]) => `<option value="${v}"${v === plogDays ? ' selected' : ''}>${t}</option>`).join('')}</select>${sel('who', '全部の人', [...who].sort((a, b) => a[1].localeCompare(b[1], 'ja')))}${CFG.logAll ? sel('app', '全部のアプリ', PLOG_SRC.map(a => [a.id, a.name])) : ''}${sel('mode', '全部のモード', Object.entries(PLAY_MODES))}`;
  document.querySelectorAll('[data-plby]').forEach(b => b.classList.toggle('on', b.dataset.plby === plogBy));
}
function plogRedraw() {
  plogMax = PLOG_STEP;
  drawPlogFlt();
  drawPlayStats();
  drawPlayRecent();
}
document.addEventListener('change', e => {
  const k = e.target.dataset?.plf;
  if (!k || !$('#plogf')?.contains(e.target)) return;
  if (k === 'days') {
    plogDays = +e.target.value || 0;
    plogMax = PLOG_STEP;
    return void loadPlayLog();
  }
  plogF[k] = e.target.value;
  plogRedraw();
});
document.addEventListener('click', e => {
  const by = e.target.closest('[data-plby]'),
    go = e.target.closest('[data-plgo]');
  if (by) {
    plogBy = by.dataset.plby;
    store.set('plogBy', plogBy);
    return plogRedraw();
  }
  /* 表の名前・アプリ・モードを押した：それでしぼって、中の内訳を出す */
  if (go && $('#plogs')?.contains(go)) {
    const k = go.dataset.plgo;
    plogF[k] = go.dataset.v;
    if (plogBy === k || (plogBy === 'both' && k === 'who')) plogBy = CFG.logAll ? (k === 'who' ? 'app' : 'who') : k === 'who' ? 'mode' : 'who';
    plogRedraw();
  }
});
/* 人の目印 */
const plogId = r => String(r.login_id || r.display_name || '');
/* 表示名とIDが同じ人は1回だけ出す */
const plogWho = r =>
  esc(r.display_name || r.login_id || '（不明）') +
  (r.display_name && r.login_id && r.display_name !== r.login_id ? ` <span class="mute fs13">${esc(r.login_id)}</span>` : '');
/* 表の並び順：見出しを押すとその項目で並べ替え（もう一度押すと逆順）。この端末に覚える */
const PLOG_FIRST = { k: CFG.logAll ? 'last' : 'all', d: -1 },
  PLOG_TX = ['who', 'app', 'mode']; /* 文字の項目（五十音順から） */
let plogSort = store.get('vbsim.plogSort', PLOG_FIRST),
  PLOG_USERS = [],
  PLOG_RECENT = [];
if (!plogSort || typeof plogSort.k !== 'string' || (plogSort.d !== 1 && plogSort.d !== -1)) plogSort = PLOG_FIRST;
/* いまのまとめ方の列：[項目, 見出し]。n … 遊んだ人数、x:○○ … 内訳（アプリ・モード） */
function plogCols() {
  const [, keys, cross] = PLOG_BY[plogBy],
    X = cross === 'app' ? PLOG_SRC.filter(a => !plogF.app || a.id === plogF.app).map(a => [a.id, a.name]) : cross === 'mode' ? Object.entries(PLAY_MODES).filter(([m]) => (plogF.mode ? m === plogF.mode : !PLOG_SOLO.includes(m) || PLOG_USERS.some(u => u.m[m] && (!plogF.app || u.app.id === plogF.app)))) : [];
  return [...keys.map(k => [k, { who: '名前', app: 'アプリ', mode: 'モード' }[k]]), ['all', '合計'], ['last', '最終'], ...(keys.includes('who') ? [] : [['n', '人数']]), ...X.map(([k, t]) => ['x:' + k, t])];
}
/* しぼりこんで、まとめ方の目印ごとに足し合わせる */
function plogRows() {
  const [, keys, cross] = PLOG_BY[plogBy],
    M = new Map();
  for (const u of PLOG_USERS)
    for (const [mode, x] of Object.entries(u.m)) {
      const a = { who: plogId(u.r), app: u.app.id, mode };
      if (Object.keys(plogF).some(k => plogF[k] && plogF[k] !== a[k])) continue;
      const id = keys.map(k => a[k]).join('|'),
        g = M.get(id) || { ...a, r: u.r, name: { who: u.r.display_name || u.r.login_id || '', app: u.app.name, mode: PLAY_MODES[mode] }, all: 0, fin: 0, last: '', ppl: new Set(), x: {} };
      const n = +x.games || 0,
        f = +x.finished || 0,
        c = (g.x[a[cross]] = g.x[a[cross]] || [0, 0]);
      c[0] += n;
      c[1] += f;
      g.all += n;
      g.fin += f;
      g.ppl.add(a.who);
      if (String(x.last_at) > g.last) g.last = String(x.last_at);
      M.set(id, g);
    }
  return [...M.values()];
}
function drawPlayStats() {
  const es = $('#plogs');
  if (!es) return;
  const cols = plogCols(),
    { k, d } = cols.some(c => c[0] === plogSort.k) ? plogSort : PLOG_FIRST,
    val = g => (PLOG_TX.includes(k) ? g.name[k] : k === 'all' ? g.all : k === 'last' ? g.last : k === 'n' ? g.ppl.size : g.x[k.slice(2)]?.[0] || 0);
  const list = plogRows().sort((a, b) => {
    const x = val(a),
      y = val(b),
      c = typeof x === 'string' ? x.localeCompare(y, 'ja') : x - y;
    return c * d || (a.last < b.last ? 1 : a.last > b.last ? -1 : 0);
  });
  const num = (n, f) => (n ? `${n}<span class="mute fs13">（${f}）</span>` : '<span class="mute">－</span>');
  const td = (g, c) =>
    PLOG_TX.includes(c)
      ? `<button type="button" class="plgo" data-plgo="${c}" data-v="${esc(g[c])}">${c === 'who' ? plogWho(g.r) : esc(g.name[c])}</button>`
      : c === 'all' ? `<b>${g.all}</b><span class="mute fs13">（${g.fin}）</span>` : c === 'last' ? `<span class="mute fs13">${esc(fmtDate(g.last))}</span>` : c === 'n' ? `${g.ppl.size}人` : num(...(g.x[c.slice(2)] || [0, 0]));
  const foot = (c, i) => (!i ? '合計' : c === 'all' ? list.reduce((s, g) => s + g.all, 0) : c === 'n' ? new Set(list.flatMap(g => [...g.ppl])).size + '人' : c.startsWith('x:') ? list.reduce((s, g) => s + (g.x[c.slice(2)]?.[0] || 0), 0) : '');
  es.innerHTML = list.length
    ? `<div class="plscroll"><table class="ltab"><tr>${cols
        .map(([key, t]) => `<th><button type="button" class="plsort${key === k ? ' on' : ''}" data-plsort="${esc(key)}" aria-label="${esc(t)}で並べ替え">${esc(t)}${key === k ? (d > 0 ? ' ▲' : ' ▼') : ''}</button></th>`)
        .join('')}</tr>${list.map(g => `<tr>${cols.map(([c]) => `<td>${td(g, c)}</td>`).join('')}</tr>`).join('')}<tr>${cols.map(([c], i) => `<th>${foot(c, i)}</th>`).join('')}</tr></table></div>`
    : '<p class="mute">この条件の対戦はありません。</p>';
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-plsort]');
  if (!b || !$('#plogs') || !$('#plogs').contains(b)) return;
  const k = b.dataset.plsort;
  /* 新しい項目は、名前なら五十音順・数や日時なら多い順（新しい順）から */
  plogSort = plogSort.k === k ? { k, d: -plogSort.d } : { k, d: PLOG_TX.includes(k) ? 1 : -1 };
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
    if (app.log) return []; /* 氷点・六刻の魔宴は、中身を記録していない */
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
  drawPlogFlt();
  drawPlayStats();
  drawPlayRecent();
}
function drawPlayRecent() {
  const er = $('#plogr');
  if (!er) return;
  const rows = PLOG_RECENT.map((x, i) => ({ ...x, i })).filter(x => (!plogF.app || x.app.id === plogF.app) && (!plogF.who || plogId(x.r) === plogF.who) && (!plogF.mode || x.r.mode === plogF.mode));
  if (!rows.length) return void (er.innerHTML = '<p class="mute">この条件の対戦はありません（アプリごとに新しい200戦から探しています）。</p>');
  const deck = d => `<br><span class="plvs fs14"><b>${esc(d.decks[0] || '（デッキ名なし）')}</b> <span class="mute">vs</span> ${esc(d.decks[1] || '（デッキ名なし）')}</span>`;
  er.innerHTML = '<p class="mute fs13">デッキ名のある行を押すと、くわしい内容が見られます。</p><div class="ulist"></div>';
  endless(
    er.lastChild,
    rows,
    plogMax,
    PLOG_STEP,
    ({ r, d, app, i }) =>
      `<div class="urow${d ? ' plrow' : ''}"${d ? ` role="button" tabindex="0" data-plg="${i}"` : ''}><div>${plogWho(r)}${d ? deck(d) : ''}<br><span class="mute fs13">${esc(fmtDate(r.started_at))}・${app.name ? esc(app.name) + '・' : ''}${esc(PLAY_MODES[r.mode] || '')}</span></div><div class="fs14">${r.ended_at ? esc(plogRes(app, r.result)) : '<span class="mute">途中まで</span>'}${d?.score ? `<br><b>${esc(d.score)}</b>` : ''}</div></div>`,
    n => (plogMax = n),
  );
}
