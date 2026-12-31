/* デッキを組むカードゲームの共通部分 — d-cardlist.js：カードリストの絞り込み（画面の本体は shared/19b-cardlist-common.js） */
const clF = makeFilter('clist', () => { clMax = 80; renderCardList(); });
const CLV = { cls: c => ` hc-${c.c[0]}`, sub: c => stStr(c), list() { clF.draw($('#clf')); return clF.apply(DB); } };
