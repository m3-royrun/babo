/* バボカ!!BREAK 対戦シミュレーター — 92-tutor.js（ユーザー用だけ）
 * チュートリアル（「設定」から始める）。吹き出しは shared/03f-coach.js
 * カードは本物：届いているマスタの中から、台本の流れ（受けられる・受けられない）になる組み合わせを、その場で探して使う（tutCast）
 *   → カードの数値が変わっても、新しいカードが増えても、台本は直さなくてよい
 * 台本の間は、スキルの文を空にして止めておく（続きを自由に遊ぶ時に戻す）。練習の対戦はどこにも残さない（G.tut）
 * 08-engine.js の ask() から asked()、act() から ok() が呼ばれる */
function tutCast() {
  const seen = new Set(), all = DB.filter(c => {
    if (c.type !== 'char' || aliasNames(c)) return false;
    const k = c.name + [c.sv, c.bl, c.rc, c.ts, c.at].join(); // 数値まで同じカードは1枚で考える
    return !seen.has(k) && seen.add(k);
  });
  const top = (L, f, n) => L.slice().sort((a, b) => f(b) - f(a)).slice(0, n), diff = (...L) => new Set(L.map(c => c.name)).size === L.length;
  const team = L => { const at = top(L.filter(c => c.at > 0), c => c.at, 12).reverse(), ts = L.filter(c => c.ts != null); return { L, rc: top(L.filter(c => c.rc != null), c => c.rc, 14), sv: top(L.filter(c => c.sv > 0), c => c.sv, 8), bl: top(L.filter(c => c.bl > 0), c => c.bl, 8), hit: atk(ts, at) }; };
  /* トスとアタックの組（オフェンスごとに2組まで） */
  function atk(ts, at) { const m = {}; for (const a of at) for (const t of ts) if (t.name !== a.name) { const n = t.ts + a.at; if (n > 0 && (m[n] || (m[n] = [])).length < 2) m[n].push({ t, a, n }); } return Object.values(m).flat().sort((a, b) => b.n - a.n); }
  function play(me, op) {
    for (const strict of [1, 0]) for (const R0 of me.rc) for (const H0 of me.hit) {
      if (!diff(R0, H0.t, H0.a)) continue;
      for (const H1 of op.hit) {
        if (H1.n > R0.rc) continue; const R2 = op.rc.find(c => c.rc < H0.n && diff(c, H1.t, H1.a)); if (!R2) continue;
        for (const S0 of me.sv) {
          if (!diff(S0, R0, H0.t, H0.a)) continue; const R1 = op.rc.find(c => c.rc >= S0.sv && diff(c, R2, H1.t, H1.a)); if (!R1) continue;
          for (const B1 of me.bl) for (const B2 of me.bl) {
            if (!diff(B1, B2, S0, R0, H0.t, H0.a)) continue; const H2 = op.hit.find(h => h.n <= B1.bl + B2.bl && (!strict || h.n > Math.max(B1.bl, B2.bl)) && diff(h.t, h.a, R1, R2, H1.t, H1.a)); if (!H2) continue;
            const S1 = me.sv.find(c => op.rc.some(r => r.rc >= c.sv && diff(r, H2.t, H2.a))); if (!S1) continue;
            return { S0, R0, T0: H0.t, A0: H0.a, B1, B2, S1, r1: R1, t1: H1.t, a1: H1.a, r2: R2, t2: H2.t, a2: H2.a, r3: op.rc.find(r => r.rc >= S1.sv && diff(r, H2.t, H2.a)), L: [me.L, op.L] };
          }
        }
      }
    }
    return null;
  }
  const names = [...new Set(all.flatMap(affsOf))], pri = n => { const i = ['烏野', '青葉城西', '音駒', '梟谷', '伊達工業', '白鳥沢'].findIndex(x => n.startsWith(x)); return i < 0 ? 9 : i; };
  const T = names.sort((a, b) => pri(a) - pri(b)).map(n => team(all.filter(c => affsOf(c).includes(n)))).filter(t => t.L.length >= 12).slice(0, 8);
  for (const a of T) for (const b of T) if (a !== b) { const r = play(a, b); if (r) return r; }
  if (all.length < 12) return null; const t = team(all); return play(t, t);
}
const Tutor = (() => {
  let i = 0, free = false, S = [], K = null, busy = false;
  const q = s => document.querySelector('#game ' + s), nm = c => `<b>${esc(c.name)}</b>`, my = z => `.slot[data-own][data-zone="${z}"]`, op = z => `.mat.top [data-zone="${z}"]`;
  /* 台本：{ p: 0 自分・1 CPU, k: 場面（appear・free は：のあとにエリア・フェイズ）, c: 出すカード, v: 答え, say, do } */
  const script = k => { const off0 = k.S0.sv, off1 = k.t1.ts + k.a1.at, off2 = k.T0.ts + k.A0.at, off3 = k.t2.ts + k.a2.at, bl = k.B1.bl + k.B2.bl; return [
    { p: 0, k: 'servechoice', v: true, say: ['ようこそ！ 本物のカードで、実際に対戦しながら覚えましょう。', 'ボールをつないで、相手が返せなくなったら1セット。<b>先に3セット取ったら勝ち</b>です！'], do: 'まずは<b>「サーブ権を取る」</b>を押しましょう。' },
    { p: 0, k: 'mulligan', v: [], say: [['6枚引きました。1度だけ、いらないカードを引き直せます。', '.hrow.me .hand']], do: '今回は<b>「このまま始める」</b>を押しましょう。' },
    { p: 1, k: 'mulligan', v: [] },
    { p: 0, k: 'appear:serve', c: [k.S0], say: [['山札から2枚が<b>セットカード</b>として置かれました。ロストすると1枚ずつなくなります。', my('set')], 'キャラカードには<b>サーブ・ブロック・レシーブ・トス・アタック</b>のポイントがあります。いま使うポイントが、カードに大きく出ます。'], do: `${nm(k.S0)}（サーブ${off0}）を選んで、<b>「登場」</b>を押しましょう。` },
    { p: 0, k: 'free:serve', v: 'pass', say: [[`サーブポイントの<b>${off0}</b>が、相手におそいかかる<b>オフェンスポイント</b>になります。`, my('serve')]], do: '<b>「サーブ確定」</b>を押しましょう。' },
    { p: 1, k: 'choose', v: 'receive', say: ['相手の番です。サーブはブロックできないので、かならず<b>レシーブ</b>で受けます。'] },
    { p: 1, k: 'appear:receive', c: [k.r1] },
    { p: 1, k: 'appear:toss', c: [k.t1], say: [[`レシーブ${k.r1.rc}で、オフェンス${off0}を受けられました。ポイントが<b>同じか、それ以上</b>なら成功です。`, op('receive')]] },
    { p: 1, k: 'appear:attack', c: [k.a1] },
    { p: 1, k: 'free:attack', v: 'pass' },
    { p: 0, k: 'choose', v: 'receive', say: [[`相手のアタック！ <b>トス${k.t1.ts}＋アタック${k.a1.at}</b>で、オフェンスは<b>${off1}</b>です。`, op('attack')], '受けかたは2つ。<b>レシーブ</b>すると、カードを1枚引いて、こちらも攻撃できます。'], do: '<b>「レシーブ（1枚引く）」</b>を押しましょう。' },
    { p: 0, k: 'appear:receive', c: [k.R0], do: `オフェンスは${off1}。${nm(k.R0)}（レシーブ${k.R0.rc}）を選んで、<b>「登場」</b>！` },
    { p: 0, k: 'appear:toss', c: [k.T0], say: ['ナイスレシーブ！ 次は<b>トス</b>です。レシーブした人と同じ名前のキャラは、トスできません。'], do: `${nm(k.T0)}（トス${k.T0.ts}）を選んで、<b>「登場」</b>！` },
    { p: 0, k: 'appear:attack', c: [k.A0], say: ['最後は<b>アタック</b>！ トスした人と同じ名前のキャラは、アタックできません。'], do: `${nm(k.A0)}（アタック${k.A0.at}）を選んで、<b>「登場」</b>！` },
    { p: 0, k: 'free:attack', v: 'pass', say: [[`トス${k.T0.ts}＋アタック${k.A0.at}で、オフェンスは<b>${off2}</b>！`, my('attack')]], do: '<b>「アタック確定」</b>を押しましょう。' },
    { p: 1, k: 'choose', v: 'receive' },
    { p: 1, k: 'appear:receive', c: [k.r2], say: [`相手は、${nm(k.r2)}（レシーブ${k.r2.rc}）で受けるつもりです。オフェンス${off2}を受けられるでしょうか？`] },
    { p: 0, k: 'appear:serve', c: [k.S1], say: [['相手が<b>ロスト</b>！ 1セット取りました。あと2セットです。', '.sb'], '2人とも、手札が6枚になるまで引きます。ロストした人は、セットカードも1枚手札に加えます。', '点を取った人が、次のサーブを打ちます。'], do: `${nm(k.S1)}（サーブ${k.S1.sv}）を選んで、<b>「登場」</b>！` },
    { p: 0, k: 'free:serve', v: 'pass', say: [['前にいたキャラは、下に重なって<b>ガッツ</b>になります。ガッツは、スキルを使うための力です。', my('serve')]], do: '<b>「サーブ確定」</b>を押しましょう。' },
    { p: 1, k: 'choose', v: 'receive' },
    { p: 1, k: 'appear:receive', c: [k.r3] },
    { p: 1, k: 'appear:toss', c: [k.t2] },
    { p: 1, k: 'appear:attack', c: [k.a2] },
    { p: 1, k: 'free:attack', v: 'pass' },
    { p: 0, k: 'choose', v: 'block', say: [[`またアタックが来ました。オフェンスは<b>${off3}</b>です。`, op('attack')], '今度は<b>ブロック</b>してみましょう！ カードは引けませんが、成功すると、ボールをそのまま相手に返せます。'], do: '<b>「ブロック」</b>を押しましょう。' },
    { p: 0, k: 'appear:block', c: [k.B1, k.B2], say: ['ブロックには、名前のちがうキャラを<b>3枚まで</b>出せます。ブロックポイントを<b>合計</b>して、オフェンス以上なら成功です。'], do: `${nm(k.B1)}（${k.B1.bl}）と${nm(k.B2)}（${k.B2.bl}）を選んで、<b>「ブロック確定」</b>！` },
    { p: 1, k: 'choose', end: `<b>ブロック成功！</b> 合計${bl}で、オフェンス${off3}を止めました。ブロックで返したボールは、オフェンス0になります。<br><b>これでチュートリアル完了です！</b> 本番では、キャラの<b>スキル</b>や<b>イベントカード</b>も使えます。<br>くわしいルールは、「設定」の「ルール」でいつでも読めます。` },
  ]; };
  const key = () => { const w = G.wait; return w.kind + (w.kind === 'appear' ? ':' + w.area : w.kind === 'free' ? ':' + G.phase : ''); };
  const hand = (p, L) => { const H = G.p[p].hand.slice(); return L.map(c => H.splice(H.findIndex(x => x.c.id === c.id), 1)[0]?.u); };
  const args = s => { const a = s.k.split(':')[0]; return a === 'appear' ? ['appear', hand(s.p, s.c)] : a === 'free' ? ['pass'] : a === 'mulligan' ? ['mull', []] : [a, s.v]; };
  function target() {
    const s = S[i]; if (!s || busy || !G?.wait || G.wait.who !== s.p || key() !== s.k) return null; const [a, v] = args(s);
    if (a === 'appear') { return Coach.pick(s.c.map(c => c.id), pairs(), G.sel, u => q(`.hrow.me [data-u="${u}"]`)) || q('[data-a="appear"]'); }
    return q(`[data-a="${a}"]${a === 'servechoice' ? '[data-v="1"]' : a === 'choose' ? `[data-v="${v}"]` : ''}`);
  }
  function quit() { clearTimeout(cpuT); G = null; Coach.close(); show('set'); }
  const pairs = () => G.p[0].hand.map(x => [x.u, x.c.id]), same = (a, b) => (Array.isArray(a) ? Array.isArray(b) && Coach.same(pairs(), a, b) : a === b);
  /* 台本を終えて、ふつうのCPU戦として続ける（スキルの文を戻す） */
  function play() { free = true; G.p.forEach(p => [p.deck, p.hand, p.drop, p.set, p.ev, ...Object.values(p.court)].flat().forEach(x => { x.c.text = card(x.c.id)?.text || ''; })); Coach.tip(''); renderGame(); if (G.p[G.wait.who].cpu) schedCpu(); }
  return {
    /* 台本の途中か（手動調整・投了などを止める） */
    lock: () => !free,
    start() {
      if (Online.active()) return toast('オンライン対戦が終わってから始めてください'); K = tutCast(); if (!K) return toast('カードのデータがまだ届いていません。少し待ってから、もう一度押してください');
      i = 0; free = busy = false; S = script(K); Coach.open({ pc: () => i / (S.length - 1), aim: target, quit });
      const use = [[K.S0, K.R0, K.T0, K.A0, K.B1, K.B2, K.S1], [K.r1, K.t1, K.a1, K.r2, K.t2, K.a2, K.r3]], decks = use.map((L, p) => { const cards = {}; let n = 0; const add = c => { if (n < DECK_N && (cards[c.id] || 0) < 4) { cards[c.id] = (cards[c.id] || 0) + 1; n++; } }; L.forEach(add); for (let k = 0; k < 4; k++) K.L[p].forEach(add); return { name: 'れんしゅう', cards }; });
      startGame(decks[0], decks[1], 'cpu', [(ME && ME.display_name) || 'あなた', 'れんしゅう相手']); clearTimeout(cpuT); G.tut = 1; G.log = [{ t: '— チュートリアル —', s: true }];
      /* 引く順番をそろえる：手札6枚 → セット2枚 → 引くカード（null は、どれでもよい） */
      const seq = [[K.S0, K.R0, K.T0, K.A0, K.B1, K.B2, null, null, null, K.S1], [K.r1, K.t1, K.a1, K.r2, K.t2, K.a2, null, null, null, null, K.r3]];
      G.p.forEach((p, n) => { p.deck.forEach(x => (x.c.text = '')); const L = seq[n].map(c => c && p.deck.splice(p.deck.findIndex(x => x.c.id === c.id), 1)[0]), T = L.map(x => x || p.deck.pop()); p.deck.push(...T.reverse()); });
      show('game'); ask(0, 'servechoice');
    },
    /* 場面が変わった時：説明して、CPUなら台本の手を打つ */
    async asked() {
      const g = G; if (free) { if (g.p[g.wait.who].cpu) schedCpu(); return; } if (g.over) return;
      const s = S[i], live = () => G === g && G.wait; busy = true; Coach.tip('');
      if (!s || s.end || s.p !== g.wait.who || s.k !== key()) { const k = await Coach.tell(s?.end || 'チュートリアルは、ここまでです。', '', { end: 1, btns: [['quit2', 'チュートリアルを終える'], ['free', '続きを自由に遊ぶ']] }); if (!live()) return; busy = false; return k === 'free' ? play() : quit(); }
      for (const x of s.say || []) { await Coach.tell(...(Array.isArray(x) ? x : [x])); if (!live()) return; }
      busy = false; if (s.p === 0) return Coach.tip(s.do);
      setTimeout(() => { if (!live() || S[i] !== s) return; const a = args(s); i++; act(...a); }, cpuDelay());
    },
    /* 自分の手が台本どおりか。ちがう時は止めて知らせる */
    ok(a, v) {
      if (free || G.p[G.wait.who].cpu) return true; const s = S[i], x = s && !busy && args(s);
      if (!x || x[0] !== a || (a !== 'pass' && !same(x[1], v))) { toast('いまは、案内のとおりに進めてみましょう'); return false; }
      i++; Coach.tip(''); return true;
    },
  };
})();
document.addEventListener('click', e => { if (e.target.closest('#settut')) Tutor.start(); });
