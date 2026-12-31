/* ホロビート — engine.js：対戦エンジン（画面とは独立）。
 * 効果コード： 「;」区切り。 [タイミング:][条件&条件>]動き
 *   タイミングなし＝いつも働く。 req:＝ワザを使える条件  play:＝出せる条件
 * 選択はすべて ask() を通り、答え（番号）を順に記録する。
 * 同じ種（seed）と答えを入れ直すと同じ試合になるので、「1手戻す」と「再開」に使う。 */
const COLN = { R: '赤', G: '緑', B: '青' };
const TRN = { E: 'エントリー', O: 'オーバー', D: 'ドロー', L: 'ラストオーバー' };
const TIMING = { enter: '出たとき', over: 'オーバービートされるとき', dbl: 'ダブルオーバービートで出たとき', win: 'バトルに勝ったとき', lose: 'バトルに負けたとき', end: 'バトルが終わったとき', start: 'バトルが始まったとき', downed: 'ダウンしたとき', destroyed: '破壊されたとき', skilltwo: '2つ目のワザを使ったとき', boost: 'ブーストを使ったとき', use: '使ったとき', sumend: '自分の召喚フェイズの終わりに', sumstart: '自分の召喚フェイズの始めに', healed: '回復したとき', allyheal: '自分のホロビトが回復したとき' };
const CONDN = {
  ena: (n, c) => `自分の${COLN[c]}エナが${n}枚以上`, enaall: n => `自分のエナが${n}枚以上`, line: a => `第${a.replace('-', '〜')}ラインにいる`,
  up: () => 'ダウンしていない', down: () => 'ダウンしている', own: n => `自分のホロビトが${n}体以上`, same: (n, c) => `自分の${COLN[c]}ホロビトが${n}体以上`,
  boosted: () => 'ブースト使用中', skilled: () => 'ワザを使っている', under: n => `下にカードが${n}枚以上`, undermax: n => +n ? `下のカードが${n}枚以下` : '下にカードがない',
  undermore: () => '下のカードが正面より多い', front: n => `自分の第1・2ラインの下のカードが合計${n}枚以上`, oppskill: () => '正面がワザを使っている', otherfam: () => 'ほかにファミリーがいる',
  first: () => '自分が先手', dheart: () => '自分のハートがダウンしている', hand: n => `手札が${n}枚以上`, adj: n => `隣に自分のパワー${n}以上がいる`, race: a => `${a.slice(1)}が使う（共鳴）`, overdiff: () => '別の名前のカードが重なる',
  fam: n => `自分のファミリーが${n}体以上`, kinds: n => `下のカードが${n}種類以上`, lost: () => 'このラウンドに自分のホロビトが破壊された', dblnow: () => 'このラウンドにダブルオーバービートで出た', overcost: n => `重なるのがコスト${n}以上`,
};
const STATN = {
  P: n => `パワー+${n}`, DD: () => 'ダブルダメージ', TD: () => 'トリプルダメージ', BAR: n => `${n}バリア`, IND: () => '破壊されない', NOV: () => 'この上にオーバービートできない', NHO: () => '手札からはオーバービートで出せない',
  COSTUP: () => 'ラインではコスト+1', COSTDOWN: () => 'ラインではコスト-1', NOUP: () => 'ワザ・ブーストでパワーが上がらない', NOUPB: () => '自分も正面もワザ・ブーストでパワーが上がらない', NOWAZA: () => 'ワザを使えない',
  NOBOOPP: () => '正面はブーストを使えない', NODMG: () => 'バトルに負けてもこのホロビトは無傷', X: n => `勝ったら相手プレイヤーへのダメージ+${n}`, DBL: () => 'ダブルオーバービートできる', TOENA: () => '破壊されたら墓地ではなくエナへ（未使用）', TOENAU: () => '破壊されたら墓地ではなくエナへ（使用済み）',
  WIN: () => '必ずバトルに勝つ（お互いにそうなら引き分け）', UPX: () => 'ホロビトの効果で上がるパワーが2倍になる', ODP: n => `コスト1のワザを使っている自分のオーダーのパワー+${n}`,
  KP: n => `下のカード1種類につきパワー+${n}`, STAY: () => '相手の「バトルラインを離れる効果」を受けない', NOBAR: () => '正面のホロビトはバリアを失う', BLP: n => `自分のすべてのブラッドのパワー+${n}`, ADJP: n => `両隣の自分のホロビトのパワー+${n}`, ADJX: n => `両隣の自分のホロビトが勝ったら相手プレイヤーへのダメージ+${n}`, FRX: n => `第1ラインの自分の他のホロビトが勝ったら相手プレイヤーへのダメージ+${n}`,
};
const ACTN = {
  draw: n => `${n}枚引く`, healself: () => 'このホロビトを回復', healany: () => '自分のホロビト1体を回復', healopp: () => '正面のホロビトを回復', dmgself: () => 'このホロビトに1ダメージ', hit: n => `相手プレイヤーに${n}ダメージ（トドメ不可）`,
  enatrash: () => '自分のエナ1枚を墓地へ', playcol: n => `手札からコスト${n}以下の同じ色のホロビトを無料で出せる`, playfam: n => `手札からコスト${n}以下のファミリーを無料で出せる`, enaheal: () => '同じ色のエナ1枚を未使用にし、このホロビトを回復',
  swapany: () => '自分の別のホロビトと位置を交換できる', swapadj: () => '隣の自分のホロビトと位置を交換できる', swapopp: () => '相手のホロビト1体を正面のホロビトと交換できる', peek: () => '山札の上を見て、一番下に送れる',
  tuck: n => `手札のコスト${n}以下のホロビトを自分のホロビトの一番下に入れ、1枚引ける`, reveal: n => `手札のコスト${n}以上のホロビトを見せ、1枚引ける`, discopp: () => '相手は手札を1枚選んで捨てる', crush: () => 'パワーが正面の2倍以上なら正面を破壊（バリアなども無効）',
  barhit: () => 'バリアの数だけ相手プレイヤーにダメージ（トドメ不可）', unuse: n => `エナを${n}枚未使用に戻す`, nextline: n => `使ったコスト${n}のワザ1枚を次のラインでも使える`, discw: n => `コスト${n}以上のワザを捨てて、エナ1枚を未使用に戻せる`,
  graveena: () => 'お互い、墓地のワザ1枚を使用済みエナにできる', topena: () => 'お互い、山札の上1枚を使用済みエナに置く', searchw: n => `山札の上${n}枚からワザ1枚を手札に加えられる`, searchdbl: n => `山札の上${n}枚からダブルオーバービートを持つカード1枚を手札に加えられる`, selfhand: () => 'このカードを手札に戻す', gravew: n => `墓地のコスト${n}のワザ1枚を手札に戻せる`,
  enaw: n => `エナにあるコスト${n}以下の青ワザ1枚を無料で使える`, bounce: n => `正面がコスト${n}以下なら、一番上のカードを手札に戻す`, heartup: () => 'ダウンしたハートを回復。なければ山札の上をダウン状態のハートに加える', reuse: n => `エナを全部未使用にし、そのあと${n}枚を使用済みにする`,
  moveopen: () => '相手だけがいるラインに移動できる', bothheart: () => 'お互いのハートを回復', silence: () => '正面の一番上のカードはこのラウンド効果を失う',
  hitfin: n => `相手プレイヤーに${n}ダメージ（トドメも可）`, heartheal: () => '自分のハートを回復', unusecol: n => `同じ色のエナを${n}枚未使用に戻す`, playany: n => `手札からコスト${n}以下のホロビトを無料で新しいラインに出せる`,
  enaplay: n => `自分のエナを1枚選び、コスト${n}以下の同じ色のホロビトなら新しいラインに出す。ちがえば墓地へ`, overcom: n => `手札からコストが1〜${n}大きいコミューンを、回復したホロビトに無料でオーバービートできる`,
  disall: () => '手札を全部捨てる', paydown: n => `下のカード${n}枚を墓地に置ける。置かないならこのホロビトに1ダメージ`, kinddraw: () => '下のカード1種類につき1枚引く', undertuck: () => 'このカードをこのホロビトの一番下に置く',
  gravewany: () => '墓地のワザ1枚を手札に戻せる', gravewmust: () => '墓地のワザ1枚を手札に戻す', gravewaza: n => `墓地のコスト${n}の同じ色のワザ1枚を無料で使える`, discwcol: n => `ワザを1枚捨てて、同じ色のエナを${n}枚未使用に戻せる`, endsum: () => '自分の召喚フェイズ中なら、フェイズを終える',
  hurtany: () => '自分のホロビト1体に1ダメージ', hurtgang: () => '自分のギャング1体に1ダメージ', gangdraw: n => `自分のギャング1体に1ダメージを与えて${n}枚引ける`, gangunuse: n => `自分のギャング1体に1ダメージを与えて、同じ色のエナを${n}枚未使用に戻せる`, gangena: n => `自分の他のギャング1体に1ダメージを与えて${n}枚引ける（破壊されたら一番上は使用済みでエナへ）`,
  breakself: () => 'このホロビトを破壊', hurtback: () => 'このラインより後ろにいる相手のホロビト全部に1ダメージ', payself: n => `墓地にあるなら、エナ${n}で手札に戻せる`, overhand: () => 'このカードを手札に戻せる',
  breaktop: () => '正面の一番上のカードを破壊', bothback: n => `正面がコスト${n}以下なら、このカードと正面の一番上のカードを手札に戻す`, famdd: () => 'このラウンド、自分の他のファミリーはダブルダメージ', deckena: n => `山札の上${n}枚を使用済みでエナに置く`, deckenafresh: n => `山札の上${n}枚を未使用でエナに置く`, enahand: n => `自分のエナ${n}枚を手札に戻す`, enaswap: () => 'エナ1枚を手札に戻し、手札1枚を使用済みでエナに置ける', selfena: () => 'このカードを使用済みでエナに置く',
};
const splitTok = s => { const m = /^([A-Za-z]+)(.*)$/.exec(s) || [, s, '']; return [m[1], m[2]]; };
const fxCache = new Map();
function parseFx(s) {
  if (!s) return [];
  if (fxCache.has(s)) return fxCache.get(s);
  const out = s.split(';').map(x => x.trim()).filter(Boolean).map(part => {
    let t = '', conds = [], body = part;
    const m = /^([a-z]+):(.*)$/.exec(body);
    if (m) { t = m[1]; body = m[2]; }
    if (t === 'req' || t === 'play') return { t, conds: body.split('&').map(splitTok), a: '', n: '' };
    const i = body.lastIndexOf('>');
    if (i >= 0) { conds = body.slice(0, i).split('&').map(splitTok); body = body.slice(i + 1); }
    const [a, n] = splitTok(body);
    return { t, conds, a, n };
  });
  fxCache.set(s, out);
  return out;
}
function fxErrors(s) {
  const e = [];
  for (const f of parseFx(s)) {
    if (f.t && !TIMING[f.t] && f.t !== 'req' && f.t !== 'play') e.push(`タイミング「${f.t}」はありません`);
    for (const [c] of f.conds) if (!CONDN[c]) e.push(`条件「${c}」はありません`);
    if (f.t === 'req' || f.t === 'play') continue;
    if (!(f.t ? ACTN : STATN)[f.a]) e.push(`動き「${f.a}」は${f.t ? '' : 'タイミングなしでは'}使えません`);
  }
  return e;
}
function descFx(c) {
  return parseFx(c.fx).map(f => {
    const cs = f.conds.map(([k, n]) => (CONDN[k] ? CONDN[k](n, c.c) : k)).join('・');
    if (f.t === 'req') return `使える条件：${cs}`;
    if (f.t === 'play') return `出せる条件：${cs}`;
    const b = ((f.t ? ACTN : STATN)[f.a] || (() => f.a))(f.n);
    return (f.t ? (TIMING[f.t] || f.t) + '：' : '') + (cs ? `${cs}なら、` : '') + b;
  });
}
/* カードが持つ「いつも働く効果」の種類を控える（持っていない効果は、調べるまでもない） */
const STS = new WeakMap(), stOf = d => { let v = STS.get(d); if (!v) STS.set(d, (v = new Set(parseFx(d.fx).filter(f => !f.t).map(f => f.a)))); return v; };
class Game extends GameBase {
  // cfg: {decks:[{番号:枚数},…], names, seed, first?}   io: {ask(req)→番号, ev(種類)}
  constructor(cfg, db, io) {
    super(cfg, db, io);
    this.v = cfg.v || 1; this.auto = cfg.mode === 'cpu' ? 1 : -1; // v 4＝同時に発動した効果の順番・割れたハートを見る順番を選ぶ。バトル後の処理を公式の総合ルール（6.3.2・7.8）とFAQの順番に合わせた。v 3＝1ダメージを与える相手が1体でも聞く。v 2＝使うエナ・山札の下に置く順番を選ぶ（前の版の記録は、自動のまま再現する）。auto＝聞かずに自動で決める人
    this.bl = -1;
    let u = 1;
    this.P = cfg.decks.map(d => ({
      deck: this.shuffle(Object.keys(d).sort().flatMap(id => Array.from({ length: d[id] }, () => id)).map(id => ({ u: u++, id }))),
      hand: [], hearts: [], ena: [], grave: [], chk: [], line: [null, null, null, null, null], zone: [[], [], [], [], []],
    }));
    this.first = this.pickFirst(cfg);
  }
  order() { return [this.first, 1 - this.first]; }
  top(p, l) { const s = this.P[p].line[l]; return s && s.cs[s.cs.length - 1]; }
  fx(c) { return c.sil === this.round && this.round ? [] : parseFx(this.d(c).fx); }

