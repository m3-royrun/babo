/* おとるーむ — admin.js（管理者用だけ）：カードの編集・画像・公開・引っ越しファイル・点検・自己テスト
 * 直した内容はまずこの端末の下書き（DR）に入り、「マスタに公開」で全員に届く。書き込めるのは管理者だけ（Supabase の関数で守っている） */
let adminTab = 'cards';
const ATABS = { cards: ['acards', () => renderCards()], pub: ['apub', () => renderPublish()], log: ['alog', () => renderLogAdmin()], plog: ['aplog', () => renderPlayLog()], check: ['achk', () => renderCheck()], test: ['atest', () => renderSelfTest()] };
const adminDraw = () => ATABS[adminTab][1]();
$('#atabs').addEventListener('click', e => { const b = e.target.closest('[data-at]'); if (!b) return; adminTab = b.dataset.at; document.querySelectorAll('#atabs [data-at]').forEach(x => x.classList.toggle('on', x === b)); for (const [k, [id]] of Object.entries(ATABS)) $('#' + id).hidden = k !== adminTab; adminDraw(); });

/* ---- 下書き ---- */
const saveDR = () => { store.set('draft', DR); if (canon(store.get('draft', null)) !== canon(DR)) toast('下書きをこの端末に保存できませんでした。先に公開してください'); drawBack(); drawBoard(); };
const drN = () => Object.keys(DR.cards).length + (DR.back !== undefined ? 1 : 0) + (DR.board !== undefined ? 1 : 0);
function setEnt(id, e) { if (e) e = pickKeys(e); if (e ? MA.cards[id] && canon(pickKeys(MA.cards[id])) === canon(e) : !MA.cards[id]) delete DR.cards[id]; else DR.cards[id] = e; }
const msHTML = () => { const n = drN(), un = DB.filter(c => !c.e.ok).length; return `<span class="tag">公開中の版 ${MA.version}</span><span class="tag">カード${DB.length}種類</span>${un ? `<span class="tag">見くらべがまだ ${un}種類</span>` : ''}${n ? `<span class="tag kw">未公開の変更 ${n}件</span>` : ''}`; };

