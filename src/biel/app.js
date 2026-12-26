/* びえるーむ — app.js：画面（物語の表示・自由時間・スマホ・エモート・アルバム・設定・セーブ）
 * ルールは engine.js の B、背景と音は scene.js の BScene、絵は img/（人-b1/b2 の体・人-表情 の顔・bg-場所-時間・cg-名前）、ライブは live.js の BLive。記録は端末の中だけ（どこにも送らない）
 * 画面に出す主人公の名前は、かならず esc() を通す（tx()） */
/* 00-auth.js が見る名前（物語の途中では「調整中」に切りかえない） */
let bPlaying = false;
Object.defineProperty(window, 'view', { get: () => (bPlaying ? 'game' : 'play') });
function backupOffer() {}

function startApp() {
  const app = $('#app'), ids = B.ids, EMPTY = { end: {}, seen: {}, cg: {}, snap: {}, top: {}, ach: {}, cl: {}, lv: {}, gn: {} }, KEY = { auto: 'auto3', slots: 'slots3', meta: 'meta3' };
  let S = null, META = { ...structuredClone(EMPTY), ...store.get(KEY.meta, {}) }, OPT = { bgm: .5, se: .8, sp: 1, as: 1, fs: 1, rd: 0, lv: 1, off: 0, ...store.get('opt', {}) }, scr = 'title', Q = [], cur = null, typing = 0, full = '', auto = false, skip = false, autoT = 0, LOG = [], emoOk = false, replay = false, CAST = [], FACE = {}, sel = ids[0], fit = 0;
  const saveMeta = () => store.set(KEY.meta, META), put = () => S && store.set(KEY.auto, S), saves = () => store.get(KEY.slots, [null, null, null, null]);
  const cleanName = v => String(v ?? '').replace(/[\u0000-\u001f<>&"'`\\]/g, '').trim().slice(0, 8), nm = () => S?.name || 'ハル', tx = t => esc(t).replace(/\{n\}/g, esc(nm())).replace(/……/g, '<i class="el">……</i>');
  const plain = t => t.replace(/\{n\}/g, nm()), snd = k => BScene.sfx(k), H = (el, h) => (el.innerHTML = h), img = (i, e) => BScene.url(`${i}-${B.face(i, e)}`), still = (i, e) => BFACE[i].fix.split(' ').includes(B.face(i, e));
  const fc = (i, e = 'cool') => `<span class="fc" style="--c:${BCAST[i].col};background-image:url(${img(i, e)})" role="img" aria-label="${esc(BCAST[i].n)}"></span>`;
  const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
  const petals = n => many(n, i => `<i style="left:${(i * 37) % 100}%;animation-delay:${-(i * 1.7) % 11}s;animation-duration:${8 + (i % 5) * 1.6}s;--s:${.6 + (i % 4) * .22}"></i>`);
  const air = t => (t === 'rain' ? `<div class="rain">${many(38, i => `<i style="left:${(i * 29) % 100}%;animation-delay:${-(i % 9) * .13}s"></i>`)}</div>` : t === 'snow' ? `<div class="snow">${petals(24)}</div>` : `<div class="du">${many(14, i => `<i style="left:${(i * 41) % 100}%;top:${20 + (i * 23) % 70}%;animation-delay:${-(i * 1.3)}s;--s:${.6 + (i % 4) * .4}"></i>`)}</div>`);
  const FU = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
  const tone = t => ({ night: ' nt', rain: ' rn', eve: ' ev' })[t] || '';
  const ribbon = '<svg class="rb" viewBox="0 0 330 26" aria-hidden="true"><path d="M0 18C70 2 120 26 180 12S290 4 330 10" stroke="#a884d6"/><path d="M0 10C80 24 130 2 190 14S300 20 330 6" stroke="#e2bd62"/><path d="M0 14C60 14 140 14 200 6S280 22 330 16" stroke="#5f93d6"/></svg>';
  /* 体と顔の絵が全部そろってから、立ち絵を見せる（体だけ・顔だけが先に出ないように） */
  const ready = e => { const s = e.target.closest?.('.sp.ld'); if (s && [...s.querySelectorAll('img')].every(x => x.complete)) s.classList.remove('ld'); };
  document.addEventListener('load', ready, true); document.addEventListener('error', ready, true);
  /* 立ち絵：x は左からの位置（%） */
  const head = (i, e) => `<div class="hd"><img src="${img(i, e)}" alt="" draggable="false">${still(i, e) ? '' : `<img class="ey" src="${BScene.url(`${i}-${B.face(i, e)}-e`)}" alt="" style="animation-delay:${-(Math.random() * 5).toFixed(2)}s"><img class="mo" src="${BScene.url(`${i}-${B.face(i, e)}-m`)}" alt="">`}</div>`;
  /* 体の形：u … 肩が上がる ／ d … 肩が落ちる（絵は 人-b服u・人-b服d）。のけぞる・うつむく などの動きは index.html の [data-x=表情] */
  const PZ = { surprise: 'u', trouble: 'u', shy: 'u', sad: 'd', cry: 'd' }, bodyN = (i, e, f) => `${i}-b${f}${PZ[B.face(i, e)] || ''}`;
  const spr = (i, e, x = 50, c = '', f = 1) => `<div class="sp ld ${c}" data-w="${i}" data-f="${f}" data-e="${B.face(i, e)}" data-x="${B.face(i, e)}" data-b="${bodyN(i, e, f)}" style="left:${x}%" role="img" aria-label="${esc(BCAST[i].n)}"><div class="br"><img class="bd" src="${BScene.url(bodyN(i, e, f))}" alt="" draggable="false">${head(i, e)}</div></div>`;
  /* 服：場所と時間で決まる（着がえはない）。お話ごとの決まりは data.js の BWEAR、途中で変わる時は物語の w 行
   * 1 衣装・2 ふだんの上着・3 最終夜の衣装・4 半そでの私服・5 部屋着・6 冬のコートとマフラー */
  const wear = (pl, tm, side) => (pl === 'room' ? 5 : ['sea', 'airport'].includes(pl) || tm === 'snow' ? 6 : (pl === 'street' && tm === 'day') || (side && pl === 'studio' && tm === 'night') ? 4 : ['stage', 'hall', 'set'].includes(pl) || (pl === 'dressing' && tm !== 'eve') || (!side && ['roof', 'office', 'studio'].includes(pl) && tm !== 'day') ? 1 : 2);
  const AIRS = (pl, tm) => (tm === 'rain' ? 'rain' : pl === 'sea' ? 'sea' : pl === 'stage' || pl === 'hall' ? 'crowd' : ['street', 'roof', 'car', 'fair', 'airport'].includes(pl) ? 'town' : '');
  const POS = { 1: [50], 2: [27, 75], 3: [15, 50, 82] };

  /* ---------- 称号 ---------- */
  const ACH = { first: () => META.seen.c1, clue5: () => Object.keys(META.cl).length >= 5, clueall: () => Object.keys(BCLUE).every(c => META.cl[c]), judge: () => META.jd, noMiss: () => S?.done && S.jd >= 3 && !S.miss, live: () => Object.keys(META.lv).length, liveS: () => Object.values(META.lv).includes('S'), liveAll: () => ['r', 'a', 'k', 'x'].every(k => META.lv[k] === 'S'), full: () => META.full, waltz: () => META.seen.c6, r: () => META.end.rbest, a: () => META.end.abest, k: () => META.end.kbest, x: () => META.end.xend, bad: () => ['rbad', 'abad', 'kbad', 'bad1', 'bad2'].some(k => META.end[k]), diary: () => ids.some(i => (META.top[i] || 0) >= BDLV.at(-1)), side: () => ids.some(i => [1, 2, 3, 4, 5].every(n => META.seen[i + '.' + n])), all: () => B.ENDS.every(k => META.end[k]) };
  function award() { if (S?.aff) for (const i of ids) META.top[i] = Math.max(META.top[i] || 0, S.aff[i] || 0); const L = Object.keys(BACH).filter(k => !META.ach[k] && ACH[k]()); L.forEach((k, j) => { META.ach[k] = 1; setTimeout(() => { say(`称号「${BACH[k][0]}」`); snd('clue'); }, 700 + j * 2400); }); saveMeta(); }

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
    scr = 'title'; bPlaying = false; stop(); replay = false; BScene.music.play(META.end.xend ? 'warm' : 'dark'); BScene.air.play(META.end.xend ? '' : 'rain'); const a = store.get(KEY.auto, null), go = B.okS(a) && !a.done, dawn = META.end.xend;
    H(app, `<div class="ttl${dawn ? '' : ' rn'}"><div class="bg">${dawn ? BScene.bg('roof', 'day') : BScene.bg('street', 'rain')}</div>${air(dawn ? 'day' : 'rain')}<div class="cast n3">${spr('allen', 'smile', 21)}${spr('rei', dawn ? 'tender' : 'cool', 79)}${spr('ritsu', dawn ? 'smile' : 'normal', 50)}</div><div class="vg"></div>
<div class="tl"><p>${dawn ? '三人のうち、だれも、嘘をついていない' : '三人のうち、ひとりが嘘をついている'}</p><h1>嘘つきのリボン</h1>${ribbon}</div><nav>${go ? `<button class="pri" data-t="cont">つづきから<small>${esc(a.name)}・${esc(where(a))}</small></button>` : ''}<button class="${go ? '' : 'pri'}" data-t="new">はじめから</button><div class="two"><button data-t="gal">ギャラリー<small>${gN()} / ${GALL().length}</small></button><button data-t="album">アルバム<small>結末 ${nEnd()} / ${TOTAL}</small></button></div><div class="thr"><button data-t="load">ロード</button><button data-t="chart">物語の地図</button><button data-t="ach">称号</button></div><div class="two"><button data-t="opt">設定</button><a class="btn" href="${esc(CFG.home)}">ホームへ</a></div></nav></div>`);
    app.onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; BScene.music.wake(); snd('tap'); ({ cont: () => resume(a), new: newGame, load: () => slots(0), gal: () => gallery(), album: () => album(), chart, ach: achSh, opt })[b.dataset.t](); };
  }
  const CHN = ['', '第一章', '第二章', '第三章', '第四章', '第五章', '第六章', '第七章'], label = k => (B.isEnd(k) ? '結末' : /after$/.test(k) ? '後日談' : B.URAS[k] ? '裏の章' : B.isSide(k) ? 'ふたりの時間' : k[0] === 'c' ? CHN[+k[1]] : k[0] === 'x' ? '三人・' + CHN[+k[1]] : BCAST[B.RT[k[0]]].c + '・' + CHN[+k[1]]);
  const where = o => { const k = o.cur || o.next; return o.done ? '結末のあと' : (o.cur ? '' : '自由時間・次は ') + `${label(k)}「${B.SC[k].title}」`; };
  function resume(o) { S = structuredClone(o); S.cur ? scene(S.cur, B.okAt(S)) : S.done ? title() : home(); }
  function newGame() {
    openSheet(`<h2>あなたの名前</h2><p class="mut">23歳、男性。芸能事務所の、新人マネージャー。身長174センチ。大道具のバイトで鍛えた、大きな手が取り柄。</p><label class="fl">名前（8文字まで）<input id="nmi" maxlength="8" value="ハル" autocomplete="off"></label><p class="mut">このお話は、すべて架空のものです。登場人物は全員20歳以上です。</p><button class="pri wide" data-go>物語をはじめる</button>`, b => { if ('go' in b.dataset) { S = B.fresh(cleanName($('#nmi').value) || 'ハル'); shOff = null; closeSheet(); scene('c1'); } });
  }

  /* ---------- 場面をすすめる ---------- */
  function scene(k, at) { S.cur = k; if (!at) delete S.at; put(); if (!at && /^[crakx]\d$/.test(k)) { META.snap[k] = structuredClone(S); saveMeta(); } play(k, () => done(k), at); }
  function done(k) {
    delete S.at;    META.seen[k] = 1; if (B.isEnd(k)) META.end[k] = 1; if (B.isEnd(k)) S.done = 1; award();
    const n = B.after(S, k); put(); if (n === null) return endCard(k); n ? scene(n) : home(B.isSide(k) ? '' : S.box.some(m => m.r < 0 && m.at === k) ? 'メッセージが届いています' : '');
  }

  /* ---------- 自由時間 ---------- */
  let talkN = 0, talkT = 0;
  const RK = a => ['はじめまして', '顔なじみ', '気になる人', '特別な人', '離れられない人', '運命の人'][[20, 50, 90, 130, 175].filter(x => a >= x).length];
  const guard = () => { app.classList.add('gd'); setTimeout(() => app.classList.remove('gd'), 600); }; // 画面が変わった直後の、押しまちがいを防ぐ
  function home(msg) {
    guard();
    scr = 'home'; bPlaying = false; stop(); put(); const L = B.around(S); if (!L.includes(sel)) sel = L[0]; const song = { ritsu: 'ritsu', allen: 'allen', rei: 'rei' };
    const pl = [['office', 'night'], ['roof', 'eve'], ['studio', 'eve'], ['cafe', 'day'], ['office', 'rain'], ['roof', 'night'], ['dressing', 'eve']][(+S.next[1] || 0) % 7]; BScene.air.play(AIRS(...pl));
    const draw = () => {
      const c = BCAST[sel], k = B.side(S, sel), ep = !/\.t/.test(k), un = S.box.filter(m => m.r < 0).length, nx = S.ep[sel] < 5 ? B.NEED[S.ep[sel]] : 0; BScene.music.play(song[sel]);
      H(app, `<div class="hm${tone(pl[1])}" style="--c:${c.col}"><div class="bg">${BScene.bg(...pl)}</div>${air(pl[1])}<div class="cast" data-h="talk">${spr(sel, S.aff[sel] >= 50 ? { ritsu: 'smile', allen: 'smile', rei: 'tender' }[sel] : 'normal', 50, '', wear(...pl, true))}</div><div class="vg"></div><div class="lt"></div>
<div class="hd"><div><small>自由時間${S.free ? `　あと${S.free}回` : ''}</small><b>次は「${esc(B.SC[S.next].title)}」</b></div><button data-h="menu">メニュー</button></div>
<div class="vn"><small>${esc(c.tag)}</small>${esc(c.n)}</div><div class="say" id="sy" hidden></div>
<div class="hf"><div class="pk">${L.map(i => `<button data-p="${i}" aria-pressed="${i === sel}" style="--k:${BCAST[i].col}" aria-label="${esc(BCAST[i].n)}"><span style="background-image:url(${img(i, 'normal')})"></span><em>${esc(BCAST[i].c)}</em>${S.free && S.ep[i] < 5 && !/\.t/.test(B.side(S, i)) ? `<i class="nw">第${S.ep[i] + 1}話</i>` : ''}</button>`).join('')}</div>
<div class="rk"><span>${RK(S.aff[sel])}</span><div class="br0" role="img" aria-label="好感度 ${S.aff[sel]}"><i style="width:${Math.min(100, S.aff[sel] / B.BEST * 100)}%"></i></div></div>
<div class="go">${S.free ? `<button class="pri" data-h="visit">${esc(c.c)}に会いに行く<small>${ep ? `第${S.ep[sel] + 1}話「${esc(B.SC[k].title)}」` : nx > S.aff[sel] ? 'もっと仲よくなると、次の話へ' : 'ふたりで話す'}</small></button>` : `<button class="pri" data-h="next">次の章へ<small>${esc(label(S.next))}</small></button>`}<button data-h="phone">スマホ${un ? `<i class="bdg">${un}</i>` : ''}</button></div>
<div class="sm"><button data-h="note">手がかり帳</button><button data-h="gal">ギャラリー</button><button data-h="diary">裏日記</button>${S.free ? '<button data-h="skip">次の章へ</button>' : '<button data-h="chart">物語の地図</button>'}</div></div></div>`);
    };
    draw(); if (msg) { say(msg); snd('msg'); }
    app.onclick = e => {
      const b = e.target.closest('[data-p],[data-h]'); if (!b) return talk(); BScene.music.wake(); if (b.dataset.p) { snd('tap'); sel = b.dataset.p; return draw(); }
      const h = b.dataset.h; if (h !== 'talk') snd('tap'); ({ talk, menu, phone: () => phone(draw), note: () => note(), chart: () => chart(), diary: () => diary(sel), gal: () => gallery(), visit: () => scene(B.visit(S, sel)), next: () => scene(B.go(S)), skip: () => ask('のこりの自由時間を使わずに、次の章へ進みますか？', '進む', () => scene(B.go(S))) })[h]();
    };
  }
  const svg = p => `<svg class="ic" viewBox="0 0 48 48" aria-hidden="true">${p}</svg>`, icon = c => svg(BCLUE[c][0]);
  const MEDAL = '<circle cx="24" cy="18" r="11"/><path d="M24 11l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7zM17 27l-4 15 11-5 11 5-4-15"/>';
  /* 手がかり帳 */
  const card = (c, on) => `<${on ? 'button' : 'div'} class="ck" ${on ? `data-c="${c}"` : ''}>${icon(c)}<b>${esc(BCLUE[c][1])}</b><small>${esc(BCLUE[c][2])}</small></${on ? 'button' : 'div'}>`;
  function word() {
    const n = BWORD.filter(w => !w[0] || META.seen[w[0]]).length; openSheet(`<h2>人と言葉<span>${n} / ${BWORD.length}</span></h2>${NTAB(1)}${BWORD.map(([k, t, d, ...m]) => (!k || META.seen[k] ? `<div class="wd"><b>${esc(t)}</b><p>${esc(d)}</p>${m.map(([x, y]) => (META.seen[x] ? `<p class="ad">${esc(y)}</p>` : '<p class="lk">――つづきは、物語の先で</p>')).join('')}</div>` : '<div class="wd lk"><b>？？？</b></div>')).join('')}`, b => 'n0' in b.dataset && note()); snd('page');
  }
  const NTAB = w => `<div class="seg"><button data-n0 aria-pressed="${!w}">手がかり</button><button data-n1 aria-pressed="${!!w}">人と言葉</button></div>`;
  function note() { openSheet(`<h2>手がかり帳<span>${S.cl.length} / ${Object.keys(BCLUE).length}</span></h2>${NTAB(0)}${S.cl.length ? `<div class="cks">${S.cl.map(c => card(c)).join('')}</div>` : '<p class="mut">まだ、何も見つかっていません。</p>'}<p class="mut">相手の言い分が嘘だと思ったら、手がかりをつきつけましょう。</p>`, b => 'n1' in b.dataset && word()); snd('page'); }
  /* 裏日記 */
  function diary(i) { const a = Math.max(META.top[i] || 0, S?.aff?.[i] || 0); openSheet(`<h2>${esc(BCAST[i].c)}の裏日記</h2>${BDIARY[i].map((d, n) => (a >= BDLV[n] ? `<div class="di" style="--c:${BCAST[i].col}"><small>${n + 1}</small><p>${tx(d)}</p></div>` : `<div class="di lk"><small>${n + 1}</small><p>もっと仲よくなると、読めます</p></div>`)).join('')}`); snd('page'); }
  /* 物語の地図：読んだ章から、その時の好感度のまま読み直せる */
  function chart() {
    const nd = k => { const on = META.snap[k] && META.seen[k], e = B.isEnd(k); return `<button class="nd${e ? ' en' : ''}" data-n="${k}" ${on || (e && META.end[k]) ? '' : 'disabled'}><small>${e ? EN(k) : esc(label(k))}</small>${on || META.end[k] ? esc(B.SC[k].title) : '？？？'}</button>`; }, col = r => `<div class="cl"><h3>${r === 'x' ? '三人' : esc(BCAST[B.RT[r]].c)}</h3>${Array.from({ length: B.LAST[r] }, (_, n) => nd(r + (n + 1))).join('')}${(r === 'x' ? ['xend'] : [r + 'best', r + 'good', r + 'bad']).map(nd).join('')}</div>`;
    openSheet(`<h2>物語の地図</h2><p class="mut">読んだ章を選ぶと、その時の好感度のまま、そこから読み直せます。</p><div class="cv">${Array.from({ length: B.LAST.c }, (_, n) => nd('c' + (n + 1))).join('')}<div class="two">${nd('bad1')}${nd('bad2')}</div></div><div class="cr">${['r', 'a', 'k', 'x'].map(col).join('')}</div>`, b => { const k = b.dataset.n; if (!k || !META.snap[k]) return; ask(`「${esc(B.SC[k].title)}」から読み直しますか？<br><small>いまの続きは、セーブしていないと消えます。</small>`, '読み直す', () => { const c = structuredClone(META.snap[k]); if (S?.name) c.name = S.name; S = c; scene(k); }); });
  }
  function achSh() { openSheet(`<h2>称号<span>${Object.keys(META.ach).length} / ${Object.keys(BACH).length}</span></h2><div class="cks">${Object.entries(BACH).map(([k, [n, d]]) => `<div class="ck ac${META.ach[k] ? '' : ' lk'}">${svg(META.ach[k] ? MEDAL : '<circle cx="24" cy="24" r="3"/>')}<b>${META.ach[k] ? esc(n) : '？？？'}</b><small>${esc(d)}</small></div>`).join('')}</div>`); }
  function talk() {
    const T = BTALK[sel], [e, t] = T[talkN++ % T.length], y = $('#sy'); if (!y) return; snd('pick'); y.hidden = false; H(y, tx(t)); setFace(app.querySelector('.sp'), sel, e, 1); mouthOn(1); setTimeout(() => mouthOn(0), Math.min(2600, t.length * 70)); clearTimeout(talkT); talkT = setTimeout(() => { if ($('#sy') === y) y.hidden = true; }, 4200);
  }
  function phone(off) {
    const draw = () => openSheet(`<h2>メッセージ</h2>${S.box.length ? S.box.map((m, j) => { const [t, ...o] = BMSG[m.i][m.k]; return `<div class="ms">${fc(m.i, 'smile')}<div><b>${esc(BCAST[m.i].c)}</b><p class="bl">${tx(t)}</p>${m.r < 0 ? `<div class="rp">${o.map((x, r) => `<button data-r="${j}.${r}"><span>${tx(x[0])}</span></button>`).join('')}</div>` : `<p class="bl me">${tx(o[m.r][0])}</p><p class="bl">${tx(o[m.r][2])}</p>`}</div></div>`; }).join('') : '<p class="mut">まだ届いていません。仲よくなると、章のあとに届きます。</p>'}`, b => { if (!b.dataset.r) return; const [j, r] = b.dataset.r.split('.').map(Number), m = S.box[j]; m.r = r; const n = BMSG[m.i][m.k][r + 1][1]; B.add(S, m.i, n); put(); snd(n > 1 ? 'up' : 'pick'); again(draw); if (n) say(`${BCAST[m.i].c}　好感度＋${n}`); }, off); draw();
  }
  function menu() { openSheet(`<h2>メニュー</h2><button class="wide" data-m="save">セーブ</button><button class="wide" data-m="load">ロード</button><div class="two" style="margin-top:9px"><button data-m="chart">物語の地図</button><button data-m="ach">称号</button></div><button class="wide" data-m="opt">設定</button><button class="wide" data-m="ttl">タイトルへ</button><p class="mut" style="margin-top:14px">すすんだところは、自動でセーブされています。記録は、この端末の中だけに残ります。</p>`, b => { const m = b.dataset.m; if (!m) return; closeSheet(); ({ save: () => slots(1), load: () => slots(0), opt, chart, ach: achSh, ttl: title })[m](); }); }
  function slots(w) {
    const L = saves(); openSheet(`<h2>${w ? 'セーブ' : 'ロード'}</h2>${[0, 1, 2, 3].map(i => { const o = L[i], ok = B.okS(o?.S); return `<button class="slot" data-s="${i}" ${!w && !ok ? 'disabled' : ''}><b>${i + 1}</b>${ok ? `<span>${esc(o.S.name)}・${esc(where(o.S))}<small>${esc(new Date(o.at).toLocaleString('ja-JP', { dateStyle: 'medium', timeStyle: 'short' }))}</small></span>` : '<span>なし</span>'}</button>`; }).join('')}`, b => { if (b.dataset.s == null) return; const i = +b.dataset.s; if (w) { L[i] = { at: Date.now(), S: scr === 'play' ? store.get(KEY.auto, S) : structuredClone(S) }; store.set(KEY.slots, L); snd('up'); return slots(1); } shOff = null; closeSheet(); resume(L[i].S); });
  }
  function opt() {
    const sg = (k, L) => `<div class="seg">${L.map(([n, v]) => `<button data-set="${k}" data-v="${v}" aria-pressed="${OPT[k] === v}">${n}</button>`).join('')}</div>`, rg = (k, n) => `<label class="fl">${n}<input type="range" data-rg="${k}" min="0" max="1" step=".05" value="${OPT[k]}"></label>`;
    openSheet(`<h2>設定</h2>${rg('bgm', '音楽の大きさ')}${rg('se', '効果音・環境音の大きさ')}<p class="fl">文字の速さ</p>${sg('sp', [['ゆっくり', .55], ['ふつう', 1], ['はやい', 2.2], ['すぐ出す', 99]])}<p class="fl">オートの待ち時間</p>${sg('as', [['短い', .6], ['ふつう', 1], ['長い', 1.6]])}<p class="fl">文字の大きさ</p>${sg('fs', [['小', .9], ['中', 1], ['大', 1.15]])}<p class="fl">スキップ</p>${sg('rd', [['すべて', 0], ['読んだ場面だけ', 1]])}<p class="fl">ライブの難しさ</p>${sg('lv', [['かんたん', 0], ['ふつう', 1], ['むずかしい', 2]])}<p class="fl">ライブのタイミング（音とずれる時）</p>${sg('off', [['はやめ', -.06], ['ふつう', 0], ['おそめ', .06], ['もっと', .12]])}<button class="wide" style="margin-top:26px" data-del>すべての記録を消す</button>`, b => {
      if (b.dataset.set) { const k = b.dataset.set; OPT[k] = +b.dataset.v; store.set('opt', OPT); snd('tap'); sheet.querySelectorAll(`[data-set="${k}"]`).forEach(x => x.setAttribute('aria-pressed', x === b)); size(); }
      if ('del' in b.dataset) ask('セーブもアルバムも、すべて消しますか？ 元に戻せません。', '消す', () => { for (const k of Object.values(KEY)) store.set(k, null); META = structuredClone(EMPTY); S = null; title(); });
    });
    sheet.querySelectorAll('[data-rg]').forEach(x => (x.oninput = () => { OPT[x.dataset.rg] = +x.value; store.set('opt', OPT); x.dataset.rg === 'bgm' ? BScene.music.set(OPT.bgm) : BScene.music.se(OPT.se); }));
  }
  const size = () => app.style.setProperty('--fs', OPT.fs); size();

  /* ---------- 物語 ---------- */
  /* しおり：読んでいる行と、その時の舞台。1行ごとに控えて、アプリを閉じてもそこから読める（選んだあとの返事の途中なら、その選択肢にもどる） */
  let doneF = null, MUS = '', CGN = '', NEAR = 0;
  const mark0 = i => { S.at = { i, n: cur.L.length, b: PL, s: CAST, f: FACE, u: MUS, c: CGN, w: fit, z: NEAR, e: emoOk ? 1 : 0 }; put(); };
  function play(k, fin, at) {
    const s = B.SC[k]; scr = 'play'; bPlaying = true; Q = structuredClone(s.L).map((x, i) => ({ ...x, _i: i })); if (at) Q = Q.slice(at.i); CGN = ''; NEAR = 0; cur = s; doneF = fin; LOG = []; CAST = []; FACE = {}; full = ''; emoOk = !!s.id && !replay && (!at || !!at.e);
    fit = at ? at.w : BWEAR[k] || 0; MUS = at ? at.u : s.mood || s.id || 'dark'; for (const n of new Set([BGAL[k], ...s.L.map(x => x.cg)].filter(Boolean))) new Image().src = BScene.url('cg-' + n); BScene.music.play(MUS); const col = s.id ? BCAST[s.id].col : 'var(--gold)';
    H(app, `<div class="pl" style="--c:${col}"><div class="bg"></div><div id="air"></div><div class="cast"></div><div class="cg" id="cg"></div><div class="vg"></div><div class="lt"></div><div id="fx" aria-hidden="true"></div><div id="ov"></div>
<div class="tb"><span>${esc(s.title)}</span><button data-v="full" class="fu" aria-label="全画面で見る">${FU}</button><button data-v="log">メニュー</button><button data-v="auto" aria-pressed="${auto}">オート</button><button data-v="skip" aria-pressed="${skip}">スキップ</button></div><div class="bx" id="bx"><div class="nm" id="nm"></div><p id="tx" aria-live="polite"></p><i class="nx" id="nx"></i></div><div class="cho" id="cho"></div>${emoOk ? '<button class="emb" data-v="emo" aria-label="エモートを送る">😊<small>エモート</small></button>' : ''}</div>`);
    place(...(at ? at.b : [s.pl, s.tm])); if (at) { FACE = { ...at.f }; stage(at.s); if (at.c) cg(at.c); if (at.z && CAST.length === 1) { NEAR = 1; app.querySelector('.cast').classList.add('near'); } } else if (s.id) stage([s.id]); app.onclick = tap;
    const t = document.createElement('div'); t.className = 'cap'; t.innerHTML = `<small>${esc(label(k))}</small><b>${esc(s.title)}</b>${ribbon}<em>${at ? 'つづきから' : `${BPLACE[s.pl]}・${BTIME[s.tm]}`}</em>`; app.firstChild.append(t); const wait = skip ? 250 : 2050; setTimeout(() => t.remove(), 2500); setTimeout(() => scr === 'play' && cur === s && step(), wait);
  }
  function place(pl, tm) { const p = app.querySelector('.pl'), g = p.querySelector('.bg'), o = [...g.children]; g.insertAdjacentHTML('beforeend', BScene.bg(pl, tm)); setTimeout(() => o.forEach(x => x.remove()), 1200); p.className = 'pl' + tone(tm); H($('#air'), air(tm)); PL = [pl, tm]; BScene.air.play(AIRS(pl, tm)); dress(); }
  let PL = ['office', 'day'];
  const outf = () => fit || wear(...PL, !!cur?.id), dress = () => app.querySelectorAll('.cast .sp').forEach(e => { const f = outf(); if (e.dataset.w && e.dataset.f !== String(f)) { e.dataset.f = f; setBody(e); } });
  /* 体の絵をかえる：新しい絵が読めてから、前の絵を消す */
  function setBody(el) {
    const n = bodyN(el.dataset.w, el.dataset.e, el.dataset.f); if (el.dataset.b === n) return; el.dataset.b = n;
    const old = [...el.querySelectorAll('.bd')], im = old.at(-1).cloneNode(); im.src = BScene.url(n); const go = () => { if (el.dataset.b !== n) return; old.at(-1).after(im); requestAnimationFrame(() => old.forEach(x => x.remove())); }; im.decode ? im.decode().then(go, go) : go();
  }
  /* 立っている人をそろえる（いなくなる人は消え、来る人は現れる） */
  function stage(L) {
    const c = app.querySelector('.cast'); c.classList.remove('near'); const P = POS[L.length] || [];
    for (const e of [...c.children]) if (!L.includes(e.dataset.w)) { e.classList.add('in'); setTimeout(() => e.remove(), 520); e.dataset.w = ''; }
    c.className = 'cast' + (L.length > 1 ? ' n' + L.length : ''); CAST = L;
    L.forEach((i, j) => { let e = c.querySelector(`[data-w="${i}"]`); if (!e) { c.insertAdjacentHTML('beforeend', spr(i, FACE[i] || 'normal', P[j], 'in', outf())); e = c.lastElementChild; void e.offsetWidth; requestAnimationFrame(() => e.classList.remove('in')); } e.style.left = P[j] + '%'; });
  }
  /* 表情を変える：新しい絵を重ねてから、前の絵を消す */
  function setFace(el, i, e, hop) {
    if (!el) return; const b = el.querySelector('.br'), old = [...b.querySelectorAll('.hd')], top = old.at(-1), key = B.face(i, e);
    if (top && el.dataset.e !== key) { el.dataset.e = el.dataset.x = key; setBody(el); b.insertAdjacentHTML('beforeend', head(i, e)); const n = b.lastElementChild, im = [...n.children]; n.style.opacity = 0; const go = () => { n.style.opacity = 1; setTimeout(() => old.forEach(x => x.remove()), 230); }; Promise.all(im.map(x => x.decode?.().catch(() => {}))).then(go); }
    if (hop && !OPT.still) { el.classList.remove('hop'); void el.offsetWidth; el.classList.add('hop'); }
  }
  const mouthOn = v => app.querySelectorAll('.cast .sp').forEach(e => e.classList.toggle('tk', v && (CAST.length < 2 || !e.classList.contains('dm'))));
  const light = i => app.querySelectorAll('.cast .sp').forEach(e => e.classList.toggle('dm', !!i && e.dataset.w !== i));
  const stop = () => { clearTimeout(autoT); clearInterval(typing); typing = 0; auto = skip = false; };
  const busy = () => !!app.querySelector('.pl.bare') || sheet.classList.contains('on') || $('#cho')?.classList.contains('on');
  /* 全画面：文字とボタンをかくして、絵だけを見る。もう一度タップでもどる */
  function bare(on) { const p = app.querySelector('.pl'); if (!p) return; p.classList.toggle('bare', on); if (on) { clearTimeout(autoT); say('タップすると、もどります'); } else if ((auto || skip) && full && !typing) endLine(); }
  function tap(e) {
    if (app.querySelector('.pl.bare')) return bare(false);
    const b = e.target.closest('button'); BScene.music.wake(); if (b?.dataset.v === 'full') { snd('tap'); if (typing) { clearInterval(typing); typing = 0; H($('#tx'), tx(full)); endLine(); } return bare(true); }
    if (b?.dataset.v) {
      const v = b.dataset.v; if (v === 'log') return openSheet(`<h2>これまでの会話</h2><div class="lg">${LOG.map(([n, t]) => `<p>${n ? `<b>${esc(n)}</b>` : ''}${tx(t)}</p>`).join('')}</div>${replay ? '' : '<div class="two"><button data-nt>手がかり帳</button><button data-sv>セーブ</button></div>'}<button class="wide" data-q>${replay ? 'アルバムへ戻る' : 'タイトルへ戻る'}</button>${replay ? '' : '<p class="mut" style="margin-top:8px">読んだ所は、自動で保存されています。</p>'}`, x => { if ('nt' in x.dataset && S?.cl) return note(); if ('sv' in x.dataset) return slots(1); if ('q' in x.dataset) { shOff = null; closeSheet(); const r = replay; S = null; title(); if (r) album(); } }); if (v === 'emo') return emoSh();
      if (v === 'auto') { auto = !auto; skip = false; } else { skip = !skip; auto = false; if (skip && OPT.rd && !replay && !META.seen[cur.k]) { skip = false; say('まだ読んでいない場面です'); } } app.querySelectorAll('[data-v=auto],[data-v=skip]').forEach(x => x.setAttribute('aria-pressed', x.dataset.v === 'auto' ? auto : skip)); if (!typing && full && !busy()) { clearTimeout(autoT); step(); } return;
    }
    if (b?.dataset.o != null) return pick(+b.dataset.o);
    if (busy() || !full && !typing) return;
    if (typing) { clearInterval(typing); typing = 0; H($('#tx'), tx(full)); return endLine(); }
    clearTimeout(autoT); step();
  }
  /* 話の終わりの幕：エモートと「To be continued…」。続けてタップして、次の画面のボタンを押してしまわないように、少しのあいだタップをきかなくする */
  let jump = 0;
  const BYE = {
    ritsu: [['👋', 'えへへ……。また、あした、です。'], ['🥺', 'もう、おしまい……？　……また、来てくださいね。'], ['🎵', '帰り道、鼻歌、うたっちゃいそうです。']],
    allen: [['😉', 'つづきは、また今度。……待たせないでよ？'], ['😏', '今日のぼく、高くつくからね。'], ['💫', '……ばいばい。ほんとに、来てよね。']],
    rei: [['☕', '……気をつけて、帰れ。'], ['🌙', '……もう、遅い。続きは、また。'], ['🤝', '……悪くない、時間だった。']],
  };
  function tbc(f) {
    const o = $('#ov'), i = (CAST.at(-1) && CAST.length === 1 ? CAST[0] : cur.id) || CAST[0], [em, line] = i ? BYE[i][Math.random() * 3 | 0] : ['', ''], k = cur, wasAuto = auto || skip; fin = /after$/.test(cur.k) || B.URAS[cur.k], end = B.isEnd(cur.k), pic = BGAL[cur.k], first = pic && !META.seen[cur.k]; if (end && !pic) return f?.(); stop(); snd('page'); if (first) { META.gn[cur.k] = 1; saveMeta(); }
    const go2 = pic ? `<div class="tbp"><img src="${BScene.url('cg-' + pic)}" alt=""></div><button class="fu" data-full aria-label="全画面で見る">${FU}</button><b class="tbg">${first ? '<i>NEW</i>' : ''}${esc(label(cur.k))}「${esc(cur.title)}」<small>${first ? 'この話の一枚が、ギャラリーに入りました' : 'この話の一枚'}</small></b>` : '';
    H(o, `<div class="tbc${pic ? ' pic' : ''}" style="--c:${i ? BCAST[i].col : 'var(--gold)'}">${go2}<div class="tbx">${end ? '' : i ? `<div class="tbf">${fc(i, { ritsu: 'smile', allen: 'smirk', rei: 'tender' }[i])}<b>${em}</b></div><p>${esc(line)}</p>` : ''}${end ? '' : `<h2>${fin ? 'Fin.' : 'To be continued…'}</h2>${ribbon}`}<small>タップして、つぎへ</small></div></div>`); if (first) snd('clue');
    let ok = 0; const go = () => { if (!ok || cur !== k) return; ok = 0; o.onclick = null; H(o, ''); f?.(); };
    setTimeout(() => { ok = 1; o.firstChild?.classList.add('on'); if (wasAuto) setTimeout(() => o.querySelector('.tbc.bare') || go(), 2200); }, 1300); o.onclick = ev => { ev.stopPropagation(); const t = o.firstChild; if (t.classList.contains('bare')) return t.classList.remove('bare'); if (ev.target.closest('[data-full]')) { snd('tap'); return t.classList.add('bare'); } go(); };
  }
  function step() {
    clearTimeout(autoT); const s = Q.shift(); $('#nx')?.classList.remove('on'); full = '';
    if (!s) { const f = doneF; doneF = null; const a = auto, k = skip; stop(); auto = a; skip = k && replay ? false : k; bPlaying = false; return !cur || jump ? ((jump = 0), f?.()) : tbc(f); }
    if (s._i != null && !replay) mark0(s._i);
    if (s.s) { stage(s.s); NEAR = 0; return later(260); }
    if (s.b) { place(...s.b); return later(520); }
    if (s.cg != null) { cg(s.cg); return later(900); }
    if (s.intro) return intro(s.intro); if (s.g) return found(s.g); if (s.j) return debate(s); if (s.l) return stageLive(s.l);
    if (s.fit) { fit = s.fit; dress(); } else if (s.air) BScene.air.play(s.air === 'none' ? '' : s.air); else if (s.u) BScene.music.play((MUS = s.u)); else if (s.e) mark(s.e); else if (s.x) fx(s.x);
    else if (s.z != null) { NEAR = s.z; app.querySelector('.cast').classList.toggle('near', !!s.z && CAST.length === 1); if (s.z) snd('beat'); }
    else if (s.q != null) return choices(s);
    else return line(s);
    step();
  }
  const later = ms => { const c = cur; setTimeout(() => scr === 'play' && cur === c && step(), skip ? 40 : ms); };
  function cg(n) { CGN = n; const e = $('#cg'); if (n) { const u = BScene.url('cg-' + n); META.cg[n] = 1; saveMeta(); e.classList.toggle('w', n === 'hug'); H(e, `<div class="b" style="background-image:url(${u})"></div><div class="f"><img src="${u}" alt=""></div>`); e.classList.add('on'); } else e.classList.remove('on'); }
  function line(s) {
    const who = s.c ? s.w : '', n = who ? BCAST[who].c : s.v || (s.m ? nm() : ''), t = s.t || s.m || s.n; LOG.push([n, t]);
    if (who) { if (!CAST.includes(who)) stage([who]); FACE[who] = s.c; const el = app.querySelector(`.cast [data-w="${who}"]`); setFace(el, who, s.c, 1); if (CAST.length > 1) app.querySelector('.cast').append(el); app.querySelector('.pl').style.setProperty('--c', BCAST[who].col); light(CAST.length > 1 ? who : ''); } else if (s.v) light('-'); else light('');
    $('#bx').className = 'bx ' + (who ? 'c' : s.v ? 'v' : s.m ? 'm' : 'n'); H($('#nm'), esc(n) + (who ? `<small>${BCAST[who].en}</small>` : '')); full = t; const P = plain(t), el = $('#tx'); let i = 0;
    mouthOn(!!who); if (skip || OPT.sp > 50 || matchMedia('(prefers-reduced-motion:reduce)').matches) { H(el, tx(t)); return endLine(); }
    const part = () => { const k = i | 0; H(el, esc(P.slice(0, k)) + '<s>' + esc(P.slice(k)) + '</s>'); }; part(); clearInterval(typing); typing = setInterval(() => { i += OPT.sp * 1.1; if (i >= P.length) { clearInterval(typing); typing = 0; H(el, tx(t)); return endLine(); } part(); }, 34);
  }
  function endLine() { mouthOn(0); $('#nx').classList.add('on'); if (skip) autoT = setTimeout(() => !busy() && step(), 90); else if (auto) autoT = setTimeout(() => !busy() && step(), (900 + full.length * 62) * OPT.as); }
  let nowQ = null;
  function choices(s) {
    nowQ = s; skip = false; app.querySelector('[data-v=skip]')?.setAttribute('aria-pressed', false); light(''); if (s.q) { $('#bx').className = 'bx n'; $('#nm').textContent = ''; H($('#tx'), tx(s.q)); LOG.push(['', s.q]); }
    const c = $('#cho'); H(c, s.o.map((o, i) => { const ok = replay ? !o.to : B.can(S, o), sp = o.nd || o.rt === 'x'; return `<button data-o="${i}" style="--i:${i}" class="${sp ? 'sp1' : ''}" ${ok ? '' : 'disabled'}>${sp ? `<small>${ok ? '★ 絆の選択肢' : o.rt ? '★ 3人みんなと仲よくなると選べる' : '★ もっと仲よくなると選べる'}</small>` : ''}<span>${tx(o.t)}</span></button>`; }).join('')); c.classList.add('on');
  }
  function pick(i) {
    const o = nowQ.o[i]; $('#cho').classList.remove('on'); H($('#cho'), ''); snd('pick'); LOG.push([nm(), '▶ ' + o.t]);
    if (!replay) { const up = []; for (const [w, n] of Object.entries(o.k)) { B.add(S, w, n); if (n > 0) up.push(w === 't' ? '手がかり' : BCAST[w].c); else if (n < 0) snd('down'); } const big = Math.max(0, ...Object.values(o.k)); if (up.length) heartUp(big, up); if (o.rt) S.rt = o.rt; if (o.g) o.r.push({ g: o.g }); }
    Q.unshift(...o.r); if (o.to && !replay) { Q = [...o.r]; jump = 1; doneF = () => scene(o.to); } step();
  }
  /* 登場の札：はじめて会う人の名前を、大きく出す */
  const LINE = { ritsu: '泣いた数だけ、強くなれる', allen: 'その笑顔は、いくらで売れる', rei: '言えなかった、ひとことがある' };
  function intro(i) {
    const o = $('#ov'), c = BCAST[i], k = cur; snd('slam');
    H(o, `<div class="nt0" style="--c:${c.col}"><i class="nb"></i><div class="ns"><img src="${BScene.url(i + '-b1')}" alt=""><img class="nh" src="${img(i, { ritsu: 'normal', allen: 'smile', rei: 'cool' }[i])}" alt=""></div><div class="nn"><small>${esc(c.en)}</small><b>${esc(c.n)}</b><span>${c.age}歳　${esc(c.job)}</span><em>${esc(LINE[i])}</em></div></div>`);
    let ok = 0; const go = () => { if (ok || cur !== k) return; ok = 1; o.onclick = null; H(o, ''); step(); };
    o.onclick = ev => { ev.stopPropagation(); go(); }; setTimeout(go, skip ? 400 : 3600);
  }
  /* 手がかりを見つけた */
  function found(g) {
    if (replay || !S.cl) return step(); if (!B.clue(S, g)) return step(); META.cl[g] = 1; snd('clue'); const o = $('#ov'), c = cur; H(o, `<div class="fd"><small>手がかりを見つけた</small>${icon(g)}<b>${esc(BCLUE[g][1])}</b><p>${esc(BCLUE[g][2])}</p></div>`); LOG.push(['', `【手がかり】${BCLUE[g][1]}`]);
    let ok = 0; const go = () => { if (ok || cur !== c) return; ok = 1; H(o, ''); step(); }; o.onclick = e => { e.stopPropagation(); go(); }; setTimeout(go, skip ? 500 : auto ? 2600 : 30000);
  }
  /* 推理：相手の言い分に、手がかりをつきつける */
  function debate(s) {
    skip = false; auto = false; app.querySelectorAll('[data-v=auto],[data-v=skip]').forEach(x => x.setAttribute('aria-pressed', false)); if (replay || !S.cl) { LOG.push(['', '「' + s.j + '」']); return step(); }
    const o = $('#ov'), prev = 'tense'; BScene.music.play(prev); snd('beat'); let miss = 0; const has = s.ok.some(c => S.cl.includes(c));
    const draw = () => H(o, `<div class="jd"><div class="jq"><small>相手の言い分</small><p>${tx(s.j)}</p></div><p class="jh">${miss ? esc(s.h) : 'この嘘をほどく手がかりは、どれ？'}</p><div class="cks">${S.cl.map(c => card(c, 1).replace('class="ck"', `class="ck${miss > 1 && s.ok.includes(c) ? ' hot' : ''}"`)).join('')}</div>${has ? '' : '<button class="wide" data-none>手がかりがない……言葉だけで、食い下がる</button>'}</div>`);
    draw(); o.onclick = e => {
      e.stopPropagation(); const b = e.target.closest('button'); if (!b) return; if ('none' in b.dataset) { S.miss++; LOG.push([nm(), '……それでも、俺は、信じません。']); H(o, ''); Q.unshift({ m: '……それでも、俺は、信じません。' }); return step(); }
      const c = b.dataset.c; if (!s.ok.includes(c)) { miss++; S.miss++; snd('wrong'); o.firstChild.classList.remove('shk'); void o.offsetWidth; draw(); o.firstChild.classList.add('shk'); return; }
      snd('slam'); META.jd = (META.jd || 0) + 1; S.jd++; if (!miss) { B.add(S, 't', 2); for (const i of B.around(S)) B.add(S, i, 3); } LOG.push([nm(), `▶ ${BCLUE[c][1]}をつきつけた`]); award();
      H(o, `<div class="ct"><i></i><b>その嘘、ほどけた</b><span>${icon(c)}</span><em>${esc(BCLUE[c][1])}</em></div>`); fx('flash'); o.onclick = null; const cc = cur; setTimeout(() => { if (cur !== cc) return; H(o, ''); if (!miss) heartUp(5, ['手がかり', 'みんな']); step(); }, 1900);
    };
  }
  /* ライブ本番 */
  function stageLive(id) {
    if (replay || !S.lv) return step(); const o = $('#ov'), was = skip; skip = false; auto = false; const who = B.RT[id], sn = BScene.LIVE[id];
    H(o, `<div class="lv in"><div class="li"><small>LIVE</small><h2>${esc(sn.n)}</h2><p>${who ? esc(BCAST[who].n) : '律・アレン・怜'}</p>${ribbon}<p class="mut">光が下の輪に重なったら、<br>その列をタップしてね。<br>あなたの手拍子が、歌を支えます。</p><button class="pri wide" data-go>手拍子を送る</button><button class="wide" data-auto>見守る（自動）</button></div></div>`);
    o.onclick = e => {
      e.stopPropagation(); const b = e.target.closest('button'); if (!b) return; if (!('go' in b.dataset) && !('auto' in b.dataset)) return; BScene.music.wake(); const as = 'auto' in b.dataset; o.onclick = e => e.stopPropagation();
      H(o, `<div class="lv"><div class="bg">${BScene.bg('stage', 'night')}</div><div class="bm">${many(5, i => `<i style="--i:${i}"></i>`)}</div><div class="cast ${who ? '' : 'n3'}">${who ? spr(who, { ritsu: 'smile', allen: 'smile', rei: 'tender' }[who], 50, 'sing', fit || 1) : spr('allen', 'smile', 17, 'sing', fit || 1) + spr('rei', 'tender', 82, 'sing', fit || 1) + spr('ritsu', 'smile', 50, 'sing', fit || 1)}</div><div class="pn">${many(26, i => `<i style="left:${i * 4}%;--k:${['#b58ae6', '#f0c863', '#6fa6ee'][who ? { ritsu: 0, allen: 1, rei: 2 }[who] : i % 3]};animation-delay:${-(i % 7) * .13}s"></i>`)}</div><div class="lvd"></div><canvas></canvas><div class="lb"><i class="ls"></i></div><div class="lc"></div><p class="ly" aria-hidden="true"></p><button class="lq" data-q>やめる</button></div>`);
      const root = o.firstChild; root.querySelectorAll('.sing').forEach(x => x.classList.add('tk')); BScene.air.play('crowd');
      BLive.run(id, root, { lv: OPT.lv, off: OPT.off, auto: as }, r => {
        const g = r.quit ? 'C' : r.auto ? 'B' : B.rank(r.p), n = B.RB[g], L = who ? [who] : ids; S.lv[id] = g; const O = 'CBAS'; if (!r.auto && !r.quit) { if (O.indexOf(g) > O.indexOf(META.lv[id] || 'C') || !META.lv[id]) META.lv[id] = g; if (r.full) META.full = 1; } L.forEach(i => B.add(S, i, who ? n : Math.ceil(n * .7))); if (g === 'S') B.add(S, 't', 1); award(); snd(g === 'C' ? 'end' : 'cheer');
        H(o, `<div class="lv in rs"><div class="li"><small>${esc(sn.n)}</small><h2 class="rk${g}">${g}</h2><p>${{ S: '会場が、ひとつの声になった', A: '割れるような拍手', B: 'あたたかい拍手', C: '次は、もっと届けよう' }[g]}</p>${r.quit || r.auto ? '' : `<p class="mut">たたけた光 ${r.ok} / ${r.n}　最大コンボ ${r.best}</p>`}<div class="vt">${ids.map(i => { const v = 38 + S.aff[i] % 23 + (L.includes(i) ? { S: 34, A: 26, B: 16, C: 6 }[g] : 12); return `<span style="--c:${BCAST[i].col};--w:${Math.min(100, v)}%"><em>${esc(BCAST[i].c)}</em><i></i><b>${(v * 1273).toLocaleString()}票</b></span>`; }).join('')}</div><p class="hh">${L.map(i => esc(BCAST[i].c)).join('・')}　♥ ＋${who ? n : Math.ceil(n * .7)}</p><div class="two"><button data-re>もう一度</button><button class="pri" data-ok>つづける</button></div></div></div>`);
        o.onclick = e => { e.stopPropagation(); const b = e.target.closest('button'); if (!b) return; if ('re' in b.dataset) { L.forEach(i => B.add(S, i, -(who ? n : Math.ceil(n * .7)))); if (g === 'S') B.add(S, 't', -1); return stageLive(id); } H(o, ''); BScene.air.play(AIRS(...PL)); skip = was; app.querySelector('[data-v=skip]')?.setAttribute('aria-pressed', skip); step(); };
      });
    };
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
      const c = BCAST[who], r = c.like.includes(k) ? 0 : c.no === k ? 2 : 1, [ex, t] = BRE[who][r]; if (emoOk) { const g = B.emote(S, who, k); emoOk = false; if (S.at) S.at.e = 0; app.querySelector('.emb')?.classList.add('used'); if (g.n > 0) heartUp(g.n); else snd('down'); } else snd('pick');
      const bb = document.createElement('div'); bb.className = 'bub'; bb.innerHTML = tx(t); f.append(bb); setFace(app.querySelector('.cast .sp'), who, ex, 1); LOG.push([c.c, t]); setTimeout(() => bb.remove(), 3000);
    });
  }

  /* ---------- 結末・アルバム ---------- */
  const EN = k => (k === 'xend' ? '真の結末' : /best$/.test(k) ? '幸せな結末' : /good$/.test(k) ? '静かな結末' : '苦い結末'), OWN = k => (/^(best|good|bad)$/.test(k.slice(1)) ? B.RT[k[0]] : '');
  const TIP = k => (k === 'xend' ? '' : k === 'bad1' ? 'ひとりで抱えこまずに、だれかに相談してみましょう。' : k === 'bad2' ? '名前を書かない道も、あったかもしれません。' : /best$/.test(k) ? '' : '自由時間に会いに行ったり、相手の気持ちによりそう言葉を選ぶと、別の結末に近づきます。');
  function endCard(k) {
    scr = 'end'; stop(); bPlaying = false; const s = B.SC[k], who = OWN(k), bad = /bad/.test(k); snd('end'); BScene.music.play(bad ? 'sad' : 'love'); BScene.air.play(''); award();
    H(app, `<div class="endc${tone(s.tm)}" style="--c:${who ? BCAST[who].col : 'var(--gold)'}"><div class="bg">${BScene.bg(s.pl, s.tm)}</div>${bad ? air('rain') : `<div class="fx-petal">${petals(24)}</div>`}${k === 'xend' ? `<div class="cast n3">${spr('allen', 'laugh', 18, '', 2)}${spr('rei', 'tender', 82, '', 2)}${spr('ritsu', 'laugh', 50, '', 2)}</div>` : who ? `<div class="cast">${spr(who, bad ? { ritsu: 'normal', allen: 'smile', rei: 'trouble' }[who] : /best/.test(k) ? { ritsu: 'laugh', allen: 'laugh', rei: 'tender' }[who] : { ritsu: 'smile', allen: 'shy', rei: 'tender' }[who], 50, '', BWEAR[k] || wear(s.pl, s.tm))}</div>` : ''}<div class="vg"></div><div class="ec"><small>${who ? esc(BCAST[who].n) + '　' : ''}${EN(k)}</small><h2>${esc(s.title)}</h2>${ribbon}${S?.cl ? `<p class="rc">手がかり ${S.cl.length} / ${Object.keys(BCLUE).length}　推理の成功 ${S.jd || 0}回</p>` : ''}<p>集めた結末　${nEnd()} / ${TOTAL}</p>${B.AFTER[k] ? '<p class="mut">アルバムに、後日談が加わりました。</p>' : TIP(k) ? `<p class="mut">${TIP(k)}</p>` : ''}<div class="two"><button data-m>物語の地図</button><button class="pri" data-t>タイトルへ</button></div></div></div>`);
    app.onclick = e => { if (e.target.closest('[data-m]')) return chart(); if (e.target.closest('[data-t]')) title(); };
  }
  /* ギャラリー：お話を1つ読むごとに、その話の一枚（data.js の BGAL）が入る。hug だけは、第七章のおまけ */
  const gOn = k => !!(k === 'c7+' ? META.cg.hug || META.seen.c7 : META.seen[k] || META.end[k]), GALL = () => BGSET.flatMap(([, L]) => L), gPic = k => BGAL[k], gT = k => B.SC[k.replace('+', '')].title.replace(/^(後日談|裏の章)・/, '') + (k === 'c7+' ? '（もう一枚）' : ''), gN = () => GALL().filter(gOn).length;
  function gallery(off) {
    openSheet(`<h2>ギャラリー<span>${gN()} / ${GALL().length}</span></h2><p class="mut">お話を1つ読むごとに、いちばんの場面が、ここに入ります。</p>${BGSET.map(([n, L]) => `<h3>${n}<small>${L.filter(gOn).length} / ${L.length}</small></h3><div class="gl">${L.map(k => (gOn(k) ? `<button data-g="${k}"><img src="${BScene.url('gt-' + gPic(k))}" alt="" loading="lazy" decoding="async">${META.gn[k] ? '<i class="nw">NEW</i>' : ''}<em>${esc(gT(k))}</em></button>` : `<div><b>？</b><em>${esc(k === 'c7+' ? '第七章' : B.isEnd(k) ? EN(k) : label(k))}</em></div>`)).join('')}</div>`).join('')}`, b => b.dataset.g && view(b.dataset.g, () => again(() => gallery(off))), off);
  }
  /* 1枚を全画面で見る：左右になぞると前後の絵、タップで文字を出し入れ */
  function view(k, off) {
    const L = GALL().filter(gOn), v = $('#gv'); let i = L.indexOf(k), x0 = null, moved = 0; snd('page');
    const draw = () => { const g = L[i], u = BScene.url('cg-' + gPic(g)); if (META.gn[g]) { delete META.gn[g]; saveMeta(); } H(v, `<div class="gb" style="background-image:url(${BScene.url('gt-' + gPic(g))})"></div><img class="${gPic(g) === 'hug' ? 'w' : ''}" src="${u}" alt="${esc(gT(g))}" draggable="false"><div class="gu"><button data-x aria-label="閉じる">×</button><p><small>${esc(label(g.replace('+', '')))}</small>${esc(gT(g))}<span>${i + 1} / ${L.length}</span></p>${L.length > 1 ? '<button data-d="-1" aria-label="前の絵">‹</button><button data-d="1" aria-label="次の絵">›</button>' : ''}</div>`); for (const d of [1, -1]) new Image().src = BScene.url('cg-' + gPic(L[(i + d + L.length) % L.length])); };
    const mv = d => { i = (i + d + L.length) % L.length; snd('tap'); draw(); }, end = () => { v.classList.remove('on', 'bare'); H(v, ''); v.onclick = v.onpointerdown = v.onpointerup = null; off?.(); };
    v.classList.add('on'); v.classList.remove('bare'); draw(); v.onpointerdown = e => { x0 = e.clientX; moved = 0; }; v.onpointerup = e => { if (x0 != null && Math.abs(e.clientX - x0) > 46) { moved = 1; mv(e.clientX < x0 ? 1 : -1); } x0 = null; };
    v.onclick = e => { e.stopPropagation(); if (moved) return (moved = 0); const b = e.target.closest('button'); if (b && 'x' in b.dataset) return end(); if (b) return mv(+b.dataset.d); v.classList.toggle('bare'); }; view.key = e => { if (e.key === 'Escape') end(); if (e.key === 'ArrowRight') mv(1); if (e.key === 'ArrowLeft') mv(-1); };
  }
  function album(tab = 'main') {
    const btn = k => `<button data-sc="${k}" ${META.seen[k] ? '' : 'disabled'}><small>${esc(label(k))}</small>${META.seen[k] ? esc(B.SC[k].title) : '？？？'}</button>`, T = [['main', '本編'], ...ids.map(i => [i, BCAST[i].c])], i = BCAST[tab] && tab;
    openSheet(`<h2>アルバム<span>結末 ${nEnd()} / ${TOTAL}</span></h2><div class="seg">${T.map(([k, n]) => `<button data-tb="${k}" aria-pressed="${k === tab}">${esc(n)}</button>`).join('')}</div>${i ? `<h3>${esc(BCAST[i].n)}</h3><p class="mut">${BCAST[i].age}歳・${esc(BCAST[i].job)}<br>${esc(BCAST[i].pf)}</p><div class="exs">${BFACE[i].has.split(' ').map(e => fc(i, e)).join('')}</div><h3>ルート</h3><div class="ed">${[1, 2, 3, 4, 5].map(n => btn(Object.keys(B.RT).find(r => B.RT[r] === i) + n)).join('')}</div><button class="wide" data-di="${i}">裏日記を読む</button><h3>ふたりの時間</h3><div class="ed">${[1, 2, 3, 4, 5].map(n => btn(i + '.' + n)).join('')}</div>` : `<h3>結末</h3><div class="ed">${B.ENDS.map(k => { const on = META.end[k]; return `<button data-sc="${k}" ${on ? '' : 'disabled'}><small>${OWN(k) ? esc(BCAST[OWN(k)].c) + '・' : ''}${EN(k)}</small>${on ? esc(B.SC[k].title) : `<span class="ht">${esc(BHINT[k])}</span>`}</button>`; }).join('')}</div>${Object.keys(B.AFTER).some(k => META.end[k]) ? `<h3>後日談</h3><div class="ed">${Object.entries(B.AFTER).map(([e, k]) => `<button data-sc="${k}" ${META.end[e] ? '' : 'disabled'}><small>${OWN(e) ? esc(BCAST[OWN(e)].c) : '三人'}</small>${META.end[e] ? esc(B.SC[k].title.replace('後日談・', '')) : '？？？'}</button>`).join('')}</div>` : ''}<h3>裏の章<small>同じ夜を、あの人の目で</small></h3><div class="ed">${Object.entries(B.URAS).map(([k, [w, ...e]]) => { const on = e.some(x => META.end[x]); return `<button data-sc="${k}" ${on ? '' : 'disabled'}><small>${w ? esc(BCAST[w].c) + 'の目線' : on ? '真壁の目線' : 'だれかの目線'}${on && !META.seen[k] ? '・NEW' : ''}</small>${on ? esc(B.SC[k].title.replace('裏の章・', '')) : `<span class="ht">${esc(k === 'toru' ? '夜明けのあとで' : k.endsWith('b') ? BCAST[w].c + 'の幸せな結末のあとで' : BCAST[w].c + 'の物語を最後まで読むと')}</span>`}</button>`; }).join('')}</div><button class="wide" data-gal style="margin-top:20px">ギャラリーを見る　${gN()} / ${GALL().length}</button><h3>章</h3><div class="ed">${['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'x1', 'x2', 'x3', 'x4'].map(btn).join('')}</div>`}`, b => {
      if (b.dataset.tb) { snd('tap'); return album(b.dataset.tb); } if ('gal' in b.dataset) return gallery(() => album(tab)); if (b.dataset.di) return diary(b.dataset.di); const k = b.dataset.sc; if (!k) return; shOff = null; closeSheet(); replay = true; S = { name: store.get(KEY.auto, null)?.name || 'ハル', aff: {} }; play(k, () => { META.seen[k] = 1; saveMeta(); replay = false; S = null; title(); album(tab); });
    });
  }
  addEventListener('keydown', e => { if ($('#gv').classList.contains('on')) return view.key(e); if (scr !== 'play' || sheet.classList.contains('on')) return; if ((e.key === 'Enter' || e.key === ' ') && !e.target.closest('button')) { e.preventDefault(); tap({ target: app }); } if (/^[1-4]$/.test(e.key)) app.querySelector(`[data-o="${+e.key - 1}"]:not(:disabled)`)?.click(); });
  document.addEventListener('pointerup', () => { BScene.music.set(OPT.bgm); BScene.music.se(OPT.se); }, { once: true }); // 音は、最初にさわった時から（端末の決まり）
  setTimeout(() => ids.forEach(i => BFACE[i].has.split(' ').forEach(e => (new Image().src = img(i, e)))), 1500); setTimeout(() => ids.forEach(i => [1, 2].forEach(f => ['', 'u', 'd'].forEach(p => (new Image().src = BScene.url(`${i}-b${f}${p}`))))), 2600); // 表情がすぐ変わるように、先に読んでおく
  title();
}
keepFresh(() => !bPlaying && !document.querySelector('#sheet.on'));
authCheck();
