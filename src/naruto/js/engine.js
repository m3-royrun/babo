/* ナルトカード — engine.js：対戦エンジン（画面とは独立）。土台は card/d-engine.js の GameBase
 * 効果コード： 「;」区切り。 [タイミング[!]:][条件&条件>]動き,動き/動き
 *   タイミングなし＝いつも働く（または登場条件）。「!」＝ターン1回。動きは「,」（その後）か「/」（前ができた時だけ）でつなぐ。末尾の「?」＝してもよい
 *   [対象] は「.」区切りの印（FTOK の表）。「/」で区切ると、どれかに合えばよい。 例 a:ko[c.r.n2]
 * 場所：line[0〜4]＝キャラ、5＝リーダー（at(p, 5)）。選択はすべて ask() を通り、答えを順に記録する（1手戻す・再開に使う） */
const TIMING = { enter: '登場時', atk: 'アタック時', main: '起動メイン', m: 'サポート・自分のメイン', a: 'サポート・相手のアタック時', q: 'サポート・クイック', s: 'サポート・サポート発動時' };
const SUPT = ['m', 'a', 'q', 's']; // サポートのタイミング
const LD = 5; // リーダーの場所の番号
const CONDN = {
  my: () => '自分のターン中', pw: n => `このカードのパワーが${n}以上`, own: (n, f) => `自分の場に${descF(f)}がいる`, chk: n => `表向きのチャクラが${n}枚以上`, life: n => `自分のライフが${n}以下`,
  if: (n, f) => `公開したカードが${descF(f)}`,
};
const STATN = { RUSH: () => '疾走（登場したターンにアタックできる）', REC: () => '回復：第2ターン以降、このカードをレストにして、自分のチャクラをすべて表向きにする', REQ: (n, f) => `登場条件：${descF(f) || '自分のキャラ1枚'}をトラッシュに置く` };
const ACTN = {
  pay: n => `自分のチャクラ${n || 1}枚を裏向きにする`, pow: (n, f) => `このターン中、${descF(f)}のパワー+${n}`, dmg: (n, f) => `このターン中、${descF(f)}のDMG+${n}`, dbl: (n, f) => `このターン中、${descF(f)}のパワーを2倍にする`,
  rush: (n, f) => `このターン中、${descF(f)}は疾走を得る`, immune: (n, f) => `このターン中、${descF(f)}は相手のサポートの効果を受けない`, ko: (n, f) => `${descF(f)}をKOする`, hand: (n, f) => `${descF(f)}を持ち主の手札に戻す`,
  selfsum: () => 'このカードを登場させる', stop: () => 'そのアタックを中断する', heal: n => `自分のライフを${n}得る`, lose: n => `自分のライフを${n}失う`, draw: n => `${n || 1}枚引く`, top: n => `自分の手札${n || 1}枚をデッキの上に置く`,
  sumlog: (n, f) => `自分のトラッシュの${descF(f)}を登場させる`, sumany: (n, f) => `自分のデッキかトラッシュの${descF(f)}を、効果を無効にして登場させる`, pick: (n, f) => `${descF(f)}を選ぶ`, reveal: () => '自分のデッキの上1枚を公開する', sumtop: () => 'そのカードを登場させる',
  noatk: (n, f) => `${descF(f)}は、相手の次のターン中アタックできない`, negate: () => 'そのサポートを無効にする', seal: () => '次の自分のターンの終わりまで、自分のチャクラを表向きにできない',
};
/* ---- 対象の印 ---- o 相手の／m 自分の／r レスト／e EX以外／x このカード以外／c キャラ（l も付ければリーダーも）／a すべて／n2 2枚まで／q10 パワー10以上／p5 パワー5以下／#特徴・=名前（| で「か」）／me このカード／it 選んだカード */
const FTOK = [[/^n(\d+)$/, m => ['n', +m[1]]], [/^q(\d+)$/, m => ['q', +m[1]]], [/^p(\d+)$/, m => ['p', +m[1]]], [/^#(.+)$/, m => ['#', m[1].split('|').map(nk)]], [/^=(.+)$/, m => ['=', m[1].split('|').map(nk)]], [/^(o|m|r|e|x|c|l|a|me|it)$/, m => [m[1], 1]]];
const fCache = new Map();
function parseF(s) {
  let f = fCache.get(s); if (f) return f; f = {};
  for (const t of String(s || '').split('.').filter(Boolean)) { let ok = 0; for (const [re, g] of FTOK) { const m = re.exec(t); if (m) { const [k, v] = g(m); f[k] = v; ok = 1; break; } } if (!ok) f.bad = t; }
  fCache.set(s, f); return f;
}
function descF(s) {
  if (String(s).includes('/')) return s.split('/').map(descF).join('か、');
  const f = parseF(s); if (f.me) return 'このカード'; if (f.it) return '選んだカード';
  const who = f['='] ? `「${f['='].join('」「')}」` : f.l ? 'リーダーかキャラ' : 'キャラ';
  return `${f.o ? '相手の' : f.m ? '自分の' : ''}${f.x ? 'このカード以外の' : ''}${f.r ? 'レストの' : ''}${f.e ? 'EXキャラ以外の' : ''}${f.q ? `パワー${f.q}以上の` : ''}${f.p ? `パワー${f.p}以下の` : ''}${f['#'] ? `《${f['#'].join('》《')}》特徴を持つ` : ''}${who}${f.a ? 'すべて' : f.n ? `${f.n}枚まで` : '1枚'}`;
}
const TOK = /^(!?)([A-Za-z]+?)(\d+)?(?:\[([^\]]*)\])?(\?)?$/;
const readTok = s => { const m = TOK.exec(s); return m ? { no: !!m[1], a: m[2], n: +(m[3] || 0), f: m[4] || '', may: !!m[5] } : { a: s, f: '', n: 0, bad: 1 }; };
const fxCache = new Map();
function parseFx(s) {
  if (!s) return []; if (fxCache.has(s)) return fxCache.get(s);
  const out = s.split(';').map(x => x.trim()).filter(Boolean).map(part => {
    let t = '', once = false, conds = [], body = part; const m = /^([a-z]+)(!?):(.*)$/.exec(body); if (m) [t, once, body] = [m[1], !!m[2], m[3]];
    const i = body.indexOf('>'); if (i >= 0) { conds = body.slice(0, i).split('&').filter(Boolean).map(readTok); body = body.slice(i + 1); }
    const steps = []; let cur = '', sep = ',', d = 0;
    for (const ch of body + ',') { if (ch === '[') d++; if (ch === ']') d--; if (!d && (ch === ',' || ch === '/')) { if (cur) steps.push({ ...readTok(cur.trim()), sep }); sep = ch; cur = ''; } else cur += ch; }
    return { t, once, conds, steps };
  });
  fxCache.set(s, out); return out;
}
function fxErrors(s) {
  const e = [], F = f => String(f || '').split('/').forEach(g => { const x = parseF(g).bad; if (x) e.push(`対象の印「${x}」はありません`); });
  for (const f of parseFx(s)) {
    if (f.t && !TIMING[f.t]) e.push(`タイミング「${f.t}」はありません`);
    for (const c of f.conds) { if (!CONDN[c.a]) e.push(`条件「${c.a}」はありません`); F(c.f); }
    if (!f.steps.length) e.push('動きがありません');
    for (const c of f.steps) { if (!(f.t ? { ...CONDN, ...ACTN } : STATN)[c.a]) e.push(`動き「${c.a}」は${f.t ? '' : 'タイミングなしでは'}使えません`); F(c.f); }
  }
  return e;
}
function descFx(c) {
  return parseFx(c.fx).map(f => {
    const tb = f.t ? { ...CONDN, ...ACTN } : STATN, cs = f.conds.map(k => (CONDN[k.a] ? CONDN[k.a](k.n, k.f) : k.a) + (k.no ? 'でない' : '')).join('・'), sup = SUPT.includes(f.t);
    return `${f.t ? `【${TIMING[f.t]}】${f.once ? '【ターン1回】' : ''}${sup && c.sn ? `${c.sn}（チャクラ${c.cost}）` : ''}：` : ''}${cs ? `${cs}なら、` : ''}${f.steps.map((k, i) => (i ? (k.sep === '/' ? 'なら、' : '。その後、') : '') + (tb[k.a] ? tb[k.a](k.n, k.f) : k.a) + (k.may ? '（してもよい）' : '')).join('')}`;
  });
}
const supOf = d => parseFx(d.fx).find(f => SUPT.includes(f.t)) || null;
const PHN = ['リフレッシュ', 'ドロー', 'メイン', 'エンド'];
class Game extends GameBase {
  // cfg: { decks: [{番号:枚数},…]（リーダーも入っている）, names, seed, pick?（先攻・後攻を選ぶ人）, first? }
  constructor(cfg, db, io) {
    super(cfg, db, io); this.at0 = null; this.once = new Set(); this.depth = 0; let u = 1;
    this.P = cfg.decks.map(d => {
      const all = Object.keys(d).sort().flatMap(id => Array.from({ length: d[id] }, () => ({ u: u++, id }))), ld = all.find(c => this.d(c).k === 'L');
      return { deck: this.shuffle(all.filter(c => c !== ld)), hand: [], grave: [], line: [null, null, null, null, null], sup: [], lead: { c: ld, rest: false, in: 0, dam: 0, tmp: {} }, chk: RULE.chakra, summon: true, life: this.d(ld).hp, seal: 0 };
    });
    this.chooser = cfg.pick === 0 || cfg.pick === 1 ? cfg.pick : null; this.first = this.chooser === null ? this.pickFirst(cfg) : null;
  }
  at(p, l) { return l === LD ? this.P[p].lead : this.P[p].line[l]; }
  top(p, l) { return this.at(p, l)?.c || null; }
  find(c) { for (const p of [0, 1]) { const l = this.P[p].line.findIndex(s => s && s.c === c); if (l >= 0) return { p, l }; if (this.P[p].lead.c === c) return { p, l: LD }; } return null; }
  free(p) { return this.P[p].line.indexOf(null); }

  /* ---- 数値・条件 ---- */
  pw(p, l) { const s = this.at(p, l); return s ? this.d(s.c).pow + (s.tmp.pow || 0) : 0; }
  dm(p, l) { const s = this.at(p, l); return s ? this.d(s.c).dmg + (s.tmp.dmg || 0) : 0; }
  hpLeft(p, l) { const s = this.at(p, l); return !s ? 0 : l === LD ? this.P[p].life : this.d(s.c).hp - s.dam; }
  hit(c, f, x = {}, at = null) { // カード c が対象の印に合うか。at … 盤面の場所
    return f.split('/').some(g => {
      const F = parseF(g), d = this.d(c), s = at && this.at(at.p, at.l), pw = s ? this.pw(at.p, at.l) : d.pow;
      if (F.me) return c === x.c; if (F.it) return c === x.it; if (d.k === 'L' && !F.l) return false;
      return !(F.x && c === x.c) && !(F.r && !s?.rest) && !(F.e && d.k === 'X') && !(F.q != null && pw < F.q) && !(F.p != null && pw > F.p) && !(F['#'] && !tagsOf(d).some(t => F['#'].includes(nk(t)))) && !(F['='] && !F['='].includes(nk(d.n))) && !(at && ((F.o && at.p === x.p) || (F.m && at.p !== x.p)));
    });
  }
  field(f, x, ps = [x.p, 1 - x.p]) { return ps.flatMap(p => [0, 1, 2, 3, 4, LD].filter(l => this.at(p, l) && this.hit(this.top(p, l), f, x, { p, l })).map(l => this.lab(p, l))); }
  lab(p, l) { const c = this.top(p, l), d = this.d(c); return { k: 'line', p, l, c, label: `${d.n}（${l === LD ? `ライフ${this.P[p].life}` : `パワー${this.pw(p, l)}・HP${this.hpLeft(p, l)}`}）` }; }
  cond(k, x) {
    const at = this.find(x.c), v = k.a === 'my' ? this.turn === x.p : k.a === 'pw' ? !!at && this.pw(at.p, at.l) >= k.n : k.a === 'own' ? this.field(k.f, x, [x.p]).length > 0 : k.a === 'chk' ? this.P[x.p].chk >= k.n : k.a === 'life' ? this.P[x.p].life <= k.n : k.a === 'if' ? !!x.rev && this.hit(x.rev, k.f, x) : false;
    return k.no ? !v : v;
  }
  ok(f, x) { return f.conds.every(c => this.cond(c, x)); }
  rushed(p, l) { const s = this.at(p, l); return !!s.tmp.rush || (!s.neg && parseFx(this.d(s.c).fx).some(f => !f.t && f.steps.some(k => k.a === 'RUSH') && this.ok(f, { p, c: s.c }))); }
  canAtk(p, l) { const s = this.at(p, l); return !!s && !s.rest && this.round > 2 && s.lock !== this.round && (l === LD || s.in !== this.round || this.rushed(p, l)); } // お互いの1ターン目と、登場したターンはアタックできない
  has(c, a) { return parseFx(this.d(c).fx).some(f => !f.t && f.steps.some(k => k.a === a)); }

  /* ---- 勝ち負け・カードの移動 ---- */
  end(p, why) { this.winner = p; this.reason = why; throw new GameOver(); }
  hurt(p, n) { const P = this.P[p]; P.life = Math.max(0, P.life - n); if (!P.life) this.end(1 - p, `${this.names[p]}のライフが0になった`); }
  draw(p, n) {
    const P = this.P[p]; let k = 0; for (; k < n && P.deck.length; k++) P.hand.push(P.deck.pop());
    if (k) this.say(`${this.names[p]}：${k}枚引いた`, p); if (!P.deck.length) this.end(1 - p, `${this.names[p]}のデッキがなくなった`);
  }
  leave(p, l, to) { const s = this.P[p].line[l]; this.P[p].line[l] = null; this.P[p][to].push(s.c); return s; }
  async ko(p, l) { const c = this.top(p, l); if (!c || l === LD) return; this.leave(p, l, 'grave'); this.say(`${this.nm(c)}はKOされた`, p); await this.ev('destroy', { p, l }); }
  async enter(p, c, l, neg = false) { // 場に出す（場所がなければ出せない）
    if (l == null || this.P[p].line[l]) l = this.free(p); if (l < 0) return false;
    this.P[p].line[l] = { c, rest: false, in: this.round, dam: 0, tmp: {}, ...(neg && { neg: 1 }) }; this.fresh = c.u; this.say(`${this.names[p]}：${this.nm(c)}が登場${neg ? '（効果は無効）' : ''}`, p); await this.ev('place', { p, l });
    if (!neg) await this.fire('enter', p, c); return true;
  }

  /* ---- 効果 ---- */
  async fire(t, p, c) {
    if (this.depth > 10) return;
    for (const [i, f] of parseFx(this.d(c).fx).entries()) if (f.t === t && this.ok(f, { p, c }) && !(f.once && this.once.has(c.u + ':' + i))) { if (f.once) this.once.add(c.u + ':' + i); await this.runFx(f, { p, c }); }
  }
  async runFx(f, x) {
    const sup = SUPT.includes(f.t), at = this.find(x.c), m = `${this.nm(x.c)}：${sup ? this.d(x.c).sn || 'サポート' : TIMING[f.t] || ''}`; x.sup = sup; if (!sup) { this.say(`${this.nm(x.c)}の【${TIMING[f.t]}】`, x.p); await this.ev('glow', { p: x.p, l: at ? at.l : -1, m }); }
    this.depth++; let ok = true; for (const k of f.steps) { if (k.sep === '/' && !ok) continue; ok = await this.step(k, x); } this.depth--; await this.ev('fx');
  }
  /* 場のカードを選ぶ。相手のサポートの効果を受けないカードは選べない */
  async pick(k, x, text, bad = '') {
    const F = parseF(k.f); if (F.it || F.me) { const c = F.it ? x.it : x.c, at = c && this.find(c); return at ? [{ ...at, c }] : []; }
    const L = () => this.field(k.f, x).filter(o => !(x.sup && o.p !== x.p && this.at(o.p, o.l).tmp.imm)); if (F.a) return L(); const out = [], max = F.n || 1;
    while (out.length < max) {
      const C = L().filter(o => !out.some(y => y.c === o.c)); if (!C.length) break;
      const t = `${this.nm(x.c)}：${text}${max > 1 ? `（あと${max - out.length}枚まで）` : ''}`, o = F.n || k.may ? await this.may(x.p, 'tgt', t, C, out.length ? 'ここまで' : 'しない', { bad, force: true }) : await this.ask(x.p, 'tgt', t, C, { bad, force: C.length > 1 });
      if (!o) break; out.push(o);
    }
    return out;
  }
  async step(k, x) {
    const { p, c } = x, P = this.P[p], n = k.n, each = (L, f) => { for (const o of L) f(this.at(o.p, o.l), o); return L.length > 0; }; if (CONDN[k.a]) return this.cond(k, x);
    switch (k.a) {
      case 'pay': if (P.chk < (n || 1)) return false; P.chk -= n || 1; this.say(`${this.names[p]}：チャクラ${n || 1}枚を使った`, p); return true;
      case 'pow': return each(await this.pick(k, x, `パワー+${n}するキャラを選んでください`, 'up'), (s, o) => { s.tmp.pow = (s.tmp.pow || 0) + n; this.say(`${this.nm(s.c)}のパワー+${n}（→${this.pw(o.p, o.l)}）`, o.p); });
      case 'dbl': return each(await this.pick(k, x, 'パワーを2倍にするキャラを選んでください', 'up'), (s, o) => { s.tmp.pow = (s.tmp.pow || 0) + this.pw(o.p, o.l); this.say(`${this.nm(s.c)}のパワーが2倍（→${this.pw(o.p, o.l)}）`, o.p); });
      case 'dmg': return each(await this.pick(k, x, `DMG+${n}するキャラを選んでください`, 'up'), (s, o) => { s.tmp.dmg = (s.tmp.dmg || 0) + n; this.say(`${this.nm(s.c)}のDMG+${n}（→${this.dm(o.p, o.l)}）`, o.p); });
      case 'rush': return each(await this.pick(k, x, '疾走を得るキャラを選んでください', 'up'), (s, o) => { s.tmp.rush = 1; this.say(`${this.nm(s.c)}は疾走を得た`, o.p); });
      case 'immune': return each(await this.pick(k, x, '相手のサポートの効果を受けなくするキャラを選んでください', 'up'), (s, o) => { s.tmp.imm = 1; this.say(`${this.nm(s.c)}は、このターン相手のサポートの効果を受けない`, o.p); });
      case 'pick': { const L = await this.pick(k, x, 'カードを選んでください', 'lock'); if (L[0]) { x.it = L[0].c; this.say(`${this.nm(x.it)}を選んだ`, p); } return L.length > 0; }
      case 'noatk': return each(await this.pick(k, x, 'アタックできなくするカードを選んでください', 'lock'), (s, o) => { s.lock = this.round + (this.turn === p ? 1 : 2); this.say(`${this.nm(s.c)}は、次の${this.names[1 - p]}のターン中アタックできない`, o.p); });
      case 'ko': { const L = await this.pick(k, x, 'KOするキャラを選んでください', 'kill'); for (const o of L) { const at = this.find(o.c); if (at) await this.ko(at.p, at.l); } return L.length > 0; }
      case 'hand': { const L = await this.pick(k, x, '手札に戻すキャラを選んでください', 'kill'); for (const o of L) { this.leave(o.p, o.l, 'hand'); this.say(`${this.nm(o.c)}を手札に戻した`, o.p); } return L.length > 0; }
      case 'selfsum': { if (this.free(p) < 0) { this.say('場がいっぱいなので登場できない', p); return false; } this.take(P.grave, c); return this.enter(p, c); }
      case 'stop': if (this.at0) this.at0.stop = true; this.say('アタックは中断された', p); return true;
      case 'heal': P.life += n; this.say(`${this.names[p]}のライフ+${n}（→${P.life}）`, p); return true;
      case 'lose': this.say(`${this.names[p]}はライフを${n}失った`, p); this.hurt(p, n); return true;
      case 'draw': this.draw(p, n || 1); return true;
      case 'top': for (let i = 0; i < (n || 1) && P.hand.length; i++) { const o = await this.ask(p, 'card', `${this.nm(c)}：デッキの上に置く手札を選んでください`, this.cards(P.hand, 'hand'), { bad: 'top', force: P.hand.length > 1 }); P.deck.push(this.take(P.hand, o.c)); this.say(`${this.names[p]}：手札1枚をデッキの上に置いた`, p); } return true;
      case 'sumlog': case 'sumany': {
        if (this.free(p) < 0) return false; const pool = [...P.grave, ...(k.a === 'sumany' ? P.deck : [])].filter(y => y !== c && this.hit(y, k.f, x)), L = k.a === 'sumany' ? [...new Map(pool.map(y => [(P.deck.includes(y) ? 'd' : 'g') + noOf(y.id), y])).values()] : pool;
        const o = await this.may(p, 'card', `${this.nm(c)}：登場させるカードを選んでください`, this.cards(L, 'card').map(y => ({ ...y, label: `${y.label}（${P.deck.includes(y.c) ? 'デッキ' : 'トラッシュ'}）` })), 'しない', { bad: 'sum', force: true }); let r = false;
        if (o) { this.take(P.deck.includes(o.c) ? P.deck : P.grave, o.c); r = await this.enter(p, o.c, null, k.a === 'sumany'); } if (k.a === 'sumany') { this.shuffle(P.deck); if (!P.deck.length) this.end(1 - p, `${this.names[p]}のデッキがなくなった`); } return r;
      }
      case 'reveal': x.rev = P.deck.at(-1) || null; if (x.rev) { this.say(`${this.names[p]}：デッキの上の${this.nm(x.rev)}を公開`, p); await this.ev('note', { m: `公開：${this.nm(x.rev)}` }); } return !!x.rev;
      case 'sumtop': { if (!x.rev || this.free(p) < 0) return false; this.take(P.deck, x.rev); const r = await this.enter(p, x.rev); if (!P.deck.length) this.end(1 - p, `${this.names[p]}のデッキがなくなった`); return r; }
      case 'negate': if (x.to) x.to.neg = true; return true;
      case 'seal': P.seal = this.round + (this.turn === p ? 2 : 1); this.say(`${this.names[p]}は、次の自分のターンの終わりまでチャクラを表向きにできない`, p); return true;
    }
    return false;
  }
  cards(L, k) { return L.map(c => ({ k, u: c.u, c, label: this.d(c).n })); }

  /* ---- サポート：自分のターンは手札と伏せたカードから、相手のターンは伏せたカードからだけ使える ---- */
  sups(p, ts) {
    const P = this.P[p], L = [...P.sup, ...(this.turn === p ? P.hand : [])];
    return L.filter(c => { const f = supOf(this.d(c)); return f && ts.includes(f.t) && P.chk >= this.d(c).cost && this.ok(f, { p, c }) && !(f.steps[0].a === 'selfsum' && this.free(p) < 0); }).map(c => ({ k: 'use', u: c.u, c, pay: this.d(c).cost, label: `${this.d(c).n}：${this.d(c).sn}` }));
  }
  /* 発動 → 相手が応じる（くり返し）→ 最後に発動したものから順に処理する */
  async useSup(p, c, to = null) {
    const P = this.P[p], d = this.d(c), x = { p, c, to, neg: false }; this.take(P.sup.includes(c) ? P.sup : P.hand, c); P.chk -= d.cost; P.grave.push(c);
    this.say(`${this.names[p]}：${this.nm(c)}のサポート「${d.sn}」を発動（チャクラ${d.cost}）`, p); await this.ev('eff', { p, id: c.id, m: `${d.n}：${d.sn}` });
    const o = await this.may(1 - p, 'res', `相手が「${d.sn}」を発動しました。サポートで応じますか？`, this.sups(1 - p, ['s', 'q']), '応じない', { force: true, from: c }); if (o) await this.useSup(1 - p, o.c, x);
    if (x.neg) { this.say(`「${d.sn}」は無効になった`, p); await this.ev('note', { m: `「${d.sn}」は無効になった` }); return; }
    await this.runFx(supOf(d), x);
  }

  /* ---- アタック：宣言 → アタック時の効果 → サポートで応じる → ダメージ ---- */
  async attack(p, l, l2) {
    const q = 1 - p, s = this.at(p, l), t = this.at(q, l2), A = (this.at0 = { p, l, l2, stop: false }); s.rest = true;
    this.say(`${this.names[p]}：${this.nm(s.c)}が${l2 === LD ? 'リーダー' : this.nm(t.c)}にアタック`, p); await this.ev('atk', { p, l, l2 });
    const on = () => !A.stop && this.at(p, l) === s && this.at(q, l2) === t; if (!s.neg) await this.fire('atk', p, s.c);
    for (let who = q, pass = 0; pass < 2 && on(); who = 1 - who) {
      const L = this.sups(who, who === q ? ['a', 'q'] : ['q']), o = await this.may(who, 'res', who === q ? `${this.d(s.c).n}（${l2 === LD ? `DMG${this.dm(p, l)}` : `パワー${this.pw(p, l)}`}）が${l2 === LD ? 'リーダー' : this.d(t.c).n}にアタック。サポートを使いますか？` : 'アタック中です。サポートを使いますか？', L, '使わない', { force: true });
      if (o) { pass = 0; await this.useSup(who, o.c); } else pass++;
    }
    if (on()) {
      const n = l2 === LD ? this.dm(p, l) : this.pw(p, l); await this.ev('hit', { p, l, l2, n });
      if (l2 === LD) { this.say(`${this.names[q]}のリーダーに${n}ダメージ（ライフ ${Math.max(0, this.P[q].life - n)}）`, p); this.hurt(q, n); }
      else { t.dam += n; const r = this.hpLeft(q, l2); this.say(`${this.nm(t.c)}に${n}ダメージ（HP ${Math.max(0, r)}）`, p); if (r <= 0) await this.ko(q, l2); }
    } else if (!A.stop) this.say('アタックは成立しなかった', p);
    this.at0 = null; await this.ev('fx');
  }

  /* ---- メインフェイズでできること ---- */
  /* EXキャラの登場条件：条件ごとに1枚ずつ、ちがうキャラを選べるか */
  reqs(c) { return parseFx(this.d(c).fx).filter(f => !f.t).flatMap(f => f.steps.filter(k => k.a === 'REQ')); }
  canReq(p, c, R = this.reqs(c), no = []) { return !R.length || this.field(R[0].f, { p, c }, [p]).some(o => !no.includes(o.c) && this.canReq(p, c, R.slice(1), [...no, o.c])); }
  mains(p) {
    const P = this.P[p], out = [], fr = [0, 1, 2, 3, 4].filter(l => !P.line[l]);
    for (const c of P.hand) {
      const d = this.d(c); if (d.k === 'C' && P.summon) for (const l of fr) out.push({ k: 'play', u: c.u, c, l, label: d.n }); if (d.k === 'X' && this.reqs(c).length && this.canReq(p, c)) out.push({ k: 'ex', u: c.u, c, label: `${d.n}を登場` });
      if (supOf(d) && P.sup.length < RULE.sup) out.push({ k: 'set', u: c.u, c, label: `${d.n}を伏せる` });
    }
    out.push(...this.sups(p, ['m', 'q']));
    for (const l of [0, 1, 2, 3, 4, LD]) {
      const s = this.at(p, l); if (!s) continue;
      if (this.canAtk(p, l)) for (const l2 of [LD, 0, 1, 2, 3, 4]) { const t = this.at(1 - p, l2); if (t && (l2 === LD || t.rest)) out.push({ k: 'atk', l, l2, c: s.c, label: `${this.d(s.c).n} → ${this.d(t.c).n}` }); } // リーダーはいつでも、キャラはレストの時だけねらえる
      if (!s.neg) for (const [i, f] of parseFx(this.d(s.c).fx).entries()) if (f.t === 'main' && !(f.once && this.once.has(s.c.u + ':' + i)) && this.ok(f, { p, c: s.c }) && !(f.steps[0].a === 'pay' && P.chk < (f.steps[0].n || 1))) out.push({ k: 'skill', l, c: s.c, i, label: `起動：${this.d(s.c).n}` });
    }
    if (this.round > 2 && !P.lead.rest && P.chk < RULE.chakra && P.seal < this.round && this.has(P.lead.c, 'REC')) out.push({ k: 'rec', l: LD, c: P.lead.c, label: 'チャクラを回復' });
    return out;
  }
  async main1(p, o) {
    const P = this.P[p], c = o.c;
    if (o.k === 'play') { P.summon = false; this.take(P.hand, c); return this.enter(p, c, o.l); }
    if (o.k === 'set') { P.sup.push(this.take(P.hand, c)); this.say(`${this.names[p]}：サポートを1枚伏せた`, p); return this.ev('fx'); }
    if (o.k === 'use') return this.useSup(p, c);
    if (o.k === 'atk') return this.attack(p, o.l, o.l2);
    if (o.k === 'skill') { if (parseFx(this.d(c).fx)[o.i].once) this.once.add(c.u + ':' + o.i); return this.runFx(parseFx(this.d(c).fx)[o.i], { p, c }); }
    if (o.k === 'rec') { P.lead.rest = true; P.chk = RULE.chakra; this.say(`${this.names[p]}：リーダーをレストにして、チャクラをすべて回復`, p); return this.ev('glow', { p, l: LD, m: 'チャクラ回復' }); }
    if (o.k === 'ex') {
      const R = this.reqs(c), sel = [];
      for (const [i, k] of R.entries()) {
        const L = this.field(k.f, { p, c }, [p]).filter(y => !sel.includes(y.c) && this.canReq(p, c, R.slice(i + 1), [...sel, y.c])), y = await this.ask(p, 'tgt', `${this.nm(c)}の登場条件：トラッシュに置くキャラを選んでください（あと${R.length - i}枚）`, [...L, { k: 'no', label: 'やめる' }], { bad: 'req', force: true }); if (y.k === 'no') return; sel.push(y.c);
      }
      for (const y of sel) { const at = this.find(y); this.leave(at.p, at.l, 'grave'); this.say(`${this.nm(y)}をトラッシュに置いた`, p); } this.take(P.hand, c); return this.enter(p, c);
    }
  }

  /* ---- 試合の流れ ---- */
  async play() { try { await this.main(); } catch (e) { if (!(e instanceof GameOver)) throw e; } this.phase = '決着'; await this.ev('over'); return this.winner; }
  async main(from) {
    if (from) { await this.turn1(this.turn, from); this.turn = 1 - this.turn; for (;;) { this.round++; await this.turn1(this.turn); this.turn = 1 - this.turn; } }
    if (this.first === null) {
      const p = this.chooser, n = this.names[p]; this.say(`無作為に${n}が選ばれた`, p);
      const o = await this.ask(p, 'first', '無作為に選ばれました。先攻・後攻のどちらにしますか？', [{ k: 'btn', v: 'a', label: '先攻' }, { k: 'btn', v: 'b', label: `後攻（ライフ+${RULE.second}）` }], { force: true }), m = `${n}は${o.v === 'a' ? '先攻' : '後攻'}を選んだ`;
      this.first = o.v === 'a' ? p : 1 - p; this.say(m, p); await this.ev('note', { m });
    }
    this.turn = this.first; this.P[1 - this.first].life += RULE.second; this.say(`先攻は${this.names[this.first]}。後攻はライフ+${RULE.second}`); for (const p of this.order()) this.draw(p, RULE.hand);
    for (const p of this.order()) {
      const o = await this.ask(p, 'mulligan', '最初の手札です。1回だけ引き直せます', [{ k: 'yes', label: 'この手札で始める' }, { k: 're', label: `${RULE.hand}枚引き直す` }]);
      if (o.k === 're') { const P = this.P[p]; P.deck.push(...P.hand.splice(0)); this.shuffle(P.deck); this.draw(p, RULE.hand); this.say(`${this.names[p]}は手札を引き直した`, p); }
    }
    for (;;) { this.round++; await this.turn1(this.turn); this.turn = 1 - this.turn; }
  }
  /* from … 先読みで、選ぶ場面（main）から続ける時の印 */
  async turn1(p, from) {
    const P = this.P[p];
    if (!from) {
      this.once.clear(); this.say(`― ターン${this.round}：${this.names[p]} ―`); this.phase = 'リフレッシュ'; await this.ev('turn', { p });
      P.summon = true; for (const s of [...P.line, P.lead]) if (s) s.rest = false;
      this.phase = 'ドロー'; this.draw(p, this.round === 1 ? 1 : RULE.draw); await this.ev('fx'); this.phase = 'メイン';
    }
    for (;;) {
      this.pt = { k: 'main' }; const o = await this.ask(p, 'main', this.round < 3 ? '手札を出すか伏せる（攻撃は次の番から）' : '手札を出すか、場のカードでアタック', [...this.mains(p), { k: 'no', label: 'ターンを終える' }], { force: true });
      this.pt = null; if (o.k === 'no') break; await this.main1(p, o);
    }
    this.phase = 'エンド'; for (const R of this.P) for (const s of [...R.line, R.lead]) if (s) { s.tmp = {}; s.dam = 0; } // 「このターン中」の効果が終わり、HPが元に戻る
    await this.ev('end');
  }
}
if (typeof module !== 'undefined') module.exports = { Game, parseFx, fxErrors, descFx };
