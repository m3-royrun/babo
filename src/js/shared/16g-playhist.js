/* バボカ — 16g-playhist.js（ほかのゲームと共用）
 * プレイ履歴：このアプリで遊んだ対戦を、自動でこの端末に残して対戦の画面の「履歴」のタブに出す。
 * 対戦記録タブ（06-records.js。対面のイベントなどを自分で登録するもの）とは別のもの。サーバーには送らない。
 * 16f-playlog.js の playStart（始めた時）と playTick（画面を描くたび）から呼ばれる。
 * ゲームごとの値は playInfo() と PLH_UNIT（バボカは 07-setup.js、ほかは各ゲームの play.js）から受け取る */

const PLH_MAX = 300, /* 残す数（古いものから消える） */
  PLH_PAGE = 20;
/* 結果：[印, 並べ替えの順]。1台で2人分を動かす対戦（hot・duo）は、どちらが勝ったか */
const PLH_RES = { win: ['勝', 0], p1: ['P1', 1], p2: ['P2', 2], draw: ['分', 3], lose: ['負', 4], stop: ['中断', 5], quit: ['中止', 5], play: ['途中', 6] };
const PLH_SORT = {
  t: ['日時', r => r.t],
  mode: ['対戦モード', r => Object.keys(MODE_NAME).indexOf(r.mode)],
  opp: ['対戦相手', r => r.names[1]],
  res: ['結果', r => PLH_RES[r.res][1]],
  diff: [PLH_UNIT.name + 'の差', r => (r.score ? (r.score[0] - r.score[1]) * (PLH_UNIT.low ? -1 : 1) : -Infinity)],
};
/* 絞り込み：[項目名, 記録から取り出す値（'' は「わからない」ので選択肢に出さない）, 選択肢の見せ方] */
const PLH_RESN = { win: '勝ち', lose: '負け', p1: 'P1の勝ち', p2: 'P2の勝ち', draw: '引き分け', stop: '中断', quit: '中止', play: '途中' };
const PLH_FLT = {
  deck: ['自分のデッキ', r => r.decks[0]],
  odeck: ['相手のデッキ', r => r.decks[1]],
  opp: ['対戦相手', r => r.names[1]],
  res: ['勝敗', r => r.res, v => PLH_RESN[v]],
  first: ['先攻/後攻', r => (r.first == null ? '' : r.first ? '先攻' : '後攻')],
  mode: ['対戦モード', r => r.mode, v => MODE_NAME[v]],
};
const plhF = {}; /* いま選んでいる絞り込み（アプリを閉じると元に戻る） */
/* 「CPUを除く」：CPUとの対戦（勝ち抜きバトルも）を出さない。この端末に覚える */
let plhNoCpu = store.get('playhist.nocpu', false) === true;
const plhCpu = r => ['cpu', 'gaunt', 'cvc'].includes(r.mode),
  plhOn = skip => plhNoCpu || Object.keys(plhF).some(k => k !== skip); /* なにか絞り込んでいるか */
let plhMax = PLH_PAGE,
  plhOpen = false;

