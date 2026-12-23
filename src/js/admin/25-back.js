/* 管理者用（全部のゲームで共用） — 25-back.js：カード裏面（「カード一覧」のいちばん上）
 * 端末の画像を選ぶと、カードの形（5:7）に切りぬいて下書きに入る。「マスタに公開」で全員のデッキ・手札の裏・セットカード・ハートなどに出る。
 * 置き場はカード画像と同じ（名前は中身の sha256）。マスタの back にその名前を入れる。あてるのは 03-ui-common.js の applyBack */
const backDirty = () => (CFG.game ? DR.back !== undefined : pubBack);
function drawBack() {
  let el = $('#backbox');
  if (!el) {
    el = document.createElement('div');
    el.id = 'backbox';
    el.className = 'box backbox';
    $('#acards').prepend(el);
    el.addEventListener('change', e => e.target.files && e.target.files[0] && pickBack(e.target.files[0]));
    el.addEventListener('click', e => {
      if (e.target.id === 'bkdel')
        confirmDlg('カード裏面の画像を外しますか？公開すると、全員のアプリがもとのデザインに戻ります。', () => setBack(null));
    });
  }
  const on = !!IMG['@back'];
  el.innerHTML = `<div class="bkpv${on ? ' on' : ''}" role="img" aria-label="${on ? 'いまのカード裏面' : '画像なし（もとのデザイン）'}">${on ? '' : '画像なし'}</div>
<div><b>カード裏面</b>${backDirty() ? ' <span class="tag kw">未公開</span>' : ''}<p class="mute fs13 m0">デッキ・手札の裏などのデザインになります。${backDirty() ? '「マスタに公開」で全員に届きます。' : ''}</p>
<div class="row mt4"><label class="filebtn">端末から画像を選ぶ<input type="file" id="bkf" accept="image/*"></label>${on ? '<button type="button" class="ng" id="bkdel">外す</button>' : ''}</div></div>`;
}
/* 選んだ画像を、まん中から 5:7 に切りぬいて 500×700 にする */
async function pickBack(f) {
  try {
    if (f.size > 40 * 1024 * 1024) return toast('画像が大きすぎます（40MBまで）');
    const b = await createImageBitmap(f),
      cv = document.createElement('canvas'),
      s = Math.max(500 / b.width, 700 / b.height);
    cv.width = 500;
    cv.height = 700;
    const x = cv.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, 500, 700);
    x.drawImage(b, (500 - b.width * s) / 2, (700 - b.height * s) / 2, b.width * s, b.height * s);
    await setBack(await new Promise((ok, ng) => cv.toBlob(o => (o ? ok(o) : ng(new Error('blob'))), 'image/jpeg', 0.88)));
  } catch (e) {
    toast('画像を読み込めませんでした。ほかの画像で試してください');
  }
}
/* 下書きに入れる（null なら外す） */
async function setBack(blob) {
  if (CFG.game) {
    const key = blob ? `${await sha256Hex(await blob.arrayBuffer())}.jpg` : '';
    if (blob)
      await idb('readwrite', s => {
        s.put(blob, key);
      });
    DR.back = key === (MA.back || '') ? undefined : key;
    saveDR();
    await loadImgs();
    adminDraw();
  } else {
    if (blob) setImg('@back', await blobData(blob));
    else delImg('@back');
    pubBack = !!(blob || CBACK);
    saveUnsynced();
    setMS(MS);
    if (adminTab === 'pub') renderPublish();
  }
  applyBack();
  toast(blob ? 'カード裏面を下書きに入れました' : 'カード裏面を外しました（下書き）');
}
/* カードゲーム：公開の時に、裏面の画像を送る（d-publish.js・おとるーむの admin.js から。f … 'back' か 'board'） */
async function sendBack(f = 'back') {
  const b = await idb('readonly', s => s.get(DR[f]));
  if (!b) throw new Error('この端末に裏面・舞台の画像がありません。もう一度選んでください');
  await SB.upload(CFG.game + '/img/' + DR[f], b, false).catch(x => {
    if (!(x.status === 409 || /duplicate|exists/i.test(x.message))) throw x;
  });
}
/* 引っ越しファイルの裏面：名前と中身（sha256）が合う時だけ下書きに入れる */
async function moveBack(D, f = 'back') {
  const k = D[f];
  if (!okImgName(k) || k === MA[f]) return;
  try {
    const buf = Uint8Array.from(atob(String(Object.hasOwn(D.imgs || {}, k) ? D.imgs[k] : '')), c => c.charCodeAt(0));
    if ((await sha256Hex(buf)) !== k.slice(0, 64)) return;
    await idb('readwrite', s => {
      s.put(new Blob([buf], { type: { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[k.split('.')[1]] }), k);
    });
    DR[f] = k;
  } catch (e) {}
}
drawBack();
