/* バボカ!!BREAK 対戦シミュレーター — 11-skill-effects.js
 * スキルの効果：EFFECT_SPLITS（文をまたぐ効果）・CLAUSE_RULES（1つの文の効果）・KEYWORDS（ドシャットなど）・
 *   NEXT_TURN_RULES（次の相手のターン中）。新しい効果に対応するときは、該当するルール表に1行足します
 * ほかのファイルとは、トップレベルの変数・関数で共有しています（index.html に書いた順で読み込みます） */

/* ========== 効果の文を読む ==========
 * runEffects：効果の文全体。下の EFFECT_SPLITS に当てはまる部分（「次の相手のターン中、…」など、
 *   後ろの文までまとめて1つの効果になるもの）を先に切り出し、その前後は clauses で読む
 * clauses：「、」で区切った1つ1つの文を clause（CLAUSE_RULES）で処理する */
const EFFECT_SPLITS = [
  /* 次の相手のターン中、相手の…（文の最後までが次のターンの効果） */
  [/次の相手のターン中、([\s\S]+)$/, (ctx, m) => nextTurn(ctx, m[1])],
  [
    /このターン中、自分のキャラが\[=バックアタック\(N\)\]で登場するたび、そのキャラのアタックポイントに\+(\d+)する/,
    (ctx, m) => {
      G.cur.baBuff = (G.cur.baBuff || 0) + +m[1];
      G.cur.baSrc = curSrc();
      log(`このターン中、バックアタックで登場したキャラのアタック＋${m[1]}`);
    },
  ],
  /* このターン中、自分の「日向 翔陽」が登場するたび、そのキャラのアタックポイントに+2する */
  [
    rx`このターン中、自分の(.*?)(?:キャラ)?が登場するたび、そのキャラの(?:(${RX_P})ポイントに\+(\d+)|パラメータ1つに\+(\d+))(し、そのキャラのパラメータは-されない)?(?:する)?`,
    (ctx, m) => {
      const nm = !!m[5];
      G.cur.buff.push({ f: m[1], k: m[2] ? PK[m[2]] : 'any', n: +(m[3] || m[4]), nm, src: curSrc() });
      const what = m[2] ? `${m[2]}ポイント＋${m[3]}` : `パラメータ1つ＋${m[4]}`;
      log(
        `このターン中、自分の${m[1]}キャラが登場するたび、${what}${nm ? '（パラメータは－されない）' : ''}`.replace(
          'のキャラ',
          'キャラ',
        ),
      );
    },
  ],
  [
    /このターン中、自分の(.*?)のスキルを無効に(?:する|し)/,
    (ctx, m) => {
      G.cur.selfNull.push(m[1].replace(/キャラの?/g, ' '));
      log(`このターン中、自分の${m[1]}のスキルは無効`);
    },
  ],
  /* 自分のイベントエリアにあるカード3枚につき、アタックポイントに+1する（五色 工 HV-PR-099） */
  [
    rx`(?:さらに)?(自分|相手)の(イベントエリア|ドロップエリア|手札)に?(?:ある)?(.*?)(?:カード)?(\d+)枚につき、(.*?)(${RX_P})ポイントに\+(\d+)(?:する)?`,
    async (ctx, m) => {
      const q = m[1] === '自分' ? ctx.p : ctx.op,
        z = m[2] === 'イベントエリア' ? q.ev : m[2] === 'ドロップエリア' ? q.drop : q.hand;
      const cnt = z.filter(i => fMatch(i.c, m[3])).length,
        n = Math.floor(cnt / +m[4]) * +m[7];
      const pre = m[5].replace(/^さらに/, '');
      const i = pre.trim() ? await targetChar(ctx, pre, PK[m[6]]) : ctx.tgt || ctx.self;
      if (!i || pv(i, PK[m[6]]) == null) return log('対象のキャラがいません');
      if (n) addP(i, PK[m[6]], n);
      ctx.tgt = i;
      log(`${cn(i.c)}：${m[2]}のカード${cnt}枚（${m[4]}枚につき＋${m[7]}）で${PN[PK[m[6]]]}＋${n}（→${pv(i, PK[m[6]])}）`);
    },
  ],
  [
    /直ちにブロックフェイズを終了させ、自分のドローフェイズになる/,
    ctx => {
      ctx.after = { t: 'todraw' };
    },
  ],
  /* デッキの上から3枚を見て、その中の「灰羽 リエーフ」か「犬岡 走」1枚までを公開し、そのカードを手札に加える */
  [
    /(?:自分の)?デッキの上から(\d+)枚(?:まで)?を(?:見て|公開し)、その中の(.*?)(?:(\d+)枚(まで)?|すべて)を(?:公開し、)?(?:そのカードを)?手札に加え(?:る)?/,
    (ctx, m) => lookTop(ctx, +m[1], m[2], m[3] ? +m[3] : 99, m[3] ? !!m[4] : false),
  ],
  [
    /相手は手札からカードすべてをデッキに戻してシャッフルし、カード(\d+)枚を引く?/,
    (ctx, m) => {
      const O = ctx.op;
      O.deck.push(...O.hand);
      O.hand = [];
      shuffle(O.deck);
      skillDraw(O, +m[1]);
      log(`${O.name}：手札をデッキに戻してシャッフルし、${m[1]}枚引き直し`);
    },
  ],
  [
    /自分のイベントエリアとドロップエリアの(.*?)カードすべてをデッキに戻してシャッフル(?:してもよい)?/,
    async (ctx, m) => {
      if (
        await ask2(
          ctx.pi,
          'イベントエリアとドロップエリアのカードをデッキに戻しますか？',
          '戻す',
          '戻さない',
          true,
        )
      ) {
        const P0 = ctx.p;
        for (const z of [P0.ev, P0.drop]) {
          const k = z.filter(i => fMatch(i.c, m[1]));
          for (const i of k) {
            z.splice(z.indexOf(i), 1);
            P0.deck.push(i);
          }
        }
        shuffle(P0.deck);
        log('デッキに戻してシャッフル');
      }
    },
  ],
  /* このターン中、このカードが自分のイベントエリアからドロップされた時、カード1枚を引く（喧しブタ HV-P03-091）。引くのは moveTo で、本当にドロップされた時だけ */
  [
    /このターン中、このカードが自分のイベントエリアからドロップされた時、カード(\d+)枚を引く/,
    (ctx, m) => {
      if (!ctx.self) return;
      (G.cur.evDropDraw = G.cur.evDropDraw || {})[ctx.self.u] = +m[1];
      log(`「${cn(ctx.self.c)}」：このターン中、イベントエリアからドロップされた時に${m[1]}枚引く`);
    },
  ],
  [
    /自分のデッキの上から(\d+)枚(まで)?を公開し/,
    async (ctx, m) => {
      const P0 = ctx.p,
        n = +m[1];
      const r = P0.deck.slice(-n).reverse();
      ctx.revealed = r;
      ctx.last = r;
      log(`${P0.name}：デッキの上を公開 ${r.map(i => cn(i.c)).join('、')}`);
      await showCards(ctx, `${P0.name}：デッキの上から公開`, r);
    },
  ],
];
async function runEffects(ctx, e) {
  /* 頂・頂Pのスキル：条件とコストを通って、はじめて効果が動く時に、演出を出す（14b-fx.js） */
  if (!ctx.shown && ctx.self) {
    ctx.shown = true;
    if (rareOf(ctx.self.c)[0] === '頂' && !(await rareFx(ctx.pi, ctx.self.c))) return void (ctx.stop = true);
  }
  e = e.replace(/^さらに、/, '').replace(/このターン中、ブロックに成功した時、|ブロックに成功した時、/g, '');
  /* いちばん前にある切り出し対象を探す（同じ位置なら表の上のもの） */
  let best = null;
  for (const [re, fn] of EFFECT_SPLITS) {
    const m = e.match(re);
    if (m && (!best || m.index < best.m.index)) best = { m, fn };
  }
  if (best) {
    await clauses(ctx, e.slice(0, best.m.index));
    await best.fn(ctx, best.m);
    return runEffects(ctx, e.slice(best.m.index + best.m[0].length).replace(/^[、]/, ''));
  }
  return clauses(ctx, e);
}
async function clauses(ctx, e) {
  for (const c of e
    .split(/(?<=[きしえせり])、/)
    .map(x => x.trim().replace(/^さらに、?/, ''))
    .filter(Boolean)) {
    if (ctx.stop) return;
    await clause(ctx, c);
  }
}
const ROLEP = { serve: 'sv', block: 'bl', receive: 'rc', toss: 'ts', attack: 'at' };
async function targetChar(ctx, pre, k) {
  pre = pre || '';
  if (/このキャラ|このカード/.test(pre)) return ctx.self;
  if (/そのキャラ/.test(pre) || !pre.replace(/さらに|自分の|、/g, '').trim()) return ctx.tgt || ctx.self;
  const P0 = /相手の/.test(pre) ? ctx.op : ctx.p;
  let list = courtTops(P0);
  const role = (pre.match(rx`(${RX_P})キャラ`) || [])[1];
  if (role) list = list.filter(x => x.role === ROLEK[role]);
  /* 「〇〇キャラの」と書いていなければ、自分のどのキャラでも対象にできる（k はCPUの選び方にだけ使う） */
  const ks = k ? [].concat(k) : [];
  if (/センターブロッカー/.test(pre)) list = list.filter(x => x.center);
  const sc = pre.match(rx`(${RX_P})ポイントが(\d+)(以上|以下)?の`);
  if (sc) list = list.filter(x => cmp(pv(x.i, PK[sc[1]]), +sc[2], sc[3]));
  const f = pre
    .replace(rxg`(${RX_P})ポイントが\d+(以上|以下)?の`, ' ')
    .replace(
      rxg`自分の|相手の|キャラ1人(まで)?|1人(まで)?|(${RX_P})キャラ|センターブロッカー|キャラの|キャラ`,
      ' ',
    );
  list = list.filter(x => fMatch(x.i.c, f));
  if (!list.length) return null;
  if (list.length === 1) return list[0].i;
  const pr = G.turn === ctx.pi ? G.phase : '';
  /* 並び：いまのフェイズのキャラを一番上に、あとはアタック・トス・レシーブ・ブロック（センター→サイド）・サーブ */
  const ORD = { attack: 0, toss: 1, receive: 2, block: 3, serve: 4 };
  list = list
    .map((x, n) => ({ x, n }))
    .sort(
      (a, b) =>
        (b.x.role === pr) - (a.x.role === pr) ||
        ORD[a.x.role] - ORD[b.x.role] ||
        !!a.x.side - !!b.x.side ||
        a.n - b.n,
    )
    .map(o => o.x);
  const r = await pick(
    ctx.pi,
    '対象のキャラを選ぶ',
    list.map(x => ({
      val: x.i,
      cur: !!pr && x.role === pr,
      html: pkHTML(x.i, (x.center ? 'センター' : x.side ? 'サイド' : PH[x.role]) + 'キャラ　' + stStr(x.i.c)),
      score: (ks.includes(ROLEP[x.role]) ? 20 : 0) + (x.role === pr ? 10 : 0) + (x.center ? 1 : 0),
    })),
    1,
    1,
  );
  return r[0];
}
/* コートにいるキャラの、いるエリアに対応するパラメータ（いなければ null） */
function areaParam(i) {
  for (const q of G.p) {
    const t = courtTops(q).find(x => x.i === i);
    if (t) return ROLEP[t.role];
  }
  return null;
}
async function chooseParam(ctx, i, keys) {
  keys = keys.filter(k => pv(i, k) != null);
  const rr = G.p.map(q => courtTops(q).find(x => x.i === i)).find(Boolean);
  if (!keys.length) return null;
  if (keys.length === 1) return keys[0];
  const want = rr && keys.includes(ROLEP[rr.role]) ? ROLEP[rr.role] : G.turn === ctx.pi ? PHP[G.phase] : '';
  const r = await pick(
    ctx.pi,
    `${i.c.name}のどのパラメータ？`,
    keys.map(k => ({ val: k, label: `${PN[k]}（いま ${pv(i, k)}）`, score: k === want ? 10 : 0 })),
    1,
    1,
  );
  return r[0];
}
/* ポイントを＋／－する。src はどのスキルによるものか（オフェンスポイントの内訳に使う） */
function addP(i, k, n, src = curSrc()) {
  if (n < 0 && i.noMinus) return;
  i.m[k] = (i.m[k] || 0) + n;
  (i.ml = i.ml || []).push({ k, n, src });
}
/* ポイントを N にする（それまでの＋－は消える） */
function setP(i, k, v, src = curSrc()) {
  i.fx[k] = v;
  i.m[k] = 0;
  i.ml = (i.ml || []).filter(x => x.k !== k);
  (i.fxs = i.fxs || {})[k] = src;
}
function resetMods(i) {
  i.m = {};
  i.fx = {};
  i.ml = [];
  i.fxs = {};
}
async function moveFrom(ctx, zone, f, n, upto, title) {
  const list = zone.filter(i => fMatch(i.c, f));
  if (!list.length) return [];
  const got = await pickCards(ctx, ctx.pi, title, list, upto ? 0 : Math.min(n, list.length), n, 'best');
  return got;
}
/* ========== 1つの文の処理（CLAUSE_RULES） ==========
 * [正規表現, async (ctx, m, c) => …] の表。上から順に、最初に合ったルールで処理する。
 * 処理が文字列を返したときは、その文字列を「残りの文」として次のルールから読み続ける
 * （「カード1枚を引き、…を手札に加える」のように1つの文に2つの効果があるとき）。
 * どのルールにも合わない文は manualNote（手動調整のお知らせ）になる */
