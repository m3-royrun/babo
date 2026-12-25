/* ばぼるーむ — 16i-clock.js（全部のゲームで共用）
 * オンライン対戦の残り時間の表示：「あなたの番」と残り秒数を大きく、残り10秒で点滅、残り5秒からは画面の真ん中にも数字を出す。
 * オンライン対戦で「1手戻る」を使った時のお知らせ（undoCut）もここ。
 * 時間を数えるのは各ゲームのオンライン対戦のファイル。ここは描くだけ（見た目は game.css の .tclk・#tbig） */

/* 1手の時間（全部のゲームで同じ。ここを変えれば全部変わる） */
const ON_TURN_MS = 60 * 1000;
/* 操作欄のそばに置く時計 */
const clockHTML = () =>
  G.online && !G.over && !G.online.ended
    ? '<div class="tclk" id="tclk" role="timer"><span class="tl"></span><span class="tg">試合 残り <b></b></span><span class="ts"><b class="tn"></b>秒</span><span class="tbar"><i></i></span></div>'
    : '';
/* ダイアログの中で選ぶ時の時計 */
const clockPickHTML = '<div class="tclk mine" id="pkclk" role="timer"><span class="tl">選ぶ時間</span><span class="ts"><b class="tn"></b>秒</span><span class="tbar"><i></i></span></div>';
const clockSec = ms => Math.min(ON_TURN_MS / 1000, Math.max(0, Math.ceil(ms / 1000)));
const clockBar = (el, ms) => (el.querySelector('.tbar i').style.transform = `scaleX(${Math.min(1, Math.max(0, ms / ON_TURN_MS))})`);
/* 0.25秒ごとに呼ぶ。文字とバーだけ書きかえる
   stop：通信が切れて止まっている / busy：だれの番でもない（処理中） / mine：自分の番 / turn・game：残りミリ秒 */
function clockPaint({ stop, busy, mine, turn, game }) {
  const el = document.getElementById('tclk');
  let big = '';
  if (el && G && G.online) {
    const tl = clockSec(turn),
      gl = Math.max(0, game);
    el.classList.toggle('mine', mine);
    el.classList.toggle('hurry', mine && !stop && tl <= 10);
    el.querySelector('.tl').textContent = stop ? '時計は止まっています' : busy ? '処理中' : mine ? 'あなたの番' : '相手の番';
    el.querySelector('.tn').textContent = busy ? '－' : tl;
    el.querySelector('.tg b').textContent = `${Math.floor(gl / 60000)}:${String(Math.floor(gl / 1000) % 60).padStart(2, '0')}`;
    clockBar(el, busy ? ON_TURN_MS : turn);
    if (mine && !stop && tl <= 5) big = String(tl);
  }
  clockBig(big);
}
function clockPick(left, stop) {
  const el = document.getElementById('pkclk');
  if (!el) return;
  const tl = clockSec(left);
  el.classList.toggle('hurry', !stop && tl <= 10);
  el.querySelector('.tn').textContent = tl;
  clockBar(el, left);
}
/* 画面の真ん中の大きな数字（'' なら消す） */
function clockBig(n) {
  let el = document.getElementById('tbig');
  if (!n || view !== 'game' || dlg.open) return void (el && el.remove());
  if (!el) {
    el = document.createElement('div');
    el.id = 'tbig';
    el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el);
  }
  if (el.textContent === n) return;
  el.textContent = n;
  el.classList.remove('pop');
  void el.offsetWidth;
  el.classList.add('pop');
}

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
