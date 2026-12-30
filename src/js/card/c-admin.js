/* カードゲームの共通部分 — c-admin.js（管理者用だけ。ほろ・にじ・おと）：タブの切り替え・下書きの保存・公開の流れ・画像を小さくする
 * タブの一覧 ATABS と、公開の中身 publish は、card/d-admin.js・d-publish.js（オートリカは auto/js/admin.js） */
let adminTab = 'cards';
const adminDraw = () => ATABS[adminTab][1]();
$('#atabs').addEventListener('click', e => {
  const b = e.target.closest('[data-at]'); if (!b) return; adminTab = b.dataset.at;
  document.querySelectorAll('#atabs [data-at]').forEach(x => x.classList.toggle('on', x === b));
  for (const [k, [id]] of Object.entries(ATABS)) $('#' + id).hidden = k !== adminTab;
  adminDraw();
});

/* ---- 下書き（DR）---- */
const saveDR = () => { store.set('draft', DR); if (canon(store.get('draft', null)) !== canon(DR)) toast('下書きをこの端末に保存できませんでした。先に公開してください'); drawBack(); if (typeof drawBoard === 'function') drawBoard(); };
const dropDraft = () => confirmDlg('まだ公開していない変更を、全部捨てますか？元に戻せません。', () => { DR = { cards: {} }; saveDR(); buildDB(); loadImgs(); renderPublish(); });
async function shrinkImg(f) { const b = await createImageBitmap(f), c = document.createElement('canvas'), s = Math.min(1, 480 / b.width); c.width = Math.round(b.width * s); c.height = Math.round(b.height * s); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); return new Promise((r, x) => c.toBlob(o => (o ? r(o) : x(new Error('画像を読み込めませんでした'))), 'image/jpeg', 0.86)); }

/* ---- 公開 ---- */
/* この端末にある画像（名前は中身の sha256）を1枚送る。もうサーバーにあれば、そのまま */
async function upImg(key) {
  const b = await idb('readonly', s => s.get(key)); if (!b) throw new Error('この端末に画像がありません。もう一度付けてください');
  try { await SB.upload(CFG.game + '/img/' + key, b, false); } catch (x) { if (!(x.status === 409 || /duplicate|exists/i.test(x.message))) throw x; }
}
/* カードの一覧を送って、公開中の版を入れかえる。版の番号を返す */
async function putMaster(step, data) {
  step('カードの一覧を送っています…'); const prev = Object.keys(MA.cards), changed = Object.keys(DR.cards), ver = +(await SB.rpc(CFG.game + '_master_put', { p_base: MA.version, p_data: { v: 1, ...data } }));
  MA = { version: ver, ...data }; store.set('master', MA); DR = { cards: {} }; saveDR(); buildDB(); logMasterPublish(prev, changed); return ver;
}
/* 「マスタに公開」の箱。lead … 説明の文 */
const pubBox = lead => { const n = drN(); return `<div class="box"><h3 class="mb6">マスタに公開</h3><p class="mb6">${msHTML()}</p><p class="mute fs14">${lead}</p><div class="row"><button type="button" class="hot" id="pbgo"${n ? '' : ' disabled'}>${n ? 'マスタに公開' : '公開ずみ ✓'}</button>${n ? '<button type="button" class="ng" id="pbdrop">下書きを捨てる</button>' : ''}</div></div>`; };
let pubBusy = false;
/* 公開の外わく：進みぐあいを出し、終わるまで閉じない。send(step) … 送る中身。終わりの文を返す */
async function pubRun(send) {
  if (pubBusy) return; pubBusy = true;
  openDlg('<h3>マスタに公開</h3><p id="pbm" role="status">準備中…</p><p class="mute">終わるまで、この画面を閉じないでください。</p>', () => false);
  const step = t => { if ($('#pbm')) $('#pbm').textContent = t; }, stay = e => e.preventDefault(), end = t => { dlg.removeEventListener('cancel', stay); openDlg(`<p>${esc(t)}</p><button value="x" class="pri">閉じる</button>`); adminDraw(); };
  dlg.addEventListener('cancel', stay);
  try { if (!(await initMaster())) throw new Error('通信できません'); end(await send(step)); }
  catch (e) { end(e.message === 'conflict' ? 'ちょうどほかの端末で公開されました。もう一度「マスタに公開」を押してください。' : e.status === 403 ? '公開する権限がありません。' : `公開できませんでした：${e.message}。下書きは残っています。`); }
  finally { pubBusy = false; }
}
