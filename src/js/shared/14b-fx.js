/* バボカ!!BREAK 対戦シミュレーター — 14b-fx.js
 * ばぼるーむの対戦の演出：登場・サーブ・アタック・ジャッジ・ロスト・セット開始・決着（動きの本体は 16k-fx.js の Fx）
 * ほかのファイルとは、トップレベルの変数・関数で共有しています（index.html に書いた順で読み込みます） */

Fx.set({ sp: () => (G && G.fast ? 0.6 : 1), pal: ['#e0242b', '#ff7a1a', '#ffd23a', '#111111', '#1f6fe0'] });
const FXP = ['#ff5a4d', '#39a0ff']; /* P1・P2 の色 */
const slotEl = (ix, zone) => $(`#game .slot[data-p="${ix}"][data-zone="${zone}"]`);
/* 演出が終わる時刻。CPU の次の手（08-engine.js の cpuDelay）と「LOST！」は、これを待つ */
let fxEnd = 0;
const fxLeft = () => Math.max(0, fxEnd - Date.now());
const FXK = {
  /* キャラの登場。area … エリア */
  in: d => Fx.land(slotEl(d.ix, d.area), FXP[d.ix]),
  /* サーブ・ドシャット：光の球が相手のコートへ。アタックは、カードの絵も大きく映す。area … 打ったエリア／n … オフェンス */
  shot(d) {
    const c = FXP[d.ix],
      flip = isDuo() && d.ix === 1,
      word = { serve: 'サーブ', attack: 'アタック', center: 'ドシャット' }[d.area],
      i = card(d.id);
    if (d.area === 'attack' && i) return Fx.show({ img: okImg(IMG[i.id]) ? IMG[i.id] : '', name: `${word} ${d.n}`, label: i.name, c, flip });
    const t = Fx.shot({ from: slotEl(d.ix, d.area), to: slotEl(d.ix ^ 1, 'receive'), c });
    return t && Math.max(t, Fx.slab(`${word} ${d.n}`, '', { flip, c }));
  },
  /* ブロック・レシーブのジャッジ。area … 受けたエリア／src … 打ったエリア／n … ディフェンス／m … オフェンス */
  judge: d =>
    Fx.clash({
      a: { el: slotEl(d.ix, d.area), c: FXP[d.ix], t: String(d.n), win: d.ok },
      b: { el: slotEl(d.ix ^ 1, d.src), c: FXP[d.ix ^ 1], t: String(d.m), win: !d.ok },
    }),
  /* セット開始 */
  set: d => Fx.wipe() && Fx.slab(`第${d.n}セット`, `サーブ：${winLabel(d.ix).replace(/（.*）$/, '')}`, { ms: 1200 }),
};
const fxHide = () => SIM || CPU_DRY || window.selfTestBusy; /* 先読み・自己テストの間は出さない */
function playFx(k, d) {
  if (fxHide()) return;
  if (G && G.online && G.online.role === 'host') Online.send({ t: 'fx', k, ...d });
  fxEnd = Date.now() + (FXK[k](d) || 0);
}
/* オンライン対戦の子：親から届いた演出（外からの値なので、形を確かめてから出す） */
function recvFx(m) {
  const num = v => Number.isInteger(v) && v >= -999 && v <= 9999,
    area = v => ALLA.includes(v);
  if (!G || (m.ix !== 0 && m.ix !== 1)) return;
  if (m.k === 'lost') return void lostFlash(m.ix);
  const ok = { in: () => area(m.area), shot: () => area(m.area) && num(m.n), judge: () => area(m.area) && area(m.src) && num(m.n) && num(m.m), set: () => num(m.n) };
  if (Object.hasOwn(ok, m.k) && ok[m.k]()) playFx(m.k, { ix: m.ix, area: m.area, src: m.src, n: m.n, m: m.m, ok: m.ok === true, id: typeof m.id === 'string' ? m.id : '' });
}
/* ロストした時に「LOST！」を大きく出す（試合画面を見ている時だけ。先読み中は出さない） */
async function lostFlash(ix) {
  if (G && G.online && G.online.role === 'host') Online.send({ t: 'fx', k: 'lost', ix });
  if (fxHide() || view !== 'game') return;
  const w = fxLeft(),
    g0 = G;
  if (w) await new Promise(r => setTimeout(r, w)); /* ジャッジの演出を見せてから */
  if (!G || !sameGame(g0) || view !== 'game') return;
  document.querySelector('.lostfx')?.remove();
  const d = document.createElement('div');
  d.className = 'lostfx' + (isDuo() && ix === 1 ? ' flip' : '');
  d.setAttribute('aria-live', 'assertive');
  d.innerHTML = `<div><b>LOST！</b><span>${esc(winLabel(ix).replace(/（.*）$/, ''))}</span></div>`;
  d.addEventListener('animationend', e => e.target === d && d.remove());
  document.body.appendChild(d);
  Fx.burst(d.firstChild, '#ff3b45', 70);
  Fx.burst(slotEl(ix, 'set'), FXP[ix]);
  return new Promise(r => setTimeout(r, 1100));
}
/* 決着の虹と紙ふぶき。renderGame の最後に呼ぶ */
const winFx = () => {
  if (fxHide()) return;
  Fx.ending(!!G.over, () => ({ name: G.p[G.over.winner].name, me: G.online ? G.over.winner === G.online.me : G.mode === 'cpu' ? G.over.winner === 0 : null }));
};
