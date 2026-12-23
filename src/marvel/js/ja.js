/* まべるーむ — ja.js：英語のカード文を読んで、日本語訳と効果コードにする（1つの表で両方つくる）
 *   readText(英語の文) → { ja: 日本語訳, miss: 訳せなかった文, fx: 効果コード, fxmiss: 自動で処理できない効果（訳文） }
 * 公式の文は決まった言い回しの組み合わせなので、「何を（NP）」「いつ（EV）」「もし（CO）」「どうする（AC）」に分けて訳す。
 * 新しい言い回しが出たら、下の表に1行足す。手で直した訳は、マスタの ja に入れたものがいつも優先 */
const TYJ = { TRIG: '誘発', AUTO: '常時', ACTI: '起動', 'COUNTER·ACTI': '対抗起動' };
const TYC = { TRIG: 'trig', AUTO: 'auto', ACTI: 'acti', 'COUNTER·ACTI': 'cacti' };
const ZJ = { FIELD: 'フィールド', BATTLE: 'バトル', BASE: 'ベース', HAND: '手札', RETREAT: 'リトリート', VOID: 'ヴォイド', DECK: 'デッキ', TIMELINE: 'タイムライン', FRONT: 'フロント', WING: 'ウィング', BACK: 'バック', 'ONCE PER TURN': 'ターン1回', 'TWICE PER TURN': 'ターン2回', 'YOUR TURN': '自分のターン', "OPPONENT'S TURN": '相手のターン', "YOUR OPPONENT'S TURN": '相手のターン' };
/* 能力：[日本語, 効果コード, 説明] */
const KWJ = {
  COUNTER: ['カウンター', 'COUNTER', 'カウンターフェイズかカウンターステップにもコールできる'],
  BLOCK: ['ブロック', 'BLOCK', 'ターン1回。相手のキャラがこのカードを攻撃できるなら、攻撃の対象をこのカードに変える'],
  'DOUBLE ATTACK': ['ダブルアタック', 'DOUBLE', '2回目の攻撃ができる'],
  ASSAULT: ['アサルト', 'ASSAULT', '攻撃してバトルに勝った時、ウィークネスへの攻撃にも成功したことになる'],
  'AIR STRIKE': ['エアストライク', 'AIR', '相手のキャラがいる場所も、ウィークネスとして攻撃できる'],
  UNIQUE: ['ユニーク', 'UNIQUE', '自分のフィールドに、同じ名前のカードは1枚しか置けない。この効果は失われない'],
  'QUICK ATTACK': ['クイックアタック', 'QUICK', '自分のターン中、相打ちではリトリートしない'],
  ONSLAUGHT: ['オンスロート', 'ONSL', 'ウィークネスへの攻撃に成功した時、ラッシュポイントを2枚置く'],
};
const readText = (() => {
  const CW = { red: 'R', yellow: 'Y', blue: 'B', green: 'G', purple: 'P', orange: 'O' }, COL = '(?:red|yellow|blue|green|purple|orange)';
  const KWR = 'UNIQUE|BLOCK|COUNTER(?!·)|DOUBLE ATTACK|ASSAULT|AIR STRIKE|QUICK ATTACK|ONSLAUGHT', KN = "[^,.【】]+?";
  const ZW = { battle: 'b', base: 's', field: '', front: 'F', wing: 'W', back: 'K' };
  const norm = t => String(t || '').replace(/：/g, ':').replace(/（/g, '(').replace(/）/g, ')').replace(/，/g, ', ').replace(/。/g, '. ').replace(/[’‘`]/g, "'").replace(/[“”"]/g, '').replace(/[・‧•∙⋅]/g, '·').replace(/[−–—]/g, '-').replace(/[［\[]/g, '【').replace(/[］\]]/g, '】').replace(/[\s\u3000]+/g, ' ')
    .replace(/characrers|charcaters|chracters/gi, 'characters').replace(/callling/g, 'calling').replace(/ONCR PER/g, 'ONCE PER').replace(/COUNTER ?· ?ACTI/g, 'COUNTER·ACTI').replace(/ +([.,:;)】])/g, '$1').replace(/([.,])(?=[A-Za-z])/g, '$1 ').replace(/\b(Power|Lv|R) ?([+-]) ?(?=[\dX])/g, '$1$2').replace(/\bLv ?(?=[\dX])/g, 'Lv').replace(/\bin this turn\b/gi, 'this turn').replace(/\b(?:Double Attack|Quick Attack|Air Strike|Assault|Onslaught|Block|Unique)\b/g, s => s.toUpperCase()).trim();
  const low = s => s.replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase());
  const te = s => (/(する)$/.test(s) ? s.replace(/する$/, 'して') : /(捨て|付け|加え|入れ替え|変え|見|得|数え|並べ)る$/.test(s) ? s.replace(/る$/, 'て') : /る$/.test(s) ? s.replace(/る$/, 'って') : /く$/.test(s) ? s.replace(/く$/, 'いて') : /す$/.test(s) ? s.replace(/す$/, 'して') : /[ぶむぬ]$/.test(s) ? s.replace(/.$/, 'んで') : /う$/.test(s) ? s.replace(/う$/, 'って') : s + '、');
  const ren = s => te(s) + '、'; // つなぎ
  const J = (a, s) => a.filter(Boolean).join(s ?? '');

  /* ---- 何を ---- 英語の名詞句 → { ja, f: 対象の印（コードにできなければ null）, n, z: 場所, own } */
  const memo = new Map();
  function NP(s0) {
    if (memo.has(s0)) return memo.get(s0); const r = NP0(s0); memo.set(s0, r); return r;
  }
  function NP0(s) {
    s = s.trim().replace(/^of /, '');
    if (/^this card(?:'s character)?(?: (?:in|on|from) (?:the |your )?(?:field|FIELD|BATTLE|BASE))?$/i.test(s)) return { ja: 'このカード', f: 'me', n: 1, z: 'field' };
    if (/^(?:that character|the character|it|them|that card|those characters|those cards|the card|the chosen character)$/i.test(s)) return { ja: /those|them/.test(s) ? 'それらのカード' : /character/.test(s) ? 'そのキャラ' : 'そのカード', f: 'it', n: 1, z: 'field' };
    if (/^the character (?:attached by this card|(?:that )?this card is attached to|to which this card is attached)$/i.test(s)) return { ja: 'このカードを付けているキャラ', f: 'host', n: 1, z: 'field' };
    if (/^all (?:of )?the (?:attached|attaching) cards of (?:that|the) character(?: except this card)?$/i.test(s)) return { ja: `そのキャラに付いている${/except/.test(s) ? 'このカード以外の' : ''}カードすべて`, f: null, n: 9, z: 'field' };
    const T = [], jm = [], o = { n: 0, z: 'field', own: '' }; let m, all = false, up = false, bad = false, poss = '', zo = '', col = '', kind = '', plural = false;
    const eat = re => { m = re.exec(s); if (m) s = s.slice(m[0].length); return !!m; };
    if (eat(/^(?:all of |all the |all |each of |each |every )/i)) all = true; else if (eat(/^up to (\d+) (?:of )?/i)) { o.n = +m[1]; up = true; } else if (eat(/^(\d+|X) (?:or more )?(?:of )?/)) { o.n = m[1] === 'X' ? 0 : +m[1]; if (m[1] === 'X') { bad = true; kind = 'X'; } } else if (eat(/^another (?:of )?/i)) { o.n = 1; T.push('x'); jm.push('このカード以外の'); } else eat(/^(?:the|any|an|a|those|these) (?:of )?/i);
    if (eat(/^(?:your opponent's|the opponent's|opponent's) /i)) poss = 'o'; else if (eat(/^your /i)) poss = 'm'; else if (eat(/^either player's /i)) { poss = 'e'; bad = true; }
    for (let g = true; g; ) {
      g = false;
      if (eat(new RegExp(`^(${COL}(?:(?:, | or | and |, or )${COL})*) `, 'i'))) { const cs = m[1].toLowerCase().match(new RegExp(COL, 'g')); T.push('c' + cs.map(c => CW[c]).join('')); col = cs.map(c => COLN[CW[c]]).join('か') + 'の'; g = true; }
      if (eat(/^other /i)) { T.push('x'); jm.push('このカード以外の'); g = true; }
      if (eat(/^(?:face-?down|set) (?=cards?\b|characters?\b)/i)) { T.push('t'); kind = 'セットカード'; g = true; }
      if (eat(/^(?:attached|attaching) (?=cards?\b)/i)) { bad = true; kind = '付いているカード'; g = true; }
      if (eat(/^【([^】]+)】 (?=cards?\b|characters?\b)/)) { T.push('#' + nk(m[1])); jm.push(`特徴【${m[1]}】を持つ`); g = true; }
    }
    if (!eat(/^(characters?|cards?)\b ?/i)) return null;
    const w = m[1].toLowerCase(); plural = /s$/.test(w); if (/^card/.test(w)) { if (!T.includes('t')) T.push('A'); if (!kind) kind = 'カード'; } else kind = kind || 'キャラ';
    const lists = v => v.split(/(?:】 ?(?:or|\/|,) ?【|】, or 【| or |\/)/).map(x => x.replace(/[【】]/g, '').trim()).filter(Boolean);
    for (let g = true, k = 0; g && k < 10; k++) {
      g = true;
      if (eat(/^,? ?(?:except|other than) this card ?/i)) { T.push('x'); jm.unshift('このカード以外の'); }
      else if (eat(/^(?:with|and|and with|that have|that has|having) (?:the same name as this card) ?/i)) { T.push('sm'); jm.push('このカードと同じ名前の'); }
      else if (eat(/^(?:with|and|and with) (?:a )?different names? from this card ?/i)) { T.push('dn'); jm.push('このカードと名前がちがう'); }
      else if (eat(/^(?:with|and|and with) the (highest|lowest) (Lv|Power) ?/i)) { const h = /^h/i.test(m[1]), v = /^L/i.test(m[2]); if (h && !v) bad = true; else T.push(h ? 'hi' : v ? 'lo' : 'lp'); jm.push(`いちばん${v ? 'レベル' : 'パワー'}が${h ? '高い' : '低い'}`); }
      else if (eat(/^(?:with|and|and with) (?:no effects?|no effect texts?) ?/i)) { T.push('ne'); jm.push('効果を持たない'); }
      else if (eat(/^(?:with|and|and with|of|or) Lv(\d+|X) or (below|lower|less|above|higher|more) ?/i)) { const d = /below|lower|less/i.test(m[2]); T.push((d ? 'l' : 'g') + m[1]); jm.push(`Lv${m[1]}${d ? '以下' : '以上'}の`); }
      else if (eat(/^(?:with|and|and with|of) Lv(\d+|X)(?!\d) ?/i)) { T.push('e' + m[1]); jm.push(`Lv${m[1]}の`); }
      else if (eat(/^(?:with|and|and with|of) Power ?(\d+|X000|X) or (below|lower|less|above|higher|more) ?/i)) { const d = /below|lower|less/i.test(m[2]); T.push((d ? 'p' : 'q') + m[1]); jm.push(`パワー${m[1]}${d ? '以下' : '以上'}の`); }
      else if (eat(/^(?:with|and|and with|of) (?:R|Range|Attack Range) ?-?(\d+|X) or (below|lower|less|above|higher|more) ?/i)) { T.push((/below|lower|less/i.test(m[2]) ? 'rl' : 'rg') + m[1]); jm.push(`レンジ${m[1]}${/below|lower|less/i.test(m[2]) ? '以下' : '以上'}の`); }
      else if (eat(new RegExp(`^(?:with|and|and with) ((?:【[^】]+】(?:(?:,| or|, or|\\/) ?)?)+|${KN}) in (?:its|their|the) (?:features?|traits?) ?`, 'i'))) { const L = lists(m[1]); T.push('#' + L.map(nk).join('+')); jm.push(`特徴${L.map(x => `【${x}】`).join('か')}を持つ`); }
      else if (eat(new RegExp(`^(?:with|and|and with) ((?:【[^】]+】(?:(?:,| or|, or|\\/) ?)?)+|${KN}) in (?:its|their|the) names? ?`, 'i'))) { const L = lists(m[1]); T.push('=' + L.map(nk).join('+')); jm.push(`名前に【${L.join('】か【')}】を含む`); }
      else if (eat(new RegExp(`^(?:with|and|and with) (?:the ability )?【?(${KWR})】? ?`))) { T.push('ha' + KWJ[m[1]][1]); jm.push(`【${KWJ[m[1]][0]}】を持つ`); }
      else if (eat(/^(?:in|on|from|onto) (?:the )?(your opponent's |the opponent's |your |either player's )?(field|FIELD|BATTLE|BASE|HAND|RETREAT|VOID|TIMELINE|FRONT|WING|BACK|deck|DECK) ?/)) { const z = m[2].toLowerCase(); if (m[1] && /opponent/.test(m[1])) zo = 'o'; o.z = z; if (ZW[z]) T.push(ZW[z]); }
      else if (eat(/^(?:that is |which is |which are |that are )?(?:chosen|selected) by this effect ?/i)) { bad = true; jm.push('この効果で選んだ'); }
      else if (eat(/^(?:that (?:is|are|was|were) |which (?:is|are|was|were) )?(?:being )?(retreated|pruned|discarded|placed|moved|called|attached) by this effect ?/i)) { bad = true; jm.push({ retreated: 'この効果でリトリートした', pruned: 'この効果でヴォイドへ送った', discarded: 'この効果で捨てた', placed: 'この効果で置いた', moved: 'この効果で移した', called: 'この効果でコールした', attached: 'この効果で付けた' }[m[1].toLowerCase()]); }
      else if (eat(/^you retreat by calling this card ?/i)) { o.cost = true; jm.push('このカードをコールするためにリトリートした'); }
      else g = false;
    }
    if (s.trim()) return null;
    if (!poss && zo) poss = zo; if (poss === 'm' && zo === 'o') bad = true;
    if (plural && !o.n && !all) all = true;
    if (all) T.push('a'); else if (up) T.push('n' + o.n); else if (o.n > 1) T.push('n' + o.n);
    if (poss === 'o') T.unshift('o');
    const zj = o.z === 'field' ? '' : (zo === 'o' && poss === 'm' ? '相手の' : '') + ZJ[o.z.toUpperCase()] + 'の';
    o.base = J([{ o: '相手の', m: '自分の', e: 'どちらかのプレイヤーの' }[poss], zj, ...jm, col, kind === 'X' ? 'カード' : kind]); if (kind === 'X') o.base = o.base.replace(/X/, '');
    o.at = J([{ o: '相手の', m: '自分の' }[poss] ?? '自分の', zj.replace(/の$/, 'に'), ...jm, col, kind]); o.ja = o.base + (up ? `${o.n}枚まで` : o.n ? `${o.n}枚` : all && /^all|^each|^every/i.test(arguments[0].trim()) ? 'すべて' : ''); if (/^X /.test(arguments[0].trim())) o.ja = o.base + 'X枚';
    o.f = bad ? null : T.join('.'); o.poss = poss; o.all = all; return o;
  }
  /* 効果コードの1つの動き。対象の印がコードにできなければ null */
  const st = (a, np, n = '') => (np && np.f !== null ? `${a}${np.f ? `[${np.f}]` : ''}${n}` : null), noz = f => (f === null ? null : f.split('.').filter(t => !/^[bsFWK]$/.test(t)).join('.'));
  const stz = (a, np, n = '') => { const f = np ? noz(np.f) : null; return f === null ? null : `${a}${f ? `[${f}]` : ''}${n}`; };

  /* ---- いつ ---- */
  const EV = [
    [/^this card enters the field by calling$/i, () => ['このカードがコールされて場に出た時', '.call']], [/^this card (?:enters|is placed (?:in|into|on|onto)) (?:the )?(?:field|your field)$/i, () => ['このカードが場に出た時', '.enter']],
    [/^this card enters (?:your )?(BATTLE|BASE|HAND|RETREAT|VOID)(?: from (?:your )?(BATTLE|BASE|HAND|RETREAT|VOID|field|the field|DECK|deck))?$/, m => [`このカードが${m[2] ? ZJ[m[2].replace(/^the /, '').toUpperCase()] + 'から' : ''}${ZJ[m[1]]}に置かれた時`, m[1] === 'RETREAT' && (!m[2] || /field|BATTLE|BASE/.test(m[2])) ? '.ret' : m[1] === 'VOID' ? (m[2] === 'RETREAT' ? '.void' : m[2] ? null : '.vany') : null]],
    [/^this card takes BATTLE-BASE Move$/i, () => ['このカードがバトルとベースの間を移った時', '.mv']], [/^this card enters RETREAT by discarding of effect$/i, () => ['このカードが効果で捨てられてリトリートに置かれた時', '.dis']], [/^this card enters RETREAT from the field by calling$/i, () => ['このカードがコールされて場に出たあと、場からリトリートに置かれた時', '.rcall']],
    [/^this card enters RETREAT from (?:BATTLE|the field) by losing the fight$|^this card loses the fight$/i, () => ['このカードがバトルに負けた時', '.lose']],
    [/^this card wins the fight( by attacking)?$/i, m => [`このカードが${m[1] ? '攻撃して' : ''}バトルに勝った時`, m[1] ? '.awin' : '.win']], [/^this card attacks$/i, () => ['このカードが攻撃する時', '.atk']], [/^this card is attacked$/i, () => ['このカードが攻撃された時', '.atkd']],
    [/^this card (?:successfully attacks|attacks) (?:the |your opponent's )?weakness(?: successfully)?$/i, () => ['このカードがウィークネスへの攻撃に成功した時', '.hit']],
    [/^this card is in Both Lose$/i, () => ['このカードが相打ちになった時', null]],
    [/^(.+?) (?:is|are) in Both Lose$/i, m => { const n = NP(m[1]); return n && [`${n.base}が相打ちになった時`, ev('oboth', n)]; }],
    [/^(.+?) enters? RETREAT from (?:BATTLE|the field) by losing the fight$/i, m => { const n = NP(m[1]); return n && [`${n.base}がバトルに負けてリトリートに置かれた時`, ev('olose', n)]; }],
    [/^(.+?) enters? the field( by calling)?$/i, m => { const n = NP(m[1]); return n && [`${n.base || n.ja}が${m[2] ? 'コールされて' : ''}場に出た時`, ev(m[2] ? 'ocall' : 'oenter', n)]; }],
    [/^(.+?) (?:successfully attacks?|attacks?) (?:the |your opponent's )?weakness(?: successfully)?$/i, m => { const n = NP(m[1]); return n && [`${n.base}がウィークネスへの攻撃に成功した時`, ev('ohit', n)]; }],
    [/^(.+?) attacks?$/i, m => { const n = NP(m[1]); return n && [`${n.base || n.ja}が攻撃する時`, ev('oatk', n)]; }], [/^(.+?) wins? the fight( by attacking)?$/i, m => { const n = NP(m[1]); return n && [`${n.base || n.ja}が${m[2] ? '攻撃して' : ''}バトルに勝った時`, ev(m[2] ? 'oawin' : 'owin', n)]; }],
    [/^(.+?) (?:is|are) (retreated|pruned|discarded|moved)(?: by (?:the |an )?effects?(?: of (.+))?)?$/i, m => { const n = NP(m[1]), b = m[3] && (/^your opponent$/i.test(m[3]) ? { ja: '相手' } : /^you$/i.test(m[3]) ? { ja: '自分' } : NP(m[3])); return n && (!m[3] || b) && [`${n.base}が${b ? b.ja + 'の' : ''}${/effect/i.test(m[0]) ? '効果で' : ''}${{ retreated: 'リトリートした', pruned: 'ヴォイドへ送られた', discarded: '捨てられた', moved: '移された' }[m[2].toLowerCase()]}時`, null]; }],
    [/^the Power of (.+?) is (decreased|increased) by the effects? of your opponent$/i, m => { const n = NP(m[1]); return n && [`${n.base || n.ja}のパワーが相手の効果で${/^d/i.test(m[2]) ? '下がった' : '上がった'}時`, null]; }],
    [/^the Power of (.+?) (?:is )?(decreased|decreases|increased|increases)$/i, m => { const n = NP(m[1]), d = /^d/i.test(m[2]); return n && [`${n.base || n.ja}のパワーが${d ? '下がった' : '上がった'}時`, n.f === 'me' ? (d ? null : '.up') : d ? ev('odn', n) : null]; }], [/^(.+?) takes? BATTLE-BASE Move$/i, m => { const n = NP(m[1]); return n && [`${n.base || n.ja}がバトルとベースの間を移った時`, ev('omv', n)]; }], [/^your weakness is attacked$/i, () => ['自分のウィークネスが攻撃された時', '.wk']], [/^(your .+?) is attacked$/i, m => { const n = NP(m[1]); return n && [`${n.base || n.ja}が攻撃された時`, ev('oatkd', n)]; }], [/^the turn ends$/i, () => ['ターンが終わる時', '.tend']],
    [/^you attach this card to (.+)$/i, m => { const n = NP(m[1]); return n && [`このカードを${n.ja}に付けた時`, n.f === null || n.poss === 'o' ? null : `.att[${n.f.split('.').filter(t => t !== 'a').join('.')}]`.replace('[]', '')]; }], [/^you attach (.+?) to (.+)$/i, m => { const a = NP(m[1]), b = NP(m[2]); return a && b && [`${a.ja}を${b.ja}に付けた時`, null]; }],
    [/^your turn (starts|begins|ends)$/i, m => ['自分のターンが' + (/^e/i.test(m[1]) ? '終わる時' : '始まった時'), /^e/i.test(m[1]) ? '.end' : '.start']], [/^your opponent's turn (starts|begins|ends)$/i, m => ['相手のターンが' + (/^e/i.test(m[1]) ? '終わる時' : '始まった時'), /^e/i.test(m[1]) ? null : '.pstart']], [/^(?:your|the) (START|DRAW|ACTION|BATTLE|COUNTER|END) PHASE (?:starts|begins)$/i, m => [`${PHJ[m[1].toUpperCase()]}フェイズが始まった時`, { START: '.start', END: '.end' }[m[1].toUpperCase()] || null]],
    [/^you discard (.+)$/i, m => { const n = NP(m[1]); return n && [`${n.ja}を捨てた時`, null]; }], [/^you draw (?:a card|cards)$/i, () => ['カードを引いた時', null]], [/^you (retreat|prune) (.+)$/i, m => { const n = NP(m[2]); return n && [`${n.ja}を${/^r/i.test(m[1]) ? 'リトリートした' : 'ヴォイドへ送った'}時`, null]; }],
  ];
  const PHJ = { START: 'スタート', DRAW: 'ドロー', ACTION: 'アクション', BATTLE: 'バトル', COUNTER: 'カウンター', END: 'エンド' };
  const ev = (k, n) => (n.f === null ? null : `.${n.poss === 'o' ? 'p' + k.slice(1) : k}[${n.f.split('.').filter(t => t !== 'o' && t !== 'a').join('.')}]`);
  /* ---- もし ---- [日本語（〜なら の前まで）, 条件コード] */
  const CMP = { 'or more': '以上', 'or less': '以下', 'or lower': '以下', 'or fewer': '以下', 'or below': '以下', 'or higher': '以上', 'or above': '以上' };
  const CO = [
    [/^the number of (.+?) is (\d+)( or (?:more|less|lower|fewer|below|higher|above))?$/i, m => { const up = /more|higher|above/.test(m[3] || ''), k = m[3] ? CMP[m[3].trim()] : ''; if (/^Rush Points?(?: cards?)? in your TIMELINE$/i.test(m[1])) return [`自分のタイムラインのラッシュポイントが${m[2]}枚${k}`, m[3] ? (up ? 'tl' : '!tl') + (up ? m[2] : +m[2] + 1) : null]; if (/^Rush Points?(?: cards?)? in your opponent's TIMELINE$/i.test(m[1])) return [`相手のタイムラインのラッシュポイントが${m[2]}枚${k}`, m[3] ? (up ? 'otl' : '!otl') + (up ? m[2] : +m[2] + 1) : null]; const n = NP(m[1]); if (!n) return null; const N = up ? +m[2] : +m[2] + 1, no = up ? '' : '!', f = noz(n.f)?.split('.').filter(t => !['a', 'o', 'A'].includes(t)).join('.'); let c = null; if (m[3] && n.f !== null) c = n.z === 'hand' ? (f ? null : `${no}${n.poss === 'o' ? 'ohand' : 'nhand'}${N}`) : n.z === 'retreat' ? `${no}inre${f ? `[${f}]` : ''}${N}` : ['field', 'battle', 'base'].includes(n.z) ? `${no}${n.poss === 'o' ? 'opp' : 'own'}${n.f ? `[${n.f.split('.').filter(t => t !== 'o' && t !== 'a').join('.')}]` : ''}${N}` : null; return [`${n.base}が${m[2]}枚${k}`, c]; }],
    [/^the number of (.+?) is (odd|even)$/i, m => { const n = NP(m[1]); return n && [`${n.base}の枚数が${/^o/i.test(m[2]) ? '奇数' : '偶数'}`, n.z === 'hand' && n.poss !== 'o' ? (/^o/i.test(m[2]) ? 'odd' : '!odd') : null]; }],
    [/^the number of (.+?) is (less|more|fewer|greater) than your opponent's$/i, m => { const n = NP(m[1]), less = /less|fewer/i.test(m[2]); return n && [`${n.base}が相手より${less ? '少ない' : '多い'}`, n.f !== null && ['battle', 'base', 'field'].includes(n.z) ? `${less ? 'less' : 'moreo'}[${n.f.split('.').filter(t => t !== 'a').join('.')}]` : null]; }],
    [/^you have only (.+?)$/i, m => { const n = NP(m[1]); return n && [`${String(n.base ?? n.ja).replace(/^自分の/, '')}だけが${n.z === 'field' ? '自分のフィールドに' : ''}いる`, n.f !== null ? `only[${n.f.split('.').filter(t => t !== 'a').join('.')}]` : null]; }],
    [/^you (?:do not|don't) have (?:any )?(.+)$/i, m => { const n = NP(m[1]); return n && [`${n.at || n.ja}がいない`, ow(n, '!own')]; }], [/^your opponent (?:does not|doesn't) have (?:any )?(.+)$/i, m => { const n = NP(m[1]); return n && [`${opAt(n)}がいない`, ow(n, '!opp')]; }],
    [/^you have (.+)$/i, m => { const n = NP(m[1]); return n && [`${n.at || n.ja}${n.n > 1 ? `が${n.n}枚以上いる` : 'がいる'}`, ow(n, 'own')]; }], [/^your opponent has (.+)$/i, m => { const n = NP(m[1]); return n && [`${opAt(n)}${n.n > 1 ? `が${n.n}枚以上いる` : 'がいる'}`, ow(n, 'opp')]; }],
    [/^this card is in (?:the )?(BATTLE|BASE|field|FRONT|WING|BACK)$/i, m => [`このカードが${ZJ[m[1].toUpperCase()]}にいる`, /battle/i.test(m[1]) ? 'atb' : /base/i.test(m[1]) ? '!atb' : /front/i.test(m[1]) ? 'onf' : null]], [/^you have any Weaknesses$/i, () => ['自分にウィークネスがある', 'weak']], [/^your opponent has any Weaknesses$/i, () => ['相手にウィークネスがある', 'oweak']], [/^its target is (.+)$/i, m => { const n = NP(m[1]); return n && [`その攻撃の対象が${n.base}`, n.f === null ? null : `tgt[${n.f.split('.').filter(t => t !== 'o').join('.')}]`.replace('[]', '')]; }], [/^the number of your cards in HAND is less than your opponent's$/i, () => ['自分の手札が相手より少ない', 'hless']], [/^it is your turn$/i, () => ['自分のターン', 'myturn']], [/^it is your opponent's turn$/i, () => ['相手のターン', '!myturn']],
    [/^this card's owner is (your opponent|you)$/i, m => [`このカードの持ち主が${/opp/i.test(m[1]) ? '相手' : '自分'}`, /opp/i.test(m[1]) ? '!mine' : 'mine']],
    [new RegExp(`^(.+?) (?:is|are) (${COL})$`, 'i'), m => { const n = NP(m[1]); return n && [`${n.base || n.ja}が${COLN[CW[m[2].toLowerCase()]]}`, null]; }],
    [/^the Power of (.+?) is (\d+) or (more|higher|above|less|lower|below)$/i, m => { const n = NP(m[1]); return n && [`${n.base || n.ja}のパワーが${m[2]}${CMP['or ' + m[3].toLowerCase()]}`, n.f === 'me' ? (/more|higher|above/i.test(m[3]) ? 'pw' + m[2] : '!pw' + (+m[2] + 1)) : null]; }],
    [/^(.+?) (?:is|are) in (?:the )?(field|BATTLE|BASE)$/i, m => { const n = NP(m[1]); return n && [`${n.base || n.ja}が${ZJ[m[2].toUpperCase()]}にいる`, null]; }], [/^(?:this card|it) is attached to (.+)$/i, m => { const n = NP(m[1]); return n && [`このカードが${n.ja}に付いている`, null]; }],
  ];
  const opAt = n => '相手の' + (n.at || n.ja).replace(/^(自分|相手)の/, ''), ow = (n, a) => (n.f === null || !['field', 'battle', 'base'].includes(n.z) ? null : `${a}[${n.f.split('.').filter(t => t !== 'a' && t !== 'o' && !/^n\d+$/.test(t)).join('.')}]${n.n || 1}`);

  /* ---- どうする ---- [日本語（言い切り）, 効果コード] */
  const num = v => (v === 'X' ? 'X' : v), dst = z => ({ BATTLE: 'b', BASE: 's' })[z.toUpperCase()] || '';
  const AC = [
    [/^draws? (\d+|X|a) cards?$/i, m => [`カードを${m[1] === 'a' ? 1 : m[1]}枚引く`, `draw${m[1] === 'a' ? 1 : m[1]}`]],
    [/^discards? this card(?: (?:in|from) (?:your )?HAND)?$/i, () => ['このカードを手札から捨てる', 'selfdisc']],
    [/^(discards?|prunes?) (?:the )?(top|bottom) (?:(\d+|X) )?cards?(?: of|(?= in)) (your opponent's |your |in your )?deck$/i, m => { const o = /opp/i.test(m[4] || ''), p = /^p/i.test(m[1]), b = /^b/i.test(m[2]), n = m[3] || 1; return [`${o ? '相手' : '自分'}のデッキの${b ? '下' : '上'}から${n}枚を${p ? 'ヴォイドへ送る' : '捨てる'}`, `${o ? 'o' : ''}mill[${J([p && 'V', b && 'D'].filter(Boolean), '.')}]${n}`.replace('[]', '')]; }],
    [/^discards? (?:your )?(\d+|X|all) (?:of (?:your |their |the )?)?cards?(?: (?:in|from) (?:your |their )?HAND)?$/i, m => [m[1] === 'all' ? '手札をすべて捨てる' : `手札を${m[1]}枚捨てる`, m[1] === 'all' ? 'disc99' : `disc${m[1]}`]], [/^discards? (.+)$/i, m => { const n = NP(m[1]); if (!n) return null; const f = noz(n.f); return [`${n.ja}を捨てる`, n.z === 'hand' && n.poss !== 'o' && f !== null ? `disc[${f.split('.').filter(t => t !== 'A').join('.')}]1`.replace('[]', '') : null]; }],
    [/^(retreats?|prunes?) (.+)$/i, m => { const n = NP(m[2]), p = /^p/i.test(m[1]); if (!n) return null; const f = n.f === null ? null : noz(n.f), a = ['field', 'battle', 'base'].includes(n.z) ? st(p ? 'prune' : 'ret', n) : f === null ? null : n.z === 'hand' && p && n.poss !== 'o' ? `disc[${J(['V', f.split('.').filter(t => t !== 'A').join('.')].filter(Boolean), '.')}]1` : n.z === 'retreat' && p ? `pgr${f ? `[${f}]` : ''}` : null; return [`${n.ja}を${p ? 'ヴォイドへ送る' : 'リトリートする'}`, a]; }],
    [/^moves? (.+?) (?:from (BATTLE|BASE|the field) )?(?:to|into) (your opponent's |your |their )?(BATTLE|BASE)$/i, m => { const n = NP(m[1]); if (!n) return null; const steal = (n.poss === 'o') !== /opp/i.test(m[3] || (n.poss === 'o' ? 'opp' : '')); let f = n.f; if (f !== null && m[2] && dst(m[2]) && n.z === 'field' && f !== 'me' && f !== 'it') f = J([f, dst(m[2])].filter(Boolean), '.'); return [`${n.z === 'field' && m[2] && n.f !== 'me' ? n.ja.replace(/^(相手の|自分の)?/, `$1${ZJ[m[2].replace(/^the /, '').toUpperCase()]}の`) : n.ja}を${steal ? (/opp/i.test(m[3] || '') ? '相手の' : '自分の') : ''}${ZJ[m[4].toUpperCase()]}へ移す`, f === null || steal ? (n.f === 'me' && /opp/i.test(m[3] || '') ? `give${dst(m[4])}` : null) : `mv${dst(m[4])}${f ? `[${f}]` : ''}`]; }],
    [/^(?:this card )?takes? (?:a )?BATTLE-BASE Move(?: once)?$/i, () => ['このカードをバトルとベースの間で1回移す', 'mvself']],
    [/^places? (?:the )?top (?:(\d+) )?cards? of your deck face ?-?down (?:into|in|onto|on) your BASE$/i, m => [`自分のデッキの上から${m[1] || 1}枚を、裏向きでベースに置く`, `setdeck${m[1] || 1}`]],
    [/^places? this card (?:in )?(?:from (?:your )?(HAND|RETREAT|VOID) )?(?:into|in|onto|on|to) (?:your |the )?(BATTLE|BASE|field)( face ?-?down)?$/i, m => [`このカードを${m[1] ? ZJ[m[1].toUpperCase()] + 'から' : ''}${m[3] ? '裏向きで' : ''}${ZJ[m[2].toUpperCase()]}に置く`, m[3] ? null : `selfin${dst(m[2]) ? `[${dst(m[2])}]` : ''}`]], [/^places? this card (?:in )?(?:from (?:your )?(HAND|RETREAT|VOID) )?(?:into|in|onto|on|to) your opponent's (BATTLE|BASE)$/i, m => [`このカードを${m[1] ? ZJ[m[1].toUpperCase()] + 'から' : ''}相手の${ZJ[m[2].toUpperCase()]}に置く`, null]],
    [/^places? (.+?) face ?-?down (?:into|in|onto|on) your BASE$/i, m => { const n = NP(m[1]); return n && [`${n.ja}を裏向きでベースに置く`, n.f === 'me' || n.f === 'it' ? `setme[${n.f}]` : n.z === 'hand' && n.f !== null ? stz('sethand', n) : null]; }],
    [/^(?:places?|calls?|adds?|returns?|puts?) (.+?) (?:into|in|onto|on|to) (?:your |the |their |its owner's |the owner's )?(BATTLE|BASE|field|HAND|RETREAT|VOID)$/i, m => { const n = NP(m[1]), z = m[2].toUpperCase(); if (!n) return null; let c = null; const f = noz(n.f); if (f !== null && n.poss !== 'o') { const g = J([f, dst(z)].filter(Boolean), '.'), a = { hand: 'sum', retreat: 'sumre', void: 'sumvo' }[n.z]; if (['BATTLE', 'BASE', 'FIELD'].includes(z) && a) c = `${a}${g ? `[${g}]` : ''}`; if (z === 'HAND' && n.z === 'retreat') c = `rec${f ? `[${f}]` : ''}`; if (z === 'HAND' && n.z === 'void') c = `recvo${f ? `[${f}]` : ''}`; } if (z === 'HAND' && n.f !== null && ['field', 'battle', 'base'].includes(n.z)) c = st('hand', n); return [`${n.ja}を${z === 'HAND' ? (['field', 'battle', 'base'].includes(n.z) ? '手札に戻す' : '手札に加える') : ZJ[z] + 'に置く'}`, c]; }],
    [/^attach(?:es)? (.+?)(?: from (HAND|the field|field|RETREAT|VOID|BASE|BATTLE))? to (.+)$/i, m => { const a = NP(m[1]), b = NP(m[3]); return a && b && [`${a.ja}を${m[2] ? ZJ[m[2].replace(/^the /, '').toUpperCase()] + 'から、' : ''}${b.ja}に付ける`, a.f === 'me' && b.f !== null ? st('attach', b) : b.f === 'me' && a.f !== null && a.poss !== 'o' ? stz({ RETREAT: 'attre', HAND: 'atthd' }[(m[2] || a.z || '').toUpperCase()] || '-', a)?.replace(/^-.*/, '') || null : null]; }],
    [/^swaps? (.+?) (?:and|with) (.+)$/i, m => { const a = NP(m[1]), b = NP(m[2]); return a && b && [`${a.ja}と${b.ja}を入れ替える`, null]; }],
    [/^(.+?) gets? (.+)$/i, m => { const n = NP(m[1]), g = GET(m[2]); if (!n || !g) return null; return [`${n.ja}${g.ja}`, n.f === null || !g.fx ? null : g.fx.map(([a, v]) => st(a, n, v)).join(',')]; }],
    [/^(.+?) (?:can ?not|can't) (attack|be attacked|be affected by the effects? of (.+)|take BATTLE-BASE Move|be retreated|be pruned)$/i, m => { const n = NP(m[1]); if (!n) return null; const k = m[2].toLowerCase(), b = m[3] && (/^your opponent$/i.test(m[3]) ? { ja: '相手' } : NP(m[3])); if (m[3] && !b) return null; return [`${n.ja}は${k === 'attack' ? '攻撃できない' : k === 'be attacked' ? '攻撃されない' : m[3] ? `${b.base || b.ja}の効果を受けない` : /move/.test(k) ? 'バトルとベースの間を移れない' : /ret/.test(k) ? 'リトリートされない' : 'ヴォイドへ送られない'}`, k === 'attack' ? st('noatk', n) : null]; }],
    [/^places? (?:the )?(?:top (?:(\d+) )?cards? of your rush deck|(\d+) Rush Points?(?: cards?)?)(?: (?:face ?-?up )?(?:into|in|onto|on) your TIMELINE)?$/i, m => [`ラッシュデッキの上から${m[1] || m[2] || 1}枚をタイムラインに置く`, `point${m[1] || m[2] || 1}`]],
    [/^(?:look at|check|view|reveal) (?:the )?top (?:(\d+|X) )?cards? of your deck$/i, m => [`自分のデッキの上から${m[1] || 1}枚を見る`, null]], [/^covers? (.+)$/i, m => { const n = NP(m[1]); return n && [`${n.ja}を裏向きにする`, st('cover', n)]; }], [/^flips? (.+)$/i, m => { const n = NP(m[1]); return n && [`${n.ja}を表向きにする`, st('flip', n)]; }], [/^moves? (.+?) (?:from (HAND|RETREAT|VOID|BATTLE|BASE|the field) )?back to the (top|bottom) of your deck$/i, m => { const n = NP(m[1]); return n && [`${n.ja}を${m[2] ? ZJ[m[2].replace(/^the /, '').toUpperCase()] + 'から' : ''}デッキの${/^t/i.test(m[3]) ? '上' : '下'}に戻す`, (t => { const w = (m[2] || n.z || '').toLowerCase().replace(/^the /, ''), a = { retreat: t ? 'topre' : 'botre', void: t ? 'topvo' : 'botvo' }[w]; return n.f === 'me' ? (t ? 'tself' : 'bself') : n.poss !== 'o' && a ? stz(a, n) : !t && ['field', 'battle', 'base'].includes(n.z) && n.f !== 'it' ? st('bot', n) : null; })(/^t/i.test(m[3]))]; }], [/^(.+?) takes? BATTLE-BASE Move(?: once)?$/i, m => { const n = NP(m[1]); return n && [`${n.ja}をバトルとベースの間で1回移す`, n.f === 'me' ? 'mvself' : st('mvx', n)]; }],
    [/^shuffles? your deck$/i, () => ['デッキをシャッフルする', 'shuffle']], [/^reveals? (.+)$/i, m => { const n = NP(m[1]); return n && [`${n.ja}を公開する`, n.f === 'me' ? 'revme' : n.f !== null && n.poss !== 'o' && n.z === 'hand' ? stz('revh', { ...n, f: n.f.split('.').filter(t => t !== 'A').join('.') }) : null]; }], [/^chooses? (.+)$/i, m => { const n = NP(m[1]); return n && [`${n.ja}を選ぶ`, null]; }],
    [/^changes? (?:the )?(?:attack )?target to this card$/i, () => ['攻撃の対象をこのカードに変える', null]], [/^this effect cannot be lost$/i, () => ['この効果は失われない', '-']],
  ];
  function GET(s) { // Power+1000 and R+1 など
    const ja = [], fx = []; let ok = true;
    for (const p of s.split(/(?:, and |, | and )(?=Power|Lv|R[+-]|【|the |a |an |[A-Z]{3})/)) {
      let m; if ((m = /^(Power|Lv|R)([+-])(\d+|X000|X00|X)$/.exec(p))) { ja.push(`${{ Power: 'パワー', Lv: 'レベル', R: 'レンジ' }[m[1]]}を${m[2]}${m[3]}`); fx.push([{ Power: 'pow', Lv: 'lv', R: 'rng' }[m[1]], (m[2] === '-' ? '-' : '') + m[3]]); }
      else if ((m = /^the second chance to attack( characters? only)?$/i.exec(p))) { ja.push(m[1] ? '「2回目の攻撃（キャラだけ）」' : '「2回目の攻撃」'); fx.push(['again', m[1] ? 1 : 2]); }
      else if ((m = new RegExp(`^(?:the ability )?【?(${KWR})】?$`).exec(p))) { ja.push(`【${KWJ[m[1]][0]}】`); fx.push(['kw' + KWJ[m[1]][1], '']); } else return null;
    }
    const kw = ja.some(x => /^[【「]/.test(x)); return { ja: kw ? `は${ja.join('と')}を得る` : `の${ja.join('、')}する`, fx: ok ? fx : null };
  }
  const tryT = (tb, s) => { for (const [re, g] of tb) { const m = re.exec(s); if (m) try { const v = g(m); if (v) return v; } catch (e) { /* 知らない言い回し：次の行へ。1枚のせいで取り込み全体を止めない */ } } return null; };

  /* 1つの動き（「and」でつながっていれば分ける）→ { ja, fx:[…] | null } */
  function act(s) {
    s = low(s.trim().replace(/[.;]$/, '')); let turn = '', may = false, opp = false, m, tail = '';
    if ((m = /^(?:then,? )/i.exec(s))) s = s.slice(m[0].length);
    if ((m = /,? which (?:is|are) chosen by your opponent$/i.exec(s))) { tail = '（相手が選ぶ）'; s = s.slice(0, m.index); }
    if ((m = /,? (?:until the end of )?this turn$/i.exec(s))) { turn = 'このターン中、'; s = s.slice(0, m.index); } if ((m = /^(?:during )?this turn, /i.exec(s))) { turn = 'このターン中、'; s = s.slice(m[0].length); }
    if ((m = /^you may also |^you may |^may /i.exec(s))) { may = true; s = s.slice(m[0].length); } else if ((m = /^your opponent may /i.exec(s))) { may = opp = true; s = s.slice(m[0].length); } else if ((m = /^you /i.exec(s))) s = s.slice(m[0].length); else if ((m = /^your opponent (?=(?:draws|discards|retreats|prunes|chooses|reveals|places|moves) )/i.exec(s))) { opp = true; s = s.slice(m[0].length); }
    const fin = (ja, fx) => { if (may) ja = te(ja) + 'もよい'; let c = fx && fx.filter(x => x !== '-'); if (c) { if (tail) c = c.length === 1 && /^(ret|prune)\[/.test(c[0]) ? [c[0].replace('[', '[w.')] : null; if (c && opp) c = c.length === 1 && !may && /^disc(\[|\d)/.test(c[0]) ? ['o' + c[0]] : null; if (c && may && c.length) c = [c[0] + '?', ...c.slice(1).map(x => '/' + x)]; } return { ja: (opp ? '相手は' : '') + (turn && !ja.startsWith('このターン') ? turn : '') + ja + tail, fx: c }; };
    const one = tryT(AC, s); if (one) return fin(one[0], one[1] === null ? null : one[1].split(/,(?![^\[]*\])/));
    for (let i = s.indexOf(' and '); i > 0; i = s.indexOf(' and ', i + 1)) { const a = tryT(AC, s.slice(0, i).replace(/,$/, '')), b = a && act(s.slice(i + 5)); if (a && b) return fin(ren(a[0]) + b.ja, a[1] === null || !b.fx ? null : [a[1], ...b.fx]); }
    for (let i = s.indexOf(', '); i > 0; i = s.indexOf(', ', i + 1)) { const a = tryT(AC, s.slice(0, i)), b = a && act(s.slice(i + 2)); if (a && b) return fin(ren(a[0]) + b.ja, a[1] === null || !b.fx ? null : [a[1], ...b.fx]); }
    return null;
  }
  /* 「, 」の区切りで、条件と動きに分ける（条件の中に「,」があってもよい） */
  function cut(s, f) { for (let i = s.indexOf(', '); i > 0; i = s.indexOf(', ', i + 1)) { const a = f(s.slice(0, i)); if (a) return [a, s.slice(i + 2)]; } return null; }
  const conds = s => { const L = s.split(/ and (?=(?:you|your opponent|the number|this card|the cards?|it is|the Power)\b)/i).map(x => tryT(CO, x.trim())); return L.every(Boolean) ? L : null; };
  const nara = L => L.map(c => c[0]).join('、かつ') + (/(いる|いない|少ない|多い)$/.test(L[L.length - 1][0]) ? '場合、' : 'なら、');
  function xdef(s) {
    let m = /^X is (.+)$/i.exec(s.replace(/\.$/, '')); if (!m) return null; const v = m[1]; let k;
    if ((k = /^the number of (.+)$/i.exec(v))) { const n = NP(k[1]); if (!n) return null; const f = n.f && n.f.split('.').filter(t => t !== 'a').join('.'); return [`Xは、${n.base}の枚数。`, n.cost ? 'cost' : n.f === null ? null : n.z === 'hand' && n.poss !== 'o' ? 'hand' : n.z === 'retreat' && n.poss !== 'o' ? 'grave' : ['field', 'battle', 'base'].includes(n.z) ? `n[${f}]` : null]; }
    if ((k = /^the (Power|Lv|Level|R|Range)(?: value)? of (.+)$/i.exec(v))) { const w = /^P/i.test(k[1]) ? 'パワー' : /^L/i.test(k[1]) ? 'レベル' : 'レンジ', p = /^(.+?) (retreated|pruned|discarded) by this effect$/i.exec(k[2]), n = p ? null : NP(k[2]); if (!p && !n) return null; return [`Xは、${p ? `この効果で${{ r: 'リトリートした', p: 'ヴォイドへ送った', d: '捨てた' }[p[2][0].toLowerCase()]}キャラ` : n.base || n.ja}の${w}。`, p ? (w === 'レベル' ? 'itl' : null) : n.f === 'me' && w === 'パワー' ? 'pow' : null]; }
    return null;
  }

  /* 1つの効果の本文 → { ja, miss, code | null } */
  function body(b, ty, zones) {
    const out = [], miss = []; let when = '', cs = [], steps = [], X = '', ok = true, head = true;
    const S = b.split(/\. +(?=[A-Z])|\.$/).map(x => x.trim()).filter(Boolean);
    const push = (a, link, extra = []) => { if (!a.fx) return void (ok = false); a.fx.forEach((f, i) => steps.push((steps.length || i ? (f[0] === '/' ? '' : i === 0 && link ? '/' : ',') : '') + (i === 0 && extra.length ? extra.map(c => c + '/').join('') : '') + f)); };
    for (const s0 of S) {
      let s = s0, pre = '', link = false, c = [], m; const xd = xdef(s); if (xd) { out.push(xd[0]); if (xd[1]) X = xd[1]; else ok = false; head = false; continue; }
      const fail = () => { miss.push(s0 + '.'); out.push(s0 + '. '); ok = false; };
      if (head && (m = /^(?:When|Whenever) /i.exec(s))) { const r = cut(s.slice(m[0].length), x => tryT(EV, x)); if (!r) { fail(); head = false; continue; } pre += r[0][0] + '、'; if (r[0][1] === null) ok = false; else when = r[0][1]; s = r[1]; }
      if ((m = /^If you do( and |, )/i.exec(s))) { link = true; s = s.slice(m[0].length); if (/and/i.test(m[1])) { const r = cut(s, conds); if (!r) { fail(); continue; } pre += 'そうした場合、' + nara(r[0]); c.push(...r[0].map(x => x[1])); s = r[1]; } else pre += 'そうした場合、'; }
      if ((m = /^if /i.exec(s))) { const r = cut(s.slice(3), conds); if (!r) { fail(); continue; } pre += nara(r[0]); c.push(...r[0].map(x => x[1])); s = r[1]; }
      const ow = /^(.+?),? otherwise,? (.+)$/i.exec(s);
      if (ow) { const a = act(ow[1]), d = act(ow[2]); if (!a || !d) { fail(); continue; } out.push(`${pre}${a.ja}。そうでなければ、${d.ja}。`); ok = ok && c.length === 1 && !!c[0] && !!a.fx && !!d.fx && !steps.length ? [c[0], a.fx, d.fx] : false; head = false; continue; }
      const a = act(s); if (!a) { fail(); head = false; continue; }
      out.push(pre + a.ja + '。'); if (c.some(x => x === null)) ok = false; if (head) { cs = c; push(a, false); } else push(a, link, c); head = false;
    }
    let code = null; const z = zones.filter(x => !/ PER TURN$/.test(x)).map(x => x.toLowerCase());
    if (ok && ty && z.length === 1 && ['field', 'battle', 'base', 'hand', 'retreat', 'void', 'front', 'wing', 'back'].includes(z[0])) {
      const H = `${TYC[ty]}@${z[0]}${zones.includes('ONCE PER TURN') ? '!' : zones.includes('TWICE PER TURN') ? '!!' : ''}${when}${X ? `{${X}}` : ''}:`;
      if (Array.isArray(ok)) { const inv = ok[0][0] === '!' ? ok[0].slice(1) : '!' + ok[0]; code = `${H}${ok[0]}>${ok[1].join(',')};${H}${inv}>${ok[2].join(',')}`; } else if (steps.length) code = `${H}${cs.length ? cs.join('&') + '>' : ''}${steps.join('')}`;
      if (code && ty === 'AUTO') { if (when) code = null; else code = code.replace(/\b(pow|rng|lv|noatk|kw[A-Z]+)(?=[\[\d-]|X|$|[,;])/g, 's$1'); } if (code && (ty === 'TRIG') !== !!when) code = null;
      if (code && /X/.test(code.replace(/\{[^}]*\}/, '').replace(/kw[A-Z]+/g, '')) && !X) code = null;
    }
    return { ja: out.join(''), miss, code };
  }
  const HEAD = /^(COUNTER·ACTI|TRIG|AUTO|ACTI) ?【([^】]*)】 ?:? ?/, REM = /^ ?\((?:[^()]|\([^()]*\))*\)[.,]?/, KW0 = new RegExp(`^【?(${KWR})】?(?![A-Za-z])`);
  const NEXT = new RegExp(`(?:COUNTER·ACTI|(?<![·A-Z])(?:TRIG|AUTO|ACTI)) ?【|(?<=^|[.)] ?)(?:${KWR}) ?(?:\\(|$|(?=(?:TRIG|AUTO|ACTI|COUNTER)))`);
  const cache = new Map();
  const read = text => {
    const key = String(text || ''); if (cache.has(key)) return cache.get(key);
    let s = norm(key); const L = [], miss = [], fx = [], fxmiss = [];
    for (let k = 0; s && k < 20; k++) {
      s = s.replace(/^[\s.;、]+/, ''); let m; if (!s) break;
      if ((m = KW0.exec(s))) { // 能力。後ろの（ ）の説明は、こちらの説明に置きかえる
        const K = KWJ[m[1]]; s = s.slice(m[0].length); if ((m = REM.exec(s))) s = s.slice(m[0].length); else if (/^ ?\(/.test(s)) { const e = /^ ?\((?:COUNTER·ACTI|TRIG|AUTO|ACTI)? ?(?:【[^】]*】)? ?:?/.exec(s); let t = s.slice(e[0].length), i = t.search(NEXT); s = i < 0 ? '' : t.slice(i); }
        L.push(`【${K[0]}】（${K[2]}）`); fx.push(K[1]); continue;
      }
      let ty = '', zs = [], raw = ''; if ((m = HEAD.exec(s))) { ty = m[1]; zs = m[2].split('/').map(x => x.trim().toUpperCase()).filter(Boolean); s = s.slice(m[0].length); }
      const i = s.search(NEXT), b = (i < 0 ? s : i ? s.slice(0, i) : s).trim(); s = i > 0 ? s.slice(i) : '';
      if (!b) continue; const r = body(b, ty, zs), zj = zs.map(z => ZJ[z] || (miss.push('【' + z + '】'), z)).join('・');
      L.push((ty ? `${TYJ[ty]}【${zj}】：` : '') + r.ja); miss.push(...r.miss); if (r.code) fx.push(r.code); else fxmiss.push((ty ? `${TYJ[ty]}：` : '') + r.ja);
    }
    const r = { ja: L.join('\n'), miss, fx: fx.join(';'), fxmiss }; cache.set(key, r); return r;
  };
  return text => { try { return read(text); } catch (e) { const t = String(text || ''); return { ja: t, miss: [t], fx: '', fxmiss: [t] }; } };
})();
if (typeof module !== 'undefined') module.exports = { readText };
