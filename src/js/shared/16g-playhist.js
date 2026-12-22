/* ばぼるーむ — 16g-playhist.js（ほろるーむ・にじるーむ・おとるーむと共用）
 * プレイ履歴：このアプリで遊んだ対戦を、自動でこの端末に残して「試合開始」の下に出す。
 * 対戦記録タブ（06-records.js。対面のイベントなどを自分で登録するもの）とは別のもの。サーバーには送らない。
 * 16f-playlog.js の playStart（始めた時）と playTick（画面を描くたび）から呼ばれる。
 * ゲームごとの値は playInfo() と PLH_UNIT（ばぼるーむは 07-setup.js、ほかは各ゲームの play.js）から受け取る */

const PLH_MAX = 300, /* 残す数（古いものから消える） */
  PLH_PAGE = 10;
const PLH_MODE = { cpu: '自分 vs CPU', hot: '自分 vs 自分', duo: '2人で対戦', online: 'オンライン対戦' };
/* 結果：[印, 並べ替えの順]。1台で2人分を動かす対戦（hot・duo）は、どちらが勝ったか */
const PLH_RES = { win: ['勝', 0], p1: ['P1', 1], p2: ['P2', 2], draw: ['分', 3], lose: ['負', 4], stop: ['中断', 5], play: ['途中', 6] };
const PLH_SORT = {
  t: ['日時', r => r.t],
  mode: ['対戦モード', r => Object.keys(PLH_MODE).indexOf(r.mode)],
  opp: ['対戦相手', r => r.names[1]],
  res: ['結果', r => PLH_RES[r.res][1]],
  diff: [PLH_UNIT.name + 'の差', r => (r.score ? (r.score[0] - r.score[1]) * (PLH_UNIT.low ? -1 : 1) : -Infinity)],
};
let plhMax = PLH_PAGE;

function plhNorm(o) {
  if (!o || typeof o !== 'object' || !o.id || !Object.hasOwn(PLH_MODE, o.mode)) return null;
  const s = (v, n) => String(v ?? '').slice(0, n),
    two = (a, n) => [0, 1].map(k => s(Array.isArray(a) ? a[k] : '', n));
  return {
    id: s(o.id, 40),
    t: +o.t || 0,
    mode: o.mode,
    lv: s(o.lv, 10),
    names: two(o.names, 20),
    decks: two(o.decks, 60),
    score: Array.isArray(o.score) && o.score.length === 2 && o.score.every(Number.isFinite) ? o.score : null,
    round: s(o.round, 20),
    res: Object.hasOwn(PLH_RES, o.res) ? o.res : 'play',
    why: s(o.why, 80),
  };
}
function plhLoad() {
  const a = store.get('playhist', []);
  return (Array.isArray(a) ? a : []).map(plhNorm).filter(Boolean);
}
/* いまの試合の値（自分がいつも先。オンライン対戦の子は、親から見て2人目なので入れかえる） */
function plhNow() {
  const x = playInfo();
  if (!x) return null;
  const me = G.online ? G.online.me : 0,
    sw = a => (me && a ? [a[1], a[0]] : a),
    one = G.mode === 'hot' || G.mode === 'duo',
    w = G.over ? G.over.winner : null,
    end = String((G.online && G.online.ended) || '');
  const res = G.over
    ? w === 2 ? 'draw' : one ? (w === 0 ? 'p1' : 'p2') : w === me ? 'win' : 'lose'
    : end ? (end.includes('引き分け') ? 'draw' : 'stop') : 'play';
  return { lv: x.lv, names: sw(x.names), decks: sw(x.decks), score: sw(x.score), round: x.round, res, why: G.over ? x.why : end };
}
/* 対戦を始めた時：まず「途中」として残す。いまの試合の id は、途中から再開しても続きに書けるように、端末に控える */
const plhKey = on => (on ? 'playhist.on' : 'playhist.off');
function plhStart(mode) {
  if (CFG.app === 'admin' || !Object.hasOwn(PLH_MODE, mode)) return;
  const id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  store.set('playhist', [plhNorm({ id, t: Date.now(), mode }), ...plhLoad()].slice(0, PLH_MAX));
  store.set(plhKey(mode === 'online'), id);
  plhTick();
}
/* 値が変わった時だけ書きかえる。一手戻して決着が変わった時も、最後の結果になる
   （試合を作っている途中に呼ばれても前の試合を書きかえないよう、playStart が済んでから動く） */
let plhWait = false,
  plhLast = '';
