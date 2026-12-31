/* バボカ — 16j-gaunt.js（ほかのゲームと共用）
 * 対戦の画面の「ソロ・マルチ・履歴」のタブと、ソロの「勝ち抜きバトル」
 * 勝ち抜きバトル：自分のデッキを1つ決めて、CPUと続けて対戦する（回数は GT_NS）。CPUのデッキは、登録してあるデッキからランダムで、
 *   使えるデッキが対戦回数より少ない時だけ、同じデッキをくり返し使う（自分と同じデッキは使うことがある）。
 *  CPUはいつも最強。負けたらそこで終わり、引き分けは同じ相手ともう一度。「エンドレス」（n が 0）は、負けるまでずっと続く
 * 1戦おわるごとに「休憩する」でやめられて、対戦の画面の「続きから遊ぶ」で次の相手から続けられる
 * 過去の成績（直近 GT_LOG_N 回）は、この端末にだけ残す（gaunt.log）
 * 試合の中身は「自分 vs CPU」と同じ（G.mode は 'cpu'）。勝ち抜きの状態は G.gt に持つ：{ id, n 対戦回数（0はエンドレス）, i いま何戦目（0から）, me 自分のデッキ, opp [CPUのデッキ], nm 名前 }
 * ゲームごとの部分は、各ゲームの startFrom(選んだデッキ, モード, …, gt) だけ */

/* ========== タブ ========== */
const PT_MODES = { solo: ['cpu', 'hot', 'gaunt'], multi: ['duo', 'online'] };
let ptab = 'solo'; /* いま開いているタブ */
const ptLast = { solo: 'cpu', multi: 'duo' }; /* タブごとに、最後に選んでいたモード */
const modeEl = v => document.querySelector(`[name=mode][value=${v}]`);
const gtOn = () => !!modeEl('gaunt')?.checked;
function ptRender() {
  if (!$('#ptabs')) return;
  const m = document.querySelector('[name=mode]:checked')?.value,
    t = PT_MODES.multi.includes(m) ? 'multi' : 'solo';
  ptLast[t] = m;
  if (ptab !== 'hist') ptab = t; /* とちゅうのオンライン対戦に戻った時など、モードのほうが先に変わることがある */
  document.querySelectorAll('#ptabs [data-pt]').forEach(b => {
    b.classList.toggle('on', b.dataset.pt === ptab);
    b.setAttribute('aria-selected', b.dataset.pt === ptab);
  });
  $('#msolo').hidden = ptab !== 'solo';
  $('#mmulti').hidden = ptab !== 'multi';
  $('#psetup').hidden = ptab === 'hist';
  $('#plhist').hidden = ptab !== 'hist';
}
$('#ptabs')?.addEventListener('click', e => {
  const t = e.target.closest('[data-pt]')?.dataset.pt;
  if (!t || t === ptab) return;
  if (t !== 'hist') {
    const now = document.querySelector('[name=mode]:checked');
    if (!PT_MODES[t].includes(now?.value)) {
      /* ルームに入っている間は、ほかのモードを選べない（16b-deck-lock.js） */
      if (now?.disabled) return toast('オンライン対戦のルームを閉じてから選んでください');
      modeEl(ptLast[t]).checked = true;
    }
  }
  ptab = t;
  $('#serr').textContent = '';
  renderSetup();
});

/* ========== 勝ち抜きバトル：準備 ========== */
const GT_NS = [2, 3, 4, 5, 0], /* 0 … エンドレス */
  GT_LOG_N = 10;
const gtNo = g => (g.n ? `${g.i + 1}/${g.n}戦目` : `${g.i + 1}戦目`),
  gtAll = n => (n ? `全${n}戦` : 'エンドレス');