/* ---- 一覧と編集 ---- */
function renderCards() { drawBoard(); $('#mstat').innerHTML = msHTML(); $('#clist').innerHTML = DB.map(c => cardRow(c, 'data-edit')).join('') || '<p class="mute">カードがありません。</p>'; }
$('#clist').addEventListener('click', e => { const b = e.target.closest('[data-edit]'); if (b) editCard(b.dataset.edit); });
$('#cadd').addEventListener('click', () => editCard()); $('#cio').addEventListener('click', ioDlg);
const helpH = () => `<details class="rl"><summary>効果コードの書き方</summary><p>「条件&gt;動き;動き」の形です。前から順に働きます。例：<code>hand3&gt;draw2</code>＝手札が3枚以下なら2枚引く、<code>dis1;dmg3</code>＝1枚捨てて3ダメージ</p>${[['条件', CONDS], ['動き', ACTS], ['覚醒条件', AWAKE]].map(([h, T]) => `<b>${h}</b><table class="ltab">${Object.entries(T).map(([k, f]) => `<tr><td><code>${k}${NONUM.includes(k) ? '' : 1}</code></td><td class="tl">${esc(f(1))}</td></tr>`).join('')}</table>`).join('')}</details>`;
const FORM = { // 種類ごとの入力欄 [項目, 見出し, 形]
  A: [['at', '属性', ATN], ['no', '数字', 'n1,6'], ['q', '山札の枚数', 'n0,30'], ['c1', '起動：必要エネルギー', 'n0,9'], ['f1', '起動：効果コード', 'c'], ['x1', '起動：効果の文', 't'], ['c2', '強化：必要エネルギー', 'n0,9'], ['f2', '強化：効果コード（強化が無いカードは空）', 'c'], ['x2', '強化：効果の文', 't']],
  X: [['q', '山札の枚数', 'n0,30'], ['x1', '効果の文', 't']], G: [['f1', '効果コード', 'c'], ['x1', '効果の文', 't']],
  M: [['sp', '速度', 'n0,999'], ['lv', '難易度', 'n1,5'], ['f1', '覚醒前：効果コード', 'c'], ['x1', '覚醒前：効果の文', 't'], ['p1', '覚醒前：永続効果', { '': 'なし', ...PASS }], ['aw', '覚醒条件コード', 'c'], ['ax', '覚醒条件の文', 't'], ['n2', '覚醒後の名前', 's'], ['f2', '覚醒後：効果コード', 'c'], ['x2', '覚醒後：効果の文', 't'], ['p2', '覚醒後：永続効果', { '': 'なし', ...PASS }]],
};
function editCard(id, t = 'A') {
  const c = id ? { ...ENT[id] } : { t, n: '', at: 'K', no: 1, q: 4, sp: 0, lv: 1 }, F = FORM[c.t], base = !!MA.cards[id];
  const fld = ([k, l, f]) => { const v = c[k] ?? ''; return typeof f === 'object' ? `<label>${l}<select id="e-${k}">${Object.entries(f).map(([a, b]) => `<option value="${a}"${a === v ? ' selected' : ''}>${esc(b)}</option>`).join('')}</select></label>` : f === 't' ? `<label class="w2">${l}<textarea id="e-${k}" rows="2" maxlength="400" placeholder="空なら、効果コードから作った説明が出ます">${esc(v)}</textarea></label>` : f[0] === 'n' ? `<label>${l}<input id="e-${k}" type="number" min="${f.slice(1).split(',')[0]}" max="${f.split(',')[1]}" value="${esc(v)}"></label>` : `<label class="w2">${l}<input id="e-${k}" maxlength="${f === 's' ? 30 : 120}" autocapitalize="off" autocomplete="off" spellcheck="false" value="${esc(v)}"></label>`; };
  openDlg(`<h3>${id ? 'カードを編集' : '新しいカード'}</h3><div class="efm"><label>ID<input id="e-id" maxlength="20" autocapitalize="off" value="${esc(id || '')}"${id ? ' readonly' : ''}></label><label>種類<select id="e-t"${id ? ' disabled' : ''}>${Object.entries(TYN).map(([a, b]) => `<option value="${a}"${a === c.t ? ' selected' : ''}>${b}</option>`).join('')}</select></label><label class="w2">名前<input id="e-n" maxlength="30" value="${esc(c.n)}"></label>${F.map(fld).join('')}
<label class="w2">カード画像${c.t === 'M' ? '（覚醒前）' : ''}<input type="file" id="e-img" accept="image/*"></label>${c.t === 'M' ? '<label class="w2">カード画像（覚醒後）<input type="file" id="e-img2" accept="image/*"></label>' : ''}</div><label class="ckl"><input type="checkbox" id="e-ok"${c.ok ? ' checked' : ''}>実物のカードと見くらべて、内容が正しいことを確認した</label><div id="e-out" class="ctext"></div>${helpH()}
<div class="row"><button type="button" class="hot" id="e-go">下書きに保存</button><button value="x">やめる</button>${id && id in DR.cards ? `<button type="button" class="ng" id="e-rs">${base ? '公開中の内容に戻す' : '削除'}</button>` : ''}${base ? '<button type="button" class="ng" id="e-rm">削除</button>' : ''}</div>`);
  const get = () => { const o = { ...c, n: $('#e-n').value.trim(), ok: $('#e-ok').checked ? 1 : undefined }; for (const [k, , f] of F) { const v = $('#e-' + k).value.trim(); o[k] = v === '' ? undefined : f[0] === 'n' && typeof f === 'string' ? +v : v; } if (c.t === 'A' && !o.f2) { o.c2 = undefined; } return pickKeys(o); };
  const nid = () => $('#e-id').value.trim(), pv = () => { const g = get(), e = cardErr(nid(), g); $('#e-out').innerHTML = e.length ? `<span class="bad">${e.map(esc).join('<br>')}</span>` : ['1', '2'].map(k => (g['f' + k] ? `・${esc(descFx(g['f' + k]))}` : '')).filter(Boolean).join('<br>') || '効果コードがまだありません（対戦では使えないカードになります）'; return e; };
  const done = t => { saveDR(); buildDB(); dlg.close(); adminDraw(); loadImgs(); if (t) toast(t); }; dlgf.oninput = pv; pv();
  if (!id) $('#e-t').onchange = e => editCard(null, e.target.value);
  $('#e-go').onclick = async () => {
    if (pv().length) return toast('赤い文字のところを直してください'); const i = nid(), g = get(); if (!id && ENT[i]) return toast('そのIDはもう使われています');
    try { for (const k of ['img', 'img2']) { const f = $('#e-' + k)?.files[0]; if (f) g[k] = await keepImg(await shrinkImg(f)); } } catch { return toast('画像を読み込めませんでした'); }
    setEnt(i, g); done('下書きに保存しました');
  };
  if ($('#e-rs')) $('#e-rs').onclick = () => { delete DR.cards[id]; done(); }; if ($('#e-rm')) $('#e-rm').onclick = () => confirmDlg(`《${c.n}》を消しますか？公開すると、全員のアプリから消えます。`, () => { setEnt(id, null); saveDR(); buildDB(); adminDraw(); });
}
async function shrinkImg(f) { const b = await createImageBitmap(f), c = document.createElement('canvas'), s = Math.min(1, 480 / b.width); c.width = Math.round(b.width * s); c.height = Math.round(b.height * s); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); return new Promise((r, x) => c.toBlob(o => (o ? r(o) : x()), 'image/jpeg', 0.86)); }
async function keepImg(blob) { const key = `${await sha256Hex(await blob.arrayBuffer())}.jpg`; await idb('readwrite', s => { s.put(blob, key); }); return key; } // 名前は中身の sha256。送るのは公開の時

