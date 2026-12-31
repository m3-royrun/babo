/* 4つのカードゲームで共用 — 07b-setup-common.js：対戦の準備の画面の同じ部分（対戦モードの表 MODES と試合の始め方は、ばぼは 07-setup.js、ほかは card/c-play.js・d-play.js・auto/js/play.js） */
const RANDOM = '__random',
  modeNow = () => document.querySelector('[name=mode]:checked')?.value || 'cpu';
/* 自分の名前（名前の欄が空の時） */
const myName0 = () => (ME?.display_name || ME?.login_id || 'あなた').slice(0, 12);
document.querySelectorAll('[name=mode]').forEach(r => r.addEventListener('change', () => renderSetup()));
/* 2人分のデッキの欄。並び順はデッキ画面と同じ。選んでいたデッキ → last（前に使ったデッキ） → ランダム（1つだけならそのデッキ）の順で選ぶ */
function drawDecks(last = []) {
  const L = sortedDecks(),
    any = DECKS.length > 1,
    opts = (any ? `<option value="${RANDOM}">ランダム</option>` : '') + L.map(d => `<option value="${esc(d.id)}">${esc(d.name)}${deckCheck(d).errs.length ? '（未完成）' : ''}</option>`).join('');
  [0, 1].forEach(k => {
    const e = $('#sd' + k),
      v = e.value || last[k];
    e.innerHTML = opts;
    e.value = L.some(d => d.id === v) || (v === RANDOM && any) ? v : any ? RANDOM : L[0]?.id || '';
  });
}
/* 選んだ値からデッキを決める。「ランダム」なら、構築条件を満たすデッキから1つ（free … 満たさないものも入れる） */
function pickDeck(v, free) {
  if (v !== RANDOM) return DECKS.find(d => d.id === v) || null;
  const pool = free ? DECKS : DECKS.filter(d => !deckCheck(d).errs.length);
  return pool.length ? pool[(Math.random() * pool.length) | 0] : null;
}
/* 名前の欄（k 0・1）。ph … 空の時に使う名前 */
function drawName(k, ph) {
  const n = $('#sn' + k);
  n.placeholder = ph;
  if (document.activeElement !== n) n.value = store.get('vbsim.pnames', ['', ''])[k] || '';
}
/* 途中の試合に戻るボタン。saved … 閉じる前の試合が端末に残っているか */
const drawResume = saved =>
  ($('#resume').innerHTML = G && !G.over && !G.online?.ended ? '<button data-view="game">対戦中の試合に戻る</button>' : saved ? '<button id="regame">途中の試合を再開</button>' : '');
