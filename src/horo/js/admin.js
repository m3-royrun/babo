/* 管理者用：カード編集・画像・取り込み/書き出し・点検・自己テスト */
const FXHELP = [['タイミング（前につけて「:」）', TIMING, k => k + ':'], ['条件（後ろに「>」、「&」でつなぐ）', { ...CONDN, req: 1 }, k => k], ['いつも働く動き', STATN, k => k], ['タイミングつきの動き', ACTN, k => k]];
const say1 = (k, v) => { try { return typeof v === 'string' ? v : v({ line: '2-5', race: '=スザク' }[k] || (k === 'cost' ? 2 : 3), 'R'); } catch { return ''; } };
const needN = v => typeof v === 'function' && v.length > 0;
VIEWS.admin = () => {
  const T = [['list', 'カード編集'], ['img', 'カード画像'], ['io', '取り込み・書き出し'], ['check', '点検・自己テスト'], ['help', '効果コードの書き方']], ed = Object.values(DR.cards).filter(Boolean).length;
  const B = {
    list: () => `<div class="row" style="margin-bottom:12px"><button class="hot" data-a="cnew">新しいカード</button><span class="mute">下書きのカード：${ed}種類。カードをタップすると編集できます。</span></div>${filterBar()}<div id="poolw">${poolH()}</div>`,
    img: () => `<p>手持ちの画像をカードに付けられます。ファイル名に番号（例：HB01-001）が入っていれば、まとめて選んでも自動で振り分けます。「マスタに公開」すると、ログインできる人のアプリに届きます。</p><div class="row"><input id="imgs" type="file" accept="image/*" multiple class="g" aria-label="カード画像を選ぶ"><button class="ng" data-a="imgclr">画像を全部外す</button></div><p style="margin-top:12px">画像つき：${Object.values(ENT).filter(e => e.img).length} / ${LIST.length}種類</p>`,
    io: () => `${officialH()}<h3>文字で書き出す・取り込む</h3><div class="row"><button data-a="expa">全カードをコピー</button><button data-a="expd">はじめからあるデッキをコピー</button></div><p class="mute">カードは「番号|名前|H か W|色 R G B|コスト|パワー|ブースト 1か0|種族|トリガー E O D L|効果コード」を1行に1枚。「DECK|名前|デッキコード」の行は、全員のアプリに「はじめから入っているデッキ」として入ります（同じ名前なら上書き）。</p><textarea id="c-io" data-keep rows="8" maxlength="200000" aria-label="取り込むデータ"></textarea><div class="row" style="margin-top:10px"><button class="hot" data-a="imp">取り込む</button></div><h3>はじめから入っているデッキ</h3><div class="lst">${PRESETS.map(d => `<div><b class="g">${esc(d.n)}</b><span class="mute">${deckN(d)}枚</span><button class="ng" data-pdel="${esc(d.id)}">外す</button></div>`).join('') || 'まだありません。'}</div>`,
    check: () => { const bad = LIST.flatMap(c => cardErr(c).map(e => `${c.id} ${c.n}：${e}`)), bd = PRESETS.filter(d => deckErr(d).length); return `<h3 style="margin-top:0">点検</h3><p>${bad.length ? bad.map(esc).join('<br>') : `${LIST.length}種類のカードに問題はありません。`}</p><p>${bd.length ? `調整が必要なデッキ：${bd.map(d => esc(d.n)).join('、')}` : 'デッキにも問題はありません。'}</p><h3>自己テスト（CPU同士）</h3><div class="row" style="align-items:end"><label class="f g">デッキA<select id="t-a">${allDecks().map(d => `<option value="${esc(d.id)}" ${d.id === 'sd01' ? 'selected' : ''}>${esc(d.n)}</option>`).join('')}</select></label><label class="f g">デッキB<select id="t-b">${allDecks().map(d => `<option value="${esc(d.id)}" ${d.id === 'sd02' ? 'selected' : ''}>${esc(d.n)}</option>`).join('')}</select></label><label class="f g">試合数<select id="t-n"><option>50</option><option>200</option><option>500</option></select></label><button class="hot" data-a="test">テストする</button></div><div id="tout" aria-live="polite" style="margin-top:16px"></div>`; },
    help: () => `<p>効果は「タイミング:条件&条件>動き」を「;」でつないで書きます。たとえば <code>DD;enter:ena3>draw1</code> は「ダブルダメージ。出たとき、同じ色のエナが3枚以上なら1枚引く」です。数字がいる言葉は、うしろに続けて書きます。</p><p>ワザを使える条件は <code>req:line1-2</code>、出せる条件は <code>play:adj4000</code> のように書きます。</p>${FXHELP.map(([h, o, f]) => `<h3>${h}</h3><table>${Object.entries(o).filter(([k]) => k !== 'req').map(([k, v]) => `<tr><td><code>${f(k)}${needN(v) ? { line: '2-5', race: '=スザク', P: '3000', adj: '4000' }[k] || '3' : ''}</code></td><td>${esc(k === 'P' ? 'パワー+3000' : k === 'adj' ? CONDN.adj(4000) : say1(k, v))}</td></tr>`).join('')}</table>`).join('')}`,
  };
  return `<h2>管理者用</h2>${msH()}<div class="tabs">${T.map(([k, t]) => `<button data-at="${k}" class="${UI.at === k ? 'on' : ''}">${t}</button>`).join('')}</div>${(B[UI.at] || B.list)()}`;
};
function cardErr(c) {
  const e = fxErrors(c.fx).slice();
  if (!/^[A-Z]+\d*-\d{3}$/.test(c.id)) e.push('番号は HB02-001 のように書いてください'); if (!c.n || c.n.length > 40) e.push('名前を40文字以内で入れてください');
  if (!KIND[c.k]) e.push('種類が H か W ではありません'); if (!COLN[c.c]) e.push('色が R・G・B ではありません'); if (c.cost < 0 || c.cost > 20) e.push('コストが0〜20ではありません'); if (c.pow < 0 || c.pow > 50000) e.push('パワーが0〜50000ではありません');
  if (c.tr && !TRN[c.tr]) e.push('トリガーが正しくありません'); if (c.r && !RACES[c.r]) e.push(`種族「${c.r}」がありません`); return e;
}
function putCard(c, more = { ok: 1, miss: undefined, tx: undefined }) { setEnt(c.id, { ...ENT[c.id], l: cardLine(c), ...more }); }
function editCard(id) {
  const c = id ? { ...DB[id] } : { id: 'HB02-001', n: '', k: 'H', c: 'B', cost: 2, pow: 3000, b: 0, r: 'ジャスティス', tr: 'E', fx: '' }, base = !!MA.cards[id];
  const s = (k, l, o) => `<label class="f g">${l}<select id="e-${k}">${o.map(([v, t]) => `<option value="${v}" ${String(c[k]) === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`, i = (k, l, a = '') => `<label class="f g">${l}<input id="e-${k}" value="${esc(c[k])}" ${a}></label>`;
  const d = dlg(`<h3 style="margin-top:0">${id ? 'カードを編集' : '新しいカード'}</h3><div class="row">${i('id', '番号', (id ? 'readonly ' : '') + 'maxlength="12"')}${i('n', '名前', 'maxlength="40"')}${s('k', '種類', Object.entries(KIND))}${s('c', '色', Object.entries(COLN))}${i('cost', 'コスト', 'type="number" min="0" max="20"')}${i('pow', 'パワー', 'type="number" min="0" max="50000" step="500"')}${s('b', 'ブースト', [['0', 'なし'], ['1', 'あり（+2000）']])}${s('r', '種族', [['', 'なし'], ...Object.keys(RACES).map(r => [r, raceN(r)])])}${s('tr', 'トリガー', [['', 'なし'], ...Object.entries(TRN)])}</div><label class="f" style="margin-top:8px">効果コード<input id="e-fx" maxlength="300" autocapitalize="off" autocomplete="off" spellcheck="false" value="${esc(c.fx)}"></label>${id && ENT[id]?.tx ? `<p class="mute" style="margin-top:8px">公式の文：${esc(ENT[id].tx)}</p>` : ''}<div id="e-out" style="margin:10px 0"></div><div class="row"><button class="hot" id="e-ok">保存する</button>${id && DB[id].edited ? `<button class="ng" id="e-rs">${base ? '公開中の内容に戻す' : '削除する'}</button>` : id ? '<button class="ng" id="e-rm">カードを消す</button>' : ''}<button data-x>やめる</button></div>`);
  const get = () => parseCardLine(CARD_KEYS.map(k => d.querySelector('#e-' + k).value.replace(/\|/g, '')).join('|'));
  const pv = () => { const g = get(), e = cardErr(g); d.querySelector('#e-out').innerHTML = e.length ? `<p style="color:var(--hot)">${e.map(esc).join('<br>')}</p>` : descFx(g).map(t => `<div>・${esc(t)}</div>`).join('') || '<span class="mute">効果なし</span>'; return e; };
  d.oninput = pv; pv();
  d.querySelector('#e-ok').onclick = () => { if (pv().length) return toast('赤い文字のところを直してください'); const g = get(); if (!id && DB[g.id]) return toast('その番号はもう使われています'); putCard(g); saveDR(); buildDB(); d.oninput = null; d.close(); show(); toast('保存しました'); };
  const rs = d.querySelector('#e-rs'); if (rs) rs.onclick = () => { delete DR.cards[id]; saveDR(); buildDB(); loadImgs(); d.oninput = null; d.close(); show(); };
  const rm = d.querySelector('#e-rm'); if (rm) rm.onclick = () => { d.oninput = null; sure(`《${c.n}》を消しますか？公開すると、全員のアプリから消えます。`, '消す', () => { setEnt(id, null); hideImg(id); saveDR(); buildDB(); show(); }); };
}
Object.assign(ACT, {
  cnew: () => editCard(), expa: () => copy(LIST.map(cardLine).join('\n')),
  expd: () => (PRESETS.length ? copy(PRESETS.map(d => `DECK|${d.n.replace(/\|/g, '')}|${deckCode(d)}`).join('\n')) : toast('まだありません')),
  imp() {
    let n = 0, m = 0; const bad = [];
    for (const l of $('#c-io').value.split(/\r?\n/).map(s => s.trim()).filter(Boolean).slice(0, 2000)) {
      if (l.startsWith('DECK|')) { const [, nm, code] = l.split('|'), c = readCode(code || ''); if (Object.keys(c).length) { { const L = (DR.decks || structuredClone(PRESETS)), name = (nm || '取り込んだデッキ').slice(0, 30), o = L.find(d => d.n === name); if (o) o.cards = c; else L.push({ id: 'p' + uid(), n: name, cards: c }); DR.decks = L; PRESETS = L; m++; } } else bad.push(l.slice(0, 40)); continue; }
      const c = parseCardLine(l), e = cardErr(c); if (e.length) bad.push(`${l.slice(0, 30)}：${e[0]}`); else { putCard(c); n++; }
    }
    saveDR(); buildDB(); show(); dlg(`<p>カード${n}種類、デッキ${m}個を取り込みました。</p>${bad.length ? `<p>取り込めなかった行（${bad.length}）</p><p class="mute">${bad.slice(0, 20).map(esc).join('<br>')}</p>` : ''}`);
  },
  imgclr() { sure('カード画像を全部外しますか？公開すると、全員のアプリから画像が消えます。', '全部外す', () => { for (const [id, e] of Object.entries(ENT)) if (e.img) { setEnt(id, { ...e, img: undefined, up: undefined }); hideImg(id); } saveDR(); buildDB(); show(); }); },
  publish,
  drop() { sure('まだ公開していない変更を、全部捨てますか？元に戻せません。', '捨てる', () => { DR = { cards: {} }; saveDR(); buildDB(); loadImgs(); show(); }); },
  async test(b) {
    const A = deckOf($('#t-a').value), B = deckOf($('#t-b').value), N = +$('#t-n').value, out = $('#tout'), er = []; let w = 0, f = 0, r = 0, done = 0;
    if (deckErr(A).length || deckErr(B).length) return toast('50枚そろったデッキを選んでください'); b.disabled = true;
    for (let i = 0; i < N && out.isConnected; i++) {
      const G = new Game({ decks: [A.cards, B.cards], names: ['A', 'B'], seed: i + 1, first: i % 2 }, DB, { ask: q => Cpu.pick(G, q, 1) });
      try { await G.play(); w += G.winner === 0; f += G.winner === i % 2; r += G.round; done++; } catch (e) { er.push(`${i + 1}試合目：${e.message}`); }
      if (i % 10 === 9) { out.innerHTML = `<div class="win"><span>${i + 1} / ${N}試合</span><div class="tr"><i style="width:${((i + 1) / N) * 100}%"></i></div><b></b></div>`; await new Promise(r => setTimeout(r)); }
    }
    b.disabled = false; if (!done) { out.textContent = er[0] || ''; return; } const pc = n => Math.round((n / done) * 100);
    out.innerHTML = [[A.n, w], [B.n, done - w], ['先手', f]].map(([n, v]) => `<div class="win"><span>${esc(n)}</span><div class="tr"><i style="width:${pc(v)}%"></i></div><b>${pc(v)}%</b></div>`).join('') + `<p>平均${(r / done).toFixed(1)}ラウンド・エラー${er.length}件</p>${er.slice(0, 10).map(esc).join('<br>')}`;
  },
});
document.addEventListener('click', e => { const t = e.target.closest('[data-at]'); if (t) { UI.at = t.dataset.at; show(); } });
document.addEventListener('click', e => { const b = e.target.closest('[data-pdel]'); if (!b) return; const d = PRESETS.find(d => d.id === b.dataset.pdel); sure(`「${d.n}」を外しますか？公開すると、全員のアプリから外れます。`, '外す', () => { DR.decks = PRESETS.filter(x => x !== d); saveDR(); buildDB(); show(); }); });
document.addEventListener('change', async e => {
  if (e.target.id !== 'imgs') return; let n = 0; const miss = [];
  for (const f of e.target.files) {
    const m = /([a-z]+\d*)[-_](\d{3})/i.exec(f.name), id = m && `${m[1]}-${m[2]}`.toUpperCase(); if (!id || !DB[id]) { miss.push(f.name); continue; }
    try { const b = await createImageBitmap(f), c = document.createElement('canvas'), s = Math.min(1, 480 / b.width); c.width = b.width * s; c.height = b.height * s; c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); const bl = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85)); await putImg(id, bl); n++; } catch { miss.push(f.name); }
  }
  saveDR(); buildDB(); show(); dlg(`<p>${n}枚の画像を付けました。「マスタに公開」で全員に届きます。</p>${miss.length ? `<p class="mute">付けられなかったファイル：${miss.slice(0, 15).map(esc).join('、')}</p>` : ''}`);
});
