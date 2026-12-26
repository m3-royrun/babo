/* まべるーむ — engine.js：対戦エンジン（画面とは独立）。
 * 効果コード： 「;」区切り。 能力（BLOCK など）か、 種類@場所[!][.いつ[対象]][{X}]:[条件&条件>]動き,動き/動き
 *   種類 trig 誘発・acti 起動・cacti 対抗起動・auto 常時 ／ 場所 field battle base hand retreat void ／ 「!」＝ターン1回
 *   {X} … 数字のところに X・X000 と書いた時の X の決め方（XDEF の表）
 *   動きは「,」（その後）か「/」（そうした場合：前ができた時だけ）でつなぐ。末尾の「?」＝してもよい。とちゅうに条件も書ける
 *   [対象] は「.」区切りの印（FILT の表）。 例 trig@field.call:prune[o.p4000.b]?
 * 選択はすべて ask() を通り、答え（番号）を順に記録する。
 * 同じ種（seed）と答えを入れ直すと同じ試合になるので、「1手戻す」と「再開」に使う。 */
const TYPEN = { trig: '誘発', acti: '起動', cacti: '対抗起動', auto: '常時' };
const ZONEN = { field: 'フィールド', battle: 'バトル', base: 'ベース', hand: '手札', retreat: 'リトリート', void: 'ヴォイド', front: 'フロント', wing: 'ウィング', back: 'バック' };
const TIMING = {
  mv: 'バトルとベースの間を移った時', omv: '自分の［対象］がバトルとベースの間を移った時', pmv: '相手の［対象］がバトルとベースの間を移った時', dis: '効果で捨てられてリトリートに置かれた時', rcall: 'コールのためにリトリートされた時', rfx: '効果でリトリートに置かれた時', vany: 'ヴォイドに置かれた時', fol: '付けているキャラと一緒にリトリートに置かれた時',
  att: '［対象］に付けた時', got: 'このカードにカードが付いた時', hatk: 'このカードを付けているキャラが攻撃する時', hwin: 'このカードを付けているキャラがバトルに勝った時', oatkd: '自分の［対象］が攻撃された時', wk: '自分のウィークネスが攻撃された時', pstart: '相手のターンが始まった時', tend: 'ターンが終わる時',
  oret: '自分の［対象］がリトリートに置かれた時', odown: '自分の［対象］がバトルに負けるか相手の効果でリトリートに置かれた時', ovoid: '自分の［対象］がヴォイドに置かれた時', ovoidf: '自分の［対象］が場からヴォイドに置かれた時', penterfx: '相手の［対象］が効果で場に出た時', obase: '自分のベースのカードが増えた時', psetup: '相手のセットカードが増えた時', otl: '自分のタイムラインのカードが増えた時',
  up: 'このカードのパワーが上がった時', oup: '自分の［対象］のパワーかレンジが上がった時', odn: '自分の［対象］のパワーが下がった時', pdn: '相手の［対象］のパワーが下がった時', frre: 'リトリートから場に出た時', ownfx: '自身の効果で場に出た時', rev: '手札のこのカードが効果で公開された時', orev: '手札のカードを効果で公開した時', obot: '自分のカードをデッキの下に戻した時', oawin: '自分の［対象］が攻撃してバトルに勝った時',
  call: 'コールされて場に出た時', enter: '場に出た時', atk: '攻撃する時', atkd: '攻撃された時', hit: 'ウィークネスへの攻撃に成功した時', win: 'バトルに勝った時', awin: '攻撃してバトルに勝った時', lose: 'バトルに負けた時', ret: 'リトリートに置かれた時', void: 'リトリートからヴォイドに置かれた時', start: '自分のターンが始まった時', end: '自分のターンが終わる時', ocall: '自分の［対象］がコールされて場に出た時', oenter: '自分の［対象］が場に出た時', oatk: '自分の［対象］が攻撃する時', ohit: '自分の［対象］がウィークネスへの攻撃に成功した時', owin: '自分の［対象］がバトルに勝った時', olose: '自分の［対象］がバトルに負けた時', oboth: '自分の［対象］が相打ちになった時', pcall: '相手の［対象］がコールされて場に出た時', penter: '相手の［対象］が場に出た時', patk: '相手の［対象］が攻撃する時', phit: '相手の［対象］がウィークネスへの攻撃に成功した時', pwin: '相手の［対象］がバトルに勝った時', plose: '相手の［対象］がバトルに負けた時', pboth: '相手の［対象］が相打ちになった時' };
const XDEF = { cost: 'コールのためにリトリートした枚数', pow: 'このカードのパワー', itl: '直前に選んだカードのレベル', hand: '自分の手札の枚数', grave: '自分のリトリートの枚数', n: '自分の［対象］の枚数（n[t.s]＝ベースのセットカード。n[o.b]＝相手のバトル）', weak: '自分のウィークネスの数', bweak: '両方のウィークネスの数', un: 'このカードに付いているカードの枚数', unlv: 'このカードに付いているカードのレベルの合計', hun: '付けているキャラに付いているカードの枚数', hp: '付けているキャラのパワー', hr: '付けているキャラの元々のレンジ', itp: '直前に選んだカードのパワー', itr: '直前に選んだカードのレンジ', sumlv: '直前に動かしたカードのレベルの合計', cnt: '直前に動かしたカードの枚数', psum: '自分の［対象］のパワーの合計', vo: '自分のヴォイドの［対象］の枚数', idle: '攻撃していない自分のバトルのキャラの枚数', d: '変わったパワーの数値', fpow: '相手のフロントのキャラのパワー3000ごとに1', abil: '相手のバトルのキャラの能力の数', lv: 'このカードのレベル', rg: 'このカードのレンジ', reh: 'リトリートの［対象］の枚数', acc: 'この効果で動かしたカードのレベルの合計', evl: 'そのキャラのレベル' };
const XLIVE = ['itl', 'itp', 'itr', 'sumlv', 'cnt', 'acc']; // 前の動きで決まる X
const FILT = { o: '相手の', b: 'バトルの', s: 'ベースの', x: 'このカード以外の', l3: 'Lv3以下の', g4: 'Lv4以上の', e1: 'Lv1の', p4000: 'パワー4000以下の', q5000: 'パワー5000以上の', '#Human': '特徴【Human】を持つ（#A+B はどちらか）', '=Ultron': '名前に【Ultron】を含む', cR: '赤の（RYBGPO）', ne: '効果を持たない', t: 'セットカード', A: 'カード（セットカードも）', a: 'すべて', n2: '2枚まで', me: 'このカード', it: '直前に選んだカード', host: 'このカードを付けているキャラ', w: '相手が選ぶ', F: 'フロントの', W: 'ウィングの', K: 'バックの', dn: 'このカードと名前がちがう', '~Wasp': '名前に【Wasp】を含まない', '^=A^#B': '名前に【A】を含むか特徴【B】を持つ', jl3: '元々のLv3以下の（jg 以上・je ちょうど）', kl3000: '元々のパワー3000以下の（ke ちょうど）', ye0: '元々のレンジが0の', re1: 'レンジ1の（rl 以下・rg 以上）', hi: 'いちばんレベルが高い', lo: 'いちばんレベルが低い', lp: 'いちばんパワーが低い', haAUTO: '効果に【AUTO】を持つ（haBLOCK なども）', na: 'このターン攻撃していない', eL: '直前のカードと同じレベルの', any: '両方の場の', sm: 'このカードと同じ名前の', si: '直前のカードと同じ名前の', df: '名前がちがうものを1枚ずつ', u: '枚数は少なくてもよい', wd: 'パワーが下がっている', U: '自分の場の、付いているカードから' };
const CONDN = {
  own: (n, f) => `自分の${descF(f)}が${n || 1}枚以上いる`, opp: (n, f) => `相手の${descF(f)}が${n || 1}枚以上いる`, only: (n, f) => `自分のフィールドに${descF(f)}だけがいる`, less: (n, f) => `自分の${descF(f)}が相手より少ない`, moreo: (n, f) => `自分の${descF(f)}が相手より多い`,
  nhand: n => `自分の手札が${n}枚以上`, ohand: n => `相手の手札が${n}枚以上`, odd: () => '自分の手札が奇数', inre: (n, f) => `自分のリトリートに${descF(f)}が${n || 1}枚以上`, tl: n => `自分のラッシュポイントが${n}枚以上`, otl: n => `相手のラッシュポイントが${n}枚以上`,
  atb: () => 'このカードがバトルにいる', myturn: () => '自分のターン中', mine: () => 'このカードの持ち主が自分', pw: n => `このカードのパワーが${n}以上`,
  weak: n => `自分のウィークネスが${n || 1}つ以上`, oweak: n => `相手のウィークネスが${n || 1}つ以上`, invo: (n, f) => `自分のヴォイドに${descF(f)}が${n || 1}枚以上`, onlyre: (n, f) => `自分のリトリートが${descF(f)}だけ`, hless: () => '自分の手札が相手より少ない', tlless: () => '自分のラッシュポイントが相手より少ない', lvless: (n, f) => `自分の${descF(f)}のレベルの合計が相手より低い`, lvmore: (n, f) => `自分の${descF(f)}のレベルの合計が相手より高い`, orsum: n => `相手のバトルのレンジの合計が${n}以上`, psum: n => `自分のバトルのパワーの合計が${n}`,
  eqb: () => '両方のバトルの枚数が同じ', wingeq: () => '自分のウィングの2枚の元々のレベルが同じ', fdiff: () => '相手のフロントの色がこのカードとちがう', bph: () => 'バトルフェイズ中', tgt: (n, f) => `攻撃の対象が${descF(f)}`, tgtd: () => '攻撃の対象がこのターンにもう攻撃されている', tgtp: () => '攻撃の対象のパワーがこのカードより高い', idle: () => 'このカードがこのターン攻撃していない', hidle: () => '付けているキャラがこのターン攻撃していない', is: (n, f) => `そのカードが${descF(f)}`, host: (n, f) => `付けているキャラが${descF(f)}`, nun: n => `このカードに付いているカードが${n || 1}枚以上`, hun: n => `付けているキャラに付いているカードが${n || 1}枚以上`, far: n => `そのキャラとの距離が${n}以上`, samelv: () => 'このカードとそのカードのレベルが同じ', itlow: () => 'そのキャラのレベルがこのカードより低い', itweak: () => 'そのキャラのパワーがこのカードより低い', nocalled: () => 'このターンにコールしていない', eqbase: () => '自分のベースのセットカードとキャラの枚数が同じ', newname: () => 'その名前が自分のバトルにない', winner: (n, f) => `勝ったキャラが${descF(f)}`, gone: () => 'そのキャラが場をはなれた', fromb: () => 'バトルから置かれた', handn: n => `自分の手札が${n}枚`, onf: () => 'このカードがフロントにいる', allis: (n, f) => `動かしたカードが全部${descF(f)}`, else: () => 'そうでない場合', ifno: () => 'しなかった場合', evt: () => 'そのキャラに', samex: () => '選んだ2枚のレベルが同じ', sameev: () => 'そのキャラとレベルが同じ', ownu: (n, f) => `自分の場に（付いているカードも）${descF(f)}が${n || 1}枚以上ある`, byme: () => '自分の効果', byopp: () => '相手の効果', byself: () => 'このカード自身の効果', byc: (n, f) => `${descF(f)}の効果`, ishost: () => 'このカードを付けているキャラ', nobase: () => '自分のベースにカードがない',
};
const KWN = { COUNTER: 'カウンター', BLOCK: 'ブロック', DOUBLE: 'ダブルアタック', ASSAULT: 'アサルト', AIR: 'エアストライク', UNIQUE: 'ユニーク', QUICK: 'クイックアタック', ONSL: 'オンスロート' };
const AUTOX = { noatk: '攻撃できない', nomv: '移れない', blank: '効果を失う', nopay: 'コールのためにリトリートできない', noboth: '相打ちでリトリートされない', onlyf: 'フロントしか攻撃できない', onlysix: 'Lv6のキャラしか攻撃できない', skipcs: 'この攻撃ではカウンターステップを飛ばす', dbl: 'パワーが下がる時は2倍下がる', nocall: 'コールできない' };
const pm = n => (/^-/.test(n) ? n : '+' + n);
const STATN = { spow: (n, f) => `${descF(f)}のパワー${pm(n)}`, srng: (n, f) => `${descF(f)}のレンジ${pm(n)}`, slv: (n, f) => `${descF(f)}のレベル${pm(n)}`, ...Object.fromEntries(Object.entries(KWN).map(([k, v]) => ['skw' + k, (n, f) => `${descF(f)}は【${v}】を得る`])),
  sperun: (n, f) => `キャラのパワーは、付いている${descF(f)}1枚につき${n}`, rset: (n, f) => `${descF(f)}のレンジは${n}になる`, sctr: (n, f) => `手札の${descF(f)}は【カウンター】を得る`, lset: (n, f) => `${descF(f)}のレベルは${n}になる`, near: (n, f) => `このカードと${descF(f)}との距離は${n}になる`, simm: (n, f) => `このカード${n ? 'と、付けているキャラ・付いているカード' : ''}は${descF(f)}の効果を受けない`, cut: (n, f) => `${descF(f)}のパワーを下げる効果を${n}減らす`, ...Object.fromEntries(Object.entries(AUTOX).map(([k, v]) => ['s' + k, (n, f) => `${descF(f)}は${v}`])) };
