/* バボカ!!BREAK 対戦シミュレーター — 13-cpu.js
 * CPUの判断：どう受けるか・どのキャラを出すか・イベントを使うか
 * ほかのファイルとは、トップレベルの変数・関数で共有しています（index.html に書いた順で読み込みます） */

/* CPUがテキストからイベントの価値をざっくり判断する */
function cpuLikes(c, ph) {
  const b = normT(c.text);
  /* トスポイントを N に「する」（今のトスが N より低い時）・イベントエリアから回収する（おりこうさんよな） */
  if (ph === 'toss' && cpuW(cp()).tossSet) {
    const m = b.match(/トスポイントを(\d+)にする/),
      t = topOf(cp().court.toss);
    /* 回収するもの（アタックだけで使えるイベント）がイベントエリアにある時だけ */
    const back =
      /イベントエリアから.*手札に加える/.test(b) &&
      cp().ev.some(i => i.c.type === 'event' && evPh(i.c).length === 1 && evPh(i.c)[0] === 'attack');
    if (back) return true;
    if (m && t && (pv(t, 'ts') || 0) < +m[1] && !/イベントエリアから/.test(b)) return true;
  }
  /* 管理者のプレイから（atkDebuff）：アタック・サーブで、次の相手のターンに相手を弱くするイベント（かつての"小さな巨人"に など）も使う。
     「自分のキャラすべてが〇〇の場合」は、満たしている時だけ */
  if ((ph === 'attack' || ph === 'serve') && cpuW(cp()).atkDebuff && /次の相手のターン中、/.test(b)) {
    const all = b.match(/自分のキャラすべてが(.+?)の場合/);
    const okAll = !all || courtTops(cp()).every(x => fMatch(x.i.c, all[1]));
    if (okAll && /ポイントに-\d|を0にする|無効|登場させられ|失敗/.test(b.slice(b.indexOf('次の相手のターン中、')))) return true;
  }
  if (ph === 'draw') return /引|手札に加え/.test(b);
  if (ph === 'block' || ph === 'receive')
    return /(ブロック|レシーブ)ポイントに\+|パラメータ1つに\+|オフェンスポイントに-|引/.test(b);
  return /(サーブ|トス|アタック)ポイントに\+|パラメータ1つに\+|引|同時多発位置差攻撃/.test(b);
}
/* イベントを今使ってよいか（みんなのプレイから）：
 *   evCond：効果ぜんぶにかかる最初の「〜の場合、」を、使ったあとの手札で確かめる。満たさないとわかれば使わない
 *     （「自分の手札が4枚以下の場合、…」を手札6枚で使って何も起きない、をしない） */
const cpuEvOk = (p, i, W) => (!W.evCond || evCondOk(p, i)) && (!W.noAir || !airEv(p, i));
/* 空打ちになるイベントか（noAir。管理者の考え方）：
 *   ・回収するカードがない（「ドロップエリア／イベントエリアから…を手札に加える」の相手がいない、エリア1つにガッツがそろわない）
 *   ・ほかの効果（ポイントの上乗せ・無条件の「引く」・デッキから加える）があれば、空打ちとはみなさない */