function plhNorm(o) {
  if (!o || typeof o !== 'object' || !o.id || !Object.hasOwn(MODE_NAME, o.mode)) return null;
  const s = (v, n) => String(v ?? '').slice(0, n),
    two = (a, n) => [0, 1].map(k => s(Array.isArray(a) ? a[k] : '', n));
  return {
    id: s(o.id, 40),
    t: +o.t || 0,
    mode: o.mode,
    lv: s(o.lv, 10),
    gt: s(o.gt, 10), /* 勝ち抜きバトルの何戦目か（例 2/3・エンドレス4） */
    names: two(o.names, 20),
    decks: two(o.decks, 60),
    score: Array.isArray(o.score) && o.score.length === 2 && o.score.every(Number.isFinite) ? o.score : null,
    round: s(o.round, 20),
    first: typeof o.first === 'boolean' ? o.first : null, /* 自分が先攻か（わからない時は null） */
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
  const res = G.quit ? 'quit' : G.over
    ? w === 2 ? 'draw' : one ? (w === 0 ? 'p1' : 'p2') : w === me ? 'win' : 'lose'
    : end ? (end.includes('引き分け') ? 'draw' : end.includes('対戦を終了') ? 'quit' : 'stop') : 'play';
  return { lv: x.lv, gt: G.gt ? (G.gt.n ? `${G.gt.i + 1}/${G.gt.n}` : `エンドレス${G.gt.i + 1}`) : '', names: sw(x.names), decks: sw(x.decks), score: sw(x.score), round: x.round, first: x.first === 0 || x.first === 1 ? x.first === me : null, res, why: G.quit ? '' : G.over ? x.why : end };
}
/* 対戦を始めた時：まず「途中」として残す。いまの試合の id は、途中から再開しても続きに書けるように、端末に控える */
const plhKey = on => (on ? 'playhist.on' : 'playhist.off');
function plhStart(mode) {
  if (CFG.app === 'admin' || !Object.hasOwn(MODE_NAME, mode)) return;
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
/* 対戦メニューの「対戦終了」：勝ち負けをつけずに、試合をやめる（投了は負け、対戦終了は中止）。確かめてから、履歴に「中止」と残して、end（ゲームごとの片づけ）を呼ぶ
   勝ち抜きバトルは負けにならず、いまの相手から続けられる。オンライン対戦は、相手の対戦も終わる */
const matchOn = () => !!G && !G.over && !G.online?.ended && !G.tut;
function quitDlg(end) {
  const more = G.online ? '相手の対戦も終わります。' : G.gt ? '勝ち抜きバトルは、いまの相手との対戦をはじめからやり直せます。' : 'この試合の続きはできなくなります。';
  stopDlg(`対戦を終了しますか？　勝ち負けはつかず、中止になります。${more}`, () => {
    end();
    show('play');
    toast('対戦を終了しました（勝ち負けなし）');
  });
}
/* 対戦メニューの「最初から」：いまの試合を中止にして、同じデッキ・同じ設定で、はじめからやり直す（カードはまぜ直す。オンライン対戦とチュートリアルでは出さない）。start … ゲームごとの始め方 */
const redoH = () => (matchOn() && !G.online ? '<button type="button" id="gredo">最初から</button>' : '');
function redoDlg(start) {
  stopDlg('この対戦を最初からやり直しますか？　デッキと設定は同じで、カードはまぜ直します。いまの試合には戻れません。', () => {
    start();
    show('game');
    toast('最初から始めました');
  });
}
function stopDlg(msg, then) {
  if (typeof SIM !== 'undefined' && SIM) return void setTimeout(() => stopDlg(msg, then), 30); /* CPUが先読みしている間は、確かめる画面を出せない */
  const g = G;
  const go = () => {
    /* CPUが先読みしている間は、G が先読み用の写しになっているので、終わるのを待つ */
    if (typeof SIM !== 'undefined' && SIM) return void setTimeout(go, 30);
    if (G !== g || !matchOn()) return;
    G.quit = true;
    try {
      if (CFG.app !== 'admin') plhWrite();
    } catch (e) {
      ERRLOG.push('プレイ履歴：' + (e?.message || e));
    }
    then();
  };
  confirmDlg(msg, go);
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
  if (!r || r.mode !== (G.gt ? 'gaunt' : G.mode)) return;
  Object.assign(r, plhNorm({ ...r, ...now, first: now.first ?? r.first }));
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
  const date = new Date(r.t).getFullYear() === new Date().getFullYear() ? fmtDate(r.t) : fmtDate(r.t, 'ymd'),
    mode = { online: 'オンライン', gaunt: '勝ち抜き' + (r.gt || ''), duo: '1台で' }[r.mode] || '', /* 名前（CPU・P1）でわかるものは出さない */
    sub = [r.first == null ? '' : (r.mode === 'hot' || r.mode === 'duo' ? 'P1が' : '') + (r.first ? '先攻' : '後攻'), r.round].filter(Boolean).join('・');
  /* 1件は2行だけ（たくさん見えるように）。入りきらない文字は「…」にして、押すと全部出す */
  return `<div class="ri" data-ri="${esc(r.id)}" role="button" tabindex="0"><span class="wl ${r.res}">${mk}</span><div class="r1"><span class="vs">${who(0)}<b>${r.score ? `${r.score[0]}−${r.score[1]}` : '－'}</b>${who(1)}</span><i>${esc(mode)} ${esc(date)}</i></div><div class="r2"><span>${esc(deck || '')}</span><i>${esc(sub)}</i></div><button type="button" class="ng" data-plhdel="${esc(r.id)}" aria-label="削除">✕</button></div>`;
}
/* 1件を押した時：略さずに出す */
function plhInfo(r) {
  const rows = [['結果', PLH_RESN[r.res]], ['対戦', `${r.names[0] || '自分'} ${r.score ? r.score.join('−') : 'vs'} ${r.names[1] || '相手'}`], ['日時', `${new Date(r.t).getFullYear()}/${fmtDate(r.t)}`], ['モード', MODE_NAME[r.mode] + (r.gt ? ` ${r.gt}戦目` : '') + (r.lv ? `（${r.lv}）` : '')], ['先攻/後攻', r.first == null ? '' : (r.mode === 'hot' || r.mode === 'duo' ? 'P1が' : '') + (r.first ? '先攻' : '後攻')], ['長さ', r.round], [r.mode === 'hot' || r.mode === 'duo' ? 'P1のデッキ' : '自分のデッキ', r.decks[0]], [r.mode === 'hot' || r.mode === 'duo' ? 'P2のデッキ' : '相手のデッキ', r.decks[1]]];
  openDlg(`<h3>プレイ履歴</h3>${riInfo(rows)}<button value="x" class="pri">閉じる</button>`);
}
const plhPick = (L, skip) => L.filter(r => !(plhNoCpu && plhCpu(r)) && Object.entries(plhF).every(([k, v]) => !v || k === skip || PLH_FLT[k][1](r) === v));
/* 勝率：勝ち ÷（勝ち＋負け）。引き分け・中断・途中は数えない。1台で2人分を動かす対戦は自分の勝ち負けがないので、P1の勝率として分ける
   絞り込んでいる時は、全体の勝率も並べる（「勝敗」での絞り込みは、勝率には効かせない） */
function plhRateHTML(all) {
  const sum = (L, a, b) => { const x = L.filter(r => r.res === a).length, y = L.filter(r => r.res === b).length; return { x, y, n: x + y, p: x + y ? Math.round((x / (x + y)) * 100) + '%' : '－' }; },
    on = plhOn('res'),
    L = plhPick(all, 'res'),
    me = sum(L, 'win', 'lose'),
    p1 = sum(L, 'p1', 'p2'),
    tot = sum(all, 'win', 'lose'),
    tile = (name, v, sub) => `<div><i>${name}</i><b>${v}</b><i>${sub}</i></div>`,
    T = [];
  if (me.n || !p1.n) T.push(tile(on ? 'この条件の勝率' : '勝率', me.p, `${me.x}勝${me.y}敗`));
  if (on && tot.n) T.push(tile('全体の勝率', tot.p, `${tot.x}勝${tot.y}敗`));
  if (p1.n) T.push(tile(on ? 'この条件のP1の勝率' : 'P1の勝率', p1.p, `1台で2人分・P1が${p1.x}勝${p1.y}敗`));
  return `<div class="tiles plhr">${T.join('')}</div>`;
}
function plhFltHTML(all) {
  const box = Object.entries(PLH_FLT).map(([k, [name, f, lab]]) => {
    const vs = [...new Set(all.map(f))].filter(Boolean).sort((a, b) => (k === 'res' ? PLH_RES[a][1] - PLH_RES[b][1] : a.localeCompare(b, 'ja', { numeric: true })));
    if (!vs.includes(plhF[k])) delete plhF[k]; /* 削除してなくなった値は、選ばれていないことにする */
    return `<label>${esc(name)}<select data-plhf="${k}"><option value="">すべて</option>${vs.map(v => `<option value="${esc(v)}"${v === plhF[k] ? ' selected' : ''}>${esc(lab ? lab(v) : v)}</option>`).join('')}</select></label>`;
  });
  const n = Object.keys(plhF).length;
  return `<details class="flt"${plhOpen ? ' open' : ''}><summary>絞り込み${n ? `（${n}つ選択中）` : ''}</summary><div>${box.join('')}</div>${n ? '<button type="button" class="w100" id="plhclr">絞り込みをやめる</button>' : ''}</details>`;
}
function plhRender() {
  const el = $('#plhist');
  if (!el) return;
  const all = plhLoad();
  if (!all.length) {
    for (const k of Object.keys(plhF)) delete plhF[k];
    el.innerHTML = '<h3>プレイ履歴</h3><p class="mute m0">対戦すると、ここに自動で残ります。</p>';
    return;
  }
  const flt = plhFltHTML(all),
    on = plhOn(),
    { L, key, dir } = plhSorted(plhPick(all)),
    word = key === 't' ? ['古い順', '新しい順'] : key === 'diff' ? ['小さい順', '大きい順'] : ['昇順', '降順'];
  el.innerHTML = `<h3>プレイ履歴</h3><div class="row"><select id="plhkey" aria-label="並べ替え">${Object.entries(PLH_SORT)
    .map(([k, [n]]) => `<option value="${k}"${k === key ? ' selected' : ''}>${esc(n)}で並べ替え</option>`)
    .join('')}</select><button type="button" id="plhdir">${dir > 0 ? '▲ ' + word[0] : '▼ ' + word[1]}</button></div><label class="plhck"><input type="checkbox" id="plhnocpu"${plhNoCpu ? ' checked' : ''}>CPUを除く</label>${flt}${plhRateHTML(all)}
<p class="mute m0 fs13">${on ? `全${all.length}戦中 ${L.length}戦` : `全${all.length}戦`} ・ 数字は${esc(PLH_UNIT.label)}</p>${
    L.length
      ? `<button type="button" class="ng" id="plhall">${on ? `絞り込んだ${L.length}戦をまとめて削除` : 'すべて削除'}</button><div class="rh" id="plhrows"></div>`
      : '<p class="m0">条件に合う対戦がありません。</p>'
  }`;
  if (L.length) endless($('#plhrows'), L, plhMax, 30, plhRow, n => (plhMax = n));
}
/* 削除：確かめている間に増えた対戦を消さないよう、決めておいた id だけを消す */
function plhDelete(ids) {
  const S = new Set(ids);
  store.set('playhist', plhLoad().filter(r => !S.has(r.id)));
  plhRender();
  toast('プレイ履歴を削除しました');
}
$('#plhist')?.addEventListener('toggle', e => { if (e.target.matches('.flt')) plhOpen = e.target.open; }, true);
$('#plhist')?.addEventListener('change', e => {
  const k = e.target.dataset.plhf;
  if (k) {
    if (e.target.value) plhF[k] = e.target.value;
    else delete plhF[k];
    plhMax = PLH_PAGE;
    return plhRender();
  }
  if (e.target.id === 'plhnocpu') {
    plhNoCpu = e.target.checked;
    store.set('playhist.nocpu', plhNoCpu);
    plhMax = PLH_PAGE;
    return plhRender();
  }
  if (e.target.id !== 'plhkey') return;
  const key = e.target.value;
  /* 日時と差は大きいほうから、ほかは順番どおりから始める */
  store.set('playhist.sort', { key, dir: key === 't' || key === 'diff' ? -1 : 1 });
  plhMax = PLH_PAGE;
  plhRender();
});
$('#plhist')?.addEventListener('click', e => {
  const del = e.target.closest('[data-plhdel]');
  if (del) {
    const r = plhLoad().find(x => x.id === del.dataset.plhdel);
    if (r) confirmDlg(`${fmtDate(r.t)} の「${r.names[0] || '自分'} vs ${r.names[1] || '相手'}」をプレイ履歴から削除しますか？（元に戻せません）`, () => plhDelete([r.id]));
    return;
  }
  const ri = e.target.closest('[data-ri]');
  if (ri) {
    const r = plhLoad().find(x => x.id === ri.dataset.ri);
    return void (r && plhInfo(r));
  }
  if (e.target.id === 'plhall') {
    const ids = plhPick(plhLoad()).map(r => r.id);
    return confirmDlg(`${plhOn() ? '絞り込んだ' : 'プレイ履歴を全部、'}${ids.length}戦を削除しますか？（元に戻せません）`, () => plhDelete(ids));
  }
  if (e.target.id === 'plhclr') {
    for (const k of Object.keys(plhF)) delete plhF[k];
    plhMax = PLH_PAGE;
  } else if (e.target.id === 'plhdir') {
    const { key, dir } = plhSorted([]);
    store.set('playhist.sort', { key, dir: -dir });
  } else return;
  plhRender();
});
plhRender();