/* CPUが使えるデッキ。オートリカは、同じ機士を2人で使えないルールなので、自分の機士をのぞく */
const gtPool = me => (typeof deckCheck === 'function' ? DECKS.filter(d => !deckCheck(d).errs.length) : DECKS.filter(d => d.id !== me)).map(d => d.id);
let gtN = GT_NS.includes(store.get('gaunt.n', 3)) ? store.get('gaunt.n', 3) : 3;
/* 準備の画面（onlineSetup から、描きなおすたびに呼ばれる） */
function gtSetup() {
  ptRender();
  const box = $('#gtbox');
  CPULV.show(); // 「CPUの強さ」（16t-cpulv.js）は、勝ち抜きバトルでは出さない
  if (!box) return;
  const on = gtOn();
  box.hidden = !on;
  if (on) {
    $('#pside1').hidden = true;
    const h = `<b>対戦回数</b><div class="seg" role="radiogroup" aria-label="対戦回数">${GT_NS.map(k => `<label><input type="radio" name="gtn" value="${k}"${k === gtN ? ' checked' : ''}>${k ? k + '回' : 'エンドレス'}</label>`).join('')}</div><p class="mute m0 fs13">負けるまでCPUと連続で対戦${gtN ? `（最大${gtN}回）` : ''}。CPUの${typeof deckCheck === 'function' ? 'デッキ' : '機士'}は毎回ランダム。</p>`;
    if (box.dataset.h !== h) box.innerHTML = box.dataset.h = h;
  }
  /* とちゅうの勝ち抜きバトル（休憩中） */
  const s = ptab === 'solo' && gtRest(),
    go = $('#sgo');
  let hold = $('#gthold'); /* ボタンの入れ物。描きなおしのたびにボタンを作り直すと、押している間に消えて、押したことにならないので、変わった時だけ書きかえる */
  if (!hold) {
    go.insertAdjacentHTML('beforebegin', '<div id="gthold"></div>');
    hold = $('#gthold');
  }
  const h = s ? `<button type="button" id="gtres"${on ? ' class="hot"' : ''}>続きから遊ぶ<small>勝ち抜きバトル ${gtNo(s)}${s.i ? `・いま${s.i}人抜き` : ''}</small></button>` : '';
  if (hold.dataset.h !== h) hold.innerHTML = hold.dataset.h = h;
  hold.hidden = !h;
  const spot = on ? go : $('#resume');
  if (hold.nextElementSibling !== spot) spot.before(hold);
  go.textContent = on && s ? 'はじめから試合開始' : '試合開始';
  go.classList.toggle('hot', !(on && s));
  gtLogRender(on);
}
$('#gtbox')?.addEventListener('change', e => {
  if (e.target.name !== 'gtn') return;
  gtN = +e.target.value;
  store.set('gaunt.n', gtN);
  gtSetup();
});
document.addEventListener('click', e => {
  if (!e.target.closest('#gtres')) return;
  const s = gtSaved();
  try {
    if (s && gtPlay(s)) show('game');
  } catch (x) {
    ERRLOG.push('勝ち抜きの続き：' + (x?.message || x));
    gtStop(x?.message || String(x));
  }
});
/* 休憩中（いま続きから遊べる）の勝ち抜きバトル。試合の途中のものは「対戦中の試合に戻る」のほうで出る */
const gtRest = () => {
  const s = gtSaved();
  return s && !(s.live && ((G && !G.over) || store.get('game', null))) ? s : null;
};
/* CPUのデッキを n 回分。ひとまわりするまで同じものは使わず、足りない時だけくり返す（続けて同じにはしない）。last … その前に使ったデッキ */
function gtDraw(pool, n, last) {
  const out = [];
  while (pool.length && out.length < n) {
    const L = shuffle(pool.slice());
    if (L.length > 1 && L[0] === (out.at(-1) ?? last)) L.push(L.shift());
    out.push(...L);
  }
  return out.slice(0, n);
}
/* はじめから。うまくいかない理由（文）を返す */
function gtStart(sel, nm, n) {
  const rnd = sel === RANDOM,
    all = typeof deckCheck === 'function' ? gtPool() : DECKS.map(d => d.id),
    me = rnd ? shuffle(all)[0] : sel,
    opp = gtDraw(gtPool(me), n || 1); /* エンドレスは、1人ずつ足していく（gtAdv） */
  if (!me || !opp.length) return '構築条件を満たしたデッキがありません';
  return gtRun({ id: 'g' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), n, i: 0, me, opp, nm, sel }, rnd);
}
/* 次の相手へ進める。エンドレスは、ここで次の相手を足す */
function gtAdv(g) {
  const i = g.i + 1;
  return { ...g, i, opp: g.n || g.opp[i] ? g.opp : [...g.opp, ...gtDraw(gtPool(g.me), 1, g.opp.at(-1))] };
}
/* 「試合開始」から */
function gtGo(sure) {
  const s = gtRest();
  if (s && !sure) return confirmDlg(`休憩中の勝ち抜きバトル（${gtNo(s)}）があります。はじめから始めると、その続きは遊べなくなります。はじめから始めますか？`, () => gtGo(true));
  const n = gtN,
    nm = $('#sn0').value.replace(/[<>"`]/g, '').trim(),
    P = store.get('vbsim.pnames', ['', '']);
  store.set('vbsim.pnames', [nm, P[1] || '']);
  const err = gtStart($('#sd0').value, nm, n);
  $('#serr').textContent = err;
  if (!err) show('game');
}
/* gt の、いまの番の試合を始める */
function gtRun(gt, say) {
  const err = typeof modeOf === 'function' ? startFrom([gt.me, gt.opp[gt.i]], 'cpu', false, [gt.nm, ''], gt) : startFrom([gt.me, gt.opp[gt.i]], 'cpu', [gt.nm, ''], gt);
  if (err) return err;
  if (typeof learnBegin === 'function') learnBegin(); /* バボカ：人が操作した手を記録する */
  const d = say && DECKS.find(d => d.id === gt.me);
  toast(`勝ち抜きバトル ${gtNo(gt)}${d ? `・あなた：${d.name}` : ''}`);
  return '';
}
function gtPlay(gt) {
  const pool = gtPool(gt.me),
    opp = gt.opp.slice();
  /* 相手のデッキが消えた・組みかえで使えなくなった時は、ほかのデッキに代える */
  if (!pool.includes(opp[gt.i]) && pool.length) {
    opp[gt.i] = gtDraw(pool, 1, opp[gt.i - 1])[0];
    gt = { ...gt, opp };
  }
  const err = gtRun(gt);
  if (!err) return true;
  gtStop(err);
  return false;
}
/* 続きを始められなかった。記録は消さずに残し、わけを出す（デッキを直せば、また続けられる） */
function gtStop(why) {
  show('play');
  $('#serr').textContent = `続きを始められませんでした。記録は残っています（${why}）`;
  toast('続きを始められませんでした：' + why);
}

/* ========== 勝ち抜きバトル：決着のあと ========== */
/* いまの試合の結果：win（次がある）・all（全部勝った）・lose・draw。決着の前は '' */
function gtRes() {
  if (!G?.gt || !G.over) return '';
  const w = G.over.winner;
  return w === 2 ? 'draw' : w !== 0 ? 'lose' : !G.gt.n || G.gt.i + 1 < G.gt.n ? 'win' : 'all';
}
/* 決着の表示に足す1行 */
function gtMsg() {
  const r = gtRes();
  if (!r) return '';
  const { i, n } = G.gt;
  return `<span class="gtm">${{ win: `${i + 1}人抜き！${n ? ` あと${n - i - 1}人` : ''}`, all: `${n}人抜き達成！`, lose: `勝ち抜きバトル終了・${i}人抜き（${gtAll(n)}）`, draw: '引き分けなので、同じ相手ともう一度' }[r]}</span>`;
}
/* 「もう一度」のボタン（全部のモードで使う） */
const againH = () => (G.online ? onAgainH() : `<button class="hot" data-g="again">${{ win: '次の対戦へ', all: 'もう一度挑戦', lose: 'はじめから挑戦', draw: '再戦する' }[gtRes()] || 'もう一度'}</button>`);
/* 決着の画面の「ホームへ戻る」。勝ち抜きの途中なら、続きが残るので「休憩する」 */
const exitN = () => (['win', 'draw'].includes(gtRes()) ? '休憩する' : 'ホームへ戻る');
/* 「もう一度」を押した時：勝ったら次の相手、引き分けは同じ相手、終わっていたらはじめから */
function gtNext() {
  const r = gtRes(),
    g = G.gt;
  if (!r) return;
  if (r === 'win' || r === 'draw') {
    if (gtPlay(r === 'win' ? gtNextOf(g) : g)) renderGame();
    else show('play');
    return;
  }
  const err = gtStart(g.sel, g.nm, g.n);
  if (err) {
    show('play');
    return toast(err);
  }
  renderGame();
}
/* とちゅうでアプリを閉じても続きから遊べるように、次に戦う相手をこの端末に控える（16f-playlog.js の playTick から。live … 試合の途中） */
let gtSig = '';
function gtTick() {
  if (!G?.gt) return;
  const r = gtRes(),
    g = G.gt,
    s = r === 'win' ? gtNextOf(g) : r === 'draw' ? g : r ? null : { ...g, live: 1 },
    sig = JSON.stringify(s);
  if (sig === gtSig) return;
  gtSig = sig;
  store.set('gaunt', s);
  gtLogPut(g, r);
}
/* 次の番の形。続きの控えと「次の対戦へ」で相手が変わらないように、いちど決めたら同じものを返す */
let gtNx = null;
function gtNextOf(g) {
  if (gtNx?.of !== g) gtNx = { of: g, v: gtAdv(g) };
  return gtNx.v;
}
function gtSaved() {
  const s = store.get('gaunt', null);
  return s && GT_NS.includes(s.n) && Array.isArray(s.opp) && Number.isInteger(s.i) && s.i >= 0 && (s.n ? s.opp.length === s.n && s.i < s.n : typeof s.opp[s.i] === 'string') && typeof s.me === 'string' ? { ...s, nm: String(s.nm || '').slice(0, 12) } : null;
}

/* ========== 過去の成績 ==========
 * 1回の挑戦で1行：{ id, t 始めた時刻, n 対戦回数, w 勝った数, d 自分のデッキの名前, e おわり方（lose・all・''＝とちゅう） } */
const gtLog = () => {
  const L = store.get('gaunt.log', []);
  return (Array.isArray(L) ? L : []).filter(x => x && typeof x.id === 'string' && Number.isInteger(x.w) && x.w >= 0 && GT_NS.includes(x.n)).slice(0, GT_LOG_N);
};
/* いまの挑戦を書く（r … gtRes()）。1手戻して決着が変わった時は、書き直す */
function gtLogPut(g, r) {
  if (!g.id) return;
  const L = gtLog(),
    old = L.find(x => x.id === g.id),
    w = g.i + (r === 'win' || r === 'all' ? 1 : 0),
    e = r === 'all' || r === 'lose' ? r : '',
    rest = L.filter(x => x !== old);
  if (!old && !w && !e) return; /* まだ1戦も終わっていない */
  const x = { id: g.id, t: old?.t || Date.now(), n: g.n, w, d: String(DECKS.find(d => d.id === g.me)?.name || old?.d || '').slice(0, 60), e };
  store.set('gaunt.log', (w || e ? [x, ...rest] : rest).sort((a, b) => b.t - a.t).slice(0, GT_LOG_N));
}
/* 「試合開始」の下に出す（勝ち抜きバトルを選んでいる時だけ） */
function gtLogRender(on) {
  let el = $('#gtlog');
  if (!el) {
    $('#resume').insertAdjacentHTML('afterend', '<div id="gtlog" class="gtlog"></div>');
    el = $('#gtlog');
  }
  el.hidden = !on;
  if (!on) return;
  const L = gtLog();
  el.innerHTML = `<h3>過去の成績<small>直近${GT_LOG_N}回</small></h3>${
    L.length
      ? `<ol>${L.map(x => `<li class="${x.e}"><b>${x.w}<small>勝</small></b><div><span>${x.e === 'all' ? '全勝！' : x.e ? '終了' : 'とちゅう'}・${gtAll(x.n)}</span><span class="mute">${fmtDate(x.t)}${x.d ? `・${esc(x.d)}` : ''}</span></div></li>`).join('')}</ol>`
      : '<p class="mute m0">まだありません。1戦おわると、ここに残ります。</p>'
  }`;
}
