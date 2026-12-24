/* 氷点 — app.js：画面と操作。ルールは engine.js（Hy）、絵は art.js（Art）、光や破片は fx.js（Fx）
 * 途中の冒険と記録は、この端末だけに保存する（人ごとに分ける） */
let G = null, toastT;
const view = 'game'; // 00-auth.js が見る名前（調整中になっても、遊んでいる間は止めない）
function backupOffer() {}
function toast(m) {
  let t = $('.toast'); if (!t) { t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.append(t); }
  t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 2200);
}
const $$ = s => [...document.querySelectorAll(s)], app = $('#app'), ic = Art.ic;
const wait = ms => new Promise(r => setTimeout(r, ms));
const slow = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0.35 : 1;
let S = null, META = null, scr = 'title', busy = false, sel = null, lastBg = '';
const KEY = k => k + ':' + String(SB.session?.uid || '').slice(0, 36);
const okMeta = m => (m && typeof m === 'object' ? m : {}), num = (v, a, b) => Math.max(a, Math.min(b, Math.floor(+v) || 0));
function loadMeta() { const m = okMeta(store.get(KEY('meta'), null)); META = { unl: num(m.unl, 0, Hy.LOCKED.length), run: num(m.run, 0, 1e6), win: num(m.win, 0, 1e6), best: num(m.best, 0, 10), mute: !!m.mute, seen: !!m.seen }; }
const saveMeta = () => store.set(KEY('meta'), META), saveRun = () => store.set(KEY('run'), S && S.ph !== 'end' ? S : null);
const ALT = l => (l < 0 ? 800 : 1000 + l * 240), nowL = () => (S && S.at ? S.at[0] : -1); // 標高（m）

function startApp() { loadMeta(); const s = store.get(KEY('run'), null); S = Hy.okRun(s) ? s : null; Fx.mute = META.mute; scr = 'title'; draw(); }

/* ---------- 部品 ---------- */
const dtx = d => (d ? `<span class="d num ${d < 0 ? 'c' : 'h'}">${d > 0 ? '+' : '−'}${Math.abs(d)}°</span>` : '');
function cardIn(c, s) {
  const d = Hy.card(c), t = Hy.text(s, c).map(([x, up]) => (up ? `<em>${esc(x)}</em>` : esc(x))).join('<br>'), z = d.r === 9;
  return `<span class="pic">${Art.pic(c.id, d.t)}</span>${z ? '' : `<span class="cost num">${d.c}</span>`}${dtx(d.d)}<span class="nm">${esc(d.n)}</span><span class="tx">${t}</span>${z ? '' : `<span class="ty">${Hy.TYPE[d.t]}</span>`}`;
}
const cardH = (c, attr = '', cls = '') => { const d = Hy.card(c); return `<button type="button" class="card t${d.t}${c.up ? ' up' : ''} ${cls}" ${attr}>${cardIn(c, null)}</button>`; };
const bar = () => `<div class="bar"><span class="alt num">${ALT(nowL()).toLocaleString()}<small>m</small></span><div class="rels">${S.rel.map(r => `<button type="button" data-rel="${r}" aria-label="${esc(Hy.R[r].n)}">${ic(r)}</button>`).join('')}</div>${S.ph === 'battle' ? '' : `<span class="num" style="font-size:20px">体力 ${S.hp}/${S.mx}</span>`}<button type="button" class="ib" data-a="deck" aria-label="デッキを見る">${ic('deck')}<span class="num" style="font-size:18px">${S.deck.length}</span></button><button type="button" class="ib" data-a="menu" aria-label="メニュー">${ic('menu')}</button></div>`;
function backdrop() {
  const h = S && scr !== 'title' ? Math.min(1, (nowL() + 1) / 10) : 0.8, k = h > 0.7 ? 2 : h < 0.45 ? 0 : 1, id = k + ':' + h.toFixed(1); if (id !== lastBg) { lastBg = id; $('#bg').innerHTML = Art.scene(h); }
  const T = S?.b ? S.b.T : 0; heatBg(T);
}
function heatBg(T) { const r = document.documentElement.style; r.setProperty('--cold', Math.max(0, -T / 10)); r.setProperty('--heat', Math.max(0, T / 5)); Fx.cold(T); }

