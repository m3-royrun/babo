/* デッキを組むカードゲームの共通部分 — d-learn.js：プレイ学習に送る試合のまとめ（送るしくみは shared/18b-learn-send.js） */
const LEARN_OUT = { max: 20, put: (id, d) => SB.rpc(CFG.game + '_learn_put', { p_id: id, p_data: d }) };
function learnSend() {
  const c = M.cfg, X = M.G; if (ADMIN || !c?.gid || !['cpu', 'hot', 'duo'].includes(c.mode)) return;
  learnAdd(c.gid, { v: 1, rv: c.v, at: Date.now(), mode: c.mode, lv: c.lv, seed: c.seed, first: c.pick == null ? c.first : X.first, ...(c.pick != null && { pick: c.pick }), names: c.names, dn: c.dn, decks: c.decks, cards: c.cards, log: M.log, winner: X.winner, reason: X.reason, round: X.round, mv: MA.version });
}
