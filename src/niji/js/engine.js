/* にじなな — engine.js：対戦エンジン（画面とは独立）。
 * 効果コード： 「;」区切り。 [タイミング[対象]!:][条件&条件>]動き,動き/動き
 *   タイミングなし＝いつも働く。タイミングの後ろの「!」＝ターン1回。「!!」＝ターン1回だが、「しない」を選んだ時は使ったことにしない
 *   動きは「,」（その後）か「/」（こうした場合：前ができた時だけ）でつなぐ。末尾の「?」＝してもよい。とちゅうに条件も書ける
 *   [対象] は「.」区切りの印（FILT の表）。 例 enter:niji5>sumlog[l1.s.Y]?
 * 選択はすべて ask() を通り、答え（番号）を順に記録する。
 * 同じ種（seed）と答えを入れ直すと同じ試合になるので、「1手戻す」と「再開」に使う。 */
const TIMING = { enter: '登場時', win: 'バトル勝利時', lost: 'バトルでログに置かれた時', call: 'カラーコール成功時', tate: 'タテになった時', sac: '自分の効果でログに置かれた時', main: '起動メイン', mstart: '自分のメインフェイズ開始時', end: '自分のターン終了時', use: '使った時', atk: '攻撃した時', owin: '自分のライバーがバトルに勝利した時', olost: '自分のライバーがバトルでログに置かれた時', oenter: '自分のライバーが登場した時', ocall: '自分のライバーがカラーコールに成功した時', atkd: '自分のライバーが攻撃された時', atkme: 'このカードが攻撃された時', ocalling: '自分のライバーがカラーコールした時', save: '相手の攻撃でログに置かれる代わりに', opcall: '相手がカラーコールした時', tr: 'トリガー' };
const FILT = { o: '相手の', m: '自分の', t: 'タテの', y: 'ヨコの', x: 'このカード以外の', s: '同じ#を持つ', l2: 'Lv2以下の', g5: 'Lv5以上の', e0: 'Lv0の', p4000: 'パワー4000以下の', q7000: 'パワー7000以上の', '#JK': '#JKを持つ（#A|B はどちらか）', '=月ノ美兎': '「月ノ美兎」の', '~月ノ美兎': '「月ノ美兎」以外の', cR: '赤を持つ', kL: 'ライバー（kE イベント・kS ステージ・kA なんでも）', a: 'すべて', n2: '2枚まで', me: 'このカード', it: '直前に選んだカード', Y: 'ヨコ向きで', dO: '赤などの色を持たない（dO＝橙を持たない）', v: '直前に選んだカードと同じLvの', w: '直前に選んだカードよりLvが1大きい', win: 'バトルに勝った相手' };
const CONDN = {
  glog: n => `自分のログが${n}枚以上`, oglog: n => `相手のログが${n}枚以上`, niji: n => `自分のにじエリアが${n}枚以上`, oniji: n => `相手のにじエリアが${n}枚以上`, allup: () => '相手のカラーカードがすべて表', myup: n => `自分の表のカラーカードが${n}枚以上`,
  own: (n, f) => `自分の${descF(f) || 'ライバー'}が${n || 1}枚以上いる`, opp: (n, f) => `相手の${descF(f) || 'ライバー'}が${n || 1}枚以上いる`, inlog: (n, f) => `自分のログに${descF(f)}が${n || 1}枚以上`, fresh: () => 'このターンに登場した', y: () => 'このカードがヨコ', t: () => 'このカードがタテ',
  under: n => `下にカードが${n}枚以上`, myturn: () => '自分のターン中', opturn: () => '相手のターン中', nhand: n => `手札が${n}枚以上`, handmax: n => `手札が${n || 0}枚以下`,
  samelv: () => '公開したカードがすべて同じLv', revlv: n => `公開したカードがすべてLv${n}`, named: () => '表にしたカードが宣言した色', flipc: () => '表にしたカードがこのカードの持つ色', milled: (n, f) => `ログに置いたカードが${descF(f)}`, nextlv: () => 'ログに置いたカードが、直前に選んだライバーよりLvが1大きい、同じ#を持つライバー',
};
const STATN = { P: n => `パワー+${n}`, AP: (n, f) => `自分の${descF(f) || 'ライバー'}すべてのパワー+${n}`, BLOCK: () => 'ブロッカー', ALLC: () => 'すべての色を持つ', SAFE: () => '相手の効果でログに置かれない', COST: () => '同じ#を持つイベントのコストにする時、2枚分にできる', DLV: n => `デッキではLv${n}として扱う` };
const ACTN = {
  pow: (n, f, o) => `このターン中、${descF(f)}のパワー${+n < 0 ? '' : '+'}${+n}${o ? `（元々のパワー${o[0]}以上なら+${o[1]}）` : ''}`, revpow: () => 'デッキの上1枚を公開し、ライバーならそのパワー分このカードのパワーを上げ、デッキの下へ', powlast: (n, f) => `このターン中、${descF(f)}のパワーを直前に選んだカードのパワー分上げる`,
  log: (n, f) => `${descF(f)}をログに置く`, zero: (n, f) => `${descF(f)}のパワーが0以下ならログに置く`, yoko: (n, f) => `${descF(f)}をヨコにする`, tate: (n, f) => `${descF(f)}をタテにする`, nostand: (n, f) => `${descF(f)}は次のスタートフェイズにタテにならない`, nocall: (n, f) => `このターン中、${descF(f)}はカラーコールできない`, noatk: (n, f) => `このターン中、${descF(f)}は攻撃できない`,
  hand: (n, f) => `${descF(f)}を手札に戻す`, bottom: (n, f) => `${descF(f)}をデッキの下に置く`, set: (n, f) => `${descF(f)}をセットエリアに置く（すでにあればログへ）`, allc: (n, f) => `このターン中、${descF(f)}はすべての色を得る`, safe: (n, f) => `このターン中、${descF(f)}は相手の効果でログに置かれない`,
  bpow: (n, f) => `このバトル中、${descF(f)}のパワー+${n}`, noblock: (n, f) => `このターン中、${descF(f)}は【ブロッカー】を発動できない`, oyoko: (n, f) => `相手は自身の${descF(f)}をヨコにする`, duel: () => 'パワーがちがうライバー2枚を選び、パワーの小さいほうをログに置く',
  name: () => '色を1つ宣言する', reveal: n => `デッキの上から${n}枚を公開し、好きな順番でデッキの下に置く`, powrev: (n, f) => `このターン中、${descF(f)}のパワーを、公開したライバーのパワーの合計分上げる`, oflipme: n => `相手は、こちらの裏のカラーカード${n || 1}枚を表にする`,
  peek: n => `デッキの上から${n}枚を見る`, pkhand: (n, f) => `その中から${f ? descF(f) : '1枚'}を手札に加える`, pklog: () => 'その中から1枚をログに置く', pktop: () => 'その中から1枚をデッキの上に置く', pkset: () => 'その中から1枚をセットエリアに置く', pksum: (n, f) => `その中から${descF(f)}を登場させる`, pkup: () => '残りを好きな順番でデッキの上に置く', pkbot: () => '残りをデッキの下に置く', pkany: () => '残りを好きな順番で、デッキの上か下に置く', handpk: n => `手札から${n || 1}枚を選ぶ`,
  useit: () => 'ログに置いたイベントを発動する', sumit: () => 'ログに置いたライバーを登場させる', handit: () => 'ログに置いたカードを手札に加える', sumeach: (n, f) => `Lvの合計が${n}以下になるように、ログの${descF(f)}を、1枚ずつまで登場させる`, sumhs: (n, f) => `手札かセットエリアの${descF(f)}を登場させる`, sumset: (n, f) => `セットエリアの${descF(f)}を登場させる`, sumdead: (n, f) => `ログに置かれたそのライバーを登場させる${/Y/.test(f) ? '（ヨコ向き）' : ''}`,
  find: (n, f) => `デッキの${descF(f)}を手札に加え、シャッフルする`, sethand: () => 'セットエリアのカードを手札に戻す', handset: () => '自分の手札1枚をセットエリアに置く', logset: (n, f) => `ログの${descF(f)}をセットエリアに置く`,
  draw: n => `${n || 1}枚引く`, drawto: n => `手札が${n}枚になるように引く`, disc: n => `自分の手札${n || 1}枚をログに置く`, odisc: n => `相手は手札${n || 1}枚をログに置く`, topdeck: n => `自分の手札${n || 1}枚をデッキの上に置く`, bothand: n => `自分の手札${n || 1}枚をデッキの下に置く`,
  mill: n => `自分のデッキの上から${n || 1}枚をログに置く`, omill: n => `相手のデッキの上から${n || 1}枚をログに置く`, flip: n => `相手のカラーカード${n || 1}枚を表にする`, oflip: n => `相手は自分のカラーカード${n || 1}枚を表にする`, flipme: n => `自分のカラーカード${n || 1}枚を表にする`, close: n => `自分の表のカラーカード${n || 1}枚を裏にする`, nback: n => `自分のにじエリアの${n || 1}枚をカラーラインに戻す`,
  sp: (n, f) => `このカードで相手の${/u/.test(f) ? '裏の' : ''}カラーカードにSPコールする`, sum: (n, f) => `手札の${descF(f)}を登場させる`, sumlog: (n, f) => `ログの${descF(f)}を登場させる`, sumdeck: (n, f) => `デッキの${descF(f)}を登場させ、シャッフルする`, rec: (n, f) => `ログの${descF(f)}を手札に加える`, botlog: (n, f) => `ログの${descF(f)}をデッキの下に置く`,
  look: (n, f) => `デッキの上から${n}枚を見て、${descF(f)}1枚までを手札に加え、残りを好きな順番でデッキの下に置く`, looksum: (n, f) => `デッキの上から${n}枚を見て、${descF(f)}1枚を登場させ、残りを好きな順番でデッキの下に置く`, evlog: (n, f) => `ログの${descF(f)}を発動し、デッキの下に置く`,
  underdeck: n => `デッキの上から${n || 1}枚をこのカードの下に置く`, underhand: n => `手札${n || 1}枚をこのカードの下に置く`, underlost: () => 'そのライバーをこのカードの下に置く', underbot: () => 'このカードの下のカードをすべて、好きな順番でデッキの下に置く', selfbot: () => 'このカードと下のカードを、好きな順番でデッキの下に置く', selflog: () => 'このカードをログに置く', cancel: () => 'その攻撃・カラーコールを中止する', shuffle: () => 'デッキをシャッフルする',
};
/* ---- 対象の印 ---- */
const FTOK = [[/^([lgepq])(\d+)$/, m => [m[1], +m[2]]], [/^n(\d+)$/, m => ['n', +m[1]]], [/^k([LESCA])$/, m => ['k', m[1]]], [/^c([ROYGBIV]+)$/, m => ['c', m[1]]], [/^#(.+)$/, m => ['#', m[1].split('|').map(nk)]], [/^=(.+)$/, m => ['=', m[1].split('|').map(nk)]], [/^~(.+)$/, m => ['~', m[1].split('|').map(nk)]], [/^d([ROYGBIV]+)$/, m => ['d', m[1]]], [/^(o|m|t|y|x|s|a|u|v|w|me|it|win|Y)$/, m => [m[1], 1]]];
const fCache = new Map(); // 読みとった形を使い回す（中身は書きかえないこと）
function parseF(s) {
  let f = fCache.get(s); if (!f) fCache.set(s, (f = parseF0(s))); return f;
}
function parseF0(s) {
  const f = {}; for (const t of String(s || '').split('.').filter(Boolean)) { let ok = 0; for (const [re, g] of FTOK) { const m = re.exec(t); if (m) { const [k, v] = g(m); f[k] = v; ok = 1; break; } } if (!ok) f.bad = t; } return f;
}
function descF(s) {
  if (String(s).includes('/')) return s.split('/').map(descF).join('か、');
  const f = parseF(s); if (f.me) return 'このカード'; if (f.it) return '選んだカード'; if (f.win) return 'バトルに勝った相手のライバー';
  return [f.o ? '相手の' : '', f.x ? 'このカード以外の' : '', f['~'] ? `「${f['~'].join('」「')}」以外の` : '', f.y ? 'ヨコの' : f.t ? 'タテの' : '', f.l != null ? `Lv${f.l}以下の` : '', f.g != null ? `Lv${f.g}以上の` : '', f.e != null ? `Lv${f.e}の` : '', f.v ? '直前に選んだカードと同じLvの' : f.w ? '直前に選んだカードよりLvが1大きい' : '', f.p != null ? `パワー${f.p}以下の` : '', f.q != null ? `パワー${f.q}以上の` : '', f.c ? `${[...f.c].map(c => COLN[c]).join('・')}を持つ` : '', f.d ? `${[...f.d].map(c => COLN[c]).join('・')}を持たない` : '', f.s ? '同じ#を持つ' : '', f['#'] ? `#${f['#'].join('か#')}を持つ` : '', f['='] ? `「${f['='].join('」「')}」の` : '', KINDN[f.k || 'L'] || 'カード', f.a ? 'すべて' : f.n ? `${f.n}枚まで` : '1枚', f.Y ? '（ヨコ向き）' : ''].join('');
}
const TOK = /^(!?)([A-Za-z]+)(?:\[([^\]]*)\])?(-?\d+)?(?:\^(\d+):(\d+))?(\?)?$/;
const readTok = s => { const m = TOK.exec(s); return m ? { no: !!m[1], a: m[2], f: m[3] || '', n: m[4] ?? '', o: m[5] ? [+m[5], +m[6]] : null, may: !!m[7] } : { a: s, f: '', n: '', bad: 1 }; };
const fxCache = new Map();
function parseFx(s) {
  if (!s) return []; if (fxCache.has(s)) return fxCache.get(s);
  const out = s.split(';').map(x => x.trim()).filter(Boolean).map(part => {
    let t = '', tf = '', once = 0, conds = [], body = part;
    const m = /^([a-z]+)([ROYGBIV]*)(?:\[([^\]]*)\])?(!{0,2}):(.*)$/.exec(body);
    if (m) { t = m[1]; tf = t === 'tr' ? m[2] : m[3] || ''; once = m[4].length; body = m[5]; }
    const i = body.indexOf('>'); if (i >= 0) { conds = body.slice(0, i).split('&').filter(Boolean).map(readTok); body = body.slice(i + 1); }
    const steps = []; let cur = '', sep = ',', d = 0;
    for (const ch of body + ',') { if (ch === '[') d++; if (ch === ']') d--; if (!d && (ch === ',' || ch === '/')) { if (cur) steps.push({ ...readTok(cur.trim()), sep }); sep = ch; cur = ''; } else cur += ch; }
    return { t, tf, once, conds, steps, a: steps[0]?.a || '', n: steps[0]?.n || '', f: steps[0]?.f || '' };
  });
  fxCache.set(s, out); return out;
}
function fxErrors(s) {
  const e = [], F = f => String(f || '').split('/').forEach(g => { const x = parseF(g).bad; if (x) e.push(`対象の印「${x}」はありません`); });
  for (const f of parseFx(s)) {
    if (f.t && !TIMING[f.t]) e.push(`タイミング「${f.t}」はありません`); if (f.t === 'tr' && !f.tf) e.push('トリガーの色がありません（例 trRG:）'); if (f.t !== 'tr') F(f.tf);
    for (const c of f.conds) { if (!CONDN[c.a]) e.push(`条件「${c.a}」はありません`); F(c.f); }
    if (!f.steps.length) e.push('動きがありません');
    for (const c of f.steps) { if (!(f.t ? { ...CONDN, ...ACTN } : STATN)[c.a]) e.push(`動き「${c.a}」は${f.t ? '' : 'タイミングなしでは'}使えません`); F(c.f); }
  }
  return e;
}
const descStep = (k, tb) => CONDN[k.a] && tb === ACTN ? CONDN[k.a](k.n, k.f) + (k.no ? 'でない' : '') : (tb[k.a] ? tb[k.a](k.n, k.f, k.o) : k.a) + (k.may ? '（してもよい）' : '');
function descFx(c) {
  return parseFx(c.fx).map(f => {
    const cs = f.conds.map(k => (CONDN[k.a] ? CONDN[k.a](k.n, k.f) : k.a) + (k.no ? 'でない' : '')).join('・');
    const t = f.t === 'tr' ? `トリガー（${[...f.tf].map(x => COLN[x]).join('・')}）` : f.t ? TIMING[f.t] + (f.tf ? `（${descF(f.tf)}）` : '') : '';
    return (t ? t + (f.once ? '・ターン1回' : '') + '：' : '') + (cs ? `${cs}なら、` : '') + f.steps.map((k, i) => (i ? (k.sep === '/' ? '。こうした（そうである）場合、' : '。その後、') : '') + descStep(k, f.t ? ACTN : STATN)).join('');
  });
}
const PHN = ['スタート', 'メイン', 'アクション', 'セット', 'エンド'];
/* 「このカードを〜しますか？」の聞き方 */
const WHAT = { log: 'をログに置きます', hand: 'を手札に戻します', tate: 'をタテにします', bottom: 'をデッキの下に置きます', yoko: 'をヨコにします' };
/* カードごとに変わらない値（タグ・名前の読み）を控える */
const NFO = new WeakMap(), nfo = d => { let v = NFO.get(d); if (!v) { const S = parseFx(d.fx).filter(f => !f.t); v = { T: tagsOf(d).map(nk), nm: nk(d.n), S, SP: S.filter(f => f.steps.some(k => k.a === 'P' || k.a === 'AP')) }; // S … いつも働く効果 ／ SP … そのうちパワーを変えるもの
 NFO.set(d, v); } return v; };
