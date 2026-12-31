/* こじつけ総選挙 — app.js：画面と操作（進み方は game.js、単語とテーマは data.js） */
const V = document.getElementById('v'), KEY = 'game';
function toast(t) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2600); }
let S = null; // いまの選挙（なければ準備の画面）
let ui = {}; // その画面だけの状態（見ている・選んでいる・開票の進み）
let names = store.get('names', []), sec = store.get('sec', 180), rounds = store.get('rounds', 3), sp = store.get('sp', 1), mute = store.get('mute', false) === true;
const used = { w: [], t: [], ...store.get('used', {}) };
const clean = s => String(s ?? '').replace(/[\u0000-\u001f\u007f<>"'`&]/g, '').trim().slice(0, 10);
if (!Kj.SECS.includes(sec)) sec = 180; if (!Kj.ROUNDS.includes(rounds)) rounds = 3; sp = Math.min(2, Math.max(1, +sp || 1));
names = (Array.isArray(names) ? names : []).slice(0, Kj.MAX).map(clean); while (names.length < 2) names.push('');
used.w = (Array.isArray(used.w) ? used.w : []).filter(Number.isInteger); used.t = (Array.isArray(used.t) ? used.t : []).filter(Number.isInteger);
/* 00-auth.js が見る名前（選挙の途中は「調整中」に切りかえない） */
Object.defineProperty(window, 'view', { get: () => (S ? 'game' : 'play') });
function backupOffer() {}
const save = () => { store.set(KEY, S); store.set('used', used); };

/* ---------- 音（計算で作る。音声ファイルは使わない） ---------- */
let AC = null;
const beep = (f, t = 0, d = 0.12, type = 'sine', v = 0.2, to = f) => {
  if (mute || !AC) return; const o = AC.createOscillator(), g = AC.createGain(), a = AC.currentTime + t; o.type = type; o.frequency.setValueAtTime(f, a); o.frequency.exponentialRampToValueAtTime(Math.max(30, to), a + d);
  g.gain.setValueAtTime(0.0001, a); g.gain.exponentialRampToValueAtTime(v, a + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, a + d); o.connect(g).connect(AC.destination); o.start(a); o.stop(a + d + 0.02);
};
const SE = {
  tap: () => beep(520, 0, 0.07, 'triangle', 0.12), flip: () => beep(300, 0, 0.14, 'triangle', 0.16, 620), theme: () => [392, 523, 659, 784].forEach((f, i) => beep(f, i * 0.11, 0.3, 'triangle', 0.18)),
  go: () => { beep(660, 0, 0.1, 'square', 0.08); beep(990, 0.12, 0.35, 'square', 0.08); }, tick: () => beep(1100, 0, 0.05, 'square', 0.06), end: () => [0, 0.32, 0.64].forEach(t => { beep(330, t, 0.24, 'sawtooth', 0.12); beep(247, t, 0.24, 'sawtooth', 0.1); }),
  drop: () => beep(210, 0, 0.12, 'triangle', 0.25, 90), win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => beep(f, i * 0.09, 0.4, 'triangle', 0.18)),
};
addEventListener('pointerdown', () => { try { AC = AC || new AudioContext(); if (AC.state === 'suspended') AC.resume(); } catch (e) {} }, true);
/* 討論の間は、画面が暗くならないようにする */
let lock = null;
const awake = async on => { try { if (on && !lock) { lock = await navigator.wakeLock?.request('screen'); lock?.addEventListener('release', () => (lock = null)); } else if (!on && lock) { await lock.release(); lock = null; } } catch (e) { lock = null; } };

/* ---------- 候補者の顔とポスター（絵は全部コードで描く） ---------- */
const HAIR = [
  '<path d="M27 42C24 16 40 8 52 9s28 8 24 34c-3-9-8-13-13-15-10 5-25 5-32 3-2 3-3 7-4 11z"/>',
  '<path d="M25 47C18 14 38 6 51 7c18 0 31 12 26 40-2-6-4-9-5-14-8-3-12-7-15-11-6 8-20 12-28 12-2 4-3 8-4 13z"/><path d="M22 44c-4 12-2 24 3 30 4-3 5-8 5-13zM80 44c4 12 2 24-3 30-4-3-5-8-5-13z"/>',
  '<path d="M29 38c-6-2-5-12 1-13-2-8 8-13 13-9 3-8 15-7 17 0 7-3 14 4 11 11 6 2 5 11 0 13-4-7-8-9-12-9-9 3-20 2-26 0-2 2-3 4-4 7z"/>',
  '<path d="M27 40c0-22 12-29 24-29s25 7 25 29c-3-8-6-10-9-11-5-1-28-1-32 0s-6 4-8 11z"/><circle cx="51" cy="8" r="8"/>',
  '<path d="M30 33c3-5 6-8 9-9M72 33c-3-5-6-8-9-9" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>',
  '<path d="M26 44 23 23l9 5 2-14 10 8 7-15 8 14 11-7 1 14 9-4-5 20c-4-9-8-11-12-12-10 2-20 2-28 0-4 2-7 6-9 12z"/>',
  '<path d="M24 58C16 20 34 7 51 7s36 13 27 51c-4-2-6-12-6-24-14-1-28-1-42 0 0 12-2 22-6 24z"/>',
  '<path d="M28 39c-3-19 12-27 24-27 15 0 27 9 23 28-4-10-9-13-16-14-3 5-22 9-31 13z"/>',
];
const COL = ['#e0322f', '#1767c0', '#f0a400', '#17865a', '#8a3fa8', '#e2661a', '#0f8f9c', '#d23b7c'], SKIN = ['#ffd9b8', '#f3c39b', '#ffe3c9', '#e0a87c'], TINT = ['#2a1c18', '#1f2430', '#6a3f1e', '#3a3a3a'];
const MOUTH = ['<ellipse cx="51" cy="62" rx="9" ry="7" fill="#8c2430"/><path d="M44 59h14" stroke="#fff" stroke-width="3"/>', '<path d="M40 58q11 12 22 0z" fill="#8c2430"/>', '<path d="M42 62q9-7 18 0" fill="none" stroke="#8c2430" stroke-width="3" stroke-linecap="round"/>', '<rect x="42" y="56" width="18" height="10" rx="4" fill="#fff" stroke="#8c2430" stroke-width="2.4"/>'];
const face = i => `<svg class="face" viewBox="0 0 102 100" preserveAspectRatio="xMidYMax" aria-hidden="true"><path d="M8 100c2-20 18-24 30-25h26c12 1 28 5 30 25z" fill="#26303a"/><path d="m40 74 11 14 11-14z" fill="#fff"/><path d="m48 82 3-3 3 3 2 18H46z" fill="${COL[(i + 3) % 8]}"/><rect x="42" y="64" width="18" height="14" fill="${SKIN[i % 4]}"/><ellipse cx="51" cy="44" rx="24" ry="27" fill="${SKIN[i % 4]}"/><g fill="${TINT[(i * 3) % 4]}" color="${TINT[(i * 3) % 4]}">${HAIR[i % 8]}</g>
<g stroke="#26303a" stroke-width="3.2" stroke-linecap="round" fill="none"><path d="${i % 2 ? 'm35 39 9 3M67 39l-9 3' : 'm35 41 9-3M67 41l-9-3'}"/>${i % 4 === 3 ? '<circle cx="41" cy="48" r="6.500"/><circle cx="61" cy="48" r="6.500"/><path d="M47.500 48h7"/>'.replace(/\.500/g, '.5') : ''}</g><circle cx="41" cy="48" r="2.800" fill="#26303a"/><circle cx="61" cy="48" r="2.800" fill="#26303a"/>${MOUTH[(i * 5 + 1) % 4]}</svg>`.replace(/\.800/g, '.8');
const BOX = '<svg class="box" viewBox="0 0 200 150" aria-hidden="true"><path d="M20 44h160l-10 98H30z" fill="#f7f4ea" stroke="#26303a" stroke-width="5" stroke-linejoin="round"/><path d="M8 26h184v22H8z" fill="#fff" stroke="#26303a" stroke-width="5" stroke-linejoin="round"/><path d="M66 37h68" stroke="#26303a" stroke-width="7" stroke-linecap="round"/><rect x="62" y="70" width="76" height="46" rx="4" fill="#d8232a"/><text x="100" y="101" text-anchor="middle" font-size="24" font-weight="900" fill="#fff" font-family="Dela Gothic One,sans-serif">投票箱</text></svg>';
const word = i => WORDS[S.words[i]], theme = () => THEMES[S.theme];
/* ポスター。cls … go（押せる）・win（当選）、ex … 下に足す物 */
const poster = (i, { cls = '', act = '', ex = '' } = {}) => {
  const [, a, b] = theme(), w = word(i), T = act ? 'button' : 'div';
  return `<${T} class="ps ${cls}"${act ? ` type="button" data-a="${act}" data-i="${i}"` : ''} style="--c:${COL[i]};--n:${Math.max(4, w.length)}" aria-label="${esc(S.names[i])}：${esc(a + w + b)}"><i class="no">${i + 1}</i><span class="tx"><small>${esc(a)}</small><b>${esc(w)}</b><small>${esc(b)}</small></span>${face(i)}<span class="nm">${esc(S.names[i])}</span>${ex}</${T}>`;
};
const board = f => `<div class="bd n${S.names.length <= 4 ? 1 : 2}">${S.names.map((_, i) => poster(i, f?.(i))).join('')}</div>`;
const head = t => `<header class="hd"><span>第${S.no}回${S.rounds > 1 ? `<small>／全${S.rounds}回</small>` : ''}</span><b>${t}</b><button type="button" data-a="quit">やめる</button></header>`;
const mmss = ms => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const seg = (k, L, cur) => `<div class="seg" role="radiogroup">${L.map(([v, t]) => `<button type="button" role="radio" aria-checked="${v === cur}" data-a="${k}" data-i="${v}">${t}</button>`).join('')}</div>`;

/* ---------- 画面 ---------- */
const hand = (i, sub, btn, a) => `<div class="hand" style="--c:${COL[i]}"><p>${sub}</p><div class="who">${face(i)}<b>${esc(S.names[i])}</b></div><p>さんに、スマホを渡してください</p><button type="button" class="big" data-a="${a}">${btn}</button></div>`;
const VIEW = {
  setup() {
    const old = store.get(KEY, null);
    return `<div class="set"><div class="logo"><span>こじつけ</span><b>総選挙</b><i>配られた単語を、むりやり推せ！</i></div>
${Kj.ok(old) && old.phase !== 'final' ? `<button type="button" class="big sub" data-a="resume">途中の選挙に戻る（第${old.no}回・${old.names.length}人）</button>` : ''}
<section><h2>候補者<small>${names.length}人</small></h2><div class="nms">${names.map((n, i) => `<label style="--c:${COL[i]}"><i>${i + 1}</i><input type="text" data-n="${i}" value="${esc(n)}" maxlength="10" placeholder="候補者${i + 1}" autocomplete="off" enterkeyhint="done" aria-label="候補者${i + 1}の名前">${names.length > 2 ? `<button type="button" data-a="del" data-i="${i}" aria-label="候補者${i + 1}を外す">×</button>` : ''}</label>`).join('')}</div>${names.length < Kj.MAX ? '<button type="button" class="add" data-a="add">＋ 候補者を足す</button>' : ''}</section>
<section><h2>討論の時間</h2>${seg('sec', Kj.SECS.map(s => [s, s ? s / 60 + '分' : 'なし']), sec)}</section><section><h2>選挙の回数</h2>${seg('rounds', Kj.ROUNDS.map(n => [n, n + '回']), rounds)}</section>
<button type="button" class="big" data-a="start">選挙をはじめる</button>
<details><summary>遊び方</summary><ol><li>スマホを回して、1人ずつ自分の単語を見ます。ほかの人には見せません</li><li>テーマが出て、全員の主張がポスターになります</li><li>時間まで自由に討論。<b>自分の単語がいちばんだと、こじつけて</b>言い張ります</li><li>投票。3人以上は、自分以外の1人にこっそり入れます。2人の時は、話し合って勝った人を選びます</li><li>開票！ 全部の回の票を合わせて、いちばん多い人の優勝です</li></ol></details>
<section class="opt"><label>音<input type="checkbox" data-o="snd"${mute ? '' : ' checked'}></label><label class="spd">演出速度<input type="range" data-o="sp" min="1" max="2" step="0.1" value="${sp}"><output>${sp.toFixed(1)}倍</output></label></section><a class="home" href="${esc(CFG.home)}">ちゃむげーむに戻る</a></div>`;
  },
  deal() {
    const i = S.i;
    if (!ui.see) return head('単語を配る') + hand(i, 'まわりに見えないように、', '自分の単語を見る', 'see');
    return head('単語を配る') + `<div class="mine" style="--c:${COL[i]};--n:${Math.max(4, word(i).length)}"><p>${esc(S.names[i])} さんが推すのは…</p><div class="wd"><b>${esc(word(i))}</b></div>${S.swap[i] ? '<p class="mute">引き直しは1回までです</p>' : '<button type="button" class="sub" data-a="swap">別の単語にする（1回だけ）</button>'}<button type="button" class="big" data-a="hide">${i + 1 < S.names.length ? '覚えた！ 隠して次の人へ' : '覚えた！ テーマを発表する'}</button></div>`;
  },
  theme() { return head('テーマ発表') + `<div class="thm"><p>今回のテーマ</p><h1>${esc(theme()[0])}</h1><button type="button" class="big" data-a="paste">ポスターを貼り出す</button></div>`; },
  talk() {
    const st = ui.run ? 1 : S.left < S.sec * 1000 ? 2 : 0, end = S.sec && S.left <= 0;
    return head(end ? '時間です！' : '討論') + `<h1 class="q">${esc(theme()[0])}</h1>${board()}<footer class="ft">${S.sec ? `<div class="tm${S.left <= 10500 && S.left > 0 ? ' near' : ''}${end ? ' end' : ''}"><i style="transform:scaleX(${Math.max(0, S.left / (S.sec * 1000))})"></i><b id="clk" role="timer">${mmss(S.left)}</b></div>` : ''}<div class="bt">${end ? '<button type="button" data-a="more">1分のばす</button><button type="button" class="big" data-a="tovote">投票へ</button>' : !S.sec ? '<button type="button" class="big" data-a="tovote">討論を終えて投票へ</button>' : st === 0 ? '<button type="button" class="big" data-a="run">討論スタート！</button>' : `<button type="button" data-a="run">${st === 1 ? '止める' : '続ける'}</button><button type="button" data-a="tovote">投票へ</button>`}</div></footer>`;
  },
  vote() {
    if (Kj.duo(S)) return head('投票') + `<h1 class="q">${esc(theme()[0])}</h1><p class="say">2人で話し合って、納得したほうを押してください</p>${board(() => ({ act: 'pick', cls: 'go' }))}<footer class="ft"><div class="bt"><button type="button" data-a="pick" data-i="-1">引き分けにする</button></div></footer>`;
    const i = S.i; if (!ui.see) return head('投票') + hand(i, 'こっそり投票します。', '投票用紙をもらう', 'see');
    const L = S.names.map((_, k) => k).filter(k => k !== i);
    return head('投票') + `<p class="say"><b>${esc(S.names[i])}</b> さん、いちばん納得した人は？</p><div class="bd n${L.length <= 4 ? 1 : 2}">${L.map(k => poster(k, { act: 'mark', cls: 'go' + (ui.mark === k ? ' on' : '') })).join('')}</div><footer class="ft"><div class="bt"><button type="button" class="big" data-a="cast"${ui.mark == null ? ' disabled' : ''}>${ui.mark == null ? '1人選んでください' : `${esc(S.names[ui.mark])} さんに投票する`}</button></div></footer>`;
  },
  open() {
    const c = ui.cnt || S.names.map(() => 0), w = ui.done ? Kj.elected(S) : [];
    if (!ui.go && !ui.done) return head('開票') + `<div class="thm">${BOX}<p>全員の投票が終わりました</p><button type="button" class="big" data-a="count">開票する</button></div>`;
    return head('開票') + `<h1 class="q">${ui.done ? (w.length === 0 ? '引き分け！ 当選者なし' : w.length > 1 ? '同じ票で、' + w.length + '人が当選！' : `${esc(S.names[w[0]])} さん、当選！`) : '開票中…'}</h1>${board(i => ({ cls: ui.done ? (w.includes(i) ? 'win' : 'lose') : '', ex: `<span class="vt" aria-label="${c[i]}票">${'<i></i>'.repeat(c[i])}<b>${c[i]}票</b></span>` }))}<footer class="ft"><div class="bt">${ui.done ? `<button type="button" class="big" data-a="next">${S.no < S.rounds ? `第${S.no + 1}回へ` : '最終結果へ'}</button>` : '<button type="button" data-a="skip">結果を見る</button>'}</div></footer>`;
  },
  final() {
    const R = Kj.ranking(S), one = R.filter(r => r.rank === 1);
    return head('最終結果') + `<div class="fin"><h1 class="q">${one.length > 1 ? '優勝が' + one.length + '人！' : `優勝は ${esc(S.names[one[0].i])} さん！`}</h1><ol>${R.map(({ i, rank }) => `<li class="${rank === 1 ? 'top' : ''}" style="--c:${COL[i]}"><i>${rank}位</i>${face(i)}<b>${esc(S.names[i])}</b><span>${S.pts[i]}票<small>当選${S.wins[i]}回</small></span></li>`).join('')}</ol><button type="button" class="big" data-a="again">同じメンバーでもう一度</button><button type="button" class="sub" data-a="setup">準備の画面に戻る</button></div>`;
  },
};
let last = '';
function draw(top = true) {
  const p = S ? S.phase : 'setup'; document.body.className = 'p-' + p + (S ? ' ingame' : ''); V.innerHTML = VIEW[p]();
  const k = p + (S?.no || '') + (S?.i ?? '') + !!ui.see; V.classList.toggle('in', k !== last); last = k; if (top) scrollTo(0, 0);
}
function go(phase, i = 0) { S.phase = phase; S.i = i; ui = {}; save(); draw(); }

/* ---------- 討論の時計 ---------- */
let end = 0, tm = 0, sayS = -1;
function stopClock() { if (ui.run) { S.left = Math.max(0, end - Date.now()); ui.run = false; } clearInterval(tm); awake(false); }
function runClock() {
  end = Date.now() + S.left; ui.run = true; sayS = -1; awake(true); clearInterval(tm);
  tm = setInterval(() => {
    if (!S || S.phase !== 'talk' || !ui.run) return clearInterval(tm); S.left = Math.max(0, end - Date.now()); const s = Math.ceil(S.left / 1000), b = $('#clk'), bar = b?.parentElement;
    if (S.left <= 0) { stopClock(); SE.end(); navigator.vibrate?.([300, 120, 300]); save(); return draw(false); }
    if (b) { b.textContent = mmss(S.left); bar.firstElementChild.style.transform = `scaleX(${S.left / (S.sec * 1000)})`; bar.classList.toggle('near', s <= 10); } if (s !== sayS) { sayS = s; if (s <= 10) SE.tick(); if (s % 5 === 0) save(); }
  }, 200);
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && ui.run) awake(true); });

