/* おとるーむ — tutor.js：チュートリアル（「設定」から始める）。カードは本物（ここには番号だけを書く）。吹き出しは shared/03f-coach.js
 * steps … { p: 0 自分・1 CPU, a: 場面（main・pick）, w: やること, say: [先に読む説明 | [説明, 照らす場所]], do: 操作の案内 }
 *   w … { a:'ene'|'res'|'atk', c:[手札の番号] } / { a:'use', c:舞台の番号 } / { a:'kishi' } / { a:'end' } / pick は { c:[番号] }、または書かない（どれでもよい）
 * 台本に合わない操作は止める（ok）。台本が終わったら、続きを自由に遊べる。練習の対戦はどこにも残さない（G.tut） */
const TUTOR = {
  kishi: ['richelle', 'alberio'],
  /* 山札の上から引く順番：自分4・相手7・原初の効果1・エネルギー変換1・自分のターン終わり6・相手のターン終わり */
  draw: ['k1', 'c2', 'c3', 'c4', 'k4', 'k4', 'c4', 'k2', 'c1', 'k6', 'c6', 'c5', 'k5', 'k3', 'k3', 'x', 'k5', 'k5', 'c1', 'c3', 'k6', 'c5', 'k2'],
  steps: [
    { p: 0, a: 'main', w: { a: 'use', c: 'g' }, say: ['ようこそ！ 本物のカードで、実際に対戦しながら覚えましょう。', ['相手の<b>ライフ</b>を0にしたら勝ち。ライフは20から始まります。', '.inf.op .lf'], ['ここが<b>舞台</b>。はじめから<b>原初のオートリカ</b>が1体います。', '.mid0 + .stg'], '舞台がこのカードだけの時に使えます。1枚引いて、手札1枚を舞台に出せる、お得な効果です。'], do: '<b>原初のオートリカ</b>をタップして、<b>「効果を使う」</b>を押しましょう。' },
    { p: 0, a: 'pick', w: { c: ['k1'] }, say: [['手札のカードには、<b>属性</b>と<b>数字</b>があります。黒は<b>狂</b>、白は<b>煌</b>。', '.hh']], do: '<b>リンナール（煌1）</b>を選んで、<b>「これにする」</b>を押しましょう。' },
    { p: 0, a: 'main', w: { a: 'ene', c: ['c2', 'c3', 'c4', 'c5'] }, say: [['リンナールが舞台に出ました！', '.mid0 + .stg'], ['カードを出すと、この<b>ゆらぎ</b>が動きます。煌のほうにあるので、いまは<b>煌舞台</b>です。', '.trk'], ['次は<b>役</b>を作りましょう。まずは、数字がつながった3〜6枚で<b>エネルギー変換</b>！', '.hh']], do: '手札の<b>2・3・4・5</b>を全部選んで、<b>「エネルギー変換」</b>を押しましょう。' },
    { p: 0, a: 'main', w: { a: 'use', c: 'k1' }, say: [['エネルギーが4枚たまりました！ 全部同じ属性だったので、1枚引けました。', '.inf:not(.op) .ez'], ['エネルギーは、舞台のカードの<b>効果</b>に使います。煌舞台では、煌のカードは<b>強化効果（✦）</b>に。リンナールは、エネルギー2枚で使えます。', '.mid0 + .stg']], do: '<b>リンナール</b>をタップして、<b>「効果を使う」</b>を押しましょう。' },
    { p: 0, a: 'pick', do: '使うエネルギーを選びます。<b>「おまかせ」</b>を押しましょう。' },
    { p: 0, a: 'main', w: { a: 'kishi' }, say: [['相手に1ダメージ！', '.inf.op .lf'], ['使ったカードは横向き（<b>レスト</b>）になって、次の自分のターンまで使えません。でも……', '.mid0 + .stg'], ['あなたの<b>機士</b>「リシェル」の効果は、<b>レストのカードをもう一度使えるようにする</b>こと！ 機士の効果は1ターンに1回使えます。', '.inf:not(.op) .kw']], do: '<b>リシェル</b>をタップして、<b>「効果を使う」</b>を押しましょう。' },
    { p: 0, a: 'main', w: { a: 'use', c: 'k1' }, say: [['リンナールが、またタテに戻りました！', '.mid0 + .stg']], do: 'もう一度、<b>リンナール</b>の<b>「効果を使う」</b>です。' },
    { p: 0, a: 'pick', opt: 1, do: 'また<b>「おまかせ」</b>を押しましょう。' },
    { p: 0, a: 'main', w: { a: 'end' }, say: ['ばっちりです！ ターンの終わりには、手札を<b>3枚まで</b>にへらして、<b>7枚</b>になるまで引きます。手札はどんどん使うのがお得！'], do: '<b>「ターン終了」</b>を押しましょう。' },
    { p: 1, a: 'main', w: { a: 'atk', c: ['k4', 'k4', 'c4'] }, say: ['相手の番です。同じ数字を3枚そろえて……<b>直接攻撃</b>！ 2ダメージを受けます。'] },
    { p: 1, a: 'main', w: { a: 'end' } },
    { p: 0, a: 'main', w: { a: 'res', c: ['k3', 'k3', 'x'] }, say: [['ライフが18になりました。反撃しましょう！', '.inf:not(.op) .lf'], ['<b>同じ属性・同じ数字を3枚</b>そろえると、<b>共鳴召喚</b>。1枚を舞台に出せます。', '.hh'], '煌3は2枚しかありませんが、だいじょうぶ。<b>創生</b>のカードは、好きな属性・数字として使えます。'], do: '<b>煌3を2枚と、創生のオリヴィア</b>を選んで、<b>「共鳴召喚」</b>を押しましょう。' },
    { p: 0, a: 'main', w: { a: 'atk', c: ['k5', 'k5', 'k5'] }, say: [['<b>ダルクラウン</b>が登場！ ゆらぎも、煌へ3つ動きました。', '.trk'], ['最後は<b>直接攻撃</b>。同じ数字を3枚で2ダメージ。<b>全部同じ属性</b>なら、ライフも1回復します。', '.hh']], do: '<b>煌5を3枚</b>選んで、<b>「直接攻撃」</b>を押しましょう。' },
    { p: 0, a: 'main', w: { a: 'end' }, say: [['大成功！ 相手のライフは残り16です。', '.inf.op .lf']], do: '<b>「ターン終了」</b>を押しましょう。' },
  ],
  end: '<b>チュートリアル完了！</b><br>この調子で、相手のライフを0にすれば勝ちです。機士は、条件を満たすと<b>覚醒</b>して、もっと強くなります。<br>くわしいルールは、「設定」の「ルール」でいつでも読めます。',
};
const Tutor = (() => {
  let i = 0, free = false, now = null; // now … いま自分がやっている段
  const { tell } = Coach, q = s => document.querySelector('#game ' + s), idOf = c => (c === 'g' ? ORIGIN(M.G.db) : c);
  /* 台本の番号 → 手札・舞台のカード（u） */
  const hand = (p, L) => { const H = M.G.P[p].hand.slice(); return L.map(id => { const k = H.findIndex(c => c.id === id); return k < 0 ? -1 : H.splice(k, 1)[0].u; }); };
  function plan(s) { const w = s.w; if (!w) return null; if (s.a === 'pick') return { u: hand(s.p, w.c) }; if (w.a === 'use') return { a: 'use', s: M.G.P[s.p].stage.find(c => c.id === idOf(w.c))?.u }; return w.c ? { a: w.a, u: hand(s.p, w.c) } : { a: w.a }; }
  const pairs = () => M.G.P[0].hand.map(c => [c.u, c.id]), next = s => Coach.pick(s.w.c, pairs(), [...M.sel], u => q(`[data-h="${u}"]`));
  function target() {
    if (!now || !M.req) return null; const { s, w } = now, use = () => q('[data-g="use"]');
    if (s.a === 'pick') { if (!w) return q('[data-g="auto"]'); return next(s) || q('[data-g="pkok"]'); }
    if (w.a === 'use') return M.at === w.s ? use() : q(`[data-s="${s.p},${w.s}"]`); if (w.a === 'kishi') return M.at === 'k' ? use() : q(`[data-k="${s.p}"]`); if (w.a === 'end') return q('[data-g="end"]') || q('[data-g="clr"]');
    return next(s) || q(`[data-role="${w.a}"]`);
  }
  const step = r => { for (;;) { const s = TUTOR.steps[i]; if (!s) return null; if (s.p === r.p && s.a === r.act) { const w = plan(s); return !w || M.G.valid(r, w) ? { s, w } : null; } if (!s.opt) return null; i++; } };
  async function talk(s) { for (const x of s.say || []) await tell(...(Array.isArray(x) ? x : [x])); }
  async function done() {
    if (free || i < TUTOR.steps.length) return; const id = M.id, k = await tell(TUTOR.end, '', { end: 1, btns: [['quit2', 'チュートリアルを終える'], ['free', '続きを自由に遊ぶ']] }); if (id !== M.id) return; if (k === 'free') { free = true; Coach.draw(); } else quit();
  }
  function quit() { M.id++; M.req = null; M.G = G = null; Coach.close(); show('set'); }
  return {
    start() {
      if (Online.active()) return toast('オンライン対戦が終わってから始めてください'); if (![...new Set(TUTOR.draw), ...TUTOR.kishi].every(id => ENT[id])) return toast('カードのデータがまだ届いていません。少し待ってから、もう一度押してください');
      i = 0; free = false; now = null; Coach.open({ pc: () => i / TUTOR.steps.length, aim: target, quit }); startGame({ tut: 1, mode: 'cpu', lv: '0', seed: 1, kishi: TUTOR.kishi, names: [myName0(), 'れんしゅう相手'], cards: ENT }); show('game');
    },
    prep(X) { const D = X.deck, top = TUTOR.draw.map(id => D.splice(D.findIndex(c => c.id === id), 1)[0]); D.push(...top.reverse()); },
    ok: a => { const w = now?.w; return !w || (a.a === w.a && a.s === w.s && (!w.u || Coach.same(pairs(), a.u, w.u))); },
    async cpu(r) { const id = M.id; await done(); if (id !== M.id) return null; const x = free ? null : step(r); if (!x) return Cpu.pick(M.G, r, 0); i++; await talk(x.s); return x.w; },
    async ask(r, wait) {
      const id = M.id; await done(); if (id !== M.id) return null; const x = free ? null : step(r); if (x) { renderGame(); await talk(x.s); if (id !== M.id) return null; now = x; Coach.tip(x.s.do || ''); }
      const a = await wait(); now = null; Coach.tip(''); if (x) i++; return a;
    },
  };
})();
document.addEventListener('click', e => { if (e.target.closest('#settut')) Tutor.start(); });