function airEv(p, i) {
  const b = normT(i.c.text).replace(/\[=[^\]]*\]/g, '');
  if (/ポイントに|パラメータ1つに|ポイントを|デッキの上から|登場/.test(b) || freeDraw(p, b)) return false;
  let m = b.match(/自分のエリア1つから(.*?)ガッツ(\d+)枚を手札に加え/);
  if (m) {
    const f = m[1].replace(/カード名[のが]異なる|同じ所属の/g, ' '),
      un = /カード名/.test(m[1]),
      same = /同じ所属/.test(m[1]);
    return !ALLA.some(a => {
      const g = gutsOf(p, [a]).filter(x => fMatch(x.i.c, f)),
        n = l => (un ? new Set(l.map(x => nameKey(x.i.c.name))).size : l.length);
      if (!same) return n(g) >= +m[2];
      return [...new Set(g.flatMap(x => affsOf(x.i.c)))].some(
        k => k.length > 1 && !/^[1-3]年$/.test(k) && n(g.filter(x => affsOf(x.i.c).includes(k))) >= +m[2],
      );
    });
  }
  m = b.match(/自分の(ドロップエリア|イベントエリア)から([^。]*?)(\d+)枚(?:まで)?を手札に加え/);
  if (m) return !(m[1] === 'ドロップエリア' ? p.drop : p.ev).some(x => x !== i && fMatch(x.c, m[2].replace(/以外のカード/, '以外 ')));
  return false;
}
/* その文の「カードN枚を引く」が、いま本当に引けるか（「そのキャラが「芝山 優生」の場合、カード1枚を引く」は、そのキャラがいる時だけ） */
function freeDraw(p, b) {
  return b.split('。').some(x => {
    if (!/引/.test(x)) return false;
    const m = x.match(/そのキャラが「(.+?)」の場合/);
    if (!m) return true;
    const t = topOf(p.court[G.phase === 'receive' ? 'receive' : G.phase === 'block' ? 'center' : G.phase] || []);
    return !!t && sameName(t.c.name, m[1]);
  });
}
function evCondOk(p, i) {
  const b = normT(i.c.text)
    .replace(/\[=[^\]]*\]/g, '')
    .trim();
  const m = b.match(/^([^。]*?)の場合、/);
  if (!m || /場合に使える/.test(m[0])) return true;
  const k = p.hand.indexOf(i);
  if (k >= 0) p.hand.splice(k, 1);
  try {
    const pi = G.p.indexOf(p),
      ctx = { p, op: G.p[1 - pi], pi, self: i };
    for (const o of condGroups(m[1])) {
      let all = true;
      for (const a of o) {
        let r;
        try {
          r = atom(ctx, a);
        } catch (e) {
          r = null;
        }
        /* 読めない条件は「満たしているかも」として使う */
        if (r === null || r === undefined) return true;
        if (!r) {
          all = false;
          break;
        }
      }
      if (all) return true;
    }
    return false;
  } finally {
    if (k >= 0) p.hand.splice(k, 0, i);
  }
}
/* 守り（ブロック・レシーブ）の数値をどれだけ助けるか：ポイントの＋と、相手のオフェンスの－。all なら書いてある分をすべて足す */
const DEF_GAIN = /(?:レシーブ|ブロック)ポイントに\+(\d+)|パラメータ1つに\+(\d+)|オフェンスポイントに-(\d+)/g;
function defGain(c, all) {
  let n = 0;
  /* 「レシーブポイントが5以上の…を7にする」（これが "繋ぐ"ということだ）：5のキャラに使えば＋2。「6にする」も5から＋1とみる */
  if (cpuW(cp()).rcSet) {
    const m = normT(c.text).match(/レシーブポイントを(\d+)にする/);
    if (m && !/相手の/.test(c.text)) return Math.max(1, +m[1] - 5);
  }
  let b = normT(c.text);
  /* 「自分の梟谷のブロックキャラ1人をドロップすれば使える。」の先は、払えるブロックキャラがいる時だけ数える（音駒の専売特許） */
  const cost = all && cpuW(cp()).keepDef && b.match(/自分の([^。]*?)ブロックキャラ\d+人をドロップすれば/);
  if (cost && !courtTops(cp()).some(x => x.role === 'block' && fMatch(x.i.c, cost[1]))) b = b.slice(0, cost.index);
  for (const m of b.matchAll(DEF_GAIN)) {
    n += +(m[1] || m[2] || m[3]);
    if (!all) break;
  }
  return n;
}
/* 「以下から1つを選んで使える」で、その選択肢がいまの守りをいくつ上げるか（rcSet。いまのフェイズと関係のないものは 0） */
function optGain(p, o) {
  if (!cpuW(p).rcSet || (G.phase !== 'receive' && G.phase !== 'block')) return 0;
  const k = G.phase === 'receive' ? ['receive', 'rc', 'レシーブ'] : ['center', 'bl', 'ブロック'],
    t = topOf(p.court[k[0]]),
    f = o.match(/自分の(.*?)キャラ/);
  if (!t || (f && f[1] && !fMatch(t.c, f[1].replace(/ブロック|レシーブ/g, '')))) return 0;
  const v = pv(t, k[1]) || 0,
    lo = o.match(new RegExp(k[2] + 'ポイントが(\\d+)(以上)?の'));
  if (lo && (lo[2] ? v < +lo[1] : v !== +lo[1])) return 0;
  const set = o.match(new RegExp(k[2] + 'ポイントを(\\d+)にする')),
    add = o.match(new RegExp(k[2] + 'ポイントに\\+(\\d+)'));
  return set ? +set[1] - v : add ? +add[1] : 0;
}
/* 手札のイベントで、そのフェイズに見込める守りの上乗せ（それぞれ最初の1つだけ数える） */
function evBonus(p, ph) {
  return p.hand.filter(i => i.c.type === 'event' && evPh(i.c).includes(ph)).reduce((s, i) => s + defGain(i.c), 0);
}
/* 守りの途中（スキルのコストを払う時など）で、いま出ているキャラのスキルの＋まで入れた守りの値 */
function defWithSkill(p) {
  const rc = G.phase === 'receive',
    t = topOf(rc ? p.court.receive : p.court.center),
    sk = t && skillsOf(t.c)[0];
  let n = curDef();
  if (sk && sk.kind === 'appear' && G.busy) {
    const m = normT(sk.body).match(/このキャラの(?:(レシーブ|ブロック)ポイント|パラメータ1つ)に\+(\d+)/);
    if (m && (!m[1] || (m[1] === 'レシーブ') === rc)) n += +m[2];
  }
  return n;
}
const inDef = p => G && (G.phase === 'receive' || G.phase === 'block') && G.p[G.turn] === p && !!G.inc;
/* いまのフェイズに手札から使って、守りを上げられるカードか */
const defCard = c => defGain(c, true) > 0 && (c.type === 'event' ? evPh(c).includes(G.phase) : skillsOf(c)[0]?.kind === 'hand' && skillsOf(c)[0].phases.includes(G.phase));
/* 止めるのにこのあと必要なカードか（keepDef）。手札を払う時に、これを捨ててロストしない（小見のコストで「音駒の専売特許」を捨てた例） */
const needDef = (p, c) => inDef(p) && defCard(c) && defWithSkill(p) < G.inc.off;
/* 守りで、いま使えるイベント・手札のスキルを全部使っても止められないか（noWasteEv） */
function doomed(p, ph, off) {
  const ok = i => evPlayable(p, i) && evSkillOk(i);
  const cards = [...p.hand.filter(ok), ...handSkills(p)];
  /* ワンタッチ・ブロックを終わらせてドローへ、は読み切れないので、あれば諦めない */
  if (cards.some(i => /ワンタッチ|ドローフェイズになる|ブロックフェイズを終了/.test(normT(i.c.text)))) return false;
  const gain = cards.reduce((s, i) => s + defGain(i.c, true), 0);
  const bf = ph === 'block' && G.cur.opp && G.cur.opp.blockFail != null ? G.cur.opp.blockFail + 1 : 0;
  return curDef() + gain < Math.max(off, bf);
}
/* ========== CPU ==========
 * 判断の重み（CPU_W）。CPU同士の対戦（数千試合）と、管理者のプレイの記録から決めた値。プレイヤーごとに p.cpuW で上書きできる（調整用）。
 * それぞれの効果（前の設定との勝率・試合数）は各行のコメントに書いています。主な経緯：
 *   ・数手先を読む（look）：約65.6%（160試合）／イベント・手札スキルも先読み（lookFree）：約54.6%（480試合）
 *   ・管理者のプレイ（1回目 41試合・1664手）：引き直し・受け方・リベロでレシーブ など → 同じ手 約74.8%→約78%
 *   ・管理者のプレイ（2回目 141試合・5355手）：アタックで相手を弱くするイベント（atkDebuff）・引き直しでアタックも残す（mullAtk）・
 *     受け方の目安（recvSc 20） → 同じ手 約75.8%→約78%
 *   ・種類を貯めるデッキの「ラリーに使わない新しい名前を捨てる」（dropSafe）：約32%→約41%
 *   ・みんなのプレイ（199試合・2442手。5人分）：少し足りなくてもレシーブを出す（recvShort）・条件を満たさないイベントは使わない（evCond）
 *     → 同じ手 約74.5%→約76.2%、前の重みとのCPU同士 約52.8%（7000試合）
 *     試して外した案：ドローではレシーブでも使えるイベントを取っておく（同じ手は少し上がるが 約49%）・
 *     足りている時は引くイベントを使わない（同じ手は上がるが 約47%）・サーブキャラの選び方（svRc）・引き直しでイベントを多めに残す
 *   ・みんなのプレイ（268試合・5491手。6人分）：引く手札スキルは手札が少なくても使う（hskDraw）・手札が多い時は足りていれば引くイベントを使わない（drawEvHand 4）・
 *     計画のないトスも組み合わせで選ぶ（tossPlan）・余るレシーブを惜しむ（rcSave）・同じ名前が手札にあればレシーブに使う（recvDup）
 *     → 同じ手 約75.8%→約77.6%、前の重みとのCPU同士 約51.1%（12000試合）
 *     試して外した案：引き直しでレシーブキャラ・守りのイベントを多めに残す（約48.6〜49%）・受け方の目安 recvSc 25/30（変わらず）
 *   ・みんなのプレイ（109試合・7889手。5人分）：手札で重なっている名前から捨てる（dropDup）・もう少しブロックする（recvSc 40）
 *     → 同じ手（スキルの対象の選択は「手札から捨てる」だけ）約72.4%→約73.7%、前の重みとのCPU同士 約52.0%（28000試合）
 *     試して外した案：手札にない役（レシーブ・トス・アタック）のキャラを残す（重ねても伸びない）・サーブの値を軽く見て捨てる（約49%）・
 *     手札が多い時はドローで引くイベントを使わない（約49.9%）・引き直しでアタック2以上も残す（約49.5%）・計画で使うカードを捨てない（約49.8%）
 *   ・みんなのプレイ（282試合・3803手）と管理者の考え方：先読みを、出すキャラ・引き直し・イベント選び・コストを払うかまで広げた（lookApp・lookMull・lookEv・lookSkill）・
 *     空打ちをしない（noAir）・「7にする」を使う（rcSet）→ 前のCPUとの対戦 約66%（480試合。デッキを入れかえて2試合ずつ）
 *     試して外した案：回収イベントを必要な時まで決めうちで使わない（回収デッキの勝率 約43→36%）・先読みでセットのあとの手札や回収カードに点をつける（約40%）・
 *     候補を6つに増やす・読む回数を3倍にする（約51%で変わらず）
 * 試して効果がなかった（または弱くなった）ので外した案：攻めのイベントをフェイズで絞る・わざとロストする・
 *   相手の手札が少ないと攻め返す・強いカードの温存・ガッツを貯める計画・1人で止められるならブロック・
 *   アタックキャラが弱い時はトスのスキルを使わない（44〜48%）・相手のレシーブエリアに夜久がいる間はブロック（約51.5%）・
 *   木兎のガッツの奇数偶数を見込む（約48%）・種類を貯めるデッキで目標まで手札を捨てる（ラリーを守らない版 約48.5%）・
 *   1ラリー分のキャラをそろえる引き直し（管理者の引き直しのほうが強い） */