async function clause(ctx, c) {
  for (let n = -1, h; (h = ruleHits(CLAUSE_RULES, c).find(x => x[2] > n)); ) {
    const rest = await h[0](ctx, h[1], c);
    if (typeof rest !== 'string') return;
    n = h[2];
    c = rest;
  }
  manualNote(ctx, c);
}
/* キーワード能力：1つの文に複数あればすべて処理する */
const KEYWORDS = [
  [
    /\[=ドシャット\((\d+)\)\]/,
    (ctx, m) => {
      /* 同じターンに複数あれば、ブロック成功の時にどれを使うか選ぶ（08-engine.js の passFree） */
      G.cur.doshats.push({ n: +m[1], src: ctx.self ? ctx.self.c.name : '' });
      log(`ドシャット${m[1]}（ブロック成功時）`);
    },
  ],
  [
    /\[=ワンタッチ\((\d+)\)\]/,
    (ctx, m) => {
      if (G.cur.opp.noOnetouch) log('ワンタッチは無効にされています');
      else ctx.after = { t: 'onetouch', n: +m[1] };
    },
  ],
  [
    /\[=フェイント\((\d+)\)\]/,
    (ctx, m) => {
      G.cur.feint = +m[1];
      log(`フェイント${m[1]}`);
    },
  ],
  [
    /\[=ツーアタック\((\d+)\)\]/,
    (ctx, m) => {
      ctx.after = { t: 'two', n: +m[1] };
    },
  ],
  [
    /\[=Aパス\((\d+)\)\]/,
    (ctx, m) => {
      G.cur.apass = (G.cur.apass || 0) + +m[1];
      log(`Aパス${m[1]}`);
    },
  ],
  [/\[=バックアタック\((\d+)\)\]/, (ctx, m) => backAttack(ctx, +m[1])],
  [
    /\[=ブロックアウト\((\d+)\)\]/,
    (ctx, m) => {
      G.cur.blockout = +m[1];
      log(`ブロックアウト${m[1]}`);
    },
  ],
  [/\[=同時多発位置差攻撃[〈<](.+?)[〉>]\(?(\d+)\)?\]/, (ctx, m) => simulAttack(ctx, m[1], +m[2])],
];
const noop = () => {};
const CLAUSE_RULES = [
  /* 「Xは払ったカードの枚数に等しい」など、Xの説明の文：数えるのは「+X」の効果の側でしている（日向 翔陽 HV-PR-080） */
  [/^Xは払ったカードの枚数(?:に等しい|とする)$/, () => {}],
  /* 見たカードの残りから、さらに手札に加える（HV-P03-079 など） */
  [
    /加えなかったカードの中の(.*?)(\d+)枚(まで)?を手札に加え/,
    async (ctx, m) => {
      const P0 = ctx.p;
      const rest = (ctx.lookRest || []).filter(i => P0.deck.includes(i)),
        ok = rest.filter(i => fMatch(i.c, m[1]));
      const got = handLocked(P0)
        ? []
        : await pickCards(
            ctx,
            ctx.pi,
            '残りのカードから手札に加える',
            ok,
            m[3] ? 0 : Math.min(+m[2], ok.length),
            +m[2],
            'best',
          );
      await toHand(P0, got);
      ctx.lookRest = rest.filter(i => !got.includes(i));
      ctx.added = (ctx.added || 0) + got.length;
      log(
        `${P0.name}：残りのカードから${got.length ? got.map(i => cn(i.c)).join('、') + 'を手札に' : '手札に加えず'}`,
      );
    },
  ],
  /* 加えなかったカードを（好きな順番で）デッキの下に置く。「好きな順番に並び替え、それらをデッキの上か下に置く」のように文が分かれていても読む */
  [
    /加えなかったカード|公開したカードをデッキの(?:上か)?下に置/,
    ctx => restToDeck(ctx, /(?:加えなかった|公開した)カード[^。]*上か下/.test(normT(ctx.sk.body))),
  ],
  [/^それらをデッキの(?:上か)?下に置/, noop],

  /* ---- カードを引く ---- */
  [
    /自分と相手はカード(\d+)枚を引/,
    async (ctx, m) => {
      for (const q of [ctx.p, ctx.op]) {
        if (await ask2(G.p.indexOf(q), `カードを${m[1]}枚引きますか？`, '引く', '引かない', true)) {
          skillDraw(q, +m[1]);
          log(`${q.name}：${m[1]}枚引く`);
        }
      }
    },
  ],
  [
    /手札が(\d+)枚になるようにカードを引/,
    (ctx, m) => {
      const P0 = ctx.p;
      const k = skillDraw(P0, Math.max(0, +m[1] - P0.hand.length));
      log(`${P0.name}：${k}枚引く`);
    },
  ],
  /* 「カード1枚を引き、…を手札に加える／ドロップする」は、引いたあと残りの文も読む */
  [
    /カード(\d+)枚(まで)?を引/,
    async (ctx, m, c) => {
      /* 「1枚までを引き」は引かなくてもよい（CPUは引く） */
      let n = +m[1];
      if (m[2]) {
        const opts = Array.from({ length: n + 1 }, (_, j) => n - j);
        n =
          n === 1
            ? (await ask2(ctx.pi, 'カードを1枚引きますか？', '引く', '引かない', true))
              ? 1
              : 0
            : ((
                await pick(
                  ctx.pi,
                  'カードを何枚引く？',
                  opts.map(j => ({ val: j, label: j + '枚', score: j })),
                  1,
                  1,
                )
              )[0] ?? n);
      }
      const k = n ? skillDraw(ctx.p, n) : 0;
      log(`${ctx.p.name}：カード${k}枚を引く`);
      const rest = c.slice(m.index + m[0].length);
      if (/手札に加え|ドロップ/.test(rest)) return rest;
    },
  ],

  /* ---- キーワード能力 ---- */
  [
    c => (KEYWORDS.some(([re]) => re.test(c)) ? [c] : null),
    async (ctx, m, c) => {
      for (const [re, fn] of KEYWORDS) {
        const k = c.match(re);
        if (k) await fn(ctx, k);
      }
    },
  ],

  /* ---- ポイント ---- */
  [
    /相手の(サーブの|アタックの)?オフェンスポイントに-(\d+)/,
    (ctx, m) => {
      m = [m[0], m[2], m[1]];
      if (G.inc && !incFrom(m[2])) log(`いま受けているのは${G.inc.src === 'serve' ? 'サーブ' : 'アタック'}なので、相手のオフェンスは－されない`);
      else if (G.inc && !G.inc.lock) {
        G.inc.off -= +m[1];
        log(`相手のオフェンス－${m[1]}（→${G.inc.off}）`);
      } else log('相手のオフェンスは－されない');
    },
  ],
  /* 払ったカードのブロックポイントの合計分、このキャラのアタックポイントに+する */
  [
    rx`^(.*?)ブロックポイントの合計分、(.*?)(${RX_P})ポイントに\+する`,
    async (ctx, m) => {
      const n = ctx.paid.reduce((s, i) => s + (i.c.bl || 0), 0),
        i = await targetChar(ctx, m[2], PK[m[3]]);
      if (i) {
        addP(i, PK[m[3]], n);
        ctx.tgt = i;
        log(`${cn(i.c)}：${PN[PK[m[3]]]}＋${n}`);
      }
    },
  ],
  [
    /パラメータすべてを0に/,
    ctx => {
      const i = ctx.self;
      if (i) {
        for (const k of P) if (i.c[k] != null) setP(i, k, 0);
        log(`${cn(i.c)}：パラメータすべて0`);
      }
    },
  ],
  /* このキャラのアタックポイントを5にする／元々のアタックポイントにする */
  [
    rx`^(.*?)(${RX_P})ポイントを(元々の\S*?ポイント|\d+)に(?:する|し)`,
    async (ctx, m) => {
      const i = await targetChar(ctx, m[1], PK[m[2]]);
      if (!i) return;
      const k = PK[m[2]];
      if (/元々/.test(m[3])) {
        const ok = await ask2(
          ctx.pi,
          `${i.c.name}の${PN[k]}ポイントを元々に戻しますか？`,
          '戻す',
          '戻さない',
          (i.m[k] || 0) < 0,
        );
        if (!ok) return;
        delete i.fx[k];
        i.m[k] = 0;
        i.ml = (i.ml || []).filter(x => x.k !== k);
        if (i.fxs) delete i.fxs[k];
      } else setP(i, k, +m[3]);
      ctx.tgt = i;
      log(`${cn(i.c)}：${PN[k]}ポイントを${pv(i, k)}に`);
    },
  ],
  /* 自分の烏野のキャラ1人のアタックポイントに+1する／パラメータ1つに+2する／サーブポイントかトスポイントに+1する */
  [
    rx`^(.*?)(?:(${RX_P})ポイント(?:か(${RX_P})ポイント)?|パラメータ1つ)に\+(\d+|X)`,
    async (ctx, m) => {
      const i = await targetChar(
        ctx,
        m[1].replace(/^さらに/, ''),
        m[2] ? (m[3] ? [PK[m[2]], PK[m[3]]] : PK[m[2]]) : null,
      );
      if (!i) {
        log('対象のキャラがいません');
        return;
      }
      let n = m[4] === 'X' ? ctx.paid.length : +m[4];
      /* 「〜ポイントに＋」は書いてあるポイント、「パラメータ1つに＋」はキャラがいるエリアのポイント */
      let k;
      if (!m[2]) k = areaParam(i) || (await chooseParam(ctx, i, P));
      else if (m[3]) k = await chooseParam(ctx, i, [PK[m[2]], PK[m[3]]]);
      else k = PK[m[2]];
      if (!k || pv(i, k) == null) {
        log(`${cn(i.c)}：対応するポイントがないため＋できません`);
        return;
      }
      if (k === 'ts' && i === ctx.self && i.tsCap != null) {
        const room = Math.max(0, i.tsCap - pv(i, 'ts'));
        if (room < n) log(`${cn(i.c)}：このキャラのスキルではトスポイントは${i.tsCap}まで`);
        n = Math.min(n, room);
        if (!n) return;
      }
      addP(i, k, n);
      ctx.tgt = i;
      ctx.lastK = k;
      log(`${cn(i.c)}：${PN[k]}＋${n}（→${pv(i, k)}）`);
    },
  ],

  /* ---- 手札に加える ---- */
  /* 自分のイベントエリアから「今日 何をする？」1枚までを手札に加える（「A1枚とB1枚」のように複数でもよい） */
  [
    /(ドロップエリア|イベントエリア)から([\s\S]*?)を手札に加え/,
    async (ctx, m) => {
      const P0 = ctx.p;
      if (handLocked(P0)) return;
      const zone = m[1] === 'ドロップエリア' ? P0.drop : P0.ev;
      let tot = 0;
      for (const it of m[2].split(/までと|(?<=枚)と/)) {
        const q = it.match(/^(.*?)(\d+)枚(まで)?$/) || [null, it, '1', ''];
        const f = q[1].replace(/以外のカード/, '以外 '),
          got = await moveFrom(
            ctx,
            zone.filter(i => i !== ctx.self),
            f,
            +q[2],
            !!q[3] || /まで/.test(it),
            `${m[1]}から手札に加える`,
          );
        await toHand(P0, got);
        tot += got.length;
        if (got.length) log(`${P0.name}：${m[1]}から${got.map(i => cn(i.c)).join('、')}を手札に`);
      }
      ctx.added = tot;
    },
  ],
  /* 自分のエリア1つからカード名が異なる音駒のガッツ2枚を手札に加える */
  [
    rx`(?:自分の)?(コート|エリア1つ|(${RX_P})エリア)から(.*?)ガッツ(\d+)枚(まで)?を手札に加え`,
    async (ctx, m) => {
      const P0 = ctx.p;
      const un = /カード名[のが]異なる/.test(m[3]),
        /* 同じ所属：回収するカードどうしの所属が同じ（複数所属のカードは、どれか1つが同じならよい。学年は所属に数えない） */
        same = /同じ所属の/.test(m[3]),
        f = m[3].replace(/カード名[のが]異なる|同じ所属の/g, ' '),
        need = m[5] ? 1 : +m[4];
      const affK = c => affsOf(c).filter(x => x.length > 1 && !/^[1-3]年$/.test(x) && x !== '-'),
        cnt = gl => (un ? new Set(gl.map(g => nameKey(g.i.c.name))).size : gl.length),
        /* 同じ所属で need 枚そろう所属（多い順） */
        okAffs = gl =>
          [...new Set(gl.flatMap(g => affK(g.i.c)))]
            .map(x => ({ x, n: cnt(gl.filter(g => affK(g.i.c).includes(x))) }))
            .filter(o => o.n >= need)
            .sort((a, b) => b.n - a.n);
      const gutsIn = a => gutsOf(P0, [a]).filter(g => fMatch(g.i.c, f)),
        enough = a => (same ? okAffs(gutsIn(a)).length > 0 : cnt(gutsIn(a)) >= need);
      const one = m[1] === 'エリア1つ',
        /* エリア1つ：ガッツがない（足りない）エリアも選べる（あえて回収しないプレイング）。CPUは足りるエリアを選ぶ。
           「N枚」（「まで」なし）はちょうどN枚：足りないエリアを選んだら1枚も手札に加えない（1枚だけ加えることはできない） */
        ca = curArea(),
        cands = one
          ? ALLA.filter(a => topOf(P0.court[a])).sort(
              (a, b) => (b === ca) - (a === ca) || ALLA.indexOf(a) - ALLA.indexOf(b),
            )
          : [m[2] ? AREAK[m[2]] : null].filter(Boolean);
      if (one && !cands.length) {
        log('コートにキャラがいません');
        return;
      }
      let got;
      for (;;) {
        let ar = m[2] ? [AREAK[m[2]]] : ALLA;
        if (one) {
          const r = await pick(
            ctx.pi,
            'どのエリアのガッツから？（ガッツがないエリアを選ぶと手札に加えません）',
            cands.map(a => ({
              val: a,
              cur: a === ca,
              html: `<b>${AN[a]}エリア</b>（ガッツ${gutsOf(P0, [a]).length}枚${enough(a) ? '' : '・手札に加えない'}）<br>${thumbs(
                gutsOf(P0, [a])
                  .map(g => g.i)
                  .reverse(),
              )}`,
              score: (enough(a) ? 100 : 0) + gutsIn(a).length,
            })),
            1,
            1,
          );
          ar = [r[0]];
          if (!enough(r[0])) {
            log(
              `${P0.name}：${AN[r[0]]}エリアを選んだ（条件に合うガッツが${m[4]}枚${un ? '（カード名の異なるもの）' : same ? '（同じ所属）' : ''}そろわない）ので、ガッツを手札に加えない`,
            );
            got = [];
            break;
          }
        }
        let gl = gutsOf(P0, ar).filter(g => fMatch(g.i.c, f));
        if (same) {
          const oa = okAffs(gl);
          let ax = oa.length ? oa[0].x : null;
          if (oa.length > 1) {
            const r = await pick(
              ctx.pi,
              'どの所属のガッツを手札に加える？',
              oa.map(o => ({ val: o.x, label: `${o.x}（${o.n}枚）`, score: o.n })),
              1,
              1,
            );
            ax = r[0];
          }
          gl = ax ? gl.filter(g => affK(g.i.c).includes(ax)) : [];
        }
        const have = cnt(gl);
        /* 「N枚」はちょうどN枚。そろわなければ1枚も加えない */
        if (!m[5] && have < +m[4]) {
          log(`${P0.name}：条件に合うガッツが${m[4]}枚そろわないので、手札に加えない`);
          got = [];
          break;
        }
        got = await pick(
          ctx.pi,
          '手札に加えるガッツ' + (un ? '（カード名の異なるもの）' : ''),
          gutsItems(gl),
          m[5] ? 0 : +m[4],
          +m[4],
          { uniq: un, back: one && cands.length > 1 },
        );
        if (got !== BACK) break;
      }
      await toHand(P0, got);
      ctx.added = got.length;
      if (got.length) log(`${P0.name}：ガッツ${got.map(i => cn(i.c)).join('、')}を手札に`);
    },
  ],
  /* 自分のアタックエリアから「日向 翔陽」1人を手札に加える／自分のトスキャラ1人を手札に加える */
  [
    [
      rx`(?:自分の)?(コート|(${RX_P})エリア)から(.*?)(?:キャラ)?(?:の「.+?」)?(\d+)人(まで)?を手札に加え`,
      rx`自分の(${RX_P})キャラ(\d+)人を手札に加え`,
    ],
    async (ctx, m, c) => {
      const P0 = ctx.p;
      let list;
      if (m.length === 3) {
        list = courtTops(P0)
          .filter(x => x.role === ROLEK[m[1]])
          .map(x => x.i);
      } else {
        const nm = (c.match(/「(.+?)」/) || [])[1];
        list = courtTops(P0)
          .filter(
            x =>
              (!m[2] || x.area === AREAK[m[2]] || (m[2] === 'ブロック' && x.role === 'block')) &&
              fMatch(x.i.c, (m[3] || '') + (nm ? `「${nm}」` : '')),
          )
          .map(x => x.i);
      }
      const got = handLocked(P0) ? [] : await pickCards(ctx, ctx.pi, '手札に戻すキャラ', list, 0, 1, 'best');
      await toHand(P0, got);
      ctx.added = got.length;
      if (got.length) log(`${P0.name}：${cn(got[0].c)}を手札に`);
    },
  ],
  /* デッキの上から1枚を公開し、そのカードが青葉城西の場合、そのカードを手札に加える */
  [
    /^そのカードを手札に加え/,
    async ctx => {
      const P0 = ctx.p;
      const list = (ctx.revealed || []).filter(i => P0.deck.includes(i));
      const got = handLocked(P0) ? [] : await toHand(P0, list);
      ctx.added = (ctx.added || 0) + got.length;
      if (got.length) log(`${P0.name}：公開した${got.map(i => cn(i.c)).join('、')}を手札に`);
    },
  ],
  /* デッキの上から2枚をドロップし、その中の白鳥沢の3年のカード1枚までを手札に加える */
  [
    /^その中の(.*?)(\d+)枚(まで)?を手札に加え/,
    async (ctx, m) => {
      const P0 = ctx.p;
      const list = (ctx.last || []).filter(
        i => P0.drop.includes(i) && fMatch(i.c, m[1].replace(/カード$/, '')),
      );
      const got = handLocked(P0)
        ? []
        : await pickCards(
            ctx,
            ctx.pi,
            '手札に加えるカード',
            list,
            m[3] ? 0 : Math.min(+m[2], list.length),
            +m[2],
            'best',
          );
      await toHand(P0, got);
      ctx.added = got.length;
      if (got.length) log(`${P0.name}：${got.map(i => cn(i.c)).join('、')}を手札に`);
    },
  ],
  [
    /このキャラを手札に加え|このカードを手札に加え/,
    async ctx => {
      if (ctx.self && (await toHand(ctx.p, [ctx.self])).length) log(`${cn(ctx.self.c)}を手札に`);
    },
  ],

  /* 自分の白鳥沢のガッツ1枚までをアタックエリアのガッツにする（白布 賢二郎） */
  [
    rx`自分の(.*?)ガッツ(\d+)枚(まで)?を(${RX_P})エリアのガッツにする`,
    async (ctx, m) => {
      const P0 = ctx.p,
        A = AREAK[m[4]];
      const gl = gutsOf(
        P0,
        ALLA.filter(a => a !== A),
      ).filter(g => fMatch(g.i.c, m[1]));
      const got = await pick(
        ctx.pi,
        `${AN[A]}エリアのガッツにするガッツ`,
        gutsItems(gl),
        m[3] ? 0 : Math.min(+m[2], gl.length),
        +m[2],
        'best',
      );
      for (const i of got) {
        pull(i);
        P0.court[A].unshift(i);
        log(`${P0.name}：ガッツの${cn(i.c)}を${AN[A]}エリアのガッツにする`);
      }
    },
  ],
  /* ---- ガッツの入れ替え ---- */
  [
    rx`自分の(${RX_P})エリアと(${RX_P})エリアの(.*?)ガッツ1枚ずつ(まで)?を入れ替え`,
    async (ctx, m) => {
      const P0 = ctx.p;
      const A = AREAK[m[1]],
        B = AREAK[m[2]],
        ga = gutsOf(P0, [A]).filter(g => fMatch(g.i.c, m[3])),
        gb = gutsOf(P0, [B]).filter(g => fMatch(g.i.c, m[3]));
      if (!ga.length || !gb.length) {
        log('入れ替えられるガッツがありません');
        return;
      }
      const x = await pick(
        ctx.pi,
        `${AN[A]}エリアから入れ替えるガッツ`,
        gutsItems(ga),
        m[4] ? 0 : 1,
        1,
        'best',
      );
      if (!x.length) return;
      const y = await pick(
        ctx.pi,
        `${AN[B]}エリアから入れ替えるガッツ`,
        gutsItems(gb),
        m[4] ? 0 : 1,
        1,
        'best',
      );
      if (!y.length) return;
      const aa = P0.court[A],
        bb = P0.court[B],
        ia = aa.indexOf(x[0]),
        ib = bb.indexOf(y[0]);
      aa[ia] = y[0];
      bb[ib] = x[0];
      log(`${P0.name}：${AN[A]}エリアの${cn(x[0].c)}と${AN[B]}エリアの${cn(y[0].c)}のガッツを入れ替え`);
    },
  ],

  /* 自分の手札の梟谷のキャラカードとアタックエリアの梟谷のガッツ1枚ずつまでを入れ替える */
  [
    rx`自分の手札の(.*?)と(${RX_P})エリアの(.*?)ガッツ1枚ずつ(まで)?を入れ替え`,
    async (ctx, m) => {
      const P0 = ctx.p,
        A = AREAK[m[2]];
      const hl = P0.hand.filter(i => fMatch(i.c, m[1].replace(/カード$/, ''))),
        gl = gutsOf(P0, [A]).filter(g => fMatch(g.i.c, m[3]));
      if (!hl.length || !gl.length) return log('入れ替えられるカードがありません');
      const x = await pickCards(ctx, ctx.pi, '手札から入れ替えるカード', hl, m[4] ? 0 : 1, 1, 'worst');
      if (!x.length) return;
      const y = await pick(ctx.pi, `${AN[A]}エリアから入れ替えるガッツ`, gutsItems(gl), 1, 1, 'best');
      if (!y.length) return;
      const arr = P0.court[A];
      arr[arr.indexOf(y[0])] = x[0];
      P0.hand[P0.hand.indexOf(x[0])] = y[0];
      log(`${P0.name}：手札の${cn(x[0].c)}と${AN[A]}エリアのガッツ${cn(y[0].c)}を入れ替え`);
    },
  ],
  /* ---- 手札を捨てる・デッキに置く ---- */
  /* 相手は手札からイベントカード1枚をイベントエリアに置いてもよい（置いたら「そうしなかった場合」は満たさない） */
  [
    /相手は手札から(.*?)カード(\d+)枚を(?:自分の)?イベントエリアに置いてもよい/,
    async (ctx, m) => {
      const O = ctx.op,
        oi = ctx.pi ^ 1;
      const list = O.hand.filter(i => canEvArea(i.c) && fMatch(i.c, m[1] + 'カード'));
      ctx.did = false;
      if (list.length < +m[2]) return log(`${O.name}：イベントエリアに置けるカードがありません`);
      if (
        !(await ask2(oi, `手札からカード${m[2]}枚をイベントエリアに置きますか？`, '置く', '置かない', true))
      ) {
        log(`${O.name}：イベントエリアに置かない`);
        return;
      }
      const got = await pickCards(ctx, oi, 'イベントエリアに置くカード', list, +m[2], +m[2], 'worst');
      moveTo(got, O.ev);
      ctx.did = got.length > 0;
      log(`${O.name}：${got.map(i => cn(i.c)).join('、')}をイベントエリアに置く`);
    },
  ],
  [
    /相手は手札からカード(\d+)枚をドロップ/,
    async (ctx, m) => {
      const O = ctx.op;
      const got = await pickCards(
        ctx,
        ctx.pi ^ 1,
        '手札からドロップするカード（相手のスキル）',
        O.hand,
        Math.min(+m[1], O.hand.length),
        +m[1],
        'worst',
      );
      moveTo(got, O.drop);
      log(`${O.name}：手札から${got.length}枚ドロップ`);
    },
  ],
  [
    /自分の手札からカード(\d+)枚を(?:自分の)?デッキの(上か下|下)に置/,
    async (ctx, m) => {
      const P0 = ctx.p;
      const got = await pickCards(
        ctx,
        ctx.pi,
        'デッキに置くカード',
        P0.hand,
        Math.min(+m[1], P0.hand.length),
        +m[1],
        'worst',
      );
      for (const i of got) {
        pull(i);
        const up = m[2] === '上か下' && (await ask2(ctx.pi, 'デッキの上に置きますか？', '上', '下', false));
        up ? P0.deck.push(i) : P0.deck.unshift(i);
        log(`${P0.name}：手札の${cn(i.c)}をデッキの${up ? '上' : '下'}に置く`);
      }
    },
  ],
  [
    /自分の手札から(.*?)(?:カード)?(\d+)枚(まで)?をドロップ/,
    async (ctx, m) => {
      const P0 = ctx.p;
      const got = await pickCards(
        ctx,
        ctx.pi,
        '手札からドロップするカード',
        P0.hand.filter(i => fMatch(i.c, m[1])),
        m[3] ? 0 : +m[2],
        +m[2],
        'worst',
      );
      moveTo(got, P0.drop);
      log(`${P0.name}：手札から${got.length}枚ドロップ`);
    },
  ],
  [
    /手札からカード(\d+)枚をドロップしてもよい/,
    async (ctx, m) => {
      const P0 = ctx.p;
      if (
        P0.hand.length >= +m[1] &&
        (await ask2(
          ctx.pi,
          `手札からカード${m[1]}枚をドロップしますか？`,
          'ドロップする',
          'しない',
          P0.hand.length >= 5,
        ))
      ) {
        moveTo(await pickCards(ctx, ctx.pi, 'ドロップするカード', P0.hand, +m[1], +m[1], 'worst'), P0.drop);
        ctx.did = true;
      }
    },
  ],

  /* ---- ドロップエリア・デッキ・イベントエリア ---- */
  [
    /ドロップエリアから(.*?)(\d+)枚(まで)?をデッキの下に置/,
    async (ctx, m) => {
      const got = await moveFrom(ctx, ctx.p.drop, m[1], +m[2], !!m[3], 'デッキの下に置くカード');
      moveTo(got, ctx.p.deck, true);
    },
  ],
  [
    /ドロップエリアから(.*?)(\d+)枚(まで)?をイベントエリアに置/,
    async (ctx, m) => {
      const P0 = ctx.p;
      const got = await moveFrom(
        ctx,
        P0.drop.filter(i => canEvArea(i.c)),
        m[1],
        +m[2],
        !!m[3],
        'イベントエリアに置くカード',
      );
      moveTo(got, P0.ev);
    },
  ],
  [
    /(?:自分の)?デッキの上から(\d+)枚(まで)?をドロップ/,
    (ctx, m) => {
      const P0 = ctx.p;
      const got = millTop(P0, +m[1]);
      ctx.last = got;
      ctx.count = got.length;
      log(`${P0.name}：デッキの上から${got.map(i => cn(i.c)).join('、')}をドロップ`);
    },
  ],
  [
    /相手のイベントエリアから(.*?)(?:(\d+)枚(まで)?|すべて)をドロップ/,
    async (ctx, m) => {
      const O = ctx.op;
      const list = O.ev.filter(i => fMatch(i.c, m[1]));
      const got = m[2]
        ? await pickCards(
            ctx,
            ctx.pi,
            '相手のイベントエリアからドロップ',
            list,
            m[3] ? 0 : Math.min(+m[2], list.length),
            +m[2],
            'best',
          )
        : list;
      moveTo(got, O.drop);
      ctx.count = got.length;
      ctx.zone = O.ev;
      log(`${O.name}のイベントエリアから${got.length}枚ドロップ`);
    },
  ],
  [
    rx`相手の(?:(${RX_P})エリアから|ガッツの)(.*?)(?:ガッツ)?(\d+)枚(まで)?を(?:我武者らに)?ドロップ`,
    async (ctx, m) => {
      const O = ctx.op;
      const gl = gutsOf(O, m[1] ? [AREAK[m[1]]] : ALLA).filter(g => fMatch(g.i.c, m[2]));
      const got = await pick(ctx.pi, '相手のガッツをドロップ', gutsItems(gl), 0, +m[3], 'best');
      moveTo(got, O.drop);
      log(`${O.name}のガッツを${got.length}枚ドロップ`);
    },
  ],

  /* ---- スキルで登場させる ---- */
  /* 自分のアタックエリアの音駒のガッツ1枚をアタックエリアに登場させる／手札から…をサイドブロッカーとして登場させる */
  [
    [
      rx`^(?:自分の)?(ドロップエリア|手札|ガッツ|(?:${RX_P})エリアのガッツ)(?:から)?の?(.*?)(\d+)枚(まで)?を(サイドブロッカーとして(?:自分の)?(?:ブロックエリアに)?|(${RX_P})エリアに)登場させ`,
      rx`^(?:自分の)?((?:${RX_P})エリア)の(.*?)ガッツ(\d+)枚(まで)?を(サイドブロッカーとして(?:自分の)?(?:ブロックエリアに)?|(${RX_P})エリアに)登場させ`,
    ],
    async (ctx, m) => {
      const P0 = ctx.p;
      const side = !!m[5] && !m[6];
      const area = side ? 'block' : ROLEK[m[6]];
      /* スキルで出す時も、トスとレシーブ・アタックとトスは同じカード名にできない */
      const ok = i => i.c.type === 'char' && fMatch(i.c, m[2]) && !skillClash(P0, i, area);
      let items;
      if (m[1] === 'ドロップエリア' || m[1] === '手札')
        items = (m[1] === '手札' ? P0.hand : P0.drop)
          .filter(ok)
          .map(i => ({ val: i, html: pkHTML(i), score: cval(i.c) }));
      else {
        /* エリアの指定がなければ、コートのどのエリアのガッツからでも選べる */
        const a = (m[1].match(rx`(${RX_P})`) || [])[1];
        items = gutsItems(gutsOf(P0, a ? [AREAK[a]] : ALLA).filter(g => ok(g.i)));
      }
      const got = await pick(
        ctx.pi,
        `${side ? 'サイドブロッカー' : PH[area] + 'エリア'}に登場させるキャラ`,
        items,
        m[4] ? 0 : Math.min(1, items.length),
        +m[3],
        'best',
      );
      for (const i of got) await placeBySkill(ctx, i, side ? 'side' : area);
    },
  ],
  [
    rx`この(?:キャラ|カード)を(?:自分の)?(サイドブロッカーとして|(${RX_P})エリアに)(?:自分の)?(?:ブロックエリアに)?登場させ`,
    async (ctx, m) => {
      if (ctx.self) await placeBySkill(ctx, ctx.self, m[2] ? ROLEK[m[2]] : 'side');
    },
  ],

  /* ---- そのほか ---- */
  /* このターン中、自分は「…」のスキルを使えない（同じ名前のカードをこのターンもう使えない） */
  [
    /このターン中、自分は「(.+?)」のスキルを使えない/,
    (ctx, m) => {
      (G.cur.noUse = G.cur.noUse || []).push(m[1]);
      log(`このターン中、「${m[1]}」のスキルは使えない`);
    },
  ],
  /* このターン中、自分のレシーブエリアに「百沢 雄大」を登場させられない */
  [
    rx`このターン中、自分の(${RX_P})エリアに(.+?)を登場させられない`,
    (ctx, m) => {
      (G.cur.selfBan = G.cur.selfBan || []).push({ role: ROLEK[m[1]], f: m[2] });
      log(`このターン中、自分の${m[1]}エリアに${m[2]}を登場させられない`);
    },
  ],
  [
    /このドローフェイズ中、自分はカードを手札に加えられない/,
    () => {
      G.cur.selfNoHand = 'draw';
      log('このドローフェイズ中、自分はカードを手札に加えられない');
    },
  ],
  [
    /両手で掲げて.*?叫び、このカードを自分のイベントエリアに置いてもよい/,
    () => log('（カードを掲げて叫ぶ）'),
  ],
  [
    /デッキをシャッフルしてもよい/,
    async ctx => {
      if (await ask2(ctx.pi, 'デッキをシャッフルしますか？', 'する', 'しない', false)) shuffle(ctx.p.deck);
    },
  ],
  [
    rx`(このキャラ|そのキャラ|自分の.*?キャラ)の(?:パラメータ|(${RX_P})ポイント)は-されない`,
    (ctx, m) => {
      const i = m[1] === 'このキャラ' ? ctx.self : m[1] === 'そのキャラ' ? ctx.tgt || ctx.self : null;
      if (i) i.noMinus = true;
      else for (const x of courtTops(ctx.p)) if (fMatch(x.i.c, m[1])) x.i.noMinus = true;
    },
  ],
  /* ほかの場所で処理済みの文（読み飛ばす） */
  [/スキルでトスポイントは\d+以上にならない|カード名を/, noop],
];
/* バックアタック(N)：このカード（手札・コートのどこにあっても）がアタックエリアに登場し、アタックポイントがNになる。
   イベントなど、キャラカードでないスキルのときはレシーブキャラ */
