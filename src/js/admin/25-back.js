/* 管理者用（全部のゲームで共用） — 25-back.js：カード裏面（「カード一覧」のいちばん上。にじななは、デッキのカードとカラーカードの2つ）
 * 端末の画像を選ぶと、カードの形（5:7）に切りぬいて下書きに入る。「マスタに公開」で全員のデッキ・手札の裏・セットカード・ハートなどに出る。
 * 置き場はカード画像と同じ（名前は中身の sha256）。マスタの back にその名前を入れる。あてるのは 03-ui-common.js の applyBack */
/* 選べる裏面：[マスタでの名前, 見出し, 説明]。2つ目は、裏面が2種類あるゲームだけ（CFG.back2 … そのカードの名前。にじななのカラーカード） */
const BACK_KIND = [
  ['back', CFG.back2 ? 'デッキのカードの裏面' : 'カード裏面', 'デッキ・手札の裏などのデザインになります。'],
  ...(CFG.back2 ? [['back2', CFG.back2 + 'の裏面', CFG.back2 + 'の裏のデザインになります。']] : []),
];
const backDirty = f => (CFG.game ? DR[f] !== undefined : pubBack);
function drawBack() {
  for (const [f, name, say] of BACK_KIND.slice().reverse()) {
    let el = $('#' + f + 'box');
    if (!el) {
      el = document.createElement('div');
      el.id = f + 'box';
      el.className = 'box backbox';
      $('#acards').prepend(el);
      el.addEventListener('change', e => e.target.files && e.target.files[0] && pickBack(e.target.files[0], f));
      el.addEventListener('click', e => {
        if (e.target.matches('[data-bkdel]'))
          confirmDlg(`${name}の画像を外しますか？公開すると、全員のアプリがもとのデザインに戻ります。`, () => setBack(null, f));
      });
    }
    const on = !!IMG['@' + f];
    el.innerHTML = `<div class="bkpv${on ? ' on' : ''}"${on && f === 'back2' ? ' style="background:var(--cbk2) center/cover no-repeat!important"' : ''} role="img" aria-label="${on ? 'いまの' + esc(name) : '画像なし（もとのデザイン）'}">${on ? '' : '画像なし'}</div>
<div><b>${esc(name)}</b>${backDirty(f) ? ' <span class="tag kw">未公開</span>' : ''}<p class="mute fs13 m0">${esc(say)}${backDirty(f) ? '「マスタに公開」で全員に届きます。' : ''}</p>
<div class="row mt4"><label class="filebtn">端末から画像を選ぶ<input type="file" accept="image/*"></label>${on ? '<button type="button" class="ng" data-bkdel="1">外す</button>' : ''}</div></div>`;
  }
}
/* 選んだ画像を、まん中から 5:7 に切りぬいて 500×700 にする */
async function pickBack(f, kind) {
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
    await setBack(await new Promise((ok, ng) => cv.toBlob(o => (o ? ok(o) : ng(new Error('blob'))), 'image/jpeg', 0.88)), kind);
  } catch (e) {
    toast('画像を読み込めませんでした。ほかの画像で試してください');
  }
}
/* 下書きに入れる（null なら外す） */
async function setBack(blob, f = 'back') {
  if (CFG.game) {
    const key = blob ? `${await sha256Hex(await blob.arrayBuffer())}.jpg` : '';
    if (blob)
      await idb('readwrite', s => {
        s.put(blob, key);
      });
    DR[f] = key === (MA[f] || '') ? undefined : key;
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
  const n = BACK_KIND.find(k => k[0] === f)[1];
  toast(blob ? `${n}を下書きに入れました` : `${n}を外しました（下書き）`);
}
/* カードゲーム：公開の時に、裏面の画像を送る（d-publish.js・オートリカの admin.js から。f … 'back' か 'board'） */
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
