/* 氷点 — app.js：画面と操作。一覧は data.js（HD）、ルールは engine.js（Hy）、絵は art.js（Art）、光・音は fx.js（Fx）、記録の保存は save.js（Save） */
let G = null;
const view = 'game'; // 00-auth.js が見る名前（調整中になっても、遊んでいる間は止めない）
function backupOffer() {}
const $$ = s => [...document.querySelectorAll(s)], app = $('#app'), ic = Art.ic, still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const pace = () => (still ? 0.35 : 10 / (META?.spd || 10)), wait = ms => new Promise(r => setTimeout(r, ms * pace()));
let S = null, scr = 'title', busy = false, sel = null, lastBg = '', pre = { mt: 0, hero: 0, lv: 0, trek: 0 }, tab = 'card';
const saveRun = () => store.set(Save.key('run'), S && S.ph !== 'end' ? S : null);
const ALT = (l, mt = S ? S.mt : 0) => (l < 0 ? HD.M[mt].h - 200 : HD.M[mt].h + l * 240), nowL = () => (S && S.at ? S.at[0] : -1);
function startApp() {
  Save.load(); const s = store.get(Save.key('run'), null); S = Hy.okRun(s) ? s : null; if (s && !S) toast('ゲームが新しくなったので、途中の冒険は終わりました'); applyOpt(); scr = 'title'; draw(); Save.sync().then(ch => { if (ch && scr === 'title') draw(); });
}
function applyOpt() { Fx.mute = META.mute; Fx.nobgm = META.nobgm; Fx.vib = !META.novib; }

/* ---------- 部品 ---------- */
const dtx = d => (d ? `<span class="d num ${d < 0 ? 'c' : 'h'}">${d > 0 ? '+' : '−'}${Math.abs(d)}°</span>` : '');
/* 用語（HD.WD）は、タップで説明を出せるように印をつける。「こおっている」は「こおる」の説明 */
const kw = t => esc(t).replace(/こおっている|1つの戦いで1回だけ|ずっと働く|積雪|霜|弱気|ひるみ|守り|気力/g, w => `<b class="wd" data-wd="${w === 'こおっている' ? 'こおる' : w}">${w}</b>`);
function cardIn(c, s) {
  const d = Hy.card(c), t = Hy.text(s, c).map(([x, up]) => (up ? `<em>${kw(x)}</em>` : /^(ずっと働く|1つの戦い)/.test(x) ? `<i>${kw(x)}</i>` : kw(x))).join('<br>'), z = d.r === 9;
  return `<span class="pic">${Art.pic(c.id, d.t)}</span>${z ? '' : `<span class="cost num">${d.c}</span>`}${dtx(d.d)}<span class="nm">${esc(d.n)}</span><span class="tx${t.length > 95 ? ' s' : ''}">${t}</span>${s && s.b && Hy.combo(s, d.t) ? `<span class="cb" data-wd="${Hy.combo(s, d.t)}">${esc(HD.CB[Hy.combo(s, d.t)].n)}</span>` : ''}${z ? '' : `<span class="ty">${HD.TYPE[d.t]}</span><span class="rr r${d.r}"></span>`}`;
}
/* 用語の説明を、タップした所のそばに出す（どこかをタップすると消える） */
function wordTip(k, at) {
  const cb = HD.CB[k], tx = cb ? `${cb.tx}。${[...k].map(t => HD.TYPE[t]).join('と')}のカードを続けて使うと働く（1つの番に1回）。` : HD.WD[k]; if (!tx) return; $('.wtip')?.remove();
  const e = document.createElement('div'); e.className = 'wtip'; e.setAttribute('role', 'status'); e.innerHTML = `<b>${esc(cb ? cb.n : k)}</b><p>${esc(tx)}</p>`; (dlg.open ? dlg : document.body).append(e);
  const r = at.getBoundingClientRect(), w = e.offsetWidth, h = e.offsetHeight; e.style.left = Math.max(10, Math.min(innerWidth - w - 10, r.left + r.width / 2 - w / 2)) + 'px'; e.style.top = (r.top - h - 10 > 10 ? r.top - h - 10 : r.bottom + 10) + 'px';
  Fx.sound('tap'); 
  /* 閉じるためのタップでは、カードを使うなどの動きをさせない */
  setTimeout(() => addEventListener('pointerdown', x => { x.stopPropagation(); e.remove(); const eat = c => { c.stopImmediatePropagation(); c.preventDefault(); }; addEventListener('click', eat, { once: true, capture: true }); setTimeout(() => removeEventListener('click', eat, { capture: true }), 700); }, { once: true, capture: true }));
}
document.addEventListener('click', e => { const w = e.target.closest('[data-wd]'); if (!w || w.closest('.hand')) return; e.preventDefault(); e.stopImmediatePropagation(); wordTip(w.dataset.wd, w); }, true); // 手札は、えらんだあとのタップだけ（下の drop）
const cardH = (c, attr = '', cls = '') => { const d = Hy.card(c); return `<button type="button" class="card t${d.t}${c.up ? ' up' : ''} ${cls}" ${attr}>${cardIn(c, null)}</button>`; };
const bar = () => `<div class="bar"><span class="alt num">${ALT(nowL()).toLocaleString()}<small>m</small></span><div class="rels">${S.rel.map(r => `<button type="button" data-rel="${r}" aria-label="${esc(HD.R[r].n)}">${ic(r)}</button>`).join('')}</div><button type="button" class="ib" data-a="deck" aria-label="デッキを見る">${ic('deck')}<span class="num">${S.deck.length}</span></button><button type="button" class="ib" data-a="menu" aria-label="メニュー">${ic('menu')}</button></div>`;
const sub = () => `<div class="sub2"><span class="num hpt">体力 ${S.hp}/${S.mx}</span><span class="num">${ic('coin')}${S.coin}</span><span class="its">${itemsH()}</span></div>`;
const itemsH = () => S.items.map((i, k) => `<button type="button" class="itb" data-item="${k}" aria-label="${esc(HD.I[i].n)}">${ic(i)}</button>`).join('');
const back = t => `<button type="button" class="btn" data-a="title">${t || 'もどる'}</button>`;
function backdrop() {
  const inG = S && scr === 'game', m = inG ? S.mt : scr === 'setup' ? pre.mt : 0, h = inG ? Math.min(1, (nowL() + 1) / (Hy.LAYERS + 1)) : scr === 'setup' ? 0.6 : 0.8, k = h > 0.7 ? 2 : h < 0.45 ? 0 : 1, id = m + ':' + k + ':' + h.toFixed(1); if (id !== lastBg) { lastBg = id; $('#bg').innerHTML = Art.scene(h, m); }
  heatBg(inG && S.b ? S.b.T : 0); Fx.bgm(inG && S.ph === 'battle' ? (S.node === 'boss' ? 'boss' : 'fight') : 'calm', m);
}
function heatBg(T) { const r = document.documentElement.style; r.setProperty('--cold', Math.max(0, -T / 10)); r.setProperty('--heat', Math.max(0, T / 10)); Fx.temp(T); }