function backAttack(ctx, n) {
  const P0 = ctx.p;
  const self = ctx.self && isChar(ctx.self) && !P0.court.attack.includes(ctx.self) ? ctx.self : null;
  const i = self || topOf(P0.court.receive);
  if (!i) {
    log('バックアタック：登場させるキャラがいません');
    return;
  }
  const why = skillClash(P0, i, 'attack');
  if (why) {
    log(`バックアタック：${cn(i.c)}は登場できません（${why}）`);
    return;
  }
  const from = whereIs(i);
  pull(i);
  P0.court.attack.push(i);
  i.bySkill = true;
  resetMods(i);
  setP(i, 'at', n, 'バックアタック');
  ctx.tgt = i;
  log(`${P0.name}：バックアタック${n}！${cn(i.c)}が${from ? from + 'から' : ''}アタックエリアに登場（アタック${n}）`);
  applyAppearMods(ctx.pi, i, 'attack');
  if (G.cur.baBuff) {
    addP(i, 'at', G.cur.baBuff, G.cur.baSrc || 'スキル');
    log(`${cn(i.c)}：バックアタックで登場したのでアタック＋${G.cur.baBuff}`);
  }
  (G.pendAppear = G.pendAppear || []).push({ i, area: 'attack', fromHand: false });
}
/* スキルで出そうとしているキャラが、同じカード名の決まりで出せない理由（出せるなら ''） */
function skillClash(p, i, area) {
  const names = aliasNames(i.c) || [i.c.name];
  return names.every(n => nameClash(p, area, n)) ? nameClash(p, area, names[0]) : '';
}
async function placeBySkill(ctx, i, where) {
  const P0 = ctx.p;
  const why = skillClash(P0, i, where === 'side' ? 'block' : where);
  if (why) {
    log(`${P0.name}：${cn(i.c)}は登場できません（${why}）`);
    return;
  }
  pull(i);
  i.bySkill = true;
  resetMods(i);
  if (where === 'side' || where === 'block') {
    if (!topOf(P0.court.center)) P0.court.center.push(i);
    else if (P0.court.sides.length < 2) P0.court.sides.push(i);
    else {
      P0.drop.push(i);
      log('ブロックキャラが3人いるため登場できません');
      return;
    }
  } else P0.court[where].push(i);
  await chooseAlias(ctx.pi, i, where === 'side' ? 'block' : where);
  ctx.tgt = i;
  log(
    `${P0.name}：${cn(i.c)}がスキルで${where === 'side' ? 'サイドブロッカー' : PH[where] + 'エリア'}に登場`,
  );
  applyAppearMods(ctx.pi, i, where === 'side' ? 'block' : where);
  (G.pendAppear = G.pendAppear || []).push({
    i,
    area: where === 'side' ? 'block' : where,
    fromHand: false,
  });
}
/* ========== スキルの割り込み禁止 ==========
 * ルール：今実行中のスキルが終わるまで、ほかのスキル（の効果）を差し込まない。
 * スキルの途中で「〜するたび」「〜した時」の効果が起きたら G.cur.later に控えておき、
 * スキルを最後まで処理してから（runSkill の終わりで）順に処理する。スキルの外ならすぐ処理する */