/* ---- 舞台の絵（対戦画面の「狂 ↔ 煌」のゲージの背景）。横長の盤の写真を、そのままの形で使う ---- */
function drawBoard() {
  let el = $('#bdbox'); if (!el) { el = document.createElement('div'); el.id = 'bdbox'; el.className = 'box backbox bdbox'; $('#clist').before(el); el.addEventListener('change', e => e.target.files?.[0] && pickBoard(e.target.files[0])); el.addEventListener('click', e => { if (e.target.id === 'bddel') confirmDlg('舞台の絵を外しますか？公開すると、全員のゲージがもとのデザインに戻ります。', () => setBoard(null)); }); }
  const on = !!IMG['@board'];
  el.innerHTML = `<b>舞台の絵</b>${DR.board !== undefined ? ' <span class="tag kw">未公開</span>' : ''}<p class="mute fs13 m0">対戦画面の「狂 ↔ 煌」のゲージの背景です（丸が9つ並ぶ盤の、横長の写真）。</p>${on ? `<div class="bdpv" role="img" aria-label="いまの舞台の絵" style="${imgCss('@board')}"></div>` : ''}<div class="row mt4"><label class="filebtn">端末から画像を選ぶ<input type="file" accept="image/*"></label>${on ? '<button type="button" class="ng" id="bddel">外す</button>' : ''}</div>`;
}
async function pickBoard(f) {
  try {
    if (f.size > 40 * 1024 * 1024) return toast('画像が大きすぎます（40MBまで）'); const b = await createImageBitmap(f); if (b.width < b.height * 3) return toast('横長の画像（横が縦の3倍以上）を選んでください');
    const c = document.createElement('canvas'), s = Math.min(1, 1000 / b.width); c.width = Math.round(b.width * s); c.height = Math.round(b.height * s); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); await setBoard(await new Promise((r, x) => c.toBlob(o => (o ? r(o) : x()), 'image/jpeg', 0.86)));
  } catch { toast('画像を読み込めませんでした。ほかの画像で試してください'); }
}
async function setBoard(blob) { const key = blob ? await keepImg(blob) : ''; DR.board = key === (MA.board || '') ? undefined : key; saveDR(); await loadImgs(); adminDraw(); toast(blob ? '舞台の絵を下書きに入れました' : '舞台の絵を外しました（下書き）'); }

