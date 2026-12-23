/* デッキを組むカードゲームの共通部分 — d-publish.js：下書きとマスタの公開（管理者用） */
const saveDR = () => { store.set('draft', DR); if (canon(store.get('draft', null)) !== canon(DR)) toast('下書きをこの端末に保存できませんでした。先に公開してください'); drawBack(); };
const drN = () => Object.keys(DR.cards).length + (DR.decks ? 1 : 0) + (DR.back !== undefined ? 1 : 0);
const isDirty = () => drN() > 0; // デッキ配布（22-dist.js）が使う
const pure = e => { const { up, ...x } = e || {}; return canon(x); };
function setEnt(id, e) { // e = null で削除。公開中と同じ内容になったら下書きから外す
  if (e) { e = Object.fromEntries(Object.entries(e).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length))); if (ENT[id] && pure(ENT[id]) === pure(e)) return; }
  if (e ? MA.cards[id] && pure(MA.cards[id]) === pure(e) : !MA.cards[id]) delete DR.cards[id]; else DR.cards[id] = e;
  if (e) ENT[id] = e; else delete ENT[id];
}
async function putImg(id, blob) { // 名前は中身の sha256。同じ画像は二度入れない
  const buf = await blob.arrayBuffer(), ext = { 'image/png': 'png', 'image/webp': 'webp' }[blob.type] || 'jpg', key = `${await sha256Hex(buf)}.${ext}`;
  if (ENT[id].img === key) return false;
  await idb('readwrite', s => { s.put(blob, key); }); setEnt(id, { ...ENT[id], img: key, up: 1 }); showImg(id, key, blob); return true;
}
const msHTML = () => { const n = drN(); return `<span class="tag">公開中の版 ${MA.version}</span><span class="tag">カード${cntText()}</span><span class="tag">画像${new Set(DB.map(c => ENT[c.id].img).filter(Boolean)).size}枚</span>${n ? `<span class="tag kw">未公開の変更 ${n}件</span>` : ''}`; };
function renderPublish() {
  const n = drN(), own = sortedDecks().filter(d => !deckCheck(d).errs.length);
  $('#apub').innerHTML = `<div class="box"><h3 class="mb6">マスタに公開</h3><p class="mb6">${msHTML()}</p><p class="mute fs14">カードを直したり取り込んだりすると、まずこの端末の下書きに入ります。「マスタに公開」を押すと、カードの一覧と画像が全員のアプリに届きます。</p>
<div class="row"><button type="button" class="hot" id="pbgo"${n ? '' : ' disabled'}>${n ? 'マスタに公開' : '公開ずみ ✓'}</button>${n ? '<button type="button" class="ng" id="pbdrop">下書きを捨てる</button>' : ''}</div></div>
<div class="box mt6"><h3 class="mb6">はじめのデッキ</h3><p class="mute fs14">全員のアプリに、はじめから入るデッキです。ユーザーは自由に編集・削除できます（一度消したデッキは、公開し直しても勝手に戻りません）。</p>${PRESETS.map(d => `<div class="urow"><div><b>${esc(d.n)}</b> <span class="mute">${Object.values(d.cards).reduce((a, b) => a + b, 0)}枚</span></div><div class="row"><button type="button" class="ng" data-pdel="${esc(d.id)}">外す</button></div></div>`).join('') || '<p class="mute">まだありません。</p>'}
<div class="row mt6"><select id="pbsel" class="grow" aria-label="自分のデッキ">${own.map(d => `<option value="${esc(d.id)}">${esc(d.name)}</option>`).join('')}</select><button type="button" id="pbadd"${own.length ? '' : ' disabled'}>自分のデッキから足す</button></div></div>`;
}
const setPresets = L => { DR.decks = canon(L) === canon(MA.decks) ? undefined : L; saveDR(); buildDB(); renderPublish(); };
$('#apub').addEventListener('click', e => {
  const t = e.target, d = PRESETS.find(d => d.id === t.dataset.pdel), x = t.id === 'pbadd' && DECKS.find(d => d.id === $('#pbsel').value);
  if (t.id === 'pbgo') publish();
  if (t.id === 'pbdrop') confirmDlg('まだ公開していない変更を、全部捨てますか？元に戻せません。', () => { DR = { cards: {} }; saveDR(); buildDB(); loadImgs(); renderPublish(); });
  if (d) confirmDlg(`「${d.n}」を外しますか？公開すると、新しくはじめる人には入らなくなります。`, () => setPresets(PRESETS.filter(p => p !== d)));
  if (x) setPresets([...PRESETS.filter(p => p.n !== x.name), { id: 'p' + Date.now().toString(36), n: x.name, cards: { ...x.cards } }]);
});
let pubBusy = false;
async function publish() {
  if (pubBusy) return; pubBusy = true;
  openDlg('<h3>マスタに公開</h3><p id="pbm" role="status">準備中…</p><p class="mute">終わるまで、この画面を閉じないでください。</p>', () => false);
  const step = t => { if ($('#pbm')) $('#pbm').textContent = t; }, stay = e => e.preventDefault(), end = t => { dlg.removeEventListener('cancel', stay); openDlg(`<p>${esc(t)}</p><button value="x" class="pri">閉じる</button>`); adminDraw(); };
  dlg.addEventListener('cancel', stay);
  try {
    if (!(await initMaster())) throw new Error('通信できません');
    const todo = Object.entries(ENT).filter(([, e]) => e.up), all = todo.length; let i = 0; const bad = [], sent = new Map(); // 同じ絵を使うレアリティは、1回だけ送る
    await Promise.all([0, 1, 2].map(async () => {
      while (todo.length) {
        const [id, e] = todo.shift(); step(`画像を送っています… ${++i} / ${all}`);
        try {
          if (!sent.has(e.img)) sent.set(e.img, (async () => {
            const b = await idb('readonly', s => s.get(e.img)); if (!b) throw new Error('この端末に画像がありません');
            try { await SB.upload(CFG.game + '/img/' + e.img, b, false); } catch (x) { if (!(x.status === 409 || /duplicate|exists/i.test(x.message))) throw x; }
          })());
          await sent.get(e.img);
          delete e.up; if (i % 10 === 0) saveDR(); // 途中で止まっても、続きから送れるように
        } catch (x) { bad.push(id); if (x.status === 401 || x.status === 403) todo.length = 0; }
      }
    }));
    saveDR(); if (bad.length) throw new Error(`送れなかった画像があります（${bad.slice(0, 5).join('、')}${bad.length > 5 ? ' ほか' : ''}）。もう一度押すと続きから送ります`);
    if (DR.back) { step('カード裏面を送っています…'); await sendBack(); }
    step('カードの一覧を送っています…');
    const prev = Object.keys(MA.cards), changed = Object.keys(DR.cards), cards = Object.fromEntries(Object.entries(ENT).filter(([id, e]) => okEnt(id, e))), decks = PRESETS, bk = backKey() ? { back: backKey() } : {}, ver = await SB.rpc(CFG.game + '_master_put', { p_base: MA.version, p_data: { v: 1, cards, decks, ...bk } });
    MA = { version: +ver, cards, decks, ...bk }; store.set('master', MA); DR = { cards: {} }; saveDR(); buildDB();
    logMasterPublish(prev, changed);
    end(`公開しました（版 ${ver}・カード${cntText()}${all ? `・画像${all}枚` : ''}）。スマホの${CFG.name}を開き直すと届きます。`);
  } catch (e) {
    end(e.message === 'conflict' ? 'ちょうどほかの端末で公開されました。もう一度「マスタに公開」を押してください。' : e.status === 403 ? '公開する権限がありません。' : `公開できませんでした：${e.message}。下書きは残っています。`);
  } finally { pubBusy = false; }
}
