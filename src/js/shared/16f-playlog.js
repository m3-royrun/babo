/* ばぼるーむ — 16f-playlog.js
 * 対戦のログ：対戦を始めた時と終わった時に、モードと結果だけを Supabase に送る（play_start / play_end）。
 * 送るのは本人の分だけで、読めるのは管理者だけ（管理者用アプリの「ログ」タブ）。CPU同士・自己テストは送らない。
 * 届かなくても対戦には影響しない（送れなかった分は捨てる） */

let PLAY = null; /* { id, mode, done } いま記録している対戦 */
async function playStart(mode) {
  if (CFG.app === 'admin') return; /* 管理者用のテスト対戦は、どこにも残さない */
  plhStart(G?.gt ? 'gaunt' : mode); /* 端末に残すプレイ履歴（16g-playhist.js） */
  PLAY = null;
  if (G?.gt && !G.gt.n) mode = 'endless'; /* 勝ち抜きバトルのエンドレス。1戦ごとに1件（回数を決めた勝ち抜きは cpu のまま） */
  if (!['cpu', 'hot', 'endless', 'duo', 'online'].includes(mode) || !SB.session || !navigator.onLine) return;
  const me = (PLAY = { id: null, mode, done: false });
  try {
    const id = await SB.rpc('play_start', { p_mode: mode });
    if (typeof id === 'string' && /^[0-9a-f-]{36}$/.test(id)) me.id = id;
  } catch (e) {}
  /* 送っている間に試合が終わっていたら、ここで終わりも送る */
  if (PLAY === me) playTick();
}
/* 結果：自分 vs CPU・オンラインは自分から見た勝ち負け、1台で2人（自分 vs 自分・2人で対戦）はどちらが勝ったか */
function playResult() {
  if (G.online && G.online.ended && !G.over) return 'draw';
  if (!G.over) return null;
  if (PLAY.mode === 'hot' || PLAY.mode === 'duo') return G.over.winner === 0 ? 'p1' : 'p2';
  const me = G.online ? G.online.me : 0;
  return G.over.winner === me ? 'win' : 'lose';
}
/* 画面を描くたびに呼ばれる（軽い）：決着がついたら1回だけ送る */
function playTick() {
  plhTick();
  if (typeof Friend !== 'undefined') Friend.result(); /* フレンドとの戦績（16n-friend.js） */
  gtTick(); /* 勝ち抜きバトルの続き（16j-gaunt.js） */
  if (!PLAY || PLAY.done || !PLAY.id || !G) return;
  const r = playResult();
  if (!r) return;
  PLAY.done = true;
  SB.rpc('play_end', { p_id: PLAY.id, p_result: r }).catch(() => {});
}