/* ---- 公開 ---- */
function renderPublish() {
  const n = drN(); $('#apub').innerHTML = `<div class="box"><h3 class="mb6">マスタに公開</h3><p class="mb6">${msHTML()}</p><p class="mute fs14">カードを直すと、まずこの端末の下書きに入ります。「マスタに公開」を押すと、全員のアプリに届きます。</p><div class="row"><button type="button" class="hot" id="pbgo"${n ? '' : ' disabled'}>${n ? 'マスタに公開' : '公開ずみ ✓'}</button>${n ? '<button type="button" class="ng" id="pbdrop">下書きを捨てる</button>' : ''}</div></div>`;
}
$('#apub').addEventListener('click', e => { if (e.target.id === 'pbgo') publish(); if (e.target.id === 'pbdrop') confirmDlg('まだ公開していない変更を、全部捨てますか？元に戻せません。', () => { DR = { cards: {} }; saveDR(); buildDB(); loadImgs(); renderPublish(); }); });
let pubBusy = false;
async function publish() {
  if (pubBusy) return; pubBusy = true; openDlg('<h3>マスタに公開</h3><p id="pbm" role="status">準備中…</p><p class="mute">終わるまで、この画面を閉じないでください。</p>', () => false);
  const step = t => { if ($('#pbm')) $('#pbm').textContent = t; }, end = t => { openDlg(`<p>${esc(t)}</p><button value="x" class="pri">閉じる</button>`); adminDraw(); };
  try {
    if (!(await initMaster())) throw new Error('通信できません');
    const old = new Set(Object.values(MA.cards).flatMap(e => [e.img, e.img2])), todo = [...new Set(imgWant().map(x => x[1]))].filter(k => !old.has(k)); let i = 0;
    for (const k of todo) { step(`画像を送っています… ${++i} / ${todo.length}`); const b = await idb('readonly', s => s.get(k)); if (!b) throw new Error('この端末に画像がありません。もう一度付けてください'); try { await SB.upload('autorica/img/' + k, b, false); } catch (x) { if (!(x.status === 409 || /duplicate|exists/i.test(x.message))) throw x; } }
    if (DR.back) { step('カード裏面を送っています…'); await sendBack(); }
    if (DR.board) { step('舞台の絵を送っています…'); await sendBack('board'); }
    step('カードの一覧を送っています…'); const bk = { ...(backKey() ? { back: backKey() } : {}), ...(boardKey() ? { board: boardKey() } : {}) }, prev = Object.keys(MA.cards), changed = Object.keys(DR.cards), cards = { ...ENT }, ver = await SB.rpc('autorica_master_put', { p_base: MA.version, p_data: { v: 1, cards, ...bk } });
    MA = { version: +ver, cards, ...bk }; store.set('master', MA); DR = { cards: {} }; saveDR(); buildDB(); logMasterPublish(prev, changed); end(`公開しました（版 ${ver}・カード${DB.length}種類）。アプリを開き直すと届きます。`);
  } catch (e) { end(e.message === 'conflict' ? 'ちょうどほかの端末で公開されました。もう一度「マスタに公開」を押してください。' : e.status === 403 ? '公開する権限がありません。' : `公開できませんでした：${e.message}。下書きは残っています。`); } finally { pubBusy = false; }
}

