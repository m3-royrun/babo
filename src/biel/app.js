/* びえるーむ — app.js：画面（物語の表示・地図・スマホ・エモート・贈り物・アルバム・設定・セーブ）
 * ルールは engine.js の B、絵は art.js の BArt、背景と音は scene.js の BScene。記録は端末の中だけ（どこにも送らない）
 * 画面に出す主人公の名前は、かならず esc() を通す（tx()） */
/* 00-auth.js が見る名前（物語の途中では「調整中」に切りかえない） */
let bPlaying = false;
Object.defineProperty(window, 'view', { get: () => (bPlaying ? 'game' : 'play') });
function backupOffer() {}

function startApp() {
  const app = $('#app'), ids = B.ids, EMPTY = { end: {}, seen: {}, solo: 0, n: 0 };
  let S = null, META = { ...EMPTY, ...store.get('meta', {}) }, OPT = { bgm: .5, sp: 1, ...store.get('opt', {}) }, scr = 'title', Q = [], cur = null, typing = 0, full = '', auto = false, skip = false, autoT = 0, LOG = [], emoOk = false, replay = false, who = '';
  const saveMeta = () => store.set('meta', META), put = () => S && store.set('auto', S), saves = () => store.get('slots', [null, null, null]);
  const okS = o => !!o && o.v === 1 && typeof o.name === 'string' && ids.every(i => Number.isInteger(o.aff?.[i]) && Number.isInteger(o.ev?.[i])) && Number.isInteger(o.w) && Number.isInteger(o.a);
  const cleanName = v => String(v ?? '').replace(/[\u0000-\u001f<>&"'`\\]/g, '').trim().slice(0, 8), nm = () => S?.name || 'ハル', tx = t => esc(t).replace(/\{n\}/g, esc(nm())).replace(/……/g, '<i class="el">……</i>');
  const plain = t => t.replace(/\{n\}/g, nm()), snd = k => BScene.sfx(k), H = (el, h) => (el.innerHTML = h);
  const hearts = a => { const n = Math.min(5, a / 24); return `<span class="hts" role="img" aria-label="好感度 ${a}">${[0, 1, 2, 3, 4].map(i => `<i style="--f:${Math.max(0, Math.min(1, n - i)) * 100}%">♥</i>`).join('')}</span>`; };
  const face = (i, e = 'normal') => `<span class="fc" style="--c:${BCAST[i].col}">${BArt.chara(i, e, { face: 1, label: BCAST[i].n })}</span>`;

  /* ---------- 重ねる画面（しずかに下から出る） ---------- */
  const sheet = $('#sheet');
  let shOff = null;
  function openSheet(h, on, off) { H(sheet, `<div class="shb" role="dialog" aria-modal="true"><button class="x" data-x aria-label="閉じる">×</button>${h}</div>`); sheet.classList.add('on'); shOff = off || null; sheet.onclick = e => { if (e.target === sheet || e.target.closest('[data-x]')) return closeSheet(); const b = e.target.closest('button,[data-k]'); if (b && !b.disabled) on?.(b, e); }; sheet.querySelector('.shb').scrollTop = 0; }
  function closeSheet() { sheet.classList.remove('on'); const f = shOff; shOff = null; f?.(); }
  const ask = (t, yes, f) => openSheet(`<h2>${t}</h2><div class="row"><button class="pri" data-y>${yes}</button><button data-x>やめる</button></div>`, b => { if ('y' in b.dataset) { shOff = null; closeSheet(); f(); } });
  let toT; const say = t => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toT); toT = setTimeout(() => e.classList.remove('on'), 2200); };

  /* ---------- タイトル ---------- */
  const nEnd = () => ids.reduce((n, i) => n + ['best', 'good', 'sad'].filter(k => META.end[i + '.' + k]).length, 0) + (META.solo ? 1 : 0), TOTAL = ids.length * 3 + 1;
  function title() {
    scr = 'title'; bPlaying = false; stop(); BScene.music.play('sweet'); const a = store.get('auto', null), pair = [ids[(Date.now() / 6e4 | 0) % 10], ids[((Date.now() / 6e4 | 0) + 3) % 10]];
    H(app, `<div class="ttl"><div class="bg">${BScene.bg('garden', 'eve')}</div><div class="pets" aria-hidden="true">${petals(16)}</div><div class="duo"><div class="d1">${BArt.chara(pair[0], 'tender')}</div><div class="d2">${BArt.chara(pair[1], 'shy')}</div></div>
<div class="tl"><p>10人の彼と、12週間の恋</p><h1>びえるーむ</h1></div><nav>${okS(a) && !a.done ? `<button class="pri" data-t="cont">つづきから<small>${esc(a.name)}・${a.w}週目</small></button>` : ''}<button class="${okS(a) && !a.done ? '' : 'pri'}" data-t="new">はじめから</button><div class="two"><button data-t="load">ロード</button><button data-t="album">アルバム<small>${nEnd()}/${TOTAL}</small></button></div><div class="two"><button data-t="opt">設定</button><a class="btn" href="${esc(CFG.home)}">ホームへ</a></div></nav></div>`);
    app.onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; BScene.music.wake(); snd('tap'); ({ cont() { S = a; map(); }, new: newGame, load: () => slots(0), album, opt })[b.dataset.t](); };
  }
  const petals = n => Array.from({ length: n }, (_, i) => `<i style="left:${(i * 37) % 100}%;animation-delay:${-(i * 1.7) % 11}s;animation-duration:${8 + (i % 5) * 1.6}s;--s:${.6 + (i % 4) * .22}"></i>`).join('');
  function newGame() {
    let st = 'kiku';
    openSheet(`<h2>あなたのこと</h2><p class="mut">芸能事務所の、新人マネージャー。23歳。</p><label class="fl">名前（8文字まで）<input id="nmi" maxlength="8" value="ハル" autocomplete="off"></label><p class="fl">得意なこと</p><div class="seg" id="stseg">${BWORK.map(([k, n]) => `<button data-st="${k}" aria-pressed="${k === st}">${n}</button>`).join('')}</div><p class="mut">得意なことが高いと、特別な選択肢（★）を選べます。</p><button class="pri wide" data-go>はじめる</button>`, b => {
      if (b.dataset.st) { st = b.dataset.st; sheet.querySelectorAll('[data-st]').forEach(x => x.setAttribute('aria-pressed', x === b)); return snd('tap'); }
      if ('go' in b.dataset) { const n = cleanName($('#nmi').value) || 'ハル'; S = B.fresh(n); S.st[st] += 2; put(); closeSheet(); intro(); }
    });
  }
  function intro() {
    play([{ n: '春。あなたは、芸能事務所「ルミナス」の、新人マネージャーになった。' }, { m: '……よし。今日から、がんばろう。' }, { n: 'アイドル、俳優、モデル、脚本家……。この事務所には、とびきり魅力的で、すこし厄介な人たちがいる。' }, { n: '期間は12週間。1週間に3回、だれに会うか、何をするかを決められる。' }, { n: '好感度が上がると、ふたりだけの物語が進む。会話中は「エモート」で、気持ちを送ることもできる。' }, { n: 'さあ、最初に会いに行くのは、だれ？' }], { pl: 'office', tm: 'day', title: 'プロローグ', mood: 'bright' }, map);
  }

  /* ---------- 地図（行動を選ぶ） ---------- */
  function map() {
    scr = 'map'; bPlaying = false; stop(); put(); if (S.done) return finale(); BScene.music.play('calm');
    const L = B.around(S), un = S.box.filter(m => m.r < 0).length, top = S.love;
    H(app, `<div class="map"><header><div class="wk"><b>${S.w}</b><span>週目<small>／${B.WEEKS}</small></span></div><div class="dots" role="img" aria-label="のこり${S.a}回行動できる">${[2, 1, 0].map(i => `<i class="${S.a > i ? 'on' : ''}"></i>`).join('')}</div><div class="yen">${S.yen.toLocaleString()}円</div><button data-g="menu" aria-label="メニュー">☰</button></header>
<div class="mb"><h2>だれに会いに行く？</h2>${top ? `<button class="pri wide endb" data-g="end">${esc(BCAST[top].c)}と、ふたりの未来へ</button>` : ''}<div class="cards">${L.map(i => { const c = BCAST[i], [p, t] = B.whereAt(S, i), rd = B.ready(S, i), m = B.met(S, i); return `<button class="pc${rd ? ' rd' : ''}${m ? '' : ' un'}" data-p="${i}" style="--c:${c.col}"><span class="pb">${BScene.bg(p, t)}</span>${face(i, rd && m ? 'shy' : m && S.aff[i] > 60 ? 'tender' : 'normal')}<span class="pt"><b>${m ? esc(c.n) : '？？？'}</b><small>${m ? esc(c.tag) : esc(c.job)}</small><em>${BPLACE[p]}・${BTIME[t]}</em>${m ? hearts(S.aff[i]) : '<span class="new">はじめまして</span>'}</span>${rd && m ? '<span class="ev">物語が進む</span>' : ''}${S.love === i ? '<span class="ev lv">恋人</span>' : ''}</button>`; }).join('')}</div></div>
<footer><button data-g="work">仕事する</button><button data-g="shop">買いもの</button><button data-g="phone">スマホ${un ? `<i class="bdg">${un}</i>` : ''}</button><button data-g="people">人物</button></footer></div>`);
    app.onclick = e => { const b = e.target.closest('button'); if (!b) return; BScene.music.wake(); snd('tap'); if (b.dataset.p) return go(b.dataset.p); ({ work: workSh, shop, phone, people, menu, end: () => ask(`${esc(BCAST[S.love].c)}との未来を見にいきますか？`, 'いく', () => { S.done = 1; finale(); }) })[b.dataset.g]?.(); };
  }
  /* 物語の途中で閉じた時は、会いに行く前（地図）から。自動セーブは、場面が終わってから書く */
  const go = i => { const k = B.visit(S, i); META.seen[k] = 1; saveMeta(); scene(k, () => after(i, k)); };
  function next() { if (B.endAct(S)) return finale(); const nw = S.a === B.ACTS; put(); map(); if (nw) { const n = S.box.filter(m => m.w === S.w).length; say(`${S.w}週目${n ? `　メッセージが${n}件とどいた` : ''}`); if (n) snd('msg'); } }
  /* 話したあと：贈り物をわたすか、別れる */
  function after(i, k) {
    if (k.endsWith('.6')) { S.love = i; put(); say('恋人になりました'); }
    const g = Object.keys(S.bag); if (!g.length) return next();
    openSheet(`<h2>${esc(BCAST[i].c)}に、何かわたす？</h2><div class="gl">${g.map(x => `<button data-gf="${x}"><i>${BGIFT[x][0]}</i>${BGIFT[x][1]}<small>×${S.bag[x]}</small></button>`).join('')}</div><button class="wide" data-x>わたさずに別れる</button>`, b => {
      const x = b.dataset.gf; if (!x) return; const r = B.gift(S, i, x); shOff = null; closeSheet(); snd('up');
      play([{ n: `${BGIFT[x][1]}をわたした。` }, r.love ? { c: 'surprise', t: BGOT[i] } : { c: 'smile', t: ['ありがとう。……うれしい。', '……もらって、いいのか。ありがとう。', 'きみが選んでくれたの？ ……大切にする。'][x.length % 3] }, { up: r.n }], { id: i, key: 'gift.' + i, pl: cur?.pl || 'office', tm: cur?.tm || 'day', title: '贈り物', mood: BCAST[i].mood }, next);
    }, next);
  }
  function workSh() { openSheet(`<h2>仕事する</h2><p class="mut">行動を1回使って、お金をかせぎ、力をのばします。</p>${BWORK.map(([k, n, t, d]) => `<button class="wk1" data-wk="${k}"><b>${t}</b><small>${d}</small><em>${n} ${S.st[k]} → ${Math.min(9, S.st[k] + 1)}</em></button>`).join('')}`, b => { const k = b.dataset.wk; if (!k) return; const r = B.work(S, k), w = BWORK.find(x => x[0] === k); closeSheet(); snd('up'); say(`${w[1]}＋1　${r.yen}円${r.hit ? '（大成功！）' : ''}`); setTimeout(next, 500); }); }
  function shop() {
    const draw = () => openSheet(`<h2>買いもの<span class="yen">${S.yen.toLocaleString()}円</span></h2><p class="mut">行動は使いません。わたす相手に合わせて選ぼう。</p><div class="shop">${Object.entries(BGIFT).map(([k, [ic, n, p, d]]) => `<button data-by="${k}" ${S.yen < p ? 'disabled' : ''}><i>${ic}</i><span><b>${n}</b><small>${d}</small></span><em>${p}円${S.bag[k] ? `<small>もっている ${S.bag[k]}</small>` : ''}</em></button>`).join('')}</div>`, b => { const k = b.dataset.by; if (!k) return; S.yen -= BGIFT[k][2]; S.bag[k] = (S.bag[k] || 0) + 1; put(); snd('pick'); const y = sheet.querySelector('.shb').scrollTop; draw(); sheet.querySelector('.shb').scrollTop = y; }, () => scr === 'map' && map()); draw();
  }
  function phone() {
    const draw = () => openSheet(`<h2>メッセージ</h2>${S.box.length ? S.box.map((m, j) => { const [t, ...o] = BMSG[m.i][m.k]; return `<div class="ms">${face(m.i, 'smile')}<div><b>${esc(BCAST[m.i].c)}<small>${m.w}週目</small></b><p class="bl">${tx(t)}</p>${m.r < 0 ? `<div class="rp">${o.map((x, r) => `<button data-r="${j}.${r}">${tx(x[0])}</button>`).join('')}</div>` : `<p class="bl me">${tx(o[m.r][0])}</p><p class="bl">${tx(o[m.r][2])}</p>`}</div></div>`; }).join('') : '<p class="mut">まだ届いていません。仲よくなると、週のはじめに届きます。</p>'}`, b => { if (!b.dataset.r) return; const [j, r] = b.dataset.r.split('.').map(Number), m = S.box[j]; m.r = r; const n = BMSG[m.i][m.k][r + 1][1]; B.add(S, m.i, n); put(); snd(n > 1 ? 'up' : 'pick'); const y = sheet.querySelector('.shb').scrollTop; draw(); sheet.querySelector('.shb').scrollTop = y; if (n) say(`${BCAST[m.i].c}　♥＋${n}`); }, () => scr === 'map' && map()); draw();
  }
  function people() { openSheet(`<h2>人物</h2><div class="stat">${BWORK.map(([k, n]) => `<span>${n}<b>${S.st[k]}</b></span>`).join('')}</div>${ids.map(i => { const c = BCAST[i], m = B.met(S, i); return `<div class="pr" style="--c:${c.col}">${m ? face(i, S.aff[i] > 60 ? 'tender' : 'normal') : '<span class="fc q">？</span>'}<div><b>${m ? esc(c.n) : '？？？'}</b><small>${m ? `${c.age}歳・${esc(c.job)}` : 'まだ会っていません'}</small>${m ? `<p>${esc(c.pf)}</p>${hearts(S.aff[i])}` : ''}</div></div>`; }).join('')}`); }
  function menu() { openSheet(`<h2>メニュー</h2><button class="wide" data-m="save">セーブ</button><button class="wide" data-m="load">ロード</button><button class="wide" data-m="opt">設定</button><button class="wide" data-m="ttl">タイトルへ</button><p class="mut">すすめたところは、自動でセーブされています。記録はこの端末の中だけに残ります。</p>`, b => { const m = b.dataset.m; if (!m) return; closeSheet(); ({ save: () => slots(1), load: () => slots(0), opt, ttl: title })[m](); }); }
  function slots(w) {
    const L = saves(); openSheet(`<h2>${w ? 'セーブ' : 'ロード'}</h2>${L.map((o, i) => `<button class="slot" data-s="${i}" ${!w && !okS(o?.S) ? 'disabled' : ''}><b>${i + 1}</b>${okS(o?.S) ? `<span>${esc(o.S.name)}・${o.S.w}週目<small>${esc(new Date(o.at).toLocaleString('ja-JP', { dateStyle: 'medium', timeStyle: 'short' }))}${o.S.love ? '・恋人 ' + esc(BCAST[o.S.love]?.c || '') : ''}</small></span>` : '<span>なし</span>'}</button>`).join('')}`, b => { if (b.dataset.s == null) return; const i = +b.dataset.s; if (w) { L[i] = { at: Date.now(), S: structuredClone(S) }; store.set('slots', L); snd('up'); return slots(1); } S = structuredClone(L[i].S); shOff = null; closeSheet(); map(); });
  }
  function opt() { openSheet(`<h2>設定</h2><label class="fl">音の大きさ<input type="range" id="ov" min="0" max="1" step=".05" value="${OPT.bgm}"></label><p class="fl">文字の速さ</p><div class="seg">${[['ゆっくり', .55], ['ふつう', 1], ['はやい', 2.2], ['すぐ出す', 99]].map(([n, v]) => `<button data-sp="${v}" aria-pressed="${OPT.sp === v}">${n}</button>`).join('')}</div><button class="wide" data-del>すべての記録を消す</button>`, b => { if (b.dataset.sp) { OPT.sp = +b.dataset.sp; store.set('opt', OPT); sheet.querySelectorAll('[data-sp]').forEach(x => x.setAttribute('aria-pressed', x === b)); } if ('del' in b.dataset) ask('セーブもアルバムも、すべて消しますか？ 元に戻せません。', '消す', () => { for (const k of ['auto', 'slots', 'meta']) store.set(k, null); META = structuredClone(EMPTY); S = null; title(); }); }); $('#ov').oninput = e => { OPT.bgm = +e.target.value; store.set('opt', OPT); BScene.music.set(OPT.bgm); }; }

  /* ---------- 物語 ---------- */
  const NAMEK = { 6: '告白', best: '結末', good: '結末', sad: '結末' };
  function scene(k, done, rp) { const s = B.SC[k], c = BCAST[s.id]; replay = !!rp; play(structuredClone(s.L), { id: s.id, pl: s.pl, tm: s.tm, title: s.title, mood: s.k === '6' || s.k === 'best' ? 'love' : s.k === 'sad' ? 'sad' : c.mood, key: k }, done); }
  let doneF = null;
  function play(L, o, done) {
    scr = 'play'; bPlaying = true; Q = L; cur = o; doneF = done; LOG = []; who = o.id || ''; emoOk = !!o.id && !replay && !!S && !/best|good|sad|gift/.test(o.key || ''); BScene.music.play(o.mood || 'calm');
    H(app, `<div class="pl" style="--c:${o.id ? BCAST[o.id].col : '#b8456a'}"><div class="bg">${BScene.bg(o.pl, o.tm)}</div>${o.tm === 'rain' ? `<div class="rain">${Array.from({ length: 34 }, (_, i) => `<i style="left:${(i * 29) % 100}%;animation-delay:${-(i % 9) * .13}s"></i>`).join('')}</div>` : o.tm === 'snow' ? `<div class="snow">${petals(24)}</div>` : ''}<div class="who${o.id && L.findIndex(s => s.c || s.q != null) > 0 && !/^gift/.test(o.key || '') ? ' wait' : ''}" id="who">${o.id ? BArt.chara(o.id, 'normal', { label: BCAST[o.id].n }) : ''}</div><div id="fx" aria-hidden="true"></div>
<div class="tb"><span>${esc(o.title)}</span><button data-v="log">ログ</button><button data-v="auto" aria-pressed="${auto}">オート</button><button data-v="skip" aria-pressed="${skip}">スキップ</button></div><div class="ch0" id="cho"></div><div class="bx" id="bx"><div class="nm" id="nm"></div><p id="tx" aria-live="polite"></p><i class="nx" id="nx"></i></div>${emoOk ? '<button class="emb" data-v="emo" aria-label="エモートを送る">😊<small>エモート</small></button>' : ''}</div>`);
    app.onclick = tap; const t = document.createElement('div'); t.className = 'cap'; t.innerHTML = `<small>${o.id ? esc(BCAST[o.id].n) + (NAMEK[o.key?.split('.')[1]] ? '・' + NAMEK[o.key.split('.')[1]] : '') : ''}</small><b>${esc(o.title)}</b><em>${BPLACE[o.pl]}・${BTIME[o.tm]}</em>`; app.firstChild.append(t); setTimeout(() => t.remove(), 1700); setTimeout(() => scr === 'play' && cur === o && step(), 900);
  }
  const stop = () => { clearTimeout(autoT); clearInterval(typing); typing = 0; auto = skip = false; };
  const busy = () => sheet.classList.contains('on') || $('#cho')?.classList.contains('on');
  function tap(e) {
    const b = e.target.closest('button'); BScene.music.wake();
    if (b?.dataset.v) { const v = b.dataset.v; if (v === 'log') return openSheet(`<h2>ログ</h2><div class="lg">${LOG.map(([n, t]) => `<p>${n ? `<b>${esc(n)}</b>` : ''}${tx(t)}</p>`).join('')}</div>`); if (v === 'emo') return emoSh(); if (v === 'auto') { auto = !auto; skip = false; } else { skip = !skip; auto = false; } app.querySelectorAll('[data-v=auto],[data-v=skip]').forEach(x => x.setAttribute('aria-pressed', x.dataset.v === 'auto' ? auto : skip)); if (!typing && !busy()) step(); return; }
    if (b?.dataset.o != null) return pick(+b.dataset.o);
    if (busy() || !full && !typing) return;
    if (typing) { clearInterval(typing); typing = 0; H($('#tx'), tx(full)); return endLine(); }
    clearTimeout(autoT); step();
  }
  const show = (ex, pop) => { if (!who) return; const w = $('#who'); w.classList.remove('wait'); H(w, BArt.chara(who, ex, { label: BCAST[who].n })); if (pop) { w.classList.remove('hop'); void w.offsetWidth; w.classList.add('hop'); } };
  function step() {
    clearTimeout(autoT); const s = Q.shift(); $('#nx')?.classList.remove('on'); full = '';
    if (!s) { stop(); const f = doneF; doneF = null; bPlaying = false; return f?.(); }
    if (s.up != null) { heartUp(s.up); return step(); }
    if (s.e) { mark(s.e); return step(); }
    if (s.x) { fx(s.x); return step(); }
    if (s.z != null) { $('#who').classList.toggle('near', !!s.z); if (s.z) snd('beat'); return step(); }
    if (s.q != null) return choices(s);
    line(s);
  }
  function line(s) {
    const n = s.c ? BCAST[who].c : s.m ? nm() : '', t = s.t || s.m || s.n; if (s.c) show(s.c, 1); LOG.push([n, t]);
    const bx = $('#bx'); bx.className = 'bx ' + (s.c ? 'c' : s.m ? 'm' : 'n'); $('#nm').textContent = n; full = t; const P = plain(t), el = $('#tx'); let i = 0;
    if (skip || OPT.sp > 50 || matchMedia('(prefers-reduced-motion:reduce)').matches) { H(el, tx(t)); return endLine(); }
    H(el, ''); clearInterval(typing); typing = setInterval(() => { i += OPT.sp * 1.1; if (i >= P.length) { clearInterval(typing); typing = 0; H(el, tx(t)); return endLine(); } el.textContent = P.slice(0, i | 0); }, 34);
  }
  function endLine() { $('#nx').classList.add('on'); if (skip) autoT = setTimeout(() => !busy() && step(), 90); else if (auto) autoT = setTimeout(() => !busy() && step(), 900 + full.length * 62); }
  let nowQ = null;
  function choices(s) {
    $('#who').classList.remove('wait');
    nowQ = s; skip = false; app.querySelector('[data-v=skip]')?.setAttribute('aria-pressed', false); if (s.q) { $('#bx').className = 'bx n'; $('#nm').textContent = ''; H($('#tx'), tx(s.q)); }
    const c = $('#cho'); H(c, s.o.map((o, i) => { const ok = !o.nd || replay || S.st[o.st] >= o.nd; return `<button data-o="${i}" style="--i:${i}" class="${o.nd ? 'sp' : ''}" ${ok ? '' : 'disabled'}>${o.nd ? `<small>★ ${o.sn}${o.nd}${ok ? '' : `（いま${S.st[o.st]}）`}</small>` : ''}${tx(o.t)}</button>`; }).join('')); c.classList.add('on');
  }
  function pick(i) {
    const o = nowQ.o[i]; $('#cho').classList.remove('on'); H($('#cho'), ''); snd('pick'); LOG.push([nm(), '▶ ' + o.t]); const g = replay || !S ? 0 : B.gain(S, cur.key || '', o.a); if (g) B.add(S, who, g);
    Q.unshift(...o.r.map((t, j) => ({ c: j ? (o.e === 'surprise' && o.a >= 7 ? 'shy' : o.e) : o.e, t }))); if (!replay) { heartUp(g); if (o.a === 0) snd('down'); } step();
  }
  function heartUp(n) { if (!n) return; snd(n >= 5 ? 'up' : 'pick'); const f = $('#fx'); if (!f) return; const d = document.createElement('div'); d.className = 'hup'; d.innerHTML = Array.from({ length: Math.min(9, n) }, (_, i) => `<i style="--x:${(i * 47) % 150 - 75}px;animation-delay:${i * .06}s">♥</i>`).join(''); f.append(d); setTimeout(() => d.remove(), 1900); }
  const MARK = { heart: '♥', sweat: '💧', angry: '💢', note: '♪', bang: '！' };
  function mark(k) { const f = $('#fx'), d = document.createElement('b'); d.className = 'mk ' + k; d.textContent = MARK[k] || '！'; f.append(d); setTimeout(() => d.remove(), 1500); }
  function fx(k) {
    const f = $('#fx'), p = app.querySelector('.pl'), d = document.createElement('div');
    if (k === 'shake') { p.classList.add('shk'); setTimeout(() => p.classList.remove('shk'), 500); return snd('down'); }
    d.className = 'fx-' + k; if (k === 'petal' || k === 'heart') d.innerHTML = petals(k === 'petal' ? 34 : 22); f.append(d); if (k === 'heart' || k === 'petal') { snd('beat'); } if (k !== 'petal') setTimeout(() => d.remove(), k === 'flash' ? 900 : 5200);
  }
  /* エモート：1場面に1回だけ、好感度が動く */
  function emoSh() {
    if (!who) return; const a = S.aff[who]; if (auto) { auto = false; clearTimeout(autoT); app.querySelector('[data-v=auto]')?.setAttribute('aria-pressed', false); }
    openSheet(`<h2>エモートを送る</h2><p class="mut">${emoOk ? '相手によって、好き・苦手があります。' : 'この場面では、もう気持ちは伝わっています。'}</p><div class="em">${Object.entries(BEMO).map(([k, [ic, n, nd]]) => `<button data-em="${k}" ${a < nd ? 'disabled' : ''}><i>${ic}</i>${a < nd ? '？？？' : n}</button>`).join('')}</div>`, b => {
      const k = b.dataset.em; if (!k) return; closeSheet(); const f = $('#fx'), d = document.createElement('span'); d.className = 'emo e-' + k; d.textContent = BEMO[k][0]; f.append(d); setTimeout(() => d.remove(), 1500);
      const c = BCAST[who], r = c.like.includes(k) ? 0 : c.no === k ? 2 : 1, [ex, t] = BRE[who][r]; if (emoOk) { const g = B.emote(S, who, k); emoOk = false; app.querySelector('.emb')?.classList.add('used'); if (g.n > 0) heartUp(g.n); else snd('down'); } else snd('pick');
      const bb = document.createElement('div'); bb.className = 'bub'; bb.innerHTML = tx(t); f.append(bb); show(ex, 1); LOG.push([c.c, t]); setTimeout(() => bb.remove(), 2600);
    });
  }

  /* ---------- 結末・アルバム ---------- */
  function finale() {
    const e = B.ending(S); S.done = 1; put(); META.n++;
    if (!e) { META.solo = 1; saveMeta(); return play([{ n: '12週間が、終わった。' }, { m: 'だれかの特別には、なれなかったかもしれない。' }, { n: 'でも、デスクの上には、寄せ書きが1枚。『いつもありがとう』の文字が、10人分。' }, { m: '……来年は、もうすこし、勇気を出してみようかな。' }, { n: '窓の外で、新しい春が、待っている。' }], { pl: 'office', tm: 'eve', title: 'ひとりの春', mood: 'sad' }, () => endCard(null)); }
    const k = e.join('.'); META.end[k] = 1; META.seen[k] = 1; saveMeta(); scene(k, () => endCard(k));
  }
  const EN = { best: 'いちばん幸せな結末', good: 'あたたかな結末', sad: 'すれちがいの結末' };
  function endCard(k) {
    scr = 'end'; snd('end'); BScene.music.play(k?.endsWith('sad') || !k ? 'sad' : 'love'); const s = k && B.SC[k];
    H(app, `<div class="endc" style="--c:${s ? BCAST[s.id].col : '#8d6f7d'}"><div class="bg">${s ? BScene.bg(s.pl, s.tm) : BScene.bg('office', 'eve')}</div><div class="pets">${petals(22)}</div>${s ? `<div class="who">${BArt.chara(s.id, s.k === 'best' ? 'laugh' : s.k === 'good' ? 'smile' : 'sad')}</div>` : ''}<div class="ec"><small>${s ? esc(BCAST[s.id].n) + '・' + EN[s.k] : 'ひとりの結末'}</small><h2>${s ? esc(s.title) : 'ひとりの春'}</h2><p>集めた結末　${nEnd()} / ${TOTAL}</p>${s && s.k === 'good' ? `<p class="mut">好感度がもっと高いと、別の結末が見られます。</p>` : s && s.k === 'sad' ? '<p class="mut">告白まで進むと、結末が変わります。</p>' : ''}<button class="pri wide" data-t>タイトルへ</button></div></div>`);
    app.onclick = e => { if (e.target.closest('[data-t]')) title(); };
  }
  function album(sel = ids[0]) {
    const c = BCAST[sel], ks = ['0', '1', '2', '3', '4', '5', '6', 'best', 'good', 'sad'];
    openSheet(`<h2>アルバム<span class="yen">${nEnd()} / ${TOTAL}</span></h2><div class="al">${ids.map(i => `<button data-al="${i}" aria-pressed="${i === sel}">${META.seen[i + '.0'] ? face(i, META.end[i + '.best'] ? 'laugh' : 'normal') : '<span class="fc q">？</span>'}</button>`).join('')}</div><h3>${META.seen[sel + '.0'] ? `${esc(c.n)}<small>${c.age}歳・${esc(c.job)}</small>` : '？？？'}</h3><div class="scs">${ks.map(k => { const on = META.seen[sel + '.' + k]; return `<button data-sc="${sel}.${k}" ${on ? '' : 'disabled'}><small>${NAMEK[k] || (k === '0' ? '出会い' : k + '話')}${k === 'best' ? '・幸' : k === 'good' ? '・温' : k === 'sad' ? '・別' : ''}</small>${on ? esc(B.SC[sel + '.' + k].title) : '？？？'}</button>`; }).join('')}</div>${META.seen[sel + '.0'] ? `<h3>表情</h3><div class="exs">${Object.keys(BArt.EX).map(e => face(sel, e)).join('')}</div>` : ''}`, b => {
      if (b.dataset.al) { snd('tap'); return album(b.dataset.al); } const k = b.dataset.sc; if (!k) return; closeSheet(); const keep = S; if (!S) S = { name: store.get('auto', null)?.name || 'ハル' }; scene(k, () => { S = keep; replay = false; title(); album(k.split('.')[0]); }, 1);
    });
  }
  addEventListener('keydown', e => { if (scr !== 'play' || sheet.classList.contains('on')) return; if ((e.key === 'Enter' || e.key === ' ') && !e.target.closest('button')) { e.preventDefault(); tap({ target: app }); } if (/^[1-4]$/.test(e.key)) app.querySelector(`[data-o="${+e.key - 1}"]:not(:disabled)`)?.click(); });
  document.addEventListener('pointerup', () => BScene.music.set(OPT.bgm), { once: true }); // 音は、最初にさわった時から（端末の決まり）
  title();
}
keepFresh(() => !bPlaying && !document.querySelector('#sheet.on'));
authCheck();