  /* ---- 条件・数値 ---- */
  cond([k, n], x) {
    const { p, l } = x, P = this.P[p], s = P.line[l], z = P.zone[l] || [], N = +n, col = this.d(x.c).c;
    const holo = P.line.filter(Boolean), un = s ? s.cs.length - 1 : 0;
    switch (k) {
      case 'ena': return P.ena.filter(e => this.d(e.c).c === col).length >= N;
      case 'enaall': return P.ena.length >= N;
      case 'line': { const [a, b] = n.split('-').map(Number); return l + 1 >= a && l + 1 <= (b || a); }
      case 'up': return !!s && !s.down;
      case 'down': return !!s && s.down;
      case 'own': return holo.length >= N;
      case 'same': return P.line.filter((q, i) => q && this.d(this.top(p, i)).c === col).length >= N;
      case 'boosted': return z.some(q => q.as === 'B');
      case 'skilled': if (this.v >= 4) return this.used(p, l).some(c => c !== x.c); return z.some(q => q.as === 'W' && q.c !== x.c);
      case 'under': return un >= N;
      case 'undermax': return un <= N;
      case 'undermore': { const o = this.P[1 - p].line[l]; return un > (o ? o.cs.length - 1 : 0); }
      case 'front': return [0, 1].reduce((t, i) => t + (P.line[i] ? P.line[i].cs.length - 1 : 0), 0) >= N;
      case 'oppskill': if (this.v >= 4) return this.used(1 - p, l).length > 0; return this.P[1 - p].zone[l].some(q => q.as === 'W');
      case 'otherfam': return P.line.some((q, i) => q && i !== l && (RACE_OF(this.d(this.top(p, i)).r) === 'ファミリー'));
      case 'first': return this.first === p;
      case 'dheart': return P.hearts.some(h => h.down);
      case 'hand': return P.hand.length >= N;
      case 'adj': return [l - 1, l + 1].some(i => i >= 0 && i < 5 && P.line[i] && this.pw(p, i) >= N);
      /* 共鳴：働く時点で、そのラインのホロビトの種族で決まる（使ったあとに変わったり、いなくなったりしたら働かない。公式FAQ） */
      case 'race': if (this.v >= 4) { const t = s && this.d(this.top(p, l)).r; return !!t && (t === n.slice(1) || RACE_OF(t) === n.slice(1)); } { const u = z.find(q => q.c === x.c && q.r); if (u) return u.r === n.slice(1); } return !!s && this.d(this.top(p, l)).r === n.slice(1);
      case 'fam': return P.line.filter((q, i) => q && RACE_OF(this.d(this.top(p, i)).r) === 'ファミリー').length >= N;
      case 'kinds': return this.kinds(p, l) >= N;
      case 'lost': return P.lost === this.round;
      case 'dblnow': return x.c.dr === this.round;
      case 'overcost': return !!x.over && this.d(x.over).cost >= N;
      case 'overdiff': return !!x.over && this.d(x.over).n !== this.d(x.c).n;
    }
    return false;
  }
  ok(f, x) { return f.conds.every(c => this.cond(c, x)); }
  stat(p, l, key) {
    const c = this.top(p, l); if (!c || !stOf(this.d(c)).has(key) || (key === 'BAR' && this.stat(1 - p, l, 'NOBAR'))) return 0;
    let v = 0;
    for (const f of this.fx(c)) if (!f.t && f.a === key && this.ok(f, { p, l, c })) v += +f.n || 1;
    return v;
  }
  kinds(p, l) { const s = this.P[p].line[l]; return s ? new Set(s.cs.slice(0, -1).map(c => this.d(c).n)).size : 0; } // 下にあるカードの種類（同じ名前は1種類）
  near(p, l, key) { return [l - 1, l + 1].reduce((t, i) => t + (i >= 0 && i < 5 ? this.stat(p, i, key) : 0), 0); }
  famdd(p, l) { return RACE_OF(this.d(this.top(p, l)).r) === 'ファミリー' && this.P[p].line.some((s, i) => s && i !== l && this.top(p, i).fdd === this.round && this.top(p, i).sil !== this.round); }
  stay(p, l) { if (!this.stat(p, l, 'STAY')) return false; this.say(`${this.nm(this.top(p, l))}はバトルラインを離れない`, p); return true; }
  zpow(p, l, q) {
    const d = this.d(q.c);
    if (q.as === 'B') return 2000;
    return d.pow + parseFx(d.fx).filter(f => !f.t && (f.a === 'P' || f.a === 'KP') && this.ok(f, { p, l, c: q.c })).reduce((t, f) => t + +f.n * (f.a === 'KP' ? this.kinds(p, l) : 1), 0);
  }
  pw(p, l) {
    const c = this.top(p, l); if (!c) return 0;
    let v = this.stat(p, l, 'P') + this.stat(p, l, 'KP') * this.kinds(p, l) + this.near(p, l, 'ADJP');
    if (RACE_OF(this.d(c).r) === 'ブラッド') for (let i = 0; i < 5; i++) v += this.stat(p, i, 'BLP');
    if (this.one(p, l)) v += this.odp(p, l);
    v = this.d(c).pow + v * (v > 0 && this.stat(p, l, 'UPX') ? 2 : 1); // ここまでが「ホロビトの効果」で上がる分。ワザとブーストは、この下
    if (!this.noup(p, l)) for (const q of this.P[p].zone[l]) v += this.zpow(p, l, q);
    return Math.max(0, v);
  }
  one(p, l) { return (this.v >= 4 ? this.used(p, l) : this.P[p].zone[l].filter(q => q.as === 'W').map(q => q.c)).some(c => this.d(c).cost === 1); } // コスト1のワザを使っているか
  odp(p, l) { let v = 0; if (RACE_OF(this.d(this.top(p, l)).r) === 'オーダー') for (let i = 0; i < 5; i++) v += this.stat(p, i, 'ODP'); return v; }
  sure(p, l) { return !!this.stat(p, l, 'WIN'); }
  fp(p, l) { return this.sure(p, l) ? 1e6 : this.pw(p, l); } // 勝ち負けの見こみに使う強さ（CPU用）
  noup(p, l) { return !!(this.stat(p, l, 'NOUP') || this.stat(p, l, 'NOUPB') || this.stat(1 - p, l, 'NOUPB')); }
  cost(p, l) { return this.d(this.top(p, l)).cost + this.stat(p, l, 'COSTUP') - this.stat(p, l, 'COSTDOWN'); }
  pdmg(p, l) { // 勝ったときにプレイヤーへ与える量
    let v = !this.P[p].line[l] ? 1 : this.stat(p, l, 'TD') ? 3 : this.stat(p, l, 'DD') || this.famdd(p, l) ? 2 : 1;
    if (this.P[p].line[l]) { v += this.near(p, l, 'ADJX'); if (!l) for (let i = 1; i < 5; i++) v += this.stat(p, i, 'FRX'); }
    for (const q of this.P[p].zone[l]) if (q.as === 'W') for (const f of parseFx(this.d(q.c).fx)) if (!f.t && f.a === 'X' && this.ok(f, { p, l, c: q.c })) v += +f.n;
    return v;
  }

