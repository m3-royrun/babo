/* バボカ!!BREAK 対戦シミュレーター — 10-skill-run.js
 * スキルの実行：文の分け方・条件（〜の場合 → ATOM_RULES）・コスト（〜すれば使える → COST_RULES）
 * 新しい書き方の条件やコストに対応するときは、それぞれのルール表に1行足します
 * ほかのファイルとは、トップレベルの変数・関数で共有しています（index.html に書いた順で読み込みます） */

/* 条件に当てはまったキャラを、あとの文の「そのキャラ」にする（まだ決まっていなければ） */
function condTgt(ctx, x) {
  if (x && !ctx.tgt) ctx.tgt = x.i;
  return !!x;
}
/* ---------- 実行 ---------- */
/* いま処理しているスキルの深さと名前（オフェンスポイントの内訳に「〇〇スキル＋1」と出すのに使う） */
let SK_DEPTH = 0;
const SK_SRC = [];
const curSrc = () => SK_SRC[SK_SRC.length - 1] || '';
/* カード名を短く（「及川 徹」→「及川」。「宮 侑」のように名字が1文字なら「宮侑」） */
const shortName = n => {
  const a = String(n || '').split(/[\s　]+/);
  return a[0].length >= 2 || a.length < 2 ? a[0] : a.join('');
};
const srcOf = (self, sk) =>
  !self ? '' : self.c.type === 'event' || (sk && sk.kind === 'event') ? self.c.name : shortName(self.c.name) + 'スキル';