const CPU_W = {
  recvSc: 30, // 受け方：レシーブの計画の点がこれ以上ならブロックよりレシーブ（みんなのプレイ109試合から20→40：もう少しブロックする。同じ受け方 837→847/964、強さ 約51%・13000試合。282試合で40→30：同じ受け方 407→414/471、強さは約50%で変わらず・14000試合）
  offW: 10, // レシーブの計画：トス＋アタックの合計1点あたりの重み
  short: 5, // レシーブの計画：イベント頼みで足りる時の減点
  blockN: 100, // ブロックの計画：1人あたりの重み（大きいほど少人数で）
  svRc: 0.3, // サーブ：レシーブの高いキャラを温存する重み
  evMax: 3, // 1フェイズで使うイベント・手札スキルの上限
  hskHand: 3, // アタックフェイズの手札スキルは手札がこれより多い時だけ
  skHand: 3, // 手札を払うスキルは、手札がこれ以上ある時に使う（管理者のプレイから4→3）
  skHand1: 2, // 手札1枚を払うスキルは、手札がこれ以上ある時に使う（管理者のプレイから3→2）
  serveFirst: 0, // 先攻を選べる時にサーブを選ぶ（0ならレシーブ。管理者のプレイから学習：0のほうが強い）
  skillFac: 1, // キャラを選ぶ時、登場時スキルで上がるポイントをどれだけ見込むか（0〜1）
  recvVers: 5, // （管理者のプレイと約5%多く一致・強さは約50.2%） レシーブの計画：レシーブに使うキャラのトス＋アタックの重み（大きいほど、ほかに使い道のないリベロでレシーブ）
  recvAny: 1, // 1なら、トス・アタックがそろわなくても、止められるならレシーブする
  defNeed: 1, // （約51.8%・220試合） 1なら、ブロック・レシーブが足りている時は、引く効果のないコストつきスキルを使わない（管理者のプレイ）
  mullLite: 5, // 引き直しで残すレシーブキャラ：レシーブがこの値以上（約50.9%・440試合。管理者の引き直しに近づける）
  mullAtk: 3, // 0以外なら、引き直しでアタックがこの値以上のキャラも1枚残す（管理者の引き直しと同じ割合 約12%→約16%、強さは約50%で変わらず・2312試合）
  nextRally: 50, // 出したあとの手札で、次のラリー（レシーブ・トス・アタック）ができるならこの点を足す
  noWaste: 1, // 1なら、止められないとわかっている時はキャラを出さずにロスト（受け方はレシーブで1枚引く）
  lockAtk: 40, // レシーブの計画：「相手はブロックに失敗する」スキルが使えるアタックキャラ（二口など）にこの点を足す
  roleFit: 1, // レシーブの計画：トス向きのキャラをトスに置く小さな加点（同点の時の決め手）
  combo: 15, // レシーブの計画：トスキャラとアタックキャラの両方のスキルで＋が見込めるとき、この点を足す（一緒に使って高打点）
  tossSet: 1, // 1なら、「トスポイントを2にする」「イベントエリアから手札に加える」イベントも使う（おりこうさん）
  look: 24, // 数手先を読む：受け方とキャラの計画を決める時、候補ごとにこの回数まで裏で今のセットの終わりまで試す（0で読まない）
  lookPlans: 3, // 先読みで比べる計画：レシーブ・ブロックそれぞれ点の高い順にこの数まで
  lookMargin: 0, // 先読み：ふだんの手よりこの割合（0〜1）以上セットを取れる時だけ手を変える
  lookFree: 1, // 1なら、イベント・手札スキルを使うか温存するかも先読みで決める
  lookApp: 4, // サーブ・トス・アタック・レシーブ・ブロックで出すキャラも、この数の候補まで先読みで比べる（0で読まない。6だと弱くなった）
  lookMull: 1, // 1なら、引き直しも先読みで比べる
  lookEv: 4, // イベント・手札スキルを、パスとほかのカードもふくめてこの数まで先読みで比べる（使うか、次のターンに取っておくか）
  lookSkill: 1, // 1なら、「出すけれどガッツや手札は払わない」も先読みで比べる（みんなのプレイ：判断がちがった54回のうち42回は、人が払わない。強さ 約51%・480試合）
  lookMs: 900, // 先読み1回にかける時間の上限（ミリ秒。1ターンに何度も読むので短めに）
  evVal: 2, // 0以外なら、回収のイベント以外のイベントの価値をこの値にする（手札を捨てる時に先に捨てる）
  drawEv: 1, // 1なら、ブロック・レシーブのフェイズで、ポイントが足りていても「引く」イベントを使う
  atkDebuff: 1, // 1なら、アタック・サーブで「次の相手のターン中、相手の〜に－」などのイベントも使う（管理者のプレイ141試合から。和久南の勝率 約20%→約37%・476試合、全体 約51%・1734試合。管理者と同じ手 約76%→約78%）
  noWasteEv: 1, // 1なら、ブロック・レシーブで、使えるイベント・スキルを全部使っても止められない時は使わずに温存する（管理者の考え方。強さは約50%で変わらず・1156試合）
  dropSafe: 1, // 種類を貯めるデッキ（烏野_8種・稲荷崎など）：このラリーで使わない「ドロップエリアにまだない名前」のキャラを捨てる候補にしやすくし、手札を捨てるコストも進んで払う（管理者の考え方。烏野_8種・稲荷崎_6種の勝率 約32%→約41%・1632試合）
  dropDup: 8, // 0以外なら、手札に同じ名前のキャラがもう1枚あるカードの価値をこの点だけ下げ、先に捨てる（みんなのプレイ109試合から。手札から捨てるカードの一致 56→115/246、強さ 約51%・10000試合）
  dropSafeW: 30, // dropSafe の「捨てやすさ」（60だと約38%に下がる）
  recvShort: 2, // レシーブで止めるのに少し（この点まで）足りない時も、いちばんレシーブの高いキャラを出す（みんなのプレイ199試合から。同じ手 約74.5%→約75.5%、強さ 約51%）
  mullRc2: 0, // 0以外なら、引き直しでレシーブがこの値以上のキャラをもう1枚残す（みんなのプレイ268試合で試したが弱くなった 約48.6%・3000試合。0のまま）
  mullEv: 0, // 0以外なら、引き直しで守りに使えるイベントをこの枚数まで残す（同じく 約49%。0のまま）
  hskDraw: 1, // 1なら、アタックフェイズでも、引く・手札に加える手札スキルは手札が少なくても使う（みんなのプレイ268試合。日向 翔陽 HV-P03-001 など）
  drawEvHand: 5, // 0以外なら、守りが足りている時の「引く」イベント（drawEv）は、手札がこの枚数以下の時だけ使う（みんなのプレイ268試合。282試合で4→5、強さは変わらず）
  recvDup: 1, // 1なら、レシーブに使うキャラと同じ名前のカードがまだ手札にあれば、そのトス・アタックを惜しまない（みんなのプレイ268試合）
  rcSave: 1, // レシーブの計画：止めるのに余るレシーブ1点あたりの減点（弱いアタックにリベロを使わない。みんなのプレイ268試合）
  tossPlan: 1, // 1なら、計画がない時のトスキャラも、トスとアタックの組み合わせで選ぶ（みんなのプレイ268試合）
  oddAtk: 1, // 1なら、「アタックエリアのガッツが奇数なら+5」のキャラ（梟谷の木兎）を、赤葦のガッツの払い方で奇数に合わせて出し、イベントを重ねる（管理者の考え方。梟谷の勝率 約52%→約69%・5000試合）
  oddKeep: 3, // oddAtk のキャラが手札に1枚だけの時、サーブ・レシーブ・ブロックに使うのを惜しむ点（攻めの決め手に取っておく）
  mullOdd: 1, // 1なら、oddAtk のキャラを引き直しで1枚残す（みんなの引き直しと同じ手 6→10/63。oddKeep と合わせて梟谷の勝率 約67%→約69%・4000試合）
  evenVs: 2, // 音駒相手は、トス＋アタックが偶数になる組み合わせを少し優先する点（10で1点ぶん。管理者の考え方。強さは約48.0→48.2%で変わらず。5以上や、偶数をくずすイベントをがまんする形は弱くなった）
  keepDef: 1, // 1なら、止めるのにこのあと使うイベント・手札スキルを、手札のコストで捨てない。払っても止められない時は手札を払わない（管理者のプレイ）
  noAir: 1, // 1なら、回収するカードがない時の回収イベントや、引けない時の「引く」イベントを使わない（空打ちをしない。管理者の考え方。同じ手 2038→2043/2697）
  rcSet: 1, // 1なら、「レシーブポイントを7にする」（これが "繋ぐ"ということだ）を、5のキャラへの＋2として見込み、選ぶ（みんなのプレイ。音駒の勝率 約48.0→49.3%・2000試合）
  hsKeep: 2, // レシーブフェイズに手札から使うキャラ（縁下 力・芝山 優生など）を、捨てたり普通に出したりしにくくする点（管理者の考え方。強さはほぼ変わらず。8だと弱い）
  evCond: 1, // 1なら、「自分の手札が4枚以下の場合、…」のような、効果ぜんぶにかかる条件を満たさないイベントは使わない（みんなのプレイ199試合から。同じ手 約75.5%→約76.2%、強さ 約53%）
};
const cpuW = p => p.cpuW || CPU_W;
/* 登場時スキルでそのポイントがどれだけ上がりそうかの見込み（コストを払えそうにない時は0）。
   area：出すエリア（serve / block / receive / toss / attack）、k：見たいポイント */
const GAIN_CACHE = new Map();
function skillGain(p, i, area, k) {
  const sk = skillsOf(i.c)[0];
  if (!sk || sk.kind !== 'appear' || !(sk.areas.includes(area) || sk.areas.includes('any'))) return 0;
  const key = i.c.id + '|' + area + '|' + k;
  let g = GAIN_CACHE.get(key);
  if (g === undefined) {
    const b = normT(sk.body);
    g = { n: 0, guts: 0, hand: 0 };
    for (const m of b.matchAll(rxg`このキャラの(?:(${RX_P})ポイント|パラメータ1つ)に\+(\d+)`))
      if (!m[1] || PK[m[1]] === k) g.n += +m[2];
    const gm = b.match(/(\d+)ガッツ/);
    if (gm) g.guts = +gm[1];
    /* どのエリアのガッツを払うか（書いていなければ、このキャラを出すエリア） */
    const ga = gm ? areasIn(b.slice(0, gm.index)) : [];
    g.gutsAreas = /コート/.test(b) ? ALLA : ga.length ? ga : null;
    if (/手札から.*?(?:ドロップ|置)/.test(b)) g.hand = 1;
    GAIN_CACHE.set(key, g);
  }
  if (!g.n) return 0;
  if (g.guts) {
    /* 出すと今の一番上がガッツになるので、そのエリアにあるカードすべてが払える分 */
    const own = area === 'block' ? 'center' : area;
    const have = (g.gutsAreas || [own]).reduce(
      (s, a) => s + (a === own ? p.court[a].length : gutsOf(p, [a]).length),
      0,
    );
    if (have < g.guts) return 0;
  }
  if (g.hand && p.hand.length < 4) return 0;
  return g.n;
}
/* CPUの見込みのポイント（印刷の値＋スキルの見込み） */
/* ---------- ガッツの奇数・偶数で強くなるアタックキャラ（梟谷の木兎 光太郎 HV-P01-043 など。oddAtk） ----------
   カード名ではなく効果の文で見分ける：「自分のアタックエリアのガッツの数が奇数の場合」＋アタックポイントに+N */