  /* ---- 効果の発動 ---- */
  async fire(t, list, more = {}) {
    if (this.v >= 4) return this.fireAll(t, list, more);
    // 先手の効果から順に
    const L = [];
    for (const p of this.order()) for (const x of list) if (x && x.p === p && x.c) L.push(x);
    for (const x of L) for (const f of x.zone ? parseFx(this.d(x.c).fx) : this.fx(x.c)) {
      const y = { ...x, ...more };
      if (f.t !== t) continue;
      const ok = this.ok(f, y);
      if (t === 'enter' || t === 'dbl') { // 出たときの効果は、働いたか・条件が足りないかをいつも知らせる（だまって終わると、動いていないように見える）
        const c = this.d(x.c).c, m = `${this.nm(x.c)}の出たとき効果：` + (ok ? (ACTN[f.a]?.(f.n) || '') : `条件（${f.conds.map(([k, n]) => (CONDN[k] ? CONDN[k](n, c) : k)).join('・')}）が足りません`);
        if (!ok) this.say(m, x.p); await this.ev('note', { m });
      }
      if (ok) await this.run(f, y);
    }
  }
  /* 同時に発動した効果（総合ルール 7.8・8.1.2）：先手の効果を全部、そのあと後手。同じ人の別々のカードなら、どれから使うかを選ぶ。1枚のカードの中は上から順。
   * 途中で条件が合うようになった効果は働き、合わなくなった効果・その場からいなくなったカードの効果は働かない */
  async fireAll(t, list, more) {
    const L = [], stay = ['end', 'sumstart', 'sumend'].includes(t);
    for (const p of this.order()) for (const x of list) if (x && x.p === p && x.c) {
      let was = null, key = ''; // 1つの文を何個かの動きに分けた効果（「回復し、1枚引く」など）は、ひとまとまりで働く（途中で条件が変わっても、最後まで行う）
      for (const f of x.zone || x.grave ? parseFx(this.d(x.c).fx) : this.fx(x.c)) if (f.t === t && (f.a === 'payself') === !!x.grave) { const k = f.conds.map(c => c.join('')).join('&'); if (was && k === key) was.F.push(f); else L.push((was = { x, f, F: [f], y: { ...x, ...more } })); key = k; }
    }
    const ok = ({ x, f, y }) => (x.grave ? this.P[x.p].grave.includes(x.c) : x.zone ? !stay || this.P[x.p].zone[x.l].some(z => z.c === x.c) : (!stay || this.top(x.p, x.l) === x.c) && this.fx(x.c).includes(f)) && this.ok(f, y);
    const note = ({ x, f }, m) => (t === 'enter' || t === 'dbl' ? this.ev('note', { m: `${this.nm(x.c)}の出たとき効果：${m}` }) : undefined); // 出たときの効果は、働いたか・条件が足りないかをいつも知らせる
    for (;;) {
      const p = this.order().find(p => L.some(e => e.x.p === p && ok(e))); if (p === undefined) break;
      const R = L.filter(e => e.x.p === p && ok(e)), S = [...new Set(R.map(e => e.x.c))]; let c = S[0];
      if (S.length > 1 && p !== this.auto && new Set(R.map(e => e.F.map(f => f.a + f.n).join())).size > 1) c = (await this.ask(p, 'fxorder', '同時に発動した効果です。先に使うカードを選んでください', S.map(c => ({ k: 'card', c, label: this.d(c).n })))).c;
      for (const e of R) if (e.x.c === c && ok(e)) { L.splice(L.indexOf(e), 1); await note(e, e.F.map(f => ACTN[f.a]?.(f.n) || '').join('、')); for (const f of e.F) await this.run(f, e.y); }
    }
    if (t === 'enter' || t === 'dbl') for (const e of L) if (!this.ok(e.f, e.y)) { const m = `条件（${e.f.conds.map(([k, n]) => (CONDN[k] ? CONDN[k](n, this.d(e.x.c).c) : k)).join('・')}）が足りません`; this.say(`${this.nm(e.x.c)}の出たとき効果：${m}`, e.x.p); await note(e, m); }
  }
  later(t, x) { if (this.hold) { this.hold.push([t, x]); return; } return this.fire(t, [x]); } // ダメージを同時に与える間は、ダウン・破壊の効果をためておく
  at(p, l) { return { p, l, c: this.top(p, l) }; }
  draw(p, n, quiet) {
    let k = 0;
    while (k < n && this.P[p].deck.length) { this.P[p].hand.push(this.P[p].deck.pop()); k++; }
    if (!quiet && k) this.say(`${this.names[p]}：${k}枚引いた`, p);
  }
  async heal(p, l) { // ダウンしていなくても「回復したとき」は働く
    const s = this.P[p].line[l]; if (!s) return;
    const t0 = this.top(p, l); // 回復したあとに別のホロビトが重なったら、もう「回復したホロビト」ではない
    if (s.down) this.say(`${this.nm(t0)}が回復`, p); s.down = false;
    await this.fire('healed', [this.at(p, l)]);
    for (let i = 0; i < 5; i++) if (this.P[p].line[i] && this.P[p].line[l] === s && (this.v < 4 || this.top(p, l) === t0)) await this.fire('allyheal', [this.at(p, i)], { hl: l });
  }
  lines(p, f = () => true) { return this.P[p].line.map((s, l) => (s && f(s, l) ? { k: 'line', p, l, label: `第${l + 1}ライン ${this.d(this.top(p, l)).n}` } : null)).filter(Boolean); }
  hands(p, f) { return this.P[p].hand.filter(c => f(this.d(c))).map(c => ({ k: 'hand', u: c.u, c, label: this.d(c).n })); }
  enas(p, f) { return this.P[p].ena.map((e, i) => (f(e) ? { k: 'ena', i, e, c: e.c, label: `${this.d(e.c).n}（${e.used ? '使用済み' : '未使用'}）` } : null)).filter(Boolean); }
  swap(p, a, b) {
    const L = this.P[p].line; [L[a], L[b]] = [L[b], L[a]];
    this.say(`${this.names[p]}：第${a + 1}と第${b + 1}ラインを入れ替え`, p);
  }
  async discard(p, text) {
    const o = await this.ask(p, 'discard', text, this.hands(p, () => true));
    if (o) { this.P[p].grave.push(this.take(this.P[p].hand, o.c)); this.say(`${this.names[p]}：${this.nm(o.c)}を捨てた`, p); }
  }
  async unuse(p, f = () => true) {
    const o = await this.ask(p, 'unuse', '未使用に戻すエナを選んでください', this.enas(p, e => e.used && f(e)));
    if (o) { o.e.used = false; this.say(`${this.names[p]}：エナを1枚未使用に戻した`, p); }
  }
  async run(f, x) {
    const { p, l, c } = x, q = 1 - p, P = this.P[p], n = +f.n || 0, me = this.nm(c), here = () => this.top(p, l) === c;
    this.say(`${me}の効果`, p);
    switch (f.a) {
      case 'draw': this.draw(p, n || 1); break;
      case 'healself': await this.heal(p, l); break;
      case 'healopp': await this.heal(q, l); break;
      case 'healany': { const o = await this.ask(p, 'heal', '回復させるホロビトを選んでください', this.lines(p)); if (o) await this.heal(p, o.l); break; }
      case 'dmgself': if (here()) await this.hurt(p, l); break;
      case 'hit': await this.hitPlayer(q, n || 1, true); break;
      case 'enatrash': { const o = await this.ask(p, 'enatrash', '墓地に置くエナを選んでください', this.enas(p, () => true)); if (o) { P.ena.splice(o.i, 1); P.grave.push(o.c); this.say(`${this.names[p]}：エナの${this.nm(o.c)}を墓地へ`, p); } break; }
      case 'playcol': case 'playfam': case 'playany': {
        const t = P.line.indexOf(null); if (t < 0) break;
        const o = await this.may(p, 'playfree', `無料で出すホロビトを選んでください（コスト${n}以下）`, this.hands(p, d => d.k === 'H' && d.cost <= n && (f.a === 'playany' || (f.a === 'playcol' ? d.c === this.d(c).c : RACE_OF(d.r) === 'ファミリー'))).filter(o => this.canEnter(p, o.c, t)));
        if (o) await this.place(p, this.take(P.hand, o.c), { l: t, mode: 'new' }); break;
      }
      case 'enaheal': await this.unuse(p, e => this.d(e.c).c === this.d(c).c); await this.heal(p, l); break;
      case 'swapany': case 'swapadj': { const o = await this.may(p, 'swap', '位置を入れ替えるホロビトを選んでください', this.lines(p, (s, i) => i !== l && (f.a === 'swapany' || Math.abs(i - l) === 1)), '入れ替えない', { from: l }); if (o && here()) this.swap(p, l, o.l); break; }
      case 'swapopp': { if (!this.P[q].line[l]) break; const o = await this.may(p, 'swapopp', '正面に呼びこむ相手のホロビトを選んでください', this.lines(q, (s, i) => i !== l), '入れ替えない', { from: l }); if (o) this.swap(q, l, o.l); break; }
      case 'moveopen': { const o = await this.may(p, 'move', '移動先のライン（相手だけがいるライン）を選んでください', this.lines(q, (s, i) => !P.line[i]), '移動しない', { from: l }); if (o && here()) { P.line[o.l] = P.line[l]; P.line[l] = null; this.say(`${me}が第${o.l + 1}ラインへ移動`, p); } break; }
      case 'peek': { const t = P.deck[P.deck.length - 1]; if (!t) break; const o = await this.ask(p, 'peek', '山札の一番上のカードです', [{ k: 'yes', label: '上に残す' }, { k: 'bot', label: '一番下に置く' }], { show: [t] }); if (o.k === 'bot') { P.deck.unshift(P.deck.pop()); this.say(`${this.names[p]}：山札の上のカードを一番下へ`, p); } break; }
      case 'tuck': {
        const h = await this.may(p, 'tuck', `下に入れる手札を選んでください（コスト${n}以下のホロビト）`, this.hands(p, d => d.k === 'H' && d.cost <= n)); if (!h) break;
        const o = await this.ask(p, 'tuckto', 'どのホロビトの一番下に入れますか', this.lines(p));
        if (o) { P.line[o.l].cs.unshift(this.take(P.hand, h.c)); this.say(`${this.nm(h.c)}を第${o.l + 1}ラインの一番下へ`, p); this.draw(p, 1); } break;
      }
      case 'reveal': { const o = await this.may(p, 'reveal', `見せるホロビトを選んでください（コスト${n}以上）`, this.hands(p, d => d.k === 'H' && d.cost >= n), '見せない'); if (o) { this.say(`${this.names[p]}：手札の${this.nm(o.c)}を見せた`, p); this.draw(p, 1); } break; }
      case 'discopp': await this.discard(q, '捨てる手札を選んでください'); break;
      case 'crush': if (this.P[q].line[l] && this.pw(p, l) >= 2 * this.pw(q, l) && !this.stay(q, l)) { if (this.v >= 4 && this.stat(q, l, 'IND')) { this.say(`${this.nm(this.top(q, l))}は破壊されない`, q); break; } x.b && (x.b.crushed = true); await this.destroy(q, l); } break;
      case 'barhit': if (x.late) { x.late.push(this.stat(p, l, 'BAR')); break; } await this.hitPlayer(q, this.stat(p, l, 'BAR'), true); break;
      case 'unuse': for (let i = 0; i < (n || 1); i++) await this.unuse(p); break;
      case 'nextline': {
        if (l > 3 || !P.line[l + 1]) break;
        const o = await this.may(p, 'next', '次のラインでも使うワザを選んでください', P.zone[l].filter(z => z.as === 'W' && this.d(z.c).cost === n && this.canWaza(p, l + 1, z.c)).map(z => ({ k: 'card', z, c: z.c, label: this.d(z.c).n })), '使わない');
        if (o) { this.take(P.zone[l], o.z); await this.useWaza(p, l + 1, o.c, 'W'); } break;
      }
      case 'discw': { const o = await this.may(p, 'discw', `捨てるワザを選んでください（コスト${n}以上）`, this.hands(p, d => d.k === 'W' && d.cost >= n), '捨てない'); if (o) { P.grave.push(this.take(P.hand, o.c)); this.say(`${this.names[p]}：${this.nm(o.c)}を捨てた`, p); await this.unuse(p); } break; }
      case 'graveena': for (const r of this.order()) { const o = await this.may(r, 'graveena', 'エナに置く墓地のワザを選んでください', this.P[r].grave.filter(g => this.d(g).k === 'W').map(g => ({ k: 'card', c: g, label: this.d(g).n })), '置かない'); if (o) { this.P[r].ena.push({ c: this.take(this.P[r].grave, o.c), used: true }); this.say(`${this.names[r]}：墓地の${this.nm(o.c)}をエナへ`, r); } } break;
      case 'topena': for (const r of this.order()) if (this.P[r].deck.length) { const t = this.P[r].deck.pop(); this.P[r].ena.push({ c: t, used: true }); this.say(`${this.names[r]}：山札の${this.nm(t)}がエナへ`, r); } break;
      case 'searchw': case 'searchdbl': {
        const s = P.deck.splice(-n).reverse(); if (!s.length) break;
        const W = f.a === 'searchw' ? 'ワザ' : 'ダブルオーバービートを持つカード', w = s.filter(t => (f.a === 'searchw' ? this.d(t).k === 'W' : parseFx(this.d(t).fx).some(g => !g.t && g.a === 'DBL'))).map(t => ({ k: 'card', c: t, label: this.d(t).n })); // 1枚もなくても、見た札は必ず見せる
        const o = await this.ask(p, 'search', `${me}：山札の上${s.length}枚です。${W}${w.length ? 'を1枚手札に加えられます' : 'はありませんでした'}`, [...w, { k: 'no', label: w.length ? '加えない' : 'OK' }], { show: s, force: true });
        if (o.k !== 'no') { P.hand.push(this.take(s, o.c)); this.say(`${this.names[p]}：${this.nm(o.c)}を手札に加えた`, p); } else this.say(`${this.names[p]}：手札に加えなかった`, p);
        if (this.v < 2 || p === this.auto || s.every(c => sameNo(c.id, s[0].id))) { P.deck.unshift(...this.shuffle(s)); break; }
        const down = []; while (s.length > 1) down.push(this.take(s, (await this.ask(p, 'order', '山札の下に置く順番を、上にしたいカードから選んでください', s.map(t => ({ k: 'card', c: t, label: this.d(t).n })))).c));
        P.deck.unshift(...s, ...down.reverse()); this.say(`${this.names[p]}：残りを好きな順番で山札の下に置いた`, p); break; // 山札は配列の最後が一番上
      }
      case 'selfhand':
        if (x.zone) { const z = P.zone[l].find(z => z.c === c); if (z) { this.take(P.zone[l], z); P.hand.push(c); this.say(`${me}が手札に戻った`, p); } } else if (here()) this.popTop(p, l);
        break;
      case 'gravew': { const o = await this.may(p, 'gravew', '手札に戻す墓地のワザを選んでください', P.grave.filter(g => this.d(g).k === 'W' && this.d(g).cost === n).map(g => ({ k: 'card', c: g, label: this.d(g).n })), '戻さない'); if (o) { P.hand.push(this.take(P.grave, o.c)); this.say(`${this.names[p]}：墓地の${this.nm(o.c)}を手札へ`, p); } break; }
      case 'enaw': { const o = await this.may(p, 'enaw', '無料で使うエナのワザを選んでください', this.enas(p, e => this.d(e.c).k === 'W' && this.d(e.c).c === 'B' && this.d(e.c).cost <= n && this.canWaza(p, l, e.c)), '使わない'); if (o) { P.ena.splice(o.i, 1); await this.useWaza(p, l, o.c, 'W'); } break; }
      case 'bounce': if (this.P[q].line[l] && this.cost(q, l) <= n && !this.stay(q, l)) this.popTop(q, l); break;
      case 'heartup': if (P.hearts.some(h => h.down)) this.healHearts(p); else if (P.deck.length) { P.hearts.push({ c: P.deck.pop(), down: true }); this.say(`${this.names[p]}：ハートが1枚増えた`, p); } break;
      case 'bothheart': for (const r of this.order()) this.healHearts(r); break;
      case 'reuse': P.ena.forEach(e => (e.used = false)); for (let i = 0; i < n; i++) { const left = this.enas(p, e => !e.used); const o = left.length <= n - i ? left[0] : await this.ask(p, 'reuse', `使用済みにするエナを選んでください（あと${n - i}枚）`, left); if (!o) break; o.e.used = true; } break;
      case 'silence': { const t = this.top(q, l); if (t) { t.sil = this.round; this.say(`${this.nm(t)}はこのラウンド効果を失う`, q); } break; }
      case 'hitfin': await this.hitPlayer(q, n || 1, false); break;
      case 'heartheal': this.healHearts(p); break;
      case 'unusecol': await this.unuseCol(p, c, n || 1); break;
      case 'enaplay': {
        const o = await this.ask(p, 'enaplay', `エナを1枚選んでください（コスト${n}以下の${COLN[this.d(c).c]}ホロビトなら出し、ちがえば墓地へ）`, this.enas(p, () => true)); if (!o) break;
        const d = this.d(o.c), t = P.line.indexOf(null);
        if (d.k === 'H' && d.c === this.d(c).c && d.cost <= n) { if (t >= 0 && this.canEnter(p, o.c, t)) { P.ena.splice(o.i, 1); await this.place(p, o.c, { l: t, mode: 'new' }); } else this.say(`${this.nm(o.c)}を出せるラインがない`, p); }
        else { P.ena.splice(o.i, 1); P.grave.push(o.c); this.say(`${this.names[p]}：エナの${this.nm(o.c)}を墓地へ`, p); }
        break;
      }
      case 'overcom': {
        const h = x.hl; if (!P.line[h] || this.stat(p, h, 'NOV')) break;
        const k = this.cost(p, h), o = await this.may(p, 'playfree', `《${this.d(this.top(p, h)).n}》に無料で重ねるコミューンを選んでください（コスト${k + 1}〜${k + n}）`, this.hands(p, d => d.k === 'H' && RACE_OF(d.r) === 'コミューン' && d.cost > k && d.cost <= k + n && !parseFx(d.fx).some(g => g.a === 'NHO')).filter(o => this.canEnter(p, o.c, h)));
        if (o) await this.place(p, this.take(P.hand, o.c), { l: h, mode: 'over' }); break;
      }
      case 'disall': if (P.hand.length) { this.say(`${this.names[p]}：手札${P.hand.length}枚を全部捨てた`, p); P.grave.push(...P.hand.splice(0)); } break;
      case 'paydown': {
        if (!here()) break;
        const s = P.line[l], un = () => s.cs.slice(0, -1).map(g => ({ k: 'card', c: g, label: this.d(g).n }));
        let o = s.cs.length > n ? await this.may(p, 'paydown', `墓地に置く下のカードを選んでください（${n}枚。置かないと1ダメージ）`, un(), '置かない') : null;
        if (!o) { await this.hurt(p, l); break; }
        for (let i = 0; o; o = ++i < n ? await this.ask(p, 'paydown', `墓地に置く下のカードを選んでください（あと${n - i}枚）`, un()) : null) { P.grave.push(this.take(s.cs, o.c)); this.say(`${this.names[p]}：下の${this.nm(o.c)}を墓地へ`, p); }
        break;
      }
      case 'kinddraw': { const k = this.kinds(p, l); if (k) this.draw(p, k); break; }
      case 'undertuck': { const z = P.zone[l].find(z => z.c === c); if (z && P.line[l]) { this.take(P.zone[l], z); P.line[l].cs.unshift(c); this.say(`${me}を第${l + 1}ラインの一番下へ`, p); } break; }
      case 'gravewany': case 'gravewmust': { const L = P.grave.filter(g => this.d(g).k === 'W').map(g => ({ k: 'card', c: g, label: this.d(g).n })), t = '手札に戻す墓地のワザを選んでください', o = f.a === 'gravewany' ? await this.may(p, 'gravew', t, L, '戻さない') : await this.ask(p, 'gravew', t, L); if (o) { P.hand.push(this.take(P.grave, o.c)); this.say(`${this.names[p]}：墓地の${this.nm(o.c)}を手札へ`, p); } break; }
      case 'gravewaza': { const o = await this.may(p, 'enaw', '無料で使う墓地のワザを選んでください', P.grave.filter(g => { const d = this.d(g); return d.k === 'W' && d.c === this.d(c).c && d.cost === n && this.canWaza(p, l, g); }).map(g => ({ k: 'card', c: g, label: this.d(g).n })), '使わない'); if (o) await this.useWaza(p, l, this.take(P.grave, o.c), 'W'); break; }
      case 'discwcol': { const o = await this.may(p, 'discw', '捨てるワザを選んでください', this.hands(p, d => d.k === 'W'), '捨てない'); if (o) { P.grave.push(this.take(P.hand, o.c)); this.say(`${this.names[p]}：${this.nm(o.c)}を捨てた`, p); await this.unuseCol(p, c, n || 1); } break; }
      case 'endsum': if (this.phase === '召喚' && this.turn === p) { this.endSum = true; this.say(`${this.names[p]}：召喚フェイズを終えた`, p); } break;
      case 'hurtany': case 'hurtgang': { const o = await this.ask(p, 'hurt', `${me}が出たので効果：1ダメージを与える自分のホロビトを選んでください`, this.gang(p, f.a === 'hurtany'), { force: this.v > 2 && p !== this.auto }); /* v 3：選べるのが1体（このホロビト自身など）でも、だまって決めずに見せる */ if (o) await this.hurt(p, o.l); break; }
      case 'gangdraw': case 'gangunuse': case 'gangena': {
        const o = await this.may(p, 'hurt', `${me}の効果${f.t === 'sumstart' ? '（召喚フェイズのはじめ）' : ''}：1ダメージを与える自分のギャングを選んでください`, this.gang(p).filter(o => f.a !== 'gangena' || o.l !== l), '与えない'); if (!o) break;
        await this.hurt(p, o.l, f.a === 'gangena');
        if (f.a === 'gangunuse') await this.unuseCol(p, c, n || 1); else this.draw(p, n || 1); break;
      }
      case 'breakself': if (here()) { if (this.stat(p, l, 'IND')) this.say(`${me}は破壊されない`, p); else await this.destroy(p, l); } break;
      case 'hurtback': { // 同時に1ダメージ → そのあと、ダウン・破壊の効果
        const H = (this.hold = []); for (let i = l + 1; i < 5; i++) if (this.P[q].line[i]) await this.hurt(q, i); this.hold = null;
        for (const [t, y] of H) await this.fire(t, [y]); break;
      }
      case 'payself': { // 墓地のワザが、自分でエナを払って手札に戻る
        const w = this.d(c).c; if (!P.grave.includes(c) || !this.payable(p, n, w, false)) break;
        if (await this.may(p, 'payself', `${me}：エナを${n}枚使って、墓地から手札に戻しますか？`, [{ k: 'yes', label: `エナ${n}枚で戻す` }], '戻さない', { show: [c], force: true })) { await this.pay(p, n, c, false); P.hand.push(this.take(P.grave, c)); this.say(`${this.names[p]}：墓地の${me}を手札へ`, p); } break;
      }
      case 'overhand': { // 重なる直前に、このカードだけを抜く（下のカードは残る）
        const s = P.line[l]; if (!here()) break;
        if (await this.may(p, 'overhand', `${me}を手札に戻しますか？`, [{ k: 'yes', label: '手札に戻す' }], '戻さない', { show: [c], force: true })) { this.take(s.cs, c); P.hand.push(c); if (!s.cs.length) P.line[l] = null; this.say(`${me}が手札に戻った`, p); } break;
      }
      case 'breaktop': if (this.P[q].line[l] && !this.stay(q, l)) await this.destroyTop(q, l); break;
      case 'bothback': if (this.P[q].line[l] && this.cost(q, l) <= n) { if (here()) this.popTop(p, l); if (!this.stay(q, l)) this.popTop(q, l); } break;
      case 'famdd': c.fdd = this.round; break;
      case 'deckena': case 'deckenafresh': { let k = 0; while (k < (n || 1) && P.deck.length) { P.ena.push({ c: P.deck.pop(), used: f.a === 'deckena' }); k++; } if (k) this.say(`${this.names[p]}：山札の上${k}枚をエナへ`, p); break; }
      case 'enaswap': {
        const o = await this.may(p, 'enaswap', '手札に戻すエナを選んでください（かわりに手札1枚を使用済みでエナに置きます）', this.enas(p, () => true), '戻さない'); if (!o) break;
        P.ena.splice(o.i, 1); P.hand.push(o.c); this.say(`${this.names[p]}：エナの${this.nm(o.c)}を手札へ`, p);
        const h = await this.ask(p, 'enaput', 'エナに置く手札を選んでください（使用済みで置きます）', this.hands(p, () => true));
        if (h) { P.ena.push({ c: this.take(P.hand, h.c), used: true }); this.say(`${this.names[p]}：${this.nm(h.c)}をエナへ（使用済み）`, p); }
        break;
      }
      case 'selfena': { const z = P.zone[l].find(z => z.c === c); if (z) { this.take(P.zone[l], z); P.ena.push({ c, used: true }); this.say(`${me}をエナへ（使用済み）`, p); } break; }
      case 'enahand': for (let i = 0; i < n; i++) { const o = await this.ask(p, 'enahand', `手札に戻すエナを選んでください（あと${n - i}枚）`, this.enas(p, () => true)); if (!o) break; P.ena.splice(o.i, 1); P.hand.push(o.c); this.say(`${this.names[p]}：エナの${this.nm(o.c)}を手札へ`, p); } break;
    }
    await this.ev('fx');
  }
  async unuseCol(p, c, n) { for (let i = 0; i < n; i++) await this.unuse(p, e => this.d(e.c).c === this.d(c).c); }
  gang(p, any) { return this.lines(p, (s, i) => any || RACE_OF(this.d(this.top(p, i)).r) === 'ギャング'); }
  healHearts(p) { if (this.P[p].hearts.some(h => h.down)) { this.P[p].hearts.forEach(h => (h.down = false)); this.say(`${this.names[p]}：ハートが回復`, p); } }
  popTop(p, l) { // 一番上だけ手札へ。残ったホロビトは状態（ダウンかどうか）を引きつぐ
    const s = this.P[p].line[l], c = s.cs.pop();
    this.P[p].hand.push(c); if (!s.cs.length) this.P[p].line[l] = null;
    this.say(`${this.nm(c)}が手札に戻った`, p); this.settle(p, l);
  }
  settle(p, l) { // 一番上がいなくなって、残ったのがホロビトでなければ（下に入れたワザなど）、そこのカードは全部墓地へ（総合ルール 9.10.2）
    const s = this.P[p].line[l]; if (!s || this.d(this.top(p, l)).k === 'H') return;
    this.P[p].line[l] = null; this.P[p].grave.push(...s.cs); this.say(`${this.names[p]}：第${l + 1}ラインに残ったカードを墓地へ`, p);
  }

