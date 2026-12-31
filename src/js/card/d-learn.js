/* デッキを組むカードゲームの共通部分 — d-learn.js：プレイ学習の送信 */
let learnQ = store.get('learnQ', []);
function learnSend() {
  const c = M.cfg, X = M.G; if (ADMIN || !c?.gid || !['cpu', 'hot', 'duo'].includes(c.mode)) return;
  const d = { v: 1, rv: c.v, at: Date.now(), mode: c.mode, lv: c.lv, seed: c.seed, first: c.pick == null ? c.first : X.first, ...(c.pick != null && { pick: c.pick }), names: c.names, dn: c.dn, decks: c.decks, cards: c.cards, log: M.log, winner: X.winner, reason: X.reason, round: X.round, mv: MA.version };
  learnQ = [...learnQ.filter(q => q.id !== c.gid), { id: c.gid, d }].slice(-20); store.set('learnQ', learnQ); learnFlush();
}
async function learnFlush() {
  if (!SB.session || !navigator.onLine) return;
  for (const q of learnQ.slice()) { try { await SB.rpc(CFG.game + '_learn_put', { p_id: q.id, p_data: q.d }); } catch (e) { return; } learnQ = learnQ.filter(x => x !== q); store.set('learnQ', learnQ); }
}