async function later(job) {
  if (SK_DEPTH) (G.cur.later = G.cur.later || []).push(job);
  else await runLater(job);
}
async function flushLater() {
  while (G && G.cur && (G.cur.later || []).length) await runLater(G.cur.later.shift());
}
async function runLater(j) {
  const p = G.p[j.pi];
  if (j.t === 'give') {
    const k = draw(p, j.n);
    log(`${p.name}：相手が手札に加えたので、カード${k}枚を引く`);
  } else if (j.t === 'mill') {
    const got = millTop(p, j.n);
    log(`${p.name}：相手のスキルで、デッキの上から${got.length}枚をドロップ`);
  } else if (j.t === 'addDrop') {
    for (let k = 0; k < j.n && p.hand.length; k++) {
      const got = await pickCards(
        null,
        j.pi,
        `相手のスキル：手札からカードをドロップ（${j.n}枚のうち${k + 1}枚目）`,
        p.hand.slice(),
        1,
        1,
        'worst',
      );
      moveTo(got, p.drop);
      if (got.length) log(`${p.name}：引く以外で手札に加えたため、${cn(got[0].c)}をドロップ`);
    }
  } else if (j.t === 'appear') {
    /* 登場した時の「登場するたび」（相手の－・自分の＋・相手が引く）。もうコートにいなければ何もしない */
    const i = courtTops(p).find(x => x.i.u === j.u);
    if (i) appearMods(j.pi, i.i, j.area);
  }
}
/* 相手が手札に加えた時に起きる「次の相手のターン中」の効果（天童 覚・二口 堅治・山口 忠など）
   drawn：カードを引いて加えた時は true */
