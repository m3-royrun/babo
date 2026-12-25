/* おとるーむ — engine.js：2人対戦モードの進行。画面のことは知らない
 *   io.ask(r) … 選ぶ場面。答えを返す（下の valid で確かめる）。io.ev(k, d) … できごと（演出用）
 *   乱数は種（seed）から作るので、種と答えの並びがあれば同じ試合を再現できる（一手戻す・途中から再開）
 * 選ぶ場面 r：
 *   { act:'main' }   … 答え { a:'ene'|'res'|'atk', u:[手札] } / { a:'use', s:舞台のカード } / { a:'kishi' } / { a:'end' }
 *   { act:'pick', from:'hand'|'ene'|'oene'|'stage'|'ostage'|'trash', us:[選べるカード], n:枚数 } … 答え { u:[…] }
 *   { act:'choice', opts:[{ v, label }] } … 答え { v }
 * ルールの出どころ：公式ルールブック ver.1.0、公式サイトのエラッタとQ&A */
const rngOf = seed => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const ORIGIN = db => Object.keys(db).find(id => db[id].t === 'G');
/* 先攻：速度の高い機士を使うプレイヤー */
const firstOf = (db, k) => ((db[k[1]].sp || 0) > (db[k[0]].sp || 0) ? 1 : 0);
class Game {
  constructor(cfg, db, io) {
    this.db = db; this.io = io; this.rnd = rngOf(cfg.seed); this.names = cfg.names; this.first = firstOf(db, cfg.kishi);
    let u = 1; this.deck = []; this.trash = []; this.out = [];
    for (const id of Object.keys(db).sort()) if (db[id].t === 'A' || db[id].t === 'X') for (let i = 0; i < (db[id].q || 0); i++) this.deck.push({ u: u++, id });
    const g = ORIGIN(db);
    this.P = [0, 1].map(p => ({ k: cfg.kishi[p], life: LIFE_MAX, aw: false, rest: false, used: false, tdmg: 0, hand: [], ene: [], stage: g ? [{ u: u++, id: g, rest: false }] : [] }));
    this.mk = 0; /* ゆらぎ：-4（狂の端）〜 0（均衡）〜 +4（煌の端） */
    this.turn = this.first; this.round = 0; this.phase = '準備'; this.winner = null; this.reason = ''; this.log = []; this.fresh = null;
    this.shuffle(this.deck);
  }
  d(c) { return this.db[c.id]; }
  say(p, t) { const c = cnLinks(t); this.log.push({ p, t, ...(c && { c }) }); if (this.log.length > 600) this.log.shift(); }
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = (this.rnd() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } }
  /* ---- カードの値。mod = このターンに属性か数字を変えたカード ---- */
  val(c) { const d = this.d(c); return { x: d.t === 'X', at: c.ma || d.at, no: c.mn || d.no, mod: !!(c.ma || c.mn) }; }
  nm(c) { const d = this.d(c); return cnPut(c.id, d.t === 'A' ? `${d.n}（${ATN[d.at]}${d.no}）` : d.n); }
  kn(k) { return cnPut(k, this.db[k].n); } // 機士の名前
  side() { return this.mk > 0 ? 'K' : this.mk < 0 ? 'C' : ''; }
  find(p, z, u) { return this.P[p][z].find(c => c.u === u); }
  clean(c) { delete c.ma; delete c.mn; delete c.rest; return c; }
  toTrash(c) { this.clean(c); if (this.d(c).t === 'G') this.out.push(c); else this.trash.push(c); } // 原初は裏面がちがうので、山札に混ざらないよう除外する
  /* 山札が無くなった瞬間に、捨て札をシャッフルして新しい山札にする */
  refill() { if (this.deck.length || !this.trash.length) return; this.deck = this.trash; this.trash = []; this.shuffle(this.deck); this.say(-1, '山札が無くなったので、捨て札をシャッフルして新しい山札にした'); }
  popDeck() { this.refill(); const c = this.deck.pop(); this.refill(); return c; }
  drawN(p, n) { let k = 0; for (; k < n; k++) { const c = this.popDeck(); if (!c) break; this.P[p].hand.push(c); } if (k) this.say(p, `${k}枚引いた`); return k; }
  toEne(p, c) { this.clean(c); if (this.d(c).t === 'X') this.trash.push(c); else this.P[p].ene.push(c); } // 創生はエネルギーゾーンに置く代わりに捨て札

  /* ---- 役の判定。us = 手札の u の並び。{ res, atk, ene } のうち、できるものだけ返す ---- */
  roles(p, us) {
    const cs = us.map(u => this.find(p, 'hand', u)), r = {}; if (cs.some(c => !c) || new Set(us).size !== us.length || cs.length < 3) return r;
    const V = cs.map(c => this.val(c)), nx = V.filter(v => !v.x), x = V.length - nx.length; if (!nx.length) return r; // 創生だけでは役にならない
    const sameAt = nx.every(v => v.at === nx[0].at), nos = nx.map(v => v.no), same = nos.every(n => n === nos[0]);
    if (V.length === 3 && same) {
      r.atk = { dmg: Math.max(0, 2 - x), heal: sameAt ? 1 : 0 };
      const put = cs.find((c, i) => !V[i].x && !V[i].mod); if (sameAt && put) r.res = { put: put.u }; // 属性や数字を変えたカードは、公開はできるが舞台に置けない
    }
    if (V.length <= 6 && new Set(nos).size === nos.length && Math.max(...nos) - Math.min(...nos) < V.length) r.ene = { n: nx.length, draw: sameAt ? 1 : 0 };
    return r;
  }
  /* ---- 効果 ---- */
  effOf(c) { const d = this.d(c), up = d.t === 'A' && d.f2 !== undefined && this.side() === d.at; return up ? { up, cost: d.c2 || 0, fx: d.f2 } : { up: false, cost: d.c1 || 0, fx: d.f1 || '' }; } // 強化効果を持ち、舞台属性が同じなら、必ず強化効果
  kEff(p) { const P = this.P[p], d = this.db[P.k]; return P.aw ? { cost: 0, fx: d.f2 || '' } : { cost: 0, fx: d.f1 || '' }; }
  can(p, fx) { // 使えない理由。使えるなら ''
    const { conds, acts } = parseFx(fx), P = this.P[p], O = this.P[1 - p]; if (!acts.length) return '効果を確認中のカードです';
    for (const o of conds) {
      if (o.a === 'hand' && P.hand.length > o.n) return `手札が${o.n}枚以下のとき使えます`;
      if (o.a === 'tdmg' && P.tdmg < o.n) return `このターンに合計${o.n}ダメージ以上与えると使えます`;
      if (o.a === 'only' && P.stage.length !== 1) return '舞台がこのカードだけのとき使えます';
    }
    let h = P.hand.length; const mods = f => P.hand.some(c => !this.val(c).x && f(c));
    for (const [i, o] of acts.entries()) {
      if (o.a === 'draw') h += o.n;
      if (o.a === 'dis' || o.a === 'enehand') { if (h < o.n) return `手札が${o.n}枚必要です`; h -= o.n; }
      if (i) continue; // 2つ目からの動きは、対象が無ければ飛ばす
      if (o.a === 'attr' && !mods(() => true)) return '変えられる手札がありません'; if (o.a === 'num' && !mods(() => true)) return '変えられる手札がありません';
      if (o.a === 'untap' && !P.stage.some(c => c.rest)) return 'レストのオートリカがいません';
      if (o.a === 'take' && !O.stage.some(c => this.d(c).t !== 'G')) return '相手の舞台に選べるオートリカがいません';
      if (o.a === 'tstage' && P.stage.length < o.n) return `舞台にオートリカが${o.n}体必要です`; if (o.a === 'disdmg' && !P.hand.length) return '捨てる手札がありません';
      if (o.a === 'oene' && !O.ene.length) return '相手のエネルギーがありません';
      if ((o.a === 'odis' || o.a === 'osteal') && !O.hand.length) return '相手の手札がありません';
      if (o.a === 'enetrash' && !this.trash.some(c => this.d(c).t !== 'X')) return '捨て札に置けるカードがありません';
    }
    return '';
  }
  canUse(p, u) { const c = this.find(p, 'stage', u); if (!c) return 'カードがありません'; if (c.rest) return 'レストのカードは使えません'; const e = this.effOf(c), w = this.can(p, e.fx); return w || (this.P[p].ene.length < e.cost ? `エネルギーが${e.cost}枚必要です` : ''); }
  canKishi(p) { return this.P[p].rest ? 'このターンはもう使いました' : this.can(p, this.kEff(p).fx); }

  /* ---- 答えの確かめ（オンラインの相手から届いたものも、ここを通ったものだけ使う） ---- */
  valid(r, a) {
    if (!a || typeof a !== 'object') return false;
    const us = Array.isArray(a.u) && a.u.length <= 60 && a.u.every(Number.isInteger) ? a.u : null;
    if (r.act === 'pick') return !!us && us.length === r.n && new Set(us).size === us.length && us.every(u => r.us.includes(u));
    if (r.act === 'choice') return r.opts.some(o => o.v === a.v);
    if (a.a === 'end') return true; if (a.a === 'kishi') return !this.canKishi(r.p); if (a.a === 'use') return !this.canUse(r.p, a.s);
    return ['ene', 'res', 'atk'].includes(a.a) && !!us && !!this.roles(r.p, us)[a.a];
  }
  fallback(r) { return r.act === 'pick' ? { u: r.us.slice(0, r.n) } : r.act === 'choice' ? { v: r.opts[0].v } : { a: 'end' }; }
  async ask(r) { for (let i = 0; i < 5; i++) { const a = await this.io.ask(r); if (this.valid(r, a)) return a; } return this.fallback(r); }
  async ev(k, d = {}) { if (this.io.ev) await this.io.ev(k, d); }
  async pick(p, from, cs, n, text) { n = Math.min(n, cs.length); if (n < 1) return []; const a = cs.length === n && from !== 'hand' ? { u: cs.map(c => c.u) } : await this.ask({ p, act: 'pick', from, us: cs.map(c => c.u), n, text }); return a.u.map(u => cs.find(c => c.u === u)); }

  /* ---- 動き ---- */
  async awaken(p) { // 覚醒条件を満たした瞬間に、必ず覚醒する。ゲームが終わるまで戻らない
    const P = this.P[p], d = this.db[P.k], o = op1(d.aw); if (P.aw || !o) return;
    if (o.a === 'life' ? P.life <= o.n : o.a === 'stage' ? P.stage.length >= o.n : o.a === 'tdmg' ? P.tdmg >= o.n : o.a === 'used' && P.used) { P.aw = true; this.say(p, `${this.kn(P.k)}が覚醒した！`); await this.ev('awaken', { p, n: d.n2 || d.n }); }
  }
  async hit(p, to, n) { // p が to に n ダメージ
    if (n < 1) return; const T = this.P[to]; T.life = Math.max(0, T.life - n); if (to !== p) this.P[p].tdmg += n;
    this.say(p, `${to === p ? '自分' : this.names[to]}に${n}ダメージ（残りライフ${T.life}）`); await this.ev('hit', { p: to, n }); await this.awaken(to); await this.awaken(p);
  }
  async heal(p, n) {
    const P = this.P[p], d = this.db[P.k]; if ((P.aw ? d.p2 : d.p1) === 'noheal') return this.say(p, `${this.kn(P.k)}の永続効果で、ライフは回復しない`);
    const k = Math.min(n, LIFE_MAX - P.life); if (k < 1) return; P.life += k; this.say(p, `ライフを${k}回復（${P.life}）`); await this.ev('heal', { p, n: k });
  }
  move(at, n) { const b = this.mk; this.mk = Math.max(-TRACK_MAX, Math.min(TRACK_MAX, b + (at === 'K' ? n : -n))); if (this.mk !== b) this.say(-1, `ゆらぎが${ATN[at]}へ${Math.abs(this.mk - b)}動いた（${this.side() ? ATN[this.side()] + '舞台' : '均衡'}）`); }
  /* 共鳴召喚：舞台に置いて、ゆらぎを動かす。舞台が6体なら1体を捨て札にする（レストのカードでもよい） */
  async place(p, c) {
    const P = this.P[p], d = this.d(c); this.clean(c);
    if (d.t === 'X') { this.trash.push(c); return this.say(p, `${this.nm(c)}は舞台に置けず、捨て札になった`); }
    if (P.stage.length >= STAGE_MAX) { const [o] = await this.pick(p, 'stage', P.stage, 1, '舞台がいっぱいです。捨て札にする1体を選んでください'); P.stage.splice(P.stage.indexOf(o), 1); this.say(p, `${this.nm(o)}を捨て札にした`); this.toTrash(o); }
    P.stage.push(Object.assign(c, { rest: false })); this.fresh = c.u; this.say(p, `${this.nm(c)}を共鳴召喚`); this.move(d.at, d.no); await this.ev('summon', { p, id: c.id }); await this.awaken(p);
  }
  takeHand(p, us) { const P = this.P[p]; return us.map(u => P.hand.splice(P.hand.findIndex(c => c.u === u), 1)[0]); }
  async pay(p, n) { if (n < 1) return; const P = this.P[p]; for (const c of await this.pick(p, 'ene', P.ene, n, `使うエネルギーを${n}枚選んでください`)) { P.ene.splice(P.ene.indexOf(c), 1); this.toTrash(c); } }
  async run(p, fx, src) {
    const P = this.P[p], O = this.P[1 - p], grab = (Z, c) => Z.splice(Z.indexOf(c), 1)[0];
    for (const { a, n } of parseFx(fx).acts) {
      if (a === 'dmg') await this.hit(p, 1 - p, n);
      else if (a === 'self') await this.hit(p, p, n);
      else if (a === 'heal') await this.heal(p, n);
      else if (a === 'draw') this.drawN(p, n);
      else if (a === 'dis') { const L = await this.pick(p, 'hand', P.hand, n, `捨てる手札を${n}枚選んでください`); for (const c of L) { this.say(p, `${this.nm(c)}を捨てた`); this.toTrash(grab(P.hand, c)); } }
      else if (a === 'disdmg') { // 枚数を決めてから捨てて、その枚数だけダメージ
        const m = Math.min(n, P.hand.length), k = m > 1 ? (await this.ask({ p, act: 'choice', opts: Array.from({ length: m }, (_, i) => ({ v: i + 1, label: `${i + 1}枚` })), us: [], text: '手札を何枚捨てますか？（1枚につき1ダメージ）' })).v : m;
        const L = await this.pick(p, 'hand', P.hand, k, `捨てる手札を${k}枚選んでください`); for (const c of L) { this.say(p, `${this.nm(c)}を捨てた`); this.toTrash(grab(P.hand, c)); } await this.hit(p, 1 - p, L.length);
      }
      else if (a === 'tstage') for (const c of await this.pick(p, 'stage', P.stage, n, `捨て札にする自分のオートリカを${n}体選んでください`)) { this.say(p, `舞台の${this.nm(c)}を捨て札にした`); this.toTrash(grab(P.stage, c)); }
      else if (a === 'odis' || a === 'osteal') for (let i = 0; i < n && O.hand.length; i++) { const c = this.clean(O.hand.splice((this.rnd() * O.hand.length) | 0, 1)[0]); if (a === 'odis') { this.say(p, `${this.names[1 - p]}の${this.nm(c)}を捨てさせた`); this.toTrash(c); } else { this.say(p, `${this.names[1 - p]}の手札を1枚、自分の手札に加えた`); P.hand.push(c); } }
      else if (a === 'oene') for (const c of await this.pick(p, 'oene', O.ene, n, `捨てさせる相手のエネルギーを${n}枚選んでください`)) { this.say(p, `${this.names[1 - p]}のエネルギー${this.nm(c)}を捨てさせた`); this.toTrash(grab(O.ene, c)); }
      else if (a === 'enetop') for (let i = 0; i < n; i++) { const c = this.popDeck(); if (!c) break; this.say(p, this.d(c).t === 'X' ? `山札から${this.nm(c)}を公開。エネルギーに置けず捨て札になった` : `山札から${this.nm(c)}をエネルギーに置いた`); this.toEne(p, c); }
      else if (a === 'enehand') for (const c of await this.pick(p, 'hand', P.hand, n, `エネルギーに置く手札を${n}枚選んでください`)) { this.say(p, `${this.nm(c)}をエネルギーに置いた`); this.toEne(p, grab(P.hand, c)); }
      else if (a === 'enetrash') for (const c of await this.pick(p, 'trash', this.trash.filter(c => this.d(c).t !== 'X'), n, `エネルギーに置く捨て札を${n}枚選んでください`)) { this.say(p, `捨て札の${this.nm(c)}をエネルギーに置いた`); this.toEne(p, grab(this.trash, c)); }
      else if (a === 'untap') for (const c of await this.pick(p, 'stage', P.stage.filter(c => c.rest), n, 'アクティブにするオートリカを選んでください')) { c.rest = false; this.say(p, `${this.nm(c)}をアクティブにした`); }
      else if (a === 'attr') { const [c] = await this.pick(p, 'hand', P.hand.filter(c => !this.val(c).x), 1, '属性を変える手札を1枚選んでください'); if (c) { c.ma = this.val(c).at === 'K' ? 'C' : 'K'; this.say(p, '手札1枚の属性を変えた'); } }
      else if (a === 'num') { const [c] = await this.pick(p, 'hand', P.hand.filter(c => !this.val(c).x), 1, '数字を変える手札を1枚選んでください'); if (c) { const v = this.val(c).no, L = [v - 1, v + 1].filter(k => k >= 1 && k <= 6).map(k => ({ v: k, label: `${k} にする` })); c.mn = L.length === 1 ? L[0].v : (await this.ask({ p, act: 'choice', opts: L, us: [c.u], text: `${this.d(c).n}の数字（いま${v}）をどうしますか？` })).v; this.say(p, '手札1枚の数字を変えた'); } }
      else if (a === 'take') { const [c] = await this.pick(p, 'ostage', O.stage.filter(c => this.d(c).t !== 'G'), 1, '自分の舞台に移すオートリカを選んでください'); if (c) { this.say(p, `${this.names[1 - p]}の${this.nm(c)}を奪った`); await this.place(p, grab(O.stage, c)); } }
      else if (a === 'summon') { const L = P.hand.filter(c => !this.val(c).mod); const [c] = L.length ? await this.pick(p, 'hand', L, 1, '共鳴召喚する手札を1枚選んでください') : []; if (c) await this.place(p, grab(P.hand, c)); }
      else if (a === 'exile') { const i = P.stage.indexOf(src); if (i >= 0) { P.stage.splice(i, 1); this.out.push(src); this.say(p, `${this.nm(src)}をゲームから除外した`); } }
      else if (a === 'mk' || a === 'mc') this.move(a === 'mk' ? 'K' : 'C', n);
    }
  }
  async act(p, a) {
    const P = this.P[p];
    if (a.a === 'use') { const c = this.find(p, 'stage', a.s), e = this.effOf(c); c.rest = true; this.say(p, `${this.nm(c)}の${e.up ? '強化効果' : '効果'}`); await this.ev('use', { p, id: c.id }); await this.pay(p, e.cost); return this.run(p, e.fx, c); }
    if (a.a === 'kishi') { const e = this.kEff(p); P.rest = true; this.say(p, `機士 ${this.kn(P.k)}の効果`); await this.ev('use', { p, id: P.k }); await this.run(p, e.fx, null); P.used = true; return this.awaken(p); }
    const R = this.roles(p, a.u)[a.a], cs = this.takeHand(p, a.u), t = cs.map(c => { const v = this.val(c); return v.x ? 'X' : `${ATN[v.at]}${v.no}`; }).join('・');
    if (a.a === 'ene') { this.say(p, `エネルギー変換（${t}）`); await this.ev('ene', { p }); cs.forEach(c => this.toEne(p, c)); if (R.draw) this.drawN(p, 1); return; }
    if (a.a === 'atk') { this.say(p, `直接攻撃（${t}）`); await this.ev('atk', { p, n: R.dmg }); cs.forEach(c => this.toTrash(c)); await this.hit(p, 1 - p, R.dmg); if (R.heal) await this.heal(p, R.heal); return; }
    this.say(p, `共鳴（${t}）`); const put = cs.find(c => c.u === R.put); cs.filter(c => c !== put).forEach(c => this.toTrash(c)); await this.place(p, put);
  }
  judge() { const [a, b] = this.P.map(P => P.life <= 0); if (!a && !b) return false; this.winner = a && b ? 2 : a ? 1 : 0; this.reason = a && b ? '2人のライフが同時に0になった' : `${this.names[a ? 0 : 1]}のライフが0になった`; this.phase = '決着'; this.say(-1, this.reason); return true; }
  async play() {
    const f = this.first; this.drawN(f, 4); this.drawN(1 - f, 7); this.say(-1, `先攻は${this.names[f]}（${this.kn(this.P[f].k)}・速度${this.db[this.P[f].k].sp}）`); await this.ev('start');
    for (let p = f; ; p = 1 - p) {
      const P = this.P[p]; this.turn = p; if (p === f) this.round++;
      this.say(p, `― ${this.names[p]}のターン（${this.round}）―`); this.phase = 'スタート'; P.tdmg = 0; P.rest = false; P.stage.forEach(c => (c.rest = false)); await this.ev('turn', { p });
      this.phase = 'メイン';
      for (;;) { const a = await this.ask({ p, act: 'main', text: '行動を選んでください' }); if (a.a === 'end') break; await this.act(p, a); if (this.judge()) return this.ev('over'); }
      this.phase = 'エンド'; P.hand.forEach(c => { delete c.ma; delete c.mn; }); // 属性・数字の変更は、そのターンの間だけ
      if (P.hand.length > 3) for (const c of await this.pick(p, 'hand', P.hand, P.hand.length - 3, `手札が3枚になるように、${P.hand.length - 3}枚捨ててください`)) this.toTrash(P.hand.splice(P.hand.indexOf(c), 1)[0]);
      if (P.hand.length < 7) this.drawN(p, 7 - P.hand.length);
      if (P.ene.length > 7) for (const c of await this.pick(p, 'ene', P.ene, P.ene.length - 7, `エネルギーが7枚になるように、${P.ene.length - 7}枚捨ててください`)) this.toTrash(P.ene.splice(P.ene.indexOf(c), 1)[0]);
      await this.ev('end', { p });
      if (this.round >= 200) { this.winner = 2; this.reason = '200ターンたっても決着がつかなかった'; this.phase = '決着'; return this.ev('over'); }
    }
  }
}