const ODD_CACHE = new Map();
function oddOf(c) {
  let r = ODD_CACHE.get(c.id);
  if (r === undefined) {
    const b = normT(c.text || ''),
      m = c.type === 'char' && b.match(/自分のアタックエリアのガッツの数が(奇数|偶数)の場合/),
      n = m && b.match(/アタックポイントに\+(\d+)/),
      a = b.match(/自分のキャラすべてが(.+?)で/);
    r = m && n ? { rem: m[1] === '奇数' ? 1 : 0, n: +n[1], aff: a ? a[1] : '' } : null;
    ODD_CACHE.set(c.id, r);
  }
  return r;
}
/* アタックエリアに len 枚ある所へ i を出すと、その効果が使えるか（len 枚がそのままガッツになる）。t：このあとトスに出すキャラ */
function oddOk(p, i, len, t) {
  const o = oddOf(i.c);
  if (!o || len % 2 !== o.rem) return false;
  const all = courtTops(p).filter(x => x.area !== 'attack' && !(t && x.area === 'toss'));
  return !o.aff || [...all.map(x => x.i), i, ...(t ? [t] : [])].every(x => fMatch(x.c, o.aff));
}
/* 「トスエリアとアタックエリアから合計Nガッツ払えば」のトスキャラ（赤葦 京治 HV-P01-045 など）が払う枚数と、回収できる名前 */
function oddPayer(t) {
  const b = normT((t && t.c.text) || ''),
    m = b.match(/自分の([^。]*?アタックエリア[^。]*?)から合計(\d+)ガッツ払えば/),
    r = b.match(/ドロップエリアから「([^」]+)」\d+枚(?:まで)?を手札に加える/);
  return m && /トスエリア/.test(m[1]) ? { n: +m[2], back: r ? r[1] : '' } : null;
}
/* アタックエリアから何枚払えば、残り（＝木兎を出した時のガッツ）が奇数（偶数）になるか。多く払う順。ta：トスエリアのガッツの枚数 */
function oddCuts(p, n, ta, rem) {
  const L = p.court.attack.length,
    r = [];
  for (let k = Math.min(n, L - 1); k >= 0; k--) if (n - k <= ta && (L - k) % 2 === rem) r.push(k);
  return r;
}
/* いまの盤面でトスに t を出したあと、アタックに a を出した時の「奇数」の効果の見込み */
function oddGain(p, t, a) {
  const o = oddOf(a.c);
  if (!o) return 0;
  const pay = t && oddPayer(t);
  if (pay) {
    const ta = p.court.toss.length;
    if (ta + Math.max(0, p.court.attack.length - 1) >= pay.n)
      return oddCuts(p, pay.n, ta, o.rem).length && oddOk(p, a, o.rem, t) ? o.n : 0;
  }
  return oddOk(p, a, p.court.attack.length, t) ? o.n : 0;
}
/* 払うガッツを、残りが奇数（偶数）になるように選ぶ（items の点を書きかえる。選択は点の低い順に n 枚） */
function oddPay(ctx, items, n) {
  const p = ctx.p;
  if (!cpuW(p).oddAtk || G.phase !== 'toss' || !ctx.self) return items;
  const pay = oddPayer(ctx.self);
  if (!pay || pay.n !== n) return items;
  const inA = items.filter(x => p.court.attack.includes(x.val)),
    inT = items.filter(x => !inA.includes(x));
  /* アタックに出したいキャラ：手札にあるか、ドロップから（いま払うものも）回収できる */
  const here = p.hand.find(i => oddOf(i.c)),
    back = i => pay.back && oddOf(i.c) && sameName(i.c.name, pay.back),
    drop = !here && p.drop.find(back),
    paid = !here && !drop && inA.concat(inT).map(x => x.val).find(back),
    want = here || drop || paid || p.deck.find(i => oddOf(i.c)); // どこにもなければ、このあと引いた時のために奇数にだけしておく
  if (!want) return items;
  const o = oddOf(want.c);
  if (!oddOk(p, want, o.rem)) return items;
  const sc = (a, b) => (a.score || 0) - (b.score || 0),
    must = !!paid; // 払って回収するしかない時は、そのカードを必ず払う
  let best = null;
  for (const k of oddCuts(p, n, inT.length, o.rem)) {
    const A = inA.slice().sort(sc),
      T = inT.slice().sort(sc);
    if (must) for (const L of [A, T]) L.sort((x, y) => (y.val === want) - (x.val === want) || sc(x, y));
    const s = [...A.slice(0, k), ...T.slice(0, n - k)];
    if (must && !s.some(x => x.val === want)) continue;
    best = s;
    break; // アタックエリアから多く払う（トスのガッツは、次の「4ガッツ払えば」に残す）
  }
  if (best) for (const x of best) x.score = (x.score || 0) - 1000;
  return items;
}
/* 攻めの決め手（奇数の木兎）を、サーブ・レシーブ・ブロックに使うのを惜しむ点（手札に2枚以上あれば惜しまない） */
const oddLoss = (p, i, W) =>
  W.oddAtk && W.oddKeep && oddOf(i.c) && p.hand.filter(x => oddOf(x.c)).length < 2 ? W.oddKeep : 0;
/* ---------- 音駒相手は打点を偶数に（evenVs） ----------
   音駒の守りは 5・7（リベロ5・+2・「7にする」）と奇数が多いので、同じくらいなら1つ上の偶数で打つ（管理者の考え方）。
   相手の見えているカード（コート・ドロップ・イベント）だけで音駒かどうかを見分ける */