function onHandAdd(p, drawn) {
  if (!G || !G.cur || p !== cp() || G.inInterval) return Promise.resolve();
  const o = G.cur.opp || {},
    pi = G.turn;
  const give = (drawn ? 0 : o.addGive || 0) + (o.anyGive || 0),
    jobs = [];
  if (give) jobs.push({ t: 'give', pi: pi ^ 1, n: give });
  if (!drawn && o.addMill) jobs.push({ t: 'mill', pi, n: o.addMill });
  /* 俺も思った☆など：引く以外で手札に加えるたび、手札からドロップ */
  if (!drawn && o.addDrop) jobs.push({ t: 'addDrop', pi, n: o.addDrop });
  return (async () => {
    for (const j of jobs) await later(j);
  })();
}
function handLocked(p) {
  if (p === cp() && G.cur && G.cur.selfNoHand === G.phase) {
    log(`${p.name}：このフェイズ中はカードを手札に加えられません`);
    return true;
  }
  if (p === cp() && G.cur.opp && G.cur.opp.noSkillHand) {
    log(`${p.name}：相手のスキルで、スキルによってカードを手札に加えられません`);
    return true;
  }
  return false;
}
/* スキルでカードを引く（「カードを引く」扱い） */
function skillDraw(p, n) {
  if (handLocked(p)) return 0;
  return draw(p, n);
}
/* 引く以外の方法で手札に加える（物理攻撃・回収など） */
async function toHand(p, list) {
  if (!list.length) return [];
  if (handLocked(p)) return [];
  moveTo(list, p.hand);
  await onHandAdd(p, false);
  return list;
}
/* 見た（公開した）カードの残りをデッキに戻す。canTop なら上か下かを選べ、上に置く時は順番も選べる */
async function restToDeck(ctx, canTop) {
  const P0 = ctx.p,
    rest = [...new Set([...(ctx.lookRest || []), ...(ctx.revealed || [])])].filter(i => P0.deck.includes(i));
  ctx.lookRest = [];
  ctx.revealed = [];
  if (!rest.length) return;
  const up =
    canTop &&
    (await ask2(
      ctx.pi,
      `残りの${rest.length}枚をデッキの上と下のどちらに置きますか？`,
      '上に置く',
      '下に置く',
      false,
    ));
  for (const i of rest) P0.deck.splice(P0.deck.indexOf(i), 1);
  /* 人が操作する時は、タップした順に 1,2,3…（1が置いたカードの中で一番上） */
  let order = rest;
  if (rest.length > 1 && !P0.cpu) {
    const r = await pick(
      ctx.pi,
      up ? `デッキの上に置く順番をタップ（1が一番上）` : `デッキの下に置く順番をタップ（1が一番上）`,
      rest.map(i => ({ val: i, html: pkHTML(i), score: cval(i.c, ctx.p) })),
      rest.length,
      rest.length,
      { mode: 'best', order: true },
    );
    if (r.length === rest.length) order = r;
  }
  /* デッキは配列の最後が一番上、最初が一番下。order[0] が置いたカードの中で一番上（下に置く時は order の最後が一番下） */
  if (up) for (const i of order.slice().reverse()) P0.deck.push(i);
  else for (const i of order) P0.deck.unshift(i);
  log(`${P0.name}：残りの${rest.length}枚をデッキの${up ? '上' : '下'}に置く`);
}
/* カードの一覧をプレイヤー who に見せて、ボタンで閉じるまで待つ */
async function viewCards(who, title, list, btn = 'OK') {
  if (onlineRemote(who)) return Online.remoteView(title, list, btn);
  FLIPNEXT = flipFor(who);
  openDlg(
    `<h3>${esc(title)}</h3><div class="pick">${list.map(i => `<div class="pkrow">${pkHTML(i)}</div>`).join('')}</div><button value="x" class="pri">${btn}</button>`,
  );
  await new Promise(r => dlg.addEventListener('close', r, { once: true }));
}
/* 公開されたカードを、人が操作するプレイヤーに見せる（CPUが公開した時も見せる） */
async function showCards(ctx, title, list) {
  if (!list.length || window.selfTestBusy || !G.p.some(q => !q.cpu)) return;
  /* オンライン対戦：公開されたカードは2人とも見る */
  if (G.online) return void (await Promise.all([viewCards(0, title, list), viewCards(1, title, list)]));
  await viewCards(ctx.p.cpu ? G.p.findIndex(q => !q.cpu) : ctx.pi, title, list);
}
async function lookTop(ctx, n, f, k, upto) {
  const P0 = ctx.p;
  const look = P0.deck.slice(-n).reverse();
  if (!look.length) return;
  const ok = look.filter(i => fMatch(i.c, f));
  let got;
  if (k >= 99) got = ok;
  else {
    if (!P0.cpu) await viewCards(ctx.pi, `デッキの上から${look.length}枚`, look, '次へ');
    got = await pickCards(
      ctx,
      ctx.pi,
      '手札に加えるカード',
      ok,
      upto ? 0 : Math.min(k, ok.length),
      k,
      'best',
    );
  }
  if (handLocked(P0)) got = [];
  else await toHand(P0, got);
  ctx.added = got.length;
  ctx.last = look;
  /* 残りのカードはデッキの上に置いたまま。あとの文（「加えなかったカードを…」）で動かす */
  ctx.lookRest = look.filter(i => !got.includes(i) && P0.deck.includes(i));
  log(
    `${P0.name}：デッキの上${look.length}枚を見て、${got.length ? got.map(i => cn(i.c)).join('、') + 'を手札に' : '手札に加えず'}`,
  );
}
/* ========== 次の相手のターン中の効果（NEXT_TURN_RULES） ==========
 * 相手の pend（次のターンに効く制限）に書き込む。[正規表現, (ctx, pend, m, part) => …] の表で、
 * 処理が false を返したら次のルールを試す。どれにも合わなければ manualNote */
