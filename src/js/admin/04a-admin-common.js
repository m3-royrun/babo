/* 管理者用（4つのカードゲームで共用） — 04a-admin-common.js：「管理」の中のタブの切り替えと、画像の送信
 * タブの一覧は ATABS（{ 名前: [中身の場所の id, 描く関数] }。ばぼは 04-admin.js、ほろ・にじは card/d-admin.js、おとは auto/js/admin.js） */
let adminTab = 'cards';
const adminDraw = () => ATABS[adminTab][1]();
$('#atabs').addEventListener('click', e => {
  const b = e.target.closest('[data-at]');
  if (!b) return;
  adminTab = b.dataset.at;
  document.querySelectorAll('#atabs [data-at]').forEach(x => x.classList.toggle('on', x === b));
  for (const [k, [id]] of Object.entries(ATABS)) $('#' + id).hidden = k !== adminTab;
  adminDraw();
});
/* 裏で中身が変わった時に描き直すタブ（02b-master-common.js の rerender から） */
function adminRedraw() {
  if (adminTab === 'cards') renderCards();
  if (adminTab === 'check' && !CFG.game) renderCheck();
}
/* 置き場に1つ送る。名前は中身の sha256 なので、もう同じものがあれば（409）そのまま使う */
async function upOnce(path, blob, sb = SB) {
  try {
    await sb.upload(path, blob, false);
  } catch (e) {
    if (!(e && (e.status === 409 || /duplicate|exists/i.test(e.message)))) throw e;
  }
}