/* ---------- 画面 ---------- */
const SCR = { title: drawTitle, setup: drawSetup, book: drawBook, rec: drawRec, daily: drawDaily };
function draw() { backdrop(); sel = null; Fx.snow(scr === 'title' ? 1 : 0.7); if (SCR[scr] || !S) { (SCR[scr] || drawTitle)(); if (ME) renderWho(); return; } ({ map: drawMap, battle: drawBattle, reward: drawReward, rest: drawRest, event: drawEvent, shop: drawShop, choose: drawChoose, end: drawEnd })[S.ph](); }
function drawTitle() {
  const h = HD.H[S ? S.hero : META.lastH || 0], t = today(), dn = META.daily.day === t;
  app.innerHTML = `<div class="title"><div class="hero0">${Art.foe(h.id)}</div><h1>氷点</h1><p class="sub">凍った山を、カードで登る。</p>
<div class="menu">${S ? `<button type="button" class="btn main" data-a="cont">続きから登る<small>${esc(HD.M[S.mt].n)}　${ALT(nowL()).toLocaleString()}m</small></button><button type="button" class="btn" data-a="setup">はじめから登る</button>` : '<button type="button" class="btn main" data-a="setup">登る</button>'}
<button type="button" class="btn" data-a="daily">今日の山<small>${dn ? `${META.daily.score.toLocaleString()}点` : 'まだ登っていない'}</small></button>
<div class="three"><button type="button" class="btn" data-a="book">図鑑</button><button type="button" class="btn" data-a="rec">記録</button><button type="button" class="btn" data-a="how">遊び方</button></div>
<div class="foot"><a href="${esc(CFG.home)}">ホームに戻る</a><span id="who"></span><button type="button" data-a="opt">設定</button></div></div></div>`;
}
const openM = m => m === 0 || META.top[m - 1] >= 0, openH = h => [true, META.run >= 1, META.run >= 3 || META.win >= 1][h], openT = () => META.top.every(x => x >= 0), maxLv = () => Math.min(HD.LV.length - 1, pre.trek ? META.trek + 1 : META.top[pre.mt] + 1);
const HL = ['', '1回登ると、いっしょに登れる', '3回登るか1回登頂すると、いっしょに登れる'];
function drawSetup() {
  if (!openM(pre.mt)) pre.mt = 0; if (!openH(pre.hero)) pre.hero = 0; if (pre.trek && !openT()) pre.trek = 0; pre.lv = Math.max(0, Math.min(pre.lv, maxLv())); const m = HD.M[pre.mt], h = HD.H[pre.hero];
  app.innerHTML = `<div class="pane setup"><div class="mts">${HD.M.map((x, i) => `<button type="button" class="mt${!pre.trek && pre.mt === i ? ' on' : ''}" data-mt="${i}" ${openM(i) ? '' : 'disabled'}>${openM(i) ? esc(x.n) : ic('lock')}${META.top[i] >= 0 ? `<small>${ic('star')}${META.top[i]}</small>` : ''}</button>`).join('')}<button type="button" class="mt${pre.trek ? ' on' : ''}" data-mt="t" ${openT() ? '' : 'disabled'}>${openT() ? '縦走' : ic('lock')}${META.trek >= 0 ? `<small>${ic('star')}${META.trek}</small>` : ''}</button></div>
<p class="mtx">${pre.trek ? '3つの山を続けて登る。デッキと道具は持ちこし、敵はどんどん強くなる' : esc(m.tx)}</p>
<div class="hpick">${HD.H.map((x, i) => `<button type="button" class="hp1${pre.hero === i ? ' on' : ''}${openH(i) ? '' : ' lk'}" data-hero="${i}" aria-label="${esc(x.n)}">${Art.foe(x.id)}<b>${openH(i) ? esc(x.n) : ic('lock')}</b></button>`).join('')}</div>
<div class="hinfo"><b>${esc(h.n)}<small>${esc(h.jb)}　体力${h.hp}</small></b><p>${esc(h.tx)}</p><p class="rl">${ic(h.rel)}${esc(HD.R[h.rel].n)}：${esc(HD.R[h.rel].tx)}</p><button type="button" class="lnk" data-a="hdeck">はじめのデッキを見る</button></div>
<div class="lvs"><button type="button" class="ib" data-lv="-1" ${pre.lv ? '' : 'disabled'} aria-label="下げる">−</button><div><b>きびしさ ${pre.lv}</b><span>${pre.lv ? HD.LV.slice(1, pre.lv + 1).slice(-2).map(esc).join('<br>') + (pre.lv > 2 ? `<br>ほか${pre.lv - 2}つ` : '') : maxLv() ? 'ふつうの難しさ' : '登頂すると、もっときびしい山に登れる'}</span></div><button type="button" class="ib" data-lv="1" ${pre.lv < maxLv() ? '' : 'disabled'} aria-label="上げる">＋</button></div>
<div class="two"><button type="button" class="btn" data-a="title">もどる</button><button type="button" class="btn main" data-a="start">出発する</button></div></div>`;
}
/* 今日の山：日づけで決まる。その日は何度登っても、同じ山・同じ登山者・同じルールになる */
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
function dayRun() { let s = 7; for (const c of today()) s = (Math.imul(s, 31) + c.charCodeAt(0)) | 0; const n = Math.abs(s); return { seed: s, hero: n % 3, mt: (n >> 4) % 3, mod: HD.MOD[(n >> 7) % HD.MOD.length].id, day: today() }; }
function drawDaily() {
  const d = dayRun(), m = HD.MOD.find(x => x.id === d.mod), h = HD.H[d.hero], done = META.daily.day === today();
  app.innerHTML = `<div class="pane"><h2>今日の山</h2><p>${esc(today().replace(/-/g, '/'))}　今日だけの山道です</p><div class="dcard"><div class="dh">${Art.foe(h.id)}</div><div><b>${esc(HD.M[d.mt].n)}</b><span>${esc(h.n)}（${esc(h.jb)}）</span><strong>${esc(m.n)}</strong><span>${esc(m.tx)}</span></div></div>${done ? `<div class="endn num">${META.daily.score.toLocaleString()}<small>点</small></div><p>今日の最高点。何度でも挑戦できます</p>` : ''}<button type="button" class="btn main" data-a="dstart">いどむ</button>${back()}</div>`;
}
const TABS = [['card', 'カード'], ['foe', '敵'], ['rel', '道具']];
function drawBook() {
  let h = ''; const L = HD.C;
  if (tab === 'card') { const a = Object.keys(L).filter(k => L[k].r < 9), n = Hy.LOCKED.length - META.unl; h = `<p class="cnt">手に入れたカード ${META.cs.filter(k => L[k]).length}/${a.length}${n ? `　あと${n}枚は、高く登ると見つかる` : ''}</p><div class="grid">${byType(a.map(id => ({ id }))).map(c => (Hy.LOCKED.indexOf(c.id) >= META.unl ? `<div class="card tz lock">${ic('lock')}</div>` : cardH(c, `data-bk="${c.id}"`, META.cs.includes(c.id) ? '' : 'dim'))).join('')}</div>`; }
  else if (tab === 'foe') h = `<p class="cnt">会った敵 ${META.ks.filter(k => HD.K[k]).length}/${Object.keys(HD.K).length}</p><div class="fgrid">${Object.keys(HD.K).map(k => (META.ks.includes(k) ? `<button type="button" class="fcell" data-fk="${k}">${Art.foe(k)}<b>${esc(HD.K[k].n)}</b></button>` : `<div class="fcell un">${Art.foe(k)}<b>？</b></div>`)).join('')}</div>`;
  else h = `<div class="rlist">${Object.keys(HD.R).map(r => `<div>${ic(r)}<b>${esc(HD.R[r].n)}</b><span>${esc(HD.R[r].tx)}</span></div>`).join('')}<h3>持ちもの</h3>${Object.keys(HD.I).map(r => `<div>${ic(r)}<b>${esc(HD.I[r].n)}</b><span>${esc(HD.I[r].tx)}</span></div>`).join('')}</div>`;
  app.innerHTML = `<div class="pane top book"><div class="tabs">${TABS.map(([k, n]) => `<button type="button" class="${tab === k ? 'on' : ''}" data-tab="${k}">${n}</button>`).join('')}</div><div class="scr">${h}</div>${back()}</div>`;
}
function drawRec() {
  const ok = HD.AC.filter(a => META.ac.includes(a.id)).length;
  app.innerHTML = `<div class="pane top book"><h2>記録</h2><div class="scr"><div class="stats"><span>登頂<b class="num">${META.win}</b></span><span>挑戦<b class="num">${META.run}</b></span><span>たおした敵<b class="num">${META.kill.toLocaleString()}</b></span></div><div class="rlist mr">${HD.M.map((m, i) => `<div>${ic('fight')}<b>${esc(m.n)}</b><span>${META.top[i] >= 0 ? `きびしさ${META.top[i]}まで登頂` : 'まだ登頂していない'}　最高 ${META.bs[i].toLocaleString()}点</span></div>`).join('')}<div>${ic('star')}<b>縦走</b><span>${META.trek >= 0 ? `きびしさ${META.trek}まで達成` : openT() ? 'まだ達成していない' : '3つの山を登頂すると開く'}　最高 ${META.bs[3].toLocaleString()}点</span></div></div>
<h3>実績 ${ok}/${HD.AC.length}</h3><div class="acs">${HD.AC.map(a => `<div class="${META.ac.includes(a.id) ? 'on' : ''}">${ic(META.ac.includes(a.id) ? 'star' : 'lock')}<b>${esc(a.n)}</b><span>${esc(a.tx)}</span></div>`).join('')}</div>${META.hist.length ? `<h3>最近の冒険</h3><div class="hist">${META.hist.map(x => `<div><b>${esc(x.t ? '縦走' : HD.M[x.m]?.n || '')}</b><span>${esc(HD.H[x.h]?.n || '')}　きびしさ${x.l}</span><span class="num">${x.w ? '登頂' : x.a.toLocaleString() + 'm'}</span><span class="num">${x.s.toLocaleString()}点</span></div>`).join('')}</div>` : ''}</div>${back()}</div>`;
}
const NK = { fight: '戦い', elite: '強敵', rest: '休けい', event: 'できごと', relic: '道具', shop: '店', boss: '主' };
function drawMap() {
  const can = Hy.nexts(S), L = nowL(), n = Hy.LAYERS, X = c => 26 + c * 27, Y = l => 88 - (l / n) * 79; let ln = '', nd = '';
  S.map.forEach((row, l) => row.forEach((o, c) => {
    if (!o) return; const at = S.at && S.at[0] === l && S.at[1] === c, ok = l === L + 1 && can.includes(c), past = S.way[l] === c;
    (l === n - 1 ? [1] : o.to).forEach(d => { const done = S.way[l] === c && (S.way[l + 1] === d || (l === n - 1 && L >= n)); ln += `<line x1="${X(c)}" y1="${Y(l)}" x2="${X(d)}" y2="${Y(l + 1)}" class="${done ? 'done' : at ? 'can' : ''}"/>`; });
    nd += `<button type="button" class="node k-${o.k}${ok ? ' can' : ''}${past ? ' past' : l <= L ? ' off' : ''}" style="left:${X(c)}%;top:${Y(l)}%" ${ok ? `data-go="${c}"` : 'disabled'} aria-label="${NK[o.k]}">${at ? `<span class="hd">${Art.foe(HD.H[S.hero].id)}</span>` : ic(o.k)}</button>`;
  }));
  const bs = can.includes(9), bk = HD.M[S.mt].boss; nd += `<button type="button" class="node k-boss${bs ? ' can' : ''}" style="left:${X(1)}%;top:${Y(n)}%" ${bs ? 'data-go="9"' : 'disabled'} aria-label="${esc(HD.K[bk].n)}">${Art.foe(bk)}</button>`;
  app.innerHTML = `${bar()}${sub()}<div class="map"><svg class="path" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${ln}</svg>${[...Array(n + 1).keys()].map(l => `<span class="mapalt num" style="top:${Y(l)}%">${ALT(l).toLocaleString()}</span>`).join('')}${nd}<div class="legend">${['fight', 'elite', 'rest', 'event', 'relic', 'shop'].map(k => `<span>${ic(k)}${NK[k]}</span>`).join('')}</div></div>`;
  if (S.at === null) mtName();
}
function mtName() { const e = document.createElement('div'); e.className = 'mname'; e.innerHTML = `<b>${esc(HD.M[S.mt].n)}</b><span>${esc(HD.M[S.mt].tx)}</span>`; app.append(e); setTimeout(() => e.remove(), 3200); }
function drawReward() {
  const w = S.rw, rel = w.rel.length;
  app.innerHTML = `${bar()}${sub()}<div class="pane"><h2>${w.next && rel ? `${esc(HD.M[S.mt].n)}へ` : rel ? '道具を見つけた' : 'カードを1枚えらぶ'}</h2>${w.co ? `<p class="gain">${ic('coin')}+${w.co}${w.it ? `　${ic(w.it)}${esc(HD.I[w.it].n)}を見つけた` : ''}</p>` : ''}${rel ? `<div class="opts">${w.rel.map(r => `<button type="button" class="opt" data-pickrel="${r}">${ic(r)}<b>${esc(HD.R[r].n)}</b><span>${esc(HD.R[r].tx)}</span></button>`).join('')}</div>` : `<div class="tri n${w.cards.length}">${w.cards.map((c, i) => cardH(c, `data-pickc="${i}"`, sel === i ? 'on' : '')).join('')}</div>${sel === null ? '<p>カードをタップしてえらぶ</p>' : '<button type="button" class="btn main" data-a="take">このカードを入れる</button>'}`}<button type="button" class="btn" data-a="skip">もらわない${rel ? '' : '<small>コイン+12</small>'}</button></div>`;
}
function drawRest() {
  app.innerHTML = `${bar()}${sub()}<div class="pane"><div class="camp">${Art.pic('takibi', 'f')}</div><h2>休けい</h2><p>岩かげで、火をおこした。</p><div class="opts"><button type="button" class="opt" data-a="heal">${ic('rest')}<b>体を休める</b><span>体力が${Math.min(S.mx - S.hp, Hy.restN(S))}回復（いま ${S.hp}/${S.mx}）</span></button><button type="button" class="opt" data-a="upg" ${S.deck.some(c => !c.up && c.id !== 'kajikami') ? '' : 'disabled'}>${ic('str')}<b>カードの手入れ</b><span>カードを1枚強化する</span></button></div></div>`;
}
/* できごとの絵：カードと敵の絵を使い回す */
const EVP = { lake: ['usu', 'i'], hut: ['yukiguni', 's'], bag: ['omoi', 's'], trader: ['kaji'], bridge: ['michi', 'i'], dog: ['wolf'], cave: ['hyoga', 'i'], spring: ['joki', 'w'], stone: ['ishi', 's'], hunter: ['yuki'], storm: ['fubuki', 's'], grave: ['yari', 's'], foxes: ['fox'], aurora: ['aurora', 'i'] };
function drawEvent() { const e = HD.EV[S.ev], a = EVP[S.ev]; app.innerHTML = `${bar()}${sub()}<div class="pane"><div class="evp${a[1] ? '' : ' f'}">${a[1] ? Art.pic(...a) : Art.foe(a[0])}</div><h2>${esc(e.n)}</h2><p>${esc(e.tx)}</p><div class="opts">${e.op.map((o, i) => `<button type="button" class="opt nt" data-opt="${i}" ${o.need && S.coin < o.need ? 'disabled' : ''}><b>${esc(o.n)}</b><span>${esc(o.tx)}</span></button>`).join('')}</div></div>`; }
function drawShop() {
  const s = S.sh, pr = (o, p) => `<span class="pr num${o.sold ? ' sold' : S.coin < p ? ' no' : ''}">${o.sold ? '売り切れ' : ic('coin') + p}</span>`;
  app.innerHTML = `${bar()}${sub()}<div class="pane top shop"><h2>山の店</h2><div class="scr"><div class="shc">${s.cards.map((c, i) => `<div class="${c.sold ? 'off' : ''}">${cardH(c, `data-buy="card:${i}"`)}${pr(c, c.p)}</div>`).join('')}<div class="cutc${s.done ? ' off' : ''}"><button type="button" class="card tz" data-a="cutb"><span class="nm">荷物をへらす</span><span class="tx">カードを1枚すてる</span></button>${pr({ sold: s.done }, s.cut)}</div></div><div class="opts">${[...s.rel.map((o, i) => [o, `rel:${i}`, o.r, HD.R[o.r]]), ...s.items.map((o, i) => [o, `item:${i}`, o.i, HD.I[o.i]])].map(([o, k, id, d]) => `<button type="button" class="opt sm${o.sold ? ' off' : ''}" data-buy="${k}">${ic(id)}<b>${esc(d.n)}</b><span>${esc(d.tx)}</span>${pr(o, o.p)}</button>`).join('')}</div></div><button type="button" class="btn main" data-a="leave">店を出る</button></div>`;
}
const byType = L => L.slice().sort((a, b) => 'iswfz'.indexOf(HD.C[a.id].t) - 'iswfz'.indexOf(HD.C[b.id].t) || HD.C[a.id].r - HD.C[b.id].r || HD.C[a.id].c - HD.C[b.id].c || (a.id < b.id ? -1 : 1));
function drawChoose() { const t = { up: '強化するカード', cut: 'すてるカード', swap: '変えるカード' }[S.ch]; app.innerHTML = `${bar()}<div class="pane top"><h2>${t}</h2><div class="grid">${byType(S.deck.filter(c => Hy.chOK(S, c))).map(c => cardH(c, `data-pick="${c.u}"`)).join('')}</div><button type="button" class="btn" data-a="cancel">やめる</button></div>`; }
function drawEnd() {
  const w = S.res === 'win', by = (S.by || []).map(k => HD.K[k].n), r = S.sum || {};
  app.innerHTML = `<div class="pane end"><div class="hero1">${Art.foe(HD.H[S.hero].id)}</div><h2>${w ? (S.trek ? '縦走を達成した' : '登頂した') : 'ここまで'}</h2><p>${w ? '夜が明けて、山は静かになった。' : `${esc(HD.M[S.mt].n)} ${ALT(nowL()).toLocaleString()}m。${esc(by.length > 1 ? by[0] + 'たち' : by[0] || '寒さ')}に行く手をはばまれた。`}</p><div class="endn num" data-cnt="${r.score || 0}">${(r.score || 0).toLocaleString()}<small>点</small></div>${r.best ? '<p class="nb">最高記録！</p>' : ''}<div class="stats"><span>たおした敵<b class="num">${S.st.kill}</b></span><span>こおらせた<b class="num">${S.st.froze}</b></span><span>最大ダメージ<b class="num">${S.st.max}</b></span></div>${(r.open || []).map(t => `<p class="nb">${esc(t)}</p>`).join('')}${r.ac?.length ? `<div class="acs">${r.ac.map(id => { const a = HD.AC.find(x => x.id === id); return `<div class="on">${ic('star')}<b>${esc(a.n)}</b><span>${esc(a.tx)}</span></div>`; }).join('')}</div>` : ''}${r.cards?.length ? `<p>新しいカードが見つかるようになった</p><div class="tri n4">${r.cards.map(id => cardH({ id })).join('')}</div>` : ''}<div class="two"><button type="button" class="btn" data-a="title">表紙へ</button><button type="button" class="btn main" data-a="again">もう一度登る</button></div></div>`;
}

