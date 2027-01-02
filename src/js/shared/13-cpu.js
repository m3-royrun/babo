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
/* ---------- つながらないなら使わない（linkOnly） ----------
   レシーブで止めてもトス・アタックが出せない、トスを上げてもアタックが出せない時は、どうせロストするので、イベント・スキルを使わずに残す。
   相手のスキルで出せないキャラも見る。勝ち負けの数字より「ムダ打ちをしない」を優先する（管理者の希望。西谷の「前のめりで行くぜ」の例） */
/* このターン、相手の手札が見えるか（p.eye … 1 見える・0 見えない）。eyes をまぜて順番に使い、なくなったらまたまぜる */
function eyeTurn(who) {
  const p = G.p[who], W = cpuW(p),
    t = G.turnNo || 0;
  if (SIM || !W.see || (p.eyeT !== undefined && (G.turn !== who || p.eyeT === t))) return;
  if (!p.eyeL?.length) {
    p.eyeL = W.eyes.slice();
    for (let k = p.eyeL.length - 1; k > 0; k--) {
      const j = Math.floor(Math.random() * (k + 1));
      [p.eyeL[k], p.eyeL[j]] = [p.eyeL[j], p.eyeL[k]];
    }
  }
  p.eye = p.eyeL.pop();
  p.eyeT = t;
}
/* 手札だけで、このラリーを最後（アタック）までつなげられるか。without：これから使うカード */
function canLink(p, without) {
  const H = p.hand.filter(i => i !== without && isChar(i)),
    ban = [...((G.cur.opp && G.cur.opp.ban) || []), ...(G.cur.selfBan || [])].filter(b => b.role === 'attack'),
    atk = H.filter(a => pv(a, 'at') != null && !ban.some(b => fMatch(a.c, b.f)));
  if (G.phase === 'toss') return atk.some(a => !validAppear('attack', [a]));
  const ns = i => aliasNames(i.c) || [i.c.name];
  return H.some(t => !validAppear('toss', [t]) && atk.some(a => a !== t && ns(t).some(x => ns(a).some(y => !sameName(x, y)))));
}
/* 引いたカードでつながる見込み（0〜1）。自分のデッキの中身はわかるが、順番とセットカードは見えないので、割合で見る */
function linkChance(p, b, without) {
  const m = b.match(/手札が(\d+)枚になるように/),
    k = b.match(/(\d+)枚(?:まで)?を?引/),
    n = m ? +m[1] - p.hand.length + 1 : k ? +k[1] : 1,
    pool = [...p.deck, ...p.set];
  if (n < 1 || !p.deck.length) return 0;
  /* 山札が見えている時は、本当に引くカードで決める（山札は後ろから引く） */
  if (cpuW(p).see) {
    const top = p.deck.slice(-n);
    p.hand.push(...top);
    try {
      return canLink(p, without) ? 1 : 0;
    } finally {
      p.hand.length -= top.length;
    }
  }
  const memo = new Map();
  let hit = 0;
  for (const x of pool) {
    let r = memo.get(x.c.id);
    if (r === undefined) {
      p.hand.push(x);
      try {
        r = canLink(p, without);
      } finally {
        p.hand.pop();
      }
      memo.set(x.c.id, r);
    }
    if (r) hit++;
  }
  /* 2枚以上引く時は、2枚そろってつながることもあるので、少し高めにみる */
  return n > 1 ? Math.max(0.3, 1 - (1 - hit / pool.length) ** n) : hit / pool.length;
}
/* いま c（イベント・手札のスキル・出ているキャラのスキル）を使っても、ラリーがつながらずムダになるか */
function linkWaste(p, i) {
  const W = cpuW(p);
  if (!W.linkOnly || !G.cur || G.p[G.turn] !== p || (G.phase !== 'receive' && G.phase !== 'toss') || canLink(p, i)) return false;
  const b = normT(i.c.text).replace(/\[=[^\]]*\]/g, ''),
    more = /手札に加え|登場|バックアタック|ツーアタック/;
  /* 回収・スキルでの登場・ガッツを増やす効果は、つながるか、次のセットに残るので使ってよい */
  if (more.test(b.replace(/登場(?:させられ|した|している|する(?:時|際))/g, '')) || /ガッツに(?:する|し、|置)/.test(b)) return false;
  /* このあと出せるトスキャラが、引く・回収する・自分で決めるスキルを持っていれば、まだわからない */
  if (G.phase === 'receive' && p.hand.some(t => t !== i && isChar(t) && !validAppear('toss', [t]) && /引|手札に加え|ツーアタック/.test(normT(t.c.text)))) return false;
  return !(freeDraw(p, b) && linkChance(p, b, i) >= W.linkOnly);
}
/* ========== CPU ==========
 * 判断の重み（CPU_W）。CPU同士の対戦（数千試合）と、管理者のプレイの記録から決めた値。プレイヤーごとに p.cpuW で上書きできる（調整用）。
 * それぞれの効果（前の設定との勝率・試合数）は各行のコメントに書いています。主な経緯：
 *   ・【12/24】CPU同士の約15万試合で学習した判断（net）と、それを使った先読み（deep）に作りかえた：前のCPU（下の look 系の先読み）との対戦で、
 *     音駒を使った勝率 約63%（141試合） → 約77%（337試合）。前の先読み（look・lookApp など）は外した。学習のしかたは tools/cpu-train/README.md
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
  deep: 1, // 1なら、手を先読みで比べる（13b-cpu-deep.js の cpuDeep）。0なら素の判断だけ（自己テストなど）
  net: 1, // 1なら、学習した判断（13c-cpu-net.js）を使う。0ならこのファイルの決まりだけ
  deepOpts: 10, // 候補の手の数の上限
  deepTop: 5, // 学習した判断の点の高い順に、先読みで比べる候補の数
  deepGap: 0.12, // 一番よい候補よりこれ以上低い（勝てる割合）候補は、読まずに外す
  deepPrior: 30, // 学習した判断の見積もりを、先読み何回分として足すか
  deepMin: 12, // はじめに、残った候補をこの回数ずつ試す
  deepN: 65, // 1つの手を決めるまでの先読みの回数（候補ぜんぶの合計）
  deepMs: 900, // 先読みにかける時間の上限（ミリ秒）
  val: 1, // 1なら、先読みを valT ターン先で止めて、「試合に勝てそうか」（13d-cpu-val.js の valGuess）で比べる。0なら、いまのセットを取れた割合で比べる（前のCPUとの対戦 約64%・111試合）
  valT: 4, valN: 400, // 何ターン先で止めるか（3・8・16で強さは同じだった。3ターン先なら、長く読んだ答えとの相関 0.95）／先読みの回数の上限
  valTop: 5, valGap: 0.2, valPrior: 10, valK: 0.4, // 読む候補の数（レシーブ・トスで広げると弱くなる：44〜46%）／外す差／はじめの点を何回分として足すか／学習した判断の差をどれだけ信じるか
  /* 2027-01-02：opt2・pks・prW・pkW を合わせて、前のCPUに 53.9%（±2.9・1002試合。みんなのデッキ40個・同じデッキどうし・軽い読み） */
  opt2: 4, // 数字だけでは足りないが、スキル・イベントで届くかもしれない守り（ワンタッチの灰羽 リエーフなど）を、候補にいくつまで足すか
  prW: 0.4, pkW: 0.4, // 学習した判断の見積もりを、先読みの点にいつも足す重み（手・途中の選択）。先読みの見まちがいをおさえる
  pks: 1, pkTop: 5, pkR: [[0, 10], [10, 30]], pkMs: 450, // 途中の選択（払うか・何を捨てるか・対象）の先読み：候補の数／読む回数（全部の候補→上の2つ）／時間の上限（ミリ秒）
  see: 1, // 1なら、相手の手札・お互いの山札とセットカードがわかったうえで読む（「強い」だけ。2027-01-02 に管理者の希望で）
  eyes: [1, 1, 0], // 相手の手札が見えるターンの割合：自分の3ターンごとに、ランダムな1ターンは見えない（自分の山札は見える）。管理者の希望
  blindTree: 0, // 見えないターンも、手順をまるごと試す先読み（tree）を使うか
  tree: 1, treeN: 400, trT: 3, tc: 0.15, tT: 0.35, tF: 0.01, // 手順をまるごと試す先読み：回数の上限／何ターン先まで／枝を広げる強さ／学習した判断の割合のゆるさ／まだ試していない枝の点の引き
  linkOnly: 0.15, // 0以外なら、止めても（上げても）アタックまでつながらない時は、イベント・スキルを使わない。引く効果は、つながる見込みがこの割合以上なら使う
  lostPay: 1, // 1なら、守りで、払っても止められない時はガッツ・手札を払わない（10-skill-run.js の lostPay。国見の例）
  evCond: 1, // 1なら、「自分の手札が4枚以下の場合、…」のような、効果ぜんぶにかかる条件を満たさないイベントは使わない（みんなのプレイ199試合から。同じ手 約75.5%→約76.2%、強さ 約53%）
};
/* 「CPUの強さ」が普通の時（16t-cpulv.js）：ひとつ前のCPU */
const CPU_W_N = { ...CPU_W, valT: 4, opt2: 0, prW: 0, pks: 0, see: 0, tree: 0 };
const cpuW = p => p.cpuW || (G && G.lv === 'n' ? CPU_W_N : CPU_W);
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
/* 手札（H の何番目かのビットの集まり used を除く）で hasTrio。同じ手札で何度も調べるので控えておく */
function trioOf(H) {
  const memo = new Map(),
    n = H.length,
    R = H.map(i => pv(i, 'rc') != null),
    T = H.map(i => pv(i, 'ts') != null),
    A = H.map(i => pv(i, 'at') != null),
    N = H.map(i => nameKey(i.c.name));
  const calc = used => {
    for (let r = 0; r < n; r++)
      if (R[r] && !(used >> r & 1))
        for (let t = 0; t < n; t++)
          if (t !== r && T[t] && !(used >> t & 1) && N[t] !== N[r])
            for (let a = 0; a < n; a++) if (a !== r && a !== t && A[a] && !(used >> a & 1) && N[a] !== N[t]) return true;
    return false;
  };
  return used => {
    let v = memo.get(used);
    if (v === undefined) memo.set(used, (v = calc(used)));
    return v;
  };
}
function planReceive(p, off, exclude) {
  return planReceiveAll(p, off, exclude, true)[0] || null;
}
/* レシーブの計画（受け・トス・アタックの組み合わせ）を、点の高い順にすべて（one なら一番よいものだけ） */
function planReceiveAll(p, off, exclude, one) {
  const W = cpuW(p),
    H0 = chars(p.hand),
    H = exclude ? H0.filter(i => i !== exclude) : H0,
    n = H.length,
    bonus = evBonus(p, 'receive'),
    all = [];
  if (n < 3) return all;
  /* recvAny など、受けられるキャラがいなければすぐ終わる */
  const rcs = H.map(i => pvE(p, i, 'rc', 'receive'));
  if (!rcs.some(v => v != null && v + bonus >= off)) return all;
  const even = vsEven(p),
    names = H.map(i => i.c.name),
    keys = names.map(nameKey),
    ts = H.map(i => pv(i, 'ts')),
    at0 = H.map(i => pv(i, 'at')),
    tvs = H.map((i, k) => (ts[k] == null ? null : pvE(p, i, 'ts', 'toss'))),
    odd = H.map(i => !!W.oddAtk && !!oddOf(i.c)),
    avs = H.map((i, k) => (odd[k] ? 0 : atkVal(i, p, null))),
    hs = H.map(i => (W.hsKeep && isHsRc(i.c) ? W.hsKeep : 0)),
    fit = H.map(i => (W.roleFit ? W.roleFit * fitTs(i) : 0)),
    lock = H.map(i => !!W.lockAtk && /相手はブロックに失敗する/.test(normT(i.c.text))),
    cT = H.map(i => !!W.combo && skillGain(p, i, 'toss', 'ts') > 0),
    cA = H.map(i => !!W.combo && skillGain(p, i, 'attack', 'at') > 0),
    trio = W.nextRally && H0 === H ? trioOf(H) : W.nextRally ? (u => hasTrio(p, H.filter((_, k) => u >> k & 1))) : null;
  let best = null;
  for (let r = 0; r < n; r++) {
    const rc = rcs[r];
    if (rc == null || rc + bonus < off) continue;
    const dup = [];
    if (W.recvDup) for (let x = 0; x < n; x++) if (x !== r && keys[x] === keys[r]) dup.push(x);
    const vers = W.recvVers ? W.recvVers * ((at0[r] || 0) + (ts[r] || 0)) : 0,
      base = -hs[r] - (W.rcSave && off > 0 ? W.rcSave * Math.max(0, rc - off) : 0) - (rc < off ? W.short : 0) - oddLoss(p, H[r], W) * W.offW;
    for (let t = 0; t < n; t++) {
      if (t === r || ts[t] == null || names[t] === names[r]) continue;
      for (let a = 0; a < n; a++) {
        if (a === r || a === t || names[a] === names[t]) continue;
        const av = odd[a] ? atkVal(H[a], p, H[t]) : avs[a];
        if (av < 0) continue;
        const tv = tvs[t],
          sc =
            (tv + av) * W.offW +
            evenAdd(p, tv + av, even) +
            base - hs[t] - hs[a] -
            (dup.some(x => x !== t && x !== a) ? 0 : vers) +
            (trio && trio((1 << r) | (1 << t) | (1 << a)) ? W.nextRally : 0) +
            (lock[a] && lockSkill(H[a], H[t]) ? W.lockAtk : 0) +
            fit[t] - fit[a] +
            (cT[t] && cA[a] ? W.combo : 0);
        if (one) {
          if (!best || sc > best.sc) best = { r: H[r], t: H[t], a: H[a], sc };
        } else all.push({ r: H[r], t: H[t], a: H[a], sc });
      }
    }
  }
  if (one) return best ? [best] : all;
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
  const val = new Map(H.map(i => [i, pvE(p, i, 'bl', 'block')]));
  const consider = s => {
    if (s.length > 1 && !namesFit(s)) return;
    let sum = 0;
    for (const i of s) sum += val.get(i);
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
  if (!CPU_DRY) {
    if (W.deep && !SIM) return cpuDeep(w);
    if (W.net) return netStep(w);
  }
  /* ここから下は「ふだんの考え方」。学習した判断の候補の1つ目（と、材料の1つ）になる */
  if (w.kind === 'servechoice') return act('servechoice', W.serveFirst !== 0);
  if (w.kind === 'mulligan') {
    const keep = mullKeep(p, W);
    return act(
      'mull',
      p.hand.filter(i => !keep.includes(i)).map(i => i.u),
    );
  }
  const off = G.inc ? G.inc.off : 0;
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
    const def = ph === 'block' || ph === 'receive';
    const need = def ? !defOk(curDef(), off) : true;
    /* どうやってもこのラリーはロストする時は、イベントや手札のスキルを使わずに温存する（次のターン以降のため） */
    if (def && need && W.noWasteEv && doomed(p, ph, off)) return act('pass');
    /* 足りていても「引く」イベントは使う（drawEv） */
    const drawE =
      def && !need && W.drawEv && n < evMax && !(W.drawEvHand && p.hand.length > W.drawEvHand)
        ? p.hand.find(i => evPlayable(p, i) && evSkillOk(i) && cpuEvOk(p, i, W) && !linkWaste(p, i) && (W.noAir ? freeDraw(p, normT(i.c.text)) : /引/.test(normT(i.c.text))))
        : null;
    const use = (a, i) => {
      G.cur.cpuN[ph] = n + 1;
      return act(a, i.u);
    };
    if (drawE) return use('event', drawE);
    if (n < evMax && need) {
      const e = p.hand.find(
        i =>
          evPlayable(p, i) &&
          evSkillOk(i) &&
          cpuEvOk(p, i, W) &&
          cpuLikes(i.c, ph) &&
          !linkWaste(p, i),
      );
      if (e) return use('event', e);
      /* hskDraw：引く・手札に加える手札スキルは、手札が少なくても使う（使っても手札が減らない。みんなのプレイ） */
      const h = handSkills(p).find(
        i =>
          cpuLikes(i.c, ph) &&
          !linkWaste(p, i) &&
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
  simT = performance.now();
  simNext();
};
/* 続けて進める。8ミリ秒ごとに画面の処理（タップ・描画）にゆずる */
let simT = 0;
const simNext = () => {
  const f = simQueue.shift();
  if (f) f();
};
const simTick = f => {
  simQueue.push(f);
  const t = performance.now();
  if (t - simT < 8) return queueMicrotask(simNext);
  simChan.port2.postMessage(0);
};
/* 決まった乱数の並び（同じ seed なら同じ結果） */
/* 対戦の中身のコピー。カードそのもの（c）は対戦中に書きかえないので共有し、ログは写さない（structuredClone より速い） */
function simCopy(src) {
  const seen = new Map(),
    U = []; // カード1枚ごと（u の番号）の写し
  const flat = v => {
    for (const a in v) return { ...v };
    return {};
  };
  const inst = v => {
    let r = U[v.u];
    if (r) return r;
    U[v.u] = r = { ...v };
    for (const a in r) {
      const x = r[a];
      if (a === 'c' || typeof x !== 'object' || x === null) continue;
      r[a] = a === 'm' || a === 'fx' || a === 'fxs' ? flat(x) : cp(x);
    }
    return r;
  };
  const cp = v => {
    if (v === null || typeof v !== 'object') return v;
    if (v.u !== undefined && v.c !== undefined && v.m !== undefined) return inst(v);
    let r = seen.get(v);
    if (r) return r;
    if (Array.isArray(v)) {
      const n = v.length;
      seen.set(v, (r = new Array(n)));
      for (let k = 0; k < n; k++) {
        const x = v[k];
        r[k] = x === null || typeof x !== 'object' ? x : cp(x);
      }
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
    for (const a in r) {
      const x = r[a];
      if (a !== 'c' && a !== 'deckCards' && a !== 'deckRoles' && a !== 'cpuW' && a !== '_dg' && typeof x === 'object' && x !== null) r[a] = cp(x);
    }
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
  /* 裏で進める時は、相手も自分と同じ考え方をするものとして読む */
  g.p[me ^ 1].cpuW = g.p[me].cpuW;
  /* 相手の手札・デッキ・セットカードは見えないので、まとめて混ぜて配り直す */
  const op = g.p[me ^ 1],
    my = g.p[me];
  if (cpuW(my).see) {
    /* 「強い」CPUは、山札と相手の手札がわかっている。相手の手札が見えないターン（eyeTurn）は、相手の手札・山札・セットカードを配り直す */
    if (src.p[me].eye !== 0) return g;
    const x = sh([...op.hand, ...op.deck, ...op.set]);
    op.hand = x.slice(0, op.hand.length);
    op.deck = x.slice(op.hand.length, op.hand.length + op.deck.length);
    op.set = x.slice(op.hand.length + op.deck.length);
    return g;
  }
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
    self: CUR_SELF,
    why: LOG_WHY,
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
  const me = (SIM = { steps: 0, dead: false, left: opt.turns || 0, who: opt.who, set: g.setNo, val: null }); // left … あと何ターン進めて見きわめるか（0なら見きわめない）／val … 見きわめた値
  let finish;
  const result = new Promise(r => (finish = r));
  const end = reason => {
    if (me.dead) return;
    me.dead = true;
    const out = { g: G, steps: me.steps, reason, val: me.val };
    G = save.G;
    HIST = save.HIST;
    cpuT = save.cpuT;
    uidc = save.uidc;
    actDepth = save.actDepth;
    CUR_SELF = save.self;
    LOG_WHY = save.why;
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
  LOG_WHY = '';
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
      if (tok.off || me.dead || me.val !== null) return;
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
    wait = 0,
    idle = 0;
  const watch = () => {
    if (me.dead) return;
    /* 止めると決めたあとも、いまの手の後始末が終わるまで少し待つ（本物の試合にさわらないように） */
    if (me.val !== null) return ++wait > 6 ? end('val') : simTick(watch);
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
