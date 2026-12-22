/* 対戦の準備と対戦画面 */
VIEWS.play = () => {
  if (!allDecks().length || !LIST.length) return '<h1>ほろるーむ</h1><p style="margin-top:16px">カードがまだ届いていません。通信できるところで開き直してください。</p>';
  const opt = sel => allDecks().map(d => `<option value="${esc(d.id)}" ${d.id === sel ? 'selected' : ''}>${esc(d.n)}${deckErr(d).length ? '（調整が必要）' : ''}</option>`).join('');
  const s = (id, o) => `<select id="${id}" data-u="${id}">${o.map(([v, t]) => `<option value="${v}" ${UI[id] === v ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  const fan = deckRow(deckOf(UI.d0)).filter(([i]) => DB[i].k === 'H').sort((a, b) => DB[b[0]].cost - DB[a[0]].cost).slice(0, 5), cpu = UI.mode === 'cpu', sv = store.get(GK, null);
  return `<div class="hero"><div><h1>ほろるーむ</h1><p style="margin-top:12px">ホロビートカードゲームの対戦シミュレーター。${LIST.length}種類のカードで、デッキづくりと試合ができます。</p>${sv ? '<button class="hot" data-a="resume">途中の試合を再開</button>' : ''}</div><div class="fan" aria-hidden="true">${fan.map(([i], k) => cardH(DB[i], { tag: 'div', attr: `style="transform:rotate(${(k - (fan.length - 1) / 2) * 8}deg) translateY(${Math.abs(k - (fan.length - 1) / 2) * 9}px)"` })).join('')}</div></div>
<div class="modes">${[['cpu', '自分 vs CPU', 'CPUと対戦'], ['hot', '自分 vs 自分', '両方の手札を見ながら一人二役'], ['duo', '2人で対戦', '1台を渡し合って対戦']].map(([k, a, b]) => `<button data-mode="${k}" class="${UI.mode === k ? 'on' : ''}" aria-pressed="${UI.mode === k}">${a}<span>${b}</span></button>`).join('')}</div>
<div class="two"><div class="box"><label class="f">${cpu ? '自分' : 'P1（下側）'}のデッキ<select id="d0" data-u="d0">${opt(UI.d0)}</select></label><label class="f">名前<input id="n0" data-u="n0" maxlength="12" autocomplete="off" placeholder="${esc(HORO.who || (cpu ? 'あなた' : 'P1'))}" value="${esc(UI.n0)}"></label></div>
<div class="box"><label class="f">${cpu ? 'CPU' : 'P2（上側）'}のデッキ<select id="d1" data-u="d1">${opt(UI.d1)}</select></label>${cpu ? `<label class="f">強さ${s('lv', [['1', 'ふつう'], ['0', 'よわい']])}</label>` : `<label class="f">名前<input id="n1" data-u="n1" maxlength="12" autocomplete="off" placeholder="P2" value="${esc(UI.n1)}"></label>`}</div></div>
<div class="row" style="margin-top:16px;align-items:end"><label class="f g">先手${s('first', [['', 'ランダム'], ['0', cpu ? '自分' : 'P1'], ['1', cpu ? 'CPU' : 'P2']])}</label><label class="f g">演出の速さ${s('sp', [['1', 'ふつう'], ['.4', 'はやい'], ['0', '演出なし']])}</label><button class="hot" data-a="start" style="flex:2 1 220px;min-height:52px;font-size:20px">試合開始</button></div>`;
};
document.addEventListener('input', e => { const k = e.target.dataset.u; if (k) { UI[k] = e.target.value; saveUI(); if (k === 'd0' && !document.body.classList.contains('play')) show(); } });

const M = { id: 0 }; // 進行中の試合
const wait = ms => new Promise(r => setTimeout(r, ms * (+UI.sp)));
function startGame(cfg, log = []) {
  const id = ++M.id, db = Object.fromEntries(cfg.cards.map(parseCardLine).map(c => [c.id, c])), rep = log.slice();
  Object.assign(M, { cfg, log: [], req: null, sel: null, holder: null, curtain: false, recId: cfg.recId || null, busy: true });
  const live = () => id === M.id, never = new Promise(() => {});
  const io = {
    async ask(r) {
      if (!live()) return never;
      if (rep.length) { const x = rep.shift(); M.log.push(x); return x[0]; }
      let i; const cpu = cfg.mode === 'cpu' && r.p === 1;
      if (cpu) { draw(); await wait(r.act === 'main' || r.act === 'battle' ? 450 : 200); if (!live()) return never; i = Cpu.pick(M.G, r, +cfg.lv); }
      else i = await new Promise(res => { M.req = { r, res }; M.sel = null; M.curtain = cfg.mode === 'duo' && M.holder !== r.p; keep(); draw(); });
      if (!live()) return never;
      M.req = null; M.sel = null; M.log.push([i, cpu ? 0 : 1]); keep(); return i;
    },
    async ev(k) {
      if (!live()) return never; if (rep.length) return;
      if (k === 'over') return finish();
      draw(); await wait({ battle: 450, result: 900, place: 350, waza: 550, hit: 550, trigger: 700, down: 250, destroy: 350, turn: 250 }[k] || 60);
      if (!live()) return never;
    },
  };
  M.G = new Game(cfg, db, io); document.body.classList.add('play');
  M.G.play().catch(e => { console.error(e); if (!live()) return; store.set(GK, null); leave(); toast('試合を続けられませんでした。もう一度始めてください'); });
}
const keep = () => store.set(GK, M.G.winner === null ? { cfg: M.cfg, log: M.log } : null);
function finish() {
  const G = M.G; store.set(GK, null);
  if (!M.recId) { M.recId = uid(); S.recs.unshift({ id: M.recId, t: Date.now(), at: Date.now(), m: M.cfg.mode, a: M.cfg.dn[0], b: M.cfg.dn[1], w: G.winner === 0 ? 1 : 0, f: M.cfg.f0 ?? (M.first0 === 0 ? 1 : 0), r: G.round }); save(); }
  M.req = null; draw();
}
function leave() { M.id++; M.G = null; M.req = null; document.body.classList.remove('play'); $('#game').innerHTML = ''; show('play'); }
function undo() {
  let i = M.log.length - 1; while (i >= 0 && !M.log[i][1]) i--; if (i < 0) return toast('これより前には戻れません');
  if (M.recId) { S.recs = S.recs.filter(r => r.id !== M.recId); kill(M.recId); save(); }
  M.cfg.recId = null; startGame(M.cfg, M.log.slice(0, i));
}
Object.assign(ACT, {
  start() {
    const a = deckOf(UI.d0), b = deckOf(UI.d1), cpu = UI.mode === 'cpu';
    for (const d of [a, b]) { const e = deckErr(d); if (e.length) return dlg(`<p><b>${esc(d.n)}</b>はまだ対戦に使えません。</p><p>${e.map(esc).join('<br>')}</p>`); }
    const seed = (Math.random() * 2 ** 32) >>> 0, first = UI.first === '' ? (Math.random() < 0.5 ? 0 : 1) : +UI.first;
    const ids = [...new Set([...Object.keys(a.cards), ...Object.keys(b.cards)])];
    startGame({ mode: UI.mode, lv: UI.lv, seed, first, f0: first === 0 ? 1 : 0, decks: [a.cards, b.cards], dn: [a.n, b.n], names: [UI.n0.trim() || HORO.who.slice(0, 12) || (cpu ? 'あなた' : 'P1'), cpu ? 'CPU' : UI.n1.trim() || 'P2'], cards: ids.map(i => cardLine(DB[i])) });
  },
  resume() { const s = store.get(GK, null); if (s) startGame(s.cfg, s.log); },
  again() { const c = { ...M.cfg, recId: null, seed: (Math.random() * 2 ** 32) >>> 0 }; if (UI.first === '') c.first = Math.random() < 0.5 ? 0 : 1; c.f0 = c.first === 0 ? 1 : 0; startGame(c); },
  leave, undo() { $('#dlg').close(); undo(); },
  uncurtain() { M.curtain = false; M.holder = M.req.r.p; draw(); },
  glog() { const d = dlg(`<h3 style="margin-top:0">これまでの流れ</h3><div class="lg">${logH(400)}</div>`); d.scrollTop = d.scrollHeight; },
  gmenu() { dlg(`<h3 style="margin-top:0">試合メニュー</h3><div class="row"><button data-a="undo">1手戻す</button><button data-a="glog">試合の流れ</button><button data-a="quit">中断して戻る</button><button class="ng" data-a="giveup">投了する</button><button data-x>試合に戻る</button></div><p class="mute" style="margin-top:12px">中断した試合は、対戦の画面から再開できます。</p>`); },
  quit() { $('#dlg').close(); leave(); },
  giveup() { sure('投了しますか？この試合は負けとして記録されます。', '投了する', () => { const G = M.G; M.id++; const p = M.cfg.mode === 'cpu' ? 0 : M.req ? M.req.r.p : G.turn; G.winner = 1 - p; G.reason = `${G.names[p]}が投了した`; G.phase = '決着'; G.say(G.reason); finish(); }); },
  zinfo(b) { const [p, k] = b.dataset.z.split(','), P = M.G.P[p], G = M.G, w = k[0] === 'w' && +k[1], L = k[0] === 'w' ? P.zone[w].map(q => [q.c, `${q.as === 'W' ? 'ワザ' : 'ブースト'} +${G.zpow(+p, w, q)}`]) : k === 'ena' ? P.ena.map(e => [e.c, e.used ? '使用済み' : '未使用']) : P.grave.slice().reverse().map(c => [c, '']); dlg(`<h3 style="margin-top:0">${esc(G.names[p])}の${k[0] === 'w' ? `第${w + 1}ラインのワザゾーン` : k === 'ena' ? 'エナ' : '墓地'}（${L.length}枚）</h3><div class="grid">${L.map(([c, t]) => `<div>${cardH(G.d(c), { attr: `data-gi="${esc(c.id)}"` })}<span class="mute">${t}</span></div>`).join('') || 'まだありません。'}</div>`); },
  ok() { const o = selOpts(); if (o.length) answer(o[0]); },
});
const answer = o => { const q = M.req; if (!q) return; const i = q.r.opts.indexOf(o); if (i < 0) return; M.req = null; M.curtain = false; M.holder = q.r.p; q.res(i); };
const okey = o => (o.k === 'ena' ? 'e' + o.i : o.u ? 'h' + o.u : o.c ? 'c' + o.c.u : '');
const selOpts = () => (M.req && M.sel ? M.req.r.opts.filter(o => okey(o) === M.sel) : []);
const viewer = () => (M.cfg.mode === 'duo' ? (M.holder ?? 0) : 0);
const logH = n => M.G.log.slice(-n).map(x => `<div class="p${x.p}">${esc(x.t)}</div>`).join('');
const HEART = 'M10 18C3 12 1 9 1 6a4.6 4.6 0 0 1 9-2 4.6 4.6 0 0 1 9 2c0 3-2 6-9 12z';
const heartI = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="' + HEART + '" fill="#fff"/></svg>';
const nowH = p => (M.G.turn === p && M.G.winner === null && M.G.round ? '<span class="now">行動中</span>' : '');
const infoH = p => `<b>${esc(M.G.names[p])}</b><span>${M.G.first === p ? '先手' : '後手'}</span>`;
/* 1人分の盤面。並びは公式のプレイシートと同じ（top は相手側＝上下が逆） */
function boardH(p, top) {
  const G = M.G, P = G.P[p], r = M.curtain ? null : M.req?.r, dn = P.hearts.filter(h => h.down).length, free = P.ena.filter(e => !e.used).length;
  const eo = new Set(r && r.p === p ? r.opts.filter(o => o.k === 'ena').map(o => o.i) : []);
  const cols = Object.keys(COLN).map(c => [c, P.ena.filter(e => G.d(e.c).c === c).length]).filter(x => x[1]).map(([c, n]) => COLN[c] + n).join(' ');
  const hz = `<div class="zn hz" role="img" aria-label="${esc(G.names[p])}のハート${P.hearts.length}枚、うちダウン${dn}枚"><span class="lb">ハート</span>${P.hearts.slice().reverse().map((h, i) => `<div class="${h.down ? 'd' : ''}" style="z-index:${20 - Math.min(19, i)}"><div class="h">${heartI}</div></div>`).join('') || '<span class="zero">次の<br>ダメージで<br>負け</span>'}<strong>${P.hearts.length}</strong></div>`;
  const ena = `<div class="zn ez" data-zi="${p},ena" role="button" tabindex="0" aria-label="${esc(G.names[p])}のエナ。未使用${free}枚、全部で${P.ena.length}枚。押すと一覧"><span class="lb">エナ ${free}/${P.ena.length}${cols ? '　' + cols : ''}</span>${P.ena.map((e, i) => ({ e, i })).sort((a, b) => a.e.used - b.e.used).map(({ e, i }) => `<div>${cardH(G.d(e.c), { tag: 'div', cls: `${e.used ? 'u' : ''} ${eo.has(i) ? 'pk' : ''} ${M.sel === 'e' + i ? 'sel' : ''}`, attr: eo.has(i) ? `data-pk="e${i}"` : '' })}</div>`).join('')}</div>`;
  const any = P.zone.some(z => z.length);
  const wz = `<div class="zn wz">${any ? '' : '<em>ワザゾーン</em>'}${P.zone.map((z, l) => `<div>${z.length ? `<button class="${G.d(z[z.length - 1].c).c}" data-a="zinfo" data-z="${p},w${l}">${z.length > 1 ? z.length + '枚' : z[0].as === 'W' ? '技' : ''}+${z.reduce((t, q) => t + G.zpow(p, l, q), 0)}</button>` : ''}</div>`).join('')}</div>`;
  const g = P.grave[P.grave.length - 1];
  const rt = `<div class="rt"><div class="zn" style="cursor:default"><span class="lb">山札</span><div class="dkb">${P.deck.length ? '妖' : ''}</div><strong>${P.deck.length}</strong></div><div class="zn" data-zi="${p},grave" role="button" tabindex="0" aria-label="${esc(G.names[p])}の墓地${P.grave.length}枚。押すと一覧"><span class="lb">墓地</span>${g ? cardH(G.d(g), { tag: 'div' }) : ''}<strong>${P.grave.length}</strong></div></div>`;
  const parts = [linesH(p), wz, ena];
  return `<div class="bd ${top ? 'op' : 'me'} ${G.turn === p && G.round && G.winner === null ? 'on' : ''}">${hz}<div class="ct">${(top ? parts.reverse() : parts).join('')}</div>${rt}</div>`;
}
function linesH(p) {
  const G = M.G, r = M.req?.r, so = selOpts();
  return `<div class="zn lines">${[0, 1, 2, 3, 4].map(l => {
    const s = G.P[p].line[l], go = r && !M.curtain && (r.opts.some(o => o.k === 'line' && o.p === p && o.l === l) || (r.p === p && so.some(o => o.k === 'play' && o.l === l)));
    const c = s && G.top(p, l), d = c && G.d(c), pw = s && G.pw(p, l);
    return `<div class="sl ${G.bl === l ? 'bt' : ''} ${go ? 'go' : ''} ${d ? d.c : ''}" data-l="${p},${l}" role="button" tabindex="0" aria-label="${esc(G.names[p])} 第${l + 1}ライン${d ? ` ${esc(d.n)} パワー${pw}${s.down ? ' ダウン' : ''}` : ''}">${s ? `${cardH(d, { tag: 'div', cls: `${s.down ? 'dn' : ''} ${G.fresh === c.u ? 'new' : ''}` })}<span class="cs">${G.cost(p, l)}</span>${s.cs.length > 1 ? `<span class="un">下${s.cs.length - 1}</span>` : ''}${s.down ? '<span class="dw">ダウン</span>' : ''}<span class="pv ${pw > d.pow ? 'up' : ''}">${pw}</span>` : go ? 'ここに<br>出す' : ''}</div>`;
  }).join('')}</div>`;
}
/* 手札を必ず画面に収める：入りきらないときは、同じ幅ずつ重ねる（ばぼるーむの fitHands と同じ考え方） */
function fitHand() {
  const h = $('#game .hand'), cs = h ? [...h.children] : []; if (!cs.length) return;
  const W = h.clientWidth - 4, w = cs[0].offsetWidth, n = cs.length, step = n > 1 ? Math.min(w + 5, (W - w) / (n - 1)) : 0;
  cs.forEach((c, i) => (c.style.marginLeft = i ? step - w + 'px' : '0'));
}
addEventListener('resize', fitHand);
function actH() {
  const G = M.G, r = M.req?.r;
  if (G.winner !== null) return `<p style="font:400 26px/1.2 'Yuji Boku',serif">${esc(G.names[G.winner])}の勝ち！</p><p>${esc(G.reason)}（${G.round}ラウンド）</p><div class="row"><button class="hot" data-a="again">もう一度</button><button data-a="undo">1手戻す</button><button data-a="leave">終わる</button></div>`;
  const last = G.log.slice(-2).map(x => esc(x.t)).join('　');
  if (!r) return `<p><b>${G.round ? `ラウンド${G.round}・${G.phase}` : 'じゅんび中'}</b></p><p>${last}</p>`;
  if (M.curtain) return '';
  const so = selOpts(), btn = r.opts.filter(o => ['no', 'yes', 'bot', 're', 'draw', 'last'].includes(o.k) || (o.k === 'play' && r.act === 'trigger')), pick = r.opts.filter(o => o.k === 'ena' || o.k === 'card');
  const sc = M.sel && (r.opts.find(o => okey(o) === M.sel)?.c || G.P[r.p].hand.find(c => 'h' + c.u === M.sel)), sd = sc && G.d(sc);
  const say = { main: '出すカードを選び、光ったラインをタップ。ドラッグでも出せます。もう一度タップで選び直し。', charge: '毎ラウンド1枚だけ置けます。使わなかったエナの枚数だけ、ラウンドの終わりにカードを引けます。' }[r.act];
  const did = (o, i) => { const n = r.opts.indexOf(o); return `<button data-o="${n}" class="${i === 0 && !(o.k === 'no') ? 'hot' : ''}">${esc(o.k === 'sk' ? `${o.as === 'W' ? 'ワザを使う' : 'ブーストする'}（エナ${o.pay}・+${o.add}）` : o.k === 'hand' || o.k === 'ena' || o.k === 'card' ? 'これにする' : o.label)}</button>`; };
  return `<p><b>${M.cfg.mode === 'cpu' ? '' : esc(G.names[r.p]) + '：'}${esc(r.text)}</b><span class="mute hidem">　${last}</span></p>
${(r.show || []).length || pick.length ? `<div class="row" style="margin-bottom:6px">${(r.show || []).map(c => { const o = pick.find(o => o.c === c); return cardH(G.d(c), { cls: o && okey(o) === M.sel ? 'sel' : '', attr: o ? `data-pk="${okey(o)}"` : `data-gi="${esc(c.id)}"` }); }).join('')}${pick.filter(o => !(r.show || []).includes(o.c)).map(o => cardH(G.d(o.c), { cls: okey(o) === M.sel ? 'sel' : '', attr: `data-pk="${okey(o)}" title="${esc(o.label)}"` })).join('')}</div>` : ''}
${sd ? `<p><b>${esc(sd.n)}</b>　${esc(descFx(sd).join('／') || '効果なし')}</p>` : say ? `<p class="mute tip">${say}</p>` : ''}
<div class="row">${so.map(did).join('')}${sd ? `<button data-gi="${esc(sd.id)}">くわしく</button>` : ''}${(so.length && r.act === 'main' ? [] : btn).map((o, i) => did(o, so.length ? 1 : i)).join('')}</div>`;
}
function draw() {
  const G = M.G; if (!G) return;
  const me = viewer(), op = 1 - me, r = M.req?.r, hp = M.cfg.mode === 'cpu' ? 0 : M.cfg.mode === 'duo' ? me : r ? r.p : G.turn, root = $('#game');
  const can = new Set(r && !M.curtain ? r.opts.filter(o => o.u && ['hand', 'sk', 'play'].includes(o.k)).map(o => o.u) : []), pickMode = can.size > 0, n = G.P[op].hand.length;
  root.innerHTML = `<div class="tb"><div class="bar">${infoH(op)}<span class="bks" aria-hidden="true">${'<i></i>'.repeat(Math.min(n, 10))}</span><span>手札${n}</span>${nowH(op)}<span class="sp"></span><button class="logb hidem" data-a="glog">ログ</button><button data-a="gmenu">メニュー</button></div>
${boardH(op, true)}<div class="mid">${[0, 1, 2, 3, 4].map(l => `<div class="${G.bl === l ? 'on' : ''}">${G.bl === l ? 'バトル' : `第${l + 1}`}</div>`).join('')}</div>${boardH(me, false)}
<div class="bar low">${infoH(me)}<span>手札${G.P[me].hand.length}</span>${nowH(me)}</div>
<div class="act" aria-live="polite">${actH()}</div>
<div class="hand" aria-label="${esc(G.names[hp])}の手札">${M.curtain ? '' : G.P[hp].hand.map(c => cardH(G.d(c), { cls: `${M.sel === 'h' + c.u ? 'sel' : ''} ${pickMode && !can.has(c.u) ? 'no' : ''}`, attr: `data-h="${c.u}"` })).join('')}</div>
<aside class="side lg"><b>試合の流れ</b>${logH(120)}</aside></div>${M.curtain ? `<div id="curtain"><h2>${esc(G.names[r.p])}さんの番です</h2><p>端末を${esc(G.names[r.p])}さんに渡してください。</p><button class="hot" data-a="uncurtain">手札を見る</button></div>` : ''}`;
  fitHand(); const sd = root.querySelector('.side'); sd.scrollTop = sd.scrollHeight; G.fresh = null;
}
function tapLine(p, l) {
  const r = M.req?.r, G = M.G;
  if (r && !M.curtain) {
    const o = r.opts.find(o => o.k === 'line' && o.p === p && o.l === l); if (o) return answer(o);
    const s = r.p === p ? selOpts().filter(o => o.k === 'play' && o.l === l) : [];
    if (s.length === 1) return answer(s[0]); if (s.length) return toast('出し方が2つあります。下のボタンから選んでください');
  }
  const st = G.P[p].line[l]; if (!st) return;
  const c = G.top(p, l);
  dlg(detail(G.d(c), `<h3>いまの状態</h3><p>パワー${G.pw(p, l)}・コスト${G.cost(p, l)}・${st.down ? 'ダウンしている' : 'ダウンしていない'}</p>${st.cs.length > 1 ? `<p>下に重なっているカード</p><div class="grid">${st.cs.slice(0, -1).reverse().map(c => `<div>${cardH(G.d(c), { attr: `data-gi="${esc(c.id)}"` })}</div>`).join('')}</div>` : ''}`));
}
let dragged = false;
$('#game').addEventListener('click', e => {
  if (dragged) { dragged = false; return; }
  const h = e.target.closest('[data-h]'), pk = e.target.closest('[data-pk]'), gi = e.target.closest('[data-gi]'), o = e.target.closest('[data-o]'), l = e.target.closest('[data-l]');
  if (o && M.req) return answer(M.req.r.opts[+o.dataset.o]);
  if (h || pk) { const k = h ? 'h' + h.dataset.h : pk.dataset.pk; if (!M.req) { if (h) { const c = M.G.P.flatMap(P => P.hand).find(c => c.u === +h.dataset.h); if (c) dlg(detail(M.G.d(c))); } return; } M.sel = M.sel === k ? null : k; return draw(); }
  if (gi) return dlg(detail(M.G.db[gi.dataset.gi]));
  if (l) return tapLine(...l.dataset.l.split(',').map(Number));
  const zi = e.target.closest('[data-zi]'); if (zi) ACT.zinfo({ dataset: { z: zi.dataset.zi } });
});
$('#game').addEventListener('keydown', e => { if (e.key !== 'Enter' && e.key !== ' ') return; const zi = e.target.closest('[data-zi]'), l = e.target.closest('[data-l]'); if (zi) { e.preventDefault(); ACT.zinfo({ dataset: { z: zi.dataset.zi } }); } if (l) { e.preventDefault(); tapLine(...l.dataset.l.split(',').map(Number)); } });
$('#dlg').addEventListener('click', e => { const g = e.target.closest('[data-gi]'); if (g && M.G) dlg(detail(M.G.db[g.dataset.gi])); if (e.target.id === 'dlg') $('#dlg').close(); });
document.addEventListener('click', e => { const m = e.target.closest('[data-mode]'); if (m) { UI.mode = m.dataset.mode; show(); } });
// ドラッグで出す
$('#game').addEventListener('pointerdown', e => {
  dragged = false; const h = e.target.closest('[data-h]'); if (!h || !M.req) return;
  const u = 'h' + h.dataset.h, x = e.clientX, y = e.clientY; let gh = null;
  const mv = e => {
    if (!gh) { if (Math.hypot(e.clientX - x, e.clientY - y) < 12 || !M.req || !M.req.r.opts.some(o => o.k === 'play' && okey(o) === u)) return; M.sel = u; gh = h.cloneNode(true); gh.id = 'ghost'; draw(); document.body.append(gh); }
    gh.style.left = e.clientX + 'px'; gh.style.top = e.clientY + 'px'; e.preventDefault();
  };
  const up = e => {
    removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);
    if (!gh) return; gh.remove(); dragged = true; setTimeout(() => (dragged = false), 50);
    const l = e.type === 'pointerup' && document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-l]'); if (l && l.classList.contains('go')) tapLine(...l.dataset.l.split(',').map(Number));
  };
  addEventListener('pointermove', mv, { passive: false }); addEventListener('pointerup', up); addEventListener('pointercancel', up);
});