const inZ = f => (/(^|\.)F(\.|$)/.test(f) ? 'フロント' : /(^|\.)W(\.|$)/.test(f) ? 'ウィング' : /(^|\.)b(\.|$)/.test(f) ? 'バトル' : /(^|\.)s(\.|$)/.test(f) ? 'ベース' : 'フィールド');
const ACTN = {
  pow: (n, f) => `このターン中、${descF(f)}のパワー${pm(n)}`, rng: (n, f) => `このターン中、${descF(f)}のレンジ${pm(n)}`, lv: (n, f) => `このターン中、${descF(f)}のレベル${pm(n)}`, again: (n, f) => `このターン中、${descF(f)}は2回目の攻撃ができる${+n === 1 ? '（キャラだけ）' : ''}`, noatk: (n, f) => `このターン中、${descF(f)}は攻撃できない`, ...Object.fromEntries(Object.entries(KWN).map(([k, v]) => ['kw' + k, (n, f) => `このターン中、${descF(f)}は【${v}】を得る`])),
  ret: (n, f) => `${descF(f)}をリトリートする`, prune: (n, f) => `${descF(f)}をヴォイドへ送る`, hand: (n, f) => `${descF(f)}を手札に戻す`, mvb: (n, f) => `${descF(f)}をバトルへ移す`, mvs: (n, f) => `${descF(f)}をベースへ移す`, mvself: () => 'このカードをバトルとベースの間で1回移す', gives: () => 'このカードを相手のベースへ移す', attach: (n, f) => `このカードを${descF(f)}に付ける`,
  draw: n => `${n || 1}枚引く`, disc: (n, f) => `手札の${descF(f.replace(/(^|\.)V(?=\.|$)/, '') || 'A')}を${n || 1}枚${/(^|\.)V(\.|$)/.test(f) ? 'ヴォイドへ送る' : '捨てる'}`, odisc: n => `相手は手札を${n || 1}枚捨てる`, selfdisc: () => 'このカードを手札から捨てる', mill: (n, f) => `自分のデッキの${/D/.test(f) ? '下' : '上'}から${n || 1}枚を${/V/.test(f) ? 'ヴォイドへ送る' : '捨てる'}`, omill: (n, f) => `相手のデッキの${/D/.test(f) ? '下' : '上'}から${n || 1}枚を${/V/.test(f) ? 'ヴォイドへ送る' : '捨てる'}`,
  pgr: (n, f) => `リトリートの${descF(f)}をヴォイドへ送る`, rec: (n, f) => `リトリートの${descF(f)}を手札に加える`, recvo: (n, f) => `ヴォイドの${descF(f)}を手札に加える`, sum: (n, f) => `手札の${descF(f.replace(/(^|\.)[bs](?=\.|$)/, ''))}を${inZ(f)}に置く`, sumre: (n, f) => `リトリートの${descF(f.replace(/(^|\.)[bs](?=\.|$)/, ''))}を${inZ(f)}に置く`, sumvo: (n, f) => `ヴォイドの${descF(f.replace(/(^|\.)[bs](?=\.|$)/, ''))}を${inZ(f)}に置く`,
  selfin: (n, f) => `このカードを${inZ(f)}に置く`, setdeck: n => `自分のデッキの上から${n || 1}枚を裏向きでベースに置く`, sethand: (n, f) => `手札の${descF(f)}を裏向きでベースに置く`, setme: (n, f) => `${descF(f)}を裏向きでベースに置く`, point: n => `ラッシュポイントを${n || 1}枚タイムラインに置く`, shuffle: () => 'デッキをシャッフルする',
  pself: () => 'このカードをヴォイドへ送る', bself: () => 'このカードをデッキの下に戻す', tself: () => 'このカードをデッキの上に戻す', cover: (n, f) => `${descF(f)}を裏向きにする`, flip: (n, f) => `${descF(f)}を表向きにする`, showset: () => '自分のセットカード1枚を見せる', swh: (n, f) => `このカードと${descF(f)}を入れ替える`, swf: () => 'このカードと付けているキャラを入れ替える', swit: () => 'このカードとそのキャラを入れ替える', swun: (n, f) => `このカードと、付いている${descF(f)}を入れ替える`, swhd: (n, f) => `手札の${descF(f)}と自分のフロントのキャラを入れ替える`,
  retun: n => `そのキャラに付いているほかのカード${n ? n + '枚' : 'すべて'}をリトリートする`, punun: () => 'このカードに付いているカード1枚をヴォイドへ送る', retall: () => 'このカードに付いているカードをすべてリトリートする', punall: () => '全部のキャラに付いているカードをヴォイドへ送る', unb: (n, f) => `付いている${descF(f)}を自分のバトルに離して置く`, uns: (n, f) => `付いている${descF(f)}を自分のベースに離して置く`, attre: (n, f) => `リトリートの${descF(f)}をこのカードに付ける`, atthd: (n, f) => `手札の${descF(f)}をこのカードに付ける`, attor: () => '相手のリトリートのキャラをこのカードに付ける', attof: (n, f) => `${descF(f)}をこのカードに付ける`, attit: () => 'そのカードをこのカードに付ける', atthdto: (n, f) => `手札の${descF(f)}を自分のキャラに付ける`, attput: () => 'このカードをそのキャラに付ける',
  oretset: n => `相手のセットカード${n || 1}枚をランダムにリトリートする`, oprset: n => `相手のセットカード${n || 1}枚をランダムにヴォイドへ送る`, ohide: () => '相手は手札1枚を裏向きでベースに置く', ohider: () => '相手の手札1枚をランダムに裏向きで相手のベースに置く', osetdeck: n => `相手のデッキの上から${n || 1}枚を裏向きで相手のベースに置く`, revh: (n, f) => `手札の${descF(f)}を公開する`, revo: () => '相手の手札1枚をランダムに公開する', revtop: () => 'デッキの上から1枚を公開する',
  itput: (n, f) => `そのカードを${inZ(f)}に置く`, ithand: () => 'そのカードを手札に加える', itdisc: () => 'そのカードを捨てる', itvoid: () => 'そのカードをヴォイドへ送る', itbot: () => 'そのカードをデッキの下に戻す', look: (n, f) => `デッキの上から${n}枚を見て、${descF(f.replace(/(^|\.)V(?=\.|$)/, ''))}1枚を手札に加え、残りを${/(^|\.)V/.test(f) ? 'ヴォイドへ送る' : '捨てる'}`, lookput: (n, f) => `デッキの上から${n}枚を見て、${descF(f)}1枚をフィールドに置き、残りを捨てる`, sort: n => `デッキの上から${n}枚を見て、好きな枚数を上に、残りを下に戻す`,
  bot: (n, f) => `${descF(f)}をデッキの下に戻す`, botre: (n, f) => `リトリートの${descF(f)}をデッキの下に戻す`, botvo: (n, f) => `ヴォイドの${descF(f)}をデッキの下に戻す`, bothd: n => `手札${n || 1}枚をデッキの下に戻す`, topre: (n, f) => `リトリートの${descF(f)}をデッキの上に戻す`, topvo: (n, f) => `ヴォイドの${descF(f)}をデッキの上に戻す`, vore: (n, f) => `ヴォイドの${descF(f)}をリトリートに置く`, attop: () => '付ける', phd: (n, f) => `手札の${descF(f)}をヴォイドへ送る`,
  selfo: (n, f) => `このカードを相手の${inZ(f)}に置く`, sel: (n, f) => `${descF(f)}を選ぶ`, selvo: (n, f) => `ヴォイドの${descF(f)}を選ぶ`, mvin: (n, f) => `${descF(f)}をバトルの空いている場所へ1回移す`, swup: (n, f) => `${descF(f)}と、それよりレベルが1高い手札のキャラを入れ替える`, swre: (n, f) => `このカードとリトリートの${descF(f)}を入れ替える`, setre: (n, f) => `リトリートの${descF(f)}を裏向きでベースに置く`, toppair: () => 'おたがいのバトルの、レベルが同じキャラを1枚ずつ、持ち主のデッキの上に戻す', react: (n, f) => `このターン、${descF(f)}の起動がもう1回使える`, soft: (n, f) => `このターン中、${descF(f)}のパワーを下げる効果を${n}ふやす`, atthdit: (n, f) => `手札の${descF(f)}をそのキャラに付ける`, sumor: (n, f) => `相手のリトリートの${descF(f.replace(/(^|\.)[bs](?=\.|$)/, ''))}を自分の${inZ(f)}に置く`, revme: () => '手札のこのカードを公開する', attmv: () => '付いているカードを、このカードとほかのキャラの間で付けかえる',
  mvx: (n, f) => `${descF(f)}をバトルとベースの間で1回移す`, mvback: (n, f) => `${descF(f)}を相手のバックへ移す`, more: (n, f) => `このターン中、${descF(f)}はもう1回多く攻撃できる`, rto: (n, f) => `このターン中、${descF(f)}のレンジは${n}になる`, lost: (n, f) => `このターン中、${descF(f)}は【ブロック】を失う`, blank: (n, f) => `このターン中、${descF(f)}は効果を失う`, nomv: (n, f) => `このターン中、${descF(f)}は移れない`, skipb: () => 'このターンのバトルフェイズを飛ばす', nopayhi: () => 'このターン、Lv5以上のキャラをコールのためにリトリートできない', nopayme: () => 'このターン、このカードをコールのためにリトリートできない', gain: (n, f) => `このターン中、このカードは${/(^|\.)U/.test(f) ? '付いているカード' : 'リトリートの' + descF(f)}の効果を得る`, aim: () => '攻撃の対象に', foe: () => '攻撃している相手のキャラに', winr: () => '勝ったキャラに', reuse: () => 'この効果をもう1回使える', retarget: () => '攻撃の対象をほかに変える', swapdraw: () => 'バトルのキャラが少ないプレイヤーは1枚引く', me: () => 'このカードに',
};
/* ---- 対象の印 ---- */
const NUMX0 = '(\\d+|X|L)';
const NUMX = '(\\d+|X\\d*|L)', FTOK = [[/^(F|W|K|dn|sm|si|df|u|wd|hi|lo|lp|na|any|U)$/, m => [m[1] === 'F' ? 'lF' : m[1] === 'W' ? 'lW' : m[1] === 'K' ? 'lK' : m[1], 1]], [/^~(.+)$/, m => ['~', m[1].split('+').map(nk)]], [/^\^(.+)$/, m => ['or', m[1].split('^').map(t => parseF(t))]], [/^ha([A-Z]+)$/, m => ['ha', m[1]]], [new RegExp(`^(j[lge]|k[le]|y[le]|r[lge])${NUMX0}$`), m => [m[1], m[2]]], [new RegExp(`^([lgepq])${NUMX}$`), m => [m[1], m[2]]], [/^n(\d+)$/, m => ['n', +m[1]]], [/^c([RYBGPO]+)$/, m => ['c', m[1]]], [/^#(.+)$/, m => ['#', m[1].split('+').map(nk)]], [/^=(.+)$/, m => ['=', m[1].split('+').map(nk)]], [/^(o|b|s|x|t|A|a|me|it|host|ne|w|V|D)$/, m => [m[1], 1]]];
/* 印のうつわ。持つ項目をいつも同じにしておく（形がばらばらだと、読むのがおそい） */
const F0 = Object.fromEntries('x t A lF lW lK dn sm si wd ha na b s p q l g e c # = ne ~ or jl jg je kl ke ye re rl rg hi lo lp o me it host any w V D a n df u U bad'.split(' ').map(k => [k, undefined]));
const pfm = new Map();
function parseF(s) { let f = pfm.get(s); if (!f) { f = parseF0(s); pfm.set(s, f); } return f; }
function parseF0(s) {
  const f = { ...F0 }; for (const t of String(s || '').split('.').filter(Boolean)) { let ok = 0; for (const [re, g] of FTOK) { const m = re.exec(t); if (m) { const [k, v] = g(m); f[k] = v; ok = 1; break; } } if (!ok) f.bad = t; } return f;
}
function descF(s) { return descG(parseF(s)); }
function descG(f) {
  if (f.me) return 'このカード'; if (f.it) return '選んだカード'; if (f.host) return 'このカードを付けているキャラ';
  return [f.any ? 'どちらかの場の' : f.o ? '相手の' : '', f.lF ? 'フロントの' : f.lW ? 'ウィングの' : f.lK ? 'バックの' : f.b ? 'バトルの' : f.s ? 'ベースの' : '', f.dn ? 'このカードと名前がちがう' : '', f.sm ? 'このカードと同じ名前の' : f.si ? 'そのカードと同じ名前の' : '', f.df ? '名前がちがう' : '', f.wd ? 'パワーが下がっている' : '', f.U ? '付いている' : '', f['~'] ? `名前に【${f['~'].join('】か【')}】を含まない` : '', f.or ? f.or.map(G => String(descG(G))).join('か') : '', f.hi ? 'いちばんレベルが高い' : f.lo ? 'いちばんレベルが低い' : f.lp ? 'いちばんパワーが低い' : '', f.jl != null ? `元々のLv${f.jl}以下の` : f.je != null ? `元々のLv${f.je}の` : '', f.kl != null ? `元々のパワー${f.kl}以下の` : f.ke != null ? `元々のパワー${f.ke}の` : '', f.re != null ? `レンジ${f.re}の` : f.rg != null ? `レンジ${f.rg}以上の` : f.ye != null ? `元々のレンジ${f.ye}の` : '', f.ha ? `【${f.ha}】を持つ` : '', f.na ? 'このターン攻撃していない' : '', f.x ? 'このカード以外の' : '', f['#'] ? `特徴【${f['#'].join('】か【')}】を持つ` : '', f['='] ? `名前に【${f['='].join('】か【')}】を含む` : '', f.l != null ? `Lv${f.l}以下の` : '', f.g != null ? `Lv${f.g}以上の` : '', f.e != null ? `Lv${f.e}の` : '', f.p != null ? `パワー${f.p}以下の` : '', f.q != null ? `パワー${f.q}以上の` : '', f.ne ? '効果を持たない' : '', f.c ? `${[...f.c].map(c => COLN[c]).join('か')}の` : '', f.t ? 'セットカード' : f.A ? 'カード' : 'キャラ', f.a ? 'すべて' : f.n ? `${f.n}枚${f.u ? 'まで' : ''}` : '', f.w ? '（相手が選ぶ）' : ''].join('');
}
const TOK = new RegExp(`^(!?)([A-Za-z]+?)(?:\\[([^\\]]*)\\])?(-?(\\d+|X\\d*))?(\\?)?$`);
const readTok = s => { const m = TOK.exec(s); return m ? { no: !!m[1], a: m[2], f: m[3] || '', n: m[4] ?? '', may: !!m[6] } : { a: s, f: '', n: '', bad: 1 }; };
const fxCache = new Map(), FXRE = /^(trig|acti|cacti|auto)@([a-z]+)(!{0,2})(?:\.([a-z]+)(?:\[([^\]]*)\])?)?(?:\{([^}]*)\})?:(.*)$/;
function parseFx(s) {
  if (!s) return []; if (fxCache.has(s)) return fxCache.get(s);
  const out = s.split(';').map(x => x.trim()).filter(Boolean).map(part => {
    if (KWN[part]) return { ty: 'kw', a: part, z: 'field', conds: [], steps: [] };
    const m = FXRE.exec(part); if (!m) return { ty: '', bad: part, conds: [], steps: [] };
    let conds = [], body = m[7]; const i = body.indexOf('>'); if (i >= 0) { conds = body.slice(0, i).split('&').filter(Boolean).map(readTok); body = body.slice(i + 1); }
    const steps = []; let cur = '', sep = ',', d = 0;
    for (const ch of body + ',') { if (ch === '[') d++; if (ch === ']') d--; if (!d && (ch === ',' || ch === '/')) { if (cur) steps.push({ ...readTok(cur.trim()), sep }); sep = ch; cur = ''; } else cur += ch; }
    return { ty: m[1], z: m[2], once: m[3].length, t: m[4] || '', tf: m[5] || '', x: m[6] || '', conds, steps };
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
    return `${TYPEN[f.ty]}【${ZONEN[f.z] || f.z}${f.once ? `・ターン${f.once}回` : ''}】：` + (f.t ? String(TIMING[f.t] || f.t).replace('［対象］', descF(f.tf)) + '、' : '') + (cs ? `${cs}なら、` : '') + f.steps.map((k, i) => (i ? (k.sep === '/' ? '。そうした（そうである）場合、' : '。その後、') : '') + descStep(k, f.ty === 'auto' ? STATN : ACTN)).join('') + (x ? `（X＝${String(XDEF[x.a] || '').replace('［対象］', descF(x.f)).replace(/（n.*/, '')}）` : '');
  });
}
/* このターンだけ得た効果（ids … 効果をもらったカードの番号） */
const gfxOf = (ids, r, fx) => ({ r, ids, L: ids.flatMap(i => parseFx(fx(i))) });
const QUIET = ['aim', 'foe', 'me', 'winr', 'sel', 'selvo']; // 選ぶだけの動き
const PHN = ['ドロー', 'アクション', 'バトル', 'カウンター', 'エンド'];
const FLD = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], SPOTS = [0, 1].flatMap(p => FLD.map(l => [p, l])), BT = [0, 1, 2, 3], BS = [4, 5, 6, 7, 8, 9], WIN_N = 9, HAND_N = 9;
const STEP = [0, 1, 1, 2], distOf = (l, l2) => STEP[l] + STEP[l2] + 1; // レンジ：フロント→フロント＝1、ウィングは＋1、バックは＋2
/* カードごとに変わらない値（特徴・名前の読み）と、効果コードに key があるかを控える（毎回調べると、先読みが間に合わない） */
const NFO = new WeakMap(), nfo = d => { let v = NFO.get(d); if (!v) { v = { T: tagsOf(d).map(nk), nm: nk(charName(d.n)), full: nk(d.n), tr: [...new Set(parseFx(d.fx).filter(f => f.ty === 'trig').map(f => f.t))], au: [...new Set(parseFx(d.fx).filter(f => f.ty === 'auto').flatMap(f => f.steps.map(k => k.a)))] }; NFO.set(d, v); } return v; };
const fxKeys = new Map(), hasKey = (d, key) => { const fx = d.fx; if (!fx) return false; let m = fxKeys.get(key); if (!m) fxKeys.set(key, (m = new Map())); let v = m.get(fx); if (v === undefined) m.set(fx, (v = fx.includes(key))); return v; };
class Game extends GameBase {
  get fixed() { return true; }
  // cfg: {decks:[{番号:枚数},…], names, seed, first?}   io: {ask(req)→番号, ev(種類)}
  constructor(cfg, db, io) {
    super(cfg, db, io);
    this.bt = null; this.once = new Set(); this.depth = 0; this.calls = 0;
    let u = 1;
    this.P = cfg.decks.map((d, o) => ({ deck: this.shuffle(Object.keys(d).sort().flatMap(id => Array.from({ length: d[id] }, () => ({ u: u++, id, o })))), hand: [], grave: [], void: [], tl: 0, line: FLD.map(() => null) }));
    this.first = this.pickFirst(cfg);
  }
  at(p, l) { return this.P[p].line[l]; }
  ch(p, l) { const s = this.P[p].line[l]; return s && !s.set ? s : null; } // 表のキャラ
  find(c) { if (c) for (let p = 0; p < 2; p++) { const L = this.P[p].line; for (let l = 0; l < L.length; l++) { const s = L[l]; if (s && (s.c === c || (s.un.length && s.un.includes(c)))) return { p, l, un: s.c !== c }; } } return null; }
  free(p, z) { return (z === 'b' ? BT : z === 's' ? BS : FLD).filter(l => !this.P[p].line[l]); }
  /* 置ける場所：バトルの空き＋ベース（空きが何か所あっても1つとして出す） */
  spots(p, z = '') { if (z === 'f' || z === 'w') return this.free(p, 'b').filter(l => (z === 'f' ? l === 0 : l === 1 || l === 2)); return [...(z === 's' ? [] : this.free(p, 'b')), ...(z === 'b' ? [] : this.free(p, 's').slice(0, 1))]; }