  /* ---- ダメージ ---- */
  async destroyTop(p, l) { // 一番上の1枚だけ破壊。下のカードは状態を引きついで残る
    const s = this.P[p].line[l], c = this.top(p, l); if (!s) return;
    if (this.stat(p, l, 'IND')) return this.say(`${this.nm(c)}は破壊されない`, p);
    if (s.cs.length === 1) return this.destroy(p, l);
    const e = this.stat(p, l, 'TOENA') ? 1 : this.stat(p, l, 'TOENAU') ? 2 : 0;
    this.P[p].lost = this.round; s.cs.pop(); if (e) this.P[p].ena.push({ c, used: e === 2 }); else this.P[p].grave.push(c);
    this.say(`${this.nm(c)}が破壊された${e ? '（エナへ）' : ''}`, p); this.settle(p, l);
    await this.ev('destroy', { p, l }); await this.later('destroyed', { p, l, c });
  }
  async destroy(p, l, ena) { // ena＝一番上のカードを使用済みでエナへ
    const s = this.P[p].line[l]; if (!s) return;
    const c = s.cs[s.cs.length - 1], fresh = this.stat(p, l, 'TOENA') && !ena, toEna = fresh || ena || this.stat(p, l, 'TOENAU');
    this.P[p].line[l] = null; this.P[p].lost = this.round;
    for (const t of s.cs) if (t === c && toEna) this.P[p].ena.push({ c, used: !fresh }); else this.P[p].grave.push(t);
    this.say(`${this.nm(c)}が破壊された${toEna ? '（エナへ）' : ''}`, p);
    await this.ev('destroy', { p, l });
    await this.later('destroyed', { p, l, c });
  }
  async hurt(p, l, ena) {
    const s = this.P[p].line[l]; if (!s) return;
    if (!s.down) { s.down = true; this.say(`${this.nm(this.top(p, l))}がダウン`, p); await this.ev('down', { p, l }); await this.later('downed', this.at(p, l)); }
    else if (this.stat(p, l, 'IND')) this.say(`${this.nm(this.top(p, l))}は破壊されない`, p);
    else await this.destroy(p, l, ena);
  }
  end(w, why) { this.winner = w; this.reason = why; this.phase = '決着'; this.say(why); throw new GameOver(why); }
  async hitPlayer(p, n, safe) {
    if (n <= 0) return;
    const P = this.P[p];
    if (!P.hearts.length) { if (!safe) this.end(1 - p, `${this.names[1 - p]}がトドメを決めた！`); return; }
    this.say(`${this.names[p]}に${n}ダメージ`, p);
    for (let i = 0; i < n && P.hearts.length; i++) { // ハートがなくなったら余りは消える
      const h = P.hearts[P.hearts.length - 1];
      if (h.down) { P.hearts.pop(); P.chk.push(h.c); } else h.down = true;
    }
    await this.ev('hit', { p });
    await this.check(p);
  }
  async check(p) {
    const P = this.P[p];
    while (P.chk.length) {
      const TR = this.v >= 4 ? P.chk.filter(c => this.d(c).tr) : []; // 一度に何枚か割れたら、見る順番を選べる
      const c = TR.length > 1 && p !== this.auto && !TR.every(c => sameNo(c.id, TR[0].id)) ? (await this.ask(p, 'chkorder', `ハートが${P.chk.length}枚割れました。先に確かめるトリガーを選んでください`, TR.map(c => ({ k: 'card', c, label: `${TRN[this.d(c).tr]}トリガー ${this.d(c).n}` })))).c : TR[0] || P.chk[0], d = this.d(c), T = d.tr, opts = [];
      if (T === 'E' || T === 'O') for (const o of this.spots(p, c, { free: true, kinds: T === 'E' ? 'NO' : 'O' })) opts.push(o);
      if (T === 'D') opts.push({ k: 'draw', label: '墓地に置いて3枚引く' });
      if (T === 'L') opts.push({ k: 'last', label: '見せて手札に加え、1枚引く' });
      this.say(`${this.names[p]}：ハートが割れた`, p);
      const o = opts.length ? await this.ask(p, 'trigger', `${TRN[T]}トリガー《${d.n}》`, [...opts, { k: 'no', label: '使わず手札に加える' }], { show: [c] }) : null;
      this.take(P.chk, c);
      if (!o || o.k === 'no') { P.hand.push(c); continue; }
      if (o.k === 'last') this.say(`${this.names[p]}：${this.nm(c)}を見せて手札に加えた`, p);
      else { this.say(`${TRN[T]}トリガー ${this.nm(c)}！`, p); await this.ev('trigger', { p, tr: T }); }
      if (o.k === 'draw') { P.grave.push(c); this.draw(p, 3); }
      else if (o.k === 'play') await this.place(p, c, o);
      else {
        P.hand.push(c); this.draw(p, 1); await this.ev('fx');
        if (P.hearts.length <= 1) {
          const s = await this.may(p, 'trigger', `ハートが1枚以下なので《${d.n}》を無料でオーバービートできます`, this.spots(p, c, { free: true, kinds: 'O', hand: true }), '手札に残す', { show: [c] });
          // カットインは、ほんとうに出した時だけ（手札に加えただけの時は出さない）
          if (s) { this.say(`${TRN[T]}トリガー ${this.nm(c)}！`, p); await this.ev('lasttr', { p, tr: T }); await this.place(p, this.take(P.hand, c), s); }
        }
      }
    }
  }

