/* ばぼるーむ — 16j-gaunt.js（ほかのゲームと共用）
 * 対戦の画面の「ソロ・マルチ・履歴」のタブと、ソロの「勝ち抜きバトル」
 * 勝ち抜きバトル：自分のデッキを1つ決めて、CPUと続けて対戦する（回数は GT_NS）。CPUのデッキは、登録してあるデッキからランダムで、
 *   同じデッキは2回使わない（自分と同じデッキは使うことがある）。CPUはいつも最強。負けたらそこで終わり、引き分けは同じ相手ともう一度
 * 試合の中身は「自分 vs CPU」と同じ（G.mode は 'cpu'）。勝ち抜きの状態は G.gt に持つ：{ n 対戦回数, i いま何戦目（0から）, me 自分のデッキ, opp [CPUのデッキ], nm 名前 }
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
const GT_NS = [2, 3, 4, 5];
/* CPUが使えるデッキ。おとるーむは、同じ機士を2人で使えないルールなので、自分の機士をのぞく */
const gtPool = me => (typeof deckCheck === 'function' ? DECKS.filter(d => !deckCheck(d).errs.length) : DECKS.filter(d => d.id !== me)).map(d => d.id);
const gtMax = () => (typeof deckCheck === 'function' ? gtPool().length : DECKS.length - 1);
let gtN = GT_NS.includes(store.get('gaunt.n', 3)) ? store.get('gaunt.n', 3) : 3;
/* 準備の画面（onlineSetup から、描きなおすたびに呼ばれる） */
function gtSetup() {
  ptRender();
  const box = $('#gtbox');
  if (!box) return;
  const on = gtOn(),
    max = gtMax();
  box.hidden = !on;
  if (on) {
    $('#pside1').hidden = true;
    const n = Math.min(gtN, Math.max(2, max)),
      what = typeof deckCheck === 'function' ? 'デッキ' : '機士';
    const h = `<b>対戦回数</b><div class="seg" role="radiogroup" aria-label="対戦回数">${GT_NS.map(k => `<label${k > max ? ' class="off"' : ''}><input type="radio" name="gtn" value="${k}"${k === n ? ' checked' : ''}${k > max ? ' disabled' : ''}>${k}回</label>`).join('')}</div><p class="mute m0 fs13">最強のCPUと続けて対戦します。負けたらそこで終わりです。CPUの${what}は${what === 'デッキ' ? '登録してあるデッキから' : ''}ランダムで、同じ${what}は2回出ません。${max < 5 ? `<br>いま使える${what}が${max}${what === 'デッキ' ? 'つ' : '人'}なので、${max < 2 ? 'まだ遊べません' : `${max}回まで選べます`}。` : ''}</p>`;
    if (box.dataset.h !== h) box.innerHTML = box.dataset.h = h;
  }
  /* とちゅうの勝ち抜きバトル */
  $('#gtres')?.remove();
  const s = gtSaved();
  if (s && ptab === 'solo' && !(s.live && ((G && !G.over) || store.get('game', null))))
    $('#resume').insertAdjacentHTML('beforeend', `<button type="button" id="gtres">勝ち抜きバトルの続き（${s.i + 1}/${s.n}戦目）</button>`);
}
$('#gtbox')?.addEventListener('change', e => {
  if (e.target.name !== 'gtn') return;
  gtN = +e.target.value;
  store.set('gaunt.n', gtN);
});
$('#resume').addEventListener('click', e => {
  if (e.target.id !== 'gtres') return;
  const s = gtSaved();
  if (s && gtPlay(s)) show('game');
});
const gtShuffle = a => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
/* はじめから。うまくいかない理由（文）を返す */
function gtStart(sel, nm, n) {
  const rnd = sel === RANDOM,
    all = typeof deckCheck === 'function' ? gtPool() : DECKS.map(d => d.id),
    me = rnd ? gtShuffle(all)[0] : sel,
    opp = gtShuffle(gtPool(me)).slice(0, n);
  if (!me) return 'デッキを選んでください';
  if (opp.length < n) return `CPUが使えるデッキが足りません（${n}つ必要です）`;
  return gtRun({ n, i: 0, me, opp, nm, sel }, rnd);
}
/* 「試合開始」から */
function gtGo() {
  const n = +document.querySelector('[name=gtn]:checked')?.value || gtN,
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
  if (typeof learnBegin === 'function') learnBegin(); /* ばぼるーむ：人が操作した手を記録する */
  const d = say && DECKS.find(d => d.id === gt.me);
  toast(`勝ち抜きバトル ${gt.i + 1}/${gt.n}戦目${d ? `・あなた：${d.name}` : ''}`);
  return '';
}
function gtPlay(gt) {
  const err = gtRun(gt);
  if (!err) return true;
  gtSig = '';
  store.set('gaunt', null); /* デッキを消した・組みかえたなど */
  toast('続きを始められませんでした：' + err);
  renderSetup();
  return false;
}

/* ========== 勝ち抜きバトル：決着のあと ========== */
/* いまの試合の結果：win（次がある）・all（全部勝った）・lose・draw。決着の前は '' */
function gtRes() {
  if (!G?.gt || !G.over) return '';
  const w = G.over.winner;
  return w === 2 ? 'draw' : w !== 0 ? 'lose' : G.gt.i + 1 < G.gt.n ? 'win' : 'all';
}
/* 決着の表示に足す1行 */
function gtMsg() {
  const r = gtRes();
  if (!r) return '';
  const { i, n } = G.gt;
  return `<span class="gtm">${{ win: `${i + 1}人抜き！ あと${n - i - 1}人`, all: `${n}人抜き達成！`, lose: `勝ち抜きバトル終了・${i}人抜き（全${n}戦）`, draw: '引き分けなので、同じ相手ともう一度' }[r]}</span>`;
}
/* 「もう一度」のボタン（全部のモードで使う） */
const againH = () => (G.online ? '' : `<button class="hot" data-g="again">${{ win: '次の対戦へ', all: 'もう一度挑戦', lose: 'はじめから挑戦', draw: '再戦する' }[gtRes()] || 'もう一度'}</button>`);
/* 「もう一度」を押した時：勝ったら次の相手、引き分けは同じ相手、終わっていたらはじめから */
function gtNext() {
  const r = gtRes(),
    g = G.gt;
  if (!r) return;
  if (r === 'win' || r === 'draw') {
    if (gtPlay(r === 'win' ? { ...g, i: g.i + 1 } : g)) renderGame();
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
    s = r === 'win' ? { ...g, i: g.i + 1 } : r === 'draw' ? g : r ? null : { ...g, live: 1 },
    sig = JSON.stringify(s);
  if (sig === gtSig) return;
  gtSig = sig;
  store.set('gaunt', s);
}
function gtSaved() {
  const s = store.get('gaunt', null);
  return s && GT_NS.includes(s.n) && Array.isArray(s.opp) && s.opp.length === s.n && Number.isInteger(s.i) && s.i >= 0 && s.i < s.n && typeof s.me === 'string' ? { ...s, nm: String(s.nm || '').slice(0, 12) } : null;
}