/* ---- 引っ越しファイル（開発 ⇔ 本番）。外から来たデータなので、形と画像の中身（sha256）を確かめたものだけ下書きに入れる ---- */
const moveMsg = t => openDlg(`<p role="status">${esc(t)}</p><button value="x" class="pri">閉じる</button>`);
function ioDlg() { openDlg(`<h3>取り込み / 書き出し</h3><p class="mute fs14 m0">カードの情報と画像を、1つのファイルにします。もう片方（開発・本番）の管理者用アプリで読み込んで「マスタに公開」を押すと、同じ内容になります。</p><div class="row"><button type="button" id="io-o">書き出す</button><label class="filebtn">読み込む<input id="io-i" type="file" accept=".json,application/json"></label></div><button value="x" class="pri">閉じる</button>`); $('#io-o').onclick = moveOut; $('#io-i').onchange = e => e.target.files[0] && moveIn(e.target.files[0]); }
async function moveOut() {
  try { const imgs = {}; for (const [, k] of wantAll()) { if (imgs[k]) continue; const b = (await idb('readonly', s => s.get(k)).catch(() => null)) || (await SB.download('autorica/img/' + k)); imgs[k] = await new Promise((ok, ng) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = () => ng(r.error); r.readAsDataURL(b); }); } saveFile(`autorica-move-${today()}.json`, new Blob([JSON.stringify({ app: 'autorica-move', v: 1, cards: ENT, back: backKey() || undefined, board: boardKey() || undefined, imgs })], { type: 'application/json' })); moveMsg(`カード${DB.length}種類・画像${Object.keys(imgs).length}枚を書き出しました。`); } catch (e) { moveMsg('書き出せませんでした。電波のよいところで、もう一度試してください。'); }
}
async function moveIn(f) {
  if (f.size > 40 * 1024 * 1024) return moveMsg('ファイルが大きすぎます。'); let D; try { D = JSON.parse(await f.text()); if (D.app !== 'autorica-move' || !D.cards || typeof D.cards !== 'object') throw 0; } catch { return moveMsg('おとるーむの引っ越しファイルではありません。'); }
  let n = 0; const bad = []; for (const [id, x] of Object.entries(D.cards).slice(0, 200)) {
    if (cardErr(id, x).length) { bad.push(id.slice(0, 20)); continue; } const e = pickKeys(x);
    for (const k of ['img', 'img2']) if (e[k] && MA.cards[id]?.[k] !== e[k]) try { const buf = Uint8Array.from(atob(String(D.imgs?.[e[k]] || '')), c => c.charCodeAt(0)); if (await sha256Hex(buf) !== e[k].slice(0, 64)) throw 0; await idb('readwrite', s => { s.put(new Blob([buf], { type: 'image/jpeg' }), e[k]); }); } catch { bad.push(id + 'の画像'); delete e[k]; }
    setEnt(id, e); n++;
  }
  await moveBack(D); await moveBack(D, 'board'); saveDR(); buildDB(); adminDraw(); loadImgs(); moveMsg(`カード${n}種類を下書きに入れました。「公開」タブの「マスタに公開」で全員に届きます。${bad.length ? `読み込めなかったもの：${bad.slice(0, 10).join('、')}` : ''}`);
}