  /* ---- 出す・使う ---- */
  canEnter(p, c, l) { return parseFx(this.d(c).fx).filter(f => f.t === 'play').every(f => this.ok(f, { p, l, c })); }
  payable(p, n, col, has) { const u = this.P[p].ena.filter(e => !e.used); return u.length >= n && (has || u.some(e => this.d(e.c).c === col)); }
  autoPay(p, n, col, has) { // 自動で払うなら使うエナ：必要な色を1枚入れ、残りは多く余っている色から
    const u = this.P[p].ena.filter(e => !e.used), out = [], cnt = k => u.filter(e => this.d(e.c).c === k).length, use = e => { if (e) out.push(...u.splice(u.indexOf(e), 1)); return !!e; };
    if (!has && n > 0) use(u.find(e => this.d(e.c).c === col));
    while (out.length < n && use(u.slice().sort((a, b) => cnt(this.d(b.c).c) - cnt(this.d(a.c).c))[0]));
    return out;
  }
  async pay(p, n, c, has) { // エナを使用済みにする。どれを使うかは1枚ずつ聞く（画面ではまとめて選ぶ）。選ぶ余地がない時は聞かない
    const col = this.d(c).c;
    if (this.v < 2 || p === this.auto) { this.autoPay(p, n, col, has).forEach(e => (e.used = true)); return; }
    for (let left = n, ok = has; left > 0; left--) {
      const u = this.P[p].ena.filter(e => !e.used);
      if (u.length <= left || u.every(e => sameNo(e.c.id, u[0].c.id))) { u.slice(0, left).forEach(e => (e.used = true)); return; }
      const o = await this.ask(p, 'pay', `${this.nm(c)}に使うエナを${left}枚選んでください`, this.enas(p, e => !e.used && (ok || left > 1 || this.d(e.c).c === col)), { n: left, need: ok ? '' : col });
      o.e.used = true; ok = ok || this.d(o.c).c === col;
    }
  }
  spots(p, c, { free, kinds = 'NO', hand } = {}) {
    const P = this.P[p], d = this.d(c), out = [], F = parseFx(d.fx);
    const pn = pay => (free ? '' : `（エナ${pay}）`);
    if (kinds.includes('N')) {
      const l = P.line.indexOf(null);
      if (l >= 0 && this.canEnter(p, c, l) && (free || this.payable(p, d.cost, d.c, false))) out.push({ k: 'play', c, u: c.u, l, mode: 'new', pay: free ? 0 : d.cost, label: `第${l + 1}ラインに新しく出す${pn(d.cost)}` });
    }
    if (kinds.includes('O') && !(hand && !free && F.some(f => f.a === 'NHO' && !f.t)) && !(hand && F.some(f => f.a === 'NHO'))) {
      const can = l => P.line[l] && !this.stat(p, l, 'NOV');
      for (let l = 0; l < 5; l++) if (can(l) && this.cost(p, l) < d.cost && this.canEnter(p, c, l)) {
        const pay = d.cost - this.cost(p, l), has = this.d(this.top(p, l)).c === d.c;
        if (free || this.payable(p, pay, d.c, has)) out.push({ k: 'play', c, u: c.u, l, mode: 'over', has, pay: free ? 0 : pay, label: `第${l + 1}ラインの${this.d(this.top(p, l)).n}にオーバービート${pn(pay)}` });
      }
      if (F.some(f => f.a === 'DBL')) for (let a = 0; a < 4; a++) {
        const b = a + 1; if (!can(a) || !can(b)) continue;
        const s = this.cost(p, a) + this.cost(p, b); if (s >= d.cost) continue;
        const has = [a, b].some(i => this.d(this.top(p, i)).c === d.c), pay = d.cost - s;
        if (free || this.payable(p, pay, d.c, has)) for (const [l, l2] of [[a, b], [b, a]]) if (this.canEnter(p, c, l)) out.push({ k: 'play', c, u: c.u, l, l2, mode: 'dbl', has, pay: free ? 0 : pay, label: `第${a + 1}・${b + 1}ラインを重ねて第${l + 1}にダブルオーバービート${pn(pay)}` });
      }
    }
    return out;
  }
  async place(p, c, o) {
    const L = this.P[p].line; if (c.dr || o.mode === 'dbl') c.dr = o.mode === 'dbl' ? this.round : 0; // dr … ダブルオーバービートで出たラウンド
    if (o.mode === 'new') { L[o.l] = { cs: [c], down: false }; this.say(`${this.names[p]}：第${o.l + 1}ラインに${this.nm(c)}`, p); }
    else {
      await this.fire('over', [this.at(p, o.l), o.mode === 'dbl' ? this.at(p, o.l2) : null], { over: c });
      const s = L[o.l] || (L[o.l] = { cs: [], down: false });
      this.say(`${this.names[p]}：第${o.l + 1}ラインに${this.nm(c)}を${o.mode === 'dbl' ? 'ダブル' : ''}オーバービート`, p);
      if (o.mode === 'dbl' && L[o.l2]) { s.cs.push(...L[o.l2].cs); L[o.l2] = null; }
      s.cs.push(c); s.down = false;
    }
    this.fresh = c.u;
    await this.ev(o.mode === 'new' ? 'place' : 'overbeat', { p, l: o.l, dbl: o.mode === 'dbl' });
    await this.fire('enter', [{ p, l: o.l, c }]);
    if (o.mode === 'dbl') await this.fire('dbl', [{ p, l: o.l, c }]);
  }
  canWaza(p, l, c) {
    if (!this.P[p].line[l] || this.stat(p, l, 'NOWAZA')) return false;
    return parseFx(this.d(c).fx).filter(f => f.t === 'req').every(f => this.ok(f, { p, l, c }));
  }
  wazaOpts(p, l) {
    const out = [], P = this.P[p]; if (!P.line[l]) return out;
    for (const c of P.hand) {
      const d = this.d(c);
      if (d.k === 'W' && this.canWaza(p, l, c) && this.payable(p, d.cost, d.c, false)) out.push({ k: 'sk', c, u: c.u, as: 'W', pay: d.cost, add: this.zpow(p, l, { c, as: 'W' }) + (d.cost === 1 && !this.one(p, l) ? this.odp(p, l) : 0), label: `ワザ ${d.n}` });
      if (d.k === 'H' && d.b && !this.stat(1 - p, l, 'NOBOOPP') && this.payable(p, 1, d.c, false)) out.push({ k: 'sk', c, u: c.u, as: 'B', pay: 1, add: 2000, label: `ブースト ${d.n}` });
    }
    return out;
  }
  used(p, l) { return this.wz?.r === this.round ? this.wz.L[p][l] : []; } // このラウンドにそのラインで使ったワザ（手札・エナに戻ったり、下に入ったりしても「使った」ことは変わらない）
  async useWaza(p, l, c, as) {
    const Z = this.P[p].zone[l], t = this.top(p, l); Z.push({ c, as, r: t ? this.d(t).r : '' }); // r＝使ったホロビトの種族（共鳴は、そのホロビトが破壊されたあとも働く）
    if (as === 'W') { if (this.wz?.r !== this.round) this.wz = { r: this.round, L: [0, 1].map(() => [[], [], [], [], []]) }; this.wz.L[p][l].push(c); }
    this.say(`${this.names[p]}：${as === 'W' ? 'ワザ' : 'ブースト'} ${this.nm(c)}`, p); await this.ev('waza', { p, l });
    if (as === 'B') await this.fire('boost', [this.at(p, l)]);
    else {
      await this.fire('use', [{ p, l, c, zone: true }]);
      if ((this.v >= 4 ? this.used(p, l) : Z.filter(z => z.as === 'W')).length === 2) await this.fire('skilltwo', [this.at(p, l)]);
    }
  }