/* ---------- 戦いの画面 ---------- */
let V = null; // 画面に出ている数（演出の間は、起きた順にここを変えていく）
const snapV = () => { const B = S.b; return { hp: S.hp, blk: B.blk, T: B.T, en: B.en, es: B.es.map(e => ({ ...e })) }; };
const pct = T => ((T + 10) / 20) * 100, MARK = [[7, '火+4', 'h'], [4, '火+2', 'h'], [0, '風+2', 'w'], [-4, '氷+2', 'c'], [-7, '氷+4', 'c']];
function drawBattle() {
  V = snapV(); const B = S.b;
  app.innerHTML = `${bar()}<button type="button" class="temp" data-a="tempi" aria-label="温度の説明"><span class="deg num"></span><span class="tube"><span class="tb"><i></i></span><s></s>${MARK.map(([t, x, c]) => `<u style="bottom:${pct(t)}%"></u><em class="${c}" data-m="${t}" style="top:${100 - pct(t)}%">${x}</em>`).join('')}</span></button><div class="its col">${itemsH()}</div>
<div class="foes n${B.es.length}">${B.es.map((e, i) => `<button type="button" class="foe${HD.K[e.k].boss ? ' boss' : ''}" data-foe="${i}" aria-label="${esc(HD.K[e.k].n)}"><span class="int"></span><span class="body">${Art.foe(e.k)}</span><span class="hp num"><i class="lag"></i><i></i><b></b></span><span class="sts"></span></button>`).join('')}</div>
<div class="zone"></div><div class="me"><span class="en num"></span><div><div class="ln"></div><span class="hp num"><i class="lag"></i><i></i><b></b></span></div><button type="button" class="btn endb" data-a="end">番を<br>終える</button></div>
<div class="hand"></div><div class="piles"><button type="button" data-a="pdraw">山札 <span class="num" id="nd"></span></button><button type="button" class="undo" data-a="undo" hidden>↶ 1手戻る</button><button type="button" data-a="pdisc">捨て札 <span class="num" id="ns"></span></button></div>`;
  V.es.forEach((e, i) => { if (e.hp <= 0) foeEl(i).classList.add('gone'); }); syncAll(); hand(true); hint();
}
const foeEl = i => $(`.foe[data-foe="${i}"]`);
function setBar(el, hp, mx, pv) { if (!el) return; const f = Math.max(0, hp / mx); el.querySelectorAll('i').forEach(i => (i.style.transform = `scaleX(${f})`)); const b = el.querySelector('b'); b.textContent = pv !== undefined ? (pv <= 0 ? `${hp} → たおせる` : `${hp} → ${pv}`) : `${hp}/${mx}`; el.classList.toggle('kill', pv !== undefined && pv <= 0); }
function syncFoe(i, pv, T = V.T) {
  const e = V.es[i], el = foeEl(i); if (!el) return; const a = e.it, w = Hy.atkOf(e, T), I = el.querySelector('.int');
  I.innerHTML = e.hp <= 0 || !a ? '' : e.ice ? '<span class="z">こおって動けない</span>' : `${a.a ? `<span class="a num${w * (a.x || 1) >= 16 ? ' big' : ''}">${ic('atk')}${w}${a.x > 1 ? `×${a.x}` : ''}</span>` : ''}${a.b ? `<span class="o num">${ic('blk')}${a.b}</span>` : ''}${a.s ? `<span class="o num">${ic('str')}${a.s}</span>` : ''}${a.c ? `<span class="o num ${a.c > 0 ? 'h' : ''}">${ic(a.c > 0 ? 'rest' : 'cold')}${a.c > 0 ? '+' : '−'}${Math.abs(a.c)}°</span>` : ''}${a.j ? `<span class="o num">${ic('junk')}${a.j}</span>` : ''}${a.w ? `<span class="o num">${ic('slow')}${a.w}</span>` : ''}`;
  setBar(el.querySelector('.hp'), e.hp, e.mx, pv); el.classList.toggle('iced', !!e.ice); el.classList.toggle('ph2', !!e.ph2); el.style.setProperty('--sn', Math.min(0.72, e.snow / 22));
  el.querySelector('.sts').innerHTML = `${e.blk ? `<span>${ic('blk')}<b class="num">${e.blk}</b></span>` : ''}${e.ice ? '' : `<span class="fr">${Array.from({ length: Math.min(14, e.th) }, (_, k) => `<i class="${k < e.frost ? 'on' : ''}"></i>`).join('')}</span>`}${['snow', 'str', 'weak', 'vuln'].map(k => (e[k] ? `<span class="s-${k}">${ic(k)}<b class="num">${e[k]}</b></span>` : '')).join('')}`;
}
function syncMe(T = V.T, blk = V.blk) {
  const v = { ...S, b: { es: V.es, T } }, inc = Hy.incoming(v), cd = S.b ? Hy.tempDmg(v) : 0, net = Math.max(0, inc - blk) + cd, L = $('.me .ln'); if (!L) return;
  setBar($('.me .hp'), V.hp, S.mx); $('.me').classList.toggle('low', V.hp <= S.mx * 0.3); L.innerHTML = `<span class="g">${ic('blk')}<b class="num">${blk}</b></span>${S.b?.thorn ? `<span class="g">${ic('thorn')}<b class="num">${S.b.thorn}</b></span>` : ''}<span class="in${net ? (net >= V.hp ? ' die' : '') : ' ok'}">${net >= V.hp && net ? `このままだと倒れる −${net}` : net ? `このままだと −${net}` : inc ? 'ぜんぶ防げる' : ''}</span>`;
  const n = $('.me .en'); n.textContent = V.en; n.classList.toggle('no', !V.en);
}
const PWS = { ice: n => `氷→守り${n}`, keep: n => `毎番 積雪${n}`, cold: n => `雪→霜${n}`, ride: n => `3枚→${n}枚引く`, oven: n => `4°で${n}ダメージ` };
function zoneTx(T) {
  const c = sel !== null && S.b?.hand.find(c => c.u === sel); if (c) { const t = Hy.text(S, c).map(x => x[0]).join(' '), L = Object.keys(HD.KW).filter(k => HD.KW[k] && t.includes(k)); const cb = Hy.combo(S, Hy.card(c).t); if (cb) L.length = Math.min(L.length, 1); if (cb || L.length) return (cb ? `<span class="kw cbt">${esc(HD.CB[cb].n)}：${esc(HD.CB[cb].tx)}</span>` : '') + L.slice(0, 2).map(k => `<span class="kw">${esc(HD.KW[k])}</span>`).join(''); }
  const cd = S.b ? Hy.tempDmg({ ...S, b: { T } }) : 0, B = S.b, p = B ? [...(B.pow ? [`攻撃+${B.pow}`] : []), ...Object.keys(B.pw).map(k => PWS[k](B.pw[k]))] : [];
  return `${cd ? `<span class="bad">番の終わりに${cd}ダメージ</span>` : ''}${p.map(x => `<span class="pw">${x}</span>`).join('')}`;
}
function syncTemp(ghost) {
  const T = V.T, t = $('.temp'); if (!t) return; t.querySelector('.deg').innerHTML = `${T < 0 ? '−' : ''}${Math.abs(T)}<small>°</small>`; const i = t.querySelector('.tube i'), a = Math.min(50, pct(T)), z = Hy.zone(T); i.style.bottom = a + '%'; i.style.height = Math.abs(pct(T) - 50) + '%'; t.classList.toggle('warm', T > 0); t.classList.toggle('dang', Math.abs(z) > 1);
  t.querySelectorAll('em').forEach(m => { const v = +m.dataset.m; m.classList.toggle('on', v === 0 ? Hy.calm(T) : v > 0 ? T >= v && !(v === 4 && T >= 7) : T <= v && !(v === -4 && T <= -7)); if (v === 7) m.textContent = T >= 10 ? '火+6' : '火+4'; if (v === -7) m.textContent = T <= -10 ? '氷+6' : '氷+4'; });
  const s = t.querySelector('s'); s.style.opacity = ghost === undefined || ghost === T ? 0 : 1; s.style.bottom = pct(ghost ?? T) + '%'; $('.zone').innerHTML = zoneTx(T); heatBg(T);
}
function syncAll() { V.es.forEach((_, i) => syncFoe(i)); syncMe(); syncTemp(); piles(); const c = $('.its.col'); if (c) c.innerHTML = itemsH(); }
function piles() { if (!S.b || !$('#nd')) return; $('#nd').textContent = S.b.draw.length; $('#ns').textContent = S.b.disc.length; $('.piles .undo').hidden = !UN.length; }
/* 手札：1枚ずつの部品を使い回して、動きをつなげる */
function hand(first) {
  const box = $('.hand'); if (!box || !S.b) return; const Hd = S.b.hand, n = Hd.length, W = app.clientWidth, low = innerHeight <= 720, s = low ? 0.78 : 0.93, cw = 150 * s, gap = n > 1 ? Math.min(cw * 0.94, (W - cw - 14) / (n - 1)) : 0;
  box.querySelectorAll('.card').forEach(el => { if (!Hd.some(c => c.u === +el.dataset.u) && !el.classList.contains('out')) { el.classList.add('out'); el.classList.remove('sel'); setTimeout(() => el.remove(), 280); } });
  Hd.forEach((c, i) => {
    let el = box.querySelector(`.card[data-u="${c.u}"]:not(.out)`); const d = Hy.card(c), nu = !el;
    if (nu) { el = document.createElement('button'); el.type = 'button'; el.dataset.u = c.u; el.className = `card t${d.t}${c.up ? ' up' : ''}`; el.style.cssText = `--x:${-W / 2 + 40}px;--y:60px;--s:.4;opacity:0`; box.append(el); }
    const h = c.id + (c.up || 0) + Hy.combo(S, d.t) + JSON.stringify(Hy.text(S, c)); if (el._h !== h) { el._h = h; el.innerHTML = cardIn(c, S); }
    el.classList.toggle('no', !Hy.canPlay(S, c)); el.classList.toggle('sel', sel === c.u); el.classList.toggle('hotc', Hy.canPlay(S, c) && Hy.bonus(d.t, S.b.T) > 0 && d.fx.some(f => /^(dmg|crack|admg|blk)$/.test(f[0])));
    const off = i - (n - 1) / 2, on = sel === c.u, put = () => { let x = off * gap; if (on) x = Math.max(-W / 2 + 92, Math.min(W / 2 - 92, x)); el.style.cssText = `z-index:${i + 1};--x:${x.toFixed(1)}px;--y:${on ? -4 : (off * off * 1.6).toFixed(1)}px;--rot:${on ? 0 : (off * 1.7).toFixed(2)}deg;--s:${on ? (low ? 1 : 1.16) : s}`; };
    if (nu) { void el.offsetWidth; setTimeout(() => { put(); Fx.sound('tap'); }, (first ? i * 55 : i * 30) * pace()); } else put();
  });
  aim(); const can = Hd.some(c => Hy.canPlay(S, c)); $('.endb')?.classList.toggle('hl', !can);
}
/* えらんだカードを使うとどうなるかを、敵の体力・守り・温度計に出す */
function aim() {
  const c = sel !== null && S.b?.hand.find(c => c.u === sel), d = c && Hy.card(c), ok = c && Hy.canPlay(S, c); let gt, gb;
  V.es.forEach((e, i) => { const el = foeEl(i); if (!el || e.hp <= 0) return; let pv; if (ok) { const T = Hy.clone(S), t = T.b, es = t.es, b0 = t.blk; Hy.act(T, { k: 'play', u: c.u, i: d.g ? i : -1 }); if (es[i].hp !== e.hp) pv = es[i].hp; gt = t.T; if (t.blk > b0) gb = t.blk; } el.classList.toggle('aim', !!(ok && d.g)); syncFoe(i, pv); });
  syncTemp(gt); syncMe(V.T, gb ?? V.blk); $('.me .g')?.classList.toggle('up', gb !== undefined);
}
const HINT = [['カードをタップしてみましょう', '敵の上の数字が、次の攻撃。守りで防げます', '気力がなくなったら「番を終える」'], ['左の温度計が下がるほど、氷のカードが強くなります'], ['上がると火が、0°のあたりだと風が強くなります'], ['ちがう種類のカードを続けて使うと、おまけの効果が出ます'], ['下げすぎ・上げすぎは自分もダメージ。反対のカードでもどせます']];
function hint() {
  $('.hint')?.remove(); if (META.seen || !S.b || busy) return; const c = sel !== null && S.b.hand.find(c => c.u === sel), L = HINT[S.b.turn - 1]; const m = c ? (Hy.card(c).g ? '敵をタップすると使えます' : 'もう一度タップすると使えます') : L ? L[Math.min(L.length - 1, 3 - Math.min(3, S.b.en))] : ''; if (!m) return;
  const h = document.createElement('div'); h.className = 'hint'; h.textContent = m; app.append(h);
}
const mid = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
function fly(x, y, t, cls = '', sz = 0) { const f = document.createElement('div'); f.className = 'fl ' + cls; f.textContent = t; f.style.left = Math.max(40, Math.min(innerWidth - 40, x)) + 'px'; f.style.top = y + 'px'; if (sz) f.style.fontSize = sz + 'px'; document.body.append(f); setTimeout(() => f.remove(), 900); }
const kick = (el, c, ms = 420) => { if (!el) return; el.classList.remove(c); void el.offsetWidth; el.classList.add(c); setTimeout(() => el.classList.remove(c), ms); };
const quake = n => { if (still) return; document.documentElement.style.setProperty('--qk', Math.min(16, n) + 'px'); kick(document.body, 'quake', 300); };
const banner = (t, s = '', c = '') => { $('.bn')?.remove(); const b = document.createElement('div'); b.className = 'bn ' + c; b.innerHTML = `<b>${esc(t)}</b>${s ? `<span>${esc(s)}</span>` : ''}`; app.append(b); setTimeout(() => b.remove(), 1300); };
const ZB = { '-1': ['寒くなった', '氷+2・積雪がへらない'], '-2': ['とても寒い', '氷+4・番の終わりに2ダメージ'], '-3': ['凍える寒さ', '氷+6・番の終わりに5ダメージ'], 1: ['暑くなった', '火+2・積雪がとけやすい'], 2: ['とても暑い', '火+4・番の終わりに2ダメージ'], 3: ['燃えるような暑さ', '火+6・番の終わりに5ダメージ'] };
/* 起きたことを順番に見せる */
async function show(E) {
  let typ = 'i', jx = 0, src = [innerWidth / 2, innerHeight - 140], shot = 0; const hits = E.filter(e => e.t === 'hit').length, zip = hits > 5 ? 0.6 : 1;
  for (const [ix, e] of E.entries()) {
    const el = e.i >= 0 && e.t !== 'play' ? foeEl(e.i) : null, v = el && V.es[e.i], p = el ? mid(el.querySelector('.body')) : null, me = $('.me .hp'), mp = me ? mid(me) : [innerWidth / 2, innerHeight - 300]; let w = 0;
    if (e.t === 'play') { typ = HD.C[e.id].t; shot = 1; V.en = S.b ? S.b.en : V.en; const c = $(`.hand .card[data-u="${e.u}"]`); if (c) { src = mid(c); Fx.trail(typ, src); c.classList.add('out', 'used'); setTimeout(() => c.remove(), 260); } Fx.sound(typ); syncMe(); w = 40; }
    else if (e.t === 'item') { typ = 'z'; shot = 1; src = [innerWidth - 40, 90]; toast(`${HD.I[e.id].n}を使った`); Fx.sound('z'); w = 120; }
    else if (e.t === 'combo') { shot = 0; typ = e.k.includes('f') ? 'f' : e.k.includes('w') ? 'w' : 'i'; const b = document.createElement('div'); b.className = 'cbn'; b.innerHTML = `${[...e.k].map(t => `<i class="t${t}">${HD.TYPE[t]}</i>`).join('')}<b>${esc(HD.CB[e.k].n)}</b>`; $('.cbn')?.remove(); app.append(b); setTimeout(() => b.remove(), 1000); Fx.ring(typ, [innerWidth / 2, innerHeight * 0.45], 200); Fx.sound('combo', V.cbn = (V.cbn || 0) + 1); w = 190; }
    else if (e.t === 'hit' || e.t === 'guard') {
      if (shot && !e.snow) { const o = E[ix - 1]; if (!(o && o.t === 'guard' && o.i === e.i)) { const ms = Fx.shoot(typ, src, p, e.n); if (ms) await wait(ms); } }
      if (e.t === 'guard') { v.blk = Math.max(0, v.blk - e.n); syncFoe(e.i); fly(p[0], p[1] + 30, '防がれた ' + e.n, 's bl'); Fx.sound('guard'); w = 40; }
      else { v.hp = Math.max(0, v.hp - e.n); syncFoe(e.i); kick(el, 'shake'); kick(el, 'white', 90); jx = (jx + 1) % 3; fly(p[0] + (jx - 1) * 26, p[1] - 10 - jx * 8, e.n, e.snow ? 'bl' : e.v ? 'gd' : '', Math.min(96, 38 + e.n * 1.3)); Fx.burst(e.snow ? 's' : typ, p, Math.min(40, 8 + e.n)); if (e.n >= 14) Fx.ring(e.snow ? 's' : typ, p, 60 + e.n * 2); Fx.sound('hit', e.n); if (e.n >= 10) { quake(2 + e.n / 5); Fx.buzz(e.n >= 24 ? 40 : 15); } if (e.n >= 30) { Fx.flash(0.35, typ === 'f' ? '#ffb45a' : '#dff3fc'); await wait(90); } w = 130 * zip; }
    } else if (e.t === 'die') { el.classList.add('dead'); Fx.shatter(p, 50); Fx.ring('i', p, 130); Fx.sound('break'); const z = V.es.every(x => x.hp <= 0); if (z) { Fx.flash(0.5); quake(12); Fx.buzz(60); } setTimeout(() => el.classList.add('gone'), 420); w = z ? 620 : 240; }
    else if (e.t === 'frost') { if (S.b) v.frost = Math.min(v.th, v.frost + e.n); syncFoe(e.i); Fx.burst('i', p, 8); w = 80; }
    else if (e.t === 'freeze') { v.ice = 1; v.frost = 0; syncFoe(e.i); fly(p[0], p[1] - 20, 'こおった！', 's bl', 24); Fx.shatter(p, 26); Fx.ring('i', p, 120); Fx.flash(0.25, '#bfe6f8'); Fx.sound('freeze'); Fx.buzz(30); w = 380; }
    else if (e.t === 'thaw') { v.ice = 0; if (S.b) v.th = S.b.es[e.i].th; syncFoe(e.i); Fx.shatter(p, 26); Fx.sound('break'); w = 280; } else if (e.t === 'clear') { v.frost = 0; if (S.b) v.snow = Math.min(v.snow, S.b.es[e.i].snow); syncFoe(e.i); w = 120; }
    else if (e.t === 'snow') { v.snow += e.n; syncFoe(e.i); fly(p[0], p[1] - 40, '積雪 +' + e.n, 's bl'); Fx.burst('s', p, 14); w = 90; } else if (e.t === 'weak' || e.t === 'vuln') { v[e.t] += e.n; syncFoe(e.i); fly(p[0], p[1], e.t === 'weak' ? '弱気' : 'ひるみ', 's'); w = 120; }
    else if (e.t === 'blk') { V.blk += e.n; syncMe(); fly(mp[0], mp[1] - 26, '守り +' + e.n, 's bl'); Fx.sound('blk'); w = 80; } else if (e.t === 'heal') { V.hp += e.n; syncMe(); if (e.n) fly(mp[0], mp[1] - 26, '+' + e.n, 'gr'); Fx.sound('got'); w = 160; } else if (e.t === 'en') { V.en = S.b ? S.b.en : V.en; syncMe(); kick($('.me .en'), 'pop'); w = 60; }
    else if (e.t === 'temp') { V.T = e.to; syncTemp(); V.es.forEach((_, i) => syncFoe(i)); syncMe(); const a = Hy.zone(e.from), b = Hy.zone(e.to); if (b !== a && Math.abs(b) > Math.abs(a)) { banner(...ZB[b], b > 0 ? 'h' : 'c'); Fx.sound(b > 0 ? 'heat' : 'freeze'); if (Math.abs(b) > 1) Fx.flash(0.2, b > 0 ? '#ff8a3d' : '#bfe6f8'); } w = 60; }
    else if (e.t === 'pw') { Fx.ring(typ, mp, 140); fly(mp[0], mp[1] - 30, 'ずっと働く', 's'); Fx.sound('got'); w = 180; } else if (e.t === 'draw') { if (!E.some(x => x.t === 'turn')) hand(); } else if (e.t === 'end') { shot = 0; hand(); w = 160; }
    else if (e.t === 'act') { fly(p[0], p[1] - 70, V.es[e.i].it.n, 's'); if (e.a) { kick(el, 'lunge'); w = 200; } else w = 240; }
    else if (e.t === 'phit') { V.hp = Math.max(0, V.hp - e.n); syncMe(); quake(3 + e.n / 2); fly(mp[0], mp[1] - 34, '−' + e.n, 'me', Math.min(84, 38 + e.n * 1.4)); Fx.sound(e.how === 'cold' ? 'freeze' : e.how === 'hot' ? 'heat' : 'hurt'); Fx.flash(Math.min(0.35, 0.08 + e.n / 60), e.how === 'cold' ? '#bfe6f8' : '#ff4a2a'); Fx.buzz(Math.min(80, 15 + e.n * 3)); if (e.how) fly(mp[0], mp[1] - 78, e.how === 'cold' ? '寒さ' : '暑さ', 's bl'); w = 210; }
    else if (e.t === 'pguard') { V.blk = Math.max(0, V.blk - e.n); syncMe(); fly(mp[0], mp[1] - 34, '防いだ ' + e.n, 's bl'); Fx.sound('guard'); Fx.burst('i', mp, 7); w = 120; } else if (e.t === 'charm') { V.hp = e.n; syncMe(); banner('お守りが守ってくれた', `体力${e.n}で立ち上がる`); Fx.flash(0.5); Fx.sound('win'); w = 900; }
    else if (e.t === 'eblk') { v.blk += e.n; syncFoe(e.i); Fx.sound('blk'); w = 130; } else if (e.t === 'str') { v.str += e.n; syncFoe(e.i); fly(p[0], p[1], '攻撃アップ', 's me'); w = 130; } else if (e.t === 'slow') { fly(innerWidth / 2, innerHeight * 0.6, `次の番、引く枚数−${e.n}`, 's me'); w = 260; } else if (e.t === 'junk') { fly(innerWidth / 2, innerHeight * 0.6, `山札に「かじかみ」が${e.n}枚`, 's me'); w = 300; }
    else if (e.t === 'phase') { v.ph2 = 1; syncFoe(e.i); banner(`${HD.K[v.k].n}が本気になった`, '動きが変わる', 'h'); Fx.shatter(p, 60); Fx.ring('f', p, 220); Fx.flash(0.5, '#ff8a3d'); Fx.sound('boss'); quake(16); Fx.buzz(120); w = 1000; }
    else if (e.t === 'turn') { V = snapV(); syncAll(); hand(true); if (e.n > 1) Fx.sound('turn'); w = 180; } else if (e.t === 'win') { Fx.sound('win'); w = 420; } else if (e.t === 'lose') { Fx.flash(0.6, '#020a16'); w = 700; }
    if (w) await wait(w);
  }
}
async function bossIn(k) {
  const d = HD.K[k], b = document.createElement('div'); b.className = 'bossin'; b.innerHTML = `${Art.foe(k)}<b>${esc(d.n)}</b><span>${esc(d.q)}</span>`; document.body.append(b); Fx.sound('boss'); Fx.buzz(150); await wait(500); quake(14); Fx.flash(0.4); await wait(1500); b.classList.add('bye'); setTimeout(() => b.remove(), 400);
}
/* 1手戻る：この番に入ってからの、カードや持ちものを使う前のようす。番を終えたら空にするので、番をまたいでは戻れない */
let UN = [];
function undo() {
  if (busy || !UN.length || S?.ph !== 'battle') return; S = UN.pop(); saveRun(); sel = null; V = snapV(); V.es.forEach((e, i) => { foeEl(i)?.classList.remove('dead'); foeEl(i)?.classList.toggle('gone', e.hp <= 0); }); syncAll(); hand(); hint(); toast('1手戻しました');
}
/* 手を進める：ルール → 保存 → 演出 → 画面 */
async function step(a) {
  if (busy) return; const was = S.ph, old = was === 'battle' && a.k !== 'end' ? structuredClone(S) : null, E = Hy.act(S, a); if (!E) return; busy = true; if (old && S.ph === 'battle') UN.push(old); else UN = []; sel = null; if (S.ph === 'end') { S.sum = Save.finish(S); SoloLog.end(S.res === 'win' ? 'win' : 'lose'); } saveRun(); $('.hint')?.remove();
  try { if (was === 'battle') { if (a.k !== 'end') aim(); await show(E); } else if (E.some(e => e.t === 'fight' && e.boss)) { app.innerHTML = ''; Fx.bgm('boss', S.mt); await bossIn(E.find(e => e.t === 'fight').k); } } catch (e) { console.error(e); } finally { busy = false; }
  if (was !== 'battle' || S.ph !== 'battle') {
    if (was === 'battle' && S.ph === 'reward' && !META.seen && META.run + S.at[0] > 0) { META.seen = true; Save.put(); } draw(); if (S.ph === 'end') { Fx.sound(S.res === 'win' ? 'top' : 'hurt'); count(); } else if (/^(card|rel|item|opt)$/.test(a.k)) Fx.sound(was === 'shop' ? 'coin' : 'got');
    for (const e of E) { if (e.t === 'swap') toast(`${Hy.card({ id: e.id, up: 1 }).n} に変わった`); else if (e.t === 'gotitem') toast(`${HD.I[e.id].n}をもらった`); else if (e.t === 'upd') toast(`${HD.C[e.id].n}などを強化した`); }
  } else { V = snapV(); syncAll(); hand(); hint(); }
}
function count() { const e = $('.endn[data-cnt]'); if (!e || still) return; const n = +e.dataset.cnt, t0 = performance.now(), f = t => { if (!e.isConnected) return; const k = Math.min(1, (t - t0) / 1100), v = Math.round(n * (1 - (1 - k) ** 3)); e.firstChild.textContent = v.toLocaleString(); if (k < 1) requestAnimationFrame(f); }; requestAnimationFrame(f); }
const playSel = i => { const c = S.b.hand.find(c => c.u === sel); if (!c) return; const d = Hy.card(c); if (!Hy.canPlay(S, c)) { toast(d.r === 9 ? 'このカードは使えません' : '気力がたりません'); sel = null; hand(); hint(); return; } if (d.g && !(V.es[i]?.hp > 0)) return; step({ k: 'play', u: c.u, i: d.g ? i : -1 }); };
const only = () => { const L = V.es.map((e, i) => (e.hp > 0 ? i : -1)).filter(i => i >= 0); return L.length === 1 ? L[0] : -1; };