/* ---- 点検・自己テスト ---- */
function renderCheck() {
  const it = (ok, t, L = []) => `<div class="urow"><div><b class="${ok ? 'okc' : 'bad'}">${ok ? '✓' : '！'} ${t}</b>${L.length ? `<p class="mute fs13 m0">${L.map(esc).join('、')}</p>` : ''}</div></div>`, un = DB.filter(c => !c.e.ok), no = DB.filter(c => (c.e.t !== 'X' && !c.e.f1) || (c.e.t === 'M' && (!c.e.f2 || !c.e.aw))), deck = DB.reduce((t, c) => t + (c.e.q || 0), 0), im = DB.filter(c => !c.e.img || (c.e.t === 'M' && !c.e.img2)), nm = L => L.map(c => c.name);
  $('#achk').innerHTML = `<div class="box">${it(deck === 58, `山札は${deck}枚（公式は58枚）`)}${it(DECKS.length === 4, `機士は${DECKS.length}人（公式は4人）`)}${it(!no.length, no.length ? `効果コードが足りないカード ${no.length}種類（対戦では使えません）` : 'すべてのカードに効果コードがあります', nm(no))}${it(!un.length, un.length ? `実物との見くらべがまだのカード ${un.length}種類` : 'すべて実物と見くらべずみです', nm(un))}${it(!im.length, im.length ? `画像のないカード ${im.length}種類` : 'すべてのカードに画像があります', nm(im))}${it(!ERRLOG.length, ERRLOG.length ? `この端末で起きたエラー ${ERRLOG.length}件` : 'エラーは起きていません', ERRLOG.slice(-10))}</div>`;
}
let stId = 0;
function renderSelfTest() {
  const o = `<option value="">ランダム</option>${DECKS.map(d => `<option value="${esc(d.id)}">${esc(d.name)}</option>`).join('')}`;
  $('#atest').innerHTML = `<div class="box"><h3 class="mb6">自己テスト（CPU同士）</h3><p class="mute fs14">CPU同士で何試合も戦わせて、効果の動きにエラーがないかと、機士ごとの勝率を見ます。</p><div class="efm"><label>機士A<select id="t-a">${o}</select></label><label>機士B<select id="t-b">${o}</select></label><label>試合数<select id="t-n"><option>50</option><option>200</option><option>500</option></select></label></div><button type="button" class="hot mt6" id="t-go"${DECKS.length > 1 ? '' : ' disabled'}>テストする</button><div id="tout" aria-live="polite" class="mt6"></div></div>`;
  $('#t-go').onclick = async e => {
    const L = DECKS.map(d => d.id), fa = $('#t-a').value, fb = $('#t-b').value, N = +$('#t-n').value, out = $('#tout'), W = {}, er = [], my = ++stId, db = structuredClone(ENT), rnd = no => { const R = L.filter(x => x !== no); return R[(Math.random() * R.length) | 0]; }; if (fa && fa === fb) return toast('同じ機士どうしは選べません'); let fw = 0, dr = 0, rd = 0, dn = 0; e.target.disabled = true;
    for (let i = 0; i < N && out.isConnected && my === stId; i++) {
      const a = fa || rnd(fb), b = fb || rnd(a), k = i % 2 ? [b, a] : [a, b], X = new Game({ kishi: k, seed: newSeedT(), names: ['A', 'B'] }, db, { ask: r => Cpu.pick(X, r, 1) });
      try { await X.play(); dn++; rd += X.round; if (X.winner === 2) dr++; else fw += X.winner === X.first; k.forEach((id, p) => { W[id] ??= [0, 0]; W[id][1]++; if (X.winner === p) W[id][0]++; }); if (X.deck.length + X.trash.length + X.out.length + X.P.reduce((t, P) => t + P.hand.length + P.ene.length + P.stage.length, 0) !== 60) er.push(`${i + 1}試合目：カードの枚数が合いません`); } catch (x) { er.push(`${i + 1}試合目：${x.message}`); }
      if (i % 10 === 9) { out.textContent = `${i + 1} / ${N}試合`; await new Promise(r => setTimeout(r)); }
    }
    e.target.disabled = false; const pc = (a, b) => Math.round((a / Math.max(1, b)) * 100), bar = (n, p) => `<div class="wbar"><span>${esc(n)}</span><i><em style="width:${p}%"></em></i><b>${p}%</b></div>`;
    out.innerHTML = Object.entries(W).map(([id, [w, n]]) => bar(card(id).name, pc(w, n))).join('') + bar('先攻', pc(fw, dn - dr)) + `<p>平均${(rd / Math.max(1, dn)).toFixed(1)}ターン・引き分け${dr}・エラー${er.length}件</p>${er.slice(0, 10).map(esc).join('<br>')}`;
  };
}
const newSeedT = () => (Math.random() * 2 ** 32) >>> 0;