async function runSkill(pi, sk, self, extra = {}) {
  SK_DEPTH++;
  SK_SRC.push(srcOf(self, sk));
  const self0 = CUR_SELF;
  CUR_SELF = self;
  let ctx;
  try {
    ctx = await runSkill0(pi, sk, self, extra);
  } finally {
    SK_DEPTH--;
    SK_SRC.pop();
    CUR_SELF = self0;
  }
  /* スキルの途中で起きた「〜するたび」などは、スキルを最後まで処理してから（割り込み禁止） */
  if (!SK_DEPTH) await flushLater();
  return ctx;
}
async function runSkill0(pi, sk, self, extra = {}) {
  const p = G.p[pi];
  const ctx = {
    pi,
    p,
    op: G.p[pi ^ 1],
    self,
    sk,
    paid: [],
    last: [],
    revealed: [],
    tgt: null,
    live: true, // 本当にスキルを使っている（条件の理由をログに出す）
    stop: false,
    after: null,
    added: 0,
    count: 0,
    ...extra,
  };
  /* 「このキャラのスキルでトスポイントはN以上にならない」：このターンの上限（N−1）を先に決めておく */
  const cap = normT(sk.body).match(/このキャラのスキルでトスポイントは(\d+)以上にならない/);
  if (cap && self) self.tsCap = +cap[1] - 1;
  let body = normT(sk.body)
    .replace(/（[^）]*）/g, '')
    .replace(/\n/g, '');
  const k = body.indexOf('▶');
  if (k < 0) await runSentences(ctx, body);
  else {
    const head = body.slice(0, k),
      opts = body
        .slice(k + 1)
        .split('▶')
        .map(s => s.trim())
        .filter(Boolean);
    const hs = head
        .split('。')
        .map(s => s.trim())
        .filter(Boolean),
      last = hs.pop() || '';
    for (const s of hs) {
      if (ctx.stop) break;
      await runSentence(ctx, s);
    }
    if (!ctx.stop) {
      const one = /1つを選/.test(last);
      let left = last
        .replace(/、?以下から1つを選(?:んで使える|ぶ)|、?以下の\d+つを使える|以下の\d+つを使える/, '')
        .replace(/、$/, '');
      if (/(払え|すれ|置け|ドロップし|投げれ)ば$/.test(left)) await gate(ctx, left + '使える');
      else if (/場合$/.test(left)) await gate(ctx, left + 'に使える');
      else if (left) await runSentence(ctx, left);
      if (!ctx.stop) {
        const list = one
          ? await pick(
              pi,
              'どれを使う？',
              opts.map((o, n) => ({ val: o, label: o, score: optGain(p, o) * 10 - n })),
              1,
              1,
            )
          : opts;
        for (const o of list) {
          ctx.stop = false;
          await runSentences(ctx, o);
        }
      }
    }
  }
  /* 見たカードの残りが手つかずなら、デッキの下へ */
  if ((ctx.lookRest || []).length) await restToDeck(ctx, false);
  if (ctx.manual && !p.cpu) toast('テキストの一部は「手動調整」で処理してください');
  LOG_WHY = ''; // 使われなかった理由は残さない
  return ctx;
}
async function runSentences(ctx, t) {
  for (const s of t
    .split('。')
    .map(x => x.trim())
    .filter(Boolean)) {
    if (ctx.stop) return;
    await runSentence(ctx, s);
  }
}
async function runSentence(ctx, s) {
  LOG_WHY = '';
  s = s.replace(/^さらに、/, '');
  /* 「1枚までを手札に加える。加えた場合、加えなかったカードの中のボール拾い…」（HV-P03-079）：
     「まで」は0枚でも選べる（総合ルール 1-4-4-2）ので、1枚目を加えなくても続けて選べる（管理者の判断） */
  s = s.replace(/^加えた場合、(?=加えなかったカードの中の)/, '');
  if (/使える$/.test(s)) return gate(ctx, s);
  /* 「カード1枚を引くか、〜の場合、…を手札に加える」：条件を満たしていれば、どちらかを選ぶ */
  const or = s.match(/^([^、。]+?(?:引く|加える|する))か、(.+?)の?場合、(.+)$/);
  if (or) {
    const canB = await evalCond(ctx, or[2]);
    const useB = canB && (await ask2(ctx.pi, 'どちらを使いますか？', or[3], or[1], true));
    log(`${ctx.p.name}：${useB ? or[3] : or[1]}を選ぶ`);
    return runEffects(ctx, useB ? or[3] : or[1]);
  }
  const nt = s.indexOf('次の相手のターン中、');
  if (nt >= 0) s = s.slice(0, nt) + s.slice(nt).replace(/場合、/g, '場合\u0001');
  const parts = s.split('場合、'),
    segs = [];
  let cond = null;
  for (let n = 0; n < parts.length; n++) {
    let x = parts[n];
    if (n < parts.length - 1) {
      const m = x.match(/^([\s\S]*(?:[きしえせ]|(?<!お)り))、([\s\S]+)$/);
      let e = '',
        c = x;
      if (m) {
        e = m[1];
        c = m[2];
      }
      segs.push({ cond, eff: e });
      cond = c;
    } else segs.push({ cond, eff: x });
  }
  let ok = true;
  for (const g of segs) {
    if (g.cond != null) {
      const r = await evalCond(ctx, g.cond);
      ok = ok && r;
      /* 種類が足りず効果がない時は、ログに理由を出す（だまって何も起きないと、処理もれに見えるため） */
      const lack = !r && ctx.live && dropKindsLack(ctx, g.cond);
      if (lack) log(`${ctx.self ? cn(ctx.self.c) : ctx.p.name}：${lack}のため、効果なし`);
    }
    if (ok && g.eff) await runEffects(ctx, g.eff.replace(/\u0001/g, '、'));
    if (ctx.stop) return;
  }
}
/* 「ドロップエリアにあるカード名の異なる〇〇のキャラカードが合計N種類以上」が足りない時の説明（宮 治 HV-PR-048 など）。足りていれば '' */
function dropKindsLack(ctx, s) {
  const m = String(s || '').match(/自分のドロップエリアにあるカード名の異なる([^。]*?)キャラカードが合計(\d+)種類以上/);
  if (!m) return '';
  const n = new Set(ctx.p.drop.filter(i => i.c.type === 'char' && fMatch(i.c, m[1])).map(i => nameKey(i.c.name))).size;
  return n < +m[2] ? `ドロップエリアの${m[1].replace(/の$/, '')}のキャラはいま${n}種類（${m[2]}種類以上で追加の効果）` : '';
}
/* 条件の文を「Aか、B」（どれか）と「AでB」（全部）に分ける：[[A1, A2], [B1], …]（CPUの evCondOk でも使う） */
const condGroups = cond =>
  cond.split(/か、/).map(o =>
    o
      .split(/で、|(?<=」)で|(?<=中)で(?=、|自分)|(?<=おり)、/)
      .map(x => x.replace(/^、/, '').trim())
      .filter(Boolean),
  );
/* 条件 */
async function evalCond(ctx, cond) {
  cond = cond
    .replace(/\u0001/g, '、')
    .replace(/の$/, '')
    .replace(/^その後、/, '')
    .trim();
  let any = false,
    unk = null;
  for (const o of condGroups(cond)) {
    let all = true;
    for (const a of o) {
      const r = atom(ctx, a);
      if (r === null) {
        unk = a;
        all = false;
        break;
      }
      if (!r) {
        all = false;
        break;
      }
    }
    if (all) {
      any = true;
      break;
    }
  }
  if (any) return true;
  if (unk === null) return false;
  return ask2(ctx.pi, `条件「${unk}」を満たしていますか？`, '満たしている', '満たしていない', false);
}
/* 条件の1つ（「自分の手札が3枚以下」など）を判定する。true/false、読めない文は null（→ プレイヤーに聞く） */
function atom(ctx, a) {
  a = a.replace(/の$/, '');
  /* 「…が2枚以上か3枚以上」のように数だけ書かれたときは、直前の条件の数を入れ替えて読む */
  if (/^(\d+)(枚|人|種類)/.test(a) && ctx.prevAtom)
    a = ctx.prevAtom.replace(/(\d+)(枚|人|種類)(以上|以下)?(いる)?$/, a);
  if (/\d+(枚|人|種類)(以上|以下)?(いる)?$/.test(a)) ctx.prevAtom = a;
  return ruleValue(ATOM_RULES, a, ctx);
}
/* 受けているボールが「相手のサーブの／アタックの／サーブかアタックの」に当てはまるか（G.inc.src。前の版の盤面で src がなければ当てはまるとみなす）。
   サーブを受けるのは、相手がサーブを打った返しのターンだけ（そのあとのラリーはサーブではない） */