/* ---------- 操作 ---------- */
let drag = null;
app.addEventListener('pointerdown', e => {
  if (busy || S?.ph !== 'battle' || scr !== 'game') return; const c = e.target.closest('.hand .card:not(.out)');
  if (!c) { if (sel !== null && !e.target.closest('button')) { sel = null; hand(); hint(); } return; } const u = +c.dataset.u; drag = { u, el: c, x: e.clientX, y: e.clientY, was: sel === u, mv: false, wd: e.target.closest('[data-wd]') }; if (sel !== u) { sel = u; hand(); hint(); }
  try { c.setPointerCapture(e.pointerId); } catch (x) {}
});
const near = e => { const y0 = $('.me').getBoundingClientRect().top; if (e.clientY > y0) return -2; const c = S.b.hand.find(c => c.u === drag.u); if (!c || !Hy.card(c).g) return -1; let b = -1, m = 1e9; V.es.forEach((q, i) => { if (q.hp > 0) { const d = Math.abs(mid(foeEl(i))[0] - e.clientX); if (d < m) { m = d; b = i; } } }); return b; };
app.addEventListener('pointermove', e => {
  if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.mv && Math.hypot(dx, dy) < 12) return; drag.mv = true; drag.el.classList.add('drag');
  const W = app.clientWidth, r = app.getBoundingClientRect(); drag.el.style.setProperty('--x', e.clientX - r.left - W / 2 + 'px'); drag.el.style.setProperty('--y', Math.min(20, dy - 4) + 'px'); drag.el.style.setProperty('--s', '.8'); drag.at = near(e); $$('.foe').forEach((f, i) => f.classList.toggle('over', i === drag.at)); drag.el.classList.toggle('rdy', drag.at > -2);
});
const drop = e => {
  if (!drag) return; const d = drag; drag = null; d.el.classList.remove('drag', 'rdy'); $$('.foe').forEach(f => f.classList.remove('over')); if (busy || S?.ph !== 'battle') return;
  if (d.mv) { const at = e.type === 'pointercancel' ? -2 : d.at; if (at > -2) { const c = S.b.hand.find(c => c.u === d.u); if (c && Hy.canPlay(S, c)) return playSel(at); playSel(at); } sel = null; hand(); hint(); return; }
  if (d.was && d.wd?.isConnected) return wordTip(d.wd.dataset.wd, d.wd);
  if (d.was) { const c = S.b.hand.find(c => c.u === d.u); if (c && Hy.card(c).g && only() < 0) { sel = null; hand(); hint(); } else playSel(only()); }
};
app.addEventListener('pointerup', drop); app.addEventListener('pointercancel', drop);
document.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { const c = document.activeElement?.closest?.('.hand .card'); if (c && !busy) { e.preventDefault(); const u = +c.dataset.u; if (sel === u) playSel(only()); else { sel = u; hand(); hint(); } } } });
const OK = '<button value="ok" class="btn">とじる</button>';
const listDlg = (t, L) => openDlg(`<h2>${esc(t)}（${L.length}枚）</h2><div class="grid">${byType(L).map(c => cardH(c, 'tabindex="-1"')).join('') || '<p>ありません</p>'}</div>${OK}`);
const TEMPH = `<b>温度</b>カードの「°」の数字だけ動き、番のはじめに気候で少し動きます。<br><span class="c">寒い（-4°から）</span>：氷のカード+2、積雪がへらない<br><span class="f">暑い（4°から）</span>：火のカード+2、積雪がとけやすい<br><span class="g">おだやか（-1〜1°）</span>：風のカード+2<br>±7°で+4、±10°で+6。ただし番の終わりに、2・5ダメージを受けます。`;
const CBH = `<b>かけ合わせ</b>ちがう種類のカードを続けて使うと、おまけの効果が出ます。どちらが先でもよく、同じ組み合わせは1つの番に1回です。<br>${Object.entries(HD.CB).map(([k, c]) => `<span class="cbl">${[...k].map(t => `<i class="t${t}">${HD.TYPE[t]}</i>`).join('')}${esc(c.n)}：${esc(c.tx)}</span>`).join('')}`;
const HOW = `<h2>遊び方</h2><ul class="hw"><li><b>山を登る</b>道をえらんで進み、頂上の主をたおせば登頂。戦いに勝つと、カードとコインがもらえます。</li><li><b>カードを使う</b>左上の数字だけ気力を使います（毎番3つ）。タップでえらんで敵をタップするか、敵へドラッグ。残った手札は、番の終わりに捨てます。</li><li><b>1手戻る</b>いちばん下のボタンで、カードや持ちものを使う前に戻れます。番を終えると戻れません。</li><li><b>言葉の説明</b>点線のついた言葉をタップすると、説明が出ます。手札は、カードをえらんでからタップします。</li><li><b>敵の次の動き</b>敵の上に出ます。攻撃は「守り」で防げます（次の番のはじめに消えます）。敵をタップすると、特ちょうが見られます。</li><li>${TEMPH}</li><li>${CBH}</li><li><b>霜</b>敵の下の目もりがいっぱいになると、こおって1回動けません。</li><li><b>積雪</b>敵が動く前に、その数のダメージ。敵の守りでは防げません。ふつうは2ずつへります。</li><li><b>弱気・ひるみ</b>弱気の敵は、攻撃が25%下がります。ひるみの敵は、受ける攻撃のダメージが1.5倍です。</li><li><b>持ちもの</b>右上の絵をタップして、1回だけ使えます。気力はいりません。</li><li><b>登るほど広がる</b>高く登ると新しいカードが見つかり、登頂すると次の山やきびしい山に行けます。3つの山を登頂すると「縦走」が開きます。</li></ul>${OK}`;
function newGame(o) { UN = []; S = Hy.newRun(o.seed ?? (Math.random() * 2 ** 31) | 0, { unl: o.day ? Hy.LOCKED.length : META.unl, ...o }); META.lastH = S.hero; Save.put(); saveRun(); SoloLog.start(S.day ? 'daily' : S.trek ? 'trek' : 'climb'); scr = 'game'; draw(); }
const ask = (o, f) => (S && S.ph !== 'end' ? confirmDlg('途中の冒険をやめて、ふもとから登りますか？', () => f(o)) : f(o));
const optDlg = () => openDlg(`<h2>設定</h2>${[['mute', '効果音', 1], ['nobgm', 'BGM', 1], ['novib', '振動（対応している端末だけ）', 1]].map(([k, n, inv]) => `<button type="button" class="btn sw" data-sw="${k}"><span>${n}</span><b>${!!META[k] !== !!inv ? 'あり' : 'なし'}</b></button>`).join('')}<label class="spd"><span>演出速度<output>${(META.spd / 10).toFixed(1)}倍</output></span><input type="range" data-spd min="10" max="20" value="${META.spd}"></label>${OK}`);
document.addEventListener('input', e => { if (!e.target.matches('[data-spd]') || !META) return; META.spd = +e.target.value; e.target.closest('.spd').querySelector('output').textContent = (META.spd / 10).toFixed(1) + '倍'; Save.put(); });
const ACT = {
  cont() { scr = 'game'; draw(); }, setup() { pre = { mt: META.lastM ?? 0, hero: META.lastH || 0, lv: 99, trek: 0 }; pre.lv = Math.max(0, META.top[pre.mt] < 0 ? 0 : Math.min(META.top[pre.mt] + 1, META.lastL || 0)); scr = 'setup'; draw(); }, daily() { scr = 'daily'; draw(); }, book() { scr = 'book'; draw(); }, rec() { scr = 'rec'; draw(); },
  start() { ask(null, () => { META.lastM = pre.mt; META.lastL = pre.lv; newGame({ hero: pre.hero, mt: pre.trek ? 0 : pre.mt, lv: pre.lv, trek: pre.trek }); }); }, dstart() { ask(null, () => newGame(dayRun())); }, again() { const o = S; S = null; o.day ? ACT.daily() : ACT.setup(); },
  title() { scr = 'title'; if (S?.ph === 'end') S = null; draw(); }, how() { openDlg(HOW); }, opt: optDlg, hdeck() { listDlg(`${HD.H[pre.hero].n}のデッキ`, HD.H[pre.hero].deck.map(id => ({ id }))); }, deck() { listDlg('デッキ', S.deck); }, pdraw() { listDlg('山札（順番はひみつ）', S.b.draw); }, pdisc() { listDlg('捨て札', S.b.disc); },
  undo, menu() { openDlg(`<h2>${esc(S.trek ? '縦走' : HD.M[S.mt].n)}</h2><p>${esc(HD.H[S.hero].n)}　きびしさ${S.lv}${S.mod ? `　今日の山「${esc(HD.MOD.find(m => m.id === S.mod).n)}」` : ''}</p>${S.mod ? `<p class="mute">${esc(HD.MOD.find(m => m.id === S.mod).tx)}</p>` : ''}<button value="how" class="btn">遊び方</button><button value="opt" class="btn">設定</button><button value="title" class="btn">表紙へ（続きから遊べます）</button>${OK}`, v => { if (v === 'how') setTimeout(() => openDlg(HOW)); else if (v === 'opt') setTimeout(optDlg); else if (v === 'title') ACT.title(); }); },
  tempi() { openDlg(`<ul class="hw"><li>${TEMPH}</li><li><b>${esc(HD.M[S.mt].n)}の気候</b>${esc(HD.M[S.mt].tx)}</li></ul>${OK}`); }, end() { step({ k: 'end' }); }, take() { step({ k: 'card', i: sel }); }, skip() { step({ k: 'skip' }); }, heal() { step({ k: 'heal' }); }, upg() { step({ k: 'up' }); }, cancel() { step({ k: 'cancel' }); }, leave() { step({ k: 'leave' }); }, cutb() { if (S.sh.done) return; S.coin < S.sh.cut ? toast('コインがたりません') : step({ k: 'cutb' }); },
};
const foeInfo = (k, q) => { const d = HD.K[k]; openDlg(`<div class="fi">${Art.foe(k)}<h2>${esc(d.n)}</h2></div>${q ? `<p>次の動き：${q.ice ? 'こおっていて動けない' : `${esc(q.it.n)}<br>${[q.it.a && `${Hy.atkOf(q, S.b.T)}ダメージ${q.it.x > 1 ? `を${q.it.x}回` : ''}`, q.it.b && `守り${q.it.b}`, q.it.s && `攻撃力+${q.it.s}`, q.it.c && `温度${q.it.c > 0 ? '+' : ''}${q.it.c}°`, q.it.j && `山札に「かじかみ」${q.it.j}枚`, q.it.w && `次の番に引く枚数−${q.it.w}`, q.it.f && '霜を消す', q.it.m && '積雪を半分にする'].filter(Boolean).join('、')}`}</p>` : ''}<p>${esc(d.q)}</p><p class="mute">${q ? `霜 ${q.frost}/${q.th}（いっぱいで、こおる）　積雪 ${q.snow}` : `体力 ${d.hp[0]}${d.hp[1] > d.hp[0] ? '〜' + d.hp[1] : ''}　霜${d.th}でこおる`}</p>${OK}`); };
document.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t || t.disabled || !META) return; const d = t.dataset; Fx.wake(); if (busy) return;
  if (d.sw) { META[d.sw] = !META[d.sw]; applyOpt(); Save.put(); return optDlg(); } if (d.a) { Fx.sound('tap'); return ACT[d.a]?.(); } if (t.closest('dialog')) return;
  if (d.go) step({ k: 'go', c: +d.go }); else if (d.pickrel) step({ k: 'rel', r: d.pickrel }); else if (d.opt) step({ k: 'opt', i: +d.opt }); else if (d.pickc) { sel = +d.pickc; Fx.sound('tap'); drawReward(); } else if (d.tab) { tab = d.tab; draw(); } else if (d.fk) foeInfo(d.fk);
  else if (d.mt) { pre.trek = d.mt === 't' ? 1 : 0; if (!pre.trek) pre.mt = +d.mt; pre.lv = Math.min(pre.lv, maxLv()); draw(); } else if (d.hero) { openH(+d.hero) ? ((pre.hero = +d.hero), draw()) : toast(HL[+d.hero]); } else if (d.lv) { pre.lv += +d.lv; draw(); }
  else if (d.bk) openDlg(`<h2>${esc(HD.C[d.bk].n)}</h2><div class="tri">${cardH({ id: d.bk }, 'tabindex="-1"')}${cardH({ id: d.bk, up: 1 }, 'tabindex="-1"')}</div>${Object.keys(HD.KW).filter(k => HD.KW[k] && Hy.text(null, { id: d.bk }).some(x => x[0].includes(k))).map(k => `<p class="mute">${esc(HD.KW[k])}</p>`).join('')}${OK}`);
  else if (d.buy) { const [k, i] = d.buy.split(':'), o = { card: S.sh.cards, rel: S.sh.rel, item: S.sh.items }[k][+i]; if (o.sold) return; if (S.coin < o.p) return toast('コインがたりません'); if (k === 'item' && S.items.length >= Hy.slots(S)) return toast('持ちものがいっぱいです'); const n = k === 'card' ? Hy.card(o).n : k === 'rel' ? HD.R[o.r].n : HD.I[o.i].n; confirmDlg(`「${n}」をコイン${o.p}で買いますか？`, () => step({ k, i: +i })); }
  else if (d.pick) { const c = S.deck.find(c => c.u === +d.pick), w = { up: '強化しますか？', cut: 'すてますか？', swap: 'ちがうカードに変えますか？' }[S.ch]; openDlg(`<h2>${w}</h2><div class="tri">${cardH(c, 'tabindex="-1"')}${S.ch === 'up' ? cardH({ ...c, up: 1 }, 'tabindex="-1"') : ''}</div><button value="ok" class="btn main">はい</button><button value="no" class="btn">いいえ</button>`, v => { if (v === 'ok') step({ k: 'pick', u: c.u }); }); }
  else if (d.item) { const i = HD.I[S.items[+d.item]], b = S.ph === 'battle'; openDlg(`<div class="fi">${ic(S.items[+d.item])}<h2>${esc(i.n)}</h2></div><p>${esc(i.tx)}</p>${b ? '<button value="use" class="btn main">使う</button>' : '<p class="mute">戦いの間に使えます</p>'}${OK}`, v => { if (v === 'use') step({ k: 'item', i: +d.item }); }); }
  else if (d.rel) openDlg(`<div class="fi">${ic(d.rel)}<h2>${esc(HD.R[d.rel].n)}</h2></div><p>${esc(HD.R[d.rel].tx)}</p>${OK}`);
  else if (d.foe && S.ph === 'battle') { const c = sel !== null && S.b.hand.find(c => c.u === sel); if (c && Hy.card(c).g) playSel(+d.foe); else if (c) { sel = null; hand(); hint(); } else foeInfo(S.b.es[+d.foe].k, S.b.es[+d.foe]); }
});
addEventListener('resize', () => { if (S?.ph === 'battle' && scr === 'game' && !busy) hand(); });
document.addEventListener('contextmenu', e => { if (e.target.closest('#app')) e.preventDefault(); });
keepFresh(() => scr === 'title' && !busy);
authCheck();