  /* ---- 試合の流れ ---- */
  async play() { try { await this.main(); } catch (e) { if (!(e instanceof GameOver)) throw e; } await this.ev('over'); return this.winner; }
  /* from … 先読みで、選ぶ場面（charge・main・battle）から続ける時の印 */
  async main(from) {
    if (!from) {
    this.say(`先手は${this.names[this.first]}`);
    for (const p of this.order()) this.draw(p, 6, true);
    for (const p of this.order()) {
      const o = await this.ask(p, 'mulligan', '最初の手札です。1回だけ引き直せます', [{ k: 'yes', label: 'この手札で始める' }, { k: 're', label: '6枚引き直す' }]);
      if (o.k === 're') { const P = this.P[p]; P.deck.push(...P.hand.splice(0)); this.shuffle(P.deck); this.draw(p, 6, true); this.say(`${this.names[p]}は手札を引き直した`, p); }
    }
    for (const P of this.P) { for (let i = 0; i < 5; i++) P.hearts.push({ c: P.deck.pop(), down: false }); P.ena.push({ c: P.deck.pop(), used: false }); }
    }
    for (;; from = null) {
      if (!from) { this.round++; this.say(`― ラウンド${this.round} ―`); }
      const O = this.order(); if (from?.k !== 'battle') for (const p of from ? O.slice(O.indexOf(from.p)) : O) await this.summon(p, from?.p === p ? from.k : '');
      this.phase = 'バトル';
      const bf = from?.k === 'battle' ? from : null; if (!bf) this.w0 = null;
      for (let l = bf ? bf.l : 0; l < 5; l++) { const w = await this.battle(l, bf?.l === l ? bf : null); if (!l) this.w0 = w; }
      this.bl = -1; this.phase = 'エンド';
      for (const P of this.P) { const s = P.line.filter(Boolean); P.line = [0, 1, 2, 3, 4].map(i => s[i] || null); }
      const n0 = this.P.map(P => P.hand.length);
      for (const p of this.order()) this.draw(p, this.P[p].ena.filter(e => !e.used).length);
      await this.ev('enadraw', { n: this.P.map((P, i) => P.hand.length - n0[i]) }); // エナドロー：使わなかったエナの枚数だけ引いた
      for (const P of this.P) P.ena.forEach(e => (e.used = false));
      this.first = this.w0 === null ? 1 - this.first : this.w0;
      this.say(`次の先手は${this.names[this.first]}`); await this.ev('end');
    }
  }
  async summon(p, from) {
    const P = this.P[p]; this.turn = p; this.phase = '召喚'; if (!from) {
    if (this.v >= 4) { this.endSum = false; await this.ev('turn', { p }); await this.fire('sumstart', this.each(p)); } // 「召喚フェイズが始まるとき」は、ドローステップより前（総合ルール 6.2.1.2）
    if (this.round > 1) { if (!P.deck.length) this.end(1 - p, `${this.names[p]}の山札がなくなった`); this.draw(p, 1); }
    if (this.v < 4) await this.ev('turn', { p }); }
    if (from !== 'main') { this.pt = { k: 'charge', p };
    const e = await this.may(p, 'charge', 'エナに置くカードを1枚選んでください', this.hands(p, () => true), '置かない');
    if (e) { P.ena.push({ c: this.take(P.hand, e.c), used: false }); this.say(`${this.names[p]}：${this.nm(e.c)}をエナへ`, p); await this.ev('ena', { p }); }
    this.endSum = false;
    if (this.v < 4) for (let l = 0; l < 5; l++) if (P.line[l]) await this.fire('sumstart', [this.at(p, l)]); }
    while (!this.endSum) {
      this.pt = { k: 'main', p }; const opts = P.hand.filter(c => this.d(c).k === 'H').flatMap(c => this.spots(p, c, { hand: true }));
      const o = await this.ask(p, 'main', opts.length ? '出すホロビトを選んでください' : '出せるホロビトがありません', [...opts, { k: 'no', label: '召喚を終える' }], { force: true });
      if (o.k === 'no') break;
      await this.pay(p, o.pay, o.c, o.has); await this.place(p, this.take(P.hand, o.c), o);
    }
    if (this.v >= 4) await this.fire('sumend', [...this.each(p), ...P.grave.filter(c => parseFx(this.d(c).fx).some(f => f.t === 'sumend' && f.a === 'payself')).map(c => ({ p, l: -1, c, grave: true }))]); else for (let l = 0; l < 5; l++) if (P.line[l]) await this.fire('sumend', [this.at(p, l)]);
  }
  each(p) { return [0, 1, 2, 3, 4].filter(l => this.P[p].line[l]).map(l => this.at(p, l)); }
  async battle(l, from) {
    if (!from && !this.P[0].line[l] && !this.P[1].line[l]) { for (const P of this.P) P.grave.push(...P.zone[l].splice(0).map(z => z.c)); return null; }
    if (!from) { this.bl = l; this.say(`第${l + 1}ラインのバトル`); await this.ev('battle', { l });
    await this.fire('start', [this.at(0, l), this.at(1, l)]); }
    let cur = from ? from.cur : this.first, pass = from ? from.pass : 0;
    while (pass < 2) {
      this.turn = cur; this.pt = { k: 'battle', l, cur, pass };
      const opts = this.wazaOpts(cur, l);
      const o = opts.length ? await this.ask(cur, 'battle', `第${l + 1}ライン：ワザやブーストを使いますか？`, [...opts, { k: 'no', label: 'パス' }]) : { k: 'no' };
      if (o.k === 'no') pass++;
      else { pass = 0; await this.pay(cur, o.pay, o.c, false); await this.useWaza(cur, l, this.take(this.P[cur].hand, o.c), o.as); }
      cur = 1 - cur;
    }
    const has = [0, 1].map(p => !!this.P[p].line[l]), v = [0, 1].map(p => this.pw(p, l));
    let w = null;
    const sure = has[0] && has[1] ? [0, 1].map(p => this.sure(p, l)) : [false, false]; // 効果で必ず勝つホロビト。両方なら引き分け
    if (has[0] !== has[1]) w = has[0] ? 0 : 1; else if (sure[0] || sure[1]) w = sure[0] && sure[1] ? null : sure[0] ? 0 : 1; else if (has[0] && v[0] !== v[1]) w = v[0] > v[1] ? 0 : 1;
    const b = { crushed: false }, L = w === null ? null : 1 - w;
    this.say(w === null ? sure[0] ? '引き分け（お互いに、効果で必ず勝つ）' : `引き分け（${v[0]}）` : sure[w] ? `${this.names[w]}の勝ち（${this.nm(this.top(w, l))}は必ずバトルに勝つ）` : `${this.names[w]}の勝ち（${v[w]} 対 ${has[L] ? v[L] : 'なし'}）`, w === null ? -1 : w);
    await this.ev('result', { l, w });
    /* 公式FAQの順番：1 勝ったときの効果 → 2 負けたときの効果（バリアもここ）→ 3 ホロビトへのダメージ → 4 プレイヤーへのダメージ → 5 割れたハートの確認 → 6 バトルが終わったときの効果 → 7 ワザゾーンを墓地へ
     * プレイヤーへのダメージの量は2のあとで決まり、そのあとホロビトが変わっても変わらない（「バリアで減らす分のダメージ」は、量が決まってから与える） */
    if (w !== null && this.v >= 4) {
      await this.fire('win', [this.at(w, l), ...this.P[w].zone[l].filter(z => z.as === 'W').map(z => ({ p: w, l, c: z.c, zone: true }))], { b });
      const lose = this.P[L].line[l] && has[L] && !b.crushed, late = []; if (lose) await this.fire('lose', [this.at(L, l)], { late });
      const live = lose && this.P[L].line[l], bar = live ? this.stat(L, l, 'BAR') : 0, safe = live && this.stat(L, l, 'NODMG'), dmg = this.P[w].line[l] ? this.pdmg(w, l) : 1;
      for (const n of late) await this.hitPlayer(w, n, true);
      if (live && !safe) await this.hurt(L, l);
      if (bar) this.say(`${bar}バリア`, L);
      await this.hitPlayer(L, dmg - bar, false);
    } else if (w === null && has[0] && this.v >= 4) { // 引き分け：2体に同時に1ダメージ → そのあと、ダウン・破壊の効果を先手から
      const H = (this.hold = []); for (const p of this.order()) await this.hurt(p, l); this.hold = null;
      for (const [t, x] of H) await this.fire(t, [x]);
    } else if (w !== null) {
      const zs = this.P[w].zone[l].filter(z => z.as === 'W').map(z => ({ p: w, l, c: z.c, zone: true }));
      await this.fire('win', [this.at(w, l), ...zs], { b });
      let bar = 0;
      if (this.P[L].line[l] && !b.crushed) { bar = this.stat(L, l, 'BAR'); await this.fire('lose', [this.at(L, l)]); }
      const dmg = this.P[w].line[l] ? this.pdmg(w, l) : 1;
      if (this.P[L].line[l] && has[L] && !b.crushed && !this.stat(L, l, 'NODMG')) await this.hurt(L, l);
      if (bar && dmg - bar < dmg) this.say(`${bar}バリア`, L);
      await this.hitPlayer(L, dmg - bar, false);
    } else if (has[0]) for (const p of this.order()) await this.hurt(p, l);
    const zAll = [0, 1].flatMap(p => this.P[p].zone[l].filter(z => z.as === 'W').map(z => ({ p, l, c: z.c, zone: true })));
    await this.fire('end', [this.at(0, l), this.at(1, l), ...zAll]);
    for (const P of this.P) P.grave.push(...P.zone[l].splice(0).map(z => z.c));
    return w;
  }
}
const RACE_OF = r => (typeof RACES !== 'undefined' && RACES[r] ? RACES[r][0] : '');
if (typeof module !== 'undefined') module.exports = { Game, parseFx, fxErrors, descFx, TRN, COLN };