function incFrom(k) {
  const src = G.inc && G.inc.src;
  if (!src || !k || k === 'サーブかアタックの') return true;
  return k === 'サーブの' ? src === 'serve' : src !== 'serve';
}
/* 条件のルール表：[正規表現, (ctx, m, a) => true/false] */
const ATOM_RULES = [
  /* ---- 相手の攻撃・コートのキャラ ---- */
  [
    /^相手の(サーブの|アタックの|サーブかアタックの)?オフェンスポイントが(\d+)(以下|以上)$/,
    (ctx, m) => {
      const off = G.inc ? G.inc.off : 0,
        ok = incFrom(m[1]) && cmp(off, +m[2], m[3]);
      if (ok && ctx.live) LOG_WHY = `相手の${m[1] === 'サーブの' ? 'サーブ' : 'オフェンス'}が${off}点のため`;
      return ok;
    },
  ],
  /* 自分のトスキャラかアタックキャラが烏野 */
  [
    rx`^(?:自分の)?((?:(?:${RX_P})キャラか)+(?:${RX_P})キャラ)が(.+)$`,
    (ctx, m) => {
      const roles = [...m[1].matchAll(rxg`(${RX_P})`)].map(x => ROLEK[x[1]]);
      return condTgt(
        ctx,
        courtTops(ctx.p).find(x => roles.includes(x.role) && fMatch(x.i.c, m[2])),
      );
    },
  ],
  /* 自分のトスキャラが「影山 飛雄」（あとの「そのキャラ」はこのキャラ） */
  [
    rx`^(?:自分の)?(${RX_P})キャラが(.+)$`,
    (ctx, m) =>
      condTgt(
        ctx,
        courtTops(ctx.p).find(x => x.role === ROLEK[m[1]] && fMatch(x.i.c, m[2])),
      ),
  ],
  [
    /^自分のセンターブロッカーが(.+)$/,
    (ctx, m) => {
      const i = topOf(ctx.p.court.center);
      return !!i && fMatch(i.c, m[1]);
    },
  ],
  [
    /^自分のキャラすべてが(.+?)(?:かすべてが(.+))?$/,
    (ctx, m) => {
      const t = courtTops(ctx.p);
      if (!t.length) return false;
      return [m[1], m[2]].filter(Boolean).some(f => t.every(x => fMatch(x.i.c, f)));
    },
  ],

  /* ---- 手札・イベントエリア・セットカード ---- */
  [
    /^(?:(自分|相手)の)?手札が(\d+)枚(以下|以上)?$/,
    (ctx, m) => cmp((m[1] === '相手' ? ctx.op : ctx.p).hand.length, +m[2], m[3]),
  ],
  [/^そのエリアにあるカードが(\d+)枚(以下|以上)?$/, (ctx, m) => cmp((ctx.zone || []).length, +m[1], m[2])],
  [
    /^自分のキャラすべてとドロップエリアにあるカードすべてが(.+)$/,
    (ctx, m) => {
      const t = courtTops(ctx.p);
      return t.length > 0 && t.every(x => fMatch(x.i.c, m[1])) && ctx.p.drop.every(i => fMatch(i.c, m[1]));
    },
  ],
  [
    /^(自分|相手)のイベントエリアにある(.*?)が(?:合計)?(\d+)枚(以上|以下)$/,
    (ctx, m) => {
      const z = (m[1] === '自分' ? ctx.p : ctx.op).ev,
        f = m[2],
        phs = phasesIn(f);
      const n = z.filter(
        i =>
          (!phs.length || evPh(i.c).some(x => phs.includes(x))) &&
          fMatch(i.c, f.replace(/\[=\S+?\]|でプレイできる|や/g, ' ')),
      ).length;
      return cmp(n, +m[3], m[4]);
    },
  ],
  [/^お互いのセットカードが合計(\d+)枚以下$/, (ctx, m) => ctx.p.set.length + ctx.op.set.length <= +m[1]],
  [/^自分のセットカードが相手のセットカードより少ない$/, ctx => ctx.p.set.length < ctx.op.set.length],

  /* ---- フェイズ ---- */
  [rx`^(${RX_PH})フェイズ中$`, (ctx, m) => G.phase === PHK[m[1]]],
  [rx`^自分の(${RX_PH})フェイズ中$`, (ctx, m) => G.turn === ctx.pi && G.phase === PHK[m[1]]],

  /* ---- 払ったカード・見たカード ---- */
  [/^(?:払った|ドロップした)カード(すべて)?が(\d+)枚$/, (ctx, m) => ctx.paid.length === +m[2]],
  [
    /^それらのカード名が異なる$/,
    ctx => {
      const L = ctx.paid.length ? ctx.paid : ctx.last;
      return L.length > 0 && new Set(L.map(i => nameKey(i.c.name))).size === L.length;
    },
  ],
  [
    /^払った(?:カード|ガッツ)(すべて)?が(.+?)(?:で、それらのカード名が異なる)?$/,
    (ctx, m, a) => {
      if (!ctx.paid.length) return false;
      let ok = ctx.paid.every(i => fMatch(i.c, m[2]));
      if (/異なる/.test(a)) ok = ok && new Set(ctx.paid.map(i => i.c.name)).size === ctx.paid.length;
      return ok;
    },
  ],
  [
    /^(?:その|それらの)カード(すべて)?が(.+)$/,
    (ctx, m) => ctx.last.length > 0 && ctx.last.every(i => fMatch(i.c, m[2])),
  ],
  [
    /^公開したカードが(.+)$/,
    (ctx, m) => {
      const L = ctx.revealed.length ? ctx.revealed : ctx.last;
      return L.length > 0 && L.every(i => fMatch(i.c, m[1]));
    },
  ],

  /* ---- そのキャラ・このキャラ ---- */
  [/^(?:このターン中、)?そのキャラがスキルで登場していた$/, ctx => !!(ctx.tgt && ctx.tgt.bySkill)],
  [/^そのキャラが(.+)$/, (ctx, m) => !!ctx.tgt && fMatch(ctx.tgt.c, m[1])],
  [
    rx`^そのキャラの(${RX_P})ポイントが(\d+)(以下|以上)?$`,
    (ctx, m) => !!ctx.tgt && cmp(pv(ctx.tgt, PK[m[1]]), +m[2], m[3]),
  ],
  [
    rx`^このキャラの(${RX_P})ポイントが(\d+)(以下|以上)?$`,
    (ctx, m) => !!ctx.self && cmp(pv(ctx.self, PK[m[1]]), +m[2], m[3]),
  ],
  [
    rx`^このキャラが(${RX_P})キャラ$`,
    (ctx, m) => !!ctx.self && courtTops(ctx.p).some(x => x.i === ctx.self && x.role === ROLEK[m[1]]),
  ],
  [/^このキャラがサイドブロッカー$/, ctx => ctx.p.court.sides.includes(ctx.self)],
  [
    /^このキャラが(手札から)?(.*?)の上に登場(?:していた|しており)$/,
    (ctx, m) => {
      if (m[1] && !ctx.fromHand) return false;
      for (const s of ALLA.map(x => ctx.p.court[x])) {
        const k = s.indexOf(ctx.self);
        if (k > 0) return fMatch(s[k - 1].c, m[2].replace(/キャラの?/g, ' '));
      }
      return false;
    },
  ],
  [/^このキャラが手札から(?:サイドブロッカーとして)?登場(?:しており|していた)$/, ctx => !!ctx.fromHand],
  [
    /^このキャラが.+?のスキルで登場していた$|^このキャラがスキルで登場しており$/,
    ctx => !!(ctx.self && ctx.self.bySkill),
  ],

  /* ---- コート・ドロップエリアの数 ---- */
  /* 自分の音駒のアタックキャラの元々のアタックポイントが3／「自分の」を省いた「アタックキャラの元々のアタックポイントが3」（うちのスパイカーに道を空けろ） */
  [
    rx`^(?:自分の)?(?!相手)(.*?)(${RX_P})キャラの元々の(${RX_P})ポイントが(\d+)(以下|以上)?$`,
    (ctx, m) =>
      courtTops(ctx.p).some(
        x => x.role === ROLEK[m[2]] && fMatch(x.i.c, m[1]) && cmp(x.i.c[PK[m[3]]] ?? -1, +m[4], m[5]),
      ),
  ],
  [
    /^相手のアタックキャラの元々のアタックポイントが(\d+)(以下|以上)?$/,
    (ctx, m) => {
      const i = topOf(ctx.op.court.attack);
      return !!i && cmp(i.c.at, +m[1], m[2]);
    },
  ],
  [/^自分のブロックエリアにサイドブロッカーがいない$/, ctx => !ctx.p.court.sides.length],
  /* 自分のブロックエリアにキャラの「天童 覚」がおり */
  [
    rx`^自分の(${RX_P})エリアに(?:キャラの)?(.+?)(?:のキャラ)?が(?:おり|いる)$`,
    (ctx, m) => courtTops(ctx.p).some(x => x.role === ROLEK[m[1]] && fMatch(x.i.c, m[2])),
  ],
  [
    /^自分のブロックエリアに(.*?)(?:キャラ)?が(\d+)人(以上)?いる$/,
    (ctx, m) => {
      const b = [topOf(ctx.p.court.center), ...ctx.p.court.sides].filter(Boolean);
      return cmp(b.filter(i => fMatch(i.c, m[1])).length, +m[2], m[3]);
    },
  ],
  [
    /^自分のドロップエリアにあるカード名の異なる(.*?)キャラカードが合計(\d+)種類以上$/,
    (ctx, m) =>
      new Set(ctx.p.drop.filter(i => i.c.type === 'char' && fMatch(i.c, m[1])).map(i => nameKey(i.c.name)))
        .size >= +m[2],
  ],
  [
    /^自分の別々の所属のキャラが(\d+)人以上いる$/,
    (ctx, m) => new Set(courtTops(ctx.p).map(x => affsOf(x.i.c)[0])).size >= +m[1],
  ],
  /* 相手のコートに烏野のキャラがいる／自分のコートにキャラの「山口 忠」がいる */
  [
    /^(自分|相手)のコートに(?:キャラの)?(.+?)(?:のキャラ)?がいる$/,
    (ctx, m) => courtTops(m[1] === '自分' ? ctx.p : ctx.op).some(x => fMatch(x.i.c, m[2])),
  ],
  [
    /^自分のコートにそのカードの所属と同じ所属のキャラがいない$/,
    ctx => {
      const r = ctx.revealed[0] || ctx.last[0];
      if (!r) return false;
      const A = affsOf(r.c);
      return !courtTops(ctx.p).some(x => affsOf(x.i.c).some(y => A.includes(y)));
    },
  ],
  [
    /^その中にある(イベントカード|キャラカード)が(\d+)枚(以上)?$/,
    (ctx, m) => {
      const t = m[1] === 'イベントカード' ? 'event' : 'char';
      return cmp(ctx.last.filter(i => i.c.type === t).length, +m[2], m[3]);
    },
  ],
  [
    /^自分のアタックエリアのガッツの数が(奇数|偶数)$/,
    (ctx, m) => {
      const n = Math.max(0, ctx.p.court.attack.length - 1);
      return m[1] === '奇数' ? n % 2 === 1 : n % 2 === 0;
    },
  ],

  /* ---- 前の文の結果 ---- */
  [
    /^(カード\d+枚を)?加えた$/,
    (ctx, m, a) => {
      const n = +((a.match(/(\d+)枚/) || [])[1] || 1);
      return ctx.added >= n;
    },
  ],
  [/^(\d+)枚以上ドロップした$/, (ctx, m) => ctx.count >= +m[1]],
  [/^表$/, ctx => ctx.coin === true],
  [/^裏$/, ctx => ctx.coin === false],
  [/^そうしなかった$/, ctx => !ctx.did],
];
/* コスト（〜すれば使える） */
async function gate(ctx, s) {
  let t = s.replace(/(?:以下の\d+つを)?使える$/, '').replace(/に$/, '');
  let cond = null;
  const k = t.lastIndexOf('場合、');
  if (k >= 0) {
    cond = t.slice(0, k);
    t = t.slice(k + 3);
  } else if (/場合$/.test(t)) {
    cond = t.replace(/の?場合$/, '');
    t = '';
  }
  const pre = cond && cond.match(/^(.+?)し、([\s\S]+)$/),
    preCost = pre && costOf(ctx, pre[1]);
  if (preCost) {
    cond = pre[2];
    if (!preCost.can) {
      ctx.stop = true;
      return;
    }
    if (
      !(await ask2(
        ctx.pi,
        `${ctx.self ? `「${ctx.self.c.name}」：` : ''}${pre[1]}しますか？`,
        'する',
        'しない',
        true,
      ))
    ) {
      ctx.stop = true;
      return;
    }
    await preCost.pay();
  }
  if (cond != null && !(await evalCond(ctx, cond))) {
    ctx.stop = true;
    return;
  }
  t = t.replace(/ば$/, '').trim();
  if (!t) return;
  const costs = t
    .split(/(?<=[しえ])、/)
    .map(x => x.trim())
    .filter(Boolean)
    .map(x => costOf(ctx, x));
  if (costs.some(c => !c)) {
    const ok = await ask2(
      ctx.pi,
      `「${t}」を払ってスキルを使いますか？（自動で払えないので、払うときは手動調整で処理してください）`,
      '使う',
      '使わない',
      false,
    );
    if (!ok) ctx.stop = true;
    return;
  }
  if (costs.some(c => !c.can)) {
    log(`${ctx.p.name}：コストが足りないため「${ctx.self ? cn(ctx.self.c) : ''}」のスキルは使えません`);
    if (!ctx.p.cpu) toast(`「${ctx.self ? ctx.self.c.name : ''}」のスキルはコストが足りず使えません`);
    ctx.stop = true;
    return;
  }
  if (!costs.every(c => c.free)) {
    /* 払っても種類が足りない時は、払う前に知らせる */
    const lack = dropKindsLack(ctx, normT((ctx.self && ctx.self.c.text) || '')),
      no = ctx.p.cpu && (lostPay(ctx) || (!!ctx.self && linkWaste(ctx.p, ctx.self)));
    const ok = await ask2(
      ctx.pi,
      `${ctx.self ? `「${ctx.self.c.name}」：` : ''}${t}ば使えます。使いますか？${lack ? `\n※${lack}` : ''}`,
      '使う',
      '使わない',
      no ? false : cpuWants(ctx, costs),
      no,
    );
    if (!ok) {
      ctx.stop = true;
      return;
    }
  }
  for (const c of costs) await c.pay();
}
/* 守りで、ガッツや手札を払っても止められないか（lostPay）。払うだけムダなので、先読みもせずに払わない（国見のガッツを払っても1点足りずに取られ、次のサーブも取れなかった例）
 *   手札の守りのカードを全部使っても届かない時。ただし、落としたら負けのセットで、引けば届くカードが残っている時は、引くほうにかける */