class Game extends GameBase {
  get fixed() { return true; }
  // cfg: {decks:[{番号:枚数},…]（チャンネルも入っている）, names, seed, first?, pick?}（pick … 先攻・後攻を選ぶ人。ある時は first を使わない）   io: {ask(req)→番号, ev(種類)}
  constructor(cfg, db, io) {
    super(cfg, db, io);
    this.bt = null; this.once = new Set(); this.depth = 0;
    this.v = cfg.v || 1; this.auto = cfg.mode === 'cpu' ? 1 : -1; // v 5＝「好きな順番でデッキの下に置く」の順番を選ぶ（前の形で始めた試合は、選ばないまま進む）
    let u = 1;
    this.P = cfg.decks.map(d => {
      const all = Object.keys(d).sort().flatMap(id => Array.from({ length: d[id] }, () => ({ u: u++, id }))), ch = all.find(c => this.d(c).k === 'C');
      return { deck: this.shuffle(all.filter(c => this.d(c).k !== 'C')), hand: [], grave: [], line: [null, null, null, null, null], col: this.shuffle([...COLS7]).map(c => ({ c, up: false })), niji: [], ch: ch ? { c: ch, un: [] } : null, stage: null, set: null };
    });
    this.chooser = cfg.pick === 0 || cfg.pick === 1 ? cfg.pick : null; this.first = this.chooser === null ? this.pickFirst(cfg) : null; // null … まだ決まっていない
  }
  top(p, l) { return this.P[p].line[l]?.c || null; }
  find(c) { for (const p of [0, 1]) { const l = this.P[p].line.findIndex(s => s && s.c === c); if (l >= 0) return { p, l }; } return null; }

