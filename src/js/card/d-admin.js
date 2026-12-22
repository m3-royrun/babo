/* ほろるーむ・にじるーむの共通部分 — d-admin.js：カード管理の一覧・引っ越しファイル・プレイ学習 */
let adminTab = 'cards', cardMax = 60, acView = store.get('acView', 'grid'), acCols = store.get('acCols', 4);
const acF = makeFilter('admin', () => { cardMax = 60; renderCards(); });
const ATABS = { cards: ['acards', () => renderCards()], pub: ['apub', () => renderPublish()], users: ['ausers', () => renderUsers()], dist: ['adist', () => renderDist()], log: ['alog', () => renderLogAdmin()], plog: ['aplog', () => renderPlayLog()], check: ['achk', () => renderCheck()], test: ['atest', () => renderSelfTest()], learn: ['alearn', () => renderLearn()] };
const adminDraw = () => ATABS[adminTab][1]();
$('#atabs').addEventListener('click', e => {
  const b = e.target.closest('[data-at]'); if (!b) return; adminTab = b.dataset.at;
  document.querySelectorAll('#atabs [data-at]').forEach(x => x.classList.toggle('on', x === b));
  for (const [k, [id]] of Object.entries(ATABS)) $('#' + id).hidden = k !== adminTab;
  adminDraw();
});

/* ========== カード一覧 ========== */
function renderCards() {
  acF.draw($('#cfw')); const list = acF.apply(DB), el = $('#clist'), grid = acView === 'grid', more = list.length > cardMax ? `<button class="w100 span-all" id="cmore">もっと見る（残り${list.length - cardMax}種類）</button>` : '';
  $('#ccount').textContent = `${list.length} / ${DB.length} 種類`; $('#mstat').innerHTML = msHTML(); $('#accols').hidden = !grid; $('#accols').innerHTML = colSelHTML(acCols);
  document.querySelectorAll('#acv [data-av]').forEach(b => b.classList.toggle('on', b.dataset.av === acView));
  el.className = grid ? 'cgrid' : 'clist'; if (grid) setCols(el, acCols);
  el.innerHTML = list.slice(0, cardMax).map(c => (grid ? cardTile(c, 'data-edit', acCols, c.edited ? '<span class="acnew">未公開</span>' : '') : `<div>${cardInfo(c)}<div class="row mt4"><button data-edit="${esc(c.id)}">編集</button></div></div>`)).join('') + more || '<p class="mute span-all">該当するカードがありません。</p>';
}
$('#acv').addEventListener('click', e => { const b = e.target.closest('[data-av]'); if (b) { acView = b.dataset.av; store.set('acView', acView); renderCards(); } });
$('#accols').addEventListener('click', e => { const b = e.target.closest('[data-cols]'); if (b) { acCols = +b.dataset.cols; store.set('acCols', acCols); renderCards(); } });
$('#clist').addEventListener('click', e => { if (e.target.id === 'cmore') { cardMax += 120; return renderCards(); } });
document.addEventListener('click', e => { const b = e.target.closest('[data-edit]'); if (b) editCard(b.dataset.edit); });
$('#cadd').addEventListener('click', () => editCard());
$('#cio').addEventListener('click', ioDlg);
function putCard(c, more = { ok: 1, miss: undefined }) { setEnt(c.id, { ...ENT[c.id], l: cardLine(c), ...more }); }
async function shrinkImg(f) { const b = await createImageBitmap(f), c = document.createElement('canvas'), s = Math.min(1, 480 / b.width); c.width = b.width * s; c.height = b.height * s; c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); return new Promise(r => c.toBlob(r, 'image/jpeg', 0.85)); }
const moveMsg = t => { openDlg(`<p role="status">${esc(t)}</p><button value="x" class="pri">閉じる</button>`); };
async function moveOut() {
  const names = [...new Set(Object.values(ENT).map(e => e.img).filter(okImgName))], imgs = {}; let i = 0;
  try {
    for (const k of names) {
      if (i++ % 10 === 0) moveMsg(`画像を集めています… ${i} / ${names.length}`);
      const b = (await idb('readonly', s => s.get(k)).catch(() => null)) || (await SB.download(CFG.game + '/img/' + k));
      imgs[k] = await new Promise((ok, ng) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = () => ng(r.error); r.readAsDataURL(b); });
    }
    const cards = Object.fromEntries(Object.entries(ENT).map(([id, { up, ...e }]) => [id, e]));
    saveFile(`${CFG.game}-move-${today()}.json`, new Blob([JSON.stringify({ app: MOVE_APP, v: 1, cards, decks: PRESETS, imgs })], { type: 'application/json' }));
    moveMsg(`カード${DB.length}種類・画像${names.length}枚・はじめのデッキ${PRESETS.length}個を書き出しました。もう片方の管理者用アプリの「取り込み / 書き出し」で読み込んでください。`);
  } catch (e) { moveMsg('書き出せませんでした。電波のよいところで、もう一度試してください。'); }
}
async function moveIn(f) {
  if (f.size > 80 * 1024 * 1024) return moveMsg('ファイルが大きすぎます。');
  moveMsg('読み込んでいます…'); let D;
  try { D = JSON.parse(await f.text()); if (D.app !== MOVE_APP || !D.cards || typeof D.cards !== 'object' || !D.imgs || typeof D.imgs !== 'object') throw 0; } catch { return moveMsg(CFG.name + 'の引っ越しファイルではありません。'); }
  let n = 0, m = 0; const bad = [], L = Object.entries(D.cards).slice(0, 3000);
  for (const [id, x] of L) {
    if (!okEnt(id, x)) { bad.push(id.slice(0, 20)); continue; }
    const e = Object.fromEntries(MOVE_KEYS.filter(k => x[k] !== undefined).map(k => [k, x[k]]));
    if (e.img && !(MA.cards[id]?.img === e.img)) {
      try {
        const s = atob(String(Object.hasOwn(D.imgs, e.img) ? D.imgs[e.img] : '')), buf = Uint8Array.from(s, c => c.charCodeAt(0)); if (await sha256Hex(buf) !== e.img.slice(0, 64)) throw 0;
        const b = new Blob([buf], { type: imgType(e.img) }); await idb('readwrite', s => { s.put(b, e.img); }); showImg(id, e.img, b); e.up = 1; m++;
      } catch { bad.push(id + ' の画像'); if (ENT[id]?.img) { e.img = ENT[id].img; if (ENT[id].up) e.up = 1; } else delete e.img; }
    }
    setEnt(id, e); n++;
  }
  const decks = (Array.isArray(D.decks) ? D.decks : []).filter(okPreset).slice(0, 50).map(d => ({ id: d.id.slice(0, 40), n: d.n.slice(0, 40), cards: d.cards }));
  if (decks.length) DR.decks = canon(decks) === canon(MA.decks) ? undefined : decks;
  saveDR(); buildDB(); adminDraw();
  moveMsg(`カード${n}種類・画像${m}枚・はじめのデッキ${decks.length}個を下書きに入れました。「公開」タブの「マスタに公開」で全員に届きます。${bad.length ? `読み込めなかったもの（${bad.length}）：${bad.slice(0, 10).join('、')}` : ''}`);
}
let stId = 0;