/* ---------- 画面 ---------- */
function draw() {
  backdrop(); sel = null; Fx.snow(scr === 'title' ? 1 : 0.7);
  if (scr === 'title' || !S) return drawTitle();
  ({ map: drawMap, battle: drawBattle, reward: drawReward, rest: drawRest, event: drawEvent, choose: drawChoose, end: drawEnd })[S.ph]();
}
function drawTitle() {
  app.innerHTML = `<div class="title"><h1>氷点</h1><p class="sub">凍った山を、カードで登る。${CFG.env !== 'prod' ? ' <span class="envtag">開発用</span>' : ''}</p>
<div class="menu">${META.run ? `<div class="rec"><span>最高到達<b class="num">${META.best ? ALT(META.best - 1).toLocaleString() : 800}m</b></span><span>登頂<b class="num">${META.win}</b></span><span>挑戦<b class="num">${META.run}</b></span></div>` : ''}
${S ? '<button type="button" class="btn main" data-a="cont">続きから登る</button><button type="button" class="btn" data-a="new">はじめから登る</button>' : '<button type="button" class="btn main" data-a="new">登りはじめる</button>'}
<div class="two"><button type="button" class="btn" data-a="how">遊び方</button><button type="button" class="btn" data-a="book">カード一覧</button></div>
<div class="foot"><a href="${esc(CFG.home)}">ホームに戻る</a><span id="who"></span><button type="button" data-a="mute">音：${META.mute ? 'なし' : 'あり'}</button></div></div></div>`;
}
const NK = { fight: '戦い', elite: '強敵', rest: '休けい', event: 'できごと', relic: '道具', boss: '山の主' };
function drawMap() {
  const can = Hy.nexts(S), L = nowL(), n = Hy.LAYERS, X = c => 26 + c * 27, Y = l => 88 - (l / n) * 80; let ln = '', nd = '';
  S.map.forEach((row, l) => row.forEach((o, c) => {
    if (!o) return; const at = S.at && S.at[0] === l && S.at[1] === c, ok = l === L + 1 && can.includes(c), past = S.way?.[l] === c;
    (l === n - 1 ? [1] : o.to).forEach(d => { const done = S.way?.[l] === c && (S.way?.[l + 1] === d || (l === n - 1 && L >= n)); ln += `<line x1="${X(c)}" y1="${Y(l)}" x2="${X(d)}" y2="${Y(l + 1)}" class="${done ? 'done' : at ? 'can' : ''}"/>`; });
    nd += `<button type="button" class="node k-${o.k}${ok ? ' can' : ''}${past ? ' past' : l <= L ? ' off' : ''}" style="left:${X(c)}%;top:${Y(l)}%" ${ok ? `data-go="${c}"` : 'disabled'} aria-label="${NK[o.k]}">${ic(o.k)}</button>`;
  }));
  const bs = can.includes(9); nd += `<button type="button" class="node k-boss${bs ? ' can' : ''}" style="left:${X(1)}%;top:${Y(n)}%" ${bs ? 'data-go="9"' : 'disabled'} aria-label="山の主">${ic('boss')}</button>`;
  app.innerHTML = `${bar()}<div class="map"><svg class="path" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${ln}</svg>${[...Array(n + 1).keys()].map(l => `<span class="mapalt num" style="top:${Y(l)}%">${ALT(l).toLocaleString()}</span>`).join('')}${nd}<div class="legend">${['fight', 'elite', 'rest', 'event', 'relic'].map(k => `<span>${ic(k)}${NK[k]}</span>`).join('')}</div></div>`;
}
function drawReward() {
  const w = S.rw, rel = w.rel.length;
  app.innerHTML = `${bar()}<div class="pane"><h2>${rel ? '道具を見つけた' : 'カードを1枚えらぶ'}</h2>${rel ? `<div class="opts">${w.rel.map(r => `<button type="button" class="opt" data-pickrel="${r}">${ic(r)}<b>${esc(Hy.R[r].n)}</b><span>${esc(Hy.R[r].tx)}</span></button>`).join('')}</div>` : `<div class="tri">${w.cards.map((c, i) => cardH(c, `data-pickc="${i}"`, sel === i ? 'on' : '')).join('')}</div>${sel === null ? '<p>カードをタップしてえらぶ</p>' : '<button type="button" class="btn main" data-a="take">このカードを入れる</button>'}`}<button type="button" class="btn" data-a="skip">もらわない</button></div>`;
}
function drawRest() {
  app.innerHTML = `${bar()}<div class="pane"><h2>休けい</h2><p>岩かげで、火をおこした。</p><div class="opts"><button type="button" class="opt" data-a="heal">${ic('rest')}<b>体を休める</b><span>体力が${Math.min(S.mx - S.hp, Math.round(S.mx * 0.3))}回復（いま ${S.hp}/${S.mx}）</span></button><button type="button" class="opt" data-a="upg" ${S.deck.some(c => !c.up) ? '' : 'disabled'}>${ic('str')}<b>道具の手入れ</b><span>カードを1枚強化する</span></button></div></div>`;
}
function drawEvent() { const e = Hy.EV[S.ev]; app.innerHTML = `${bar()}<div class="pane"><h2>${esc(e.n)}</h2><p>${esc(e.tx)}</p><div class="opts">${e.op.map((o, i) => `<button type="button" class="opt nt" data-opt="${i}"><b>${esc(o.n)}</b><span>${esc(o.tx)}</span></button>`).join('')}</div></div>`; }
const byType = L => L.slice().sort((a, b) => 'iswfz'.indexOf(Hy.C[a.id].t) - 'iswfz'.indexOf(Hy.C[b.id].t) || Hy.C[a.id].c - Hy.C[b.id].c || (a.id < b.id ? -1 : 1));
function drawChoose() {
  const t = { up: '強化するカード', cut: 'すてるカード', swap: '変えるカード' }[S.ch];
  app.innerHTML = `${bar()}<div class="pane top"><h2>${t}</h2><div class="grid">${byType(S.deck.filter(c => Hy.chOK(S, c))).map(c => cardH(c, `data-pick="${c.u}"`)).join('')}</div><button type="button" class="btn" data-a="cancel">やめる</button></div>`;
}
function drawEnd() {
  const w = S.res === 'win', by = (S.by || []).map(k => Hy.K[k].n);
  app.innerHTML = `<div class="pane"><h2>${w ? '登頂した' : 'ここまで'}</h2><div class="endn num">${ALT(nowL()).toLocaleString()}<small>m</small></div><p>${w ? '夜が明けて、山は静かになった。' : `${esc(by.length > 1 ? by[0] + 'たち' : by[0] || '寒さ')}に行く手をはばまれた。`}</p><div class="stats"><span>たおした敵<b class="num">${S.st.kill}</b></span><span>こおらせた<b class="num">${S.st.froze}</b></span><span>あたえたダメージ<b class="num">${S.st.dmg}</b></span></div>${S.got?.length ? `<p>次から、新しいカードが見つかるようになった</p><div class="tri">${S.got.map(id => cardH({ id })).join('')}</div>` : ''}<button type="button" class="btn main" data-a="new2">もう一度登る</button><button type="button" class="btn" data-a="title">表紙へ</button></div>`;
}
/* 冒険が終わった時に1回だけ：記録と、新しいカード */
function finish() {
  const l = S.at[0], n = S.res === 'win' ? 3 : l >= Hy.LAYERS ? 2 : l >= 3 ? 1 : 0, a = META.unl; META.run++; if (S.res === 'win') META.win++; META.best = Math.max(META.best, l + 1); META.unl = Math.min(Hy.LOCKED.length, a + n); S.got = Hy.LOCKED.slice(a, META.unl); saveMeta(); saveRun();
}

