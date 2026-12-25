/* びえるーむ — app.js：画面（物語の表示・自由時間・スマホ・エモート・アルバム・設定・セーブ）
 * ルールは engine.js の B、背景と音は scene.js の BScene、絵は img/（人-表情・bg-場所-時間・cg-名前）。記録は端末の中だけ（どこにも送らない）
 * 画面に出す主人公の名前は、かならず esc() を通す（tx()） */
/* 00-auth.js が見る名前（物語の途中では「調整中」に切りかえない） */
let bPlaying = false;
Object.defineProperty(window, 'view', { get: () => (bPlaying ? 'game' : 'play') });
function backupOffer() {}

function startApp() {
  const app = $('#app'), ids = B.ids, EMPTY = { end: {}, seen: {}, cg: {} }, KEY = { auto: 'auto2', slots: 'slots2', meta: 'meta2' };
  let S = null, META = { ...structuredClone(EMPTY), ...store.get(KEY.meta, {}) }, OPT = { bgm: .5, sp: 1, ...store.get('opt', {}) }, scr = 'title', Q = [], cur = null, typing = 0, full = '', auto = false, skip = false, autoT = 0, LOG = [], emoOk = false, replay = false, CAST = [], FACE = {}, sel = ids[0];
  const saveMeta = () => store.set(KEY.meta, META), put = () => S && store.set(KEY.auto, S), saves = () => store.get(KEY.slots, [null, null, null, null]);
  const cleanName = v => String(v ?? '').replace(/[\u0000-\u001f<>&"'`\\]/g, '').trim().slice(0, 8), nm = () => S?.name || 'ハル', tx = t => esc(t).replace(/\{n\}/g, esc(nm())).replace(/……/g, '<i class="el">……</i>');
  const plain = t => t.replace(/\{n\}/g, nm()), snd = k => BScene.sfx(k), H = (el, h) => (el.innerHTML = h), img = (i, e) => BScene.url(`${i}-${B.face(i, e)}`);
  const fc = (i, e = 'cool') => `<span class="fc" style="--c:${BCAST[i].col};background-image:url(${img(i, e)})" role="img" aria-label="${esc(BCAST[i].n)}"></span>`;
  const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
  const petals = n => many(n, i => `<i style="left:${(i * 37) % 100}%;animation-delay:${-(i * 1.7) % 11}s;animation-duration:${8 + (i % 5) * 1.6}s;--s:${.6 + (i % 4) * .22}"></i>`);
  const air = t => (t === 'rain' ? `<div class="rain">${many(38, i => `<i style="left:${(i * 29) % 100}%;animation-delay:${-(i % 9) * .13}s"></i>`)}</div>` : t === 'snow' ? `<div class="snow">${petals(24)}</div>` : `<div class="du">${many(14, i => `<i style="left:${(i * 41) % 100}%;top:${20 + (i * 23) % 70}%;animation-delay:${-(i * 1.3)}s;--s:${.6 + (i % 4) * .4}"></i>`)}</div>`);
  const tone = t => ({ night: ' nt', rain: ' rn', eve: ' ev' })[t] || '';
  const ribbon = '<svg class="rb" viewBox="0 0 330 26" aria-hidden="true"><path d="M0 18C70 2 120 26 180 12S290 4 330 10" stroke="#a884d6"/><path d="M0 10C80 24 130 2 190 14S300 20 330 6" stroke="#e2bd62"/><path d="M0 14C60 14 140 14 200 6S280 22 330 16" stroke="#5f93d6"/></svg>';
  /* 立ち絵：x は左からの位置（%） */
  const spr = (i, e, x = 50, c = '') => `<div class="sp ${c}" data-w="${i}" style="left:${x}%"><div class="br"><img src="${img(i, e)}" alt="${esc(BCAST[i].n)}" draggable="false"></div></div>`;
  const POS = { 1: [50], 2: [27, 75], 3: [15, 50, 82] };

  /* ---------- 重ねる画面（しずかに下から出る） ---------- */
  const sheet = $('#sheet');
  let shOff = null;
  function openSheet(h, on, off) { H(sheet, `<div class="shb" role="dialog" aria-modal="true"><button class="x" data-x aria-label="閉じる">×</button>${h}</div>`); sheet.classList.add('on'); shOff = off || null; sheet.onclick = e => { if (e.target === sheet || e.target.closest('[data-x]')) return closeSheet(); const b = e.target.closest('button'); if (b && !b.disabled) on?.(b, e); }; sheet.firstChild.scrollTop = 0; }
  function closeSheet() { sheet.classList.remove('on'); const f = shOff; shOff = null; f?.(); }
  const again = f => { const y = sheet.firstChild.scrollTop; f(); sheet.firstChild.scrollTop = y; };
  const ask = (t, yes, f) => openSheet(`<h2>${t}</h2><div class="row"><button class="pri" data-y>${yes}</button><button data-x>やめる</button></div>`, b => { if ('y' in b.dataset) { shOff = null; closeSheet(); f(); } });
  let toT; const say = t => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toT); toT = setTimeout(() => e.classList.remove('on'), 2200); };

  /* ---------- タイトル ---------- */
  const nEnd = () => B.ENDS.filter(k => META.end[k]).length, TOTAL = B.ENDS.length;
  function title() {
    scr = 'title'; bPlaying = false; stop(); replay = false; BScene.music.play(META.end.xend ? 'warm' : 'dark'); const a = store.get(KEY.auto, null), go = B.okS(a) && !a.done, dawn = META.end.xend;
    H(app, `<div class="ttl${dawn ? '' : ' rn'}"><div class="bg">${dawn ? BScene.bg('roof', 'day') : BScene.bg('street', 'rain')}</div>${air(dawn ? 'day' : 'rain')}<div class="cast n3">${spr('allen', 'smile', 20)}${spr('rei', 'cool', 76)}${spr('ritsu', dawn ? 'smile' : 'shy', 50)}</div><div class="vg"></div>
<div class="tl"><p>${dawn ? '三人のうち、だれも、嘘をついていない' : '三人のうち、ひとりが嘘をついている'}</p><h1>びえるーむ</h1>${ribbon}</div><nav>${go ? `<button class="pri" data-t="cont">つづきから<small>${esc(a.name)}・${esc(where(a))}</small></button>` : ''}<button class="${go ? '' : 'pri'}" data-t="new">はじめから</button><div class="two"><button data-t="load">ロード</button><button data-t="album">アルバム<small>結末 ${nEnd()} / ${TOTAL}</small></button></div><div class="two"><button data-t="opt">設定</button><a class="btn" href="${esc(CFG.home)}">ホームへ</a></div></nav></div>`);
    app.onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; BScene.music.wake(); snd('tap'); ({ cont: () => resume(a), new: newGame, load: () => slots(0), album: () => album(), opt })[b.dataset.t](); };
  }
  const CHN = ['', '第一章', '第二章', '第三章', '第四章', '第五章'], label = k => (B.isEnd(k) ? '結末' : B.isSide(k) ? 'ふたりの時間' : k[0] === 'c' ? CHN[+k[1]] : k[0] === 'x' ? '三人・' + CHN[+k[1]] : BCAST[B.RT[k[0]]].c + '・' + CHN[+k[1]]);
  const where = o => { const k = o.cur || o.next; return o.done ? '結末のあと' : (o.cur ? '' : '自由時間・次は ') + `${label(k)}「${B.SC[k].title}」`; };
  function resume(o) { S = structuredClone(o); S.cur ? scene(S.cur) : S.done ? title() : home(); }
  function newGame() {
    openSheet(`<h2>あなたの名前</h2><p class="mut">芸能事務所の、新人マネージャー。23歳。</p><label class="fl">名前（8文字まで）<input id="nmi" maxlength="8" value="ハル" autocomplete="off"></label><p class="mut">このお話は、すべて架空のものです。登場人物は全員20歳以上です。</p><button class="pri wide" data-go>物語をはじめる</button>`, b => { if ('go' in b.dataset) { S = B.fresh(cleanName($('#nmi').value) || 'ハル'); shOff = null; closeSheet(); scene('c1'); } });
  }

  /* ---------- 場面をすすめる ---------- */
  function scene(k) { S.cur = k; put(); play(k, () => done(k)); }
  function done(k) {
    META.seen[k] = 1; if (B.isEnd(k)) META.end[k] = 1; saveMeta();
    const n = B.after(S, k); put(); if (n === null) return endCard(k); n ? scene(n) : home(B.isSide(k) ? '' : S.box.some(m => m.r < 0 && m.at === k) ? 'メッセージが届いています' : '');
  }

  /* ---------- 自由時間 ---------- */
  let talkN = 0, talkT = 0;
  function home(msg) {
    scr = 'home'; bPlaying = false; stop(); put(); const L = B.around(S); if (!L.includes(sel)) sel = L[0]; BScene.music.play('warm');
    const pl = [['office', 'night'], ['roof', 'eve'], ['studio', 'eve'], ['cafe', 'day'], ['office', 'rain']][(+S.next[1] || 0) % 5];
    const draw = () => {
      const c = BCAST[sel], k = B.side(S, sel), ep = !/\.t/.test(k), un = S.box.filter(m => m.r < 0).length, nx = S.ep[sel] < 5 ? B.NEED[S.ep[sel]] : 0;
      H(app, `<div class="hm${tone(pl[1])}" style="--c:${c.col}"><div class="bg">${BScene.bg(...pl)}</div>${air(pl[1])}<div class="cast" data-h="talk">${spr(sel, S.aff[sel] >= 50 ? { ritsu: 'smile', allen: 'laugh', rei: 'tender' }[sel] : 'normal')}</div><div class="vg"></div><div class="lt"></div>
<div class="hd"><div><small>自由時間${S.free ? `　あと${S.free}回` : ''}</small><b>次は「${esc(B.SC[S.next].title)}」</b></div><button data-h="menu">メニュー</button></div>
<div class="vn"><small>${esc(c.tag)}</small>${esc(c.n)}</div><div class="say" id="sy" hidden></div>
<div class="hf"><div class="pk">${L.map(i => `<button data-p="${i}" aria-pressed="${i === sel}" style="--k:${BCAST[i].col}" aria-label="${esc(BCAST[i].n)}"><span style="background-image:url(${img(i, 'normal')})"></span><em>${esc(BCAST[i].c)}</em>${S.free && S.ep[i] < 5 && !/\.t/.test(B.side(S, i)) ? `<i class="nw">第${S.ep[i] + 1}話</i>` : ''}</button>`).join('')}</div>
<div class="br0" role="img" aria-label="好感度 ${S.aff[sel]}"><i style="width:${Math.min(100, S.aff[sel] / B.BEST * 100)}%"></i></div>
<div class="go">${S.free ? `<button class="pri" data-h="visit">${esc(c.c)}に会いに行く<small>${ep ? `第${S.ep[sel] + 1}話「${esc(B.SC[k].title)}」` : nx > S.aff[sel] ? 'もっと仲よくなると、次の話へ' : 'ふたりで話す'}</small></button><button data-h="phone">スマホ${un ? `<i class="bdg">${un}</i>` : ''}</button>` : `<button class="pri" data-h="next">次の章へ</button><button data-h="phone">スマホ${un ? `<i class="bdg">${un}</i>` : ''}</button>`}</div>${S.free ? '<button class="wide" data-h="skip">会わずに、次の章へ進む</button>' : ''}</div></div>`);
    };
    draw(); if (msg) { say(msg); snd('msg'); }
    app.onclick = e => {
      const b = e.target.closest('[data-p],[data-h]'); if (!b) return talk(); BScene.music.wake(); if (b.dataset.p) { snd('tap'); sel = b.dataset.p; return draw(); }
      const h = b.dataset.h; if (h !== 'talk') snd('tap'); ({ talk, menu, phone: () => phone(draw), visit: () => scene(B.visit(S, sel)), next: () => scene(B.go(S)), skip: () => ask('だれにも会わずに、次の章へ進みますか？', '進む', () => scene(B.go(S))) })[h]();
    };
  }
  function talk() {
    const T = BTALK[sel], [e, t] = T[talkN++ % T.length], y = $('#sy'); if (!y) return; snd('pick'); y.hidden = false; H(y, tx(t)); setFace(app.querySelector('.sp'), sel, e, 1); clearTimeout(talkT); talkT = setTimeout(() => { if ($('#sy') === y) y.hidden = true; }, 4200);
  }
  function phone(off) {
    const draw = () => openSheet(`<h2>メッセージ</h2>${S.box.length ? S.box.map((m, j) => { const [t, ...o] = BMSG[m.i][m.k]; return `<div class="ms">${fc(m.i, 'smile')}<div><b>${esc(BCAST[m.i].c)}</b><p class="bl">${tx(t)}</p>${m.r < 0 ? `<div class="rp">${o.map((x, r) => `<button data-r="${j}.${r}"><span>${tx(x[0])}</span></button>`).join('')}</div>` : `<p class="bl me">${tx(o[m.r][0])}</p><p class="bl">${tx(o[m.r][2])}</p>`}</div></div>`; }).join('') : '<p class="mut">まだ届いていません。仲よくなると、章のあとに届きます。</p>'}`, b => { if (!b.dataset.r) return; const [j, r] = b.dataset.r.split('.').map(Number), m = S.box[j]; m.r = r; const n = BMSG[m.i][m.k][r + 1][1]; B.add(S, m.i, n); put(); snd(n > 1 ? 'up' : 'pick'); again(draw); if (n) say(`${BCAST[m.i].c}　好感度＋${n}`); }, off); draw();
  }
  function menu() { openSheet(`<h2>メニュー</h2><button class="wide" data-m="save">セーブ</button><button class="wide" data-m="load">ロード</button><button class="wide" data-m="opt">設定</button><button class="wide" data-m="ttl">タイトルへ</button><p class="mut" style="margin-top:14px">すすんだところは、自動でセーブされています。記録は、この端末の中だけに残ります。</p>`, b => { const m = b.dataset.m; if (!m) return; closeSheet(); ({ save: () => slots(1), load: () => slots(0), opt, ttl: title })[m](); }); }
  function slots(w) {
    const L = saves(); openSheet(`<h2>${w ? 'セーブ' : 'ロード'}</h2>${[0, 1, 2, 3].map(i => { const o = L[i], ok = B.okS(o?.S); return `<button class="slot" data-s="${i}" ${!w && !ok ? 'disabled' : ''}><b>${i + 1}</b>${ok ? `<span>${esc(o.S.name)}・${esc(where(o.S))}<small>${esc(new Date(o.at).toLocaleString('ja-JP', { dateStyle: 'medium', timeStyle: 'short' }))}</small></span>` : '<span>なし</span>'}</button>`; }).join('')}`, b => { if (b.dataset.s == null) return; const i = +b.dataset.s; if (w) { L[i] = { at: Date.now(), S: structuredClone(S) }; store.set(KEY.slots, L); snd('up'); return slots(1); } shOff = null; closeSheet(); resume(L[i].S); });
  }
  function opt() { openSheet(`<h2>設定</h2><label class="fl">音の大きさ<input type="range" id="ov" min="0" max="1" step=".05" value="${OPT.bgm}"></label><p class="fl">文字の速さ</p><div class="seg">${[['ゆっくり', .55], ['ふつう', 1], ['はやい', 2.2], ['すぐ出す', 99]].map(([n, v]) => `<button data-sp="${v}" aria-pressed="${OPT.sp === v}">${n}</button>`).join('')}</div><button class="wide" style="margin-top:22px" data-del>すべての記録を消す</button>`, b => { if (b.dataset.sp) { OPT.sp = +b.dataset.sp; store.set('opt', OPT); sheet.querySelectorAll('[data-sp]').forEach(x => x.setAttribute('aria-pressed', x === b)); } if ('del' in b.dataset) ask('セーブもアルバムも、すべて消しますか？ 元に戻せません。', '消す', () => { for (const k of Object.values(KEY)) store.set(k, null); META = structuredClone(EMPTY); S = null; title(); }); }); $('#ov').oninput = e => { OPT.bgm = +e.target.value; store.set('opt', OPT); BScene.music.set(OPT.bgm); }; }

  /* ---------- 物語 ---------- */
  let doneF = null;
  function play(k, fin) {
    const s = B.SC[k]; scr = 'play'; bPlaying = true; Q = structuredClone(s.L); cur = s; doneF = fin; LOG = []; CAST = []; FACE = {}; full = ''; emoOk = !!s.id && !replay;
    BScene.music.play(s.mood || (s.id ? 'sweet' : 'dark')); const col = s.id ? BCAST[s.id].col : 'var(--gold)';
    H(app, `<div class="pl" style="--c:${col}"><div class="bg"></div><div id="air"></div><div class="cast"></div><div class="cg" id="cg"></div><div class="vg"></div><div class="lt"></div><div id="fx" aria-hidden="true"></div>
<div class="tb"><span>${esc(s.title)}</span><button data-v="log">ログ</button><button data-v="auto" aria-pressed="${auto}">オート</button><button data-v="skip" aria-pressed="${skip}">スキップ</button></div><div class="bx" id="bx"><div class="nm" id="nm"></div><p id="tx" aria-live="polite"></p><i class="nx" id="nx"></i></div><div class="cho" id="cho"></div>${emoOk ? '<button class="emb" data-v="emo" aria-label="エモートを送る">😊<small>エモート</small></button>' : ''}</div>`);
    place(s.pl, s.tm); if (s.id) stage([s.id]); app.onclick = tap;
    const t = document.createElement('div'); t.className = 'cap'; t.innerHTML = `<small>${esc(label(k))}</small><b>${esc(s.title)}</b>${ribbon}<em>${BPLACE[s.pl]}・${BTIME[s.tm]}</em>`; app.firstChild.append(t); const wait = skip ? 250 : 2050; setTimeout(() => t.remove(), 2500); setTimeout(() => scr === 'play' && cur === s && step(), wait);
  }
  function place(pl, tm) { const p = app.querySelector('.pl'), g = p.querySelector('.bg'), o = [...g.children]; g.insertAdjacentHTML('beforeend', BScene.bg(pl, tm)); setTimeout(() => o.forEach(x => x.remove()), 1200); p.className = 'pl' + tone(tm); H($('#air'), air(tm)); }
  /* 立っている人をそろえる（いなくなる人は消え、来る人は現れる） */
  function stage(L) {
    const c = app.querySelector('.cast'); c.classList.remove('near'); const P = POS[L.length] || [];
    for (const e of [...c.children]) if (!L.includes(e.dataset.w)) { e.classList.add('in'); setTimeout(() => e.remove(), 520); e.dataset.w = ''; }
    c.className = 'cast' + (L.length > 1 ? ' n' + L.length : ''); CAST = L;
    L.forEach((i, j) => { let e = c.querySelector(`[data-w="${i}"]`); if (!e) { c.insertAdjacentHTML('beforeend', spr(i, FACE[i] || 'normal', P[j], 'in')); e = c.lastElementChild; void e.offsetWidth; requestAnimationFrame(() => e.classList.remove('in')); } e.style.left = P[j] + '%'; });
  }
  /* 表情を変える：新しい絵を重ねてから、前の絵を消す */
  function setFace(el, i, e, hop) {
    if (!el) return; const b = el.querySelector('.br'), src = img(i, e), old = [...b.querySelectorAll('img')], top = old.at(-1);
    if (top && !top.src.endsWith('/' + src)) { const n = new Image(); n.alt = BCAST[i].n; n.draggable = false; n.src = src; n.style.opacity = 0; b.append(n); const on = () => { n.style.opacity = 1; setTimeout(() => old.forEach(x => x.remove()), 230); }; n.decode ? n.decode().then(on, on) : on(); }
    if (hop) { el.classList.remove('hop'); void el.offsetWidth; el.classList.add('hop'); }
  }
  const light = i => app.querySelectorAll('.cast .sp').forEach(e => e.classList.toggle('dm', !!i && e.dataset.w !== i));
  const stop = () => { clearTimeout(autoT); clearInterval(typing); typing = 0; auto = skip = false; };
  const busy = () => sheet.classList.contains('on') || $('#cho')?.classList.contains('on');
  function tap(e) {
    const b = e.target.closest('button'); BScene.music.wake();
    if (b?.dataset.v) {
      const v = b.dataset.v; if (v === 'log') return openSheet(`<h2>ログ</h2><div class="lg">${LOG.map(([n, t]) => `<p>${n ? `<b>${esc(n)}</b>` : ''}${tx(t)}</p>`).join('')}</div><button class="wide" data-q>タイトルへ戻る</button><p class="mut" style="margin-top:8px">この場面のはじめから、つづきを読めます。</p>`, x => { if ('q' in x.dataset) { shOff = null; closeSheet(); S = null; title(); } }); if (v === 'emo') return emoSh();
      if (v === 'auto') { auto = !auto; skip = false; } else { skip = !skip; auto = false; } app.querySelectorAll('[data-v=auto],[data-v=skip]').forEach(x => x.setAttribute('aria-pressed', x.dataset.v === 'auto' ? auto : skip)); if (!typing && full && !busy()) { clearTimeout(autoT); step(); } return;
    }
    if (b?.dataset.o != null) return pick(+b.dataset.o);
    if (busy() || !full && !typing) return;
    if (typing) { clearInterval(typing); typing = 0; H($('#tx'), tx(full)); return endLine(); }
    clearTimeout(autoT); step();
  }
  function step() {
    clearTimeout(autoT); const s = Q.shift(); $('#nx')?.classList.remove('on'); full = '';
    if (!s) { const f = doneF; doneF = null; const a = auto, k = skip; stop(); auto = a; skip = k && replay ? false : k; bPlaying = false; return f?.(); }
    if (s.s) { stage(s.s); return later(260); }
    if (s.b) { place(...s.b); return later(520); }
    if (s.cg != null) { cg(s.cg); return later(900); }
    if (s.u) BScene.music.play(s.u); else if (s.e) mark(s.e); else if (s.x) fx(s.x);
    else if (s.z != null) { app.querySelector('.cast').classList.toggle('near', !!s.z && CAST.length === 1); if (s.z) snd('beat'); }
    else if (s.q != null) return choices(s);
    else return line(s);
    step();
  }
  const later = ms => { const c = cur; setTimeout(() => scr === 'play' && cur === c && step(), skip ? 40 : ms); };
  function cg(n) { const e = $('#cg'); if (n) { const u = BScene.url('cg-' + n); META.cg[n] = 1; saveMeta(); H(e, `<div class="b" style="background-image:url(${u})"></div><div class="f"><img src="${u}" alt=""></div>`); e.classList.add('on'); } else e.classList.remove('on'); }
  function line(s) {
    const who = s.c ? s.w : '', n = who ? BCAST[who].c : s.v || (s.m ? nm() : ''), t = s.t || s.m || s.n; LOG.push([n, t]);
    if (who) { if (!CAST.includes(who)) stage([who]); FACE[who] = s.c; const el = app.querySelector(`.cast [data-w="${who}"]`); setFace(el, who, s.c, 1); if (CAST.length > 1) app.querySelector('.cast').append(el); app.querySelector('.pl').style.setProperty('--c', BCAST[who].col); light(CAST.length > 1 ? who : ''); } else if (s.v) light('-'); else light('');
    $('#bx').className = 'bx ' + (who ? 'c' : s.v ? 'v' : s.m ? 'm' : 'n'); H($('#nm'), esc(n) + (who ? `<small>${BCAST[who].en}</small>` : '')); full = t; const P = plain(t), el = $('#tx'); let i = 0;
    if (skip || OPT.sp > 50 || matchMedia('(prefers-reduced-motion:reduce)').matches) { H(el, tx(t)); return endLine(); }
    H(el, ''); clearInterval(typing); typing = setInterval(() => { i += OPT.sp * 1.1; if (i >= P.length) { clearInterval(typing); typing = 0; H(el, tx(t)); return endLine(); } el.textContent = P.slice(0, i | 0); }, 34);
  }
  function endLine() { $('#nx').classList.add('on'); if (skip) autoT = setTimeout(() => !busy() && step(), 90); else if (auto) autoT = setTimeout(() => !busy() && step(), 900 + full.length * 62); }
  let nowQ = null;
  function choices(s) {
    nowQ = s; skip = false; app.querySelector('[data-v=skip]')?.setAttribute('aria-pressed', false); light(''); if (s.q) { $('#bx').className = 'bx n'; $('#nm').textContent = ''; H($('#tx'), tx(s.q)); LOG.push(['', s.q]); }
    const c = $('#cho'); H(c, s.o.map((o, i) => { const ok = replay ? !o.to : B.can(S, o), sp = o.nd || o.rt === 'x'; return `<button data-o="${i}" style="--i:${i}" class="${sp ? 'sp1' : ''}" ${ok ? '' : 'disabled'}>${sp ? `<small>${ok ? '★ 絆の選択肢' : o.rt ? '★ 3人みんなと仲よくなると選べる' : '★ もっと仲よくなると選べる'}</small>` : ''}<span>${tx(o.t)}</span></button>`; }).join('')); c.classList.add('on');
  }
  function pick(i) {
    const o = nowQ.o[i]; $('#cho').classList.remove('on'); H($('#cho'), ''); snd('pick'); LOG.push([nm(), '▶ ' + o.t]);
    if (!replay) { const up = []; for (const [w, n] of Object.entries(o.k)) { B.add(S, w, n); if (n > 0) up.push(w === 't' ? '手がかり' : BCAST[w].c); else if (n < 0) snd('down'); } const big = Math.max(0, ...Object.values(o.k)); if (up.length) heartUp(big, up); if (o.rt) S.rt = o.rt; }
    Q.unshift(...o.r); if (o.to && !replay) { Q = [...o.r]; doneF = () => scene(o.to); } step();
  }
  function heartUp(n, L) { if (!n) return; snd(n >= 5 ? 'up' : 'pick'); const f = $('#fx'); if (!f) return; const d = document.createElement('div'); d.className = 'hup'; d.innerHTML = many(Math.min(9, n), i => `<i style="--x:${(i * 47) % 150 - 75}px;animation-delay:${i * .06}s">${L?.every(x => x === '手がかり') ? '◆' : '♥'}</i>`) + (L ? `<b>${esc(L.join('・'))} ＋</b>` : ''); f.append(d); setTimeout(() => d.remove(), 1950); }
  const MARK = { heart: '♥', sweat: '💧', angry: '💢', note: '♪', bang: '！' };
  function mark(k) { const f = $('#fx'), d = document.createElement('b'); d.className = 'mk'; d.textContent = MARK[k] || '！'; f.append(d); setTimeout(() => d.remove(), 1500); }
  function fx(k) {
    const f = $('#fx'), p = app.querySelector('.pl'), d = document.createElement('div');
    if (k === 'shake') { p.classList.add('shk'); setTimeout(() => p.classList.remove('shk'), 520); return snd('down'); }
    d.className = 'fx-' + k; if (k === 'petal' || k === 'heart') { d.innerHTML = petals(k === 'petal' ? 34 : 22); snd('beat'); } f.append(d); if (k !== 'petal') setTimeout(() => d.remove(), k === 'flash' ? 900 : 5200);
  }
  /* エモート：1場面に1回だけ、好感度が動く */
  function emoSh() {
    const who = cur.id; if (!who) return; const a = S.aff[who]; if (auto) { auto = false; clearTimeout(autoT); app.querySelector('[data-v=auto]')?.setAttribute('aria-pressed', false); }
    openSheet(`<h2>エモートを送る</h2><p class="mut">${emoOk ? '相手によって、好き・苦手があります。' : 'この場面では、もう気持ちは伝わっています。'}</p><div class="em">${Object.entries(BEMO).map(([k, [ic, n, nd]]) => `<button data-em="${k}" ${a < nd ? 'disabled' : ''}><i>${ic}</i>${a < nd ? '？？？' : n}</button>`).join('')}</div>`, b => {
      const k = b.dataset.em; if (!k) return; closeSheet(); const f = $('#fx'), d = document.createElement('span'); d.className = 'emo'; d.textContent = BEMO[k][0]; f.append(d); setTimeout(() => d.remove(), 1500);
      const c = BCAST[who], r = c.like.includes(k) ? 0 : c.no === k ? 2 : 1, [ex, t] = BRE[who][r]; if (emoOk) { const g = B.emote(S, who, k); emoOk = false; app.querySelector('.emb')?.classList.add('used'); if (g.n > 0) heartUp(g.n); else snd('down'); } else snd('pick');
      const bb = document.createElement('div'); bb.className = 'bub'; bb.innerHTML = tx(t); f.append(bb); setFace(app.querySelector('.cast .sp'), who, ex, 1); LOG.push([c.c, t]); setTimeout(() => bb.remove(), 3000);
    });
  }

  /* ---------- 結末・アルバム ---------- */
  const EN = k => (k === 'xend' ? '真の結末' : /best$/.test(k) ? '幸せな結末' : /good$/.test(k) ? '静かな結末' : '苦い結末'), OWN = k => (/^(best|good|bad)$/.test(k.slice(1)) ? B.RT[k[0]] : '');
  const TIP = k => (k === 'xend' ? '' : k === 'bad1' ? 'ひとりで抱えこまずに、だれかに相談してみましょう。' : k === 'bad2' ? '名前を書かない道も、あったかもしれません。' : /best$/.test(k) ? '' : '自由時間に会いに行ったり、相手の気持ちによりそう言葉を選ぶと、別の結末に近づきます。');
  function endCard(k) {
    scr = 'end'; stop(); bPlaying = false; const s = B.SC[k], who = OWN(k), bad = /bad/.test(k); snd('end'); BScene.music.play(bad ? 'sad' : 'love');
    H(app, `<div class="endc${tone(s.tm)}" style="--c:${who ? BCAST[who].col : 'var(--gold)'}"><div class="bg">${BScene.bg(s.pl, s.tm)}</div>${bad ? air('rain') : `<div class="fx-petal">${petals(24)}</div>`}${k === 'xend' ? `<div class="cast n3">${spr('allen', 'laugh', 18)}${spr('rei', 'tender', 78)}${spr('ritsu', 'laugh', 50)}</div>` : who ? `<div class="cast">${spr(who, bad ? { ritsu: 'normal', allen: 'smile', rei: 'trouble' }[who] : /best/.test(k) ? { ritsu: 'laugh', allen: 'laugh', rei: 'tender' }[who] : { ritsu: 'smile', allen: 'shy', rei: 'tender' }[who])}</div>` : ''}<div class="vg"></div><div class="ec"><small>${who ? esc(BCAST[who].n) + '　' : ''}${EN(k)}</small><h2>${esc(s.title)}</h2>${ribbon}<p>集めた結末　${nEnd()} / ${TOTAL}</p>${TIP(k) ? `<p class="mut">${TIP(k)}</p>` : ''}<button class="pri wide" data-t>タイトルへ</button></div></div>`);
    app.onclick = e => { if (e.target.closest('[data-t]')) title(); };
  }
  function album(tab = 'main') {
    const btn = k => `<button data-sc="${k}" ${META.seen[k] ? '' : 'disabled'}><small>${esc(label(k))}</small>${META.seen[k] ? esc(B.SC[k].title) : '？？？'}</button>`, T = [['main', '本編'], ...ids.map(i => [i, BCAST[i].c])], i = BCAST[tab] && tab;
    openSheet(`<h2>アルバム<span>結末 ${nEnd()} / ${TOTAL}</span></h2><div class="seg">${T.map(([k, n]) => `<button data-tb="${k}" aria-pressed="${k === tab}">${esc(n)}</button>`).join('')}</div>${i ? `<h3>${esc(BCAST[i].n)}</h3><p class="mut">${BCAST[i].age}歳・${esc(BCAST[i].job)}<br>${esc(BCAST[i].pf)}</p><div class="exs">${BFACE[i].has.split(' ').map(e => fc(i, e)).join('')}</div><h3>ルート</h3><div class="ed">${[1, 2, 3, 4].map(n => btn(Object.keys(B.RT).find(r => B.RT[r] === i) + n)).join('')}</div><h3>ふたりの時間</h3><div class="ed">${[1, 2, 3, 4, 5].map(n => btn(i + '.' + n)).join('')}</div>` : `<h3>結末</h3><div class="ed">${B.ENDS.map(k => { const on = META.end[k]; return `<button data-sc="${k}" ${on ? '' : 'disabled'}><small>${OWN(k) ? esc(BCAST[OWN(k)].c) + '・' : ''}${EN(k)}</small>${on ? esc(B.SC[k].title) : '？？？'}</button>`; }).join('')}</div>${META.cg.hug ? `<h3>一枚絵</h3><img class="gcg" src="${BScene.url('cg-hug')}" alt="3人の絵">` : ''}<h3>章</h3><div class="ed">${['c1', 'c2', 'c3', 'c4', 'c5', 'x1', 'x2'].map(btn).join('')}</div>`}`, b => {
      if (b.dataset.tb) { snd('tap'); return album(b.dataset.tb); } const k = b.dataset.sc; if (!k) return; shOff = null; closeSheet(); replay = true; S = { name: store.get(KEY.auto, null)?.name || 'ハル', aff: {} }; play(k, () => { replay = false; S = null; title(); album(tab); });
    });
  }
  addEventListener('keydown', e => { if (scr !== 'play' || sheet.classList.contains('on')) return; if ((e.key === 'Enter' || e.key === ' ') && !e.target.closest('button')) { e.preventDefault(); tap({ target: app }); } if (/^[1-4]$/.test(e.key)) app.querySelector(`[data-o="${+e.key - 1}"]:not(:disabled)`)?.click(); });
  document.addEventListener('pointerup', () => BScene.music.set(OPT.bgm), { once: true }); // 音は、最初にさわった時から（端末の決まり）
  setTimeout(() => ids.forEach(i => BFACE[i].has.split(' ').forEach(e => (new Image().src = img(i, e)))), 1500); // 表情がすぐ変わるように、先に読んでおく
  title();
}
keepFresh(() => !bPlaying && !document.querySelector('#sheet.on'));
authCheck();