  /* ---- 条件・数値 ---- */
  num(v, x) { if (v === 'L') return x?.itl ?? -1; const s = String(v), g = s[0] === '-' ? -1 : 1, m = /X(\d*)$/.exec(s); return m ? g * (x?.X || 0) * (/^0*$/.test(m[1]) ? 10 ** m[1].length : +m[1]) : +s || 0; }
  inLoc(l, F) { return (F.lF && l === 0) || (F.lW && (l === 1 || l === 2)) || (F.lK && l === 3); }
  /* 効果のつづり。このターンだけ得た効果（gfx）も足す。効果を失っているカードは空 */
  fxs(c) {
    const at = this.find(c), s = at && this.at(at.p, at.l); if (!s || s.set) return parseFx(this.d(c).fx);
    if (s.tmp.blank && s.c === c) return []; const raw = k => this.d(k).fx || '';
    if (at.un ? hasKey(this.d(s.c), 'sblank[U]') : s.un.length && s.un.some(u => hasKey(this.d(u), 'sblank[host]'))) return [];
    const L = parseFx(raw(c)); return !at.un && s.gfx?.r === this.round ? [...L, ...s.gfx.L] : L;
  }
  /* いちばん高い・低い、だけを残す */
  ext(L, F, lv, pw) { if (!L.length || !(F.hi || F.lo || F.lp)) return L; const f = F.lp ? pw : lv, v = L.map(f), t = F.hi ? Math.max(...v) : Math.min(...v); return L.filter((_, i) => v[i] === t); }
  hit(c, F, x = {}, at = null) { // カード c が対象の印に合うか。at = 場の位置（いまのパワー・レベル、表か裏かを見る時）
    const d = this.d(c), s = at && this.at(at.p, at.l), N = v => this.num(v, x); if (F.x && c === x.c) return false; if ((F.lF || F.lW || F.lK) && !(at && this.inLoc(at.l, F))) return false; if (F.dn && x.c && this.d(x.c).n === d.n) return false; if (F.sm && this.d(x.c).n !== d.n) return false; if (F.si && !(x.it && this.d(x.it).n === d.n)) return false; if (F.wd && !(s && !s.set && this.pw(at.p, at.l) < d.pow)) return false; if (F.ha && !(d.fx || '').split(';').some(f => f === F.ha || (F.ha === 'AUTO' && f.startsWith('auto@')) || (F.ha === 'ACTI' && f.startsWith('acti@'))) && !(s && !s.set && KWN[F.ha] && this.kw(at.p, at.l, F.ha))) return false; if (F.na && (!s || s.tmp.did)) return false;
    if (s) { if (F.t ? !s.set : s.set && !F.A) return false; if (F.b && !isB(at.l)) return false; if (F.s && isB(at.l)) return false; if (s.set) return !(F['#'] || F['='] || F.c || F.p != null || F.q != null || F.ne || F.or || F['~'] || F.ha || F.je != null || F.jl != null || F.ke != null); } else if (F.t) return false;
    const { T, nm, full } = nfo(d), pw = F.p == null && F.q == null ? 0 : s ? this.pw(at.p, at.l) : d.pow, lv = F.l == null && F.g == null && F.e == null ? 0 : s ? this.lv(at.p, at.l) : d.cost;
    return !(F.l != null && lv > N(F.l)) && !(F.g != null && lv < N(F.g)) && !(F.e != null && lv !== N(F.e)) && !(F.p != null && pw > N(F.p)) && !(F.q != null && pw < N(F.q)) && !(F.c && ![...F.c].some(k => d.c.includes(k))) && !(F['#'] && !F['#'].some(t => T.includes(t))) && !(F['='] && !F['='].some(t => nm.includes(t) || full.includes(t))) && !(F.ne && (d.fx || d.hasfx)) && !(F['~'] && F['~'].some(t => full.includes(t))) && !(F.or && !F.or.some(G => this.hit(c, G, x, at))) &&
      !(F.jl != null && d.cost > N(F.jl)) && !(F.jg != null && d.cost < N(F.jg)) && !(F.je != null && d.cost !== N(F.je)) && !(F.kl != null && d.pow > N(F.kl)) && !(F.ke != null && d.pow !== N(F.ke)) && !(F.ye != null && d.rg !== N(F.ye)) &&
      !((F.re ?? F.rl ?? F.rg) != null && (r => (F.re != null && r !== N(F.re)) || (F.rl != null && r > N(F.rl)) || (F.rg != null && r < N(F.rg)))(s ? this.rg(at.p, at.l) : d.rg));
  }
  field(p, F, x) { return this.ext(FLD.filter(l => { const s = this.at(p, l); return s && this.hit(s.c, F, x, { p, l }); }), F, l => this.lv(p, l), l => this.pw(p, l)); }
  sumOf(p, F, x, f) { return this.field(p, F, x).reduce((t, l) => t + f(l), 0); }
  weak(p) { return this.free(p, 'b').length; }
  isIt(c, F, x) { if (!c) return false; const a = this.find(c); return this.hit(c, F, x, a && !a.un && !this.at(a.p, a.l).set ? a : null); }
  cond(k, x) {
    const P = this.P[x.p], O = this.P[1 - x.p], N = this.num(k.n || 0, x), F = parseF(k.f), at = this.find(x.c);
    const v = (() => { switch (k.a) {
      case 'fromb': return x.l0 == null || isB(x.l0); case 'handn': return P.hand.length === N; case 'onf': return !!at && at.l === 0; case 'allis': return !!x.moved?.length && x.moved.every(c => this.hit(c, F, x)); case 'else': return x.br === false; case 'ifno': return x.okp === false; case 'evt': x.it = x.ev; return !!x.it;
      case 'samex': return !!x.it && !!x.it0 && this.d(x.it).cost === this.d(x.it0).cost; case 'sameev': return !!x.it && !!x.ev && this.d(x.it).cost === this.d(x.ev).cost; case 'ownu': return this.field(x.p, F, x).length + this.srcs(x.p).filter(c => this.find(c).un && this.hit(c, F, x)).length >= (N || 1);
      case 'byme': return x.by?.p === x.p; case 'byopp': return x.by?.p === 1 - x.p; case 'byself': return x.by?.c === x.c; case 'byc': return !!x.by && this.isIt(x.by.c, F, x); case 'ishost': return !!at?.un && this.at(at.p, at.l).c === x.it;
      case 'own': return (F.any ? this.field(1 - x.p, F, x).length : 0) + this.field(x.p, F, x).length >= (N || 1); case 'opp': return this.field(1 - x.p, F, x).length >= (N || 1);
      case 'only': { const L = this.field(x.p, F.b ? { b: 1 } : {}, x); return L.length > 0 && L.length === this.field(x.p, F, x).length; }
      case 'less': return this.field(x.p, F, x).length < this.field(1 - x.p, F, x).length; case 'moreo': return this.field(x.p, F, x).length > this.field(1 - x.p, F, x).length;
      case 'nhand': return P.hand.length >= N; case 'ohand': return O.hand.length >= N; case 'odd': return P.hand.length % 2 === 1; case 'inre': { const L = P.grave.filter(c => this.hit(c, F, x)); return (F.df ? new Set(L.map(c => this.d(c).n)).size : L.length) >= (N || 1); }
      case 'tl': return P.tl >= N; case 'otl': return O.tl >= N; case 'atb': return !!at && isB(at.l); case 'myturn': return this.turn === x.p; case 'mine': return x.c.o === x.p; case 'pw': return !!at && this.pw(at.p, at.l) >= N;
      case 'weak': return this.weak(x.p) >= (N || 1); case 'oweak': return this.weak(1 - x.p) >= (N || 1); case 'invo': return P.void.filter(c => this.hit(c, F, x)).length >= (N || 1); case 'onlyre': return P.grave.length > 0 && P.grave.every(c => this.hit(c, F, x)); case 'nobase': return !this.field(x.p, { A: 1, s: 1 }, x).length;
      case 'hless': return P.hand.length < O.hand.length; case 'tlless': return P.tl < O.tl; case 'lvless': case 'lvmore': { const a = this.sumOf(x.p, F, x, l => this.lv(x.p, l)), b = this.sumOf(1 - x.p, F, x, l => this.lv(1 - x.p, l)); return k.a === 'lvless' ? a < b : a > b; }
      case 'orsum': return this.sumOf(1 - x.p, { b: 1 }, x, l => this.rg(1 - x.p, l)) >= N; case 'psum': return this.sumOf(x.p, { b: 1 }, x, l => this.pw(x.p, l)) === N; case 'eqb': return this.field(0, { b: 1 }, x).length === this.field(1, { b: 1 }, x).length;
      case 'wingeq': { const a = this.ch(x.p, 1), b = this.ch(x.p, 2); return !!a && !!b && this.d(a.c).cost === this.d(b.c).cost; } case 'fdiff': { const a = this.ch(1 - x.p, 0); return !!a && ![...this.d(a.c).c].some(v => this.d(x.c).c.includes(v)); }
      case 'bph': return this.phase === 'バトル'; case 'nocalled': return !this.once.has('called' + x.p); case 'eqbase': return this.field(x.p, { t: 1, s: 1 }, x).length === this.field(x.p, { s: 1 }, x).length;
      case 'tgt': case 'tgtd': case 'tgtp': { const B = this.bt, t = B && B.t && !B.air ? B.t : null, a = t && this.find(t); if (!a) return false; return k.a === 'tgt' ? this.isIt(t, F, x) : k.a === 'tgtd' ? (this.at(a.p, a.l).tmp.hitn || 0) > 1 : !!at && this.pw(a.p, a.l) > this.pw(at.p, at.l); }
      case 'idle': case 'hidle': return !!at && !this.at(at.p, at.l).tmp.did; case 'is': return this.isIt(x.it, F, x); case 'winner': return this.isIt(x.win, F, x); case 'host': return !!at?.un && this.isIt(this.at(at.p, at.l).c, F, x); case 'nun': return !!at && this.at(at.p, at.l).un.length >= (N || 1); case 'hun': return !!at?.un && this.at(at.p, at.l).un.length >= (N || 1);
      case 'far': { const a = this.find(x.it); return !!at && !!a && isB(a.l) && isB(at.l) && a.p !== at.p && distOf(at.l, a.l) >= N; } case 'samelv': return !!at && !!x.it && this.lv(at.p, at.l) === this.d(x.it).cost; case 'itlow': { const a = this.find(x.it); return !!at && !!a && this.lv(a.p, a.l) < this.lv(at.p, at.l); } case 'itweak': { const a = this.find(x.it); return !!at && !!a && this.pw(a.p, a.l) < this.pw(at.p, at.l); }
      case 'newname': return !!x.it && !this.field(x.p, { b: 1 }, x).some(l => this.d(this.at(x.p, l).c).n === this.d(x.it).n); case 'gone': return !!x.it && !this.find(x.it);
    } return false; })();
    return k.no ? !v : v;
  }
  ok(f, x) { return f.conds.every(c => this.cond(c, x)); }
  setX(f, x) { // X を決める
    if (!f.x) return x; const k = readTok(f.x), P = this.P[x.p], at = this.find(x.c);
    x.X = k.a === 'cost' ? x.cost || 0 : k.a === 'pow' ? (at ? this.pw(at.p, at.l) : this.d(x.c).pow) : k.a === 'hand' ? P.hand.length : k.a === 'grave' ? P.grave.length : k.a === 'n' ? (F => (F.any ? [0, 1] : [F.o ? 1 - x.p : x.p]).reduce((t, q) => t + this.field(q, F, x).length, 0))(parseF(k.f)) : k.a === 'itl' ? x.itl ?? 0 : this.xval(k, x, at); return x;
  }
  xval(k, x, at) {
    const P = this.P[x.p], q = 1 - x.p, F = parseF(k.f), s = at && this.at(at.p, at.l), a = x.it && this.find(x.it), on = a && !a.un && this.ch(a.p, a.l);
    switch (k.a) {
      case 'weak': return this.weak(x.p); case 'bweak': return this.weak(0) + this.weak(1); case 'un': return s ? s.un.length : 0; case 'unlv': return s ? s.un.reduce((t, c) => t + this.d(c).cost, 0) : 0; case 'hun': return at?.un ? s.un.length : 0; case 'hp': return at?.un ? this.pw(at.p, at.l) : 0; case 'hr': return at?.un ? this.d(s.c).rg : 0;
      case 'itp': return !x.it ? 0 : on ? this.pw(a.p, a.l) : this.d(x.it).pow; case 'itr': return !x.it ? 0 : on ? this.rg(a.p, a.l) : this.d(x.it).rg; case 'sumlv': return x.sumlv || 0; case 'cnt': return x.cnt || 0; case 'd': return x.d || 0; case 'psum': return this.sumOf(x.p, F, x, l => this.pw(x.p, l));
      case 'vo': return P.void.filter(c => this.hit(c, F, x)).length; case 'reh': return P.grave.filter(c => this.hit(c, F, x)).length; case 'idle': return BT.filter(l => { const t = this.ch(x.p, l); return t && !t.tmp.did; }).length; case 'fpow': return Math.floor((this.ch(q, 0) ? this.pw(q, 0) : 0) / 3000); case 'abil': return BT.reduce((t, l) => t + (this.ch(q, l) ? Object.keys(KWN).filter(w => this.kw(q, l, w)).length : 0), 0);
      case 'acc': return x.acc || 0; case 'evl': return x.ev ? this.d(x.ev).cost : 0; case 'lv': return at ? this.lv(at.p, at.l) : this.d(x.c).cost; case 'rg': return at ? this.rg(at.p, at.l) : this.d(x.c).rg;
    } return 0;
  }
  inZone(z, l) { return z === 'front' ? l === 0 : z === 'wing' ? l === 1 || l === 2 : z === 'back' ? l === 3 : z === 'field' || (z === 'battle' ? isB(l) : z === 'base' ? !isB(l) : false); }
  /* 効果が働いているカード：場の表のキャラと、付いているカード */
  srcs(p, z = 'field') {
    const A = [], U = []; for (let i = 0; i < 2; i++) { const q = i ? 1 - p : p, L = this.P[q].line; for (let l = 0; l < L.length; l++) { const s = L[l]; if (!s || s.set || !this.inZone(z, l)) continue; if (!i) A.push(s.c); for (const u of s.un) if (u.o === p) U.push(u); } }
    for (const u of U) A.push(u); return A;
  }
  /* 常時の効果をあつめる：fn(効果の1つ, x, 出しているカード) */
  autos(fn, key) {
    if (!this.hasFix(key) || this.ad > 2) return; this.ad = (this.ad || 0) + 1; // 入れ子が深くなりすぎないように
    for (const [f, S, s, c, p] of this.autoL(key)) { const x = this.setX(f, { p, c }); if (this.ok(f, x)) for (const k of S) fn(k, x, s, c); }
    this.ad--;
  }
  /* key の常時の効果を持つカードの一覧（条件はまだ見ない）。盤面が変わらない間は控えておく */
  autoL(key) {
    const m = this.mm, mk = m && 'L' + key; let A = m && m.get(mk); if (A) return A; A = [];
    for (const p of [0, 1]) for (const l of FLD) { const s = this.at(p, l); if (!s || s.set) continue; for (const c of s.un.length ? [s.c, ...s.un] : [s.c]) { if (!s.gfx && !nfo(this.d(c)).au.includes(key)) continue; for (const f of this.fxs(c)) if (f.ty === 'auto' && this.inZone(f.z, l)) { const S = f.steps.filter(k => k.a === key); if (S.length) A.push([f, S, s, c, c === s.c ? p : c.o]); } } }
    if (m) m.set(mk, A); return A;
  }
  stat(p, l, key) {
    const s = this.at(p, l), at = { p, l }; let v = 0; if (!s || s.set) return 0; if (this.deep > 1) return 0; this.deep = (this.deep || 0) + 1; // 「パワー◯以上がいる場合」どうしで堂々めぐりしないように
    this.autos((k, x, h, c) => { if (k.a !== key) return; const F = parseF(k.f); if (F.me ? c === s.c : F.host ? h === s && c !== s.c && this.hit(s.c, { ...F, host: 0 }, x, at) : (F.any || (F.o ? p !== x.p : p === x.p)) && this.hit(s.c, F, x, at)) v += k.n === '' ? 1 : this.num(k.n, x); }, key);
    this.deep--; return v;
  }
  /* 「◯になる」の常時（rset・lset）。いちばん後の1つ。なければ null */
  fix(p, l, key) {
    if (!this.hasFix(key) || this.deep > 1) return null; const s = this.at(p, l), at = { p, l }; let v = null; this.deep = (this.deep || 0) + 1;
    this.autos((k, x, h, c) => { if (k.a !== key) return; const F = parseF(k.f); if (F.me ? c === s.c : F.host ? h === s && c !== s.c : (F.o ? p !== x.p : p === x.p) && this.hit(s.c, F, x, at)) v = this.num(k.n, x); }, key); this.deep--; return v;
  }
  hasFix(key) { if (!this.mm) return this.hasFix0(key); let v = this.mm.get(key); if (v === undefined) this.mm.set(key, (v = this.hasFix0(key))); return v; }
  hasFix0(key) { for (let p = 0; p < 2; p++) { const L = this.P[p].line; for (let l = 0; l < L.length; l++) { const s = L[l]; if (!s || s.set) continue; if (s.gfx || nfo(this.d(s.c)).au.includes(key)) return true; for (const u of s.un) if (nfo(this.d(u)).au.includes(key)) return true; } } return false; } // 毎回ぜんぶ調べないように
  memo(k, fn) { if (!this.mm || this.deep || this.ad) return fn(); let v = this.mm.get(k); if (v === undefined) this.mm.set(k, (v = fn())); return v; }
  pw(p, l) { return this.mm ? this.memo(p * 10 + l, () => this.pw0(p, l)) : this.pw0(p, l); }
  rg(p, l) { return this.mm ? this.memo(20 + p * 10 + l, () => this.rg0(p, l)) : this.rg0(p, l); }
  lv(p, l) { return this.mm ? this.memo(40 + p * 10 + l, () => this.lv0(p, l)) : this.lv0(p, l); }
  pw0(p, l) { const s = this.ch(p, l); return s ? Math.max(0, this.d(s.c).pow + (s.tmp.pow || 0) + this.stat(p, l, 'spow') + this.perun(p, l)) : 0; }
  perun(p, l) { if (!this.hasFix('sperun')) return 0; const s = this.at(p, l), at = { p, l }; let v = 0; this.autos((k, x) => { if (k.a !== 'sperun') return; const F = parseF(k.f); if (F.o ? p !== x.p : p === x.p) v += this.num(k.n, x) * s.un.filter(u => this.hit(u, { ...F, o: 0 }, x)).length; }, 'sperun'); return v; }
  rg0(p, l) { const s = this.ch(p, l); if (!s) return 0; const b = this.fix(p, l, 'rset') ?? s.tmp.rset; return Math.max(0, (b ?? this.d(s.c).rg) + (s.tmp.rng || 0) + this.stat(p, l, 'srng')); }
  lv0(p, l) { const s = this.at(p, l); return !s ? 0 : s.set ? 1 : Math.max(0, (this.fix(p, l, 'lset') ?? this.d(s.c).cost) + (s.tmp.lv || 0) + this.stat(p, l, 'slv')); }
  /* 手札のカードのレベル（「手札のこのカードはLv-2」） */
  hlv(p, c) { let v = this.d(c).cost; for (const f of parseFx(this.d(c).fx)) if (f.ty === 'auto' && f.z === 'hand') { const x = this.setX(f, { p, c }); if (this.ok(f, x)) for (const k of f.steps) if (k.a === 'slv') v += this.num(k.n, x); } return Math.max(0, v); }
  hcan(p, c, key) { return parseFx(this.d(c).fx).some(f => f.ty === 'auto' && f.z === 'hand' && f.steps.some(k => k.a === key) && this.ok(f, this.setX(f, { p, c }))); }
  isCounter(p, c) { return this.hkw(c, 'COUNTER') || this.hcan(p, c, 'skwCOUNTER') || this.giveCounter(p, c); }
  giveCounter(p, c) { let r = false; if (this.hasFix('sctr')) this.autos((k, x) => { if (k.a === 'sctr' && x.p === p && this.hit(c, parseF(k.f), x)) r = true; }, 'sctr'); return r; }
  dist(p, l, l2) { let v = distOf(l, l2); if (this.hasFix('near')) { const at = { p: 1 - p, l: l2 }, t = this.at(1 - p, l2); this.autos((k, x, h) => { if (k.a !== 'near') return; const F = { ...parseF(k.f), o: 0 }; if (h === this.at(p, l) && x.p === p && t && this.hit(t.c, F, x, at)) v = +k.n; if (h === t && x.p !== p && this.at(p, l) && this.hit(this.at(p, l).c, F, x, { p, l })) v = +k.n; }, 'near'); } return v; }
  kw(p, l, k) { const s = this.ch(p, l); return !!s && !(k === 'BLOCK' && s.tmp.lost) && (this.fxs(s.c).some(f => f.ty === 'kw' && f.a === k) || !!s.tmp['kw' + k] || this.stat(p, l, 'skw' + k) > 0); }
  hkw(c, k) { return parseFx(this.d(c).fx).some(f => f.ty === 'kw' && f.a === k); }

