/* デッキを組むカードゲームの共通部分 — d-import.js（管理者用だけ）：公式カードの取り込み（読み取り結果の確認 → 下書きに入れる）
 * ゲームごとの import.js が、ブックマークレット（bmURL）・1枚の読み取り（fromOfficial）と、下の IMP を用意する
 *   { app: データの印, title, url, link: 公式ページの名前, open・save: 手順の文, field: くらべる項目, val(k, c): 項目の見せ方, bad(c): 数字がおかしい時の文, bm: いまのブックマークレットの版,
 *     keepFx: 登録ずみの効果コードを優先するか, more(x, m): 一緒に入れる項目, plan(x, ex, E, P)・head(P, j)・lists(P)・done(): 画面に足すもの } */
/* ---- ブックマークレットの共通部分（公式ページの上で動く） ----
 * 各ゲームの import.js の本体に、この関数をそのまま渡す（bmMake）。文字にして URL にするので、外のものは使わない。行コメントも使わず、文は ; で終える。
 * o … { id: 画面の id, name: ゲームの名前, path: 公式ページの場所, link・ask: ちがうページで押した時の言葉, app: ファイルの名前, bg・ink・hot・hotInk・cold: 色 }
 * 使う順：K = kit(o)（もう出ている時・ちがうページの時は null）→ K.box に入力欄を足す → K.start(run)。run の中は K.begin → 集める → K.finish */
function bmKit(o) {
  var OLD = document.getElementById(o.id); if (OLD) { OLD.remove(); return null; }
  var K = { stop: false }, IW = 480, out = '', count = 0, run = null, FN = o.app + '-cards.json';
  var box = K.box = document.createElement('div'); box.id = o.id;
  box.style.cssText = 'position:fixed;z-index:2147483647;right:12px;bottom:12px;width:min(340px,calc(100vw - 24px));max-height:calc(100vh - 24px);overflow:auto;background:' + o.bg + ';color:' + o.ink + ';border-radius:14px;padding:16px;font:15px/1.6 sans-serif;box-shadow:0 6px 30px #000a;text-align:left';
  var el = K.el = function (tag, text, css) { var e = document.createElement(tag); if (text) { e.textContent = text; } if (css) { e.style.cssText = css; } return e; };
  var BT = 'min-height:44px;padding:6px 14px;margin:8px 8px 0 0;border:0;border-radius:8px;font:bold 15px sans-serif;cursor:pointer;';
  var btn = function (text, hot, fn) { var b = el('button', text, BT + (hot ? 'background:' + o.hot + ';color:' + o.hotInk : 'background:' + o.cold + ';color:#fff')); b.type = 'button'; b.onclick = fn; return b; };
  var msg = K.msg = el('div', '', 'margin-top:10px'), act = el('div'); msg.setAttribute('role', 'status');
  var say = K.say = function (t) { msg.textContent = t; };
  box.append(el('b', o.name + ' カード取り込み', 'display:block;font-size:17px'));
  document.body.append(box);
  if (location.hostname !== 'www.takaratomy.co.jp' || location.pathname.indexOf(o.path) !== 0) {
    var a = el('a', o.link, 'color:' + o.hot + ';font-weight:bold'); a.href = 'https://www.takaratomy.co.jp' + o.path.replace(/\/?$/, '/');
    box.append(el('div', o.ask), a, el('br'), btn('閉じる', false, function () { box.remove(); }));
    return null;
  }
  K.row = function (type, name, label, on) { var l = el('label', '', 'display:flex;gap:8px;align-items:center;min-height:36px;color:' + o.ink), i = document.createElement('input'); i.type = type; i.name = name; i.checked = on; i.style.cssText = 'width:20px;height:20px;flex:none;appearance:auto;opacity:1;position:static;margin:0'; l.append(i, el('span', label)); box.append(l); return i; };
  K.shrink = async function (u) {
    var r = await fetch(u); if (!r.ok) { throw new Error(r.status); }
    var b = await createImageBitmap(await r.blob()), s = Math.min(1, IW / b.width), v = document.createElement('canvas');
    v.width = Math.round(b.width * s); v.height = Math.round(b.height * s); var x = v.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(b, 0, 0, v.width, v.height);
    return v.toDataURL('image/jpeg', 0.85);
  };
  var file = function () { var d = document.createElement('a'), u = URL.createObjectURL(new Blob([out], { type: 'application/json' })); d.href = u; d.download = FN; document.body.append(d); d.click(); d.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 60000); say('ファイル「' + FN + '」を保存しました。'); };
  var copy = async function () { try { await navigator.clipboard.writeText(out); say(count + '枚をコピーしました。' + o.name + 'に貼り付けてください。'); } catch (e) { say('コピーできませんでした。「ファイルに保存」を使ってください。'); } };
  var shut = function () { return btn('閉じる', false, function () { K.stop = true; box.remove(); }); };
  var menu = function () { act.replaceChildren(btn('カードを集める', true, async function () { try { await run(); } catch (e) { say('うまくいきませんでした：' + e.message); menu(); } }), shut()); };
  K.start = function (f) { run = f; box.append(act, msg); menu(); };
  K.begin = function () { K.stop = false; act.replaceChildren(btn('やめる', false, function () { K.stop = true; })); };
  K.halt = function () { if (K.stop) { say('やめました。'); menu(); } return K.stop; };
  /* L：集めたカード / more：いっしょに入れる印 / note：枚数のうしろに足す言葉 / pic：画像も入れたか */
  K.finish = function (L, more, note, pic) {
    L.sort(function (a, b) { return a.no < b.no ? -1 : a.no > b.no ? 1 : 0; });
    count = L.length; out = JSON.stringify(Object.assign({ app: o.app, v: 2 }, more, { at: new Date().toISOString(), cards: L }));
    say(count + '枚を集めました（' + (out.length / 1048576).toFixed(1) + 'MB' + note + '）。' + (pic ? 'ファイルに保存して、' : 'コピーかファイル保存をして、') + o.name + 'で取り込んでください。');
    act.replaceChildren.apply(act, (pic ? [] : [btn('コピー', true, copy)]).concat([btn('ファイルに保存', pic, file), btn('もう一度', false, function () { say(''); menu(); }), shut()]));
  };
  return K;
}
const bmMake = f => 'javascript:' + encodeURIComponent(`(${f})(${bmKit});void 0`);