/* ---------- 戦いの画面 ---------- */
let V = null; // 画面に出ている数（演出の間は、起きた順にここを変えていく）
const snapV = () => { const B = S.b; return { hp: S.hp, blk: B.blk, T: B.T, en: B.en, es: B.es.map(e => ({ ...e })) }; };
const zoneT = T => { const z = Hy.zone(T), c = z === 2 ? Math.max(0, 2 - (S.rel.includes('coat') ? 2 : 0)) : z === 3 ? 5 - (S.rel.includes('coat') ? 2 : 0) : 0; return z === -1 ? '<span class="bad">あたたかい：火のダメージ+3</span>' : z <= 0 ? '' : `<span>氷+${[0, 2, 4, 6][z]}</span><span>積雪がへらない</span>${c ? `<span class="bad">番の終わりに${c}ダメージ</span>` : ''}`; };
function drawBattle() {
  V = snapV(); const B = S.b;
  app.innerHTML = `${bar()}<button type="button" class="temp" data-a="tempi" aria-label="温度の説明"><span class="deg num"></span><span class="tube"><i></i>${[5, 3, 0, -4, -7, -10].map(t => `<u class="${t === 5 ? '' : 'big'}" style="bottom:${((t + 10) / 15) * 100}%"></u>${t === 5 ? '' : `<em style="top:${100 - ((t + 10) / 15) * 100}%">${t}</em>`}`).join('')}</span></button>
<div class="foes">${B.es.map((e, i) => `<button type="button" class="foe${e.k === 'nushi' ? ' boss' : ''}" data-foe="${i}" aria-label="${esc(Hy.K[e.k].n)}"><span class="int"></span><span class="body">${Art.foe(e.k)}</span><span class="hp num"><i class="lag"></i><i></i><b></b></span><span class="sts"></span></button>`).join('')}</div>
<div class="zone"></div><div class="me"><span class="en num"></span><div><div class="ln"></div><span class="hp num"><i class="lag"></i><i></i><b></b></span></div><button type="button" class="btn endb" data-a="end">番を<br>終える</button></div>
<div class="hand"></div><div class="piles"><button type="button" data-a="pdraw">山札 <span class="num" id="nd"></span></button><button type="button" data-a="pdisc">捨て札 <span class="num" id="ns"></span></button></div>`;
  V.es.forEach((e, i) => { if (e.hp <= 0) foeEl(i).classList.add('gone'); }); syncAll(); hand(true); hint();
}
const foeEl = i => $(`.foe[data-foe="${i}"]`);
function setBar(el, hp, mx, blk, pv) { if (!el) return; const f = Math.max(0, hp / mx); el.querySelectorAll('i').forEach(i => (i.style.transform = `scaleX(${f})`)); el.querySelector('b').textContent = pv !== undefined ? `${hp} → ${pv}` : `${hp}/${mx}`; }
function syncFoe(i, pv) {
  const e = V.es[i], el = foeEl(i); if (!el) return; const a = e.it, w = Hy.atkOf(e), I = el.querySelector('.int');
  I.innerHTML = e.hp <= 0 || !a ? '' : e.ice ? '<span class="z">こおって動けない</span>' : `${a.a ? `<span class="a num">${ic('atk')}${w}${a.x > 1 ? `×${a.x}` : ''}</span>` : ''}${a.b ? `<span class="o num">${ic('blk')}${a.b}</span>` : ''}${a.s ? `<span class="o num">${ic('str')}${a.s}</span>` : ''}${a.c ? `<span class="o num">${ic('cold')}${a.c}°</span>` : ''}${a.j ? `<span class="o num">${ic('junk')}${a.j}</span>` : ''}`;
  setBar(el.querySelector('.hp'), e.hp, e.mx, e.blk, pv); el.classList.toggle('iced', !!e.ice); el.classList.toggle('ph2', !!e.ph2);
  el.querySelector('.sts').innerHTML = `${e.blk ? `<span>${ic('blk')}<b class="num">${e.blk}</b></span>` : ''}${e.ice ? '' : `<span class="fr" title="霜">${Array.from({ length: e.th }, (_, k) => `<i class="${k < e.frost ? 'on' : ''}"></i>`).join('')}</span>`}${e.snow ? `<span>${ic('snow')}<b class="num">${e.snow}</b></span>` : ''}${e.str ? `<span>${ic('str')}<b class="num">${e.str}</b></span>` : ''}${e.weak ? `<span>${ic('weak')}<b class="num">${e.weak}</b></span>` : ''}`;
}
function syncMe() {
  const inc = V.es.reduce((a, e) => a + (e.hp > 0 && !e.ice && e.it?.a ? Hy.atkOf(e) * (e.it.x || 1) : 0), 0), net = Math.max(0, inc - V.blk) + (S.b ? Hy.coldDmg({ ...S, b: { T: V.T } }) : 0);
  setBar($('.me .hp'), V.hp, S.mx); $('.me .ln').innerHTML = `<span class="g">${ic('blk')}<b class="num">${V.blk}</b></span>${V.later ? '' : ''}<span class="in${net ? '' : ' ok'}">${net ? `このままだと −${net}` : inc ? 'ぜんぶ防げる' : ''}</span>`;
  const n = $('.me .en'); n.textContent = V.en; n.classList.toggle('no', !V.en);
}
function syncTemp() {
  const T = V.T, t = $('.temp'); if (!t) return; t.querySelector('.deg').innerHTML = `${T < 0 ? '−' : ''}${Math.abs(T)}<small>°</small>`; const i = t.querySelector('.tube i'); i.style.height = ((T + 10) / 15) * 100 + '%';
  i.style.setProperty('--c1', T >= 3 ? '#ffd9a0' : T < -3 ? '#fff' : '#bfe6f8'); i.style.setProperty('--c2', T >= 3 ? '#ff7a1f' : T < -3 ? '#8cc8e6' : '#5f93b3'); $('.zone').innerHTML = zoneT(T); heatBg(T);
}
function syncAll() { V.es.forEach((_, i) => syncFoe(i)); syncMe(); syncTemp(); piles(); }
function piles() { if (!S.b) return; $('#nd').textContent = S.b.draw.length; $('#ns').textContent = S.b.disc.length; }
/* 手札：1枚ずつの部品を使い回して、動きをつなげる */
function hand(first) {
  const box = $('.hand'); if (!box || !S.b) return; const H = S.b.hand, n = H.length, W = app.clientWidth, low = innerHeight <= 720, s = low ? 0.78 : 0.93, cw = 150 * s, gap = n > 1 ? Math.min(cw * 0.94, (W - cw - 14) / (n - 1)) : 0;
  box.querySelectorAll('.card').forEach(el => { if (!H.some(c => c.u === +el.dataset.u) && !el.classList.contains('out')) { el.classList.add('out'); el.classList.remove('sel'); setTimeout(() => el.remove(), 280); } });
  H.forEach((c, i) => {
    let el = box.querySelector(`.card[data-u="${c.u}"]:not(.out)`); const d = Hy.card(c), nu = !el;
    if (nu) { el = document.createElement('button'); el.type = 'button'; el.dataset.u = c.u; el.className = `card t${d.t}${c.up ? ' up' : ''}`; el.style.cssText = `--x:${-W / 2 + 40}px;--y:60px;--s:.4;opacity:0`; box.append(el); }
    const h = cardIn(c, S).replace(/g\d+"/g, '"'); if (el._h !== h) { el._h = h; el.innerHTML = cardIn(c, S); }
    el.classList.toggle('no', !Hy.canPlay(S, c)); el.classList.toggle('sel', sel === c.u); el.style.zIndex = i + 1;
    const off = i - (n - 1) / 2, on = sel === c.u, put = () => { let x = off * gap; if (on) x = Math.max(-W / 2 + 92, Math.min(W / 2 - 92, x)); el.style.cssText = `z-index:${i + 1};--x:${x.toFixed(1)}px;--y:${on ? -4 : (Math.abs(off) * Math.abs(off) * 1.6).toFixed(1)}px;--rot:${on ? 0 : (off * 1.7).toFixed(2)}deg;--s:${on ? (low ? 1 : 1.16) : s}`; };
    if (nu) { void el.offsetWidth; setTimeout(put, first ? i * 55 * slow : i * 30 * slow); } else put();
  });
  aim(); const can = H.some(c => Hy.canPlay(S, c)); $('.endb')?.classList.toggle('hl', !can);
}
/* えらんだカードを使うとどうなるかを、敵の体力のところに出す */
function aim() {
  const c = sel !== null && S.b?.hand.find(c => c.u === sel), d = c && Hy.card(c), ok = c && Hy.canPlay(S, c);
  V.es.forEach((e, i) => { const el = foeEl(i); if (!el || e.hp <= 0) return; let pv; if (ok) { const T = Hy.clone(S); T.b.es = S.b.es.map(e => ({ ...e })); const t = T.b.es; Hy.act(T, { k: 'play', u: c.u, i: d.g ? i : -1 }); if (t[i].hp !== e.hp) pv = t[i].hp; } el.classList.toggle('aim', !!(ok && d.g)); syncFoe(i, pv); });
}
function hint() {
  $('.hint')?.remove(); if (META.seen || !S.b || busy) return; const c = sel !== null && S.b.hand.find(c => c.u === sel), t = S.b.turn;
  const m = c ? (Hy.card(c).g ? '敵をタップすると使えます' : 'もう一度タップすると使えます') : t === 1 ? (S.b.en === 3 ? 'カードをタップしてみましょう' : S.b.en ? '敵の上の数字が、次の攻撃。守りで防げます' : '気力がなくなったら「番を終える」') : t === 2 ? '左が温度。-4°より寒いと、氷のカードが強くなります' : t === 3 ? '-7°より寒いと自分もダメージ。火で温めましょう' : ''; if (!m) return;
  const h = document.createElement('div'); h.className = 'hint'; h.textContent = m; app.append(h);
}
const mid = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
function fly(x, y, t, cls = '') { const f = document.createElement('div'); f.className = 'fl ' + cls; f.textContent = t; f.style.left = x + 'px'; f.style.top = y + 'px'; document.body.append(f); setTimeout(() => f.remove(), 880); }
const kick = (el, c) => { if (!el) return; el.classList.remove(c); void el.offsetWidth; el.classList.add(c); setTimeout(() => el.classList.remove(c), 420); };
/* 起きたことを順番に見せる */
async function show(E) {
  let typ = 'i', jx = 0;
  for (const e of E) {
    const el = e.i >= 0 && e.t !== 'play' ? foeEl(e.i) : null, v = el && V.es[e.i], p = el ? mid(el.querySelector('.body')) : null, me = $('.me .hp'), mp = me ? mid(me) : [innerWidth / 2, innerHeight - 300]; let w = 0;
    if (e.t === 'play') { typ = Hy.C[e.id].t; V.en = S.b ? S.b.en : V.en; const c = $(`.hand .card[data-u="${e.u}"]`); if (c) { const q = mid(c); Fx.trail(typ, q); c.classList.add('out'); setTimeout(() => c.remove(), 260); } Fx.sound(typ); syncMe(); w = 90; }
    else if (e.t === 'hit') { v.hp = Math.max(0, v.hp - e.n); syncFoe(e.i); kick(el, 'shake'); jx = (jx + 1) % 3; fly(p[0] + (jx - 1) * 24, p[1] - 10, e.n, e.snow ? 'bl' : ''); Fx.burst(e.snow ? 's' : typ, p, Math.min(26, 8 + e.n)); Fx.sound('hit'); w = 150; }
    else if (e.t === 'guard') { v.blk = Math.max(0, v.blk - e.n); syncFoe(e.i); fly(p[0], p[1] + 30, '防がれた ' + e.n, 's bl'); w = 60; }
    else if (e.t === 'die') { el.classList.add('dead'); Fx.shatter(p, 44); Fx.sound('break'); setTimeout(() => el.classList.add('gone'), 420); w = 260; }
    else if (e.t === 'frost') { if (S.b) v.frost = Math.min(v.th, v.frost + e.n); syncFoe(e.i); Fx.burst('i', p, 8); w = 90; }
    else if (e.t === 'freeze') { v.ice = 1; v.frost = 0; syncFoe(e.i); fly(p[0], p[1] - 20, 'こおった！', 's bl'); Fx.shatter(p, 22); Fx.sound('freeze'); w = 380; }
    else if (e.t === 'thaw') { v.ice = 0; if (S.b) v.th = S.b.es[e.i].th; syncFoe(e.i); Fx.shatter(p, 26); Fx.sound('break'); w = 300; }
    else if (e.t === 'snow') { v.snow += e.n; syncFoe(e.i); fly(p[0], p[1] - 40, '積雪 +' + e.n, 's bl'); Fx.burst('s', p, 14); w = 100; }
    else if (e.t === 'weak') { v.weak += e.n; syncFoe(e.i); fly(p[0], p[1], '攻撃ダウン', 's'); w = 120; }
    else if (e.t === 'blk') { V.blk += e.n; syncMe(); fly(mp[0], mp[1] - 26, '守り +' + e.n, 's bl'); w = 110; }
    else if (e.t === 'heal') { V.hp += e.n; syncMe(); if (e.n) fly(mp[0], mp[1] - 26, '+' + e.n, 'gr'); w = 160; }
    else if (e.t === 'en') { V.en = S.b ? S.b.en : V.en; syncMe(); }
    else if (e.t === 'temp') { V.T = e.to; syncTemp(); syncMe(); if (Hy.zone(e.to) >= 2 && Hy.zone(e.from) < 2) Fx.sound('freeze'); w = 60; }
    else if (e.t === 'draw') { if (!E.some(x => x.t === 'turn')) hand(); }
    else if (e.t === 'end') { hand(); w = 180; }
    else if (e.t === 'act') { fly(p[0], p[1] - 70, V.es[e.i].it.n, 's'); if (e.a) { kick(el, 'lunge'); w = 200; } else w = 260; }
    else if (e.t === 'phit') { V.hp = Math.max(0, V.hp - e.n); syncMe(); kick(document.body, 'phit'); fly(mp[0], mp[1] - 34, '−' + e.n, 'me'); Fx.sound(e.cold ? 'freeze' : 'hurt'); if (e.cold) fly(mp[0], mp[1] - 74, '寒さ', 's bl'); w = 230; }
    else if (e.t === 'pguard') { V.blk = Math.max(0, V.blk - e.n); syncMe(); fly(mp[0], mp[1] - 34, '防いだ ' + e.n, 's bl'); Fx.sound('guard'); w = 130; }
    else if (e.t === 'eblk') { v.blk += e.n; syncFoe(e.i); w = 140; } else if (e.t === 'str') { v.str += e.n; syncFoe(e.i); w = 140; }
    else if (e.t === 'junk') { fly(innerWidth / 2, innerHeight * 0.6, `山札に「かじかみ」が${e.n}枚`, 's me'); w = 320; }
    else if (e.t === 'phase') { v.ph2 = 1; syncFoe(e.i); fly(p[0], p[1] - 20, '主が本気になった', 's me'); Fx.shatter(p, 60); Fx.sound('break'); w = 700; }
    else if (e.t === 'turn') { V = snapV(); syncAll(); hand(true); w = 200; }
    else if (e.t === 'win') { Fx.sound('win'); w = 620; } else if (e.t === 'lose') w = 700;
    if (w) await wait(w * slow);
  }
}
/* 手を進める：ルール → 保存 → 演出 → 画面 */
async function step(a) {
  if (busy) return; const was = S.ph, E = Hy.act(S, a); if (!E) return; busy = true; sel = null;
  if (a.k === 'go') (S.way = S.way || [])[S.at[0]] = a.c === 9 ? 1 : a.c; if (S.ph === 'end') finish(); saveRun(); $('.hint')?.remove();
  try { if (was === 'battle') await show(E); } finally { busy = false; }
  if (was !== 'battle' || S.ph !== 'battle') { if (was === 'battle' && S.ph === 'reward' && !META.seen) { META.seen = true; saveMeta(); } draw(); if (E.some(e => e.t === 'swap')) toast(`${Hy.card({ id: E.find(e => e.t === 'swap').id, up: 1 }).n} に変わった`); } else { V = snapV(); syncAll(); hand(); hint(); }
}
const playSel = i => { const c = S.b.hand.find(c => c.u === sel); if (!c) return; const d = Hy.card(c); if (!Hy.canPlay(S, c)) { toast(d.r === 9 ? 'このカードは使えません' : '気力がたりません'); return; } if (d.g && !(V.es[i]?.hp > 0)) return; step({ k: 'play', u: c.u, i: d.g ? i : -1 }); };
const only = () => { const L = V.es.map((e, i) => (e.hp > 0 ? i : -1)).filter(i => i >= 0); return L.length === 1 ? L[0] : -1; };

/* ---------- 操作 ---------- */
let drag = null;
app.addEventListener('pointerdown', e => {
  const c = e.target.closest('.hand .card:not(.out)'); if (!c || busy || S?.ph !== 'battle') return; const u = +c.dataset.u; drag = { u, el: c, x: e.clientX, y: e.clientY, was: sel === u, mv: false }; if (sel !== u) { sel = u; hand(); hint(); }
  try { c.setPointerCapture(e.pointerId); } catch (x) {}
});
app.addEventListener('pointermove', e => {
  if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.mv && Math.hypot(dx, dy) < 12) return; drag.mv = true; drag.el.classList.add('drag');
  const W = app.clientWidth, r = app.getBoundingClientRect(); drag.el.style.setProperty('--x', e.clientX - r.left - W / 2 + 'px'); drag.el.style.setProperty('--y', Math.min(20, dy - 4) + 'px'); drag.el.style.setProperty('--s', '.8'); drag.at = near(e); $$('.foe').forEach((f, i) => f.classList.toggle('over', i === drag.at));
});
const near = e => { const y0 = $('.me').getBoundingClientRect().top; if (e.clientY > y0) return -2; const c = S.b.hand.find(c => c.u === drag.u); if (!c || !Hy.card(c).g) return -1; let b = -1, m = 1e9; V.es.forEach((q, i) => { if (q.hp > 0) { const d = Math.abs(mid(foeEl(i))[0] - e.clientX); if (d < m) { m = d; b = i; } } }); return b; };
const drop = e => {
  if (!drag) return; const d = drag; drag = null; d.el.classList.remove('drag'); $$('.foe').forEach(f => f.classList.remove('over')); if (busy || S?.ph !== 'battle') return;
  if (d.mv) { const at = e.type === 'pointercancel' ? -2 : d.at; if (at > -2) { const c = S.b.hand.find(c => c.u === d.u); if (c && Hy.canPlay(S, c)) return playSel(at); playSel(at); } sel = null; hand(); hint(); return; }
  if (d.was) { const c = S.b.hand.find(c => c.u === d.u); if (c && Hy.card(c).g && only() < 0) { sel = null; hand(); hint(); } else playSel(only()); }
};
app.addEventListener('pointerup', drop); app.addEventListener('pointercancel', drop);
document.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { const c = document.activeElement?.closest?.('.hand .card'); if (c && !busy) { e.preventDefault(); const u = +c.dataset.u; if (sel === u) playSel(only()); else { sel = u; hand(); hint(); } } } });
const listDlg = (t, L) => openDlg(`<h2>${esc(t)}（${L.length}枚）</h2><div class="grid">${byType(L).map(c => cardH(c, 'tabindex="-1"')).join('') || '<p>ありません</p>'}</div><button value="ok" class="btn">とじる</button>`);
const HOW = `<h2>遊び方</h2><ul class="hw"><li><b>山を登る</b>道をえらんで上へ進み、頂上の「山の主」をたおせば登頂です。戦いに勝つとカードを1枚もらえます。</li><li><b>カードを使う</b>左上の数字が<b style="display:inline">気力</b>。毎番3つ使えます。タップでえらんで敵をタップ（または敵へドラッグ）。残った手札は番の終わりに捨てます。</li><li><b>敵の次の動き</b>敵の上に出ています。${''}攻撃は「守り」で防げます。守りは次の番のはじめに消えます。</li><li><b>温度</b>カードの「°」の数字だけ変わり、毎番1度ずつ0°にもどります。<br><span class="c">-4°から</span>：氷のカード+2、積雪がへらない<br><span class="c">-7°から</span>：氷のカード+4、番の終わりに2ダメージ<br><span class="c">-10°</span>：氷のカード+6、番の終わりに5ダメージ<br><span class="f">3°から</span>：火のダメージ+3</li><li><b>霜</b>敵の下の目もりがいっぱいになると、こおって1回動けません。</li><li><b>積雪</b>敵が動く前に、その数のダメージ。守りでは防げません。-4°より暖かいと、2ずつへります。</li><li><b>負けたら</b>ふもとからやり直し。でも、高く登るほど新しいカードが見つかるようになります。</li></ul><button value="ok" class="btn">とじる</button>`;
function newGame() { S = Hy.newRun((Math.random() * 2 ** 31) | 0, META.unl); saveRun(); scr = 'game'; draw(); }
const ACT = {
  cont() { scr = 'game'; draw(); }, new() { S ? confirmDlg('いまの冒険をやめて、ふもとから登りますか？', newGame) : newGame(); }, new2: newGame, title() { scr = 'title'; if (S?.ph === 'end') S = null; draw(); if (ME) renderWho(); },
  how() { openDlg(HOW); }, mute() { META.mute = Fx.mute = !META.mute; saveMeta(); draw(); if (ME) renderWho(); },
  book() { const n = Hy.LOCKED.length - META.unl; openDlg(`<h2>カード一覧</h2>${n ? `<p class="mute">あと${n}枚は、高く登ると見つかるようになります。</p>` : ''}<div class="grid">${byType([...new Set([...Hy.START, ...Hy.POOL])].map(id => ({ id }))).map(c => (Hy.LOCKED.indexOf(c.id) >= META.unl ? '<div class="card tz lock">まだ見つけて<br>いない</div>' : cardH(c, 'tabindex="-1"'))).join('')}</div><button value="ok" class="btn">とじる</button>`); },
  deck() { listDlg('デッキ', S.deck); }, pdraw() { listDlg('山札（順番はひみつ）', S.b.draw); }, pdisc() { listDlg('捨て札', S.b.disc); },
  menu() { openDlg(`<h2>メニュー</h2><button value="how" class="btn">遊び方</button><button value="mute" class="btn">音：${META.mute ? 'なし' : 'あり'}</button><button value="title" class="btn">表紙へ（続きから遊べます）</button><button value="ok" class="btn">とじる</button>`, v => { if (v === 'how') setTimeout(() => openDlg(HOW)); else if (v === 'title') ACT.title(); else if (v === 'mute') { META.mute = Fx.mute = !META.mute; saveMeta(); toast(META.mute ? '音を消しました' : '音が出ます'); } }); },
  tempi() { openDlg(`<h2>温度</h2>${HOW.match(/<li><b>温度<\/b>.*?<\/li>/)[0].replace('<li>', '<ul class="hw"><li>')}</ul><button value="ok" class="btn">とじる</button>`); },
  end() { step({ k: 'end' }); }, take() { step({ k: 'card', i: sel }); }, skip() { step({ k: 'skip' }); }, heal() { step({ k: 'heal' }); }, upg() { step({ k: 'up' }); }, cancel() { step({ k: 'cancel' }); },
};
document.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t || t.disabled || busy || !META) return; const d = t.dataset; Fx.wake();
  if (d.a) return ACT[d.a]?.(); if (t.closest('dialog')) return;
  if (d.go) step({ k: 'go', c: +d.go }); else if (d.pickrel) step({ k: 'rel', r: d.pickrel }); else if (d.opt) step({ k: 'opt', i: +d.opt }); else if (d.pick) { const c = S.deck.find(c => c.u === +d.pick), w = { up: '強化しますか？', cut: 'すてますか？', swap: 'ちがうカードに変えますか？' }[S.ch]; openDlg(`<h2>${w}</h2><div class="tri">${cardH(c, 'tabindex="-1"')}${S.ch === 'up' ? cardH({ ...c, up: 1 }, 'tabindex="-1"') : ''}</div><button value="ok" class="btn main">はい</button><button value="no" class="btn">いいえ</button>`, v => { if (v === 'ok') step({ k: 'pick', u: c.u }); }); }
  else if (d.pickc) { sel = +d.pickc; drawReward(); } else if (d.rel) openDlg(`<h2>${esc(Hy.R[d.rel].n)}</h2><p>${esc(Hy.R[d.rel].tx)}</p><button value="ok" class="btn">とじる</button>`);
  else if (d.foe && S.ph === 'battle') { if (sel !== null && Hy.card(S.b.hand.find(c => c.u === sel)).g) playSel(+d.foe); else { const q = S.b.es[+d.foe], a = q.it, w = Hy.atkOf(q); openDlg(`<h2>${esc(Hy.K[q.k].n)}</h2><p>次の動き：${q.ice ? 'こおっていて動けない' : `${esc(a.n)}<br>${[a.a && `${w}ダメージ${a.x > 1 ? `を${a.x}回` : ''}`, a.b && `守り${a.b}`, a.s && `攻撃力+${a.s}`, a.c && `温度${a.c}°`, a.j && `山札に「かじかみ」${a.j}枚`].filter(Boolean).join('、')}`}</p><p class="mute">霜 ${q.frost}/${q.th}（いっぱいで、こおる）　積雪 ${q.snow}</p><button value="ok" class="btn">とじる</button>`); } }
});
addEventListener('resize', () => { if (S?.ph === 'battle' && scr === 'game' && !busy) hand(); });
document.addEventListener('contextmenu', e => { if (e.target.closest('#app')) e.preventDefault(); });
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
authCheck();