/* ---------- 開票：1票ずつ ---------- */
function openVotes() {
  const L = (Kj.duo(S) ? [S.votes[0]] : S.votes).filter(v => v >= 0).sort(() => Math.random() - 0.5), t = ui; ui.go = true; ui.cnt = S.names.map(() => 0); draw();
  const step = () => { if (ui !== t || ui.done) return; if (!L.length) return doneVotes(); ui.cnt[L.pop()]++; SE.drop(); draw(false); setTimeout(step, 750 / sp); }; setTimeout(step, 500 / sp);
}
function doneVotes() { ui.done = true; ui.cnt = Kj.count(S); draw(false); if (Kj.elected(S).length) SE.win(); }

const askQuit = () => { const d = $('#ask'); $('#askt').textContent = '選挙をやめて、準備の画面に戻りますか？（あとで続きから遊べます）'; d.showModal(); };
$('#ask').addEventListener('close', () => { if ($('#ask').returnValue === 'ok') { stopClock(); save(); S = null; ui = {}; draw(); } });
const ACT = {
  add() { names.push(''); draw(false); V.querySelector(`[data-n="${names.length - 1}"]`)?.focus(); }, del(i) { names.splice(i, 1); draw(false); }, sec(i) { sec = i; store.set('sec', i); draw(false); }, rounds(i) { rounds = i; store.set('rounds', i); draw(false); },
  start() { const old = store.get(KEY, null); if (Kj.ok(old) && old.phase !== 'final' && !ui.sure) { ui.sure = true; toast('途中の選挙があります。はじめから始めるなら、もう一度押してください'); return; } begin(); },
  resume() { const o = store.get(KEY, null); if (!Kj.ok(o)) return draw(); S = o; ui = o.phase === 'open' ? { done: true, cnt: Kj.count(o) } : {}; draw(); },
  see() { ui.see = true; SE.flip(); draw(); }, swap() { if (Kj.swap(S, S.i, used)) { SE.flip(); save(); draw(false); } },
  hide() { if (S.i + 1 < S.names.length) return go('deal', S.i + 1); go('theme'); SE.theme(); }, paste() { go('talk'); SE.flip(); },
  run() { if (ui.run) { stopClock(); save(); } else { SE.go(); runClock(); } draw(false); }, more() { S.left = 60000; SE.go(); runClock(); draw(false); }, tovote() { stopClock(); go('vote'); SE.tap(); },
  pick(i) { S.votes[0] = i; Kj.close(S); ui = {}; save(); openVotes(); }, mark(i) { ui.mark = i; SE.tap(); draw(false); },
  cast() { if (ui.mark == null) return; S.votes[S.i] = ui.mark; SE.drop(); if (S.i + 1 < S.names.length) return go('vote', S.i + 1); Kj.close(S); ui = {}; save(); draw(); }, count: openVotes, skip: doneVotes,
  next() { if (S.no < S.rounds) { Kj.round(S, used); ui = {}; save(); return draw(); } go('final'); SE.win(); }, again() { S = Kj.start(S.names, S.sec, S.rounds, used); ui = {}; save(); draw(); }, setup() { S = null; ui = {}; store.set(KEY, null); draw(); }, quit: askQuit,
};
function begin() {
  const L = names.map((n, i) => clean(n) || `候補者${i + 1}`), dup = L.find((n, i) => L.indexOf(n) !== i); if (dup) return toast(`「${dup}」さんが2人います。名前を変えてください`);
  store.set('names', names); S = Kj.start(L, sec, rounds, used); ui = {}; save(); draw();
}
V.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled) ACT[b.dataset.a]?.(b.dataset.i === undefined ? undefined : +b.dataset.i); });
V.addEventListener('input', e => {
  const t = e.target; if (t.dataset.n) { names[+t.dataset.n] = clean(t.value); store.set('names', names); }
  if (t.dataset.o === 'snd') { mute = !t.checked; store.set('mute', mute); if (!mute) setTimeout(SE.tap, 60); } if (t.dataset.o === 'sp') { sp = +t.value; store.set('sp', sp); t.nextElementSibling.textContent = sp.toFixed(1) + '倍'; }
});
function startApp() { if (!names[0] && !store.get('names', null)) names[0] = clean(ME?.display_name); draw(); }
keepFresh(() => !S && !document.activeElement?.matches('input'));
authCheck();