function nextTurn(ctx, t) {
  const pend = G.p[ctx.pi ^ 1].pend;
  for (const part of t.split(/(?<=[しえず])、(?=相手)/))
    if (!applyRule(NEXT_TURN_RULES, part, ctx, pend)) manualNote(ctx, '次の相手のターン中、' + part);
}
/* [=レシーブ]や[=トス] のようなフェイズの並びを、フェイズのキーの配列にする */
const phasesIn = s => [...s.matchAll(/\[=(\S+?)\]/g)].map(x => PHK[x[1]]).filter(Boolean);
const NEXT_TURN_RULES = [
  /* 相手のトスキャラが登場するたび、そのキャラのトスポイントに-2する／アタックポイントを0にする */
  [
    rx`相手(?:の|が)(.*?)(?:キャラ)?(?:が登場する|を登場させる)たび、そのキャラの(${RX_P})ポイント(?:に-(\d+)|を(\d+)にする)`,
    (ctx, pend, m, part) => {
      /* 「相手のトスキャラが」は (.*?)(キャラ)? で「トス」だけが残るので、末尾の役割名も見る */
      const r = (m[1].match(rx`(${RX_P})(?:キャラ)?$`) || [])[1];
      /* 「元々のレシーブポイントが5以上の相手の…」：元々の値の条件（かつての"小さな巨人"に など） */
      const bm = String(part || '').match(rx`元々の(${RX_P})ポイントが(\d+)(以上|以下)の相手`);
      /* 「…に-2し、自分のアタックキャラが「中島 猛」の場合、さらに…に-1する」：いま条件を満たしていれば足す */
      let extra = 0;
      const em = String(part || '').match(
        rx`、自分の(${RX_P})キャラが「(.+?)」の場合、さらに(?:(?:${RX_P})ポイントに)?-(\d+)`,
      );
      if (em && m[3]) {
        const t = topOf(ctx.p.court[ROLEK[em[1]] === 'block' ? 'center' : ROLEK[em[1]]] || []);
        if (t && sameName(t.c.name, em[2])) extra = +em[3];
      }
      pend.deb.push({
        base: bm ? { k: PK[bm[1]], n: +bm[2], ge: bm[3] === '以上' } : null,
        role: /センターブロッカー/.test(m[1]) ? 'center' : r ? ROLEK[r] : 'any',
        f: m[1].replace(rxg`(${RX_P})(?:キャラ)?$|(${RX_P})キャラ|センターブロッカー|手札から`, ' '),
        hand: /手札から/.test(m[1]),
        k: PK[m[2]],
        n: m[3] ? -m[3] - extra : null,
        set: m[4] ? +m[4] : null,
        src: ctx.self ? ctx.self.c.name : '',
        txt: m[1].replace(/^\s+|\s+$/g, ''),
      });
      log(
        `次の相手のターン：${bm ? `元々の${bm[1]}が${bm[2]}${bm[3]}の` : ''}相手の${m[1]}キャラが登場するたび、${m[2]}${m[3] ? '－' + (+m[3] + extra) : 'を' + m[4] + 'に'}`.replace(
          'キャラキャラ',
          'キャラ',
        ),
      );
    },
  ],
  [
    /ブロックキャラを(\d+)(?:人|枚)までしか登場させられ(?:ない|ず)/,
    (ctx, pend, m) => {
      pend.blockMax = Math.min(pend.blockMax ?? 3, +m[1]);
      log(`次の相手のターン：ブロックは${m[1]}人まで`);
    },
  ],
  [
    rx`相手は(手札から)?(.*?)(${RX_P})キャラを登場させられ(?:ない|ず)`,
    (ctx, pend, m) => {
      pend.ban.push({ role: ROLEK[m[3]], f: m[2] });
      log(`次の相手のターン：${m[2]}${m[3]}キャラは登場不可`);
    },
  ],
  [
    /((?:\[=\S+?\](?:や)?)+)でプレイできるイベントカードをプレイできない/,
    (ctx, pend, m) => {
      const phs = phasesIn(m[1]);
      pend.evBan.push(...phs);
      log(`次の相手のターン：${phs.map(x => PH[x]).join('・')}のイベント使用不可`);
    },
  ],
  /* 〜のスキルを無効にする（1つの文に複数書かれていてもまとめて読む。何も読めなければ次のルールへ） */
  [
    /無効/,
    (ctx, pend, m, part) => {
      const got = [];
      let k;
      if ((k = part.match(/((?:\[=\S+?\](?:や)?)+)でプレイできるイベントカードのスキルを無効/))) {
        const phs = phasesIn(k[1]);
        (pend.evNull = pend.evNull || []).push(...phs);
        got.push(phs.map(x => PH[x]).join('・') + 'のイベントのスキル');
      }
      if (/ドシャット\(N\)/.test(part)) {
        pend.noDoshat = true;
        got.push('ドシャット');
      }
      if (/ワンタッチ\(N\)/.test(part)) {
        pend.noOnetouch = true;
        got.push('ワンタッチ');
      }
      for (const x of part.matchAll(rxg`\[=(${RX_PH})フェイズ\]\[=手札\]で使えるスキル`)) {
        (pend.nullHand = pend.nullHand || []).push(PHK[x[1]]);
        got.push(x[1] + 'フェイズに手札から使うスキル');
      }
      /* 相手のレシーブキャラとトスキャラのスキルを無効にする */
      const who = `(?:${RX_P})キャラ|センターブロッカー|サイドブロッカー`;
      const rm = part.match(rx`相手の((?:${who}|キャラ)(?:と(?:${who}))*)のスキルを無効`);
      if (rm) {
        for (const x of rm[1].split('と')) {
          const r =
            x === 'センターブロッカー'
              ? 'center'
              : x === 'サイドブロッカー'
                ? 'side'
                : x === 'キャラ'
                  ? 'any'
                  : ROLEK[x.replace('キャラ', '')];
          (pend.nullRoles = pend.nullRoles || []).push(r);
        }
        got.push(rm[1] + 'のスキル');
      }
      if (!got.length) return false;
      log(`次の相手のターン：相手の${got.join('、')}を無効`);
    },
  ],
  [
    /センターブロッカーのブロックポイントは無いものとして扱う/,
    (ctx, pend) => {
      pend.centerZero = true;
      log('次の相手のターン：センターのブロック無効');
    },
  ],
  [
    /ブロックのディフェンスポイントが(\d+)以下の場合、相手はブロックに失敗/,
    (ctx, pend, m) => {
      pend.blockFail = +m[1];
    },
  ],
  [
    /相手はスキルでカードを手札に加えられない/,
    (ctx, pend) => {
      pend.noSkillHand = true;
      log('次の相手のターン：相手はスキルでカードを手札に加えられない');
    },
  ],
  [
    /相手がカードを引く以外の方法でカードを手札に加えるたび、相手は手札からカード(\d+)枚をドロップ/,
    (ctx, pend, m) => {
      pend.addDrop = (pend.addDrop || 0) + +m[1];
      log(`次の相手のターン：相手が引く以外で手札に加えるたび、手札を${pend.addDrop}枚ドロップ`);
    },
  ],
  /* 相手がロストした時、自分は手札が7枚になるようにカードを引く（HV-P01-090 など。処理は lost() で行う） */
  [
    /相手がロストした時、自分は手札が(\d+)枚になるようにカードを引/,
    (ctx, pend, m) => {
      pend.lostDraw = Math.max(pend.lostDraw || 0, +m[1]);
      log(`次の相手のターン：相手がロストした時、${ctx.p.name}は手札が${m[1]}枚になるように引く`);
    },
  ],
  /* 相手がカードを引く以外の方法で手札に加えるたび、自分はカード1枚を引く（天童 覚）／相手のデッキの上から3枚をドロップ（二口 堅治） */
  [
    /相手がカードを引く以外の方法でカードを手札に加えるたび、自分はカード(\d+)枚を引/,
    (ctx, pend, m) => {
      pend.addGive = (pend.addGive || 0) + +m[1];
      log(`次の相手のターン：相手が引く以外で手札に加えるたび、${ctx.p.name}は${m[1]}枚引く`);
    },
  ],
  [
    /相手がカードを引く以外の方法でカードを手札に加えるたび、相手のデッキの上からカード(\d+)枚をドロップ/,
    (ctx, pend, m) => {
      pend.addMill = (pend.addMill || 0) + +m[1];
      log(`次の相手のターン：相手が引く以外で手札に加えるたび、デッキの上から${m[1]}枚ドロップ`);
    },
  ],
  /* 相手がカードを手札に加えるたび（引いた時も）、自分はカード1枚を引く（山口 忠） */
  [
    /相手がカードを手札に加えるたび、自分はカード(\d+)枚を引/,
    (ctx, pend, m) => {
      pend.anyGive = (pend.anyGive || 0) + +m[1];
      log(`次の相手のターン：相手が手札に加えるたび、${ctx.p.name}は${m[1]}枚引く`);
    },
  ],
  /* 相手がロストした時、自分の手札から烏野のキャラカード1枚までをコートのエリア1つのガッツにする（谷地 仁花） */
  [
    /相手がロストした時、自分の手札から(.*?)(\d+)枚(?:まで)?をコートのエリア1つのガッツにする/,
    (ctx, pend, m) => {
      pend.lostGuts = { f: m[1].replace(/カード$/, ''), n: +m[2] };
      log(`次の相手のターン：相手がロストした時、手札から${m[1]}${m[2]}枚までをガッツにできる`);
    },
  ],
  /* 相手がロストした時、自分のドロップエリアから「影山 飛雄」1枚までをトスエリアのガッツにし、
     自分のドロップエリアから「日向 翔陽」1枚までを手札に加える（…これでスタートラインだ…!! HV-P04-082。処理は lost() で） */
  [
    /^相手がロストした時、(.+)$/,
    (ctx, pend, m) => {
      const acts = [];
      for (const part of m[1].split(/(?<=し)、/)) {
        const g = part.match(rx`ドロップエリアから(.+?)(\d+)枚(まで)?を(${RX_P})エリアのガッツに`);
        const h = part.match(/ドロップエリアから(.+?)(\d+)枚(まで)?を手札に加え/);
        if (g) acts.push({ f: g[1], n: +g[2], area: AREAK[g[4]] });
        else if (h) acts.push({ f: h[1], n: +h[2], hand: true });
        else return false;
      }
      (pend.lostSalv = pend.lostSalv || []).push(...acts);
      log(`次の相手のターン：相手がロストした時、${m[1]}`);
    },
  ],
  /* 元々のブロックポイントが3以上の相手のブロックキャラが登場するたび、自分はカード1枚を引く（川渡 瞬己） */
  [
    rx`^(.*?)相手の(${RX_P})キャラが登場するたび、自分はカード(\d+)枚を引`,
    (ctx, pend, m) => {
      (pend.appearGive = pend.appearGive || []).push({ role: ROLEK[m[2]], f: m[1], n: +m[3] });
      log(`次の相手のターン：${m[1]}相手の${m[2]}キャラが登場するたび、${ctx.p.name}は${m[3]}枚引く`);
    },
  ],
  /* 相手のサイドブロッカーが登場した時、一度だけそのキャラをドロップする */
  [
    /相手のサイドブロッカーが登場した時、一度だけそのキャラをドロップ/,
    (ctx, pend) => {
      pend.dropSideOnce = true;
      log('次の相手のターン：相手のサイドブロッカーが登場した時、一度だけそれをドロップ');
    },
  ],
  [
    /ドローフェイズにカードを手札に加えられない/,
    (ctx, pend) => {
      pend.noDrawHand = true;
    },
  ],
  [
    /自分のオフェンスポイントは-されない/,
    () => {
      G.cur.offLock = true;
      log('次の相手のターン：自分のオフェンスポイントは－されない');
    },
  ],
];
/* キャラが登場した時の「登場するたび」の効果。スキルの途中で登場したら、そのスキルが終わってから */
function applyAppearMods(pi, i, area) {
  if (G.turn !== pi) return;
  if (SK_DEPTH) later({ t: 'appear', pi, u: i.u, area });
  else appearMods(pi, i, area);
}
function appearMods(pi, i, area) {
  const p = G.p[pi];
  for (const g of G.cur.opp.appearGive || [])
    if ((g.role === area || (g.role === 'block' && area === 'sides')) && fMatch(i.c, g.f)) {
      const W = G.p[pi ^ 1],
        k = draw(W, g.n);
      log(`${W.name}：相手の${cn(i.c)}が登場したので、カード${k}枚を引く`);
    }
  /* 先に自分の効果（＋と「パラメータは－されない」）、そのあと相手の効果（－） */
  for (const b of G.cur.buff || []) {
    if (fMatch(i.c, b.f)) {
      const k = b.k === 'any' ? PHP[area === 'block' ? 'block' : area] || 'at' : b.k;
      if (pv(i, k) != null) {
        addP(i, k, b.n, b.src);
        log(`${cn(i.c)}：${PN[k]}＋${b.n}`);
      }
      if (b.nm) i.noMinus = true;
    }
  }
  for (const d of G.cur.opp.deb || []) {
    const roleOk =
      d.role === 'any' || d.role === area || (d.role === 'center' && topOf(p.court.center) === i);
    const baseOk =
      !d.base ||
      (i.c[d.base.k] != null && (d.base.ge ? i.c[d.base.k] >= d.base.n : i.c[d.base.k] <= d.base.n));
    if (roleOk && baseOk && fMatch(i.c, d.f) && (!d.hand || !i.bySkill)) {
      const lower = d.set != null ? d.set < (pv(i, d.k) ?? 0) : d.n < 0;
      if (lower && i.noMinus) {
        log(
          `${cn(i.c)}：パラメータは－されないので、相手のスキル（${PN[d.k]}${d.set != null ? 'を' + d.set + 'に' : d.n}）は効かない`,
        );
        continue;
      }
      const dsrc = (d.src ? shortName(d.src) : '相手のスキル') + '（相手）';
      if (d.set != null) setP(i, d.k, d.set, dsrc);
      else addP(i, d.k, d.n, dsrc);
      log(`${cn(i.c)}：相手のスキルで${PN[d.k]}${d.set != null ? 'が' + d.set + 'に' : d.n}`);
    }
  }
}
/* 同時多発位置差攻撃〈所属〉N（総合ルール ver1.06 9-10）
   解決の条件：自分のコートのキャラ（各エリアの一番上）すべてが〈所属〉を持っている
   自分のコートから、このスキルを持つカードとカード名が異なる〈所属〉のガッツをN枚まで払える（0枚でもよい）
   払った場合、自分のアタックキャラ1人のアタックポイントに＋X（X＝払ったカードのカード名の種類数） */
