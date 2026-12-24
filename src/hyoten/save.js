/* 氷点 — save.js：記録（META）の形・保存・同期。冒険が終わった時の計算もここ
 * 記録は端末に保存し、通信できればアカウントにも保存する（hyoten_saves 表。1人1つ。関数 hyoten_save / hyoten_load だけを通す）
 * 端末どうしは、数は大きいほう・集めたものは合わせる。途中の冒険はこの端末の中だけ */
let META = null;
const Save = (() => {
  const num = (v, a, b) => Math.max(a, Math.min(b, Math.floor(+v) || 0)), arr = v => (Array.isArray(v) ? v : []), ids = (v, D) => [...new Set(arr(v).filter(x => typeof x === 'string' && Object.hasOwn(D, x)))], top = (v, n) => num(v ?? -1, -1, n), LV = HD.LV.length - 1, AC = Object.fromEntries(HD.AC.map(a => [a.id, 1])), BIG = 1e7;
  const key = k => k + ':' + String(SB.session?.uid || '').slice(0, 36);
  /* どこから来た記録も、ここで形と範囲をそろえる */
  function clean(m) {
    m = m && typeof m === 'object' ? m : {}; const d = m.daily && typeof m.daily === 'object' ? m.daily : {}, day = v => (/^\d{4}-\d{1,2}-\d{1,2}$/.test(v) ? v : '');
    return { unl: num(m.unl, 0, Hy.LOCKED.length), run: num(m.run, 0, BIG), win: num(m.win, 0, BIG), kill: num(m.kill, 0, BIG), days: num(m.days, 0, BIG), top: [0, 1, 2].map(i => top(m.top ? arr(m.top)[i] : i === 0 && m.win > 0 ? 0 : -1, LV)), trek: top(m.trek, LV), hw: [0, 1, 2].map(i => num(arr(m.hw)[i], 0, BIG)), bs: [0, 1, 2, 3].map(i => num(arr(m.bs)[i], 0, BIG)), cs: ids(m.cs, HD.C), ks: ids(m.ks, HD.K), ac: ids(m.ac, AC), daily: { day: day(d.day), score: num(d.score, 0, BIG) }, dayL: day(m.dayL),
      hist: arr(m.hist).filter(x => x && typeof x === 'object').slice(0, 20).map(x => ({ m: num(x.m, 0, 2), h: num(x.h, 0, 2), l: num(x.l, 0, LV), a: num(x.a, 0, 9999), s: num(x.s, 0, BIG), w: x.w ? 1 : 0, t: x.t ? 1 : 0, at: num(x.at, 0, 1e14) })), lastH: num(m.lastH, 0, 2), lastM: num(m.lastM, 0, 2), lastL: num(m.lastL, 0, LV), seen: !!m.seen, mute: !!m.mute, nobgm: !!m.nobgm, novib: !!m.novib, fast: !!m.fast };
  }
  function merge(a, b) {
    const o = { ...a }; for (const k of ['unl', 'run', 'win', 'kill', 'days', 'trek']) o[k] = Math.max(a[k], b[k]); for (const k of ['top', 'hw', 'bs']) o[k] = a[k].map((v, i) => Math.max(v, b[k][i])); for (const k of ['cs', 'ks', 'ac']) o[k] = [...new Set([...a[k], ...b[k]])];
    const t = d => d.split('-').reduce((s, x) => s * 100 + +x, 0); o.daily = t(b.daily.day) > t(a.daily.day) || (b.daily.day === a.daily.day && b.daily.score > a.daily.score) ? b.daily : a.daily; o.dayL = t(b.dayL) > t(a.dayL) ? b.dayL : a.dayL; const H = new Map([...a.hist, ...b.hist].map(x => [x.at, x])); o.hist = [...H.values()].sort((x, y) => y.at - x.at).slice(0, 20); o.seen = a.seen || b.seen; return o;
  }
  const load = () => { META = clean(store.get(key('meta'), null)); }; let tm = 0;
  const put = () => { store.set(key('meta'), META); clearTimeout(tm); tm = setTimeout(push, 1500); };
  async function push() { if (!SB.session || !navigator.onLine) return; try { await SB.rpc('hyoten_save', { p_data: META }); } catch (e) {} }
  /* 開いた時に1回：アカウントの記録と合わせる。変わったら true */
  async function sync() { if (!SB.session || !navigator.onLine) return false; try { const r = await SB.rpc('hyoten_load', {}); const was = JSON.stringify(META); if (r) META = merge(META, clean(r)); store.set(key('meta'), META); if (JSON.stringify(META) !== JSON.stringify(clean(r))) push(); return was !== JSON.stringify(META); } catch (e) { return false; } }
  /* 冒険が終わった時に1回だけ：点数・記録・新しいカード・実績 */
  function finish(S) {
    const l = S.at[0], w = S.res === 'win', m = META, u0 = m.unl, r = { score: Hy.score(S), open: [] }, slot = S.trek ? 3 : S.mt; m.run++; m.kill += S.st.kill; m.cs = [...new Set([...m.cs, ...S.got])].filter(k => k !== 'kajikami'); m.ks = [...new Set([...m.ks, ...S.met])];
    if (m.run === 1) r.open.push('雪国の猟師「ユキ」と登れるようになった'); if ((m.run === 3 && !m.win) || (w && !m.win && m.run <= 3)) r.open.push('炭焼きの「カジ」と登れるようになった');
    if (S.day) { dayPut({ day: S.day, score: r.score, w }); if (m.dayL !== S.day) { m.dayL = S.day; m.days++; } if (m.daily.day !== S.day || r.score > m.daily.score) { r.best = 1; m.daily = { day: S.day, score: r.score }; } }
    else if (r.score > m.bs[slot]) { r.best = m.bs[slot] > 0; m.bs[slot] = r.score; }
    if (w) { m.win++; m.hw[S.hero]++; if (S.trek) m.trek = Math.max(m.trek, S.lv); else if (!S.day) { const o = m.top[S.mt]; m.top[S.mt] = Math.max(o, S.lv); if (o < 0) r.open.push(S.mt < 2 ? `「${HD.M[S.mt + 1].n}」に登れるようになった` : '3つの山を続けて登る「縦走」が開いた'); if (m.top[S.mt] > o && S.lv < LV) r.open.push(`きびしさ${S.lv + 1}に登れるようになった`); } }
    m.unl = Math.min(Hy.LOCKED.length, u0 + (w ? 4 : S.trek && S.mt ? 4 : l >= Hy.LAYERS ? 3 : l >= 6 ? 2 : l >= 3 ? 1 : 0)); r.cards = Hy.LOCKED.slice(u0, m.unl); r.ac = HD.AC.filter(a => !m.ac.includes(a.id) && a.ok(m, { ...S, boss: S.st.boss || S.node === 'boss' })).map(a => a.id); m.ac.push(...r.ac);
    m.hist = [{ m: S.mt, h: S.hero, l: S.lv, a: ALT(l), s: r.score, w: w ? 1 : 0, t: S.trek, at: Date.now() }, ...m.hist].slice(0, 20); put(); return r;
  }
  /* 今日の山の点数くらべ（送るのは日づけ・点数・登頂したかだけ）。届いた名前は、出す時に esc() を通す */
  const dayPut = r => (navigator.onLine && SB.session ? SB.rpc('hyoten_daily_put', { p_day: r.day, p_score: r.score, p_won: r.w }).catch(() => {}) : Promise.resolve());
  async function dayTop(day) { try { const r = await SB.rpc('hyoten_daily_top', { p_day: day }); return arr(r).filter(x => x && typeof x === 'object').slice(0, 20).map(x => ({ n: String(x.n || '').slice(0, 40), s: num(x.s, 0, BIG), w: !!x.w, me: !!x.me })); } catch (e) { return null; } }
  return { dayPut, dayTop, key, load, put, sync, finish, clean, merge };
})();