  /* ---- 効果の発動 ---- */
  // カード c 自身の「いつ」。l … その時にいた場所（なければ場所は見ない）
  async fire(t, p, c, more = {}, l = null) {
    if (this.depth > 10) return;
    for (const [i, f] of this.fxs(c).entries()) if (f.ty === 'trig' && f.t === t && (l === null || !['battle', 'base', 'front', 'wing', 'back'].includes(f.z) || this.inZone(f.z, l)) && (!f.tf || t !== 'att' || this.isIt(more.it, parseF(f.tf), { p, c }))) await this.runFx(f, { p, c, it: null, ...more }, c.u + ':' + i);
  }
  // 「自分の○○が」「相手の○○が」。c … できごとの起きたカード（持ち主側 p）
  gfxOn(c) { const a = this.find(c); return !!a && !!this.at(a.p, a.l).gfx; }
  async fireAll(t, p, c, at, more = {}) {
    if (this.depth > 10) return;
    for (const q of this.order()) { const w = (q === p ? 'o' : 'p') + t, P = this.P[q];
      for (const [z, L] of [['field', this.srcs(q)], ['hand', P.hand.slice()], ['retreat', P.grave.slice()], ['void', P.void.slice()]]) for (const s of L) { if (!nfo(this.d(s)).tr.includes(w) && (z !== 'field' || !this.gfxOn(s))) continue; for (const [i, f] of this.fxs(s).entries()) {
        if (f.ty !== 'trig' || f.t !== w) continue; const loc = z === 'field' && this.find(s); if (z === 'field' ? !loc || !this.inZone(f.z, loc.l) : f.z !== z) continue;
        const x = { p: q, c: s, it: c, itl: this.d(c).cost, ...more }; if (!this.hit(c, parseF(f.tf), x, at && this.at(at.p, at.l)?.c === c ? at : null)) continue; await this.runFx(f, x, s.u + ':' + i);
      } } }
  }
  async turnFire(t, p) { for (const c of this.srcs(p)) { const a = this.find(c); if (a) await this.fire(t, p, c, {}, a.l); } }
  /* もう使ったか。「起動がもう1回できる」（tmp.actx）があれば、その分だけ使える */
  isUsed(f, key, c) { if (!f.once || !this.once.has(key)) return false; const a = f.ty === 'acti' && this.find(c), s = a && !a.un && this.at(a.p, a.l); return !(s && s.tmp.actx > 0); }
  used(f, key) { const c = this.by?.c, a = f.ty === 'acti' && this.once.has(key) && c && this.find(c), s = a && !a.un && this.at(a.p, a.l); if (s && s.tmp.actx > 0) { s.tmp.actx--; return true; } return f.once > 1 && !this.once.has(key + '#') ? this.once.add(key + '#') : this.once.add(key); }
  /* 両方のプレイヤーのどちらかで起きたことを、自分側の「いつ」として知らせる（t … 自分の側、対象なし） */
  async tell(t, p, more = {}) { if (this.depth > 10) return; for (const c of [...this.srcs(p), ...this.P[p].hand.filter(c => hasKey(this.d(c), '.' + t))]) { const a = this.find(c); for (const [i, f] of this.fxs(c).entries()) if (f.ty === 'trig' && f.t === t && (a ? this.inZone(f.z, a.l) : f.z === 'hand')) await this.runFx(f, { p, c, it: null, ...more }, c.u + ':' + i); } }
  async runFx(f, x, key) {
    if (this.isUsed(f, key, x.c)) return false; x.key = key; const by0 = this.by; x.by = by0; x.ev = x.it; this.by = { p: x.p, c: x.c }; try { return await this.runFx1(f, x, key); } finally { this.by = by0; }
  }
  async runFx1(f, x, key) {
    this.setX(f, x); if (!this.ok(f, x)) return false;
    const k0 = f.steps[0]; if (['hand', 'retreat', 'void'].includes(f.z) && !this.can(k0, x)) return false;
    if (f.once && !k0.may) this.used(f, key); let cnt = !!(f.once && !k0.may);
    this.depth++; let ok = true, did = false;
    for (const [i, k] of f.steps.entries()) {
      if (k.sep === '/' && !ok) continue; const n = this.log.length; x.okp = ok; ok = await this.step(k, x); if (CONDN[k.a] && !['evt', 'ifno'].includes(k.a)) x.br = ok; if (ok && !did && !CONDN[k.a] && !QUIET.includes(k.a)) { did = true; if (f.once && !cnt) { cnt = true; this.used(f, key); } { const t = `${this.nm(x.c)}の効果`; this.log.splice(n, 0, { t, p: x.p, r: this.round, c: cnLinks(t) }); } await this.ev('note', { m: `${this.nm(x.c)}の効果` }); }
      if (f.x && XLIVE.includes(readTok(f.x).a)) this.setX(f, x); if (i < f.steps.length - 1 || ok) await this.sweep();
    }
    this.depth--; await this.ev('fx'); return did;
  }
  lab(p, l) { const s = this.at(p, l); return { k: 'line', p, l, c: s.c, label: s.set ? 'セットカード' : `${this.d(s.c).n}（${this.pw(p, l)}）` }; }
  /* その効果を受けないか（simm。l4＝Lv4以下のキャラの効果、o.eX＝相手のLvXのカードの効果） */
  immune(p, l, x) {
    if (!this.hasFix('simm')) return false; const s = this.at(p, l); if (!s || s.set) return false; const src = this.find(x.c), sl = src && !src.un ? this.lv(src.p, src.l) : this.d(x.c).cost; let r = false;
    this.autos((k, y, h, c) => { if (k.a !== 'simm' || h !== s || (k.n === '' && c !== s.c) || (k.n !== '' && c === s.c)) return; const F = parseF(k.f), N = v => this.num(v, y); if (F.o && y.p === x.p) return; if ((F.l == null || sl <= N(F.l)) && (F.e == null || sl === N(F.e))) r = true; }, 'simm'); return r;
  }
  has(p, l, key) { const s = this.at(p, l); return !!s && !s.set && (!!s.tmp[key.slice(1)] || (this.hasFix(key) && this.stat(p, l, key) > 0)); } // 「攻撃できない」などの常時
  // 場のカードを選ぶ → [{p,l,c}]
  async pick(k, x, text, bad = '') {
    const F = parseF(k.f), q = F.o ? 1 - x.p : x.p, by = F.w ? 1 - x.p : x.p;
    if (F.me || F.it || F.host) { const at = this.find(F.it ? x.it : x.c); if (at && !F.me && this.immune(at.p, at.l, x)) return []; if (at && k.may && !(await this.yes(k, x, `${this.nm(this.at(at.p, at.l).c)}：${text.replace('を選んでください', '')}：しますか？`))) return []; return at && (F.host ? at.un : !at.un) ? [{ p: at.p, l: at.l, c: this.at(at.p, at.l).c }] : []; }
    const list = () => (F.any ? [0, 1] : [q]).flatMap(r => this.field(r, F, x).filter(l => !this.immune(r, l, x)).map(l => this.lab(r, l))); if (F.a) return k.may && !(await this.yes(k, x, text)) ? [] : list();
    const out = [], max = F.n || 1;
    while (out.length < max) {
      const L = list().filter(o => !out.some(y => y.c === o.c)); if (!L.length) break; const t = `${this.nm(x.c)}：${text}${max > 1 ? `（あと${max - out.length}枚）` : ''}`;
      const o = F.u && out.length ? await this.may(by, 'tgt', t, L, 'ここまで', { bad, up: 1 }) : k.may && !out.length ? await this.may(by, 'tgt', t, L, 'しない', { bad }) : await this.ask(by, 'tgt', t, L, { bad, force: L.length > 1 }); if (!o) break; out.push(o);
    }
    return out;
  }
  // 手札・リトリートなどのカードを選ぶ → カードの並び
  async pickC(p, pool, F, k, x, text, max = 1, may = k.may) {
    const out = []; if (F.a && !F.u && max === 99) { const L = pool.filter(c => this.hit(c, F, x)); return L.length && may && !(await this.yes({ ...k, may: 1 }, x, `${text.replace('を選んでください', '')}：全部（${L.length}枚）しますか？`)) ? [] : L; }
    while (out.length < max) {
      const L = this.ext(pool.filter(c => !out.includes(c) && this.hit(c, F, x) && !(F.df && out.some(o => this.d(o).n === this.d(c).n))), F, c => this.d(c).cost, c => this.d(c).pow).map(c => ({ k: pool === this.P[p].hand ? 'hand' : 'card', u: c.u, c, label: this.d(c).n })); if (!L.length) break;
      const t = `${this.nm(x.c)}：${text}${max > 1 ? `（あと${max - out.length}枚）` : ''}`, o = F.u && out.length ? await this.may(p, 'card', t, L, 'ここまで', { bad: k.a, up: 1 }) : may && !out.length ? await this.may(p, 'card', t, L, 'しない', { bad: k.a }) : await this.ask(p, 'card', t, L, { bad: k.a, force: L.length > 1 }); if (!o) break; out.push(o.c);
    }
    return out;
  }
  async yes(k, x, text) { return !k.may || (await this.ask(x.p, 'yn', `${this.nm(x.c)}：${text}`, [{ k: 'yes', label: 'する' }, { k: 'no', label: 'しない' }], { bad: k.a })).k === 'yes'; }
  /* 動きの1つ目ができるか（できない起動をボタンに出さない・手札の誘発で聞かない） */
  can(k, x) {
    const F = parseF(k.f), P = this.P[x.p], n = this.num(k.n || 1, x), any = f => this.field(f.o ? 1 - x.p : x.p, f, x).length > 0, at = this.find(x.c), z = F.b ? 'b' : F.s ? 's' : F.lF ? 'f' : F.lW ? 'w' : '';
    switch (k.a) {
      case 'disc': return P.hand.filter(c => this.hit(c, { ...F, A: 1 }, x)).length >= n; case 'odisc': return this.P[1 - x.p].hand.length > 0;
      case 'sum': return P.hand.some(c => this.hit(c, { ...F, b: 0, s: 0 }, x) && this.uniOk(x.p, c)) && this.spots(x.p, z).length > 0; case 'sumre': case 'sumvo': return P[k.a === 'sumre' ? 'grave' : 'void'].some(c => this.hit(c, { ...F, b: 0, s: 0 }, x) && this.uniOk(x.p, c)) && this.spots(x.p, z).length > 0;
      case 'rec': return P.grave.some(c => this.hit(c, F, x)); case 'recvo': return P.void.some(c => this.hit(c, F, x)); case 'pgr': return this.P[F.o ? 1 - x.p : x.p].grave.some(c => this.hit(c, { ...F, o: 0 }, x));
      case 'selfin': return this.spots(x.p, z).length > 0 && this.uniOk(x.p, x.c); case 'mvself': return !!at && !at.un && this.free(at.p, isB(at.l) ? 's' : 'b').length > 0; case 'setdeck': case 'sethand': return this.free(x.p, 's').length > 0;
      case 'attach': return F.it ? !!x.it : (F.any ? [0, 1] : [F.o ? 1 - x.p : x.p]).some(r => this.field(r, F, x).some(l => this.at(r, l).c !== x.c)); case 'gives': return !!at && this.free(1 - at.p, 's').length > 0;
      case 'pself': case 'setme': return true; case 'sel': case 'react': case 'soft': case 'ret': case 'prune': case 'hand': case 'more': case 'rto': case 'lost': case 'blank': case 'nomv': case 'mvback': case 'attof': if (F.me) return !!at && !at.un; if (F.it) return !!x.it; if (F.host) return !!at?.un; return F.any ? any({ ...F, o: 0 }) || any({ ...F, o: 1 }) : any(F);
      case 'selvo': return P.void.some(c => this.hit(c, F, x)); case 'selfo': return this.spots(1 - x.p, z).length > 0; case 'revme': return true; case 'setre': return this.free(x.p, 's').length > 0 && P.grave.some(c => this.hit(c, F, x)); case 'swup': return this.field(x.p, F, x).some(l => P.hand.some(h => this.d(h).cost === this.lv(x.p, l) + 1)); case 'swre': return !!at && !at.un && P.grave.some(c => this.hit(c, F, x)); case 'sumor': return this.P[1 - x.p].grave.some(c => this.hit(c, { ...F, b: 0, s: 0 }, x)) && this.spots(x.p, z).length > 0; case 'attmv': return !!at && !at.un && this.srcs(x.p).some(c => this.find(c).un);
      case 'bself': case 'tself': return true; case 'swh': return any(F); case 'swf': return !!at?.un; case 'swun': return !!at && !at.un && this.at(at.p, at.l).un.some(c => this.hit(c, F, x)); case 'attre': return P.grave.some(c => this.hit(c, F, x)); case 'atthd': return P.hand.some(c => c !== x.c && this.hit(c, F, x)); case 'attor': return this.P[1 - x.p].grave.length > 0; case 'atthdto': return P.hand.some(c => c !== x.c && this.hit(c, F, x)) && this.field(x.p, {}, x).length > 0;
      case 'botre': case 'topre': return P.grave.filter(c => this.hit(c, F, x)).length >= (F.a ? 1 : F.n || 1); case 'botvo': case 'topvo': case 'vore': return P.void.filter(c => this.hit(c, F, x)).length >= (F.a ? 1 : F.n || 1); case 'bothd': return P.hand.length >= n; case 'phd': case 'revh': return P.hand.some(c => (k.a === 'revh' || c !== x.c) && this.hit(c, F, x)); case 'revo': case 'ohide': case 'ohider': return this.P[1 - x.p].hand.length > 0;
      case 'showset': return this.field(x.p, { t: 1, s: 1 }, x).length > 0; case 'oretset': case 'oprset': return this.field(1 - x.p, { t: 1, s: 1 }, x).length > 0; case 'punun': case 'retall': case 'unb': case 'uns': return !!at && this.at(at.p, at.l).un.some(c => this.hit(c, F, x)); case 'gain': return F.U ? !!at && this.at(at.p, at.l).un.length > 0 : P.grave.some(c => this.hit(c, F, x)); case 'mvx': return (F.any ? [0, 1] : [F.o ? 1 - x.p : x.p]).some(r => this.field(r, F, x).some(l => this.free(r, isB(l) ? 's' : 'b').length)); case 'swhd': return P.hand.some(c => this.hit(c, F, x)) && !!this.ch(x.p, 0); case 'cover': case 'flip': case 'bot': return F.me || F.it ? true : any(F);
      case 'mvb': case 'mvs': if (F.me) return true; return any(F) && this.free(F.o ? 1 - x.p : x.p, k.a[2]).length > 0;
    }
    if (F.me) return !!at || k.a === 'selfdisc'; if (F.it) return !!x.it; if (F.host) return !!at?.un;
    return ['pow', 'rng', 'lv', 'again', 'noatk'].includes(k.a) || /^kw/.test(k.a) ? (F.any ? any({ ...F, o: 0 }) || any({ ...F, o: 1 }) : any(F)) : true;
  }
  // 動きを1つ行う。できたら true（「そうした場合」の判定に使う）
  async step(k, x) {
    const { p, c } = x, q = 1 - p, P = this.P[p], O = this.P[q], n = Math.abs(this.num(k.n || 1, x)), v = this.num(k.n, x), F = parseF(k.f), T = (t, b) => this.pick(k, x, t, b), it = L => { if (L.length) { x.it = L[L.length - 1].c; } return L.length > 0; }, z = F.b ? 'b' : F.s ? 's' : F.lF ? 'f' : F.lW ? 'w' : '';
    if (CONDN[k.a]) return this.cond(k, x);
    if (/^kw/.test(k.a)) { const L = await T(`【${KWN[k.a.slice(2)]}】を得るキャラを選んでください`); for (const o of L) { this.at(o.p, o.l).tmp[k.a] = 1; this.say(`${this.nm(o.c)}：このターン中、【${KWN[k.a.slice(2)]}】`, o.p); } return it(L); }
    switch (k.a) {
      case 'pow': case 'rng': case 'lv': { const w = { pow: 'パワー', rng: 'レンジ', lv: 'レベル' }[k.a], L = await T(`${w}${v < 0 ? '' : '+'}${v}するキャラを選んでください`, v < 0 ? (k.a === 'pow' ? 'dmg' + -v : 'weak') : ''); const E = []; for (const o of L) { const s = this.at(o.p, o.l); if (!s || s.set) continue; let w1 = v; if (k.a === 'pow' && v < 0) { if (this.has(o.p, o.l, 'sdbl')) w1 *= 2; w1 -= s.tmp.soft || 0; w1 = Math.min(0, w1 + this.stat(o.p, o.l, 'cut')); } if (!w1) continue; s.tmp[k.a] = (s.tmp[k.a] || 0) + w1; E.push([o, w1]); this.say(`${this.nm(o.c)}の${w}${w1 < 0 ? '' : '+'}${w1}`, o.p); }
        for (const [o, d] of E) { const m = { d: Math.abs(d) }, at = { p: o.p, l: o.l }; if (this.at(o.p, o.l)?.c !== o.c) continue; if (d > 0 && k.a !== 'lv') { if (k.a === 'pow') await this.fire('up', o.p, o.c, m, o.l); await this.fireAll('up', o.p, o.c, at, m); } if (d < 0 && k.a === 'pow') await this.fireAll('dn', o.p, o.c, at, m); } return it(L); }
      case 'again': { const L = await T('2回目の攻撃ができるキャラを選んでください'); for (const o of L) { this.at(o.p, o.l).tmp.again = n; this.say(`${this.nm(o.c)}：このターン、2回目の攻撃ができる${n === 1 ? '（キャラだけ）' : ''}`, o.p); } return it(L); }
      case 'noatk': { const L = await T('攻撃できなくするキャラを選んでください', 'weak'); for (const o of L) { this.at(o.p, o.l).tmp.noatk = 1; this.say(`${this.nm(o.c)}：このターン中、攻撃できない`, o.p); } return it(L); }
      case 'ret': case 'prune': case 'hand': { const L = await T({ ret: 'リトリートするカードを選んでください', prune: 'ヴォイドへ送るカードを選んでください', hand: '手札に戻すカードを選んでください' }[k.a], 'kill'); if (L.length) x.itl = this.lv(L[0].p, L[0].l); x.cnt = L.length; x.sumlv = L.reduce((t, o) => t + this.lv(o.p, o.l), 0); x.acc = (x.acc || 0) + x.sumlv; x.moved = L.map(o => o.c); it(L); for (const o of L) await this.leave(o.p, o.l, { ret: 'grave', prune: 'void', hand: 'hand' }[k.a]); return L.length > 0; }
      case 'mvb': case 'mvs': { const L = await T(`${k.a === 'mvb' ? 'バトル' : 'ベース'}へ移すキャラを選んでください`, k.a === 'mvs' ? 'kill' : ''); let r = false; for (const o of L) if (await this.move(o.p, o.l, k.a[2], p)) r = true; it(L); return r; }
      case 'mvself': { const at = this.find(c); if (!at || at.un || !this.can(k, x) || !(await this.yes(k, x, 'このカードを移しますか？'))) return false; return this.move(at.p, at.l, isB(at.l) ? 's' : 'b', p); }
      case 'gives': { const at = this.find(c), l2 = at && this.free(1 - at.p, 's')[0]; if (!at || at.un || l2 === undefined || !(await this.yes(k, x, 'このカードを相手のベースへ移しますか？'))) return false; const s = this.at(at.p, at.l); this.P[at.p].line[at.l] = null; this.P[1 - at.p].line[l2] = s; s.in = this.round; this.say(`${this.nm(c)}を${this.names[1 - at.p]}のベースへ移した`, p); await this.ev('place', {}); return true; }
      case 'attach': {
        const L = (await this.pick({ ...k, f: k.f }, { ...x }, 'このカードを付けるキャラを選んでください')).filter(o => o.c !== c); if (!L.length) return false; const s = this.at(L[0].p, L[0].l), at = this.find(c);
        if (at) { const h = this.at(at.p, at.l); if (at.un) this.take(h.un, c); else { this.P[at.p].line[at.l] = null; s.un.push(...h.un); } } else for (const R of this.P) { this.take(R.hand, c); this.take(R.grave, c); this.take(R.void, c); }
        await this.glue(p, c, s); x.it = s.c; return true;
      }
      case 'draw': if (!(await this.yes(k, x, `${n}枚引きますか？`))) return false; return this.draw(p, n) > 0;
      case 'selfdisc': if (!P.hand.includes(c) || !(await this.yes(k, x, 'このカードを手札から捨てますか？'))) return false; this.take(P.hand, c); P.grave.push(c); this.say(`${this.names[p]}：${this.nm(c)}を捨てた`, p); await this.gone(p, [c]); return true;
      case 'disc': { const m = Math.min(n, P.hand.length); if (n < 99 && P.hand.filter(h => this.hit(h, { ...F, A: 1 }, x)).length < n) return false; if (!m) return false; const L = n >= 99 ? P.hand.slice() : await this.pickC(p, P.hand, { ...F, A: 1 }, k, x, F.V ? 'ヴォイドへ送る手札を選んでください' : '捨てる手札を選んでください', m); if (!L.length) return false; x.cnt = L.length; x.moved = L; for (const h of L) { this.take(P.hand, h); P[F.V ? 'void' : 'grave'].push(h); } x.it = L[L.length - 1]; x.itl = this.d(L[0]).cost; x.sumlv = L.reduce((t, h) => t + this.d(h).cost, 0); this.say(`${this.names[p]}：${L.map(h => this.nm(h)).join('')}を${F.V ? 'ヴォイドへ送った' : '捨てた'}`, p); await this.gone(p, L, !!F.V); return true; }
      case 'odisc': { let r = false; for (let i = 0; i < n && O.hand.length; i++) { const o = await this.ask(q, 'card', `${this.nm(c)}：捨てる手札を選んでください`, O.hand.map(h => ({ k: 'hand', u: h.u, c: h, label: this.d(h).n })), { bad: 'disc' }); O.grave.push(this.take(O.hand, o.c)); r = true; this.say(`${this.names[q]}：${this.nm(o.c)}を捨てた`, q); await this.gone(q, [o.c]); } return r; }
      case 'mill': case 'omill': { const r = k.a === 'mill' ? p : q, R = this.P[r], w = F.V ? 'ヴォイド' : 'リトリート'; if (!(await this.yes(k, x, `デッキの${F.D ? '下' : '上'}から${n}枚を${w}に置きますか？`))) return false; const L = F.D ? R.deck.splice(0, n) : R.deck.splice(-n).reverse(); R[F.V ? 'void' : 'grave'].push(...L); if (L.length) { x.it = L[0]; x.itl = this.d(L[0]).cost; x.sumlv = L.reduce((t, h) => t + this.d(h).cost, 0); this.say(`${this.names[r]}：デッキの${F.D ? '下' : '上'}から${L.map(t => this.nm(t)).join('')}を${w}へ`, r); } this.deckOut(); await this.gone(r, L, !!F.V); return L.length > 0; }
      case 'pgr': { const r = F.o ? q : p, R = this.P[r], L = await this.pickC(p, R.grave, { ...F, o: 0 }, k, x, `${F.o ? '相手' : '自分'}のリトリートから、ヴォイドへ送るカードを選んでください`, F.a ? 99 : F.n || 1); for (const h of L) { this.take(R.grave, h); R.void.push(h); this.say(`${this.names[r]}のリトリートの${this.nm(h)}をヴォイドへ`, r); x.it = h; x.itl = this.d(h).cost; } for (const h of L) { await this.fire('void', r, h); await this.fire('vany', r, h); await this.fireAll('void', r, h); } return L.length > 0; }
      case 'rec': case 'recvo': { const pool = k.a === 'rec' ? P.grave : P.void, L = await this.pickC(p, pool, F, k, x, '手札に加えるカードを選んでください', F.n || 1); if (!L.length && !k.may) return false; for (const h of L) { this.take(pool, h); P.hand.push(h); this.say(`${this.names[p]}：${this.nm(h)}を手札に加えた`, p); x.it = h; } return L.length > 0; }
      case 'sum': case 'sumre': case 'sumvo': {
        const pool = { sum: P.hand, sumre: P.grave, sumvo: P.void }[k.a]; let r = false;
        for (let i = 0; i < (F.n || 1) && this.spots(p, z).length; i++) { const L = await this.pickC(p, pool.filter(h => this.uniOk(p, h)), { ...F, b: 0, s: 0 }, k, x, '場に置くキャラを選んでください', 1, k.may || i > 0); if (!L.length) break; const l = await this.spot(p, L[0], z); this.take(pool, L[0]); r = true; x.it = L[0]; await this.put(p, L[0], l, null, { fx: 1, from: k.a }); } return r;
      }
      case 'selfin': { if (!this.can(k, x) || this.find(c) || !(await this.yes(k, x, `このカードを${{ b: 'バトル', s: 'ベース', f: 'フロント', w: 'ウィング' }[z] || 'フィールド'}に置きますか？`))) return false; const pool = [P.hand, P.grave, P.void].find(L => L.includes(c)); if (!pool) return false; const l = await this.spot(p, c, z); this.take(pool, c); await this.put(p, c, l, null, { fx: 1, self: 1, from: pool === P.grave ? 'sumre' : '' }); return true; }
      case 'setdeck': { let r = false; if (!(await this.yes(k, x, 'デッキの上のカードを裏向きでベースに置きますか？'))) return false; for (let i = 0; i < n && this.free(p, 's').length && P.deck.length; i++) { this.setAt(p, P.deck.pop()); r = true; } if (r) this.say(`${this.names[p]}：デッキの上のカードをベースにセットした`, p); this.deckOut(); return r; }
      case 'sethand': { if (!this.free(p, 's').length) return false; const L = await this.pickC(p, P.hand, F, k, x, '裏向きで置くカードを選んでください'); for (const h of L) { this.take(P.hand, h); this.setAt(p, h); this.say(`${this.names[p]}：手札から1枚セットした`, p); } return L.length > 0; }
      case 'setme': { const t = F.me ? c : x.it, at = this.find(t), o = t && t.o; if (!t || !this.free(p, 's').length || !(await this.yes(k, x, `${this.nm(t)}を裏向きでベースに置きますか？`))) return false; if (at) { const s = this.at(at.p, at.l); this.P[at.p].line[at.l] = null; this.P[o].grave.push(...s.un); } else { const R = this.P[o]; if (![R.grave, R.hand, R.void].some(L => L.includes(t) && this.take(L, t))) return false; } this.setAt(p, t); this.say(`${this.nm(t)}を裏向きでベースに置いた`, p); return true; }
      case 'point': await this.point(p, n); return true;
      case 'shuffle': this.shuffle(P.deck); return true;
    }
    return this.more(k, x, F, T, it, z);
  }