  /* ---- 条件・数値 ---- */
  hit(c, F, x = {}, at = null) { // カード c が対象の印に合うか。at = 盤面の位置（パワーや向きを見る時）
    const d = this.d(c), lv = x.deck ? this.dlv(c) : d.cost, it = x.it && this.d(x.it), s = at && this.P[at.p].line[at.l], pw = F.p == null && F.q == null ? 0 : s ? this.pw(at.p, at.l) : d.pow, { T, nm } = nfo(d);
    return (F.k === 'A' || d.k === (F.k || 'L')) && !(F.x && c === x.c) && !(F.t && (!s || s.yoko)) && !(F.y && (!s || !s.yoko)) && !(F.l != null && lv > F.l) && !(F.g != null && lv < F.g) && !(F.e != null && lv !== F.e) && !(F.v && !(it && lv === it.cost)) && !(F.w && !(it && lv === it.cost + 1)) && !(F.p != null && pw > F.p) && !(F.q != null && pw < F.q) &&
      !(F.d && [...F.d].some(k => (s ? this.colors(at.p, at.l) : d.cl).includes(k))) && !(F.c && ![...F.c].some(k => (s ? this.colors(at.p, at.l) : d.cl).includes(k))) && !(F['#'] && !F['#'].some(t => T.includes(t))) && !(F['='] && !F['='].includes(nm)) && !(F['~'] && F['~'].includes(nm)) && !(F.s && !(x.c && nfo(this.d(x.c)).T.some(t => T.includes(t))));
  }
  hitS(c, f, x) { return !f || f.split('/').some(g => this.hit(c, parseF(g), x)); } // 印が「/」で区切ってあれば、どれかに合えばよい
  dlv(c) { const k = parseFx(this.d(c).fx).find(f => !f.t && f.a === 'DLV'); return k ? +k.n : this.d(c).cost; } // デッキにある時のLv
  field(p, F, x) { return this.P[p].line.map((s, l) => (s && this.hit(s.c, F, x, { p, l }) ? l : -1)).filter(l => l >= 0); }
  cond(k, x) {
    const P = this.P[x.p], O = this.P[1 - x.p], N = +k.n || 0, F = parseF(k.f), at = this.find(x.c), s = at && this.P[at.p].line[at.l];
    const v = (() => { switch (k.a) {
      case 'glog': return P.grave.length >= N; case 'oglog': return O.grave.length >= N;
      case 'niji': return P.niji.length >= N; case 'oniji': return O.niji.length >= N;
      case 'allup': return O.col.every(c => !c || c.up); case 'myup': return P.col.filter(c => c && c.up).length >= N;
      case 'own': return this.field(x.p, F, x).length >= (N || 1); case 'opp': return this.field(1 - x.p, F, x).length >= (N || 1);
      case 'inlog': return P.grave.filter(c => this.hit(c, F, x)).length >= (N || 1);
      case 'fresh': return !!s && s.in === this.round; case 'y': return !!s && s.yoko; case 't': return !!s && !s.yoko;
      case 'under': return (this.host(x)?.un.length || 0) >= N; case 'myturn': return this.turn === x.p; case 'opturn': return this.turn !== x.p;
      case 'nhand': return P.hand.length >= N; case 'handmax': return P.hand.length <= N;
      case 'samelv': return !!x.rev?.length && x.rev.every(c => this.dlv(c) === this.dlv(x.rev[0])); case 'revlv': return !!x.rev?.length && x.rev.every(c => this.dlv(c) === N);
      case 'named': return !!x.flc && x.flc === x.named; case 'flipc': return !!x.flc && (at ? this.colors(at.p, at.l) : this.d(x.c).cl).includes(x.flc);
      case 'milled': return !!x.milled?.[0] && this.hitS(x.milled[0], k.f, x); case 'nextlv': { const m = x.milled?.[0], d = m && this.d(m), t = x.it && this.d(x.it); return !!d && !!t && d.k === 'L' && d.cost === t.cost + 1 && tagsOf(d).some(g => tagsOf(t).map(nk).includes(nk(g))); }
    } return false; })();
    return k.no ? !v : v;
  }
  ok(f, x) { return f.conds.every(c => this.cond(c, x)); }
  host(x) { const P = this.P[x.p]; return P.ch?.c === x.c ? P.ch : P.stage?.c === x.c ? P.stage : P.line.find(s => s && s.c === x.c) || null; }
  srcs(p) { const P = this.P[p]; return [P.ch?.c, P.stage?.c, ...P.line.map(s => s && s.c)].filter(Boolean); } // 効果が働いているカード
  stat(p, l, key) { const c = this.top(p, l); return !!c && nfo(this.d(c)).S.some(f => f.a === key && this.ok(f, { p, c })); }
  pw(p, l) { if (!this.mm || this.inPw) return this.pw0(p, l); const k = p * 10 + l; let v = this.mm.get(k); if (v === undefined) this.mm.set(k, (v = this.pw0(p, l))); return v; }
  pw0(p, l) {
    const s = this.P[p].line[l]; if (!s) return 0;
    let v = this.d(s.c).pow + (s.tmp.pow || 0) + (s.tmp.bp || 0);
    if (this.inPw) return v; this.inPw = true; // 「パワー◯以上がいる場合」どうしで堂々めぐりしないように
    const Q = this.P[p], one = c => { for (const f of nfo(this.d(c)).SP) if (this.ok(f, { p, c })) for (const k of f.steps) if ((k.a === 'P' && c === s.c) || (k.a === 'AP' && this.hit(s.c, parseF(k.f), { p, c }, { p, l }))) v += +k.n || 0; };
    if (Q.ch) one(Q.ch.c); if (Q.stage) one(Q.stage.c); for (const z of Q.line) if (z) one(z.c);
    this.inPw = false; return Math.max(0, v);
  }
  colors(p, l) { if (!this.mm || this.inPw) return this.colors0(p, l); const k = 20 + p * 10 + l; let v = this.mm.get(k); if (v === undefined) this.mm.set(k, (v = this.colors0(p, l))); return v; }
  colors0(p, l) { const s = this.P[p].line[l]; return !s ? '' : s.tmp.allc || this.stat(p, l, 'ALLC') ? COLS7 : this.d(s.c).cl; }