function vsEven(p) {
  if (!cpuW(p).evenVs) return false;
  const q = G.p[1 - G.p.indexOf(p)],
    seen = [...ALLA.flatMap(a => q.court[a] || []), ...q.court.sides, ...q.drop].filter(i => i.c.type === 'char');
  return seen.length >= 3 && seen.filter(i => fMatch(i.c, '音駒')).length >= seen.length * 0.7;
}
const evenAdd = (p, n, even) => (even && n % 2 === 0 ? cpuW(p).evenVs : 0);
/* 「レシーブフェイズに手札から使う」スキルのキャラ（縁下 力・芝山 優生など）。高い打点を止める切り札なので大事にする（hsKeep） */
const HS_RC = new Map();
function isHsRc(c) {
  let r = HS_RC.get(c.id);
  if (r === undefined) {
    const sk = c.type === 'char' && skillsOf(c)[0];
    HS_RC.set(c.id, (r = !!(sk && sk.kind === 'hand' && sk.phases.includes('receive'))));
  }
  return r;
}
const pvE = (p, i, k, area) => {
  const v = pv(i, k);
  return v == null ? v : v + cpuW(p).skillFac * skillGain(p, i, area, k);
};
const chars = h => h.filter(isChar);
const atkVal = (a, p, t) => {
  if (!p) return pv(a, 'at') ?? -99;
  /* 奇数・偶数の条件つきのキャラは、条件を満たせる時だけ見込む */
  if (cpuW(p).oddAtk && oddOf(a.c)) return (pv(a, 'at') ?? -99) + oddGain(p, t, a);
  return pvE(p, a, 'at', 'attack') ?? -99;
};
/* 手札（used を除く）で、次のラリーのレシーブ・トス・アタックがそろうか（管理者の考え方） */
function hasTrio(p, used) {
  const H = chars(p.hand).filter(i => !used.includes(i));
  return H.some(
    r =>
      pv(r, 'rc') != null &&
      H.some(
        t =>
          t !== r &&
          pv(t, 'ts') != null &&
          !sameName(t.c.name, r.c.name) &&
          H.some(a => a !== r && a !== t && pv(a, 'at') != null && !sameName(a.c.name, t.c.name)),
      ),
  );
}
/* アタックキャラ a の登場時スキルで「相手はブロックに失敗する」が使えるか（トスキャラ t の条件つき。二口 堅治など） */
function lockSkill(a, t) {
  const b = normT(a.c.text);
  if (!/相手はブロックに失敗する/.test(b)) return false;
  const m = b.match(/自分のトスキャラが(.+?)の場合/);
  return !m || fMatch(t.c, m[1]);
}
/* トス向きの度合い：トス−アタック（セッターなら＋1） */
const fitTs = i => (pv(i, 'ts') || 0) - (pv(i, 'at') || 0) + (/セッター|^S$/.test(i.c.pos || '') ? 1 : 0);
function planReceive(p, off, exclude) {
  return planReceiveAll(p, off, exclude)[0] || null;
}
/* レシーブの計画（受け・トス・アタックの組み合わせ）を、点の高い順にすべて */
function planReceiveAll(p, off, exclude) {
  const W = cpuW(p);
  const H = chars(p.hand).filter(i => i !== exclude),
    bonus = evBonus(p, 'receive');
  const all = [],
    even = vsEven(p);
  for (const r of H) {
    const rc = pvE(p, r, 'rc', 'receive');
    if (rc == null || rc + bonus < off) continue;
    for (const t of H) {
      if (t === r || pv(t, 'ts') == null || t.c.name === r.c.name) continue;
      const tv = pvE(p, t, 'ts', 'toss');
      for (const a of H) {
        if (a === r || a === t || a.c.name === t.c.name) continue;
        const av = atkVal(a, p, t);
        if (av < 0) continue;
        /* recvDup：同じ名前のカードがほかにも手札にあれば、レシーブに使っても攻めの手はなくならない（みんなのプレイ：森 行成が2枚ある時など） */
        const dupR = W.recvDup && H.some(x => x !== r && x !== t && x !== a && sameName(x.c.name, r.c.name));
        const sc =
          (tv + av) * W.offW +
          evenAdd(p, tv + av, even) -
          (W.hsKeep ? [r, t, a].filter(x => isHsRc(x.c)).length * W.hsKeep : 0) -
          (W.recvVers && !dupR ? W.recvVers * ((pv(r, 'at') || 0) + (pv(r, 'ts') || 0)) : 0) -
          /* rcSave：止めるのに余るレシーブは、次の強いアタックのために取っておく（みんなのプレイ：弱いアタックにはリベロを使わない） */
          (W.rcSave && off > 0 ? W.rcSave * Math.max(0, rc - off) : 0) -
          (rc < off ? W.short : 0) -
          oddLoss(p, r, W) * W.offW +
          (W.nextRally && hasTrio(p, [r, t, a]) ? W.nextRally : 0) +
          (W.lockAtk && lockSkill(a, t) ? W.lockAtk : 0) +
          /* 同じ点なら、トス向きのキャラ（S・トス＞アタック）をトスに、アタック向きをアタックに（侑をアタックに回さない） */
          (W.roleFit ? W.roleFit * (fitTs(t) - fitTs(a)) : 0) +
          (W.combo && skillGain(p, t, 'toss', 'ts') > 0 && skillGain(p, a, 'attack', 'at') > 0 ? W.combo : 0);
        all.push({ r, t, a, sc });
      }
    }
  }
  return all.sort((x, y) => y.sc - x.sc);
}
/* トス・アタックの組み合わせ（レシーブを出したあと、計画がない時）を点の高い順に。点の付け方は planReceiveAll と同じ */
function planTA(p) {
  const W = cpuW(p),
    H = chars(p.hand).filter(i => !validAppear('toss', [i])),
    even = vsEven(p),
    all = [];
  for (const t of H) {
    if (pv(t, 'ts') == null) continue;
    const tv = pvE(p, t, 'ts', 'toss');
    for (const a of H) {
      if (a === t || sameName(a.c.name, t.c.name)) continue;
      const av = atkVal(a, p, t);
      if (av < 0) continue;
      const sc =
        (tv + av) * W.offW +
        evenAdd(p, tv + av, even) -
        (W.hsKeep ? [t, a].filter(x => isHsRc(x.c)).length * W.hsKeep : 0) +
        (W.nextRally && hasTrio(p, [t, a]) ? W.nextRally : 0) +
        (W.lockAtk && lockSkill(a, t) ? W.lockAtk : 0) +
        (W.roleFit ? W.roleFit * (fitTs(t) - fitTs(a)) : 0) +
        (W.combo && skillGain(p, t, 'toss', 'ts') > 0 && skillGain(p, a, 'attack', 'at') > 0 ? W.combo : 0);
      all.push({ t, a, sc });
    }
  }
  return all.sort((x, y) => y.sc - x.sc);
}
function planBlock(p, off) {
  return planBlockAll(p, off)[0] || null;
}
/* ブロックの計画（1〜3人の組み合わせ）を、少ない人数・低い合計の順にすべて */
function planBlockAll(p, off) {
  if (G.inc && G.inc.noBlock) return [];
  const W = cpuW(p);
  const bo = G.inc && G.inc.blockout;
  const bonus = evBonus(p, 'block');
  /* 相手の「ディフェンスがN以下ならブロック失敗」（二口 堅治）があれば、N+1 以上が必要 */
  const bf = G.cur && G.cur.opp && G.cur.opp.blockFail,
    need = bf != null ? Math.max(off, bf + 1) : off;
  const H = chars(p.hand).filter(i => pv(i, 'bl') != null && !(bo != null && i.c.bl != null && i.c.bl <= bo));
  const all = [];
  const consider = s => {
    if (new Set(s.map(i => i.c.name)).size < s.length) return;
    const sum = s.reduce((a, i) => a + pvE(p, i, 'bl', 'block'), 0);
    if (sum + bonus < need) return;
    /* ブロックしたあとも次のラリーができるなら、そのブロックを選びやすく（点が小さいほど選ばれる） */
    const sc =
      s.length * W.blockN +
      sum -
      (W.nextRally && hasTrio(p, s) ? W.nextRally : 0) +
      s.reduce((a, i) => a + oddLoss(p, i, W) * W.offW, 0);
    all.push({ list: s.slice().sort((a, b) => pv(b, 'bl') - pv(a, 'bl')), sc });
  };
  for (let a = 0; a < H.length; a++) {
    consider([H[a]]);
    for (let b = a + 1; b < H.length; b++) {
      consider([H[a], H[b]]);
      for (let c = b + 1; c < H.length; c++) consider([H[a], H[b], H[c]]);
    }
  }
  return all.sort((x, y) => x.sc - y.sc);
}
/* 引き直しで残すカード（管理者のプレイから）：
   レシーブが mullLite 以上の1枚・トス2以上の1枚・アタックが mullAtk 以上の1枚（名前が重ならないもの）・
   ドローで使えるイベント1枚だけ残し、あとは全部引き直す */
