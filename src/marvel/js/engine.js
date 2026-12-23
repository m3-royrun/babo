/* まべるーむ — engine.js：対戦エンジン（画面とは独立）。
 * 効果コード： 「;」区切り。 能力（BLOCK など）か、 種類@場所[!][.いつ[対象]][{X}]:[条件&条件>]動き,動き/動き
 *   種類 trig 誘発・acti 起動・cacti 対抗起動・auto 常時 ／ 場所 field battle base hand retreat void ／ 「!」＝ターン1回
 *   {X} … 数字のところに X・X000 と書いた時の X の決め方（XDEF の表）
 *   動きは「,」（その後）か「/」（そうした場合：前ができた時だけ）でつなぐ。末尾の「?」＝してもよい。とちゅうに条件も書ける
 *   [対象] は「.」区切りの印（FILT の表）。 例 trig@field.call:prune[o.p4000.b]?
 * 選択はすべて ask() を通り、答え（番号）を順に記録する。
 * 同じ種（seed）と答えを入れ直すと同じ試合になるので、「1手戻す」と「再開」に使う。 */
const TYPEN = { trig: '誘発', acti: '起動', cacti: '対抗起動', auto: '常時' };
const ZONEN = { field: 'フィールド', battle: 'バトル', base: 'ベース', hand: '手札', retreat: 'リトリート', void: 'ヴォイド' };
const TIMING = { call: 'コールされて場に出た時', enter: '場に出た時', atk: '攻撃する時', atkd: '攻撃された時', hit: 'ウィークネスへの攻撃に成功した時', win: 'バトルに勝った時', awin: '攻撃してバトルに勝った時', lose: 'バトルに負けた時', ret: 'リトリートに置かれた時', void: 'リトリートからヴォイドに置かれた時', start: '自分のターンが始まった時', end: '自分のターンが終わる時', ocall: '自分の［対象］がコールされて場に出た時', oenter: '自分の［対象］が場に出た時', oatk: '自分の［対象］が攻撃する時', ohit: '自分の［対象］がウィークネスへの攻撃に成功した時', owin: '自分の［対象］がバトルに勝った時', olose: '自分の［対象］がバトルに負けた時', oboth: '自分の［対象］が相打ちになった時', pcall: '相手の［対象］がコールされて場に出た時', penter: '相手の［対象］が場に出た時', patk: '相手の［対象］が攻撃する時', phit: '相手の［対象］がウィークネスへの攻撃に成功した時', pwin: '相手の［対象］がバトルに勝った時', plose: '相手の［対象］がバトルに負けた時', pboth: '相手の［対象］が相打ちになった時' };
const XDEF = { cost: 'コールのためにリトリートした枚数', pow: 'このカードのパワー', itl: '直前に選んだカードのレベル', hand: '自分の手札の枚数', grave: '自分のリトリートの枚数', n: '自分の［対象］の枚数（n[t.s]＝ベースのセットカード）' };
const FILT = { o: '相手の', b: 'バトルの', s: 'ベースの', x: 'このカード以外の', l3: 'Lv3以下の', g4: 'Lv4以上の', e1: 'Lv1の', p4000: 'パワー4000以下の', q5000: 'パワー5000以上の', '#Human': '特徴【Human】を持つ（#A+B はどちらか）', '=Ultron': '名前に【Ultron】を含む', cR: '赤の（RYBGPO）', ne: '効果を持たない', t: 'セットカード', A: 'カード（セットカードも）', a: 'すべて', n2: '2枚まで', me: 'このカード', it: '直前に選んだカード', host: 'このカードを付けているキャラ', w: '相手が選ぶ' };
const CONDN = {
  own: (n, f) => `自分の${descF(f)}が${n || 1}枚以上いる`, opp: (n, f) => `相手の${descF(f)}が${n || 1}枚以上いる`, only: (n, f) => `自分のフィールドに${descF(f)}だけがいる`, less: (n, f) => `自分の${descF(f)}が相手より少ない`, moreo: (n, f) => `自分の${descF(f)}が相手より多い`,
  nhand: n => `自分の手札が${n}枚以上`, ohand: n => `相手の手札が${n}枚以上`, odd: () => '自分の手札が奇数', inre: (n, f) => `自分のリトリートに${descF(f)}が${n || 1}枚以上`, tl: n => `自分のラッシュポイントが${n}枚以上`, otl: n => `相手のラッシュポイントが${n}枚以上`,
  atb: () => 'このカードがバトルにいる', myturn: () => '自分のターン中', mine: () => 'このカードの持ち主が自分', pw: n => `このカードのパワーが${n}以上`,
};
const KWN = { COUNTER: 'カウンター', BLOCK: 'ブロック', DOUBLE: 'ダブルアタック', ASSAULT: 'アサルト', AIR: 'エアストライク', UNIQUE: 'ユニーク', QUICK: 'クイックアタック', ONSL: 'オンスロート' };
const pm = n => (/^-/.test(n) ? n : '+' + n);
const STATN = { spow: (n, f) => `${descF(f)}のパワー${pm(n)}`, srng: (n, f) => `${descF(f)}のレンジ${pm(n)}`, slv: (n, f) => `${descF(f)}のレベル${pm(n)}`, ...Object.fromEntries(Object.entries(KWN).map(([k, v]) => ['skw' + k, (n, f) => `${descF(f)}は【${v}】を得る`])) };
const inZ = f => (/(^|\.)b(\.|$)/.test(f) ? 'バトル' : /(^|\.)s(\.|$)/.test(f) ? 'ベース' : 'フィールド');
const ACTN = {
  pow: (n, f) => `このターン中、${descF(f)}のパワー${pm(n)}`, rng: (n, f) => `このターン中、${descF(f)}のレンジ${pm(n)}`, lv: (n, f) => `このターン中、${descF(f)}のレベル${pm(n)}`, again: (n, f) => `このターン中、${descF(f)}は2回目の攻撃ができる${+n === 1 ? '（キャラだけ）' : ''}`, noatk: (n, f) => `このターン中、${descF(f)}は攻撃できない`, ...Object.fromEntries(Object.entries(KWN).map(([k, v]) => ['kw' + k, (n, f) => `このターン中、${descF(f)}は【${v}】を得る`])),
  ret: (n, f) => `${descF(f)}をリトリートする`, prune: (n, f) => `${descF(f)}をヴォイドへ送る`, hand: (n, f) => `${descF(f)}を手札に戻す`, mvb: (n, f) => `${descF(f)}をバトルへ移す`, mvs: (n, f) => `${descF(f)}をベースへ移す`, mvself: () => 'このカードをバトルとベースの間で1回移す', gives: () => 'このカードを相手のベースへ移す', attach: (n, f) => `このカードを${descF(f)}に付ける`,
  draw: n => `${n || 1}枚引く`, disc: (n, f) => `手札の${descF(f.replace(/(^|\.)V(?=\.|$)/, '') || 'A')}を${n || 1}枚${/(^|\.)V(\.|$)/.test(f) ? 'ヴォイドへ送る' : '捨てる'}`, odisc: n => `相手は手札を${n || 1}枚捨てる`, selfdisc: () => 'このカードを手札から捨てる', mill: (n, f) => `自分のデッキの${/D/.test(f) ? '下' : '上'}から${n || 1}枚を${/V/.test(f) ? 'ヴォイドへ送る' : '捨てる'}`, omill: (n, f) => `相手のデッキの${/D/.test(f) ? '下' : '上'}から${n || 1}枚を${/V/.test(f) ? 'ヴォイドへ送る' : '捨てる'}`,
  pgr: (n, f) => `リトリートの${descF(f)}をヴォイドへ送る`, rec: (n, f) => `リトリートの${descF(f)}を手札に加える`, recvo: (n, f) => `ヴォイドの${descF(f)}を手札に加える`, sum: (n, f) => `手札の${descF(f.replace(/(^|\.)[bs](?=\.|$)/, ''))}を${inZ(f)}に置く`, sumre: (n, f) => `リトリートの${descF(f.replace(/(^|\.)[bs](?=\.|$)/, ''))}を${inZ(f)}に置く`, sumvo: (n, f) => `ヴォイドの${descF(f.replace(/(^|\.)[bs](?=\.|$)/, ''))}を${inZ(f)}に置く`,
  selfin: (n, f) => `このカードを${inZ(f)}に置く`, setdeck: n => `自分のデッキの上から${n || 1}枚を裏向きでベースに置く`, sethand: (n, f) => `手札の${descF(f)}を裏向きでベースに置く`, setme: (n, f) => `${descF(f)}を裏向きでベースに置く`, point: n => `ラッシュポイントを${n || 1}枚タイムラインに置く`, shuffle: () => 'デッキをシャッフルする',
};
/* ---- 対象の印 ---- */
const NUMX = '(\\d+|X000|X00|X)', FTOK = [[new RegExp(`^([lgepq])${NUMX}$`), m => [m[1], m[2]]], [/^n(\d+)$/, m => ['n', +m[1]]], [/^c([RYBGPO]+)$/, m => ['c', m[1]]], [/^#(.+)$/, m => ['#', m[1].split('+').map(nk)]], [/^=(.+)$/, m => ['=', m[1].split('+').map(nk)]], [/^(o|b|s|x|t|A|a|me|it|host|ne|w|V|D)$/, m => [m[1], 1]]];
const pfm = new Map();
function parseF(s) { let f = pfm.get(s); if (!f) { f = parseF0(s); pfm.set(s, f); } return f; }
function parseF0(s) {
  const f = {}; for (const t of String(s || '').split('.').filter(Boolean)) { let ok = 0; for (const [re, g] of FTOK) { const m = re.exec(t); if (m) { const [k, v] = g(m); f[k] = v; ok = 1; break; } } if (!ok) f.bad = t; } return f;
}
function descF(s) {
  const f = parseF(s); if (f.me) return 'このカード'; if (f.it) return '選んだカード'; if (f.host) return 'このカードを付けているキャラ';
  return [f.o ? '相手の' : '', f.b ? 'バトルの' : f.s ? 'ベースの' : '', f.x ? 'このカード以外の' : '', f['#'] ? `特徴【${f['#'].join('】か【')}】を持つ` : '', f['='] ? `名前に【${f['='].join('】か【')}】を含む` : '', f.l != null ? `Lv${f.l}以下の` : '', f.g != null ? `Lv${f.g}以上の` : '', f.e != null ? `Lv${f.e}の` : '', f.p != null ? `パワー${f.p}以下の` : '', f.q != null ? `パワー${f.q}以上の` : '', f.ne ? '効果を持たない' : '', f.c ? `${[...f.c].map(c => COLN[c]).join('か')}の` : '', f.t ? 'セットカード' : f.A ? 'カード' : 'キャラ', f.a ? 'すべて' : f.n ? `${f.n}枚` : '', f.w ? '（相手が選ぶ）' : ''].join('');
}
const TOK = new RegExp(`^(!?)([A-Za-z]+?)(?:\\[([^\\]]*)\\])?(-?${NUMX})?(\\?)?$`);
const readTok = s => { const m = TOK.exec(s); return m ? { no: !!m[1], a: m[2], f: m[3] || '', n: m[4] ?? '', may: !!m[6] } : { a: s, f: '', n: '', bad: 1 }; };
const fxCache = new Map(), FXRE = /^(trig|acti|cacti|auto)@([a-z]+)(!?)(?:\.([a-z]+)(?:\[([^\]]*)\])?)?(?:\{([^}]*)\})?:(.*)$/;
function parseFx(s) {
  if (!s) return []; if (fxCache.has(s)) return fxCache.get(s);
  const out = s.split(';').map(x => x.trim()).filter(Boolean).map(part => {
    if (KWN[part]) return { ty: 'kw', a: part, z: 'field', conds: [], steps: [] };
    const m = FXRE.exec(part); if (!m) return { ty: '', bad: part, conds: [], steps: [] };
    let conds = [], body = m[7]; const i = body.indexOf('>'); if (i >= 0) { conds = body.slice(0, i).split('&').filter(Boolean).map(readTok); body = body.slice(i + 1); }
    const steps = []; let cur = '', sep = ',', d = 0;
    for (const ch of body + ',') { if (ch === '[') d++; if (ch === ']') d--; if (!d && (ch === ',' || ch === '/')) { if (cur) steps.push({ ...readTok(cur.trim()), sep }); sep = ch; cur = ''; } else cur += ch; }
    return { ty: m[1], z: m[2], once: !!m[3], t: m[4] || '', tf: m[5] || '', x: m[6] || '', conds, steps };
  });
  fxCache.set(s, out); return out;
}
function fxErrors(s) {
  const e = [], F = f => { const x = parseF(f).bad; if (x) e.push(`対象の印「${x}」はありません`); };
  for (const f of parseFx(s)) {
    if (f.ty === 'kw') continue; if (f.bad) { e.push(`「${f.bad.slice(0, 40)}」が読めません`); continue; }
    if (!ZONEN[f.z]) e.push(`場所「${f.z}」はありません`); if (f.ty === 'trig' ? !TIMING[f.t] : f.t) e.push(f.ty === 'trig' ? `いつ「${f.t}」はありません` : '「いつ」は誘発（trig）だけです'); F(f.tf);
    const x = f.x && readTok(f.x); if (x && !XDEF[x.a]) e.push(`X「${f.x}」はありません`); if (x) F(x.f);
    for (const c of f.conds) { if (!CONDN[c.a]) e.push(`条件「${c.a}」はありません`); F(c.f); }
    if (!f.steps.length) e.push('動きがありません');
    for (const c of f.steps) { if (!Object.hasOwn(f.ty === 'auto' ? STATN : { ...CONDN, ...ACTN }, c.a)) e.push(`動き「${c.a}」は${f.ty === 'auto' ? '常時では' : ''}使えません`); F(c.f); }
  }
  return e;
}
const descStep = (k, tb) => (tb === ACTN && CONDN[k.a] ? CONDN[k.a](k.n, k.f) + (k.no ? 'でない' : '') : tb[k.a] ? tb[k.a](k.n, k.f) : k.a) + (k.may ? '（してもよい）' : '');
function descFx(c) {
  return parseFx(c.fx).map(f => {
    if (f.ty === 'kw') return `【${KWN[f.a]}】`; if (!f.ty) return f.bad;
    const cs = f.conds.map(k => (CONDN[k.a] ? CONDN[k.a](k.n, k.f) : k.a) + (k.no ? 'でない' : '')).join('・'), x = f.x && readTok(f.x);
    return `${TYPEN[f.ty]}【${ZONEN[f.z] || f.z}${f.once ? '・ターン1回' : ''}】：` + (f.t ? String(TIMING[f.t] || f.t).replace('［対象］', descF(f.tf)) + '、' : '') + (cs ? `${cs}なら、` : '') + f.steps.map((k, i) => (i ? (k.sep === '/' ? '。そうした（そうである）場合、' : '。その後、') : '') + descStep(k, f.ty === 'auto' ? STATN : ACTN)).join('') + (x ? `（X＝${String(XDEF[x.a] || '').replace('［対象］', descF(x.f)).replace(/（n.*/, '')}）` : '');
  });
}
class GameOver extends Error {}
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const PHN = ['ドロー', 'アクション', 'バトル', 'カウンター', 'エンド'];
const FLD = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], BT = [0, 1, 2, 3], BS = [4, 5, 6, 7, 8, 9], WIN_N = 9, HAND_N = 9;
const STEP = [0, 1, 1, 2], distOf = (l, l2) => STEP[l] + STEP[l2] + 1; // レンジ：フロント→フロント＝1、ウィングは＋1、バックは＋2
class Game {
  // cfg: {decks:[{番号:枚数},…], names, seed, first?}   io: {ask(req)→番号, ev(種類)}
  constructor(cfg, db, io) {
    this.db = db; this.io = io; this.names = cfg.names; this.rand = rng(cfg.seed);
    this.round = 0; this.phase = 'じゅんび'; this.turn = 0; this.bt = null; this.log = []; this.winner = null; this.reason = ''; this.fresh = null; this.once = new Set(); this.depth = 0; this.calls = 0;
    let u = 1;
    this.P = cfg.decks.map((d, o) => ({ deck: this.shuffle(Object.keys(d).sort().flatMap(id => Array.from({ length: d[id] }, () => ({ u: u++, id, o })))), hand: [], grave: [], void: [], tl: 0, line: FLD.map(() => null) }));
    this.first = cfg.first === 0 || cfg.first === 1 ? cfg.first : this.rand() < 0.5 ? 0 : 1;
  }
  shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(this.rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  d(c) { return this.db[c.id]; }
  nm(c) { return `《${this.d(c).n}》`; }
  say(t, p = -1) { this.log.push({ t, p, r: this.round }); }
  order() { return [this.turn, 1 - this.turn]; }
  at(p, l) { return this.P[p].line[l]; }
  ch(p, l) { const s = this.P[p].line[l]; return s && !s.set ? s : null; } // 表のキャラ
  ev(k, d) { return this.io.ev ? this.io.ev(k, d) : undefined; }
  async ask(p, act, text, opts, extra = {}) {
    if (!opts.length) return null; if (opts.length === 1 && !extra.force) return opts[0];
    const i = await this.io.ask({ p, act, text, opts, ...extra }); if (!opts[i]) throw new Error('bad answer'); return opts[i];
  }
  async may(p, act, text, opts, no = 'しない', extra = {}) { if (!opts.length) return null; const o = await this.ask(p, act, text, [...opts, { k: 'no', label: no }], extra); return o.k === 'no' ? null : o; }
  take(a, c) { const i = a.indexOf(c); if (i >= 0) a.splice(i, 1); return c; }
  find(c) { if (c) for (const p of [0, 1]) { const l = this.P[p].line.findIndex(s => s && (s.c === c || s.un.includes(c))); if (l >= 0) return { p, l, un: this.P[p].line[l].c !== c }; } return null; }
  free(p, z) { return (z === 'b' ? BT : z === 's' ? BS : FLD).filter(l => !this.P[p].line[l]); }
  /* 置ける場所：バトルの空き＋ベース（空きが何か所あっても1つとして出す） */
  spots(p, z = '') { return [...(z === 's' ? [] : this.free(p, 'b')), ...(z === 'b' ? [] : this.free(p, 's').slice(0, 1))]; }

  /* ---- 条件・数値 ---- */
  num(v, x) { const s = String(v), g = s[0] === '-' ? -1 : 1, m = /X(0*)$/.exec(s); return m ? g * (x?.X || 0) * 10 ** m[1].length : +s || 0; }
  hit(c, F, x = {}, at = null) { // カード c が対象の印に合うか。at = 場の位置（いまのパワー・レベル、表か裏かを見る時）
    const d = this.d(c), s = at && this.at(at.p, at.l), N = v => this.num(v, x); if (F.x && c === x.c) return false;
    if (s) { if (F.t ? !s.set : s.set && !F.A) return false; if (F.b && !isB(at.l)) return false; if (F.s && isB(at.l)) return false; if (s.set) return !(F['#'] || F['='] || F.c || F.p != null || F.q != null || F.ne); } else if (F.t) return false;
    const pw = s ? this.pw(at.p, at.l) : d.pow, lv = s ? this.lv(at.p, at.l) : d.cost, T = tagsOf(d).map(nk), nm = nk(charName(d.n)), full = nk(d.n);
    return !(F.l != null && lv > N(F.l)) && !(F.g != null && lv < N(F.g)) && !(F.e != null && lv !== N(F.e)) && !(F.p != null && pw > N(F.p)) && !(F.q != null && pw < N(F.q)) && !(F.c && ![...F.c].some(k => d.c.includes(k))) && !(F['#'] && !F['#'].some(t => T.includes(t))) && !(F['='] && !F['='].some(t => nm.includes(t) || full.includes(t))) && !(F.ne && (d.fx || d.hasfx));
  }
  field(p, F, x) { return FLD.filter(l => { const s = this.at(p, l); return s && this.hit(s.c, F, x, { p, l }); }); }
  cond(k, x) {
    const P = this.P[x.p], O = this.P[1 - x.p], N = this.num(k.n || 0, x), F = parseF(k.f), at = this.find(x.c);
    const v = (() => { switch (k.a) {
      case 'own': return this.field(x.p, F, x).length >= (N || 1); case 'opp': return this.field(1 - x.p, F, x).length >= (N || 1);
      case 'only': { const L = this.field(x.p, {}, x); return L.length > 0 && L.length === this.field(x.p, F, x).length; }
      case 'less': return this.field(x.p, F, x).length < this.field(1 - x.p, F, x).length; case 'moreo': return this.field(x.p, F, x).length > this.field(1 - x.p, F, x).length;
      case 'nhand': return P.hand.length >= N; case 'ohand': return O.hand.length >= N; case 'odd': return P.hand.length % 2 === 1; case 'inre': return P.grave.filter(c => this.hit(c, F, x)).length >= (N || 1);
      case 'tl': return P.tl >= N; case 'otl': return O.tl >= N; case 'atb': return !!at && isB(at.l); case 'myturn': return this.turn === x.p; case 'mine': return x.c.o === x.p; case 'pw': return !!at && this.pw(at.p, at.l) >= N;
    } return false; })();
    return k.no ? !v : v;
  }
  ok(f, x) { return f.conds.every(c => this.cond(c, x)); }
  setX(f, x) { // X を決める
    if (!f.x) return x; const k = readTok(f.x), P = this.P[x.p], at = this.find(x.c);
    x.X = k.a === 'cost' ? x.cost || 0 : k.a === 'pow' ? (at ? this.pw(at.p, at.l) : this.d(x.c).pow) : k.a === 'hand' ? P.hand.length : k.a === 'grave' ? P.grave.length : k.a === 'n' ? this.field(x.p, parseF(k.f), x).length : k.a === 'itl' ? x.itl ?? 0 : 0; return x;
  }
  inZone(z, l) { return z === 'field' || (z === 'battle' ? isB(l) : z === 'base' ? !isB(l) : false); }
  /* 効果が働いているカード：場の表のキャラと、付いているカード */
  srcs(p, z = 'field') { return FLD.flatMap(l => { const s = this.at(p, l); return !s || s.set || !this.inZone(z, l) ? [] : [s.c, ...s.un]; }); }
  /* 常時の効果をあつめる：fn(効果の1つ, x, 出しているカード) */
  autos(fn) { for (const p of [0, 1]) for (const l of FLD) { const s = this.at(p, l); if (!s || s.set) continue; for (const c of [s.c, ...s.un]) for (const f of parseFx(this.d(c).fx)) if (f.ty === 'auto' && this.inZone(f.z, l)) { const x = this.setX(f, { p, c }); if (this.ok(f, x)) for (const k of f.steps) fn(k, x, s, c); } } }
  stat(p, l, key) {
    const s = this.at(p, l), at = { p, l }; let v = 0; if (!s || s.set) return 0; if (this.deep > 1) return 0; this.deep = (this.deep || 0) + 1; // 「パワー◯以上がいる場合」どうしで堂々めぐりしないように
    this.autos((k, x, h, c) => { if (k.a !== key) return; const F = parseF(k.f); if (F.me ? c === s.c : F.host ? h === s && c !== s.c : (F.o ? p !== x.p : p === x.p) && this.hit(s.c, F, x, at)) v += k.n === '' ? 1 : this.num(k.n, x); });
    this.deep--; return v;
  }
  pw(p, l) { const s = this.ch(p, l); return s ? Math.max(0, this.d(s.c).pow + (s.tmp.pow || 0) + this.stat(p, l, 'spow')) : 0; }
  rg(p, l) { const s = this.ch(p, l); return s ? Math.max(0, this.d(s.c).rg + (s.tmp.rng || 0) + this.stat(p, l, 'srng')) : 0; }
  lv(p, l) { const s = this.at(p, l); return !s ? 0 : s.set ? 1 : Math.max(0, this.d(s.c).cost + (s.tmp.lv || 0) + this.stat(p, l, 'slv')); }
  kw(p, l, k) { const s = this.ch(p, l); return !!s && (parseFx(this.d(s.c).fx).some(f => f.ty === 'kw' && f.a === k) || !!s.tmp['kw' + k] || this.stat(p, l, 'skw' + k) > 0); }
  hkw(c, k) { return parseFx(this.d(c).fx).some(f => f.ty === 'kw' && f.a === k); }

  /* ---- 効果の発動 ---- */
  // カード c 自身の「いつ」。l … その時にいた場所（なければ場所は見ない）
  async fire(t, p, c, more = {}, l = null) {
    if (this.depth > 10) return;
    for (const [i, f] of parseFx(this.d(c).fx).entries()) if (f.ty === 'trig' && f.t === t && (l === null || !['battle', 'base'].includes(f.z) || this.inZone(f.z, l))) await this.runFx(f, { p, c, it: null, ...more }, c.u + ':' + i);
  }
  // 「自分の○○が」「相手の○○が」。c … できごとの起きたカード（持ち主側 p）
  async fireAll(t, p, c, at) {
    if (this.depth > 10) return;
    for (const q of this.order()) { const w = (q === p ? 'o' : 'p') + t, P = this.P[q];
      for (const [z, L] of [['field', this.srcs(q)], ['hand', P.hand.slice()], ['retreat', P.grave.slice()], ['void', P.void.slice()]]) for (const s of L) for (const [i, f] of parseFx(this.d(s).fx).entries()) {
        if (f.ty !== 'trig' || f.t !== w) continue; const loc = z === 'field' && this.find(s); if (z === 'field' ? !loc || !this.inZone(f.z, loc.l) : f.z !== z) continue;
        const x = { p: q, c: s, it: c }; if (!this.hit(c, parseF(f.tf), x, at && this.at(at.p, at.l)?.c === c ? at : null)) continue; await this.runFx(f, x, s.u + ':' + i);
      } }
  }
  async turnFire(t, p) { for (const c of this.srcs(p)) { const a = this.find(c); if (a && a.p === p) await this.fire(t, p, c, {}, a.l); } }
  async runFx(f, x, key) {
    if (f.once && this.once.has(key)) return false; this.setX(f, x); if (!this.ok(f, x)) return false;
    const k0 = f.steps[0]; if (['hand', 'retreat', 'void'].includes(f.z) && !this.can(k0, x)) return false;
    if (f.once && !k0.may) this.once.add(key);
    this.depth++; let ok = true, did = false;
    for (const [i, k] of f.steps.entries()) {
      if (k.sep === '/' && !ok) continue; const n = this.log.length; ok = await this.step(k, x); if (ok && !did && !CONDN[k.a]) { did = true; if (f.once) this.once.add(key); this.log.splice(n, 0, { t: `${this.nm(x.c)}の効果`, p: x.p, r: this.round }); await this.ev('note', { m: `${this.nm(x.c)}の効果` }); }
      if (f.x && readTok(f.x).a === 'itl') this.setX(f, x); if (i < f.steps.length - 1 || ok) await this.sweep();
    }
    this.depth--; await this.ev('fx'); return did;
  }
  lab(p, l) { const s = this.at(p, l); return { k: 'line', p, l, c: s.c, label: s.set ? 'セットカード' : `${this.d(s.c).n}（${this.pw(p, l)}）` }; }
  // 場のカードを選ぶ → [{p,l,c}]
  async pick(k, x, text, bad = '') {
    const F = parseF(k.f), q = F.o ? 1 - x.p : x.p, by = F.w ? 1 - x.p : x.p;
    if (F.me || F.it || F.host) { const at = this.find(F.it ? x.it : x.c); return at && (F.host ? at.un : !at.un) ? [{ p: at.p, l: at.l, c: this.at(at.p, at.l).c }] : []; }
    const list = () => this.field(q, F, x).map(l => this.lab(q, l)); if (F.a) return k.may && !(await this.yes(k, x, text)) ? [] : list();
    const out = [], max = F.n || 1;
    while (out.length < max) {
      const L = list().filter(o => !out.some(y => y.c === o.c)); if (!L.length) break; const t = `${this.nm(x.c)}：${text}${max > 1 ? `（あと${max - out.length}枚）` : ''}`;
      const o = k.may && !out.length ? await this.may(by, 'tgt', t, L, 'しない', { bad }) : await this.ask(by, 'tgt', t, L, { bad, force: L.length > 1 }); if (!o) break; out.push(o);
    }
    return out;
  }
  // 手札・リトリートなどのカードを選ぶ → カードの並び
  async pickC(p, pool, F, k, x, text, max = 1, may = k.may) {
    const out = [];
    while (out.length < max) {
      const L = pool.filter(c => !out.includes(c) && this.hit(c, F, x)).map(c => ({ k: pool === this.P[p].hand ? 'hand' : 'card', u: c.u, c, label: this.d(c).n })); if (!L.length) break;
      const t = `${this.nm(x.c)}：${text}${max > 1 ? `（あと${max - out.length}枚）` : ''}`, o = may && !out.length ? await this.may(p, 'card', t, L, 'しない', { bad: k.a }) : await this.ask(p, 'card', t, L, { bad: k.a, force: L.length > 1 }); if (!o) break; out.push(o.c);
    }
    return out;
  }
  async yes(k, x, text) { return !k.may || (await this.ask(x.p, 'yn', `${this.nm(x.c)}：${text}`, [{ k: 'yes', label: 'する' }, { k: 'no', label: 'しない' }], { bad: k.a })).k === 'yes'; }
  /* 動きの1つ目ができるか（できない起動をボタンに出さない・手札の誘発で聞かない） */
  can(k, x) {
    const F = parseF(k.f), P = this.P[x.p], n = this.num(k.n || 1, x), any = f => this.field(f.o ? 1 - x.p : x.p, f, x).length > 0, at = this.find(x.c), z = F.b ? 'b' : F.s ? 's' : '';
    switch (k.a) {
      case 'disc': return P.hand.filter(c => this.hit(c, { ...F, A: 1 }, x)).length >= n; case 'odisc': return this.P[1 - x.p].hand.length > 0;
      case 'sum': return P.hand.some(c => this.hit(c, { ...F, b: 0, s: 0 }, x) && this.uniOk(x.p, c)) && this.spots(x.p, z).length > 0; case 'sumre': case 'sumvo': return P[k.a === 'sumre' ? 'grave' : 'void'].some(c => this.hit(c, { ...F, b: 0, s: 0 }, x) && this.uniOk(x.p, c)) && this.spots(x.p, z).length > 0;
      case 'rec': return P.grave.some(c => this.hit(c, F, x)); case 'recvo': return P.void.some(c => this.hit(c, F, x)); case 'pgr': return this.P[F.o ? 1 - x.p : x.p].grave.some(c => this.hit(c, { ...F, o: 0 }, x));
      case 'selfin': return this.spots(x.p, z).length > 0 && this.uniOk(x.p, x.c); case 'mvself': return !!at && !at.un && this.free(at.p, isB(at.l) ? 's' : 'b').length > 0; case 'setdeck': case 'sethand': return this.free(x.p, 's').length > 0;
      case 'attach': return this.field(x.p, F, x).some(l => this.at(x.p, l).c !== x.c); case 'gives': return !!at && this.free(1 - at.p, 's').length > 0;
      case 'mvb': case 'mvs': if (F.me) return true; return any(F) && this.free(F.o ? 1 - x.p : x.p, k.a[2]).length > 0;
    }
    if (F.me) return !!at || k.a === 'selfdisc'; if (F.it) return !!x.it; if (F.host) return !!at?.un;
    return ['pow', 'rng', 'lv', 'again', 'noatk', 'ret', 'prune', 'hand'].includes(k.a) || /^kw/.test(k.a) ? any(F) : true;
  }
  // 動きを1つ行う。できたら true（「そうした場合」の判定に使う）
  async step(k, x) {
    const { p, c } = x, q = 1 - p, P = this.P[p], O = this.P[q], n = Math.abs(this.num(k.n || 1, x)), v = this.num(k.n, x), F = parseF(k.f), T = (t, b) => this.pick(k, x, t, b), it = L => { if (L.length) { x.it = L[L.length - 1].c; } return L.length > 0; }, z = F.b ? 'b' : F.s ? 's' : '';
    if (CONDN[k.a]) return this.cond(k, x);
    if (/^kw/.test(k.a)) { const L = await T(`【${KWN[k.a.slice(2)]}】を得るキャラを選んでください`); for (const o of L) { this.at(o.p, o.l).tmp[k.a] = 1; this.say(`${this.nm(o.c)}：このターン中、【${KWN[k.a.slice(2)]}】`, o.p); } return it(L); }
    switch (k.a) {
      case 'pow': case 'rng': case 'lv': { const w = { pow: 'パワー', rng: 'レンジ', lv: 'レベル' }[k.a], L = await T(`${w}${v < 0 ? '' : '+'}${v}するキャラを選んでください`, v < 0 ? (k.a === 'pow' ? 'dmg' + -v : 'weak') : ''); for (const o of L) { const s = this.at(o.p, o.l); if (s.set) continue; s.tmp[k.a] = (s.tmp[k.a] || 0) + v; this.say(`${this.nm(o.c)}の${w}${v < 0 ? '' : '+'}${v}`, o.p); } return it(L); }
      case 'again': { const L = await T('2回目の攻撃ができるキャラを選んでください'); for (const o of L) { this.at(o.p, o.l).tmp.again = n; this.say(`${this.nm(o.c)}：このターン、2回目の攻撃ができる${n === 1 ? '（キャラだけ）' : ''}`, o.p); } return it(L); }
      case 'noatk': { const L = await T('攻撃できなくするキャラを選んでください', 'weak'); for (const o of L) { this.at(o.p, o.l).tmp.noatk = 1; this.say(`${this.nm(o.c)}：このターン中、攻撃できない`, o.p); } return it(L); }
      case 'ret': case 'prune': case 'hand': { const L = await T({ ret: 'リトリートするカードを選んでください', prune: 'ヴォイドへ送るカードを選んでください', hand: '手札に戻すカードを選んでください' }[k.a], 'kill'); if (L.length) x.itl = this.lv(L[0].p, L[0].l); it(L); for (const o of L) await this.leave(o.p, o.l, { ret: 'grave', prune: 'void', hand: 'hand' }[k.a]); return L.length > 0; }
      case 'mvb': case 'mvs': { const L = await T(`${k.a === 'mvb' ? 'バトル' : 'ベース'}へ移すキャラを選んでください`, k.a === 'mvs' ? 'kill' : ''); let r = false; for (const o of L) if (await this.move(o.p, o.l, k.a[2], p)) r = true; it(L); return r; }
      case 'mvself': { const at = this.find(c); if (!at || at.un || !this.can(k, x) || !(await this.yes(k, x, 'このカードを移しますか？'))) return false; return this.move(at.p, at.l, isB(at.l) ? 's' : 'b', p); }
      case 'gives': { const at = this.find(c), l2 = at && this.free(1 - at.p, 's')[0]; if (!at || at.un || l2 === undefined || !(await this.yes(k, x, 'このカードを相手のベースへ移しますか？'))) return false; const s = this.at(at.p, at.l); this.P[at.p].line[at.l] = null; this.P[1 - at.p].line[l2] = s; s.in = this.round; this.say(`${this.nm(c)}を${this.names[1 - at.p]}のベースへ移した`, p); await this.ev('place', {}); return true; }
      case 'attach': {
        const L = (await this.pick({ ...k, f: k.f }, { ...x }, 'このカードを付けるキャラを選んでください')).filter(o => o.c !== c); if (!L.length) return false; const s = this.at(L[0].p, L[0].l), at = this.find(c);
        if (at) { const h = this.at(at.p, at.l); if (at.un) this.take(h.un, c); else { this.P[at.p].line[at.l] = null; s.un.push(...h.un); } } else for (const R of this.P) { this.take(R.hand, c); this.take(R.grave, c); this.take(R.void, c); }
        s.un.push(c); x.it = s.c; this.say(`${this.nm(c)}を${this.nm(s.c)}に付けた`, p); await this.ev('place', {}); return true;
      }
      case 'draw': if (!(await this.yes(k, x, `${n}枚引きますか？`))) return false; return this.draw(p, n) > 0;
      case 'selfdisc': if (!P.hand.includes(c) || !(await this.yes(k, x, 'このカードを手札から捨てますか？'))) return false; this.take(P.hand, c); P.grave.push(c); this.say(`${this.names[p]}：${this.nm(c)}を捨てた`, p); return true;
      case 'disc': { const m = Math.min(n, P.hand.length); if (n < 99 && P.hand.filter(h => this.hit(h, { ...F, A: 1 }, x)).length < n) return false; if (!m) return false; const L = n >= 99 ? P.hand.slice() : await this.pickC(p, P.hand, { ...F, A: 1 }, k, x, F.V ? 'ヴォイドへ送る手札を選んでください' : '捨てる手札を選んでください', m); if (!L.length) return false; for (const h of L) { this.take(P.hand, h); P[F.V ? 'void' : 'grave'].push(h); } x.it = L[L.length - 1]; x.itl = this.d(L[0]).cost; this.say(`${this.names[p]}：${L.map(h => this.nm(h)).join('')}を${F.V ? 'ヴォイドへ送った' : '捨てた'}`, p); return true; }
      case 'odisc': { let r = false; for (let i = 0; i < n && O.hand.length; i++) { const o = await this.ask(q, 'card', `${this.nm(c)}：捨てる手札を選んでください`, O.hand.map(h => ({ k: 'hand', u: h.u, c: h, label: this.d(h).n })), { bad: 'disc' }); O.grave.push(this.take(O.hand, o.c)); r = true; this.say(`${this.names[q]}：${this.nm(o.c)}を捨てた`, q); } return r; }
      case 'mill': case 'omill': { const r = k.a === 'mill' ? p : q, R = this.P[r], w = F.V ? 'ヴォイド' : 'リトリート'; if (!(await this.yes(k, x, `デッキの${F.D ? '下' : '上'}から${n}枚を${w}に置きますか？`))) return false; const L = F.D ? R.deck.splice(0, n) : R.deck.splice(-n).reverse(); R[F.V ? 'void' : 'grave'].push(...L); if (L.length) { x.it = L[0]; x.itl = this.d(L[0]).cost; this.say(`${this.names[r]}：デッキの${F.D ? '下' : '上'}から${L.map(t => this.nm(t)).join('')}を${w}へ`, r); } this.deckOut(); return L.length > 0; }
      case 'pgr': { const r = F.o ? q : p, R = this.P[r], L = await this.pickC(p, R.grave, { ...F, o: 0 }, k, x, `${F.o ? '相手' : '自分'}のリトリートから、ヴォイドへ送るカードを選んでください`, F.n || 1); for (const h of L) { this.take(R.grave, h); R.void.push(h); this.say(`${this.names[r]}のリトリートの${this.nm(h)}をヴォイドへ`, r); x.it = h; x.itl = this.d(h).cost; } for (const h of L) await this.fire('void', r, h); return L.length > 0; }
      case 'rec': case 'recvo': { const pool = k.a === 'rec' ? P.grave : P.void, L = await this.pickC(p, pool, F, k, x, '手札に加えるカードを選んでください', F.n || 1); for (const h of L) { this.take(pool, h); P.hand.push(h); this.say(`${this.names[p]}：${this.nm(h)}を手札に加えた`, p); x.it = h; } return L.length > 0; }
      case 'sum': case 'sumre': case 'sumvo': {
        const pool = { sum: P.hand, sumre: P.grave, sumvo: P.void }[k.a]; let r = false;
        for (let i = 0; i < (F.n || 1) && this.spots(p, z).length; i++) { const L = await this.pickC(p, pool.filter(h => this.uniOk(p, h)), { ...F, b: 0, s: 0 }, k, x, '場に置くキャラを選んでください', 1, k.may || i > 0); if (!L.length) break; const l = await this.spot(p, L[0], z); this.take(pool, L[0]); r = true; x.it = L[0]; await this.put(p, L[0], l); } return r;
      }
      case 'selfin': { if (!this.can(k, x) || this.find(c) || !(await this.yes(k, x, `このカードを${z === 'b' ? 'バトル' : z === 's' ? 'ベース' : 'フィールド'}に置きますか？`))) return false; const pool = [P.hand, P.grave, P.void].find(L => L.includes(c)); if (!pool) return false; const l = await this.spot(p, c, z); this.take(pool, c); await this.put(p, c, l); return true; }
      case 'setdeck': { let r = false; if (!(await this.yes(k, x, 'デッキの上のカードを裏向きでベースに置きますか？'))) return false; for (let i = 0; i < n && this.free(p, 's').length && P.deck.length; i++) { this.setAt(p, P.deck.pop()); r = true; } if (r) this.say(`${this.names[p]}：デッキの上のカードをベースにセットした`, p); this.deckOut(); return r; }
      case 'sethand': { if (!this.free(p, 's').length) return false; const L = await this.pickC(p, P.hand, F, k, x, '裏向きで置くカードを選んでください'); for (const h of L) { this.take(P.hand, h); this.setAt(p, h); this.say(`${this.names[p]}：手札から1枚セットした`, p); } return L.length > 0; }
      case 'setme': { const t = F.me ? c : x.it, at = this.find(t), o = t && t.o; if (!t || !this.free(p, 's').length || !(await this.yes(k, x, `${this.nm(t)}を裏向きでベースに置きますか？`))) return false; if (at) { const s = this.at(at.p, at.l); this.P[at.p].line[at.l] = null; this.P[o].grave.push(...s.un); } else { const R = this.P[o]; if (![R.grave, R.hand, R.void].some(L => L.includes(t) && this.take(L, t))) return false; } this.setAt(p, t); this.say(`${this.nm(t)}を裏向きでベースに置いた`, p); return true; }
      case 'point': await this.point(p, n); return true;
      case 'shuffle': this.shuffle(P.deck); return true;
    }
    return false;
  }

  /* ---- カードの動き ---- */
  draw(p, n, quiet) { let k = 0; while (k < n && this.P[p].deck.length) { this.P[p].hand.push(this.P[p].deck.pop()); k++; } if (!quiet && k) this.say(`${this.names[p]}：${k}枚引いた`, p); this.deckOut(); return k; }
  deckOut() { const p = this.P.findIndex(P => !P.deck.length); if (p >= 0 && this.winner === null) this.end(1 - p, `${this.names[p]}のデッキが0枚になった`); }
  end(w, why) { this.winner = w; this.reason = why; this.say(why); throw new GameOver(why); }
  async point(p, n) { const P = this.P[p]; P.tl = Math.min(WIN_N, P.tl + n); this.say(`${this.names[p]}：ラッシュポイント +${n}（${P.tl}/${WIN_N}）`, p); await this.ev('point', { p, n, v: P.tl }); if (P.tl >= WIN_N) this.end(p, `${this.names[p]}がラッシュポイントを${WIN_N}枚そろえた！`); }
  setAt(p, c) { this.P[p].line[this.free(p, 's')[0]] = { c, set: true, in: this.round, un: [], tmp: {} }; }
  uniOk(p, c) { return !this.hkw(c, 'UNIQUE') && !FLD.some(l => { const s = this.ch(p, l); return s && this.d(s.c).n === this.d(c).n && this.hkw(s.c, 'UNIQUE'); }) || !FLD.some(l => { const s = this.ch(p, l); return s && this.d(s.c).n === this.d(c).n; }); }
  async spot(p, c, z = '') { const L = this.spots(p, z), o = await this.ask(p, 'spot', `${this.nm(c)}を置く場所を選んでください`, L.map(l => ({ k: 'slot', p, l, label: locN(l) })), { ent: c.id }); return o.l; }
  async put(p, c, l, call) {
    this.P[p].line[l] = { c, set: false, in: this.round, un: [], tmp: {} }; this.fresh = c.u; this.say(`${this.names[p]}：${this.nm(c)}を${locN(l)}に${call ? 'コール' : '置いた'}`, p); await this.ev('place', { p, l });
    const more = { cost: call?.cost || 0 }, at = { p, l }; await this.fire('enter', p, c, more, l); if (call) await this.fire('call', p, c, more, l);
    await this.fireAll('enter', p, c, at); if (call) await this.fireAll('call', p, c, at); await this.sweep();
  }
  // 場をはなれる。行き先は、そのカードの持ち主のところ。付いていたカードはリトリートへ（ヴォイドへ送る時は、いっしょにヴォイドへ）
  async leave(p, l, to, why) {
    const s = this.at(p, l); if (!s) return; this.P[p].line[l] = null; this.P[s.c.o][to].push(s.c); for (const u of s.un) this.P[u.o][to === 'void' ? 'void' : 'grave'].push(u);
    this.say(`${this.nm(s.c)}${why || { grave: 'をリトリートした', void: 'をヴォイドへ送った', hand: 'を手札に戻した' }[to]}`, p); await this.ev('destroy', { p, l }); if (to === 'grave' && !s.set) await this.fire('ret', p, s.c, {}, l);
  }
  async move(p, l, z, by) { const s = this.ch(p, l), L = this.free(p, z); if (!s || !L.length || isB(l) === (z === 'b')) return false; const l2 = z === 's' ? L[0] : (await this.ask(by ?? p, 'spot', `${this.nm(s.c)}の移る場所を選んでください`, L.map(l => ({ k: 'slot', p, l, label: locN(l) })))).l; this.P[p].line[l] = null; this.P[p].line[l2] = s; this.say(`${this.nm(s.c)}が${locN(l2)}へ`, p); await this.ev('place', { p, l: l2 }); return true; }
  // パワーが0になったキャラはリトリート
  async sweep() { for (let i = 0; i < 12; i++) { const z = [0, 1].flatMap(p => FLD.map(l => [p, l])).find(([p, l]) => this.ch(p, l) && this.pw(p, l) <= 0); if (!z) return; await this.leave(z[0], z[1], 'grave', 'はパワーが0になり、リトリートした'); } }

  /* ---- コール ---- */
  /* レベルの合計が、ちょうど need になる組み合わせがあるか */
  sums(L, need) { let S = new Set([0]); for (const v of L) for (const s of [...S]) if (s + v <= need) S.add(s + v); return S.has(need); }
  payL(p, c) { // ユニークの同じ名前のカードは、必ずリトリートに入れる
    const same = FLD.filter(l => { const s = this.ch(p, l); return s && this.d(s.c).n === this.d(c).n && (this.hkw(c, 'UNIQUE') || this.hkw(s.c, 'UNIQUE')); }), rest = FLD.filter(l => this.at(p, l) && !same.includes(l)), need = this.d(c).cost - same.reduce((t, l) => t + this.lv(p, l), 0); return { same, rest, need };
  }
  callable(p, c) { const v = this.d(c).cost; if (v <= 3) return this.uniOk(p, c); const { rest, need } = this.payL(p, c); return need >= 0 && this.sums(rest.map(l => this.lv(p, l)), need); }
  calls1(p, only) {
    const out = [];
    for (const c of this.P[p].hand) {
      if ((only && !this.hkw(c, 'COUNTER')) || !this.callable(p, c)) continue; const d = this.d(c), big = d.cost > 3, S = new Set(this.spots(p)); if (big) { FLD.forEach(l => this.at(p, l) && isB(l) && S.add(l)); if (![...S].some(l => !isB(l))) S.add(4); }
      for (const l of S) out.push({ k: 'play', u: c.u, c, l, p, label: `${d.n}を${locN(l)}にコール${big ? `（合計Lv${d.cost}をリトリート）` : ''}` });
    }
    return out;
  }
  async pay(p, c) { // Lv4以上：レベルの合計がちょうど同じになるように、自分のキャラ（セットカードはLv1）をリトリートする。やめたら -1
    const v = this.d(c).cost; if (v <= 3) return 0; const { same, rest, need } = this.payL(p, c), sel = same.slice(); let left = need;
    while (left > 0) {
      const L = rest.filter(l => !sel.includes(l) && this.lv(p, l) <= left && this.lv(p, l) > 0 && this.sums(rest.filter(m => m !== l && !sel.includes(m)).map(m => this.lv(p, m)), left - this.lv(p, l)));
      const o = await this.ask(p, 'cost', `${this.nm(c)}のコール：リトリートするカードを選んでください（あと合計Lv${left}）`, [...L.map(l => ({ ...this.lab(p, l), label: `${this.lab(p, l).label} Lv${this.lv(p, l)}` })), { k: 'no', label: 'やめる' }], { force: true, sel: sel.map(l => this.at(p, l).c.u) });
      if (o.k === 'no') return -1; sel.push(o.l); left -= this.lv(p, o.l);
    }
    for (const l of sel) await this.leave(p, l, 'grave'); return sel.length;
  }
  async call(p, o) {
    const n = await this.pay(p, o.c); if (n < 0) return false; let l = o.l; if (!this.P[p].hand.includes(o.c)) return false; if (!isB(l)) l = this.free(p, 's')[0]; if (l === undefined || this.at(p, l)) { if (!this.spots(p).length) return false; l = await this.spot(p, o.c); }
    this.take(this.P[p].hand, o.c); await this.put(p, o.c, l, { cost: n }); return true;
  }
  /* いま使える起動・対抗起動。counter：対抗起動だけ */
  skills(p, counter) {
    const P = this.P[p], S = [...this.srcs(p).map(c => [c, this.find(c).l]), ...['hand', 'grave', 'void'].flatMap(z => P[z].map(c => [c, { hand: 'hand', grave: 'retreat', void: 'void' }[z]]))];
    return S.flatMap(([c, z]) => parseFx(this.d(c).fx).map((f, i) => { if (!(f.ty === 'cacti' || (!counter && f.ty === 'acti')) || (f.once && this.once.has(c.u + ':' + i)) || (typeof z === 'number' ? !this.inZone(f.z, z) : f.z !== z)) return null; const x = this.setX(f, { p, c }); return this.ok(f, x) && this.can(f.steps[0], x) ? { k: 'skill', c, u: c.u, i, label: `${TYPEN[f.ty]}：${this.d(c).n}` } : null; }).filter(Boolean));
  }
  async skill(p, o) { const f = parseFx(this.d(o.c).fx)[o.i]; await this.runFx(f, { p, c: o.c, it: null }, o.c.u + ':' + o.i); await this.sweep(); }

  /* ---- 攻撃 ---- */
  targets(p, l) { const r = this.rg(p, l); return BT.filter(l2 => distOf(l, l2) <= r && !(this.at(1 - p, l2)?.set)); }
  left(p, l) { const s = this.ch(p, l); if (!s || s.tmp.noatk) return 0; return Math.max(0, 1 + (this.kw(p, l, 'DOUBLE') || s.tmp.again ? 1 : 0) - (s.tmp.did || 0)); }
  tgtOpts(p, l) { const s = this.ch(p, l), only = (s.tmp.did || 0) > 0 && s.tmp.again === 1 && !this.kw(p, l, 'DOUBLE'), air = this.kw(p, l, 'AIR'); return this.targets(p, l).flatMap(l2 => { const t = this.at(1 - p, l2), n = this.d(s.c).n; return t ? [{ k: 'atk', l, l2, c: s.c, label: `${n} → ${this.d(t.c).n}` }, ...(air && !only ? [{ k: 'atk', l, l2, air: 1, c: s.c, label: `${LOCN[l2]}をウィークネスとして攻撃` }] : [])] : only ? [] : [{ k: 'atk', l, l2, c: s.c, label: `${n} → ${LOCN[l2]}のウィークネス` }]; }); }
  /* 交互に1回ずつ動く（カウンターステップ・カウンターフェイズ）。2人続けて「なにもしない」で終わる。できることがない人は、自動で「なにもしない」 */
  async counter(first, kind, extra = () => [], stop = () => false) {
    let pass = 0, w = first;
    for (let i = 0; pass < 2 && i < 60; i++) {
      const ck = kind + w, L = [...extra(w), ...(this.once.has(ck) ? [] : this.calls1(w, true)), ...this.skills(w, true)];
      const o = L.length ? await this.ask(w, 'counter', kind === 'cs' ? `${this.nm(this.at(this.bt.p, this.bt.l).c)}（${this.pw(this.bt.p, this.bt.l)}）の攻撃に対抗しますか？` : 'カウンターフェイズ：使うカードを選べます', [...L, { k: 'no', label: 'なにもしない' }], { force: true, kind }) : { k: 'no' };
      if (o.k === 'no') pass++; else { pass = 0; if (o.k === 'play') { if (await this.call(w, o)) this.once.add(ck); } else if (o.k === 'block') { this.once.add('b' + this.at(w, o.l).c.u); this.bt.l2 = o.l; this.bt.air = 0; this.bt.t = this.at(w, o.l).c; this.say(`${this.nm(this.bt.t)}がブロック！`, w); await this.ev('atk'); } else await this.skill(w, o); if (stop()) return; }
      w = 1 - w;
    }
  }
  async attack(p, o) {
    const q = 1 - p, s = this.ch(p, o.l), l = o.l; s.tmp.did = (s.tmp.did || 0) + 1; this.bt = { p, l, l2: o.l2, air: o.air || 0, t: this.at(q, o.l2)?.c || null };
    const B = this.bt, here = () => this.at(p, l) === s && !s.set, legal = () => (this.at(q, B.l2)?.c || null) === B.t && this.targets(p, l).includes(B.l2);
    this.say(`${this.nm(s.c)}が${B.t && !B.air ? this.nm(B.t) : LOCN[B.l2] + 'のウィークネス'}を攻撃`, p); await this.ev('atk');
    await this.fire('atk', p, s.c, {}, l); await this.fireAll('atk', p, s.c, { p, l }); if (B.t && here() && this.at(q, B.l2)?.c === B.t) await this.fire('atkd', q, B.t, {}, B.l2); await this.sweep();
    for (let i = 0; i < 12 && here(); i++) {
      if (!legal()) { const L = this.tgtOpts(p, l); if (!L.length || this.rg(p, l) < 1) { this.say('攻撃の対象がなくなった', p); this.bt = null; return; } const t = await this.ask(p, 'act', '攻撃の対象を選び直してください', L, { force: L.length > 1 }); Object.assign(B, { l2: t.l2, air: t.air || 0, t: this.at(q, t.l2)?.c || null }); await this.ev('atk'); }
      const re = () => !here() || !legal();
      await this.counter(q, 'cs', w => (w !== q ? [] : this.targets(p, l).filter(m => m !== B.l2 && this.kw(q, m, 'BLOCK') && !this.once.has('b' + this.at(q, m).c.u)).map(m => ({ k: 'block', p: q, l: m, c: this.at(q, m).c, label: `ブロック：${this.d(this.at(q, m).c).n}` }))), re);
      if (!re()) { await this.judge(p, l, B); break; }
    }
    this.bt = null;
  }
  async judge(p, l, B) {
    const q = 1 - p, c = this.at(p, l).c, n = this.kw(p, l, 'ONSL') ? 2 : 1, asl = this.kw(p, l, 'ASSAULT'), at = { p, l };
    if (!B.t || B.air) { this.say(`${this.nm(c)}の攻撃成功！`, p); await this.point(p, n); await this.fire('hit', p, c, {}, l); await this.fireAll('hit', p, c, at); return this.sweep(); }
    const l2 = B.l2, t = B.t, a = this.pw(p, l), b = this.pw(q, l2), quick = this.kw(p, l, 'QUICK') && this.turn === p; await this.ev('battle', { a, b, p }); this.say(`バトル：${this.nm(c)}${a} 対 ${this.nm(t)}${b}`);
    const lose = async (r, m, d) => { await this.leave(r, m, 'grave', 'は負けてリトリートした'); await this.fire('lose', r, d, {}, m); await this.fireAll('lose', r, d); };
    if (a === b) { await this.leave(q, l2, 'grave', 'は相打ちでリトリートした'); if (!quick) await this.leave(p, l, 'grave', 'は相打ちでリトリートした'); await this.fire('lose', q, t, {}, l2); if (!quick) await this.fire('lose', p, c, {}, l); await this.fireAll('both', q, t); await this.fireAll('both', p, c); return this.sweep(); }
    if (a > b) { await lose(q, l2, t); if (asl) { this.say(`${this.nm(c)}のアサルト！`, p); await this.point(p, n); } if (this.at(p, l)?.c === c) { await this.fire('win', p, c, {}, l); await this.fire('awin', p, c, {}, l); await this.fireAll('win', p, c, at); } }
    else { await lose(p, l, c); if (this.at(q, l2)?.c === t) { await this.fire('win', q, t, {}, l2); await this.fireAll('win', q, t, { p: q, l: l2 }); } }
    await this.sweep();
  }

  /* ---- 手動：自動で処理できない効果のために、カードを自由に動かす ---- */
  async manual(p) {
    const B = (v, label) => ({ k: 'btn', v, label }), P = this.P[p], back = { k: 'no', label: '戻る' };
    for (;;) {
      const o = await this.ask(p, 'man', '手動で動かす', [B('draw', '1枚引く'), B('line', '場のカードを動かす'), B('hand', '手札を動かす'), B('grave', '自分のリトリート'), B('ograve', '相手のリトリート'), B('void', '自分のヴォイド'), B('mill', 'デッキの上→リトリート'), B('millv', 'デッキの上→ヴォイド'), B('set', 'デッキの上→セット'), B('odisc', '相手が手札を1枚捨てる'), B('tl', 'ラッシュポイント'), back], { force: true }); if (o.k === 'no') return;
      const say = t => this.say(`【手動】${this.names[p]}：${t}`, p);
      if (o.v === 'draw') { say('1枚引く'); this.draw(p, 1); }
      if (o.v === 'mill' || o.v === 'millv') { const c = P.deck.pop(); if (c) { P[o.v === 'mill' ? 'grave' : 'void'].push(c); say(`デッキの上の${this.nm(c)}を${o.v === 'mill' ? 'リトリート' : 'ヴォイド'}へ`); this.deckOut(); } }
      if (o.v === 'set' && this.free(p, 's').length) { this.setAt(p, P.deck.pop()); say('デッキの上のカードをセット'); this.deckOut(); }
      if (o.v === 'odisc') { const O = this.P[1 - p]; if (O.hand.length) { const t = await this.ask(1 - p, 'card', '捨てる手札を選んでください', O.hand.map(h => ({ k: 'hand', u: h.u, c: h, label: this.d(h).n })), { bad: 'disc' }); O.grave.push(this.take(O.hand, t.c)); say(`相手が${this.nm(t.c)}を捨てる`); } }
      if (o.v === 'tl') { const a = await this.may(p, 'man', 'ラッシュポイントをどうしますか？', [B('0+', '自分 +1'), B('0-', '自分 -1'), B('1+', '相手 +1'), B('1-', '相手 -1')], '戻る', { force: true }); if (a) { say(`ラッシュポイント ${a.label}`); const r = a.v[0] === '0' ? p : 1 - p; if (a.v[1] === '+') await this.point(r, 1); else this.P[r].tl = Math.max(0, this.P[r].tl - 1); } }
      if (o.v === 'line') {
        const t = await this.may(p, 'man', '動かすカードを選んでください', [0, 1].flatMap(r => FLD.filter(l => this.at(r, l)).map(l => this.lab(r, l))), '戻る', { force: true }); if (!t) continue; const s = this.at(t.p, t.l), T = s.tmp;
        const a = await this.may(p, 'man', `${s.set && t.p !== p ? 'セットカード' : this.nm(t.c)}をどうしますか？`, [B('+', 'パワー+500'), B('-', 'パワー-500'), B('r+', 'レンジ+1'), B('r-', 'レンジ-1'), B('again', 'もう1回攻撃できる'), B('mv', isB(t.l) ? 'ベースへ' : 'バトルへ'), B('flip', s.set ? '表にする' : '裏にする'), B('att', 'ほかのキャラに付ける'), B('grave', 'リトリートへ'), B('void', 'ヴォイドへ'), B('hand', '手札へ'), B('give', '相手の場へ')], '戻る', { force: true }); if (!a) continue;
        say(`${s.set ? 'セットカード' : this.nm(t.c)}：${a.label}`); const v = a.v;
        if (v === '+' || v === '-') T.pow = (T.pow || 0) + (v === '+' ? 500 : -500); else if (v === 'r+' || v === 'r-') T.rng = (T.rng || 0) + (v === 'r+' ? 1 : -1); else if (v === 'again') T.again = 2; else if (v === 'flip') { s.set = !s.set; s.tmp = {}; } else if (v === 'mv') await this.move(t.p, t.l, isB(t.l) ? 's' : 'b', p);
        else if (v === 'give') { const l = this.spots(1 - t.p, isB(t.l) ? 'b' : 's')[0]; if (l !== undefined) { this.P[t.p].line[t.l] = null; this.P[1 - t.p].line[l] = s; } }
        else if (v === 'att') { const h = await this.may(p, 'man', '付ける相手を選んでください', [0, 1].flatMap(r => FLD.filter(l => this.ch(r, l) && this.at(r, l) !== s).map(l => this.lab(r, l))), '戻る', { force: true }); if (h) { this.P[t.p].line[t.l] = null; this.at(h.p, h.l).un.push(s.c, ...s.un); } }
        else await this.leave(t.p, t.l, v);
      }
      if (['hand', 'grave', 'ograve', 'void'].includes(o.v)) {
        const own = o.v === 'ograve' ? 1 - p : p, R = this.P[own], src = R[o.v.replace(/^o/, '')], t = await this.may(p, 'man', 'カードを選んでください', src.map(c => ({ k: 'card', u: c.u, c, label: this.d(c).n })), '戻る', { force: true }); if (!t) continue;
        const a = await this.may(p, 'man', `${this.nm(t.c)}をどうしますか？`, [...(o.v === 'hand' ? [B('grave', '捨てる')] : [B('hand', '手札へ')]), ...(o.v === 'void' ? [B('grave', 'リトリートへ')] : [B('void', 'ヴォイドへ')]), ...(own === p && this.spots(p).length ? [B('in', '場に置く')] : []), ...(own === p && this.free(p, 's').length ? [B('set', '裏向きでベースへ')] : []), ...(own === p ? [B('att', '自分のキャラに付ける')] : []), B('top', 'デッキの上へ'), B('bot', 'デッキの下へ')], '戻る', { force: true }); if (!a) continue;
        let h = null; if (a.v === 'att') { h = await this.may(p, 'man', '付けるキャラを選んでください', FLD.filter(l => this.ch(p, l)).map(l => this.lab(p, l)), '戻る', { force: true }); if (!h) continue; }
        this.take(src, t.c); say(`${this.nm(t.c)}：${a.label}`); if (['hand', 'grave', 'void'].includes(a.v)) R[a.v].push(t.c); if (a.v === 'top') R.deck.push(t.c); if (a.v === 'bot') R.deck.unshift(t.c); if (a.v === 'set') this.setAt(p, t.c); if (h) this.at(h.p, h.l).un.push(t.c); if (a.v === 'in') await this.put(p, t.c, await this.spot(p, t.c));
      }
      await this.sweep(); await this.ev('fx');
    }
  }

  /* ---- 試合の流れ ---- */
  async play() { try { await this.main(); } catch (e) { if (!(e instanceof GameOver)) throw e; } this.phase = '決着'; this.bt = null; await this.ev('over'); return this.winner; }
  async main() {
    this.turn = this.first; this.say(`先攻は${this.names[this.first]}`); for (const p of this.order()) this.draw(p, 6, true);
    for (const p of this.order()) { // 何枚でも選んで、デッキの下に置き、同じ枚数を引き直してからシャッフル
      const P = this.P[p], sel = [];
      for (;;) { const L = P.hand.filter(c => !sel.includes(c)).map(c => ({ k: 'hand', u: c.u, c, label: this.d(c).n })), o = await this.ask(p, 'mulligan', sel.length ? `引き直すカード ${sel.length}枚。ほかにも選べます` : '最初の手札です。引き直したいカードを選んでください（1回だけ）', [...L, { k: 'yes', label: sel.length ? `${sel.length}枚を引き直す` : 'この手札で始める' }, ...(sel.length ? [{ k: 'no', label: '選び直す' }] : [])], { force: true, sel: sel.map(c => c.u) }); if (o.k === 'yes') break; if (o.k === 'no') sel.length = 0; else sel.push(o.c); }
      if (sel.length) { for (const c of sel) P.deck.unshift(this.take(P.hand, c)); this.draw(p, sel.length, true); this.shuffle(P.deck); this.say(`${this.names[p]}は${sel.length}枚引き直した`, p); }
    }
    for (;;) { this.round++; await this.turn1(this.turn); this.turn = 1 - this.turn; }
  }
  async turn1(p) {
    const P = this.P[p], man = { k: 'man', label: '手動で動かす' }; this.once.clear(); this.calls = this.round === 1 ? 1 : 3; this.dep = 1; for (const R of this.P) for (const s of R.line) if (s) s.mv = 0;
    this.say(`― ターン${this.round}：${this.names[p]} ―`); this.phase = 'ドロー'; await this.ev('turn', { p }); await this.turnFire('start', p); this.draw(p, 2); await this.ev('fx');
    this.phase = 'アクション';
    for (;;) {
      const mv = FLD.filter(l => { const s = this.ch(p, l); return s && !s.mv && s.in !== this.round; }).flatMap(l => (isB(l) ? this.free(p, 'b') : this.free(p, 's').slice(0, 1)).map(l2 => ({ k: 'mv', p, l, l2, c: this.at(p, l).c, label: `${locN(l2)}へ移動` })));
      const L = [...(this.calls ? this.calls1(p) : []), ...(this.dep && this.free(p, 's').length ? P.hand.map(c => ({ k: 'dep', u: c.u, c, label: '伏せて1枚引く' })) : []), ...mv, ...this.skills(p)];
      const o = await this.ask(p, 'main', `コール あと${this.calls}回・ベース配置 ${this.dep ? 'あと1回' : 'ずみ'}`, [...L, man, { k: 'no', label: this.round === 1 ? 'アクションを終える' : 'バトルへ進む' }], { force: true });
      if (o.k === 'no') break;
      if (o.k === 'man') await this.manual(p); else if (o.k === 'play') { if (await this.call(p, o)) this.calls--; } else if (o.k === 'dep') { this.dep = 0; this.setAt(p, this.take(P.hand, o.c)); this.say(`${this.names[p]}：ベース配置（1枚伏せた）`, p); await this.ev('place', {}); this.draw(p, 1); }
      else if (o.k === 'mv') { const s = this.at(p, o.l); P.line[o.l] = null; P.line[o.l2] = s; s.mv = 1; this.say(`${this.nm(s.c)}が${locN(o.l2)}へ移動`, p); await this.ev('place', {}); await this.sweep(); } else await this.skill(p, o);
    }
    if (this.round > 1) {
      this.phase = 'バトル';
      if (BT.some(l => this.ch(p, l))) for (let i = 0; i < 30; i++) { // 位置の入れ替え（移動にはならない）
        const L = BT.filter(l => this.ch(p, l)).flatMap(l => BT.filter(m => m !== l).map(m => ({ k: 'sw', p, l, l2: m, c: this.at(p, l).c, label: `${LOCN[m]}へ` }))), o = await this.ask(p, 'adj', 'バトルのキャラの位置を入れ替えられます', [...L, { k: 'no', label: '攻撃に進む' }], { force: true }); if (o.k === 'no') break;
        [P.line[o.l], P.line[o.l2]] = [P.line[o.l2], P.line[o.l]]; this.say(`${this.nm(o.c)}を${LOCN[o.l2]}に置き直した`, p); await this.ev('fx');
      }
      for (const [g, name] of [[[0], 'フロント'], [[1, 2], 'ウィング'], [[3], 'バック']]) for (let i = 0; i < 12; i++) {
        const L = g.flatMap(l => (this.left(p, l) ? this.tgtOpts(p, l) : [])); if (!L.length) break;
        const o = await this.ask(p, 'act', `${name}の攻撃：相手を選んでください`, [...L, man, { k: 'no', label: '攻撃しない' }], { force: true }); if (o.k === 'no') break; if (o.k === 'man') await this.manual(p); else await this.attack(p, o);
      }
    }
    this.phase = 'カウンター'; await this.counter(1 - p, 'cp');
    this.phase = 'エンド'; await this.turnFire('end', p); for (const R of this.P) for (const s of R.line) if (s) s.tmp = {}; await this.sweep();
    while (P.hand.length > HAND_N) { const o = await this.ask(p, 'card', `手札は${HAND_N}枚までです。捨てるカードを選んでください（あと${P.hand.length - HAND_N}枚）`, P.hand.map(c => ({ k: 'hand', u: c.u, c, label: this.d(c).n })), { bad: 'disc' }); P.grave.push(this.take(P.hand, o.c)); this.say(`${this.names[p]}：${this.nm(o.c)}を捨てた`, p); }
    await this.ev('end');
  }
}
if (typeof module !== 'undefined') module.exports = { Game, parseFx, fxErrors, descFx };