  /* 付ける：c を s に。付けた時（att）・付いた時（got）を知らせる */
  async glue(p, c, s) { s.un.push(c); this.say(`${this.nm(c)}を${this.nm(s.c)}に付けた`, p); await this.ev('place', {}); const h = this.find(s.c); if (!h) return; await this.fire('att', p, c, { it: s.c }, h.l); if (this.at(h.p, h.l) === s) await this.fire('got', h.p, s.c, { it: c }, h.l); }
  /* 効果で手札やデッキから捨てられた・ヴォイドへ送られた時 */
  async gone(p, L, v) { for (const c of L) { if (v) { if (this.P[p].void.includes(c)) { await this.fire('vany', p, c); await this.fireAll('void', p, c); } } else if (this.P[p].grave.includes(c)) await this.fire('dis', p, c); } }
  /* どこにあっても抜き出す（場・付いている・手札・リトリート・ヴォイド・デッキ）。場にいた時の場所を返す */
  pull(c) { const at = this.find(c); if (at) { const s = this.at(at.p, at.l); if (at.un) this.take(s.un, c); else { this.P[at.p].line[at.l] = null; for (const u of s.un) this.P[u.o].grave.push(u); } return at; } for (const R of this.P) for (const z of ['hand', 'grave', 'void', 'deck']) if (R[z].includes(c)) { this.take(R[z], c); return { z }; } return null; }
  /* 場のキャラを、ほかのカードに入れかえる（場所はそのまま）。前のキャラは to へ */
  async swapIn(p, l, c, to) { const s = this.at(p, l), old = s.c; this.pull(c); this.P[p].line[l] = null; for (const u of s.un) if (u !== c) this.P[u.o].grave.push(u); if (to !== 'un') this.P[old.o][to].push(old); this.say(`${this.nm(old)}と${this.nm(c)}を入れ替えた`, p); await this.put(p, c, l, null, { fx: 1, from: to === 'grave' ? 'sumre' : '' }); return true; }
  async more(k, x, F, T, it, z) {
    const { p, c } = x, q = 1 - p, P = this.P[p], O = this.P[q], n = Math.abs(this.num(k.n || 1, x)), at = this.find(c), yes = t => this.yes(k, x, t), rnd = L => L[Math.floor(this.rand() * L.length)], own = t => this.P[t.o];
    const toC = async (pool, text, to, top, max = F.a ? 99 : F.n || 1) => { const L = await this.pickC(p, pool, F, k, x, text, max); for (const h of L) { this.take(pool, h); if (to === 'deck') own(h).deck[top ? 'push' : 'unshift'](h); else own(h)[to].push(h); x.it = h; x.itl = this.d(h).cost; this.say(`${this.names[p]}：${this.nm(h)}を${to === 'deck' ? `デッキの${top ? '上' : '下'}に戻した` : to === 'void' ? 'ヴォイドへ送った' : 'リトリートに置いた'}`, p); } if (L.length && to === 'deck' && !top) await this.tell('obot', p); if (L.length && to === 'void') await this.gone(p, L, true); return L.length > 0; };
    const itAt = () => (x.it ? this.find(x.it) : null);
    switch (k.a) {
      case 'sel': { const L = await T('選んでください'); if (L.length) x.itl = this.lv(L[0].p, L[0].l); return it(L); } case 'selvo': { const L = await this.pickC(p, P.void, F, k, x, '選んでください'); if (L.length) { x.it = L[0]; x.itl = this.d(L[0]).cost; } return L.length > 0; }
      case 'selfo': { const pool = [P.hand, P.grave, P.void].find(L => L.includes(c)), L = this.spots(q, z); if (!pool || !L.length || !(await yes(`このカードを相手の${z === 'b' ? 'バトル' : 'ベース'}に置きますか？`))) return false; const l = L.length > 1 ? (await this.ask(p, 'spot', `${this.nm(c)}を置く場所を選んでください`, L.map(l => ({ k: 'slot', p: q, l, label: locN(l) })), { bad: 'give', ent: c.id })).l : L[0]; this.take(pool, c); await this.put(q, c, l, null, { fx: 1, self: 1 }); return true; }
      case 'mvin': { const L = (F.it ? [itAt()] : [at]).filter(b => b && !b.un && isB(b.l)), b = L[0], E = b ? this.free(b.p, 'b') : []; if (!E.length || this.has(b.p, b.l, 'snomv') || !(await yes('そのキャラをバトルの空いている場所へ移しますか？'))) return false; const l2 = (await this.ask(p, 'spot', '移る場所を選んでください', E.map(l => ({ k: 'slot', p: b.p, l, label: locN(l) })))).l, A = this.P[b.p].line; A[l2] = A[b.l]; A[b.l] = null; this.say(`${this.nm(A[l2].c)}が${locN(l2)}へ`, p); await this.ev('place', { p: b.p, l: l2 }); return true; }
      case 'swup': { const C = this.field(p, F, x).filter(l => P.hand.some(h => this.d(h).cost === this.lv(p, l) + 1)).map(l => this.lab(p, l)); if (!C.length) return false; const o = k.may ? await this.may(p, 'tgt', `${this.nm(c)}：入れ替えるキャラを選んでください`, C) : await this.ask(p, 'tgt', `${this.nm(c)}：入れ替えるキャラを選んでください`, C); if (!o) return false; const v = this.lv(p, o.l), L = await this.pickC(p, P.hand.filter(h => this.d(h).cost === v + 1), {}, { ...k, may: false }, x, '手札から出すキャラを選んでください', 1, false); if (!L.length) return false; return this.swapIn(p, o.l, L[0], 'hand'); }
      case 'setre': { const m = Math.min(F.a ? 99 : F.n || 1, this.free(p, 's').length), it0 = x.itl; if (!m) return false; const L = await this.pickC(p, P.grave, F, k, x, '裏向きでベースに置くカードを選んでください', m); x.itl = it0; for (const h of L) { this.take(P.grave, h); this.setAt(p, h); x.it = h; this.say(`${this.names[p]}：リトリートの${this.nm(h)}を裏向きでベースに置いた`, p); } return L.length > 0; }
      case 'toppair': { const C = this.field(p, { b: 1 }, x).filter(l => this.field(q, { b: 1 }, x).some(m => this.lv(q, m) === this.lv(p, l))).map(l => this.lab(p, l)); if (!C.length) return false; const o = await this.may(p, 'tgt', `${this.nm(c)}：デッキの上に戻す、自分のキャラを選んでください`, C, 'しない', { bad: 'kill' }); if (!o) return false; const r = await this.ask(p, 'tgt', `${this.nm(c)}：デッキの上に戻す、相手のキャラを選んでください`, this.field(q, { b: 1 }, x).filter(m => this.lv(q, m) === this.lv(p, o.l)).map(m => this.lab(q, m)), { bad: 'kill' }); for (const u of [o.c, r.c]) { this.pull(u); own(u).deck.push(u); this.say(`${this.nm(u)}をデッキの上に戻した`, u.o); } return true; }
      case 'react': { const L = await T('起動をもう1回使えるようにするキャラを選んでください'); for (const o of L) { const t = this.at(o.p, o.l).tmp; t.actx = (t.actx || 0) + 1; this.say(`${this.nm(o.c)}：このターン、起動がもう1回使える`, o.p); } return it(L); }
      case 'soft': { const L = await T('選んでください', 'weak'); for (const o of L) { const t = this.at(o.p, o.l).tmp; t.soft = (t.soft || 0) + n; this.say(`${this.nm(o.c)}：このターン、パワーを下げる効果が${n}ふえる`, o.p); } return it(L); }
      case 'atthdit': { const b = itAt(), h = x.it; if (!b || b.un) return false; const L = await this.pickC(p, P.hand.filter(u => u !== c), F, k, x, '付けるカードを選んでください'); if (!L.length || !P.hand.includes(L[0])) return false; this.take(P.hand, L[0]); await this.glue(p, L[0], this.at(b.p, b.l)); x.it = h; return true; }
      case 'sumor': { if (!this.spots(p, z).length) return false; const L = await this.pickC(p, O.grave, { ...F, b: 0, s: 0 }, k, x, '自分の場に置く、相手のリトリートのキャラを選んでください'); if (!L.length || !this.uniOk(p, L[0])) return false; const l = await this.spot(p, L[0], z); this.take(O.grave, L[0]); x.it = L[0]; await this.put(p, L[0], l, null, { fx: 1, from: 'sumre' }); x.it = L[0]; return true; }
      case 'revme': if (!P.hand.includes(c) || !(await yes('手札のこのカードを公開しますか？'))) return false; this.say(`${this.names[p]}：手札の${this.nm(c)}を公開した`, p); await this.fire('rev', p, c); await this.tell('orev', p); return true;
      case 'attmv': { if (!at || at.un) return false; const s = this.at(at.p, at.l), T1 = BT.filter(l => this.ch(p, l) && this.at(p, l) !== s), pool = this.srcs(p).filter(u => this.find(u).un && (!s.un.includes(u) || T1.length)), L = await this.pickC(p, pool, {}, k, x, '付けかえるカードを選んでください'); if (!L.length) return false; let h = s; if (s.un.includes(L[0])) { const o = await this.ask(p, 'tgt', `${this.nm(L[0])}を付けるキャラを選んでください`, T1.map(l => this.lab(p, l))); h = this.at(o.p, o.l); } this.pull(L[0]); await this.glue(p, L[0], h); return true; }
      case 'me': x.it = c; return true; case 'aim': x.it = this.bt?.t || null; return !!x.it; case 'foe': x.it = this.bt ? this.at(this.bt.p, this.bt.l)?.c || null : null; return !!x.it; case 'winr': x.it = x.win || null; return !!x.it && !!this.find(x.it);
      case 'pself': case 'bself': case 'tself': {
        if (!(await yes(k.a === 'pself' ? 'このカードをヴォイドへ送りますか？' : `このカードをデッキの${k.a === 'tself' ? '上' : '下'}に戻しますか？`))) return false; if (at && !at.un && k.a === 'pself') { await this.leave(at.p, at.l, 'void'); return true; }
        if (!this.pull(c)) return false; if (k.a === 'pself') { own(c).void.push(c); this.say(`${this.nm(c)}をヴォイドへ送った`, p); await this.fire('vany', c.o, c); await this.fireAll('void', c.o, c); } else { own(c).deck[k.a === 'tself' ? 'push' : 'unshift'](c); this.say(`${this.nm(c)}をデッキの${k.a === 'tself' ? '上' : '下'}に戻した`, p); if (k.a === 'bself') await this.tell('obot', p); } return true;
      }
      case 'cover': { const L = await T('裏向きにするキャラを選んでください', 'weak'); for (const o of L) { const s = this.at(o.p, o.l); for (const u of s.un) own(u).grave.push(u); Object.assign(s, { set: true, un: [], tmp: {} }); this.say(`${this.nm(o.c)}を裏向きにした`, o.p); } it(L); await this.ev('place', {}); return L.length > 0; }
      case 'flip': { const L = await T('表向きにするカードを選んでください'); for (const o of L) { const s = this.at(o.p, o.l); if (!s.set && !F.a) continue; s.set = !s.set; s.tmp = {}; if (s.set) for (const u of s.un.splice(0)) own(u).grave.push(u); else s.in = this.round; this.say(`${this.nm(o.c)}を${s.set ? '裏' : '表'}向きにした`, o.p); } it(L); await this.ev('place', {}); return L.length > 0; }
      case 'showset': { const L = this.field(p, { t: 1, s: 1 }, x).map(l => ({ ...this.lab(p, l), label: this.d(this.at(p, l).c).n })); if (!L.length) return false; const o = k.may ? await this.may(p, 'tgt', `${this.nm(c)}：見せるセットカードを選んでください`, L) : await this.ask(p, 'tgt', `${this.nm(c)}：見せるセットカードを選んでください`, L, { force: true }); if (!o) return false; x.it = o.c; x.itl = this.d(o.c).cost; this.say(`${this.names[p]}：セットカード${this.nm(o.c)}を見せた`, p); return true; }
      case 'swh': { const L = await T('入れ替えるキャラを選んでください'); if (!L.length) return false; const z0 = P.hand.includes(c) ? 'hand' : P.grave.includes(c) ? 'grave' : null; if (!z0) return false; it(L); return this.swapIn(L[0].p, L[0].l, c, z0); }
      case 'swre': { if (!at || at.un) return false; const L = await this.pickC(p, P.grave, F, k, x, '入れ替えるカードを選んでください'); if (!L.length) return false; return this.swapIn(at.p, at.l, L[0], 'grave'); }
      case 'swhd': { if (!this.ch(p, 0)) return false; const L = await this.pickC(p, P.hand, F, k, x, 'フロントのキャラと入れ替えるカードを選んでください'); if (!L.length) return false; return this.swapIn(p, 0, L[0], 'hand'); }
      case 'swf': { if (!at?.un || !(await yes('付けているキャラと入れ替えますか？'))) return false; const s = this.at(at.p, at.l), h = s.c; this.take(s.un, c); s.un.push(h); s.c = c; s.tmp = {}; s.in = this.round; this.say(`${this.nm(c)}と${this.nm(h)}を入れ替えた`, p); await this.ev('place', {}); return true; }
      case 'swun': { if (!at || at.un) return false; const s = this.at(at.p, at.l), L = await this.pickC(p, s.un, F, k, x, '入れ替える、付いているカードを選んでください'); if (!L.length) return false; this.take(s.un, L[0]); s.un.push(c); s.c = L[0]; s.tmp = {}; s.in = this.round; x.it = L[0]; this.say(`${this.nm(c)}と${this.nm(L[0])}を入れ替えた`, p); await this.ev('place', {}); return true; }
      case 'swit': { const b = itAt(); if (!at || at.un || !b || b.un || b.p !== at.p || !(await yes('そのキャラと場所を入れ替えますか？'))) return false; const A = this.P[at.p].line; [A[at.l], A[b.l]] = [A[b.l], A[at.l]]; this.say(`${this.nm(c)}と${this.nm(x.it)}の場所を入れ替えた`, p); await this.ev('place', {}); return true; }
      case 'retun': { const b = itAt(), s = b && this.at(b.p, b.l), L = s ? s.un.filter(u => u !== c) : []; if (!L.length || !(await yes('そのキャラに付いているほかのカードをリトリートしますか？'))) return false; const D = k.n ? await this.pickC(p, L, {}, { ...k, may: false }, x, 'リトリートする、付いているカードを選んでください', n, false) : L; for (const u of D) { this.take(s.un, u); own(u).grave.push(u); this.say(`${this.nm(u)}をリトリートした`, p); } return true; }
      case 'punun': if (F.U) { const pool = this.srcs(p).filter(u => this.find(u).un), L = await this.pickC(p, pool, F, k, x, 'ヴォイドへ送る、付いているカードを選んでください'); for (const u of L) { this.pull(u); own(u).void.push(u); x.it = u; x.itl = this.d(u).cost; x.acc = (x.acc || 0) + x.itl; this.say(`${this.nm(u)}をヴォイドへ送った`, p); } await this.gone(p, L, true); return L.length > 0; } // falls through
      case 'retall': { if (!at) return false; const s = this.at(at.p, at.l), all = k.a === 'retall'; if (!s.un.length) return false; const L = all ? ((await yes('付いているカードをすべてリトリートしますか？')) ? s.un.slice() : []) : await this.pickC(p, s.un, F, k, x, 'ヴォイドへ送る、付いているカードを選んでください'); for (const u of L) { this.take(s.un, u); own(u)[all ? 'grave' : 'void'].push(u); x.it = u; x.itl = this.d(u).cost; this.say(`${this.nm(u)}を${all ? 'リトリートした' : 'ヴォイドへ送った'}`, p); } x.cnt = L.length; x.sumlv = L.reduce((t, u) => t + this.d(u).cost, 0); return L.length > 0; }
      case 'punall': { if (!(await yes('全部のキャラに付いているカードをヴォイドへ送りますか？'))) return false; let r = false; for (const R of this.P) for (const s of R.line) if (s && s.un.length) { for (const u of s.un.splice(0)) own(u).void.push(u); r = true; } if (r) this.say('付いているカードをすべてヴォイドへ送った', p); return r; }
      case 'unb': case 'uns': { if (!at) return false; const z1 = k.a[2], pool = F.me ? [c] : (F.U ? this.srcs(p).filter(u => this.find(u).un) : this.at(at.p, at.l).un).filter(u => this.hit(u, F, x)); if (!pool.length || !this.free(p, z1).length) return false; let u = c; if (F.me) { if (!at.un || !(await yes('このカードを離して置きますか？'))) return false; } else { const L = await this.pickC(p, pool, {}, k, x, '離して置くカードを選んでください'); if (!L.length) return false; u = L[0]; } const l = await this.spot(p, u, z1); this.pull(u); x.it = u; await this.put(p, u, l, null, { fx: 1 }); return true; }
      case 'attre': case 'atthd': case 'attor': case 'attvo': { if (!at) return false; const s = this.at(at.p, at.l), pool = { attre: P.grave, atthd: P.hand, attor: O.grave, attvo: P.void }[k.a], L = await this.pickC(p, pool, { ...F, A: 1 }, k, x, 'このカードに付けるカードを選んでください', F.a ? 99 : F.n || 1); for (const u of L) { const h = this.find(c); if (!h || this.at(h.p, h.l) !== s || !pool.includes(u)) break; this.take(pool, u); x.it = u; await this.glue(p, u, s); } return L.length > 0; }
      case 'attof': { if (!at || at.un) return false; const L = await T('このカードに付けるキャラを選んでください', 'kill'); if (!L.length) return false; const s = this.at(at.p, at.l); this.pull(L[0].c); it(L); await this.glue(p, L[0].c, s); return true; }
      case 'attit': { if (!at || at.un || !x.it || !(await yes(`${this.nm(x.it)}をこのカードに付けますか？`))) return false; const u = x.it, s = this.at(at.p, at.l); if (!this.pull(u)) return false; await this.glue(p, u, s); return true; }
      case 'attput': { const b = itAt(); if (!b || b.un || x.it === c || !(await yes(`このカードを${this.nm(x.it)}に付けますか？`))) return false; const s = this.at(b.p, b.l); if (!this.pull(c)) return false; await this.glue(p, c, s); return true; }
      case 'atthdto': { const L = await this.pickC(p, P.hand.filter(h => h !== c), F, k, x, '付けるカードを選んでください'); if (!L.length) return false; const o = await this.ask(p, 'tgt', `${this.nm(L[0])}を付けるキャラを選んでください`, (F.any ? [p, q] : [p]).flatMap(r => this.field(r, {}, x).map(l => this.lab(r, l)))); if (!o) return false; this.take(P.hand, L[0]); x.it = o.c; await this.glue(p, L[0], this.at(o.p, o.l)); return true; }
      case 'oretset': case 'oprset': { let r = false; if (!this.field(q, { t: 1, s: 1 }, x).length || !(await yes(`相手のセットカードを${n}枚、ランダムに${k.a === 'oretset' ? 'リトリート' : 'ヴォイドへ送り'}ますか？`))) return false; for (let i = 0; i < n; i++) { const l = rnd(this.field(q, { t: 1, s: 1 }, x)); if (l === undefined) break; x.it0 = x.it; x.it = this.at(q, l).c; x.itl = this.d(x.it).cost; await this.leave(q, l, k.a === 'oretset' ? 'grave' : 'void'); r = true; } return r; }
      case 'ohide': case 'ohider': { if (!O.hand.length || !this.free(q, 's').length) return false; const h = k.a === 'ohider' ? rnd(O.hand) : (await this.ask(q, 'card', `${this.nm(c)}：裏向きでベースに置く手札を選んでください`, O.hand.map(h => ({ k: 'hand', u: h.u, c: h, label: this.d(h).n })), { bad: 'sethand' })).c; this.take(O.hand, h); this.setAt(q, h); this.say(`${this.names[q]}：手札から1枚セットした`, q); return true; }
      case 'osetdeck': { let r = false; for (let i = 0; i < n && this.free(q, 's').length && O.deck.length; i++) { this.setAt(q, O.deck.pop()); r = true; } if (r) this.say(`${this.names[q]}：デッキの上のカードをベースにセットした`, q); this.deckOut(); return r; }
      case 'revh': { const L = await this.pickC(p, P.hand, F, k, x, '公開する手札を選んでください'); if (!L.length) return false; x.it = L[0]; x.itl = this.d(L[0]).cost; this.say(`${this.names[p]}：手札の${this.nm(L[0])}を公開した`, p); await this.fire('rev', p, L[0]); await this.tell('orev', p); return true; }
      case 'revo': { const h = rnd(O.hand); if (!h) return false; x.it = h; x.itl = this.d(h).cost; this.say(`${this.names[q]}の手札の${this.nm(h)}が公開された`, q); return true; }
      case 'revtop': { const h = P.deck[P.deck.length - 1]; if (!h || !(await yes('デッキの上から1枚を公開しますか？'))) return false; x.it = h; x.itl = this.d(h).cost; this.say(`${this.names[p]}：デッキの上の${this.nm(h)}を公開した`, p); return true; }
      case 'itput': { const u = x.it, o = u?.o; if (!u || (this.find(u) && !this.find(u).un) || !this.uniOk(o, u) || !this.spots(o, z).length || !(await yes(`${this.nm(u)}を場に置きますか？`))) return false; const l = await this.spot(o, u, z), w = this.pull(u); await this.put(o, u, l, null, { fx: 1, from: w?.z === 'grave' ? 'sumre' : '' }); this.deckOut(); return true; }
      case 'ithand': case 'itdisc': case 'itvoid': case 'itbot': { const u = x.it, w = { ithand: 'hand', itdisc: 'grave', itvoid: 'void' }[k.a]; if (!u) return false; const b = itAt(); if (b && !b.un) { if (this.immune(b.p, b.l, x)) return false; if (w) { await this.leave(b.p, b.l, w); return true; } } if (!(await yes(`${this.nm(u)}を動かしますか？`)) || !this.pull(u)) return false; if (w) own(u)[w].push(u); else own(u).deck.unshift(u); this.say(`${this.nm(u)}を${{ hand: '手札に加えた', grave: '捨てた', void: 'ヴォイドへ送った' }[w] || 'デッキの下に戻した'}`, p); if (w === 'grave') await this.gone(u.o, [u]); this.deckOut(); return true; }
      case 'look': case 'lookput': case 'sort': {
        const L = P.deck.splice(-n).reverse(); if (!L.length) return false; this.say(`${this.names[p]}：デッキの上から${L.map(h => this.nm(h)).join('')}を見た`, p);
        if (k.a === 'sort') { const up = []; for (;;) { const o = await this.may(p, 'card', `${this.nm(c)}：デッキの上に戻すカードを、上になる順に選んでください`, L.filter(h => !up.includes(h)).map(h => ({ k: 'card', u: h.u, c: h, label: this.d(h).n })), up.length ? 'ここまで（残りは下へ）' : '全部下へ', { force: true }); if (!o) break; up.push(o.c); if (up.length === L.length) break; } P.deck.unshift(...L.filter(h => !up.includes(h))); P.deck.push(...up.reverse()); return true; }
        const G = { ...F, V: 0 }, S = await this.pickC(p, k.a === 'lookput' && !this.spots(p, z).length ? [] : L, G, k, x, k.a === 'look' ? '手札に加えるカードを選んでください' : 'フィールドに置くカードを選んでください', 1, false), rest = L.filter(h => !S.includes(h)); P[F.V ? 'void' : 'grave'].push(...rest);
        if (S.length) { x.it = S[0]; if (k.a === 'look') { P.hand.push(S[0]); this.say(`${this.names[p]}：${this.nm(S[0])}を手札に加えた`, p); await this.fire('rev', p, S[0]); } else await this.put(p, S[0], await this.spot(p, S[0], z), null, { fx: 1 }); } await this.gone(p, rest, !!F.V); this.deckOut(); return true;
      }
      case 'bot': { const L = await T('デッキの下に戻すキャラを選んでください', 'kill'); it(L); for (const o of L) { this.pull(o.c); own(o.c).deck.unshift(o.c); this.say(`${this.nm(o.c)}をデッキの下に戻した`, o.p); if (o.c.o === p) await this.tell('obot', p); } return L.length > 0; }
      case 'botre': return toC(P.grave, 'デッキの下に戻すカードを選んでください', 'deck', 0); case 'botvo': return toC(P.void, 'デッキの下に戻すカードを選んでください', 'deck', 0); case 'bothd': return toC(P.hand, 'デッキの下に戻す手札を選んでください', 'deck', 0, n); case 'topre': return toC(P.grave, 'デッキの上に戻すカードを選んでください', 'deck', 1); case 'topvo': return toC(P.void, 'デッキの上に戻すカードを選んでください', 'deck', 1); case 'vore': return toC(P.void, 'リトリートに置くカードを選んでください', 'grave', 0); case 'phd': return toC(P.hand.filter(h => h !== c).length ? P.hand : [], 'ヴォイドへ送る手札を選んでください', 'void', 0);
      case 'mvx': { const L = await T('バトルとベースの間で移すキャラを選んでください'); let r = false; for (const o of L) if (await this.move(o.p, o.l, isB(o.l) ? 's' : 'b', p)) r = true; it(L); return r; }
      case 'mvback': { const L = await T('相手のバックへ移すキャラを選んでください', 'weak'); it(L); if (!L.length || L[0].l === 3 || this.at(L[0].p, 3)) return false; const A = this.P[L[0].p].line; A[3] = A[L[0].l]; A[L[0].l] = null; this.say(`${this.nm(L[0].c)}をバックへ移した`, p); await this.ev('place', {}); return true; }
      case 'more': { const L = await T('もう1回多く攻撃できるキャラを選んでください'); for (const o of L) { const s = this.at(o.p, o.l); s.tmp.extra = (s.tmp.extra || 0) + 1; this.say(`${this.nm(o.c)}：このターン、もう1回多く攻撃できる`, o.p); } return it(L); }
      case 'rto': { const L = await T(`レンジを${n}にするキャラを選んでください`, 'weak'); const v = this.num(k.n, x); for (const o of L) { this.at(o.p, o.l).tmp.rset = v; this.say(`${this.nm(o.c)}のレンジが${v}になった`, o.p); } return it(L); }
      case 'lost': case 'blank': case 'nomv': { const L = await T('選んでください', 'weak'); for (const o of L) { this.at(o.p, o.l).tmp[k.a] = 1; this.say(`${this.nm(o.c)}：このターン中、${{ lost: '【ブロック】を失う', blank: '効果を失う', nomv: '移れない' }[k.a]}`, o.p); } return it(L); }
      case 'skipb': this.once.add('skipb'); return true; case 'nopayhi': this.once.add('nopayhi' + p); return true; case 'nopayme': if (at) this.at(at.p, at.l).tmp.nopay = 1; return true;
      case 'gain': { if (!at || at.un) return false; const s = this.at(at.p, at.l), L = await this.pickC(p, F.U ? s.un : P.grave, { ...F, U: 0 }, k, x, '効果を得るカードを選んでください'); if (!L.length) return false; s.gfx = gfxOf([...(s.gfx?.r === this.round ? s.gfx.ids : []), L[0].id], this.round, i => this.d({ id: i }).fx); this.say(`${this.nm(c)}は${this.nm(L[0])}の効果を得た`, p); return true; }
      case 'reuse': this.once.delete(x.key); return true;
      case 'retarget': { const B = this.bt; if (!B) return false; const a = this.at(B.p, B.l), L = this.targets(B.p, B.l).filter(l => l !== B.l2).map(l => { const t = this.at(1 - B.p, l); return { k: 'line', p: 1 - B.p, l, c: t?.c || a.c, label: t ? this.d(t.c).n : LOCN[l] + 'のウィークネス' }; }); if (!L.length) return false; const o = await this.may(p, 'tgt', `${this.nm(c)}：新しい攻撃の対象を選んでください`, L); if (!o) return false; Object.assign(B, { l2: o.l, air: 0, t: this.at(1 - B.p, o.l)?.c || null }); await this.ev('atk'); return true; }
      case 'swapdraw': { const a = this.field(0, { b: 1 }, x).length, b = this.field(1, { b: 1 }, x).length; if (a === b) return false; const r = a < b ? 0 : 1, R = this.P[r]; this.draw(r, 1); const h = R.deck.shift(); if (h) { R.grave.push(h); this.say(`${this.names[r]}：デッキの下から${this.nm(h)}を捨てた`, r); this.deckOut(); } return true; }
    }
    return false;
  }