  /* ---- 効果の発動 ---- */
  // t のタイミングを持つ効果を、cs（カードの並び）について順に働かせる。who ＝「自分の○○が」の対象
  async fire(t, p, cs, more = {}, who = null) {
    if (this.depth > 12) return; // 効果が効果を呼び続けるのを止める
    for (const c of cs) for (const [i, f] of parseFx(this.d(c).fx).entries()) {
      if (f.t !== t) continue; const x = { p, c, ...more, it: more.it || null }, key = c.u + ':' + i;
      if (t === 'tr' && !f.tf.includes(more.color)) continue;
      if (who && f.tf && !this.hit(who.c, parseF(f.tf), x, this.find(who.c))) continue;
      if (f.once && this.once.has(key)) continue;
      if (!this.ok(f, x)) { if (t === 'enter' && !parseFx(this.d(c).fx).some(g => g.t === t && this.ok(g, x))) { this.say(`${this.nm(c)}の登場時：条件が足りません`, p); await this.ev('note', { m: `${this.nm(c)}の登場時：条件が足りません` }); } continue; }
      await this.runFx(f, x, key);
    }
  }
  async runFx(f, x, key) {
    if (f.once) this.once.add(key);
    this.say(`${this.nm(x.c)}の効果${f.t === 'tr' ? '（トリガー）' : ''}`, x.p); const P = this.P[x.p], z = P.ch?.c === x.c ? 'ch' : P.stage?.c === x.c ? 'stage' : '', at = z ? null : this.find(x.c), dead = !z && !at && this.P[x.p].grave.includes(x.c) && this.d(x.c).k === 'L', m = `${this.nm(x.c)}：${f.t === 'tr' ? 'トリガー' : TIMING[f.t] || ''}`;
    await (z ? this.ev('eff', { p: x.p, z, t: f.t, c: f.t === 'tr' ? x.color : '', m }) : at || dead ? this.ev('glow', { p: x.p, l: at ? at.l : -1, m }) : this.ev('note', { m })); // チャンネル・ステージはカットイン、ライバーはカードが光る（ログに置かれたあとの効果は、ログの場所。l が -1）、イベントは小さな知らせ
    this.depth++; let ok = true;
    for (const [i, k] of f.steps.entries()) { if (k.sep === '/' && !ok) continue; ok = await this.step(k, x); if (!i && !ok && f.once === 2) this.once.delete(key); }
    if (x.pk?.length) this.P[x.p].deck.unshift(...x.pk.splice(0).reverse()); // 見たカードが残っていたら、デッキの下へ
    this.depth--; await this.ev('fx'); return ok;
  }
  lab(p, l) { const c = this.top(p, l); return { k: 'line', p, l, c, label: `${this.d(c).n}（${this.pw(p, l)}）` }; }
  // 盤面のライバーを選ぶ → [{p,l,c}]
  async pick(k, x, text, bad) {
    const F = parseF(k.f), q = F.o ? 1 - x.p : x.p;
    if (F.me || F.it || F.win) { const c = F.me ? x.c : F.win ? x.win : x.it, at = c && this.find(c); return at && (await this.yes(k, x, `${this.nm(c)}${WHAT[k.a] || ''}か？`)) ? [{ ...at, c }] : []; }
    const list = () => this.field(q, F, x).map(l => this.lab(q, l));
    if (F.a) return list(); const out = [], max = F.n || 1;
    while (out.length < max) {
      const L = list().filter(o => !out.some(y => y.c === o.c)); if (!L.length) break;
      const o = k.may || F.n ? await this.may(x.p, 'tgt', `${this.nm(x.c)}：${text}${max > 1 ? `（あと${max - out.length}枚まで）` : ''}`, L, out.length ? 'ここまで' : 'しない', { bad }) : await this.ask(x.p, 'tgt', `${this.nm(x.c)}：${text}`, L, { bad, force: L.length > 1 });
      if (!o) break; out.push(o);
    }
    return out;
  }
  // 手札・ログ・デッキなどのカードを選ぶ → カードの並び
  async pickC(p, pool, k, x, text, max = 1) {
    const F = parseF(k.f), out = [], any = !k.f; max = F.n || max;
    while (out.length < max) {
      const L = pool.filter(c => !out.includes(c) && (any || this.hitS(c, k.f, x))).map(c => ({ k: pool === this.P[p].hand ? 'hand' : 'card', u: c.u, c, label: this.d(c).n })); if (!L.length) break;
      const t = `${this.nm(x.c)}：${text}${max > 1 ? `（あと${max - out.length}枚）` : ''}`, o = k.may || F.n ? await this.may(p, 'card', t, L, out.length ? 'ここまで' : 'しない', { bad: k.a }) : await this.ask(p, 'card', t, L, { bad: k.a });
      if (!o) break; out.push(o.c);
    }
    return out;
  }
  async yes(k, x, text) { return !k.may || (await this.ask(x.p, 'yn', `${this.nm(x.c)}：${text}`, [{ k: 'yes', label: 'する' }, { k: 'no', label: 'しない' }], { bad: k.a })).k === 'yes'; }
  // 動きを1つ行う。できたら true（「こうした場合」の判定に使う）
  async step(k, x) {
    const { p, c } = x, q = 1 - p, P = this.P[p], O = this.P[q], n = +k.n || 1, me = this.nm(c), T = (text, bad) => this.pick(k, x, text, bad), set1 = L => { if (L.length) x.it = L[L.length - 1].c; return L.length > 0; };
    switch (k.a) {
      case 'pow': { const L = await T(+k.n < 0 ? `パワー${k.n}するライバーを選んでください` : `パワー+${k.n}するライバーを選んでください`, +k.n < 0 ? 'dmg' + -k.n : ''); for (const o of L) { const s = this.P[o.p].line[o.l], v = k.o && this.d(s.c).pow >= k.o[0] ? k.o[1] : +k.n; s.tmp.pow = (s.tmp.pow || 0) + v; this.say(`${this.nm(o.c)}のパワー${v < 0 ? '' : '+'}${v}`, o.p); } return set1(L); }
      case 'powlast': { const v = x.itpw || 0, L = await T(`パワー+${v}するライバーを選んでください`); for (const o of L) { const s = this.P[o.p].line[o.l]; s.tmp.pow = (s.tmp.pow || 0) + v; this.say(`${this.nm(o.c)}のパワー+${v}`, o.p); } return L.length > 0; }
      case 'revpow': { const t = P.deck.pop(); if (!t) return false; this.say(`${this.names[p]}：${this.nm(t)}を公開`, p); const s = this.host(x), v = this.d(t).k === 'L' ? this.d(t).pow : 0; if (s?.tmp && v) { s.tmp.pow = (s.tmp.pow || 0) + v; this.say(`${me}のパワー+${v}`, p); } P.deck.unshift(t); await this.ev('note', { m: `公開：${this.nm(t)}` }); return true; }
      case 'bpow': { const L = await T(''); for (const o of L) { const s = this.P[o.p].line[o.l]; s.tmp.bp = (s.tmp.bp || 0) + n; this.say(`${this.nm(o.c)}：このバトル中パワー+${n}`, o.p); } return L.length > 0; }
      case 'duel': { const all = () => [0, 1].flatMap(r => this.field(r, {}, x).map(l => this.lab(r, l))), A = all().filter(a => all().some(b => this.pw(b.p, b.l) !== this.pw(a.p, a.l))), a = await this.ask(p, 'tgt', `${me}：パワーをくらべる1枚目を選んでください`, A, { bad: 'duel' }); if (!a) return false; const va = this.pw(a.p, a.l), b = await this.ask(p, 'tgt', `${me}：${this.nm(a.c)}（${va}）とくらべる2枚目を選んでください`, all().filter(b => this.pw(b.p, b.l) !== va), { bad: 'duel', force: true }), z = this.pw(b.p, b.l) < va ? b : a; return this.toLog(z.p, z.l, p); }
      case 'oyoko': { let y = false; const F = { ...parseF(k.f), t: 1 }; for (let i = 0; i < n; i++) { const o = await this.ask(q, 'tgt', `${me}：ヨコにするライバーを選んでください`, this.field(q, F, x).map(l => this.lab(q, l)), { bad: 'yoko' }); if (!o) break; O.line[o.l].yoko = true; y = true; this.say(`${this.nm(o.c)}をヨコにした`, q); } return y; }
      case 'zero': { const L = (await T('')).filter(o => this.pw(o.p, o.l) <= 0); for (const o of L) await this.toLog(o.p, o.l, p); return L.length > 0; }
      case 'log': { if (parseF(k.f).me && P.stage?.c === c) return this.step({ ...k, a: 'selflog' }, x); const L = await T('ログに置くライバーを選んでください', 'kill'); let r = false; for (const o of L) { x.itpw = this.pw(o.p, o.l); if (await this.toLog(o.p, o.l, p)) r = true; } set1(L); return r; }
      case 'yoko': { const F = parseF(k.f), L = (await this.pick(F.o || F.me || F.it ? k : { ...k, f: k.f + '.t' }, x, 'ヨコにするライバーを選んでください', 'yoko')).filter(o => { const s = this.P[o.p].line[o.l]; if (s.yoko && o.p === p) return false; s.yoko = true; this.say(`${this.nm(o.c)}をヨコにした`, o.p); return true; }); if (L[0]) x.itpw = this.pw(L[0].p, L[0].l); return set1(L); }
      case 'tate': { const L = await T('タテにするライバーを選んでください', 'tate'); for (const o of L) await this.stand(o.p, o.l); return set1(L); }
      case 'nostand': { const L = await T('次のスタートフェイズにタテにならないライバーを選んでください', 'hold'); for (const o of L) { this.P[o.p].line[o.l].hold = true; this.say(`${this.nm(o.c)}は次のスタートフェイズにタテにならない`, o.p); } return set1(L); }
      case 'nocall': case 'noatk': case 'noblock': case 'allc': case 'safe': { const L = await T({ nocall: 'カラーコールできなくするライバーを選んでください', noatk: '攻撃できなくするライバーを選んでください', noblock: 'ブロッカーを使えなくするライバーを選んでください', allc: 'すべての色を得るライバーを選んでください', safe: '守るライバーを選んでください' }[k.a], k.a.startsWith('no') ? 'tate' : ''); for (const o of L) { this.P[o.p].line[o.l].tmp[k.a] = 1; this.say(`${this.nm(o.c)}：このターン中、${{ nocall: 'カラーコールできない', noatk: '攻撃できない', noblock: '【ブロッカー】を発動できない', allc: 'すべての色を得る', safe: '相手の効果でログに置かれない' }[k.a]}`, o.p); } return set1(L); }
      case 'hand': case 'bottom': case 'set': {
        const L = await T({ hand: '手札に戻すライバーを選んでください', bottom: 'デッキの下に置くライバーを選んでください', set: 'セットエリアに置くライバーを選んでください' }[k.a], 'kill');
        for (const o of L) { const R = this.P[o.p]; if (k.a === 'set' && R.set) { await this.toLog(o.p, o.l, p); continue; } this.leave(o.p, o.l); if (k.a === 'hand') R.hand.push(o.c); else if (k.a === 'bottom') R.deck.unshift(o.c); else R.set = o.c; this.say(`${this.nm(o.c)}が${{ hand: '手札に戻った', bottom: 'デッキの下に置かれた', set: 'セットエリアに置かれた' }[k.a]}`, o.p); }
        return set1(L);
      }
      case 'draw': if (!(await this.yes(k, x, `${n}枚引きますか？`))) return false; this.draw(p, n); return true;
      case 'drawto': { const m = n - P.hand.length; if (m > 0) this.draw(p, m); return m > 0; }
      case 'disc': case 'topdeck': case 'bothand': {
        const w = { disc: 'ログに置く', topdeck: 'デッキの上に置く', bothand: 'デッキの下に置く' }[k.a], L = await this.pickC(p, P.hand, k, x, w + '手札を選んでください', n); if (L.length < Math.min(n, 1)) return false;
        for (const h of L) { this.take(P.hand, h); if (k.a === 'disc') P.grave.push(h); else if (k.a === 'topdeck') P.deck.push(h); else P.deck.unshift(h); }
        this.say(`${this.names[p]}：手札${L.length}枚を${w.replace('置く', '置いた')}`, p); x.it = L[L.length - 1]; return true;
      }
      case 'odisc': for (let i = 0; i < n && O.hand.length; i++) { const o = await this.ask(q, 'card', `${me}：ログに置く手札を選んでください`, O.hand.map(h => ({ k: 'hand', u: h.u, c: h, label: this.d(h).n })), { bad: 'disc' }); O.grave.push(this.take(O.hand, o.c)); this.say(`${this.names[q]}：${this.nm(o.c)}をログに置いた`, q); } return true;
      case 'mill': case 'omill': { if (!(await this.yes(k, x, `デッキの上から${n}枚をログに置きますか？`))) return false; const r = k.a === 'mill' ? p : q, L = this.P[r].deck.splice(-n).reverse(); this.P[r].grave.push(...L); x.milled = L; if (L.length) this.say(`${this.names[r]}：デッキから${L.map(t => this.nm(t)).join('')}をログへ`, r); this.deckOut(); return L.length > 0; }
      case 'flip': case 'oflip': case 'flipme': case 'oflipme': { // oflipme＝相手が、こちらのカラーカードを選んで表にする（させるかどうかは、こちらが決める）
        const own = k.a.endsWith('me') ? p : q, by = k.a[0] === 'o' ? q : p; let r = false; if (k.a[0] === 'o' && k.may) { if (!this.cols(own, z => !z.up).length || !(await this.yes(k, x, 'カラーカード1枚を表にさせますか？'))) return false; k = { ...k, may: false }; }
        for (let i = 0; i < n; i++) { const L = this.cols(own, z => !z.up), t = `${me}：表にする${own === by ? '自分' : '相手'}のカラーカードを選んでください`, o = k.may ? await this.may(by, 'color', t, L, 'しない', { bad: k.a }) : await this.ask(by, 'color', t, L); if (!o) break; x.flc = this.P[own].col[o.i].c; await this.turnUp(own, o.i); r = true; } return r;
      }
      case 'name': { const o = await this.ask(p, 'btn', `${me}：宣言する色を選んでください`, [...COLS7].map(z => ({ k: 'btn', v: z, label: COLN[z] })), { bad: 'name' }); x.named = o.v; this.say(`${this.names[p]}：${COLN[o.v]}を宣言`, p); return true; }
      case 'reveal': { const L = P.deck.splice(-n).reverse(); if (!L.length) return false; x.rev = L; this.say(`${this.names[p]}：${L.map(t => `${this.nm(t)}Lv${this.dlv(t)}`).join('・')}を公開`, p); await this.ev('note', { m: `公開：${L.map(t => `${this.d(t).n}（Lv${this.dlv(t)}）`).join('・')}` }); P.deck.unshift(...(await this.bottomOrder(p, me, L)).reverse()); return true; }
      case 'powrev': { const v = (x.rev || []).reduce((t, h) => t + (this.d(h).k === 'L' ? this.d(h).pow : 0), 0), L = v ? await T('') : []; for (const o of L) { const s = this.P[o.p].line[o.l]; s.tmp.pow = (s.tmp.pow || 0) + v; this.say(`${this.nm(o.c)}のパワー+${v}`, o.p); } return L.length > 0; }
      /* 見て選ぶ：peek で見たカード（x.pk。先頭が一番上）から、pk○○ で順に行き先を決める */
      case 'peek': this.peeking = x.pk = P.deck.splice(-n).reverse(); return x.pk.length > 0;
      case 'handpk': { const L = []; while (L.length < n && P.hand.length) { const o = await this.ask(p, 'card', `${me}：デッキに戻す手札を選んでください（あと${n - L.length}枚）`, P.hand.map(h => ({ k: 'hand', u: h.u, c: h, label: this.d(h).n })), { bad: 'topdeck' }); L.push(this.take(P.hand, o.c)); } x.pk = L; return L.length > 0; }
      case 'pkhand': case 'pklog': case 'pktop': case 'pkset': case 'pksum': {
        if (!x.pk?.length) return false; const F = parseF(k.f), w = { pkhand: '手札に加える', pklog: 'ログに置く', pktop: 'デッキの上に置く', pkset: 'セットエリアに置く', pksum: '登場させる' }[k.a], L = x.pk.filter(h => this.hitS(h, k.f || 'kA', { ...x, deck: 1 })).map(h => ({ k: 'card', u: h.u, c: h, label: this.d(h).n })), may = k.may || !L.length;
        const o = await this.ask(p, 'card', `${me}：デッキの上${x.pk.length}枚です。${L.length ? `${w}カードを選んでください` : `${w}カードはありませんでした`}`, [...L, ...(may ? [{ k: 'no', label: L.length ? '選ばない' : 'OK' }] : [])], { show: x.pk.slice(), force: true, bad: k.a === 'pklog' ? 'disc' : k.a }); if (o.k === 'no') return false;
        const h = this.take(x.pk, o.c), show = k.f || k.a === 'pklog' || k.a === 'pksum'; if (k.a === 'pkhand') P.hand.push(h); else if (k.a === 'pklog') P.grave.push(h); else if (k.a === 'pktop') P.deck.push(h); else if (k.a === 'pkset') this.toSet(p, h); this.say(`${this.names[p]}：${show ? this.nm(h) : '1枚'}を${w.replace(/る$/, 'た').replace(/く$/, 'いた')}`, p);
        if (k.a === 'pksum') await this.enter(p, h, null, !!F.Y); return true;
      }
      case 'pkup': case 'pkany': case 'pkbot': {
        const L = x.pk || []; x.pk = []; if (!L.length) { this.peeking = null; return true; } let up = k.a === 'pkup'; const top = P.deck.length && k.a === 'pkbot';
        if (k.a === 'pkany') up = (await this.ask(p, 'btn', `${me}：${L.length}枚を、デッキの上と下のどちらに置きますか？`, [{ k: 'btn', v: 'top', label: 'デッキの上' }, { k: 'btn', v: 'bot', label: 'デッキの下' }], { show: L.slice(), bad: 'pkany' })).v === 'top';
        if (this.v >= 5 && !up) L.push(...(await this.bottomOrder(p, me, L.splice(0)))); const S = []; while (L.length > 1 && !top && (up || this.v < 5)) { const o = await this.ask(p, 'card', `${me}：${up ? '上' : '下に置くカードのうち、先に引くほう'}から順にタップしてください`, L.map(h => ({ k: 'card', u: h.u, c: h, label: this.d(h).n })), { bad: up ? 'look' : 'botlog', ord: S.length + 1 }); S.push(this.take(L, o.c)); } S.push(...L);
        if (up) P.deck.push(...S.reverse()); else P.deck.unshift(...S.reverse()); this.say(`${this.names[p]}：${S.length}枚をデッキの${up ? '上' : '下'}に置いた`, p); this.peeking = null; this.deckOut(); return true;
      }
      case 'useit': case 'sumit': case 'handit': {
        const h = x.milled?.[0]; if (!h || !P.grave.includes(h) || !(await this.yes(k, x, `${this.nm(h)}を${{ useit: '発動し', sumit: '登場させ', handit: '手札に加え' }[k.a]}ますか？`))) return false; this.take(P.grave, h);
        if (k.a === 'handit') { P.hand.push(h); this.say(`${this.names[p]}：${this.nm(h)}を手札に加えた`, p); } else if (k.a === 'sumit') await this.enter(p, h, null, !!parseF(k.f).Y); else { this.say(`${this.names[p]}：${this.nm(h)}を発動`, p); await this.fire('use', p, [h]); P.grave.push(h); } return true;
      }
      case 'sumeach': { let left = n, y = false; for (const nm of parseF(k.f)['='] || []) { const L = P.grave.filter(h => this.d(h).k === 'L' && nk(this.d(h).n) === nm && this.d(h).cost <= left).map(h => ({ k: 'card', u: h.u, c: h, label: `${this.d(h).n}（Lv${this.d(h).cost}）` })), o = await this.may(p, 'card', `${me}：登場させるライバーを選んでください（あとLv${left}まで）`, L, 'このライバーは出さない', { bad: 'sumlog' }); if (o) { left -= this.d(o.c).cost; this.take(P.grave, o.c); await this.enter(p, o.c, null, false); y = true; } } return y; }
      case 'sumhs': case 'sumset': { const pool = [...(k.a === 'sumhs' ? P.hand : []), ...(P.set ? [P.set] : [])], [h] = await this.pickC(p, pool, k, x, '登場させるライバーを選んでください'); if (!h) return false; if (P.set === h) P.set = null; else this.take(P.hand, h); await this.enter(p, h, null, !!parseF(k.f).Y); return true; }
      case 'sumdead': { const h = x.dead; if (!h || !P.grave.includes(h)) return false; this.take(P.grave, h); await this.enter(p, h, null, !!parseF(k.f).Y); return true; }
      case 'find': { const [h] = await this.pickC(p, P.deck, { ...k, may: true }, { ...x, deck: 1 }, '手札に加えるカードを選んでください'); if (h) { P.hand.push(this.take(P.deck, h)); this.say(`${this.names[p]}：デッキの${this.nm(h)}を手札に加えた`, p); } this.shuffle(P.deck); this.deckOut(); return !!h; }
      case 'sethand': if (!P.set) return false; P.hand.push(P.set); P.set = null; this.say(`${this.names[p]}：セットエリアのカードを手札に戻した`, p); return true;
      case 'handset': { const [h] = await this.pickC(p, P.hand, k, x, 'セットエリアに置く手札を選んでください'); if (!h) return false; this.toSet(p, this.take(P.hand, h)); this.say(`${this.names[p]}：手札1枚をセットエリアに置いた`, p); return true; }
      case 'logset': { const [h] = await this.pickC(p, P.grave, k, x, 'セットエリアに置くカードを選んでください'); if (!h) return false; this.toSet(p, this.take(P.grave, h)); this.say(`${this.names[p]}：ログの${this.nm(h)}をセットエリアに置いた`, p); return true; }
      case 'close': { let r = false; for (let i = 0; i < n; i++) { const o = await this.ask(p, 'color', `${me}：裏にするカラーカードを選んでください`, this.cols(p, z => z.up)); if (!o) break; P.col[o.i].up = false; r = true; this.say(`${this.names[p]}：${COLN[P.col[o.i].c]}を裏にした`, p); } return r; }
      case 'nback': { let r = false; for (let i = 0; i < n && P.niji.length; i++) { const o = await this.ask(p, 'btn', `${me}：カラーラインに戻す色を選んでください`, P.niji.map(z => ({ k: 'btn', v: z, label: COLN[z] }))); this.take(P.niji, o.v); P.col[P.col.indexOf(null)] = { c: o.v, up: false }; r = true; this.say(`${this.names[p]}：${COLN[o.v]}をにじエリアからカラーラインに戻した`, p); } return r; }
      case 'sp': {
        const at = this.find(x.it && x.by ? x.it : c); if (!at) return false; const L = this.cols(q, z => !/u/.test(k.f) || !z.up); if (!L.length) return false;
        const o = k.may ? await this.may(p, 'color', `${me}：SPコールするカラーカードを選んでください`, L, 'しない', { cols: this.colors(at.p, at.l) }) : await this.ask(p, 'color', `${me}：SPコールするカラーカードを選んでください`, L, { cols: this.colors(at.p, at.l) });
        if (!o) return false; this.say(`${this.names[p]}：${this.nm(this.top(at.p, at.l))}でSPコール`, p); await this.hitColor(p, at.l, o.i, true); return true;
      }
      case 'sum': case 'sumlog': case 'sumdeck': {
        const pool = { sum: P.hand, sumlog: P.grave, sumdeck: P.deck }[k.a], L = await this.pickC(p, pool, k.a === 'sumdeck' ? { ...k, may: true } : k, k.a === 'sumdeck' ? { ...x, deck: 1 } : x, '登場させるライバーを選んでください');
        for (const h of L) { this.take(pool, h); await this.enter(p, h, null, !!parseF(k.f).Y); } if (k.a === 'sumdeck') { this.shuffle(P.deck); this.deckOut(); } return L.length > 0;
      }
      case 'rec': case 'botlog': { const L = await this.pickC(p, P.grave, k, x, k.a === 'rec' ? '手札に加えるカードを選んでください' : 'デッキの下に置くカードを選んでください'); for (const h of L) { this.take(P.grave, h); if (k.a === 'rec') P.hand.push(h); else P.deck.unshift(h); this.say(`${this.names[p]}：ログの${this.nm(h)}を${k.a === 'rec' ? '手札に加えた' : 'デッキの下に置いた'}`, p); } return L.length > 0; }
      case 'look': case 'looksum': {
        const L = P.deck.splice(-n).reverse(); if (!L.length) return false; const F = parseF(k.f), can = L.filter(t => !k.f || this.hitS(t, k.f, { ...x, deck: 1 })).map(t => ({ k: 'card', u: t.u, c: t, label: this.d(t).n }));
        const o = await this.ask(p, 'card', `${me}：デッキの上${L.length}枚です。${can.length ? `1枚を${k.a === 'look' ? '手札に加え' : '登場させ'}られます` : '選べるカードはありませんでした'}`, [...can, { k: 'no', label: can.length ? '選ばない' : 'OK' }], { show: L, force: true, bad: k.a });
        const h = o.k === 'no' ? null : this.take(L, o.c); P.deck.unshift(...(await this.bottomOrder(p, me, L)).reverse()); if (!h) { this.deckOut(); return false; }
        this.say(`${this.names[p]}：${this.nm(h)}を${k.a === 'look' ? '手札に加えた' : '登場させた'}`, p); if (k.a === 'look') P.hand.push(h); else await this.enter(p, h, null, !!F.Y); this.deckOut(); return true;
      }
      case 'evlog': { const [h] = await this.pickC(p, P.grave, { ...k, f: k.f.includes('kE') ? k.f : [k.f, 'kE'].filter(Boolean).join('.') }, x, '発動するイベントを選んでください'); if (!h) return false; this.take(P.grave, h); this.say(`${this.names[p]}：ログの${this.nm(h)}を発動`, p); await this.fire('use', p, [h]); P.deck.unshift(h); return true; }
      case 'underdeck': case 'underhand': case 'underlost': {
        const s = this.host(x); if (!s) return false; let L = [];
        if (k.a === 'underdeck') { if (!(await this.yes(k, x, 'デッキの上のカードを下に置きますか？'))) return false; L = P.deck.splice(-n); } else if (k.a === 'underhand') { L = await this.pickC(p, P.hand, k, x, '下に置く手札を選んでください', n); L.forEach(h => this.take(P.hand, h)); } else if (x.dead && P.grave.includes(x.dead) && (await this.yes(k, x, `${this.nm(x.dead)}を下に置きますか？`))) L = [this.take(P.grave, x.dead)];
        s.un.push(...L); if (L.length) this.say(`${me}の下に${L.length}枚置いた（計${s.un.length}枚）`, p); this.deckOut(); return L.length > 0;
      }
      case 'underbot': { const s = this.host(x); if (!s || !s.un.length || !(await this.yes(k, x, '下のカードをデッキの下に置きますか？'))) return false; P.deck.unshift(...(await this.bottomOrder(p, me, s.un.splice(0).reverse())).reverse()); this.say(`${me}の下のカードをデッキの下に置いた`, p); return true; }
      case 'selfbot': case 'selflog': {
        const s = this.host(x); if (!s || P.ch === s || !(await this.yes(k, x, k.a === 'selfbot' ? 'このカードをデッキの下に置きますか？' : 'このカードをログに置きますか？'))) return false; const L = [s.c, ...s.un];
        if (P.stage === s) P.stage = null; else P.line[P.line.indexOf(s)] = null; if (k.a === 'selfbot') P.deck.unshift(...(await this.bottomOrder(p, me, L.reverse())).reverse()); else P.grave.push(...L); this.say(`${me}を${k.a === 'selfbot' ? 'デッキの下' : 'ログ'}に置いた`, p); return true;
      }
      case 'cancel': if (!x.ctx) return false; x.ctx.cancel = true; this.say(`${x.ctx.call ? 'カラーコール' : '攻撃'}を中止した`, p); return true;
      case 'shuffle': this.shuffle(P.deck); return true;
    }
    if (CONDN[k.a]) return this.cond(k, x); // とちゅうの条件（mill,glog20/log[o] のように「/」でつなぐ）
    return false;
  }
  cols(p, f = () => true) { return this.P[p].col.map((z, i) => (z && f(z) ? { k: 'color', p, i, up: z.up ? 1 : 0, v: z.up ? z.c : '', label: `${i + 1}番目（${z.up ? COLN[z.c] : '裏'}）` } : null)).filter(Boolean); }

