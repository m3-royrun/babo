/* 嘘つきのリボン — engine.js：物語の読みとりと、進み方のルール（画面にはさわらない）
 * 本編の章 → 自由時間（FREE 回だけ、だれかに会いに行ける）→ 次の章。5章の終わりでルートが決まり、好感度で結末が変わる */
const B = (() => {
  const ids = Object.keys(BCAST), ID = { r: 'ritsu', a: 'allen', k: 'rei' }, SC = {};
  const FREE = 2, NEED = [0, 14, 28, 44, 62], BEST = 235, GOOD = 150, ALL = 45, LAST = { c: 7, r: 5, a: 5, k: 5, x: 4 }; // NEED … ふたりの時間の1〜5話を見られる好感度
  /* 1行を読む。id … ふたりの時間の相手（せりふの人の名前を書かない） */
  function one(s, id) {
    let m;
    if ((m = s.match(/^:(?:([rak])\.)?(\w+) (.+)$/))) return { w: m[1] ? ID[m[1]] : id, c: m[2], t: m[3] };
    if ((m = s.match(/^@(\S+) (.+)$/))) return { v: m[1], t: m[2] };
    if ((m = s.match(/^s( [rak ]*)?$/))) return { s: (m[1] || '').trim().split(/\s+/).filter(Boolean).map(x => ID[x]) };
    if ((m = s.match(/^c(?: (\w+))?$/))) return { cg: m[1] || '' };
    if ((m = s.match(/^b (\w+)\.(\w+)$/))) return { b: [m[1], m[2]] };
    if ((m = s.match(/^i ([rak])$/))) return { intro: ID[m[1]] };
    if ((m = s.match(/^g (\w+)$/))) return { g: m[1] };
    if ((m = s.match(/^j (.+)\|([\w,]+)\|(.+)$/))) return { j: m[1], ok: m[2].split(','), h: m[3] };
    if ((m = s.match(/^l ([rakx]) (.+)$/))) return { l: m[1] };
    if ((m = s.match(/^w ([1-6])$/))) return { fit: +m[1] };
    if ((m = s.match(/^a (\w+)$/))) return { air: m[1] };
    if ((m = s.match(/^([nmexzu]) (.+)$/))) return m[1] === 'z' ? { z: +m[2] } : { [m[1]]: m[2] };
    throw new Error('読めない行：' + s);
  }
  function opt(s, id) {
    const [t, how, ...r] = s.split('|'), o = { t, k: {}, r: [] };
    if (id) { const m = r.join('|').match(/^(\w+) (.+)$/); o.k[id] = +how; o.r = m[2].split(' // ').map((x, j) => ({ w: id, c: j && m[1] === 'surprise' && +how >= 7 ? 'shy' : m[1], t: x })); return o; }
    for (const h of how.split(' ')) {
      const m = h.match(/^([rakt])(-?\d+)$/); if (m) o.k[ID[m[1]] || 't'] = +m[2]; else if (h[0] === '!') o.to = h.slice(1); else if (h[0] === '>') o.rt = h.slice(1); else if (h[0] === '+') o.g = h.slice(1); else throw new Error('読めない数：' + s);
    }
    o.r = r.join('|').split(' // ').map(x => one(x)); return o;
  }
  for (const raw of (MAIN1 + MAIN2 + SIDE + URA).split('\n')) {
    const s = raw.trim(); if (!s) continue; let m;
    if ((m = s.match(/^=(?:(\w+)\.)?(\w+) (.+) @(\w+)\.(\w+)(?: (\w+))?$/))) { const k = m[1] ? m[1] + '.' + m[2] : m[2]; SC.now = SC[k] = { k, id: m[1] || '', title: m[3], pl: m[4], tm: m[5], mood: m[6] || '', L: [] }; continue; }
    const { L, id } = SC.now;
    if (s[0] === '?') L.push({ q: s.slice(1).trim(), o: [] });
    else if (s[0] === '-') L.at(-1).o.push(opt(s.slice(1).trim(), id));
    else if ((m = s.match(/^\*(\D+)(\d+) (.+)$/))) L.at(-1).o.push({ ...opt(m[3], id), nd: 30 });
    else L.push(one(s, id));
  }
  delete SC.now;
  const ENDS = ['rbest', 'rgood', 'rbad', 'abest', 'agood', 'abad', 'kbest', 'kgood', 'kbad', 'bad1', 'bad2', 'xend'], RT = { r: 'ritsu', a: 'allen', k: 'rei', x: '' };
  const zero = () => Object.fromEntries(ids.map(i => [i, 0]));
  const AFTER = { rbest: 'rafter', abest: 'aafter', kbest: 'kafter', xend: 'xafter' };
  /* 裏の章：[だれの目線, 読んだらひらく結末（どれか1つ）] */
  const URAS = { ritsu_a: ['ritsu', 'rbest', 'rgood', 'rbad'], ritsu_b: ['ritsu', 'rbest'], allen_a: ['allen', 'abest', 'agood', 'abad'], allen_b: ['allen', 'abest'], rei_a: ['rei', 'kbest', 'kgood', 'kbad'], rei_b: ['rei', 'kbest'], toru: ['', 'xend'] };
  const fresh = name => ({ v: 3, name, cl: [], miss: 0, jd: 0, lv: {}, aff: zero(), t: 0, ep: zero(), chat: zero(), msg: zero(), box: [], rt: '', free: 0, cur: 'c1', next: '' });
  const add = (S, i, n) => { if (i === 't') S.t = Math.max(0, S.t + n); else S.aff[i] = Math.max(0, S.aff[i] + n); };
  const can = (S, o) => !(o.nd && S.aff[ids.find(i => o.k[i] != null)] < o.nd) && !(o.rt === 'x' && ids.some(i => S.aff[i] < ALL));
  const isEnd = k => ENDS.includes(k), isSide = k => k.includes('.');
  /* 自由時間に会える人（だれかのルートに入ったら、その人だけ） */
  const around = S => (RT[S.rt] ? [RT[S.rt]] : ids);
  /* 会いに行くと見られる場面：好感度が足りていれば次の話、足りなければふだんの会話 */
  const side = (S, i) => (S.ep[i] < 5 && S.aff[i] >= NEED[S.ep[i]] ? `${i}.${S.ep[i] + 1}` : `${i}.t${(S.chat[i] % 3) + 1}`);
  function visit(S, i) { const k = side(S, i); if (/\.t/.test(k)) S.chat[i]++; else S.ep[i]++; S.free--; S.cur = k; return k; }
  /* 場面 k が終わった：次の場面の名前を返す。自由時間なら ''、結末のあとは null */
  function after(S, k) {
    S.cur = ''; if (isEnd(k)) { S.done = 1; return null; }
    if (isSide(k)) return '';
    const m = k.match(/^([crakx])(\d)$/), n = +m[2], rest = f => { S.free = f; for (const i of around(S)) if (S.msg[i] < BMSG[i].length && S.aff[i] >= 10 && S.box.filter(x => x.at === k).length < 2) S.box.unshift({ i, k: S.msg[i]++, r: -1, at: k }); return ''; };
    if (m[1] === 'c') { if (n < LAST.c) { S.next = 'c' + (n + 1); return rest(FREE); } S.next = ''; return (S.cur = S.rt + '1'); }
    if (m[1] === 'x') { if (n < LAST.x) { S.next = 'x' + (n + 1); return rest(1); } return (S.cur = 'xend'); }
    if (n < LAST[m[1]]) { S.next = m[1] + (n + 1); return rest(1); }
    return (S.cur = m[1] + ending(S));
  }
  const go = S => { S.free = 0; S.cur = S.next; S.next = ''; return S.cur; };
  const ending = S => { const p = S.aff[RT[S.rt]] + Math.min(10, S.t); return p >= BEST ? 'best' : p >= GOOD ? 'good' : 'bad'; };
  const clue = (S, g) => (S.cl.includes(g) ? false : (S.cl.push(g), true));
  /* ライブの出来：当たった割合から、評価と好感度 */
  const rank = p => (p >= .94 ? 'S' : p >= .82 ? 'A' : p >= .62 ? 'B' : 'C'), RB = { S: 10, A: 7, B: 4, C: 2 };
  function emote(S, i, e) { const c = BCAST[i], k = c.like.includes(e) ? 0 : c.no === e ? 2 : 1, n = [3, 1, -1][k]; add(S, i, n); return { k, n }; }
  const face = (i, e) => { const f = BFACE[i]; return f.has.split(' ').includes(e) ? e : f.as[e] || f.has.split(' ')[0]; };
  /* しおりが、いまの物語に合っているか（物語が直って行数が変わっていたら、場面のはじめから） */
  const okAt = S => { const a = S.at, L = SC[S.cur]?.L; return a && L && a.n === L.length && Number.isInteger(a.i) && a.i >= 0 && a.i < L.length && Array.isArray(a.b) && Object.hasOwn(BPLACE, a.b[0]) && Object.hasOwn(BTIME, a.b[1]) && Array.isArray(a.s) && a.s.every(i => ids.includes(i)) && a.f && typeof a.f === 'object' && /^\w*$/.test(a.u) && /^\w*$/.test(a.c) && [0, 1, 2, 3, 4, 5, 6].includes(a.w) ? a : null; };
  const okS = o => !!o && o.v === 3 && Array.isArray(o.cl) && o.cl.every(c => Object.hasOwn(BCLUE, c)) && !!o.lv && typeof o.name === 'string' && ids.every(i => [o.aff, o.ep, o.chat, o.msg].every(x => Number.isInteger(x?.[i]))) && Array.isArray(o.box) && o.box.every(m => Object.hasOwn(BMSG, m.i) && BMSG[m.i][m.k] && (m.r < 0 || BMSG[m.i][m.k][m.r + 1])) && Number.isInteger(o.free) && ['', 'r', 'a', 'k', 'x'].includes(o.rt) && [o.cur, o.next].every(k => k === '' || Object.hasOwn(SC, k)) && !!(o.cur || o.next || o.done);
  return { SC, ids, ENDS, AFTER, URAS, LAST, clue, rank, RB, RT, FREE, NEED, BEST, GOOD, ALL, fresh, add, can, isEnd, isSide, around, side, visit, after, go, ending, emote, face, okS, okAt };
})();