function mullKeep(p, W) {
  const H = chars(p.hand),
    v = (i, k) => pv(i, k) || 0,
    keep = [];
  const best = (f, ok) =>
    H.filter(i => !keep.includes(i) && ok(i) && !keep.some(k => sameName(k.c.name, i.c.name))).sort(
      (a, b) => f(b) - f(a),
    )[0];
  const add = i => i && keep.push(i);
  add(best(i => v(i, 'rc'), i => v(i, 'rc') >= W.mullLite));
  add(best(i => v(i, 'ts') * 10 + v(i, 'at'), i => v(i, 'ts') >= 2));
  if (W.mullAtk) add(best(i => v(i, 'at') * 10 + v(i, 'rc'), i => v(i, 'at') >= W.mullAtk));
  if (W.oddAtk && W.mullOdd) add(H.find(i => !keep.includes(i) && oddOf(i.c)));
  add(p.hand.find(i => i.c.type === 'event' && (i.c.ph || []).includes('draw')));
  /* mullRc2：レシーブがこの値以上のキャラをもう1枚残す（名前が同じでもよい。みんなのプレイ） */
  if (W.mullRc2) add(H.filter(i => !keep.includes(i) && v(i, 'rc') >= W.mullRc2).sort((a, b) => v(b, 'rc') - v(a, 'rc'))[0]);
  /* mullEv：守り（ブロック・レシーブ）に使えるイベントをこの枚数まで残す（みんなのプレイ） */
  if (W.mullEv)
    p.hand
      .filter(i => !keep.includes(i) && i.c.type === 'event' && defGain(i.c) > 0 && evPh(i.c).some(x => x === 'receive' || x === 'block'))
      .slice(0, W.mullEv)
      .forEach(add);
  return keep;
}
function cpuStep() {
  if (!G || G.over || !G.wait || G.pause) return;
  if (G.busy || G.picking) return schedCpu(400);
  const w = G.wait,
    p = G.p[w.who];
  if (!p.cpu) return;
  const W = cpuW(p);
  if (w.kind === 'servechoice') return act('servechoice', W.serveFirst !== 0);
  if (w.kind === 'mulligan') {
    if (W.lookMull && W.look > 0 && !SIM && !CPU_DRY && !w.noLook) return cpuLookMull(w);
    const keep = mullKeep(p, W);
    return act(
      'mull',
      p.hand.filter(i => !keep.includes(i)).map(i => i.u),
    );
  }
  const off = G.inc ? G.inc.off : 0;
  if (w.kind === 'appear' && W.lookApp && W.look > 0 && !SIM && !CPU_DRY && !w.noLook) return cpuLookAppear(w);
  if (w.kind === 'choose' && W.look > 0 && !SIM && !CPU_DRY && !w.noLook) return cpuLookPlans(w);
  if (w.kind === 'choose') {
    const r = planReceive(p, off),
      b = planBlock(p, off);
    if (r && (off <= 0 || !b || r.sc >= W.recvSc)) {
      G.cur.plan = { type: 'r', ...r };
      return act('choose', 'receive');
    }
    if (b) {
      G.cur.plan = { type: 'b', list: b.list };
      return act('choose', 'block');
    }
    if (r) {
      G.cur.plan = { type: 'r', ...r };
      return act('choose', 'receive');
    }
    return act(
      'choose',
      W.noWaste || (G.inc && G.inc.noBlock)
        ? 'receive'
        : chars(p.hand).some(i => pv(i, 'bl') != null)
          ? 'block'
          : 'receive',
    );
  }
  if (w.kind === 'appear') {
    const pl = G.cur.plan || {},
      has = i => i && p.hand.includes(i);
    let pick = null;
    if (w.area === 'serve') {
      const c = chars(p.hand)
        .filter(i => pv(i, 'sv') != null)
        .map(i => [
          i,
          pvE(p, i, 'sv', 'serve') -
            (pv(i, 'rc') || 0) * W.svRc -
            oddLoss(p, i, W),
        ])
        .sort((a, b) => b[1] - a[1])
        .map(x => x[0]);
      pick = c[0] ? [c[0]] : null;
    }
    if (w.area === 'block') {
      if (pl.list && pl.list.every(has) && !validAppear('block', pl.list)) pick = pl.list;
      else {
        const b = planBlock(p, off);
        pick = b ? b.list : null;
        if (!pick && !W.noWaste) {
          const bo = G.inc && G.inc.blockout,
            c = chars(p.hand)
              .filter(i => !validAppear('block', [i]) && !(bo != null && i.c.bl <= bo))
              .sort((a, b) => pv(b, 'bl') - pv(a, 'bl'));
          const s = [];
          for (const i of c) if (s.length < 3 && !s.some(x => x.c.name === i.c.name)) s.push(i);
          pick = s.length ? s : null;
        }
      }
    }
    if (w.area === 'receive') {
      if (has(pl.r)) pick = [pl.r];
      else {
        const r = planReceive(p, off);
        const bonus = evBonus(p, 'receive');
        if (r) {
          G.cur.plan = { type: 'r', ...r };
          pick = [r.r];
        } else if (W.recvAny && chars(p.hand).some(i => pvE(p, i, 'rc', 'receive') + bonus >= off)) {
          /* トス・アタックがそろっていなくても、止められるならレシーブする（このあとのイベントで引けるかもしれない） */
          pick = [
            chars(p.hand)
              .filter(i => pvE(p, i, 'rc', 'receive') + bonus >= off)
              .sort(
                (a, b) =>
                  (pv(a, 'at') || 0) + (pv(a, 'ts') || 0) - (pv(b, 'at') || 0) - (pv(b, 'ts') || 0) ||
                  pvE(p, b, 'rc', 'receive') - pvE(p, a, 'rc', 'receive'),
              )[0],
          ];
        } else if (
          !W.noWaste ||
          (W.recvShort && chars(p.hand).some(i => pvE(p, i, 'rc', 'receive') + bonus + W.recvShort >= off))
        ) {
          const c = chars(p.hand)
            .filter(i => pv(i, 'rc') != null)
            .sort((a, b) => pvE(p, b, 'rc', 'receive') - pvE(p, a, 'rc', 'receive'));
          pick = c[0] ? [c[0]] : null;
        }
      }
    }
    if (w.area === 'toss') {
      let ta;
      if (has(pl.t) && !validAppear('toss', [pl.t])) pick = [pl.t];
      else if ((ta = W.tossPlan && planTA(p)[0])) {
        /* tossPlan：計画がない時も、トスとアタックの組み合わせで選ぶ（アタックに使えるキャラをトスに使わない。みんなのプレイ） */
        G.cur.plan = { type: 'r', ...(G.cur.plan || {}), t: ta.t, a: ta.a };
        pick = [ta.t];
      } else {
        const c = chars(p.hand)
          .filter(i => !validAppear('toss', [i]))
          .sort((a, b) => pvE(p, b, 'ts', 'toss') - pvE(p, a, 'ts', 'toss'));
        pick = c[0] ? [c[0]] : null;
      }
    }
    if (w.area === 'attack') {
      /* 奇数・偶数の条件を満たしているキャラがいれば、計画より先に出す（oddAtk） */
      const od = W.oddAtk && p.hand.filter(i => oddOf(i.c) && !validAppear('attack', [i]) && oddOk(p, i, p.court.attack.length)).sort((a, b) => atkVal(b, p) - atkVal(a, p))[0];
      if (od) pick = [od];
      else if (has(pl.a) && !validAppear('attack', [pl.a]) && !(W.oddAtk && oddOf(pl.a.c))) pick = [pl.a];
      else {
        const even = vsEven(p),
          ts = pv(topOf(p.court.toss), 'ts') || 0,
          v = i => atkVal(i, p) * W.offW + evenAdd(p, ts + atkVal(i, p), even);
        const c = chars(p.hand)
          .filter(i => !validAppear('attack', [i]))
          .sort((a, b) => v(b) - v(a));
        pick = c[0] ? [c[0]] : null;
      }
    }
    return pick && !validAppear(w.area, pick)
      ? act(
          'appear',
          pick.map(i => i.u),
        )
      : act('noappear');
  }
  if (w.kind === 'free') {
    const ph = G.phase;
    G.cur.cpuN = G.cur.cpuN || {};
    const n = G.cur.cpuN[ph] || 0;
    /* 奇数の木兎などが決まったアタックは、イベントを重ねて押し切る（oddAtk。温存と比べず、枚数の上限もゆるめる） */
    const topA = ph === 'attack' && topOf(p.court.attack),
      push = !!(W.oddAtk && topA && oddOf(topA.c) && (pv(topA, 'at') || 0) >= oddOf(topA.c).n),
      evMax = push ? Math.max(W.evMax, 6) : W.evMax;
    if (!push && W.lookEv && W.look > 0 && !SIM && !CPU_DRY && !w.noLook) return cpuLookEv(w);
    const def = ph === 'block' || ph === 'receive';
    const need = def ? !defOk(curDef(), off) : true;
    /* どうやってもこのラリーはロストする時は、イベントや手札のスキルを使わずに温存する（次のターン以降のため） */
    if (def && need && W.noWasteEv && doomed(p, ph, off)) return act('pass');
    /* 足りていても「引く」イベントは使う（drawEv） */
    const drawE =
      def && !need && W.drawEv && n < evMax && !(W.drawEvHand && p.hand.length > W.drawEvHand)
        ? p.hand.find(i => evPlayable(p, i) && evSkillOk(i) && cpuEvOk(p, i, W) && (W.noAir ? freeDraw(p, normT(i.c.text)) : /引/.test(normT(i.c.text))))
        : null;
    /* カードを使う手は、先読みで「使う」と「温存（パス）」を比べる（lookFree） */
    const use = (a, i) => {
      G.cur.cpuN[ph] = n + 1;
      if (!push && W.lookFree && W.look > 0 && !SIM && !CPU_DRY && !w.noLook) return cpuLookFree(w, [a, i.u]);
      return act(a, i.u);
    };
    if (drawE) return use('event', drawE);
    if (n < evMax && need) {
      const e = p.hand.find(
        i =>
          evPlayable(p, i) &&
          evSkillOk(i) &&
          cpuEvOk(p, i, W) &&
          cpuLikes(i.c, ph),
      );
      if (e) return use('event', e);
      /* hskDraw：引く・手札に加える手札スキルは、手札が少なくても使う（使っても手札が減らない。みんなのプレイ） */
      const h = handSkills(p).find(
        i =>
          cpuLikes(i.c, ph) &&
          (ph !== 'attack' || p.hand.length > W.hskHand || (W.hskDraw && /引|手札に加え/.test(normT(i.c.text)))),
      );
      if (h) return use('hskill', h);
    }
    return act('pass');
  }
}
/* ========== 先読み（シミュレーション） ==========
 * 今の試合をコピーして、画面に出さずに裏で進める。本物の試合（G）・画面・保存データは変えない。
 *   simClone(G, me, rnd)：コピーを作る。me から見えない情報（相手の手札・両者のデッキ・セットカード）は
 *     混ぜ直す（ずるをしない）。両者ともCPUが操作する
 *   simRun(g, { stop, maxSteps })：コピーを stop(g) が true になるまで進め、本物の状態に戻してから結果を返す
 * 裏で進めている間（SIM が null でない間）は、画面の操作を受け付けない（15-input.js） */