  /* ---- カードの動き ---- */
  toSet(p, h) { const P = this.P[p]; if (P.set) { P.grave.push(P.set); this.say(`${this.names[p]}：セットしていた${this.nm(P.set)}をログへ`, p); } P.set = h; }
  draw(p, n, quiet) { let k = 0; while (k < n && this.P[p].deck.length) { this.P[p].hand.push(this.P[p].deck.pop()); k++; } if (!quiet && k) this.say(`${this.names[p]}：${k}枚引いた`, p); this.deckOut(); return k; }
  // どちらかのデッキが0枚：にじエリアのカラーカードが少ないほうの勝ち。同じなら0枚になったほうの負け
  // デッキの下に置くカードの順番を選ぶ（返す並びは、先に引くものから）。CPUの番と先読みの中では選ばない
  async bottomOrder(p, me, L) {
    const R = L.slice(), S = []; if (this.v < 5 || this.sim || p === this.auto) return R;
    while (R.length > 1 && R.some(c => !sameNo(c.id, R[0].id))) {
      const o = await this.ask(p, 'card', `${me}：デッキの下に置く順番を、先に引きたいカードからタップしてください`, [...R.map(h => ({ k: 'card', u: h.u, c: h, label: this.d(h).n })), { k: 'no', label: S.length ? '残りはこの順のまま' : 'この順のまま' }], { show: R.slice(), bad: 'order', ord: S.length + 1 });
      if (o.k === 'no') break; S.push(this.take(R, o.c));
    }
    return [...S, ...R];
  }
  deckOut() { const p = this.P.findIndex(P => !P.deck.length); if (p < 0 || this.peeking?.length || this.winner !== null) return; const [a, b] = this.P.map(P => P.niji.length); this.end(a === b ? 1 - p : a < b ? 0 : 1, `${this.names[p]}のデッキが0枚（にじエリア ${a} 対 ${b}）`); }
  end(w, why) { this.winner = w; this.reason = why; this.say(why); throw new GameOver(why); }
  leave(p, l) { const s = this.P[p].line[l]; this.P[p].line[l] = null; this.P[p].grave.push(...s.un); return s.c; }
  // 効果でログに置く。by ＝ その効果を使った人
  async toLog(p, l, by) {
    const s = this.P[p].line[l]; if (!s) return false;
    if (by !== p && (s.tmp.safe || this.stat(p, l, 'SAFE'))) { this.say(`${this.nm(s.c)}は相手の効果でログに置かれない`, p); return false; }
    const c = this.leave(p, l); this.P[p].grave.push(c); this.say(`${this.nm(c)}がログに置かれた`, p); await this.ev('destroy', { p, l });
    if (by === p) await this.fire('sac', p, [c]); return true;
  }
  async stand(p, l) { const s = this.P[p].line[l]; if (!s || !s.yoko) return; s.yoko = false; this.say(`${this.nm(s.c)}がタテになった`, p); await this.fire('tate', p, [s.c]); }
  async putStage(p, c) { const P = this.P[p]; if (P.stage) { P.grave.push(P.stage.c, ...P.stage.un); this.say(`${this.nm(P.stage.c)}をログに置いた`, p); } P.stage = { c, un: [] }; this.say(`${this.names[p]}：ステージ${this.nm(c)}`, p); await this.ev('waza', { p }); await this.fire('enter', p, [c]); }
  async enter(p, c, l, yoko) {
    const P = this.P[p]; if (this.d(c).k === 'S') return this.putStage(p, c);
    if (l === null) { l = P.line.indexOf(null); if (l < 0) { const o = await this.ask(p, 'slot', `ライバーは5枚までです。${this.nm(c)}と入れかえてログに置くライバーを選んでください`, P.line.map((s, i) => this.lab(p, i)), { bad: 'kill' }); l = o.l; } }
    if (P.line[l]) { const o = this.leave(p, l); P.grave.push(o); this.say(`${this.nm(o)}をログに置いた`, p); }
    P.line[l] = { c, yoko: !!yoko, in: this.round, un: [], tmp: {}, hold: false }; this.fresh = c.u;
    this.say(`${this.names[p]}：${this.nm(c)}が登場${yoko ? '（ヨコ）' : ''}`, p); await this.ev('place', { p, l });
    await this.fire('enter', p, [c]); await this.fire('oenter', p, this.srcs(p).filter(k => k !== c), { it: c, by: 1 }, { c });
  }
  /* ---- カラーカード ---- */
  async turnUp(q, i) { // 効果などで表にする
    const z = this.P[q].col[i]; if (!z || z.up) return; z.up = true; this.say(`${this.names[q]}の${COLN[z.c]}が表になった`, q); await this.ev('reveal', { p: q, c: z.c });
    await this.trig(q, z.c);
  }
  async trig(q, color) { if (this.turn !== q && this.P[q].ch) await this.fire('tr', q, [this.P[q].ch.c], { color }); }
  async hitColor(p, l, i, sp) { // カラーコール・SPコールの判定
    const q = 1 - p, O = this.P[q], z = O.col[i], c = this.top(p, l), was = z.up, ok = this.colors(p, l).includes(z.c); z.up = true;
    if (ok) { O.col[i] = null; O.niji.push(z.c); this.say(`${sp ? 'SPコール' : 'カラーコール'}成功！ ${COLN[z.c]}が${this.names[q]}のにじエリアへ（${O.niji.length}/7）`, p); } else this.say(`${sp ? 'SPコール' : 'カラーコール'}失敗（${COLN[z.c]}）`, p);
    await this.ev('color', { p, c: z.c, ok, n: O.niji.length });
    if (O.niji.length >= 7) this.end(p, `${this.names[p]}が7色の虹をかけた！`);
    if (ok && !sp) { await this.fire('call', p, [c]); await this.fire('ocall', p, this.srcs(p).filter(k => k !== c), { it: c, by: 1 }, { c }); }
    if (!was) await this.trig(q, z.c);
  }

