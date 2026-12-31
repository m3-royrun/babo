/* こじつけ総選挙 — game.js：進み方と数え方（画面のことは書かない。画面は app.js）
 * S … { names, sec, rounds, no, theme, words, swap, votes, pts, wins, at, phase, i, left }
 *   phase：deal（1人ずつ単語を見る）→ theme（テーマ発表）→ talk（討論）→ vote（投票）→ open（開票）→ deal … → final（最終結果）
 *   votes … votes[i] は i さんが入れた相手。2人の時は、話し合って選んだ勝者を votes[0] だけに入れる（引き分けは -1） */
const Kj = (() => {
  const MAX = 8, SECS = [60, 120, 180, 300, 0], ROUNDS = [1, 3, 5];
  /* まだ出ていない物から1つ。全部出たら、はじめから（いま使っている物はさける） */
  function draw(n, used, avoid = []) {
    let L = [];
    for (let i = 0; i < n; i++) if (!used.includes(i) && !avoid.includes(i)) L.push(i);
    if (!L.length) { used.length = 0; for (let i = 0; i < n; i++) if (!avoid.includes(i)) L.push(i); }
    const k = L[(Math.random() * L.length) | 0]; used.push(k); return k;
  }
  function start(names, sec, rounds, used) { return round({ names, sec, rounds, no: 0, pts: names.map(() => 0), wins: names.map(() => 0) }, used); }
  function round(S, used) {
    S.no++; S.words = []; S.swap = S.names.map(() => false); S.votes = S.names.map(() => null); S.theme = draw(THEMES.length, used.t);
    for (const _ of S.names) S.words.push(draw(WORDS.length, used.w, S.words));
    S.phase = 'deal'; S.i = 0; S.left = S.sec * 1000; return S;
  }
  /* 単語を引き直す（1人1回戦に1回だけ） */
  function swap(S, i, used) { if (S.swap[i]) return false; S.words[i] = draw(WORDS.length, used.w, S.words); S.swap[i] = true; return true; }
  const duo = S => S.names.length === 2;
  /* 得票。2人の時は、選ばれた人に1票 */
  const count = S => { const c = S.names.map(() => 0); for (const v of duo(S) ? [S.votes[0]] : S.votes) if (v >= 0 && v !== null) c[v]++; return c; };
  /* 当選した人（いちばん多い人。同じ数なら全員） */
  const elected = S => { const c = count(S), m = Math.max(...c); return m ? c.map((v, i) => (v === m ? i : -1)).filter(i => i >= 0) : []; };
  function close(S) { const c = count(S); c.forEach((v, i) => (S.pts[i] += v)); for (const i of elected(S)) S.wins[i]++; S.phase = 'open'; }
  /* 最終結果の順番：合計の票 → 当選した回数。[{ i, rank }] */
  function ranking(S) {
    const L = S.names.map((_, i) => i).sort((a, b) => S.pts[b] - S.pts[a] || S.wins[b] - S.wins[a] || a - b); let r = 0;
    return L.map((i, k) => { const p = L[k - 1]; if (!k || S.pts[p] !== S.pts[i] || S.wins[p] !== S.wins[i]) r = k + 1; return { i, rank: r }; });
  }
  /* 端末に残した途中の選挙が、今の形に合っているか */
  function ok(S) {
    const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b, n = S?.names?.length, arr = (a, f) => Array.isArray(a) && a.length === n && a.every(f);
    return !!S && int(n, 2, MAX) && arr(S.names, x => typeof x === 'string' && x.length > 0 && x.length <= 10) && SECS.includes(S.sec) && ROUNDS.includes(S.rounds) && int(S.no, 1, S.rounds) && int(S.theme, 0, THEMES.length - 1)
      && arr(S.words, x => int(x, 0, WORDS.length - 1)) && arr(S.swap, x => typeof x === 'boolean') && arr(S.votes, x => x === null || int(x, -1, n - 1)) && arr(S.pts, x => int(x, 0, 99)) && arr(S.wins, x => int(x, 0, 9))
      && ['deal', 'theme', 'talk', 'vote', 'open', 'final'].includes(S.phase) && int(S.i, 0, n) && typeof S.left === 'number' && S.left >= 0 && S.left <= 36e5;
  }
  return { MAX, SECS, ROUNDS, start, round, swap, duo, count, elected, close, ranking, ok };
})();