let SIM = null;
/* setTimeout の最低待ち時間（数ミリ秒）を避けて、すぐ次に進めるための仕組み */
const simQueue = [],
  simChan = new MessageChannel();
simChan.port1.onmessage = () => {
  const f = simQueue.shift();
  if (f) f();
};
const simTick = f => {
  simQueue.push(f);
  simChan.port2.postMessage(0);
};
/* 決まった乱数の並び（同じ seed なら同じ結果） */
function simRand(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/* 対戦の中身のコピー。カードそのもの（c）は対戦中に書きかえないので共有し、ログは写さない（structuredClone より速い） */
function simCopy(src) {
  const seen = new Map();
  const cp = v => {
    if (v === null || typeof v !== 'object') return v;
    let r = seen.get(v);
    if (r) return r;
    if (Array.isArray(v)) {
      seen.set(v, (r = new Array(v.length)));
      for (let n = 0; n < v.length; n++) r[n] = cp(v[n]);
      return r;
    }
    if (v instanceof Set) {
      seen.set(v, (r = new Set()));
      for (const x of v) r.add(cp(x));
      return r;
    }
    if (v instanceof Map) {
      seen.set(v, (r = new Map()));
      for (const [a, b] of v) r.set(cp(a), cp(b));
      return r;
    }
    seen.set(v, (r = { ...v }));
    for (const a in r) if (a !== 'c' && typeof r[a] === 'object' && r[a] !== null) r[a] = cp(r[a]);
    return r;
  };
  return cp({ ...src, log: [], wait: src.wait && { ...src.wait } });
}
function simClone(src, me, rnd) {
  const g = simCopy(src);
  for (const p of g.p) p.cpu = true;
  Object.assign(g, { mode: 'cvc', fast: true, pause: false, picking: false, showLog: false });
  g.switchTo = null;
  const sh = a => {
    for (let k = a.length - 1; k > 0; k--) {
      const j = Math.floor(rnd() * (k + 1));
      [a[k], a[j]] = [a[j], a[k]];
    }
    return a;
  };
  /* 相手の手札・デッキ・セットカードは見えないので、まとめて混ぜて配り直す */
  const op = g.p[me ^ 1],
    my = g.p[me];
  const pool = sh([...op.hand, ...op.deck, ...op.set]),
    nh = op.hand.length,
    ns = op.set.length;
  op.hand = pool.splice(0, nh);
  op.set = pool.splice(0, ns);
  op.deck = pool;
  /* 自分のデッキの順番とセットカードも見えない */
  const mp = sh([...my.deck, ...my.set]);
  my.set = mp.splice(0, my.set.length);
  my.deck = mp;
  return g;
}
function simRun(g, opt = {}) {
  if (SIM) return Promise.reject(new Error('simRun: すでに先読み中です'));
  const stop = opt.stop || (x => !!x.over),
    maxSteps = opt.maxSteps || 2000;
  const save = {
    G,
    HIST,
    cpuT,
    uidc,
    actDepth,
    random: Math.random,
    setTimeout: window.setTimeout,
    clearTimeout: window.clearTimeout,
    renderGame,
    toast,
    openDlg,
    showCards,
  };
  /* 本物の試合のCPUのタイマーは止めておき、終わったらかけ直す（コピーに本物の手が入らないように） */
  const hadTimer = !!save.cpuT;
  save.clearTimeout.call(window, save.cpuT);
  const me = (SIM = { steps: 0, dead: false });
  let finish;
  const result = new Promise(r => (finish = r));
  const end = reason => {
    if (me.dead) return;
    me.dead = true;
    const out = { g: G, steps: me.steps, reason };
    G = save.G;
    HIST = save.HIST;
    cpuT = save.cpuT;
    uidc = save.uidc;
    actDepth = save.actDepth;
    Math.random = save.random;
    window.setTimeout = save.setTimeout;
    window.clearTimeout = save.clearTimeout;
    renderGame = save.renderGame;
    toast = save.toast;
    openDlg = save.openDlg;
    showCards = save.showCards;
    SIM = null;
    if (hadTimer && G && !G.over && !G.pause && G.wait && G.p[G.wait.who].cpu) schedCpu();
    finish(out);
  };
  /* コピーに差し替え。画面・お知らせ・ダイアログは何もしない */
  G = g;
  HIST = [];
  actDepth = 0;
  if (opt.rnd) Math.random = opt.rnd;
  renderGame = () => {};
  toast = () => {};
  openDlg = () => {};
  showCards = async () => {};
  /* CPUの手番だけ、速い仕組みで進める（ほかのタイマーは本物のまま） */
  window.setTimeout = (f, t, ...a) => {
    if (f !== cpuStep) return save.setTimeout.call(window, f, t, ...a);
    const tok = { sim: true, off: false };
    simTick(() => {
      if (tok.off || me.dead) return;
      me.steps++;
      try {
        cpuStep();
      } catch (e) {
        ERRLOG.push('先読み中のエラー：' + (e && e.message));
        end('error');
      }
    });
    return tok;
  };
  window.clearTimeout = t => {
    if (t && t.sim) t.off = true;
    else save.clearTimeout.call(window, t);
  };
  /* 見張り：止める条件・手数の上限・何も進まない状態を毎回確かめる */
  let lastLog = -1,
    idle = 0;
  const watch = () => {
    if (me.dead) return;
    if (stop(G)) return end('stop');
    if (G.over) return end('over');
    if (me.steps > maxSteps) return end('maxSteps');
    if (G.log.length === lastLog) {
      if (++idle > 3000) return end('stall');
    } else {
      idle = 0;
      lastLog = G.log.length;
    }
    simTick(watch);
  };
  /* 最初の一手を決めて打つ（opt.first）か、いまCPUの判断待ちならそこから動かし始める */
  try {
    if (opt.first) {
      const r = opt.first();
      if (r && r.catch)
        r.catch(e => {
          ERRLOG.push('先読み中のエラー：' + (e && e.message));
          end('error');
        });
    } else if (G.wait && G.p[G.wait.who].cpu && !G.busy) schedCpu(0);
  } catch (e) {
    ERRLOG.push('先読み中のエラー：' + (e && e.message));
    end('error');
  }
  simTick(watch);
  return result;
}

/* ---------- 先読みで選ぶ ----------
 * 選択肢ごとに、今のセットが終わるまで裏で試合を進め、自分がセットを取れた割合で比べる。
 * どの選択肢にも同じ乱数の並び（同じ配り直し）を使うので、選択肢の差だけを比べられる */
async function cpuLook(w, options, first) {
  const real = G,
    who = w.who,
    W = cpuW(G.p[who]),
    setNo = G.setNo,
    before = G.p[who].taken,
    base = Math.floor(Math.random() * 1e9),
    t0 = performance.now();
  const score = options.map(() => 0);
  let n = 0;
  for (let k = 0; k < W.look; k++) {
    if (k >= 4 && performance.now() - t0 > W.lookMs) break;
    for (let j = 0; j < options.length; j++) {
      const g = simClone(real, who, simRand(base + k));
      const r = await simRun(g, {
        rnd: simRand(base + k + 7777),
        first: () => first(options[j]),
        stop: x => x.setNo !== setNo || !!x.over,
      });
      /* 先読みの途中で本物の試合が変わっていたら（中断・終了など）やめる */
      if (G !== real || G.wait !== w) return null;
      if (r.reason === 'error') continue;
      if (r.g.p[who].taken > before) score[j]++;
    }
    n++;
  }
  let best = 0;
  for (let j = 1; j < options.length; j++) if (score[j] > score[best]) best = j;
  /* 1つ目（ふだんの考え方の手）より、はっきり良い（lookMargin 以上の差）時だけ変える。読みの誤差で悪い手を選ばないように */
  if (score[best] - score[0] < (W.lookMargin || 0) * n) best = 0;
  G.cur.lookNote = `${options.map((o, j) => `${o}:${score[j]}/${n}`).join(' ')}`;
  return options[best];
}

/* 受け方とキャラの組み合わせ（計画）をまとめて先読みで比べる。
 * 候補：レシーブの計画を点の高い順に lookPlans 個、ブロックの計画を lookPlans 個（ブロックできる時）。
 * 計画はカードの番号（u）で持ち、コピーの中では同じ番号のカードを使う */
function planIds(pl) {
  return pl.type === 'r'
    ? { type: 'r', r: pl.r.u, t: pl.t.u, a: pl.a.u }
    : { type: 'b', list: pl.list.map(i => i.u) };
}
function planFromIds(p, ids) {
  const f = u => p.hand.find(i => i.u === u);
  return ids.type === 'r'
    ? { type: 'r', r: f(ids.r), t: f(ids.t), a: f(ids.a) }
    : { type: 'b', list: ids.list.map(f).filter(Boolean) };
}
async function cpuLookPlans(w) {
  const p = G.p[w.who],
    W = cpuW(p),
    off = G.inc ? G.inc.off : 0;
  const R = planReceiveAll(p, off),
    B = G.inc && G.inc.noBlock ? [] : planBlockAll(p, off);
  const cands = [
    ...R.slice(0, W.lookPlans).map(r => planIds({ type: 'r', ...r })),
    ...B.slice(0, W.lookPlans).map(b => planIds({ type: 'b', list: b.list })),
  ];
  /* ふだんの考え方で選ぶ手（cpuStep の受け方と同じ）を先頭にする */
  const r0 = R[0],
    b0 = B[0];
  const d = r0 && (off <= 0 || !b0 || r0.sc >= W.recvSc) ? 0 : b0 ? Math.min(W.lookPlans, R.length) : 0;
  if (d) cands.unshift(cands.splice(d, 1)[0]);
  /* 候補が1つ以下なら、今までの考え方で決める */
  if (cands.length <= 1) {
    w.noLook = true;
    return cpuStep();
  }
  if (!p.cpuW && view === 'game') toast('CPUが考え中…');
  const best = await cpuLook(w, cands, ids => {
    G.cur.plan = planFromIds(G.p[w.who], ids);
    return act('choose', ids.type === 'r' ? 'receive' : 'block');
  });
  if (!best || G.wait !== w) return;
  G.cur.plan = planFromIds(p, best);
  act('choose', best.type === 'r' ? 'receive' : 'block');
}

/* 出すキャラ（サーブ・トス・アタック・レシーブ・ブロック）を、ふだんの手を先頭にいくつか選んで先読みで比べる（lookApp） */
async function cpuLookAppear(w) {
  const p = G.p[w.who],
    W = cpuW(p),
    off = G.inc ? G.inc.off : 0,
    n = W.lookApp;
  w.noLook = true;
  const base = cpuWould(); // ふだんの考え方の手
  /* 奇数の木兎（oddAtk）がいま決まる時は、先読みで変えずに必ず出す（管理者の考え方） */
  const b0 = base && base[0] === 'appear' && p.hand.find(i => i.u === base[1][0]);
  if (W.oddAtk && w.area === 'attack' && b0 && oddOf(b0.c) && oddOk(p, b0, p.court.attack.length)) return cpuStep();
  let c = [];
  const one = i => [i.u];
  if (w.area === 'serve') c = chars(p.hand).filter(i => pv(i, 'sv') != null).sort((a, b) => pvE(p, b, 'sv', 'serve') - pvE(p, a, 'sv', 'serve')).map(one);
  if (w.area === 'toss') c = planTA(p).map(x => [x.t.u, x.a.u]);
  if (w.area === 'attack') c = chars(p.hand).filter(i => !validAppear('attack', [i])).sort((a, b) => atkVal(b, p) - atkVal(a, p)).map(one);
  if (w.area === 'receive') c = planReceiveAll(p, off).map(x => [x.r.u, x.t.u, x.a.u]);
  if (w.area === 'block') c = planBlockAll(p, off).map(x => x.list.map(i => i.u));
  /* 同じカード（番号と名前が同じ）の組み合わせは1つにまとめる */
  const id = us => us.map(u => p.hand.find(i => i.u === u)?.c.id).join('|'),
    seen = new Set(),
    opts = [];
  const add = us => {
    const key = us ? id(us) : 'なし';
    if (seen.has(key)) return;
    seen.add(key);
    opts.push(us || []);
  };
  const lead = w.area === 'toss' || w.area === 'receive';
  if (base && base[0] === 'appear') {
    const b = c.find(x => x[0] === base[1][0]);
    add(lead && b ? b : base[1]);
  } else add(null);
  /* lookSkill：ふだんの手のキャラが、ガッツや手札を払うスキルを持つ時は「出すけれど払わない」も比べる（みんなのプレイ：払わない場面が多い） */
  if (W.lookSkill && w.area !== 'block' && opts[0].length) {
    const i = p.hand.find(x => x.u === opts[0][0]),
      sk = i && skillsOf(i.c)[0];
    if (sk && sk.kind === 'appear' && !(W.oddAtk && w.area === 'toss' && oddPayer(i)) && /(払え|ドロップすれ|置け)ば/.test(normT(sk.body))) opts.push([...opts[0], 'x']);
  }
  for (const x of c) if (opts.length < n) add(x);
  const go = us0 => {
    const us = us0.filter(u => u !== 'x');
    if (G.cur) G.cur.noSk = us.length < us0.length ? us[0] : null;
    if (!us.length) return act('noappear');
    const q = G.p[w.who],
      f = u => q.hand.find(i => i.u === u);
    if (w.area === 'toss' && us.length > 1) G.cur.plan = { type: 'r', ...(G.cur.plan || {}), t: f(us[0]), a: f(us[1]) };
    if (w.area === 'receive' && us.length > 2) G.cur.plan = { type: 'r', r: f(us[0]), t: f(us[1]), a: f(us[2]) };
    return act('appear', lead ? [us[0]] : us);
  };
  if (opts.length < 2) return cpuStep();
  const best = await cpuLook(w, opts, go);
  if (!best || G.wait !== w) return;
  go(best);
}
/* 引き直し：ふだんの考え方・全部残す・レシーブとトスだけ などを先読みで比べる（lookMull） */
async function cpuLookMull(w) {
  const p = G.p[w.who],
    W = cpuW(p);
  w.noLook = true;
  const keep = mullKeep(p, W),
    H = chars(p.hand),
    drop = k => p.hand.filter(i => !k.includes(i)).map(i => i.u),
    seen = new Set(),
    opts = [];
  const add = k => {
    const d = drop(k),
      key = d.slice().sort().join();
    if (!seen.has(key)) (seen.add(key), opts.push(d));
  };
  add(keep);
  /* 名前の違うキャラと回収・ドローのイベントは残す */
  const uniq = H.filter((i, n) => H.findIndex(x => sameName(x.c.name, i.c.name)) === n);
  add([...new Set([...keep, ...uniq])]);
  add(p.hand.slice());
  for (const i of keep) if (opts.length < 6) add(keep.filter(x => x !== i));
  const best = await cpuLook(w, opts, d => act('mull', d));
  if (!best || G.wait !== w) return;
  act('mull', best);
}
/* イベント・手札スキル：ふだんの手・パス・使えるほかのカードを先読みで比べる（lookEv）。
   使ったあとも、同じフェイズの残りの手はまたここで考える */
async function cpuLookEv(w) {
  const p = G.p[w.who],
    W = cpuW(p);
  w.noLook = true;
  const base = cpuWould() || ['pass', null],
    opts = [[base[0], base[1] ?? null]],
    seen = new Set();
  const key = o => (o[0] === 'pass' ? 'pass' : o[0] + p.hand.find(i => i.u === o[1])?.c.id);
  seen.add(key(opts[0]));
  const add = o => {
    if (opts.length > W.lookEv || seen.has(key(o))) return;
    seen.add(key(o));
    opts.push(o);
  };
  add(['pass', null]);
  for (const i of p.hand) if (evPlayable(p, i) && evSkillOk(i) && cpuEvOk(p, i, W)) add(['event', i.u]);
  for (const i of handSkills(p)) add(['hskill', i.u]);
  const go = o => {
    if (o[0] !== 'pass') {
      G.cur.cpuN = G.cur.cpuN || {};
      G.cur.cpuN[G.phase] = (G.cur.cpuN[G.phase] || 0) + 1;
    }
    return act(o[0], o[1]);
  };
  const best = opts.length < 2 ? opts[0] : await cpuLook(w, opts, go);
  if (!best || G.wait !== w) return;
  go(best);
}

/* イベント・手札スキルを「今使う」か「温存してパス」かを先読みで比べる */
async function cpuLookFree(w, mv) {
  const best = await cpuLook(w, [mv, ['pass', null]], o => act(o[0], o[1]));
  if (!best || G.wait !== w) return;
  w.noLook = true; // 同じ場面で読み直さない
  act(best[0], best[1]);
}