  /* ---- カードの動き ---- */
  draw(p, n, quiet) { let k = 0; while (k < n && this.P[p].deck.length) { this.P[p].hand.push(this.P[p].deck.pop()); k++; } if (!quiet && k) this.say(`${this.names[p]}：${k}枚引いた`, p); this.deckOut(); return k; }
  deckOut() { const p = this.P.findIndex(P => !P.deck.length); if (p >= 0 && this.winner === null) this.end(1 - p, `${this.names[p]}のデッキが0枚になった`); }
  end(w, why) { this.winner = w; this.reason = why; this.say(why); throw new GameOver(why); }
  async point(p, n) { const P = this.P[p]; if (n <= 0) return; P.tl = Math.min(WIN_N, P.tl + n); this.say(`${this.names[p]}：ラッシュポイント +${n}（${P.tl}/${WIN_N}）`, p); await this.ev('point', { p, n, v: P.tl }); if (P.tl >= WIN_N) this.end(p, `${this.names[p]}がラッシュポイントを${WIN_N}枚そろえた！`); await this.tell('otl', p); }
  setAt(p, c) { this.P[p].line[this.free(p, 's')[0]] = { c, set: true, in: this.round, un: [], tmp: {} }; }
  uniOk(p, c) { return !this.hkw(c, 'UNIQUE') && !FLD.some(l => { const s = this.ch(p, l); return s && this.d(s.c).n === this.d(c).n && this.hkw(s.c, 'UNIQUE'); }) || !FLD.some(l => { const s = this.ch(p, l); return s && this.d(s.c).n === this.d(c).n; }); }
  async spot(p, c, z = '') { const L = this.spots(p, z), o = await this.ask(p, 'spot', `${this.nm(c)}を置く場所を選んでください`, L.map(l => ({ k: 'slot', p, l, label: locN(l) })), { ent: c.id }); return o.l; }
  async put(p, c, l, call, how = {}) {
    this.P[p].line[l] = { c, set: false, in: this.round, un: [], tmp: {} }; this.fresh = c.u; this.say(`${this.names[p]}：${this.nm(c)}を${locN(l)}に${call ? 'コール' : '置いた'}`, p); await this.ev('place', { p, l, n: 1 });
    const more = { cost: call?.cost || 0 }, at = { p, l }; await this.fire('enter', p, c, more, l); if (call) await this.fire('call', p, c, more, l);
    if (how.from === 'sumre') await this.fire('frre', p, c, more, l); if (how.self) await this.fire('ownfx', p, c, more, l); await this.fireAll('enter', p, c, at); if (call) await this.fireAll('call', p, c, at); if (how.fx) await this.fireAll('enterfx', p, c, at); await this.sweep();
  }
  // 場をはなれる。行き先は、そのカードの持ち主のところ。付いていたカードはリトリートへ（ヴォイドへ送る時は、いっしょにヴォイドへ）
  async leave(p, l, to, why, cause) {
    const s = this.at(p, l); if (!s) return; const by = cause ? null : this.by?.p; this.P[p].line[l] = null; this.P[s.c.o][to].push(s.c); for (const u of s.un) this.P[u.o][to === 'void' ? 'void' : 'grave'].push(u);
    this.say(`${this.nm(s.c)}${why || { grave: 'をリトリートした', void: 'をヴォイドへ送った', hand: 'を手札に戻した' }[to]}`, p); await this.ev('destroy', { p, l }); if (s.set) return;
    if (to === 'grave') { const m = { l0: l }; await this.fire('ret', p, s.c, m, l); if (cause === 'call') await this.fire('rcall', p, s.c, m, l); if (!cause) await this.fire('rfx', p, s.c, m, l); await this.fireAll('ret', p, s.c); if (cause === 'lose' || (!cause && by === 1 - p)) await this.fireAll('down', p, s.c, null, m); for (const u of s.un) if (this.P[u.o].grave.includes(u)) { await this.fire('ret', u.o, u, m); await this.fire('fol', u.o, u, m); } }
    if (to === 'void') { await this.fire('vany', p, s.c); for (const u of s.un) await this.fire('vany', u.o, u); await this.fireAll('void', p, s.c); await this.fireAll('voidf', p, s.c); }
  }
  async move(p, l, z, by) { const s = this.ch(p, l), L = this.free(p, z); if (!s || !L.length || isB(l) === (z === 'b') || this.has(p, l, 'snomv')) return false; const l2 = z === 's' ? L[0] : (await this.ask(by ?? p, 'spot', `${this.nm(s.c)}の移る場所を選んでください`, L.map(l => ({ k: 'slot', p, l, label: locN(l) })))).l; this.P[p].line[l] = null; this.P[p].line[l2] = s; this.say(`${this.nm(s.c)}が${locN(l2)}へ`, p); await this.ev('place', { p, l: l2 }); await this.fire('mv', p, s.c, {}, l2); await this.fireAll('mv', p, s.c, { p, l: l2 }); return true; }
  // パワーが0になったキャラはリトリート
  /* ベースのカード・セットカードが増えたか、前に見た時とくらべて知らせる */
  async baseUp() { if (this.depth > 10) return; for (const p of [0, 1]) { const L = BS.map(l => this.at(p, l)).filter(Boolean), a = L.length, b = L.filter(s => s.set).length, o = this.nb?.[p] || [0, 0]; (this.nb ||= [])[p] = [a, b]; if (a > o[0]) await this.tell('obase', p); if (b > o[1]) await this.tell('psetup', 1 - p); } }
  async sweep() { await this.baseUp(); for (let i = 0; i < 12; i++) { const z = this.pure(() => SPOTS.find(([p, l]) => this.ch(p, l) && this.pw(p, l) <= 0)); if (!z) return; await this.leave(z[0], z[1], 'grave', 'はパワーが0になり、リトリートした', this.by ? undefined : 'pw'); } }

