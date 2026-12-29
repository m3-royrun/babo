/* にじなな — cutin.js：対戦中の大きな表示（虹の帯のカットインと、光の演出）
 *   turn … 「○○のターン」 ／ battle … 2枚を照らして光線がぶつかる ／ color … カラーコールの結果（めくれた色。成功ならにじエリアの枚数）
 *   place … 登場（レベル5以上は絵を大きく映す） ／ destroy … ログに置かれた
 *   eff … チャンネル・ステージの効果と、トリガーの発動（カードの絵を大きく映す。毎回出す）。演出を出さない時は、小さな知らせ（toast）
 *   glow … ライバーの効果の発動（そのカードが、色のわくで光る。小さな知らせもいっしょに出す）
 * 演出の絵は fx.js（しくみは shared/16k-fx.js の Fx）。「演出の速さ」に合わせる（演出なしなら出さない）。押す操作のじゃまはしない。長さが決まっている演出は、その長さを返す */
const CUT_MS = { turn: 850, battle: 1000, color: 1250, place: 350, destroy: 350, eff: 450, glow: 450 };
const CLSH = { S: '#ff5fae', L: '#6f8dff', C: '#35c9ee', T: '#ffab3d' }; // クラスの色（暗い背景で見えるように、少し明るく）
const colH = d => COLH[d?.cl[0]] || '#ffffff', powN = n => (n > 99999 ? '∞' : String(n));
const CUTFX = {
  turn: () => { Fx.wipe(); },
  battle(d, X) {
    const B = X.bt, s = (p, l, v, w) => ({ el: lineEl(p, l), c: FXP[p], t: powN(v), win: d.a === d.b ? null : w });
    return B && Fx.clash({ a: s(B.p, B.l, d.a, d.a > d.b), b: s(1 - B.p, B.l2, d.b, d.b > d.a) });
  },
  color: d => { aimFx($(`#game .bd.p${1 - d.p} ${d.ok ? '.nz' : '.cz'} .k${d.c}`), COLH[d.c], d.ok, CUT_MS.color); },
  place(d, X) {
    const s = X.P[d.p].line[d.l], c = s && X.d(s.c); if (!c) return 0;
    return placeFx(d, c, colH(c), 5, `Lv${c.cost}　パワー${powN(X.pw(d.p, d.l))}`);
  },
  eff(d, X) {
    const s = X.P[d.p][d.z], c = s && X.d(s.c), tr = d.t === 'tr'; if (!c) return 0;
    const label = tr ? `トリガー発動${COLN[d.c] ? `（${COLN[d.c]}）` : ''}` : `${d.z === 'ch' ? 'チャンネル' : 'ステージ'}効果発動`;
    return showCard(c, tr && COLH[d.c] ? COLH[d.c] : CLSH[c.c[0]] || '#ffffff', label) || (toast(d.m), 0);
  },
  glow(d, X) {
    const P = X.P[d.p], s = P.line[d.l], c = s ? s.c : d.l === -1 && P.grave.at(-1); toast(d.m);
    return c ? glowFx(s ? lineEl(d.p, d.l) : $(`#game [data-zi="${d.p},grave"]`), colH(X.d(c))) : 0;
  },
  destroy: (d, X) => Fx.burst(lineEl(d.p, d.l), colH(X.P[d.p].grave.length && X.d(X.P[d.p].grave.at(-1)))),
};
function cutin(k, d) {
  Snd.se(k, d); const t = CUTFX[k](d, M.G); if (t || FX_ONLY.includes(k)) return t;
  const e = cutBand(k, X => {
    const txt = {
      turn: () => `<span class="ct2">ターン${X.round}</span><b>${esc(X.names[d.p])}の番</b>`,
      battle: () => `<b>バトル</b><span class="ct2">${powN(d.a)} <small>対</small> ${powN(d.b)}</span>`,
      color: () => `<i class="ccard">${COLN[d.c]}</i><div><b>${d.ok ? '成功！' : 'はずれ'}</b><span class="ct2">${d.ok ? `にじエリア ${d.n}/7` : '表のまま残ります'}</span></div>`,
    }[k]();
    return `<div class="cband"><div class="ctxt">${txt}</div></div>`;
  }, k === 'color' ? (d.ok ? ' ok' : ' ng') : '');
  if (k === 'color') e?.style.setProperty('--cc', COLH[d.c]);
}
