/* ほろるーむ — publish.js（管理者用だけ）：下書きと、マスタへの公開
 * 直した内容はまずこの端末の下書き（DR）に入る。「マスタに公開」で画像 → カードの一覧の順に Supabase に置く。
 * 書き込めるのは管理者だけ（Supabase の権限で守っている） */
const saveDR = () => { if (!store.set('draft', DR)) toast('下書きをこの端末に保存できませんでした。先に公開してください'); };
const drN = () => Object.keys(DR.cards).length + (DR.decks ? 1 : 0);
const pure = e => { const { up, ...x } = e || {}; return canon(x); };
function setEnt(id, e) { // e = null で削除。公開中と同じ内容になったら下書きから外す
  if (e) { e = Object.fromEntries(Object.entries(e).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length))); if (ENT[id] && pure(ENT[id]) === pure(e)) return; }
  if (e ? MA.cards[id] && pure(MA.cards[id]) === pure(e) : !MA.cards[id]) delete DR.cards[id]; else DR.cards[id] = e;
  if (e) ENT[id] = e; else delete ENT[id];
}
async function putImg(id, blob) { // 名前は中身の sha256。同じ画像は二度入れない
  const buf = await blob.arrayBuffer(), ext = { 'image/png': 'png', 'image/webp': 'webp' }[blob.type] || 'jpg', key = `${await sha256Hex(buf)}.${ext}`;
  if (ENT[id].img === key) return false;
  await idb('readwrite', s => s.put(blob, key)); setEnt(id, { ...ENT[id], img: key, up: 1 }); showImg(id, key, blob); return true;
}
function msH() {
  const n = drN();
  return `<div class="ms" id="ms"><div class="g"><b>${n ? 'まだ公開していない変更があります' : MA.version ? '公開ずみ' : 'まだ公開していません'}</b><div class="mute">公開中の版 ${MA.version}・カード${LIST.length}種類・画像${Object.values(ENT).filter(e => e.img).length}枚${n ? `・下書き${n}件（この端末だけにあります）` : ''}</div></div>${n ? '<button class="hot" data-a="publish">マスタに公開</button><button class="ng" data-a="drop">下書きを捨てる</button>' : ''}</div>`;
}
let pubBusy = false;
async function publish() {
  if (pubBusy) return; pubBusy = true;
  const d = dlg('<h3 style="margin-top:0">マスタに公開</h3><p id="pbm" role="status">準備中…</p><p class="mute">終わるまで、この画面を閉じないでください。</p><span data-x hidden></span>'), step = t => { d.querySelector('#pbm').textContent = t; };
  const stay = e => e.preventDefault(); d.addEventListener('cancel', stay); const end = t => { d.removeEventListener('cancel', stay); show(); dlg(`<p>${esc(t)}</p>`); };
  try {
    if (!(await fetchMaster())) throw new Error('通信できません');
    const todo = Object.entries(ENT).filter(([, e]) => e.up), all = todo.length; let i = 0; const bad = [];
    await Promise.all([0, 1, 2].map(async () => {
      while (todo.length) {
        const [id, e] = todo.shift(); step(`画像を送っています… ${++i} / ${all}`);
        try {
          const b = await idb('readonly', s => s.get(e.img)); if (!b) throw new Error('この端末に画像がありません');
          try { await SB.upload('horo/img/' + e.img, b, false); } catch (x) { if (!(x.status === 409 || /duplicate|exists/i.test(x.message))) throw x; }
          delete e.up; if (i % 10 === 0) saveDR(); // 途中で止まっても、続きから送れるように
        } catch (x) { bad.push(id); if (x.status === 401 || x.status === 403) todo.length = 0; }
      }
    }));
    saveDR(); if (bad.length) throw new Error(`送れなかった画像があります（${bad.slice(0, 5).join('、')}${bad.length > 5 ? ' ほか' : ''}）。もう一度押すと続きから送ります`);
    step('カードの一覧を送っています…');
    const cards = Object.fromEntries(Object.entries(ENT).filter(([id, e]) => okEnt(id, e))), decks = PRESETS, ver = await SB.rpc('horo_master_put', { p_base: MA.version, p_data: { v: 1, cards, decks } });
    MA = { version: +ver, cards, decks }; store.set('master', MA); DR = { cards: {} }; saveDR(); buildDB();
    end(`公開しました（版 ${ver}・カード${LIST.length}種類${all ? `・画像${all}枚` : ''}）。スマホのほろるーむを開き直すと届きます。`);
  } catch (e) {
    end(e.message === 'conflict' ? 'ちょうどほかの端末で公開されました。もう一度「マスタに公開」を押してください。' : e.status === 403 ? '公開する権限がありません。' : `公開できませんでした：${e.message}。下書きは残っています。`);
  } finally { pubBusy = false; }
}