  /* ---- コール ---- */
  /* レベルの合計が、ちょうど need になる組み合わせがあるか */
  sums(L, need) { let S = new Set([0]); for (const v of L) for (const s of [...S]) if (s + v <= need) S.add(s + v); return S.has(need); }
  payL(p, c) { // ユニークの同じ名前のカードは、必ずリトリートに入れる
    const same = FLD.filter(l => { const s = this.ch(p, l); return s && this.d(s.c).n === this.d(c).n && (this.hkw(c, 'UNIQUE') || this.hkw(s.c, 'UNIQUE')); }), rest = FLD.filter(l => this.at(p, l) && !same.includes(l) && !this.stay(p, l)), need = this.hlv(p, c) - same.reduce((t, l) => t + this.lv(p, l), 0); return { same, rest, need };
  }
  /* コールのためにリトリートできないカードか */
  stay(p, l) { return this.has(p, l, 'snopay') || (this.once.has('nopayhi' + p) && !!this.ch(p, l) && this.lv(p, l) >= 5); }
  callable(p, c) { if (parseFx(this.d(c).fx).some(f => f.z === 'hand' && f.steps.some(k => k.a === 'snocall'))) return false; const v = this.hlv(p, c); if (v <= 3) return this.uniOk(p, c); const { rest, need } = this.payL(p, c); return need >= 0 && this.sums(rest.map(l => this.lv(p, l)), need); }
  calls1(p, only) { return this.pure(() => this.calls2(p, only)); }
  calls2(p, only) {
    const out = [];
    for (const c of this.P[p].hand) {
      if ((only && !this.isCounter(p, c)) || !this.callable(p, c)) continue; const d = this.d(c), lv = this.hlv(p, c), big = lv > 3, S = new Set(this.spots(p)); if (big) { FLD.forEach(l => this.at(p, l) && isB(l) && S.add(l)); if (![...S].some(l => !isB(l))) S.add(4); }
      for (const l of S) out.push({ k: 'play', u: c.u, c, l, p, label: `${d.n}を${locN(l)}にコール${big ? `（合計Lv${lv}をリトリート）` : ''}` });
    }
    return out;
  }
  async pay(p, c) { // Lv4以上：レベルの合計がちょうど同じになるように、自分のキャラ（セットカードはLv1）をリトリートする。やめたら -1
    const v = this.hlv(p, c); if (v <= 3) return 0; const { same, rest, need } = this.payL(p, c), sel = same.slice(); let left = need;
    while (left > 0) {
      const L = rest.filter(l => !sel.includes(l) && this.lv(p, l) <= left && this.lv(p, l) > 0 && this.sums(rest.filter(m => m !== l && !sel.includes(m)).map(m => this.lv(p, m)), left - this.lv(p, l)));
      const o = await this.ask(p, 'cost', `${this.nm(c)}のコール：リトリートするカードを選んでください（あと合計Lv${left}）`, [...L.map(l => ({ ...this.lab(p, l), label: `${this.lab(p, l).label} Lv${this.lv(p, l)}` })), { k: 'no', label: 'やめる' }], { force: true, sel: sel.map(l => this.at(p, l).c.u) });
      if (o.k === 'no') return -1; sel.push(o.l); left -= this.lv(p, o.l);
    }
    for (const l of sel) await this.leave(p, l, 'grave', undefined, 'call'); return sel.length;
  }
  async call(p, o) {
    const n = await this.pay(p, o.c); if (n < 0) return false; let l = o.l; if (!this.P[p].hand.includes(o.c)) return false; if (!isB(l)) l = this.free(p, 's')[0]; if (l === undefined || this.at(p, l)) { if (!this.spots(p).length) return false; l = await this.spot(p, o.c); }
    this.once.add('called' + p); this.take(this.P[p].hand, o.c); await this.put(p, o.c, l, { cost: n }); return true;
  }
  /* いま使える起動・対抗起動。counter：対抗起動だけ */
  skills(p, counter) { return this.pure(() => this.skills2(p, counter)); }
  skills2(p, counter) {
    const P = this.P[p], S = [...this.srcs(p).map(c => [c, this.find(c).l]), ...['hand', 'grave', 'void'].flatMap(z => P[z].filter(c => hasKey(this.d(c), 'acti@')).map(c => [c, { hand: 'hand', grave: 'retreat', void: 'void' }[z]]))];
    return S.flatMap(([c, z]) => this.fxs(c).map((f, i) => { if (!(f.ty === 'cacti' || (!counter && f.ty === 'acti')) || this.isUsed(f, c.u + ':' + i, c) || (typeof z === 'number' ? !this.inZone(f.z, z) : f.z !== z)) return null; const x = this.setX(f, { p, c }); return this.ok(f, x) && this.can(f.steps[0], x) ? { k: 'skill', c, u: c.u, i, label: `${TYPEN[f.ty]}：${this.d(c).n}` } : null; }).filter(Boolean));
  }
  async skill(p, o) { const f = this.fxs(o.c)[o.i]; if (!f) return; await this.runFx(f, { p, c: o.c, it: null }, o.c.u + ':' + o.i); await this.sweep(); }

