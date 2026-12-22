/* ほろるーむ — learn.js：プレイ学習の記録（自分 vs CPU・自分 vs 自分・2人で対戦）
 * 終わった試合ごとに、種（seed）と選んだ手の並びを送る（horo_learn）。これだけで試合を再現できる。読めるのは管理者だけ
 * 通信できない時は端末に置いておき、次に開いた時に送る */
let learnQ = store.get('learnQ', []);
function learnSend() {
  const c = M.cfg, X = M.G; if (!c?.gid || !['cpu', 'hot', 'duo'].includes(c.mode)) return;
  const d = { v: 1, at: Date.now(), mode: c.mode, lv: c.lv, seed: c.seed, first: c.first, names: c.names, dn: c.dn, decks: c.decks, cards: c.cards, log: M.log, winner: X.winner, reason: X.reason, round: X.round, mv: MA.version };
  learnQ = [...learnQ.filter(q => q.id !== c.gid), { id: c.gid, d }].slice(-20); store.set('learnQ', learnQ); learnFlush();
}
async function learnFlush() {
  if (!SB.session || !navigator.onLine) return;
  for (const q of learnQ.slice()) { try { await SB.rpc('horo_learn_put', { p_id: q.id, p_data: q.d }); } catch (e) { return; } learnQ = learnQ.filter(x => x !== q); store.set('learnQ', learnQ); }
}
