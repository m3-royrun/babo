/* ばぼるーむ — 16i-clock.js（全部のゲームで共用）
 * オンライン対戦の「あなたの番／相手の番」の帯と、「1手戻る」を使った時のお知らせ（undoCut）。見た目は game.css の .tclk・#undocut
 * 時間制限はない（1手の時間も、試合全体の時間も。いらないと言われたので付け直さない） */

/* 操作欄のそばに置く帯 */
const clockHTML = () => (G.online && !G.over && !G.online.ended ? '<div class="tclk" id="tclk" role="status"><span class="tl"></span></div>' : '');
/* 0.25秒ごとに呼ぶ。変わった時だけ書きかえる
   stop：通信が切れている / busy：だれの番でもない（処理中） / mine：自分の番 */
function clockPaint({ stop, busy, mine }) {
  const el = document.getElementById('tclk');
  if (!el || !G || !G.online) return;
  const t = stop ? '通信を待っています' : busy ? '処理中' : mine ? 'あなたの番' : '相手の番',
    tl = el.querySelector('.tl');
  el.classList.toggle('mine', mine);
  if (tl.textContent !== t) tl.textContent = t;
}

/* 続けて戻せる回数（どのゲームも同じ）。次の手を選ぶと、また最初から数える */
const UNDO_MAX = 6;
/* 「〇〇が1手戻った」：オンライン対戦の2人の画面に、帯で大きく出す（盤面が急に変わった理由なので、「演出なし」でも出す） */
function undoCut(who) {
  if (view !== 'game') return toast(`${who}が1手戻った`);
  document.getElementById('undocut')?.remove();
  const el = document.createElement('div');
  el.id = 'undocut';
  el.setAttribute('role', 'status');
  el.innerHTML = `<div><i aria-hidden="true">↶</i><p><span>${esc(who)}が</span><b>1手戻った</b></p></div>`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1700);
}