  /* ---- アクション ---- */
  // 相手のアクションへの反応（中止・ブロッカー）。true なら、もとの攻撃・カラーコールは行わない
  async respond(p, l, l2) {
    const q = 1 - p, ctx = { cancel: false, call: l2 === null }, who = l2 === null ? null : { c: this.top(q, l2) };
    for (const c of this.srcs(q)) { await this.fire(l2 === null ? 'opcall' : c === who.c ? 'atkme' : 'atkd', q, [c], { ctx, ...(who && { it: who.c, by: 1 }) }, c === who?.c ? null : who); if (ctx.cancel || !this.P[p].line[l]) return true; if (l2 !== null && !this.P[q].line[l2]) return true; }
    return this.blk(p, l, l2);
  }
  async blk(p, l, l2) {
    const q = 1 - p; this.pt = { k: 'block', l, l2 };
    const B = this.P[q].line.map((s, i) => (s && !s.yoko && !s.tmp.noblock && this.stat(q, i, 'BLOCK') ? this.lab(q, i) : null)).filter(Boolean);
    const o = await this.may(q, 'block', `${this.nm(this.top(p, l))}（${this.pw(p, l)}）の${l2 === null ? 'カラーコール' : '攻撃'}をブロックしますか？`, B, 'ブロックしない', { from: l, to: l2 });
    if (!o) return false;
    this.P[q].line[o.l].yoko = true; this.say(`${this.nm(o.c)}がブロック！`, q); await this.battle(p, l, o.l); return true;
  }
  async attack(p, l, l2) {
    const s = this.P[p].line[l]; s.yoko = true; this.bt = { p, l, l2 }; this.say(`${this.nm(s.c)}が${this.nm(this.top(1 - p, l2))}を攻撃`, p); await this.ev('atk');
    await this.fire('atk', p, [s.c]);
    if (this.P[p].line[l] === s && this.P[1 - p].line[l2]) await this.attack2(p, l, l2);
    this.atkEnd();
  }
  async attack2(p, l, l2, from) { const s = this.P[p].line[l]; if (!(await (from ? this.blk(p, l, l2) : this.respond(p, l, l2))) && this.P[p].line[l] === s && this.P[1 - p].line[l2]) await this.battle(p, l, l2); }
  atkEnd() {
    this.bt = null; for (const R of this.P) for (const z of R.line) if (z) delete z.tmp.bp;
  }
  async colorCall(p, l) {
    const s = this.P[p].line[l]; s.yoko = true; this.bt = { p, l, l2: null }; this.say(`${this.nm(s.c)}がカラーコール！`, p); await this.ev('atk'); await this.fire('ocalling', p, this.srcs(p), { it: s.c, by: 1 }, { c: s.c });
    if (this.P[p].line[l] === s) await this.call2(p, l);
    this.bt = null;
  }
  async call2(p, l, from) {
    const s = this.P[p].line[l]; if (!(await (from ? this.blk(p, l, null) : this.respond(p, l, null))) && this.P[p].line[l] === s) {
      const o = await this.ask(p, 'color', `カラーコールするカラーカードを選んでください（${this.nm(s.c)}の色：${[...this.colors(p, l)].map(c => COLN[c]).join('・') || 'なし'}）`, this.cols(1 - p), { cols: this.colors(p, l) });
      if (o) await this.hitColor(p, l, o.i, false);
    }
  }
  /* 相手の攻撃でログに置かれる代わりに、ほかのことをする（save）。できたら true */
  async saved({ p, c }) {
    if (this.turn === p) return false;
    for (const [i, f] of parseFx(this.d(c).fx).entries()) { const key = c.u + ':' + i, x = { p, c, it: null }; if (f.t !== 'save' || (f.once && this.once.has(key)) || !this.ok(f, x)) continue; if (await this.runFx(f, x, key)) { this.say(`${this.nm(c)}はログに置かれない`, p); return true; } }
    return false;
  }
  async battle(p, l, l2) {
    const q = 1 - p, A = { p, l, c: this.top(p, l), v: this.pw(p, l) }, B = { p: q, l: l2, c: this.top(q, l2), v: this.pw(q, l2) }, dead = A.v === B.v ? [A, B] : A.v > B.v ? [B] : [A], win = A.v === B.v ? null : A.v > B.v ? A : B;
    this.bt = { p, l, l2 }; await this.ev('battle', { a: A.v, b: B.v, p });
    this.say(`バトル：${this.nm(A.c)}${A.v} 対 ${this.nm(B.c)}${B.v}`); for (const x of dead.slice()) if (await this.saved(x)) dead.splice(dead.indexOf(x), 1);
    for (const x of dead) { this.leave(x.p, x.l); this.P[x.p].grave.push(x.c); this.say(`${this.nm(x.c)}がログに置かれた`, x.p); await this.ev('destroy', { p: x.p, l: x.l }); }
    if (win) { await this.fire('win', win.p, [win.c]); await this.fire('owin', win.p, this.srcs(win.p).filter(c => c !== win.c), { it: win.c, by: 1 }, win); }
    for (const x of dead.sort((a, b) => (a.p === this.turn ? -1 : 1))) { await this.fire('lost', x.p, [x.c], { win: win?.c }); await this.fire('olost', x.p, this.srcs(x.p), { dead: x.c }, x); }
  }