const str = (v, n) => String(v ?? '').normalize('NFC').replace(/[|\r\n]/g, ' ').trim().slice(0, n), arr = v => (Array.isArray(v) ? v : [v]).map(x => str(x, 80)).filter(Boolean).slice(0, 12);
function planImport(text) {
  const j = JSON.parse(text); if (!j || j.app !== IMP.app || !Array.isArray(j.cards)) throw new Error(CFG.name + '用のブックマークレットのデータではありません');
  const P = { add: [], diff: [], same: 0, fx: [], ja: [], bad: [], all: [], gone: [], j }, got = new Map(), used = new Set(), nos = new Map();
  /* 番号＋レアリティで1枚。レアリティがまとまっている前の形のデータは、ここで分ける（絵は同じものになる） */
  const L = j.cards.slice(0, 5000).filter(o => o && typeof o === 'object').flatMap(o => { const r = [...new Set(arr(o.rar).map(rarStr).filter(Boolean))]; return (r.length ? r : ['']).map(r => ({ o, r, no: str(o.no, 24).toUpperCase() })); }).sort((a, b) => (a.no < b.no ? -1 : a.no > b.no ? 1 : byRar(a.r, b.r)));
  const idFor = (no, r) => sibs(no).find(i => (rarStr(strs(ENT[i].rar)[0]) || r) === r && !used.has(i)) || (!ENT[no] && !used.has(no) ? no : `${no}_${r}`);
  for (const { o, r, no } of L) {
    const was = got.get(no + '|' + r); if (was) { if (!was.img) was.img = o.img; continue; }
    const x = fromOfficial({ ...o, rar: r ? [r] : [] }), c = x.c, e = [...(IMP.bad(c) ? [IMP.bad(c)] : []), ...cardErr(c).filter(t => !(x.rc && t.startsWith('種族')))]; if (e.length) { P.bad.push(`${c.id} ${c.n}：${e[0]}`); continue; }
    c.id = idFor(no, r); used.add(c.id); got.set(no + '|' + r, x); (nos.get(no) || nos.set(no, []).get(no)).push(c.id);
    const ex = BY[c.id], E = ENT[c.id];
    if (!ex) { P.add.push(x); x.from = sibs(no).find(i => ENT[i].ok); if (x.miss.length && !x.from) P.fx.push(x); }
    else {
      x.dif = Object.keys(IMP.field).filter(k => ex[k] !== c[k]); if (x.dif.length) P.diff.push(x); else P.same++;
      if ((!E.ok || x.fix) && (normFx(ex.fx) !== normFx(c.fx) || (!IMP.keepFx && canon(E.miss || []) !== canon(x.miss)))) { x.keep = true; if (x.miss.length || IMP.keepFx) P.fx.push(x); }
    }
    IMP.plan?.(x, E, P); P.all.push(x);
  }
  /* レアリティごとに集めたデータ（v2）にないレアリティは、前の形を分けた時にできたものなので消す（検索結果だけのデータ part の時は、消さない） */
  if (j.v >= 2 && !j.part) for (const [no, ids] of nos) for (const i of sibs(no)) if (i.includes('_') && !ids.includes(i)) P.gone.push(i);
  P.decks = (Array.isArray(j.decks) ? j.decks : []).filter(okPreset).slice(0, 50).map(d => ({ id: d.id.slice(0, 40), n: d.n.slice(0, 40), cards: d.cards })); // はじめのデッキも一緒に入っていれば足す
  if (!P.all.length && !P.bad.length) throw new Error('カードが入っていません'); return P;
}
async function applyImport(P, fix, say) {
  let pics = 0, ng = 0, i = 0;
  const put = (c, x, miss = x.miss) => putCard(c, { ok: x.fix ? 1 : undefined, ...(x.rc ? { rc: x.rc } : {}), miss: miss.length ? miss : undefined });
  for (const x of P.add) if (x.from && !x.fix) { const s = ENT[x.from]; putCard({ ...x.c, fx: BY[x.from].fx }, { ok: 1, rc: s.rc }); } else put(x.c, x); // 手で直した番号の別レアリティは、直した内容を引きつぐ
  for (const x of P.diff) if (fix) put({ ...x.c, fx: BY[x.c.id].fx }, x);
  for (const x of P.all) if (x.keep) { // 手で直していない効果：いまの読み取り方に合わせて新しくする（keepFx のゲームは、登録ずみを残して確認に出す）
    if (!IMP.keepFx) put({ ...(fix ? x.c : BY[x.c.id]), fx: x.c.fx }, x); else if (!(fix && x.dif.length)) put(BY[x.c.id], x, x.miss.length ? x.miss : ['登録ずみの効果コードと、公式の文の読み取りがちがいます']);
  }
  for (const x of P.all) { const id = x.c.id, m = ENT[id], t = x.meta; setEnt(id, { ...m, tx: x.tx || m.tx, kana: t.kana || m.kana, rar: t.rar.length ? t.rar : m.rar, set: [...new Set([...strs(m.set), ...t.set])], il: t.il?.length ? t.il : m.il, ...IMP.more?.(x, m) }); }
  for (const id of P.gone) { setEnt(id, null); hideImg(id); }
  for (const x of P.all) {
    if (++i % 10 === 0) { say(`取り込んでいます… ${i} / ${P.all.length}`); await new Promise(r => setTimeout(r)); }
    const g = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(typeof x.img === 'string' ? x.img : ''); if (!g) continue;
    try { if (await putImg(x.c.id, new Blob([Uint8Array.from(atob(g[2]), c => c.charCodeAt(0))], { type: g[1] }))) pics++; } catch { ng++; }
  }
  if (P.decks.length) { const L = [...PRESETS.filter(d => !P.decks.some(x => x.id === d.id)), ...P.decks]; DR.decks = canon(L) === canon(MA.decks) ? undefined : L; }
  saveDR(); buildDB(); return { pics, ng };
}
/* 取り込みの画面（取り込み / 書き出し の中） */
const officialH = () => !IMP.url ? '' : `<div class="box"><h3 class="mb6">${IMP.title}から取り込む</h3><ol class="ol"><li>「ブックマークレットをコピー」を押し、ブラウザのブックマーク（お気に入り）のURL欄に貼り付けて保存します。${IMP.bm ? '前に登録したものも、入れかえてください（12/25に新しくしました）。' : '最初の1回だけです。'}</li><li><a href="${IMP.url}" target="_blank" rel="noopener">${IMP.link}</a>${IMP.open}</li><li>${IMP.save}</li></ol>
<div class="row"><button type="button" id="iobm">ブックマークレットをコピー</button></div><label>コピーした内容を貼り付け<textarea id="o-t" rows="3" spellcheck="false"></textarea></label><label>または、保存したファイル<input type="file" id="o-f" accept=".json,application/json"></label><button type="button" class="hot" id="ioread">中身を確認する</button><p id="o-m" class="m0" role="status"></p></div>`;
const wait1 = () => new Promise(r => setTimeout(r, 30)); // 「読んでいます」を先に描かせる
async function readOfficial(b) {
  const f = $('#o-f').files[0], msg = (t, bad) => { const m = $('#o-m'); if (m) { m.textContent = t; m.className = bad ? 'bad m0' : 'm0'; } }; let P; b.disabled = true; msg('読んでいます…'); await wait1();
  try { const t = f ? await f.text() : $('#o-t').value.trim(); if (!t) throw new Error('貼り付けるか、ファイルを選んでください'); P = planImport(t); msg(''); } catch (e) { console.warn(e); return msg(e instanceof SyntaxError ? 'データが途中で切れているか、形がちがいます' : '読み込めませんでした：' + e.message, true); } finally { b.disabled = false; }
  const li = (h, L) => (L.length ? `<b>${h}（${L.length}）</b><div class="mute fs13">${L.slice(0, 40).join('<br>')}${L.length > 40 ? '<br>ほか' : ''}</div>` : ''), nm = x => esc(`${noOf(x.c.id)} ${x.meta.rar.join('')} ${x.c.n}`), ims = P.all.filter(x => x.img).length, one = L => oneNo(L, x => x.c.id);
  openDlg(`<h3>取り込む内容</h3><p>${new Set(P.all.map(x => noOf(x.c.id))).size}種類・レアリティ別に<b>${P.all.length}</b>枚<br>新しいカード<b>${P.add.length}</b>・登録ずみと同じ<b>${P.same}</b>・ちがいあり<b>${P.diff.length}</b>${ims ? `・画像<b>${ims}</b>枚` : ''}${P.decks.length ? `<br>はじめのデッキ：${P.decks.map(d => esc(d.n)).join('、')}` : ''}${IMP.head?.(P) || ''}</p>${IMP.bm && P.j.at && !(P.j.bm >= IMP.bm) ? '<p class="bad">古いブックマークレットで集めたデータのようです。レアリティごとの絵が入っていないことがあります。「ブックマークレットをコピー」から、ブックマークのURLを入れかえて、集め直してください。</p>' : ''}${li('新しいカード', P.add.map(nm))}${li('登録ずみとちがうところ', P.diff.map(x => `${nm(x)}：${x.dif.map(k => esc(`${IMP.field[k]} ${IMP.val(k, BY[x.c.id])}→${IMP.val(k, x.c)}`)).join('、')}`))}${P.diff.length ? '<label class="ckl"><input type="checkbox" id="o-x" checked>公式の内容に合わせる</label>' : ''}${li('日本語訳の確認が必要', one(P.ja).map(nm))}${li(IMP.fxName || '効果の確認が必要', one(P.fx).map(nm))}${li('公式にないレアリティ（消します）', P.gone.map(i => esc(`${noOf(i)} ${BY[i].rar} ${BY[i].n}`)))}${li('取り込めないカード', P.bad.map(esc))}<div class="row"><button type="button" class="hot" id="o-ok">取り込む</button><button value="x">やめる</button></div>`);
  $('#o-ok').onclick = async e => {
    const b = e.target, stay = e => e.preventDefault(); b.disabled = true; b.textContent = '取り込んでいます…'; dlg.addEventListener('cancel', stay); await wait1();
    let r; try { r = await applyImport(P, $('#o-x')?.checked, t => (b.textContent = t)); } catch (x) { console.warn(x); return openDlg(`<p class="bad">取り込みの途中で止まりました：${esc(x.message)}</p><button value="x" class="pri">閉じる</button>`); } finally { dlg.removeEventListener('cancel', stay); }
    adminDraw(); const nc = needCheck().length;
    openDlg(`<p>この端末の下書きに取り込みました。新しいカードは${P.add.length}枚${r.pics ? `、新しい画像は${r.pics}枚` : ''}です。</p>${drN() ? '<p>公開すると、スマホやほかの人のアプリにも届きます。</p>' : '<p>公開中の内容と同じなので、公開しなくて大丈夫です。</p>'}${r.ng ? `<p>画像${r.ng}枚は、この端末の空きが足りないなどで保存できませんでした。</p>` : ''}${IMP.done?.() || ''}${nc ? `<p>${IMP.fxDone || '効果の確認が必要なカードが#種類あります。「点検」から直せます。'}</p>`.replace('#', nc) : ''}<div class="row">${drN() ? '<button type="button" class="hot" id="o-pub">マスタに公開</button>' : ''}<button value="x">閉じる</button></div>`);
    if ($('#o-pub')) $('#o-pub').onclick = publish;
  };
}
