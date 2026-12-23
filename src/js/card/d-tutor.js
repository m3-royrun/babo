/* デッキを組むカードゲームの共通部分 — d-tutor.js：チュートリアル（吹き出しは shared/03f-coach.js。「設定」から始める。対戦画面で、案内にそってCPUと戦う）
 * 台本は各ゲームの tutor.js の TUTOR：
 *   decks … 2人のデッキ（番号と枚数だけ。カードの名前・数値・絵は、ユーザーに届いているマスタの本物を使う）／ draw … 引く順番 ／ prep(X) … ほかの仕込み
 *   steps … { p: 0 自分・1 CPU, a: 場面（ask の act）, f: 選ばせる物, say: [先に読む説明], do: 操作の案内, at: 説明の時に照らす場所 }
 * 場面が台本の次の段と合えば説明して、合わなければ自動で「しない」を選ぶ。台本が終わったら、続きを自由に遊べる
 * おとるーむは auto/js/tutor.js、ばぼるーむは user/92-tutor.js が動かす。練習の対戦は、途中の試合・ログ・プレイ学習・プレイ履歴・対戦記録のどれにも残さない（G.tut） */
const Tutor = (() => {
  let i = 0, free = false;
  const skip = r => { const n = r.opts.findIndex(o => o.k === 'no'), y = r.opts.findIndex(o => o.k === 'yes'); return Math.max(0, n >= 0 ? n : y); };
  /* 次に押す所。カードを選ぶ前はカード、選んだ後は行き先 */
  function target() {
    const r = M.req?.r, o = r?.opts[0], q = s => document.querySelector('#game ' + s); if (!o) return null; if (r.act === 'pay') return q('[data-g="mok"]'); const btn = () => q(`[data-o="${r.opts.indexOf(o)}"]`), k = okey(o);
    if (o.k === 'color') return q(`[data-col="${o.p},${o.i}"]`) || btn(); if (o.k === 'line') return q(`[data-l="${o.p},${o.l}"]`); if (!k || r.act === 'mulligan' || r.act === 'trigger') return btn();
    const src = k[0] === 'h' ? q(`[data-h="${k.slice(1)}"]`) || q(`[data-zi="${r.p},set"]`) : k[0] === 'a' ? q(`[data-l="${r.p},${k.slice(1)}"]`) : q(`[data-pk="${k}"]`); if (r.act === 'cost' || M.sel !== k) return src; return q('.go:not(.zn),.go') || btn() || src;
  }
  const { tell, draw } = Coach;
  async function talk(s) { for (const [t, at] of (s.say || []).map(x => (Array.isArray(x) ? x : [x, s.at]))) await tell(t, at); }
  const step = r => { const s = TUTOR.steps[i]; if (!s || s.p !== r.p || s.a !== r.act) return null; const L = r.opts.filter(o => !s.f || s.f(o, M.G)); return L.length ? { s, L } : null; };
  async function done() {
    if (free || i < TUTOR.steps.length) return; Coach.tip(''); const id = M.id, k = await tell(TUTOR.end, '', { end: 1, btns: [['quit2', 'チュートリアルを終える'], ['free', '続きを自由に遊ぶ']] }); if (id !== M.id) return; if (k === 'free') { free = true; draw(); } else quit();
  }
  return {
    start() {
      if (Online.active()) return toast('オンライン対戦が終わってから始めてください'); const ids = [...new Set(TUTOR.decks.flatMap(d => Object.keys(d)))]; if (!ids.every(card)) return toast('カードのデータがまだ届いていません。少し待ってから、もう一度押してください');
      i = 0; free = false; Coach.open({ pc: () => i / TUTOR.steps.length, aim: target, quit });
      startGame({ v: 2, tut: 1, gid: newGid(), mode: 'cpu', lv: '0', seed: 1, first: 0, decks: TUTOR.decks, did: ['', ''], dn: ['れんしゅう', 'れんしゅう'], names: [myName0(), 'れんしゅう相手'], cards: ids.map(i => cardLine(card(i))) }); show('game');
    },
    /* 引くカードの順番をそろえる（デッキの最後が一番上） */
    prep(X) { TUTOR.draw.forEach((L, p) => { const D = X.P[p].deck, top = L.map(id => { const k = D.findIndex(c => c.id === id); return D.splice(k, 1)[0]; }); D.push(...top.reverse()); }); TUTOR.prep?.(X); },
    async cpu(r) { const id = M.id; await done(); if (id !== M.id) return 0; if (free) return Cpu.pick(M.G, r, 0); const x = step(r); if (!x) return skip(r); i++; await talk(x.s); return r.opts.indexOf(x.L[0]); },
    async ask(r) {
      const id = M.id; await done(); if (id !== M.id) return 0; const x = free ? null : step(r); if (!free && !x) return skip(r); if (x) { M.req = null; renderGame(); await talk(x.s); if (id !== M.id) return 0; Coach.tip(x.s.do || ''); }
      const L = x ? x.L : r.opts, n = await new Promise(res => { M.req = { r: { ...r, opts: L }, res }; M.sel = null; M.board = false; M.curtain = false; renderGame(); });
      Coach.tip(''); if (x && L[n].k === 'no' && x.s.f && !x.s.f(L[n], M.G)) return skip(r); if (x) i++; draw(); return r.opts.indexOf(L[n]);
    },
  };
  function quit() { M.id++; M.req = null; M.G = G = null; Coach.close(); show('set'); }
})();
document.addEventListener('click', e => { if (e.target.closest('#settut')) Tutor.start(); });
