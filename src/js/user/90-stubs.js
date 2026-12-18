/* ばぼるーむ — 90-stubs.js（ユーザー用アプリだけ）
 * 管理者用だけにある機能（プレイ学習・カード管理・点検）の呼び出し口を、何もしない形で置いておく。
 * 共通のファイルはこれらを呼ぶが、ユーザー用では動かさない */
let CPU_DRY = null;
let adminTab = '';
const learnOn = () => false;
function learnBegin() {}
function learnRec() {}
function learnUndo() {}
function learnTick() {}
function learnPickStart() {
  return null;
}
function learnPickEnd() {}
function renderCards() {}
function renderCheck() {}