const hasAff = (c, aff) => affsOf(c).some(a => a === aff || a.startsWith(aff));
async function simulAttack(ctx, aff, n) {
  const P0 = ctx.p,
    nm = `同時多発位置差攻撃〈${aff}〉${n}`;
  const tops = courtTops(P0);
  if (!tops.length || !tops.every(x => hasAff(x.i.c, aff))) {
    log(`${nm}：コートのキャラすべてが${aff}ではないため、効果はありません`);
    return;
  }
  const selfName = ctx.self ? ctx.self.c.name : '';
  const list = gutsOf(P0, ALLA).filter(g => hasAff(g.i.c, aff) && g.i.c.name !== selfName);
  if (!list.length) {
    log(`${nm}：払える${aff}のガッツがありません`);
    return;
  }
  const got = await pick(
    ctx.pi,
    `${nm}：払う${aff}のガッツを${n}枚まで（カード名の種類数だけアタック＋）`,
    gutsItems(list).map(x => ({ ...x, score: -x.score })),
    0,
    n,
    { uniq: true },
  );
  if (!got.length) {
    log(`${P0.name}：${nm}でガッツを払わない`);
    return;
  }
  moveTo(got, P0.drop);
  ctx.paid.push(...got);
  const X = new Set(got.map(i => i.c.name)).size,
    a = topOf(P0.court.attack);
  if (!a) {
    log(`${P0.name}：${nm}で${got.length}ガッツ払ったが、アタックキャラがいません`);
    return;
  }
  addP(a, 'at', X);
  ctx.tgt = a;
  log(
    `${P0.name}：${nm}！${got.map(i => cn(i.c)).join('、')}を払い、${cn(a.c)}のアタック＋${X}（→${pv(a, 'at')}）`,
  );
}