/* ========== プレイ学習（みんなの対戦の記録）========== 記録の中身（デッキ名・名前など）は本人が書いた文字＝データ */
let LRN = [];
$('#alearn').addEventListener('click', async e => {
  const b = e.target.closest('[data-ln]'); if (!b) return; const a = b.dataset.ln;
  if (a === 'out') saveFile(`${CFG.game}-learn-${today()}.json`, new Blob([JSON.stringify({ app: CFG.game + 'room-learn', v: 1, games: LRN })], { type: 'application/json' }));
  if (a === 'purge') confirmDlg(`${LRN.length}試合の記録を全部消しますか？元に戻せません。`, async () => { try { await SB.rpc(CFG.game + '_learn_purge', {}); toast('消しました'); } catch { toast('消せませんでした'); } renderLearn(); });
  if (a === 'see') { // 種と手の並びから、もう一度動かしてログを作る
    const g = LRN[b.dataset.i]; let t = [];
    try { const L = g.log.slice(), X = new Game({ decks: g.decks, names: g.names.map(n => String(n).slice(0, 12)), seed: g.seed, first: g.first }, Object.fromEntries(g.cards.map(parseCardLine).map(c => [c.id, c])), { ask: () => (L.length ? L.shift()[0] : Promise.reject(new Error('ここまで'))) }); await X.play().catch(() => {}); t = X.log; } catch {}
    openDlg(`<h3>${esc(g.dn[0])} 対 ${esc(g.dn[1])}</h3><div class="hlog hlb">${t.map(x => `<div class="p${+x.p}">${esc(x.t)}</div>`).join('') || '再現できませんでした'}</div><button value="x" class="pri">閉じる</button>`);
  }
});

/* 文字をコピーする（できない時は、選んでコピーできる画面を出す） */
async function copyText(t, done = 'コピーしました') {
  try { await navigator.clipboard.writeText(t); toast(done); }
  catch (e) { openDlg(`<p>コピーできなかったので、ここから選んでコピーしてください。</p><textarea rows="6" readonly>${esc(t)}</textarea><button value="x">閉じる</button>`); }
}