function lostPay(ctx) {
  const p = ctx.p,
    b = normT((ctx.self && ctx.self.c.text) || '');
  if (!cpuW(p).lostPay || !inDef(p) || !ctx.self || /ワンタッチ|登場させ|ドローフェイズ|ブロックフェイズを終了|オフェンス|失敗|にする/.test(b.replace(/手札が\d+枚になるように/, ''))) return false;
  const need = G.inc.off - defWithSkill(p) - p.hand.reduce((s, i) => s + (defCard(i.c) ? defGain(i.c, true) : 0), 0);
  if (need <= 0) return false;
  return !(p.set.length === 0 && /引/.test(b) && p.deck.some(i => defCard(i.c) && defGain(i.c, true) >= need));
}
function cpuWants(ctx, costs) {
  const p = ctx.p,
    W = cpuW(p);
  /* 先読みで「コストを払わないほうがよい」と決めたキャラ（lookSkill） */
  if (ctx.self && G.cur && G.cur.noSk === ctx.self.u) return false;
  /* 種類を貯めるデッキ（dropSafe）：このラリーで使わない、ドロップエリアにまだない名前のカードが手札にあれば、
     手札を捨てるコストは進んで払う（ラリーがロストにならない範囲で） */
  if (W.dropSafe && costs.some(c => c.kind === 'hand')) {
    const need = costs.filter(c => c.kind === 'hand').reduce((s, c) => s + (c.n || 1), 0);
    if (p.hand.filter(i => i !== ctx.self && newDropName(p, i.c)).length >= need) return true;
  }
  /* 管理者のプレイから（defNeed）：ブロック・レシーブの数値がもう足りている時は、引く効果のないコストつきスキルは使わない（夜久 衛輔のドロップなど） */
  if (
    W.defNeed &&
    (G.phase === 'receive' || G.phase === 'block') &&
    G.turn === ctx.pi &&
    G.inc &&
    curDef() >= G.inc.off &&
    !/引/.test(normT((ctx.self && ctx.self.c.text) || ''))
  )
    return false;
  /* 手札を払っても、残りの手札で止められない時は払わない（引く・手札に加える効果があれば払ってよい。keepDef） */
  if (W.keepDef && inDef(p) && costs.some(c => c.kind === 'hand') && !/引|手札に加え|ワンタッチ|登場させ/.test(normT((ctx.self && ctx.self.c.text) || '').replace(/^.*?\]\s*/s, ''))) {
    const n = costs.reduce((s, c) => s + (c.kind === 'hand' ? c.n || 1 : 0), 0),
      H = p.hand.filter(i => i !== ctx.self),
      g = H.map(i => (defCard(i.c) ? defGain(i.c, true) : 0)).sort((a, b) => b - a);
    if (defWithSkill(p) + g.slice(0, Math.max(0, H.length - n)).reduce((a, b) => a + b, 0) < G.inc.off) return false;
  }
  /* ブロック・レシーブの数値がもう足りている時は、手札を捨てて数値を上げる追加の効果は使わない（鷲匠 鍛治など） */
  const ph = G.phase;
  if (
    (ph === 'receive' || ph === 'block') &&
    G.inc &&
    curDef() >= G.inc.off &&
    costs.some(c => c.kind === 'hand')
  )
    return false;
  return costs.every(
    c => c.kind !== 'hand' || p.hand.length >= W.skHand || (c.n <= 1 && p.hand.length >= W.skHand1),
  );
}
/* コストの1つを読む。{ kind, n, can（払えるか）, free（聞かずに払ってよいか）, pay() } を返す。読めない文は null */
function costOf(ctx, x) {
  return ruleValue(COST_RULES, x, ctx);
}
/* 払ったカードを記録してログに出す */
function paid(ctx, got, msg) {
  ctx.paid.push(...got);
  if (msg) log(msg);
}
/* コストのルール表：[正規表現, (ctx, m, x) => コスト] */
const COST_RULES = [
  /* 2ガッツ払えば／1ガッツか2ガッツ払えば／サーブエリアとトスエリアから1ガッツずつ払えば */
  [
    /(\d+)ガッツ(?:か(\d+)ガッツ)?(ずつ)?払/,
    (ctx, m, x) => {
      const p = ctx.p;
      const n = +m[1],
        mx = m[2] ? +m[2] : n,
        each = !!m[3];
      let ar = areasIn(x);
      if (!ar.length) {
        /* エリアの指定がなければ、このキャラがいるエリアから（コートと書いてあればどこからでも） */
        const own = ctx.self && courtTops(p).find(t => t.i === ctx.self);
        ar = /コート/.test(x) || !own ? ALLA : [own.area === 'sides' ? 'center' : own.area];
      }
      const list = gutsOf(p, ar);
      const can = each ? ar.every(a => gutsOf(p, [a]).length >= n) : list.length >= n;
      return {
        kind: 'guts',
        n,
        can,
        pay: async () => {
          let got = [];
          if (each) {
            for (const a of ar)
              got.push(
                ...(await pick(
                  ctx.pi,
                  `${AN[a]}エリアからガッツを${n}枚払う`,
                  gutsItems(gutsOf(p, [a])),
                  n,
                  n,
                  'worst',
                )),
              );
          } else
            got = await pick(
              ctx.pi,
              `ガッツを${n === mx ? n : n + '〜' + mx}枚払う（${ar.length === ALLA.length ? 'コートのどこからでも' : ar.map(a => AN[a]).join('・') + 'エリアから'}）`,
              oddPay(ctx, gutsItems(list), n),
              n,
              mx,
              'worst',
            );
          moveTo(got, p.drop);
          paid(ctx, got, `${p.name}：${got.length}ガッツ払う（${got.map(i => cn(i.c)).join('、')}）`);
        },
      };
    },
  ],
  /* 自分の手札から青葉城西のカード1枚をドロップすれば */
  [
    [
      /手札から(.*?)(?:カード)?(\d+)枚(?:か(\d+)枚)?を(?:ドロップ|ドロップエリアに置)/,
      /^()手札(\d+)枚をドロップエリアに置/,
    ],
    (ctx, m) => {
      const p = ctx.p;
      const f = m[1],
        n = +m[2],
        mx = m[3] ? +m[3] : n;
      const list = () => p.hand.filter(i => i !== ctx.self && fMatch(i.c, f));
      return {
        kind: 'hand',
        n,
        can: list().length >= n,
        pay: async () => {
          const got = await pickCards(ctx, ctx.pi, `手札からドロップするカード`, list(), n, mx, 'worst');
          moveTo(got, p.drop);
          paid(ctx, got, `${p.name}：手札から${got.map(i => cn(i.c)).join('、')}をドロップ`);
        },
      };
    },
  ],
  /* 自分の手札からイベントカード1枚をイベントエリアに置けば */
  [
    /手札から(.*?)カード(\d+)枚を(?:自分の)?イベントエリアに置/,
    (ctx, m) => {
      const p = ctx.p;
      const f = m[1] + 'カード',
        n = +m[2];
      const list = () => p.hand.filter(i => i !== ctx.self && canEvArea(i.c) && fMatch(i.c, f));
      return {
        kind: 'hand',
        n,
        can: list().length >= n,
        pay: async () => {
          const got = await pickCards(ctx, ctx.pi, 'イベントエリアに置くカード', list(), n, n, 'worst');
          moveTo(got, p.ev);
          paid(ctx, got, `${p.name}：${got.map(i => cn(i.c)).join('、')}をイベントエリアに置く`);
        },
      };
    },
  ],
  /* 自分の手札からカード1枚をデッキの下に置けば */
  [
    /手札からカード(\d+)枚をデッキの下に置/,
    (ctx, m) => {
      const p = ctx.p;
      const n = +m[1];
      const list = () => p.hand.filter(i => i !== ctx.self);
      return {
        kind: 'hand',
        n,
        can: list().length >= n,
        pay: async () => {
          const got = await pickCards(ctx, ctx.pi, 'デッキの下に置くカード', list(), n, n, 'worst');
          moveTo(got, p.deck, true);
          paid(ctx, got);
        },
      };
    },
  ],
  /* 自分のデッキの上から2枚（まで）をドロップすれば */
  [
    /デッキの上から(\d+)枚(まで)?を?ドロップ/,
    (ctx, m) => {
      const p = ctx.p;
      const n = +m[1];
      return {
        kind: 'mill',
        n,
        can: m[2] ? true : p.deck.length >= n,
        pay: async () => {
          let k = n;
          if (m[2] && !p.cpu)
            k = (
              await pick(
                ctx.pi,
                'デッキの上から何枚ドロップする？',
                Array.from({ length: Math.min(n, p.deck.length) + 1 }, (_, j) => ({
                  val: j,
                  label: j + '枚',
                })),
                1,
                1,
                { cpuVal: Math.min(n, p.deck.length) }, // CPUはいつも最大まで落とす（学習の記録で比べるため）
              )
            )[0];
          const got = millTop(p, k);
          ctx.last = got;
          ctx.count = got.length;
          paid(ctx, got, `${p.name}：デッキの上から${got.map(i => cn(i.c)).join('、') || '0枚'}をドロップ`);
        },
      };
    },
  ],
  /* 自分のイベントエリアから[=アタック]でプレイできるイベントカード1枚をドロップすれば */
  [
    /イベントエリアから(.*?)カード(\d+)枚(?:か(\d+)枚)?をドロップ/,
    (ctx, m) => {
      const p = ctx.p;
      const f = m[1] + 'カード',
        n = +m[2],
        mx = m[3] ? +m[3] : n;
      const list = () => p.ev.filter(i => fMatch(i.c, f)); // 「[=サーブ]でプレイできる」も fMatch が確かめる（宮 侑 HV-P03-039）
      return {
        kind: 'ev',
        n,
        can: list().length >= n,
        pay: async () => {
          const got = await pickCards(
            ctx,
            ctx.pi,
            'イベントエリアからドロップするカード',
            list(),
            n,
            mx,
            'worst',
          );
          moveTo(got, p.drop);
          paid(ctx, got);
        },
      };
    },
  ],
  /* 相手のイベントエリアから監督か元監督かコーチのカード1枚を相手のデッキの下に置けば（武田 一鉄） */
  [
    /相手のイベントエリアから(.*?)のカード(\d+)枚を相手のデッキの下に置/,
    (ctx, m) => {
      const O = ctx.op,
        n = +m[2];
      const staff = /監督|コーチ/.test(m[1]);
      const list = () =>
        O.ev.filter(i => (staff ? /かんとく|監督|コーチ|こーち/.test(i.c.pos || '') : fMatch(i.c, m[1])));
      return {
        kind: 'ev',
        n,
        can: list().length >= n,
        pay: async () => {
          const got = await pickCards(ctx, ctx.pi, '相手のデッキの下に置くカード', list(), n, n, 'best');
          moveTo(got, O.deck, true);
          paid(ctx, got, `${O.name}のイベントエリアから${got.map(i => cn(i.c)).join('、')}をデッキの下へ`);
        },
      };
    },
  ],
  /* このキャラをドロップすれば／このカードを自分のデッキの下に置けば */
  [
    /^(?:この(?:キャラ|カード))を(?:ドロップ|自分のデッキの下に置)/,
    (ctx, m, x) => {
      const p = ctx.p;
      const bottom = /デッキの下/.test(x);
      return {
        kind: 'self',
        can: !!ctx.self,
        pay: async () => {
          moveTo([ctx.self], bottom ? p.deck : p.drop, bottom);
          paid(ctx, [ctx.self]);
        },
      };
    },
  ],
  [
    /自分の(.*?)ブロックキャラ1人をドロップ/,
    (ctx, m) => {
      const p = ctx.p;
      const list = () =>
        courtTops(p)
          .filter(t => t.role === 'block' && fMatch(t.i.c, m[1]))
          .map(t => t.i);
      return {
        kind: 'court',
        can: list().length > 0,
        pay: async () => {
          const got = await pickCards(ctx, ctx.pi, 'ドロップするブロックキャラ', list(), 1, 1, 'worst');
          moveTo(got, p.drop);
          paid(ctx, got);
        },
      };
    },
  ],
  /* 自分のトスエリアのガッツの「宮 治」1枚をこのキャラの上に置けば（登場ではない） */
  [
    /自分の(\S+?)エリアのガッツの「(.+?)」1枚をこのキャラの上に置/,
    (ctx, m) => {
      const p = ctx.p;
      const a = AREAK[m[1]],
        list = () =>
          gutsOf(p, [a])
            .filter(g => fMatch(g.i.c, `「${m[2]}」`))
            .map(g => g.i);
      const own = () => ctx.self && courtTops(p).find(t => t.i === ctx.self);
      return {
        kind: 'guts',
        can: !!own() && list().length > 0,
        pay: async () => {
          const got = await pickCards(ctx, ctx.pi, `このキャラの上に置く「${m[2]}」`, list(), 1, 1, 'best');
          const t = own();
          for (const i of got) {
            const arr = p.court[a];
            arr.splice(arr.indexOf(i), 1);
            resetMods(i);
            p.court[t.area === 'sides' ? 'center' : t.area].push(i);
            log(`${p.name}：ガッツの${cn(i.c)}を${cn(ctx.self.c)}の上に置く（登場ではない）`);
          }
          paid(ctx, got);
        },
      };
    },
  ],

  /* ---- 払うものがないコスト ---- */
  [
    /このカードを斜めにす/,
    ctx => ({
      kind: 'free',
      free: true,
      can: !G.cur.used['tilt' + ctx.self?.u],
      pay: async () => {
        G.cur.used['tilt' + ctx.self.u] = 1;
      },
    }),
  ],
  [/と言え|ピースす|掲げて/, () => ({ kind: 'free', free: true, can: true, pay: async () => {} })],
  [
    /コインを1回投げれ/,
    ctx => ({
      kind: 'free',
      free: true,
      can: true,
      pay: async () => {
        ctx.coin = Math.random() < 0.5;
        log(`コイン：${ctx.coin ? '表' : '裏'}`);
      },
    }),
  ],
  [
    /このカードを自分のデッキの下に置け/,
    ctx => ({
      kind: 'self',
      can: !!ctx.self,
      pay: async () => {
        moveTo([ctx.self], ctx.p.deck, true);
      },
    }),
  ],
];