  /* ---- 攻撃 ---- */
  targets(p, l) { const r = this.rg(p, l); const of = this.has(p, l, 'sonlyf'), o6 = this.has(p, l, 'sonlysix'); return BT.filter(l2 => this.dist(p, l, l2) <= r && !(this.at(1 - p, l2)?.set) && !(of && l2 !== 0) && !(o6 && !(this.at(1 - p, l2) && this.lv(1 - p, l2) === 6))); }
  left(p, l) { const s = this.ch(p, l); if (!s || this.has(p, l, 'snoatk')) return 0; return Math.max(0, 1 + (this.kw(p, l, 'DOUBLE') || s.tmp.again ? 1 : 0) + (s.tmp.extra || 0) - (s.tmp.did || 0)); }
  tgtOpts(p, l) { return this.pure(() => this.tgtOpts2(p, l)); }
  tgtOpts2(p, l) { const s = this.ch(p, l), only = (s.tmp.did || 0) > 0 && s.tmp.again === 1 && !s.tmp.extra && !this.kw(p, l, 'DOUBLE'), air = this.kw(p, l, 'AIR'); return this.targets(p, l).flatMap(l2 => { const t = this.at(1 - p, l2), n = this.d(s.c).n; return t ? [{ k: 'atk', l, l2, c: s.c, label: `${n} → ${this.d(t.c).n}` }, ...(air && !only ? [{ k: 'atk', l, l2, air: 1, c: s.c, label: `${LOCN[l2]}をウィークネスとして攻撃` }] : [])] : only ? [] : [{ k: 'atk', l, l2, c: s.c, label: `${n} → ${LOCN[l2]}のウィークネス` }]; }); }
  /* 交互に1回ずつ動く（カウンターステップ・カウンターフェイズ）。2人続けて「なにもしない」で終わる。できることがない人は、自動で「なにもしない」 */
  async counter(first, kind, extra = () => [], stop = () => false, from = null) {
    let pass = from ? from.pass : 0, w = from ? from.w : first;
    for (let i = 0; pass < 2 && i < 60; i++) {
      const ck = kind + w, L = [...extra(w), ...(this.once.has(ck) ? [] : this.calls1(w, true)), ...this.skills(w, true)];
      this.pt = { k: 'counter', kind, w, pass, g: this.grp }; const o = L.length ? await this.ask(w, 'counter', kind === 'cs' ? `${this.nm(this.at(this.bt.p, this.bt.l).c)}（${this.pw(this.bt.p, this.bt.l)}）の攻撃に対抗しますか？` : 'カウンターフェイズ：使うカードを選べます', [...L, { k: 'no', label: 'なにもしない' }], { force: true, kind }) : { k: 'no' };
      if (o.k === 'no') pass++; else { pass = 0; if (o.k === 'play') { if (await this.call(w, o)) this.once.add(ck); } else if (o.k === 'block') { this.once.add('b' + this.at(w, o.l).c.u); this.bt.l2 = o.l; this.bt.air = 0; this.bt.t = this.at(w, o.l).c; this.say(`${this.nm(this.bt.t)}がブロック！`, w); await this.ev('atk'); } else await this.skill(w, o); if (stop()) return; }
      w = 1 - w;
    }
  }
  async attack(p, o) {
    const q = 1 - p, s = this.ch(p, o.l), l = o.l; s.tmp.did = (s.tmp.did || 0) + 1; this.bt = { p, l, l2: o.l2, air: o.air || 0, t: this.at(q, o.l2)?.c || null };
    const B = this.bt, here = () => this.at(p, l) === s && !s.set;
    this.say(`${this.nm(s.c)}が${B.t && !B.air ? this.nm(B.t) : LOCN[B.l2] + 'のウィークネス'}を攻撃`, p); await this.ev('atk');
    if (B.t && !B.air) { const t = this.at(q, B.l2); t.tmp.hitn = (t.tmp.hitn || 0) + 1; }
    await this.fire('atk', p, s.c, {}, l); for (const u of s.un.slice()) await this.fire('hatk', u.o, u, { it: s.c }, l); await this.fireAll('atk', p, s.c, { p, l }); if (B.t && !B.air && here() && this.at(q, B.l2)?.c === B.t) { await this.fire('atkd', q, B.t, {}, B.l2); await this.fireAll('atkd', q, B.t, { p: q, l: B.l2 }); } else if (!B.t || B.air) await this.tell('wk', q); await this.sweep();
    await this.attack2(p, null, s);
  }
  async attack2(p, from, s = this.at(p, this.bt.l)) {
    const q = 1 - p, B = this.bt, l = B.l, here = () => this.at(p, l) === s && !s.set, legal = () => (this.at(q, B.l2)?.c || null) === B.t && this.targets(p, l).includes(B.l2);
    for (let i = 0; i < 12 && here(); i++) {
      if (!legal()) { const L = this.tgtOpts(p, l); if (!L.length || this.rg(p, l) < 1) { this.say('攻撃の対象がなくなった', p); this.bt = null; return; } this.pt = null; const t = await this.ask(p, 'act', '攻撃の対象を選び直してください', L, { force: L.length > 1 }); Object.assign(B, { l2: t.l2, air: t.air || 0, t: this.at(q, t.l2)?.c || null }); await this.ev('atk'); }
      const re = () => !here() || !legal();
      if (!this.has(p, l, 'sskipcs')) await this.counter(q, 'cs', w => (w !== q ? [] : this.targets(p, l).filter(m => m !== B.l2 && this.kw(q, m, 'BLOCK') && !this.once.has('b' + this.at(q, m).c.u)).map(m => ({ k: 'block', p: q, l: m, c: this.at(q, m).c, label: `ブロック：${this.d(this.at(q, m).c).n}` }))), re, i ? null : from);
      if (!re()) { await this.judge(p, l, B); break; }
    }
    this.bt = null;
  }
  async judge(p, l, B) {
    const q = 1 - p, c = this.at(p, l).c, n = this.kw(p, l, 'ONSL') ? 2 : 1, asl = this.kw(p, l, 'ASSAULT'), at = { p, l };
    if (!B.t || B.air) { this.say(`${this.nm(c)}の攻撃成功！`, p); await this.point(p, n); await this.fire('hit', p, c, {}, l); await this.fireAll('hit', p, c, at); return this.sweep(); }
    const l2 = B.l2, t = B.t, a = this.pw(p, l), b = this.pw(q, l2), quick = this.kw(p, l, 'QUICK') && this.turn === p; await this.ev('battle', { a, b, p }); this.say(`バトル：${this.nm(c)}${a} 対 ${this.nm(t)}${b}`);
    const lose = async (r, m, d) => { const win = r === p ? t : c; await this.leave(r, m, 'grave', 'は負けてリトリートした', 'lose'); await this.fire('lose', r, d, { win }, m); await this.fireAll('lose', r, d); };
    if (a === b) { const k1 = this.has(q, l2, 'snoboth'), k2 = quick || this.has(p, l, 'snoboth'); if (!k1) await this.leave(q, l2, 'grave', 'は相打ちでリトリートした', 'both'); if (!k2) await this.leave(p, l, 'grave', 'は相打ちでリトリートした', 'both'); if (!k1) await this.fire('lose', q, t, { win: c }, l2); if (!k2) await this.fire('lose', p, c, { win: t }, l); await this.fireAll('both', q, t); await this.fireAll('both', p, c); return this.sweep(); }
    if (a > b) { await lose(q, l2, t); if (asl) { this.say(`${this.nm(c)}のアサルト！`, p); await this.point(p, n); } if (this.at(p, l)?.c === c) { await this.fire('win', p, c, {}, l); await this.fire('awin', p, c, {}, l); for (const u of (this.at(p, l)?.un || []).slice()) await this.fire('hwin', u.o, u, { it: c }, l); await this.fireAll('win', p, c, at); await this.fireAll('awin', p, c, at); } }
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
  async main(from) {
    if (from) { await this.turn1(this.turn, from); this.turn = 1 - this.turn; for (;;) { this.round++; await this.turn1(this.turn); this.turn = 1 - this.turn; } }
    this.turn = this.first; this.say(`先攻は${this.names[this.first]}`); for (const p of this.order()) this.draw(p, 6, true);
    for (const p of this.order()) { // 何枚でも選んで、デッキの下に置き、同じ枚数を引き直してからシャッフル
      const P = this.P[p], sel = [];
      for (;;) { const L = P.hand.filter(c => !sel.includes(c)).map(c => ({ k: 'hand', u: c.u, c, label: this.d(c).n })), o = await this.ask(p, 'mulligan', sel.length ? `引き直すカード ${sel.length}枚。ほかにも選べます` : '最初の手札です。引き直したいカードを選んでください（1回だけ）', [...L, { k: 'yes', label: sel.length ? `${sel.length}枚を引き直す` : 'この手札で始める' }, ...(sel.length ? [{ k: 'no', label: '選び直す' }] : [])], { force: true, sel: sel.map(c => c.u) }); if (o.k === 'yes') break; if (o.k === 'no') sel.length = 0; else sel.push(o.c); }
      if (sel.length) { for (const c of sel) P.deck.unshift(this.take(P.hand, c)); this.draw(p, sel.length, true); this.shuffle(P.deck); this.say(`${this.names[p]}は${sel.length}枚引き直した`, p); }
    }
    for (;;) { this.round++; await this.turn1(this.turn); this.turn = 1 - this.turn; }
  }
  /* from … 先読みで、選ぶ場面（main・adj・act・counter）から続ける時の印。g … 攻撃の順番（0 フロント・1 ウィング・2 バック） */
  async turn1(p, from) {
    const P = this.P[p], man = { k: 'man', label: '手動で動かす' }, fk = from ? { main: 1, adj: 2, act: 3, counter: from.kind === 'cs' ? 3 : 4 }[from.k] : 0; if (!fk) {
    this.once.clear(); this.calls = this.round === 1 ? 1 : 3; this.dep = 1; for (const R of this.P) for (const s of R.line) if (s) s.mv = 0;
    this.say(`― ターン${this.round}：${this.names[p]} ―`); this.phase = 'ドロー'; await this.ev('turn', { p }); await this.turnFire('start', p); await this.turnFire('pstart', 1 - p); await this.sweep(); this.draw(p, 2); await this.ev('fx');
    this.phase = 'アクション';
    }
    if (fk < 2) for (;;) {
      const mv = FLD.filter(l => { const s = this.ch(p, l); return s && !s.mv && s.in !== this.round && !this.has(p, l, 'snomv'); }).flatMap(l => (isB(l) ? this.free(p, 'b') : this.free(p, 's').slice(0, 1)).map(l2 => ({ k: 'mv', p, l, l2, c: this.at(p, l).c, label: `${locN(l2)}へ移動` })));
      const L = [...(this.calls ? this.calls1(p) : []), ...(this.dep && this.free(p, 's').length ? P.hand.map(c => ({ k: 'dep', u: c.u, c, label: '伏せて1枚引く' })) : []), ...mv, ...this.skills(p)];
      this.pt = { k: 'main' }; const o = await this.ask(p, 'main', `コール あと${this.calls}回・ベース配置 ${this.dep ? 'あと1回' : 'ずみ'}`, [...L, man, { k: 'no', label: this.round === 1 ? 'アクションを終える' : 'バトルへ進む' }], { force: true });
      if (o.k === 'no') break;
      if (o.k === 'man') await this.manual(p); else if (o.k === 'play') { if (await this.call(p, o)) this.calls--; } else if (o.k === 'dep') { this.dep = 0; this.setAt(p, this.take(P.hand, o.c)); this.say(`${this.names[p]}：ベース配置（1枚伏せた）`, p); await this.ev('place', {}); this.draw(p, 1); }
      else if (o.k === 'mv') { const s = this.at(p, o.l); P.line[o.l] = null; P.line[o.l2] = s; s.mv = 1; this.say(`${this.nm(s.c)}が${locN(o.l2)}へ移動`, p); await this.ev('place', {}); await this.sweep(); } else await this.skill(p, o);
    }
    if (fk < 4 && this.round > 1 && (fk > 1 || !this.once.has('skipb'))) {
      this.phase = 'バトル';
      if (fk < 3 && BT.some(l => this.ch(p, l))) for (let i = 0; i < 30; i++) { // 位置の入れ替え（移動にはならない）
        this.pt = { k: 'adj' }; const L = BT.filter(l => this.ch(p, l)).flatMap(l => BT.filter(m => m !== l).map(m => ({ k: 'sw', p, l, l2: m, c: this.at(p, l).c, label: `${LOCN[m]}へ` }))), o = await this.ask(p, 'adj', 'バトルのキャラの位置を入れ替えられます', [...L, { k: 'no', label: '攻撃に進む' }], { force: true }); if (o.k === 'no') break;
        [P.line[o.l], P.line[o.l2]] = [P.line[o.l2], P.line[o.l]]; this.say(`${this.nm(o.c)}を${LOCN[o.l2]}に置き直した`, p); await this.ev('fx');
      }
      if (from?.kind === 'cs') { this.grp = from.g; await this.attack2(p, from); }
      for (const [gi, [g, name]] of [[[0], 'フロント'], [[1, 2], 'ウィング'], [[3], 'バック']].entries()) if (!from || gi >= (from.g || 0)) for (let i = 0; i < 12; i++) {
        this.grp = gi;
        const L = g.flatMap(l => (this.left(p, l) ? this.tgtOpts(p, l) : [])); if (!L.length) break;
        this.pt = { k: 'act', g: gi }; const o = await this.ask(p, 'act', `${name}の攻撃：相手を選んでください`, [...L, man, { k: 'no', label: '攻撃しない' }], { force: true }); if (o.k === 'no') break; if (o.k === 'man') await this.manual(p); else await this.attack(p, o);
      }
    }
    this.phase = 'カウンター'; await this.counter(1 - p, 'cp', undefined, undefined, from?.kind === 'cp' ? from : null);
    this.phase = 'エンド'; await this.turnFire('end', p); for (const r of [p, 1 - p]) await this.turnFire('tend', r); await this.sweep(); for (const R of this.P) for (const s of R.line) if (s) s.tmp = {}; await this.sweep();
    while (P.hand.length > HAND_N) { const o = await this.ask(p, 'card', `手札は${HAND_N}枚までです。捨てるカードを選んでください（あと${P.hand.length - HAND_N}枚）`, P.hand.map(c => ({ k: 'hand', u: c.u, c, label: this.d(c).n })), { bad: 'disc' }); P.grave.push(this.take(P.hand, o.c)); this.say(`${this.names[p]}：${this.nm(o.c)}を捨てた`, p); }
    await this.ev('end');
  }
}
if (typeof module !== 'undefined') module.exports = { Game, parseFx, fxErrors, descFx };