  /* ---- 出す・使う ---- */
  costN(p, l, c) { const s = this.P[p].line[l]; if (!s || this.d(c).k !== 'E' || !this.stat(p, l, 'COST')) return 1; const { T } = nfo(this.d(c)); return nfo(this.d(s.c)).T.some(t => T.includes(t)) ? 2 : 1; } // このライバーをコストにすると何枚分か
  payable(p, c) { const P = this.P[p]; return P.hand.filter(h => h !== c).length + P.line.reduce((t, s, l) => t + (s ? this.costN(p, l, c) : 0), 0) >= this.d(c).cost; }
  plays(p) {
    const P = this.P[p], free = P.line.map((s, i) => (s ? -1 : i)).filter(i => i >= 0), to = free.length ? (this.sim ? [free[0]] : free) : [0, 1, 2, 3, 4], out = []; // sim … 先読みの中では、空いている場所はどこも同じなので1つだけ
    for (const c of [...P.hand, ...(P.set ? [P.set] : [])]) {
      const d = this.d(c), pay = d.cost; if (!this.payable(p, c)) continue; const w = c === P.set ? 'セットエリアの' : '';
      if (d.k === 'L') for (const l of to) out.push({ k: 'play', u: c.u, c, l, pay, label: `${w}${d.n}を${l + 1}番目に出す${free.length ? '' : '（入れかえ）'}（コスト${pay}）` });
      else out.push({ k: 'use', u: c.u, c, pay, label: `${w}${d.k === 'E' ? 'イベントを使う' : 'ステージを置く'}（コスト${pay}）` });
    }
    return out;
  }
  skills(p) { return this.srcs(p).flatMap(c => parseFx(this.d(c).fx).map((f, i) => (f.t === 'main' && !(f.once && this.once.has(c.u + ':' + i)) && this.ok(f, { p, c }) && this.can(f.steps[0], { p, c }) ? { k: 'skill', c, i, label: `起動：${this.d(c).n}` } : null)).filter(Boolean)); }
  can(k, x) { // 最初の動きができるか（空うちの起動をボタンに出さない）
    const F = parseF(k.f), P = this.P[x.p]; if (['log', 'yoko', 'tate', 'pow', 'hand', 'bottom', 'nostand', 'nocall'].includes(k.a)) return F.me ? k.a !== 'yoko' || this.cond({ a: 't' }, x) : this.field(F.o ? 1 - x.p : x.p, k.a === 'yoko' && !F.o ? { ...F, t: 1 } : F, x).length > 0;
    return ['disc', 'topdeck', 'underhand', 'bothand'].includes(k.a) ? P.hand.length > 0 : k.a === 'sethand' ? !!P.set : k.a === 'sum' ? P.hand.some(h => this.hitS(h, k.f, x)) : true;
  }
  async payCost(p, c) { // レベルと同じ枚数を、手札かフィールドから選んでログに置く。やめたら false
    const P = this.P[p], need = this.d(c).cost, sel = []; let got = 0; const wt = h => { const at = this.find(h); return at ? this.costN(p, at.l, c) : 1; };
    while (got < need) {
      const L = [...P.hand.filter(h => h !== c && !sel.includes(h)).map(h => ({ k: 'hand', u: h.u, c: h, label: this.d(h).n })), ...P.line.map((s, l) => (s && !sel.includes(s.c) ? { ...this.lab(p, l), ...(this.costN(p, l, c) > 1 && { label: `${this.d(s.c).n}（2枚分）` }) } : null)).filter(Boolean)], left = need - got;
      const o = await this.ask(p, 'cost', `${this.nm(c)}のコスト：ログに置くカードを選んでください（あと${left}枚）`, [...L, ...(L.length === left ? [{ k: 'yes', label: 'のこり全部で払う' }] : []), { k: 'no', label: 'やめる' }], { force: true, sel: sel.map(s => s.u) });
      if (o.k === 'no') return false; for (const h of o.k === 'yes' ? L.map(z => z.c) : [o.c]) { sel.push(h); got += wt(h); }
    }
    for (const s of sel) { if (P.hand.includes(s)) this.take(P.hand, s); else this.leave(p, this.find(s).l); P.grave.push(s); }
    if (need) this.say(`${this.names[p]}：コスト${sel.map(s => this.nm(s)).join('')}`, p); return true;
  }
  async play1(p, o) {
    const P = this.P[p], c = o.c; if (!(await this.payCost(p, c))) return; if (P.set === c) P.set = null; else this.take(P.hand, c);
    const d = this.d(c);
    if (d.k === 'L') return this.enter(p, c, P.line[o.l] && P.line.includes(null) ? null : o.l, false);
    if (d.k === 'S') return this.putStage(p, c);
    this.say(`${this.names[p]}：イベント${this.nm(c)}`, p); await this.ev('waza', { p }); if (!parseFx(d.fx).length) await this.ev('note', { m: `${this.nm(c)}：自動で処理できません。「手動で動かす」を使ってください` });
    await this.fire('use', p, [c]); P.grave.push(c);
  }

