/* バボカ!!BREAK 対戦シミュレーター — 07-setup.js
 * 対戦準備：対戦モードの表（MODES）と試合開始
 * ほかのファイルとは、トップレベルの変数・関数で共有しています（index.html に書いた順で読み込みます） */

/* ========== 対戦準備 ========== */
/* 対戦モード：名前・CPUかどうか・画面の見せ方をここにまとめる
   view: 0 → いつもP1を下に表示 / named → 操作する人の名前を表示 / duo → 2人対面 */
const MODES = {
  cpu: { label: ['あなた', 'CPU'], names: ['あなた', 'CPU'], cpu: [false, true], view: 0 },
  hot: { label: ['P1', 'P2'], names: ['P1', 'P2'], cpu: [false, false], named: true },
  duo: {
    label: ['P1', 'P2（向かい側）'],
    names: ['P1', 'P2'],
    cpu: [false, false],
    named: true,
  },
  /* オンライン対戦：自分はいつも下側。相手の手札・デッキは見えない（16c-online.js） */
  online: { label: ['あなた', '相手'], names: ['あなた', '相手'], cpu: [false, false] },
  cvc: { label: ['CPU 1', 'CPU 2'], names: ['CPU 1', 'CPU 2'], cpu: [true, true], view: 0 },
};
/* プレイ履歴（16g-playhist.js）に出す値：取ったセット数と、先攻（第1セットのサーブ権。第2セットからは変わるので、その間だけ渡す） */
const PLH_UNIT = { name: 'セット数', label: '取ったセット数' };
const playInfo = () => ({ names: G.p.map(p => p.name), decks: G.p.map((p, k) => (G.online && k !== G.online.me ? '' : p.deckName)), score: G.p.map(p => p.taken), round: `第${G.setNo}セット`, first: G.setNo === 1 && G.serverSet ? G.server : null, why: G.over?.why });
const modeOf = m => MODES[m] || MODES.cpu;
/* 2人対面で上側（P2）に見せるダイアログは180度回す */
const flipFor = who => isDuo() && who === 1;
const RANDOM = '__random';
/* 手を集める（学習に使う）対戦モード */
const LEARN_MODES = ['cpu', 'hot', 'duo'];
function renderSetup() {
  /* デッキ一覧と同じ並び順（デッキ画面で選んだ並べ方）にする */
  const L = sortedDecks();
  const opts =
    (DECKS.length > 1 ? `<option value="${RANDOM}">ランダム</option>` : '') +
    L.map(
      d =>
        `<option value="${esc(d.id)}">${esc(d.name)}${deckCheck(d).errs.length ? '（未完成）' : ''}</option>`,
    ).join('');
  const a = $('#sd0').value,
    b = $('#sd1').value;
  $('#sd0').innerHTML = opts;
  $('#sd1').innerHTML = opts;
  /* はじめはどちらも「ランダム」（デッキが1つだけならそのデッキ） */
  const def = DECKS.length > 1 ? RANDOM : L[0]?.id || '';
  /* 前に選んでいたデッキ（ランダム）がなくなっていたら、はじめの選び方に戻す */
  const has = v => (v === RANDOM ? DECKS.length > 1 : L.some(d => d.id === v));
  $('#sd0').value = has(a) ? a : def;
  $('#sd1').value = has(b) ? b : def;
  const LB = modeOf(document.querySelector('[name=mode]:checked').value).label;
  $('#sd0l').textContent = LB[0];
  $('#sd1l').textContent = LB[1];
  /* プレイヤー名：空欄なら「P1」「CPU」など、対戦モードのいつもの名前 */
  const M = modeOf(document.querySelector('[name=mode]:checked')?.value);
  const nm = store.get('vbsim.pnames', ['', '']);
  [0, 1].forEach(k => {
    const el = $('#sn' + k);
    el.placeholder = M.names[k];
    if (document.activeElement !== el) el.value = nm[k] || '';
  });
  $('#resume').innerHTML = G && !G.over && !(G.online && G.online.ended) ? '<button data-view="game">対戦中の試合に戻る</button>' : '';
  /* オンライン対戦を選んでいる時は、相手側の欄と「試合開始」を隠して、ルームの欄を出す（16c-online.js） */
  onlineSetup();
}
document.querySelectorAll('[name=mode]').forEach(r => r.addEventListener('change', renderSetup));
/* 選んだ値からデッキを決める。「ランダム」なら登録デッキから1つ
   （練習用のチェックがなければ、構築条件を満たすデッキだけから選ぶ） */
function pickDeck(v, free) {
  if (v !== RANDOM) return DECKS.find(d => d.id === v) || null;
  const pool = free ? DECKS : DECKS.filter(d => !deckCheck(d).errs.length);
  return pool.length ? pool[(Math.random() * pool.length) | 0] : null;
}
/* 試合開始（「もう一度」でも使う。ランダムを選んでいたら、もう一度選び直す） */
/* gt … 勝ち抜きバトルの状態（16j-gaunt.js） */
function startFrom(sel, mode, free, names = [], gt = null) {
  const d0 = pickDeck(sel[0], free),
    d1 = pickDeck(sel[1], free);
  if (!d0 || !d1)
    return sel.includes(RANDOM) && !free
      ? 'ランダムで選べる、構築条件を満たしたデッキがありません'
      : 'デッキを選んでください';
  const bad = [d0, d1].map(d => deckCheck(d)).find(k => k.errs.length);
  if (bad && !free) return '構築条件を満たしていません：' + bad.errs.join('、');
  startGame(d0, d1, mode, names);
  G.from = { sel, free, names };
  if (gt) G.gt = gt;
  if (typeof CPULV === 'object' && CPULV.of(mode, gt)) G.lv = 'n'; // CPUの強さ：普通（16t-cpulv.js）
  playStart(mode);
  /* 自分 vs CPU では、ランダムで選ばれた自分のデッキだけ知らせる（CPUのデッキは秘密） */
  if (mode === 'cpu' && sel[0] === RANDOM) toast(`あなたのデッキ：${d0.name}`);
  return '';
}
$('#sgo').addEventListener('click', () => {
  /* オンライン対戦の途中なら、ルームを抜けてから始める */
  if (Online.active()) Online.leave();
  if (gtOn()) return gtGo();
  const names = [0, 1].map(k => $('#sn' + k).value.trim());
  store.set('vbsim.pnames', names);
  if (document.querySelector('[name=mode]:checked').value === 'cpu') names[1] = ''; // CPUには名前を付けない（名前の場所は、強さのプルダウン。16t-cpulv.js）
  const err = startFrom(
    [$('#sd0').value, $('#sd1').value],
    document.querySelector('[name=mode]:checked').value,
    false,
    names,
  );
  $('#serr').textContent = err;
  if (err) return;
  /* 学習に使う：人が操作した手を記録する（管理者用の「プレイ学習」で見られる） */
  const md = document.querySelector('[name=mode]:checked').value;
  const learn = CFG.app !== 'admin' && LEARN_MODES.includes(md);
  if (learn) learnBegin();
  show('game');
});
