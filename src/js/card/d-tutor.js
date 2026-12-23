/* デッキを組むカードゲームの共通部分 — d-tutor.js：チュートリアル（「設定」から始める。対戦画面で、案内にそってCPUと戦う）
 * 台本は各ゲームの tutor.js の TUTOR：
 *   decks … 2人のデッキ（番号と枚数だけ。カードの名前・数値・絵は、ユーザーに届いているマスタの本物を使う）／ draw … 引く順番 ／ prep(X) … ほかの仕込み
 *   steps … { p: 0 自分・1 CPU, a: 場面（ask の act）, f: 選ばせる物, say: [先に読む説明], do: 操作の案内, at: 説明の時に照らす場所 }
 * 場面が台本の次の段と合えば説明して、合わなければ自動で「しない」を選ぶ。台本が終わったら、続きを自由に遊べる
 * 練習の対戦は、途中の試合・ログ・プレイ学習・プレイ履歴・対戦記録のどれにも残さない（G.tut） */
const Tutor = (() => {
  let i = 0, free = false, tip = '', page = null, el = null;
  const skip = r => { const n = r.opts.findIndex(o => o.k === 'no'), y = r.opts.findIndex(o => o.k === 'yes'); return Math.max(0, n >= 0 ? n : y); };
  const box = () => { if (!el) { el = document.createElement('div'); el.id = 'tut'; $('#v-game').append(el); el.addEventListener('click', e => { const b = e.target.closest('[data-tu]'); if (!b) return; if (b.dataset.tu === 'quit') return confirmDlg('チュートリアルをやめますか？', quit); const f = page?.ok; if (f) { page = null; f(b.dataset.tu); } }); } return el; };
  /* 次に押す所。カードを選ぶ前はカード、選んだ後は行き先 */
  function target() {
    const r = M.req?.r, o = r?.opts[0], q = s => document.querySelector('#game ' + s); if (!o) return null; const btn = () => q(`[data-o="${r.opts.indexOf(o)}"]`), k = okey(o);
    if (o.k === 'color') return q(`[data-col="${o.p},${o.i}"]`) || btn(); if (o.k === 'line') return q(`[data-l="${o.p},${o.l}"]`); if (!k || r.act === 'mulligan') return btn();
    const src = k[0] === 'h' ? q(`[data-h="${k.slice(1)}"]`) || q(`[data-zi="${r.p},set"]`) : k[0] === 'a' ? q(`[data-l="${r.p},${k.slice(1)}"]`) : q(`[data-pk="${k}"]`); if (r.act === 'cost' || M.sel !== k) return src; return q('.go:not(.zn),.go') || btn() || src;
  }
  /* 手札は重なっているので、見えている左側だけを照らす */
  function seenRect(t) { const b = t.getBoundingClientRect(), n = t.dataset.h && t.nextElementSibling?.getBoundingClientRect(), w = n && n.left < b.right && n.left > b.left ? n.left - b.left : b.width; return { left: b.left, top: b.top, width: w, height: b.height }; }
  function draw() {
    const e = box(); if (!G?.tut || view !== 'game' || G.over || (free && !page)) { e.hidden = true; return; } e.hidden = false;
    const t = page ? page.at && document.querySelector('#game ' + page.at) : tip && target(), b = t && seenRect(t), low = b ? b.top + b.height / 2 < innerHeight * 0.45 : true; if (!page && !tip) { e.innerHTML = ''; return; }
    e.className = page ? 'info' : 'do'; const n = Math.min(i, TUTOR.steps.length), pc = Math.round((n / TUTOR.steps.length) * 100);
    e.innerHTML = `${b ? `<div class="tsp" style="left:${b.left - 6}px;top:${b.top - 6}px;width:${b.width + 12}px;height:${b.height + 12}px"></div>` : page ? '<div class="tdm"></div>' : ''}${b && !page ? `<div class="tfg" style="left:${b.left + b.width / 2}px;top:${b.top + b.height * 0.6}px" aria-hidden="true">👆</div>` : ''}
<div class="tbx ${low ? 'low' : 'top'}" role="status"><div class="thd"><b>${TUTOR.coach}</b><i><em style="width:${pc}%"></em></i>${page?.end ? '' : '<button type="button" data-tu="quit">やめる</button>'}</div><div class="ttx">${page ? page.t : tip}</div>${page ? `<div class="tbt">${(page.btns || [['next', '次へ']]).map(([k, l], j) => `<button type="button" data-tu="${k}" class="${j ? '' : 'hot'}">${l}</button>`).join('')}</div>` : ''}</div>`;
    if (page) e.querySelector('.tbt button').focus({ preventScroll: true });
  }
  const tell = (t, at, x = {}) => new Promise(ok => { page = { t, at, ok, ...x }; draw(); });
  async function talk(s) { for (const [t, at] of (s.say || []).map(x => (Array.isArray(x) ? x : [x, s.at]))) await tell(t, at); }
  const step = r => { const s = TUTOR.steps[i]; if (!s || s.p !== r.p || s.a !== r.act) return null; const L = r.opts.filter(o => !s.f || s.f(o, M.G)); return L.length ? { s, L } : null; };
  async function done() {
    if (free || i < TUTOR.steps.length) return; tip = ''; const id = M.id, k = await tell(TUTOR.end, '', { end: 1, btns: [['quit2', 'チュートリアルを終える'], ['free', '続きを自由に遊ぶ']] }); if (id !== M.id) return; if (k === 'free') { free = true; draw(); } else quit();
  }
  return {
    draw, on: () => !!G?.tut,
    start() {
      if (Online.active()) return toast('オンライン対戦が終わってから始めてください'); const ids = [...new Set(TUTOR.decks.flatMap(d => Object.keys(d)))]; if (!ids.every(card)) return toast('カードのデータがまだ届いていません。少し待ってから、もう一度押してください');
      i = 0; free = false; tip = ''; page = null;
      startGame({ v: 2, tut: 1, gid: newGid(), mode: 'cpu', lv: '0', seed: 1, first: 0, decks: TUTOR.decks, did: ['', ''], dn: ['れんしゅう', 'れんしゅう'], names: [myName0(), 'れんしゅう相手'], cards: ids.map(i => cardLine(card(i))) }); show('game');
    },
    /* 引くカードの順番をそろえる（デッキの最後が一番上） */
    prep(X) { TUTOR.draw.forEach((L, p) => { const D = X.P[p].deck, top = L.map(id => { const k = D.findIndex(c => c.id === id); return D.splice(k, 1)[0]; }); D.push(...top.reverse()); }); TUTOR.prep?.(X); },
    async cpu(r) { const id = M.id; await done(); if (id !== M.id) return 0; if (free) return Cpu.pick(M.G, r, 0); const x = step(r); if (!x) return skip(r); i++; await talk(x.s); return r.opts.indexOf(x.L[0]); },
    async ask(r) {
      const id = M.id; await done(); if (id !== M.id) return 0; const x = free ? null : step(r); if (!free && !x) return skip(r); if (x) { M.req = null; renderGame(); await talk(x.s); if (id !== M.id) return 0; tip = x.s.do || ''; }
      const L = x ? x.L : r.opts, n = await new Promise(res => { M.req = { r: { ...r, opts: L }, res }; M.sel = null; M.board = false; M.curtain = false; renderGame(); });
      tip = ''; if (x && L[n].k === 'no' && x.s.f && !x.s.f(L[n], M.G)) return skip(r); if (x) i++; draw(); return r.opts.indexOf(L[n]);
    },
  };
  function quit() { M.id++; M.req = null; M.G = G = null; page = null; tip = ''; if (el) el.hidden = true; show('set'); }
})();
addEventListener('resize', () => G?.tut && Tutor.draw());
document.addEventListener('click', e => { if (e.target.closest('#settut')) Tutor.start(); });