  /* ---- 手動：自動で処理できない効果のために、カードを自由に動かす ---- */
  async manual(p) {
    const B = (v, label) => ({ k: 'btn', v, label }), back = { k: 'no', label: '戻る' }, both = f => [0, 1].flatMap(r => this.P[r].line.map((s, l) => (s ? f(r, l) : null)).filter(Boolean)), P = this.P[p];
    for (;;) {
      const o = await this.ask(p, 'man', '手動で動かす', [B('draw', '1枚引く'), B('mill', 'デッキの上→ログ'), B('line', 'ライバーを動かす'), B('color', 'カラーカード'), B('grave', 'ログ→手札・登場'), B('hand', '手札→ログ・デッキ'), back], { force: true }); if (o.k === 'no') return;
      const say = t => this.say(`【手動】${this.names[p]}：${t}`, p);
      if (o.v === 'draw') { say('1枚引く'); this.draw(p, 1); }
      if (o.v === 'mill') { const c = P.deck.pop(); if (c) { P.grave.push(c); say(`デッキの上の${this.nm(c)}をログへ`); this.deckOut(); } }
      if (o.v === 'line') {
        const t = await this.may(p, 'man', '動かすライバーを選んでください', both((r, l) => this.lab(r, l)), '戻る', { force: true }); if (!t) continue; const s = this.P[t.p].line[t.l], R = this.P[t.p];
        const a = await this.may(p, 'man', `${this.nm(t.c)}をどうしますか？`, [B('rot', s.yoko ? 'タテにする' : 'ヨコにする'), B('+', 'パワー+1000'), B('-', 'パワー-1000'), B('hold', '次のスタートでタテにならない'), B('allc', 'このターン全色'), B('nocall', 'このターンコール不可'), B('log', 'ログへ'), B('hand', '手札へ'), B('bottom', 'デッキの下へ')], '戻る', { force: true }); if (!a) continue;
        say(`${this.nm(t.c)}：${a.label}`);
        if (a.v === 'rot') s.yoko = !s.yoko; else if (a.v === '+' || a.v === '-') s.tmp.pow = (s.tmp.pow || 0) + (a.v === '+' ? 1000 : -1000); else if (a.v === 'hold') s.hold = true; else if (a.v === 'allc' || a.v === 'nocall') s.tmp[a.v] = 1;
        else { this.leave(t.p, t.l); if (a.v === 'log') R.grave.push(t.c); if (a.v === 'hand') R.hand.push(t.c); if (a.v === 'bottom') R.deck.unshift(t.c); }
      }
      if (o.v === 'color') {
        const t = await this.may(p, 'man', '動かすカラーカードを選んでください', [...this.cols(1 - p), ...this.cols(p)].map(z => ({ ...z, label: `${this.names[z.p]}の${z.label}` })), '戻る', { force: true }); if (!t) continue; const R = this.P[t.p], z = R.col[t.i];
        const a = await this.may(p, 'man', `${t.label}をどうしますか？`, [B('up', z.up ? '裏にする' : '表にする'), B('niji', 'にじエリアへ')], '戻る', { force: true }); if (!a) continue; say(`${t.label}：${a.label}`);
        if (a.v === 'up') z.up = !z.up; else { R.col[t.i] = null; R.niji.push(z.c); if (R.niji.length >= 7) this.end(1 - t.p, `${this.names[1 - t.p]}が7色の虹をかけた！`); }
      }
      if (o.v === 'grave' || o.v === 'hand') {
        const src = P[o.v], t = await this.may(p, 'man', 'カードを選んでください', src.map(c => ({ k: 'card', u: c.u, c, label: this.d(c).n })), '戻る', { force: true }); if (!t) continue;
        const a = await this.may(p, 'man', `${this.nm(t.c)}をどうしますか？`, o.v === 'grave' ? [B('hand', '手札へ'), ...(this.d(t.c).k === 'L' && P.line.includes(null) ? [B('in', '登場（タテ）'), B('iny', '登場（ヨコ）')] : []), B('bot', 'デッキの下へ')] : [B('log', 'ログへ'), B('top', 'デッキの上へ'), B('bot', 'デッキの下へ'), ...(this.d(t.c).k === 'L' && P.line.includes(null) ? [B('in', '登場（タテ）'), B('iny', '登場（ヨコ）')] : [])], '戻る', { force: true }); if (!a) continue;
        this.take(src, t.c); say(`${o.v === 'grave' || a.v !== 'top' && a.v !== 'bot' ? this.nm(t.c) : '手札1枚'}：${a.label}`);
        if (a.v === 'hand') P.hand.push(t.c); if (a.v === 'log') P.grave.push(t.c); if (a.v === 'top') P.deck.push(t.c); if (a.v === 'bot') P.deck.unshift(t.c); if (a.v === 'in' || a.v === 'iny') await this.enter(p, t.c, null, a.v === 'iny');
      }
      await this.ev('fx');
    }
  }

  /* ---- 試合の流れ ---- */
  async play() { try { await this.main(); } catch (e) { if (!(e instanceof GameOver)) throw e; } this.phase = '決着'; await this.ev('over'); return this.winner; }
  async main(from) {
    if (from) { await this.turn1(this.turn, from); this.turn = 1 - this.turn; for (;;) { this.round++; await this.turn1(this.turn); this.turn = 1 - this.turn; } }
    if (this.first === null) { // 無作為に選ばれた人が、手札を見る前に、先攻か後攻かを選ぶ
      const p = this.chooser, n = this.names[p]; this.say(`無作為に${n}が選ばれた`, p);
      const o = await this.ask(p, 'first', '無作為に選ばれました。先攻・後攻のどちらにしますか？', [{ k: 'btn', v: 'a', label: '先攻（手札5枚）' }, { k: 'btn', v: 'b', label: '後攻（手札7枚）' }], { force: true }), m = `${n}は${o.v === 'a' ? '先攻' : '後攻'}を選んだ`;
      this.first = o.v === 'a' ? p : 1 - p; this.say(m, p); await this.ev('note', { m });
    }
    this.turn = this.first; this.say(`先攻は${this.names[this.first]}`); const N = p => (p === this.first ? 5 : 7);
    for (const p of this.order()) this.draw(p, N(p), true);
    for (const p of this.order()) {
      const o = await this.ask(p, 'mulligan', '最初の手札です。1回だけ引き直せます', [{ k: 'yes', label: 'この手札で始める' }, { k: 're', label: `${N(p)}枚引き直す` }]);
      if (o.k === 're') { const P = this.P[p]; P.deck.push(...P.hand.splice(0)); this.shuffle(P.deck); this.draw(p, N(p), true); this.say(`${this.names[p]}は手札を引き直した`, p); }
    }
    for (;;) { this.round++; await this.turn1(this.turn); this.turn = 1 - this.turn; }
  }
  /* from … 先読みで、選ぶ場面（main・act・block・set）から続ける時の印 */
  async turn1(p, from) {
    const P = this.P[p], man = { k: 'man', label: '手動で動かす' }, fk = from ? { main: 1, act: 2, block: 2, set: 3 }[from.k] : 0; if (!fk) {
    this.once.clear(); this.say(`― ターン${this.round}：${this.names[p]} ―`); this.phase = 'スタート'; await this.ev('turn', { p });
    if (this.round > 2) { // 先攻・後攻とも、1ターン目のスタートフェイズは行わない
      this.draw(p, Math.max(1, 5 - P.hand.length));
      for (let l = 0; l < 5; l++) { const s = P.line[l]; if (!s) continue; if (s.hold) { s.hold = false; if (s.yoko) this.say(`${this.nm(s.c)}はタテにならない`, p); } else await this.stand(p, l); }
      await this.ev('fx');
    }
    this.phase = 'メイン'; for (const c of this.srcs(p)) await this.fire('mstart', p, [c]);
    }
    if (fk < 2) for (;;) {
      this.pt = { k: 'main' };
      const L = [...this.plays(p), ...this.skills(p)], o = await this.ask(p, 'main', L.length ? '出すカードを選んでください' : '使えるカードがありません', [...L, man, { k: 'no', label: this.round === 1 ? 'メインを終える' : 'アクションへ進む' }], { force: true });
      if (o.k === 'no') break; if (o.k === 'man') await this.manual(p); else if (o.k === 'skill') { const f = parseFx(this.d(o.c).fx)[o.i]; await this.runFx(f, { p, c: o.c, it: null }, o.c.u + ':' + o.i); } else await this.play1(p, o);
    }
    if (fk < 3 && this.round > 1) { // 先攻の1ターン目はアクションフェイズを行わない
      this.phase = 'アクション';
      if (from?.k === 'block') { if (from.l2 === null) { await this.call2(p, from.l, 1); this.bt = null; } else { await this.attack2(p, from.l, from.l2, 1); this.atkEnd(); } }
      for (;;) {
        this.pt = { k: 'act' };
        const L = P.line.flatMap((s, l) => (!s || s.yoko ? [] : [...(s.tmp.noatk ? [] : this.P[1 - p].line.map((t, l2) => (t && t.yoko ? { k: 'atk', l, l2, c: s.c, label: `${this.d(s.c).n} → ${this.d(t.c).n}` } : null)).filter(Boolean)), ...(s.tmp.nocall ? [] : [{ k: 'call', l, c: s.c, label: 'カラーコール' }])]));
        if (!L.length) break;
        const o = await this.ask(p, 'act', '攻撃かカラーコールをするライバーを選んでください', [...L, man, { k: 'no', label: 'アクションを終える' }], { force: true });
        if (o.k === 'no') break; if (o.k === 'man') await this.manual(p); else if (o.k === 'atk') await this.attack(p, o.l, o.l2); else await this.colorCall(p, o.l);
      }
    }
    this.phase = 'セット'; this.pt = { k: 'set' };
    const s = await this.may(p, 'set', `セットエリアに裏向きで置くカードを選んでください${P.set ? '（いまのセットカードはログへ）' : ''}`, P.hand.map(c => ({ k: 'hand', u: c.u, c, label: this.d(c).n })), '置かない');
    if (s) { if (P.set) { P.grave.push(P.set); this.say(`${this.names[p]}：セットしていた${this.nm(P.set)}をログへ`, p); } P.set = this.take(P.hand, s.c); this.say(`${this.names[p]}：1枚セットした`, p); await this.ev('ena', { p }); }
    this.phase = 'エンド'; for (const c of this.srcs(p)) await this.fire('end', p, [c]);
    for (const R of this.P) for (const t of R.line) if (t) t.tmp = {};
    await this.ev('end');
  }
}
if (typeof module !== 'undefined') module.exports = { Game, parseFx, fxErrors, descFx };
