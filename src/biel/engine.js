/* びえるーむ — engine.js：物語の読みとりと、進み方のルール（画面にはさわらない）
 * 1週間に3回行動・12週間。好感度が線（B.NEED）をこえると、次の場面（0〜6）に進む。6の告白のあとは、いつでも結末へ行ける */
const B = (() => {
  const WEEKS = 12, ACTS = 3, NEED = [0, 6, 25, 46, 68, 90, 112], BEST = 142, SAD = 30, SC = {};
  const ST = { 気配り: 'kiku', センス: 'sense', 度胸: 'guts' };
  for (const raw of (STORY1 + STORY2).split('\n')) {
    const s = raw.trim(); if (!s) continue; let m;
    if ((m = s.match(/^=(\w+)\.(\w+) (.+) @(\w+)\.(\w+)$/))) { SC.now = SC[m[1] + '.' + m[2]] = { id: m[1], k: m[2], title: m[3], pl: m[4], tm: m[5], L: [] }; continue; }
    const L = SC.now.L;
    if ((m = s.match(/^:(\w+) (.+)$/))) L.push({ c: m[1], t: m[2] });
    else if ((m = s.match(/^([nmexz]) (.+)$/))) L.push(m[1] === 'n' || m[1] === 'm' ? { [m[1]]: m[2] } : m[1] === 'z' ? { z: +m[2] } : { [m[1]]: m[2] });
    else if (s[0] === '?') L.push({ q: s.slice(1).trim(), o: [] });
    else if ((m = s.match(/^(?:-|\*(\D+)(\d+)) ?(.+?)\|(\d+)\|(\w+) (.+)$/))) L.at(-1).o.push({ t: m[3], a: +m[4], e: m[5], r: m[6].split(' // '), ...(m[1] ? { st: ST[m[1].trim()], nd: +m[2], sn: m[1].trim() } : {}) });
    else throw new Error('読めない行：' + s);
  }
  delete SC.now;
  const ids = Object.keys(BCAST), zero = v => Object.fromEntries(ids.map(i => [i, v]));
  const fresh = name => ({ v: 1, name, w: 1, a: ACTS, yen: 800, st: { kiku: 2, sense: 2, guts: 2 }, aff: zero(0), ev: zero(0), chat: zero(0), msg: zero(0), box: [], bag: {}, love: '', done: 0 });
  const met = (S, i) => S.ev[i] > 0;
  /* 次の場面に進めるか。告白（6）は、もう恋人がいる時は起きない */
  const ready = (S, i) => S.ev[i] <= 6 && S.aff[i] >= NEED[S.ev[i]] && !(S.ev[i] === 6 && S.love);
  /* その週、だれがどこにいるか（週ごとに決まっていて、読み直しても変わらない） */
  const whereAt = (S, i) => { const n = SC[`${i}.${S.ev[i]}`]; if (ready(S, i) && n) return [n.pl, n.tm]; const A = BCAST[i].at; return A[(S.w * 7 + ids.indexOf(i) * 3 + S.a) % A.length].split('.'); };
  const around = S => { // 会える人：知り合いと、まだ会っていない人（週が進むと増える）
    const un = ids.filter(i => !met(S, i)), show = un.filter((_, k) => k < 4 || S.w >= 3); return [...ids.filter(i => met(S, i)), ...show];
  };
  const add = (S, i, n) => { S.aff[i] = Math.max(0, Math.min(160, S.aff[i] + n)); };
  function visit(S, i) { // 会いに行く：場面の名前を返す
    S.a--; if (ready(S, i)) { const k = `${i}.${S.ev[i]}`; S.ev[i]++; return k; }
    S.chat[i]++; return `${i}.t${(S.chat[i] - 1) % 3 + 1}`;
  }
  /* 同じ会話の2周目からは、好感度は半分 */
  const gain = (S, k, a) => (/\.t/.test(k) && S.chat[k.split('.')[0]] > 3 ? Math.ceil(a / 2) : a);
  function work(S, k) { S.a--; const hit = Math.random() < .3; S.st[k] = Math.min(9, S.st[k] + 1); const yen = 600 + S.st[k] * 60 + (hit ? 400 : 0); S.yen += yen; return { yen, hit }; }
  /* 行動が終わったら：週が変わる。12週が終わったら true */
  function endAct(S) {
    if (S.a > 0) return false; if (S.w >= WEEKS) { S.done = 1; return true; } S.w++; S.a = ACTS; S.yen += 300;
    const c = ids.filter(i => S.ev[i] >= 2 && S.msg[i] < BMSG[i].length).sort((a, b) => S.msg[a] - S.msg[b] || S.aff[b] - S.aff[a]).slice(0, 2);
    for (const i of c) S.box.unshift({ i, k: S.msg[i]++, r: -1, w: S.w }); return false;
  }
  function gift(S, i, g) { S.bag[g]--; if (!S.bag[g]) delete S.bag[g]; const love = BCAST[i].gift === g; const n = love ? 8 : 3; add(S, i, n); return { love, n }; }
  function emote(S, i, e) { const c = BCAST[i], k = c.like.includes(e) ? 0 : c.no === e ? 2 : 1, n = [3, 1, -1][k]; add(S, i, n); return { k, n }; }
  /* 結末：[だれ, best・good・sad]。だれとも深くならなければ null（ひとりの結末） */
  function ending(S) {
    if (S.love) return [S.love, S.aff[S.love] >= BEST ? 'best' : 'good'];
    const i = [...ids].sort((a, b) => S.aff[b] - S.aff[a])[0]; return S.aff[i] >= SAD ? [i, 'sad'] : null;
  }
  return { SC, ids, WEEKS, ACTS, NEED, BEST, fresh, met, ready, whereAt, around, add, gain, visit, work, endAct, gift, emote, ending };
})();
