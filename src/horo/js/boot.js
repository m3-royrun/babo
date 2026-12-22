/* ほろるーむ — boot.js：起動 */
{
  buildDB();
  $('#who').innerHTML = `<span class="env">開発用 v${esc(CFG.ver)}</span> ${esc(HORO.who)}さん <span id="pst"></span>`;
  const h = () => location.hash.slice(1);
  if (VIEWS[h()]) UI.v = h(); UI.ed = null; show();
  addEventListener('hashchange', () => { if (VIEWS[h()] && h() !== UI.v) { UI.ed = null; show(h()); } });
  const fresh = () => { fetchMaster(); sync(); };
  fresh();
  let last = Date.now();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && Date.now() - last > 5000) { last = Date.now(); fresh(); } });
  addEventListener('online', fresh);
}
