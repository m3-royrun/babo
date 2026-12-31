/* おばけ横丁 — save.js：途中の店の保存（この端末と、アカウントの両方）
 * 端末には3秒ごと、アカウントには20秒ごと・町を移った時・画面を閉じた時に送る（obake_saves 表。1人1つ・上書き。関数 obake_save / obake_load だけを通す）
 * at … 保存した時刻（その版の名前のかわり）／base … この端末の店が、アカウントのどの版の続きか
 *   アカウントの版が base とちがう ＝ ほかの端末で進んだ。この端末で進めていなければ、だまって入れかえる。両方進んでいたら、本人にえらんでもらう */
const Save = (() => {
  let KEY = 'game', ready = false, sent = 0, busy = null, blocked = false;
  const okAt = v => Number.isFinite(v) && v > 0 && v < 1e14, get = () => { const o = store.get(KEY, null); return Ob.ok(o) ? o : null; }, base = () => store.get(KEY + '.base', 0), setBase = v => store.set(KEY + '.base', v);
  const on = () => !!SB.session && navigator.onLine;
  /* ログインのあとに1回：アカウントごとに分ける（前の、1台に1つの形からも引きつぐ） */
  function init() { const id = SB.session?.uid, old = store.get('game', null); if (!id) return; KEY = 'game.' + id; if (old) { if (!store.get(KEY, null)) store.set(KEY, old); store.set('game', null); } const o = get(); if (o && !okAt(o.at)) store.set(KEY, { ...o, at: Date.now() }); }
  function put(S, now) { const o = { ...S, ev: [], best: 0, f: null, at: Date.now() }; store.set(KEY, o); if (now || Date.now() - sent > 20000) push(); }
  async function push() { const o = get(); if (!ready || blocked || busy || !on() || !o || o.at === base()) return; sent = Date.now(); busy = SB.rpc('obake_save', { p_data: o }); try { await busy; setBase(o.at); } catch (e) {} busy = null; }
  /* アカウントの版とくらべる。返すもの … null（そのまま）／{ take: 店 }（入れかえた）／{ ask: 店 }（両方進んでいる） */
  async function sync() {
    if (!on()) return null; try { await busy; } catch (e) {}
    let c; try { c = await SB.rpc('obake_load', {}); } catch (e) { return null; } ready = true; if (!Ob.ok(c) || !okAt(c.at)) { push(); return null; }
    const o = get(); if (c.at === base()) { push(); return null; } if (!o || o.at === base()) { use(c); return { take: c }; } if (o.at === c.at) { setBase(c.at); return null; } blocked = true; return { ask: c };
  }
  const use = c => { blocked = false; store.set(KEY, c); setBase(c.at); }; /* アカウントの店にする */
  const mine = c => { blocked = false; setBase(c.at); const o = get(); if (o) { store.set(KEY, { ...o, at: Date.now() }); push(); } }; /* この端末の店にする */
  return { init, get, put, push, sync, use, mine };
})();