function plhTick() {
  if (plhWait || CFG.app === 'admin') return;
  plhWait = true;
  queueMicrotask(() => {
    plhWait = false;
    try {
      plhWrite();
    } catch (e) {
      ERRLOG.push('プレイ履歴：' + (e?.message || e)); /* 履歴が残せなくても、対戦は続ける */
    }
  });
}
function plhWrite() {
  if (!G) return;
  const id = store.get(plhKey(!!G.online), ''),
    now = id && plhNow();
  if (!now) return;
  const sig = id + JSON.stringify(now);
  if (sig === plhLast) return;
  const L = plhLoad(),
    r = L.find(x => x.id === id);
  if (!r || r.mode !== G.mode) return;
  Object.assign(r, plhNorm({ ...r, ...now }));
  store.set('playhist', L);
  plhLast = sig;
  plhRender();
}
function plhSorted(L) {
  const o = store.get('playhist.sort', null) || {},
    key = Object.hasOwn(PLH_SORT, o.key) ? o.key : 't',
    dir = o.dir === 1 ? 1 : -1,
    f = PLH_SORT[key][1];
  L.sort((a, b) => {
    const x = f(a),
      y = f(b);
    return (typeof x === 'string' ? x.localeCompare(y, 'ja', { numeric: true }) : x === y ? 0 : x < y ? -1 : 1) * dir || b.t - a.t;
  });
  return { L, key, dir };
}
function plhRow(r) {
  const [mk] = PLH_RES[r.res],
    nm = k => r.names[k] || (k ? '相手' : '自分'),
    won = r.res === 'win' || r.res === 'p1' ? 0 : r.res === 'lose' || r.res === 'p2' ? 1 : -1,
    who = k => `<span class="${won === k ? 'w' : ''}">${esc(nm(k))}</span>`,
    deck = r.decks.filter(Boolean).length === 2 ? r.decks.join(' vs ') : r.decks[0];
  const sub = [new Date(r.t).getFullYear() === new Date().getFullYear() ? fmtDate(r.t) : fmtDate(r.t, 'ymd'), PLH_MODE[r.mode] + (r.lv ? `（${r.lv}）` : ''), r.round].filter(Boolean);
  return `<div class="ri"><span class="wl ${r.res}">${mk}</span><div><div class="vs">${who(0)}<b>${r.score ? `${r.score[0]} − ${r.score[1]}` : '－'}</b>${who(1)}</div><div class="m">${esc(sub.join(' ・ '))}</div>${deck ? `<div class="m">${esc(deck)}</div>` : ''}${r.why ? `<div class="m">${esc(r.why)}</div>` : ''}</div></div>`;
}
function plhRender() {
  const el = $('#plhist');
  if (!el) return;
  const { L, key, dir } = plhSorted(plhLoad()),
    word = key === 't' ? ['古い順', '新しい順'] : key === 'diff' ? ['小さい順', '大きい順'] : ['昇順', '降順'];
  el.innerHTML = `<h3>プレイ履歴</h3>${
    L.length
      ? `<div class="row"><select id="plhkey" aria-label="並べ替え">${Object.entries(PLH_SORT)
          .map(([k, [n]]) => `<option value="${k}"${k === key ? ' selected' : ''}>${esc(n)}で並べ替え</option>`)
          .join('')}</select><button type="button" id="plhdir">${dir > 0 ? '▲ ' + word[0] : '▼ ' + word[1]}</button></div>
<p class="mute m0 fs13">全${L.length}戦 ・ 数字は${esc(PLH_UNIT.label)}</p><div class="rh">${L.slice(0, plhMax).map(plhRow).join('')}</div>${L.length > plhMax ? '<button type="button" class="w100" id="plhmore">もっと見る</button>' : ''}`
      : '<p class="mute m0">対戦すると、ここに自動で残ります。</p>'
  }`;
}
$('#plhist')?.addEventListener('change', e => {
  if (e.target.id !== 'plhkey') return;
  const key = e.target.value;
  /* 日時と差は大きいほうから、ほかは順番どおりから始める */
  store.set('playhist.sort', { key, dir: key === 't' || key === 'diff' ? -1 : 1 });
  plhMax = PLH_PAGE;
  plhRender();
});
$('#plhist')?.addEventListener('click', e => {
  if (e.target.id === 'plhmore') plhMax += 30;
  else if (e.target.id === 'plhdir') {
    const { key, dir } = plhSorted([]);
    store.set('playhist.sort', { key, dir: -dir });
  } else return;
  plhRender();
});
plhRender();
