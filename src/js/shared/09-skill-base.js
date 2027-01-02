/* バボカ!!BREAK 対戦シミュレーター — 09-skill-base.js
 * スキルの土台：テキストの読み取り（parseSk）、カードの絞り込み文（fMatch）、選択ダイアログ（pick）、
 *   カードを動かす部品（moveTo・millTop）、ルール表の読み方（matchRe・applyRule・ruleValue）
 * ほかのファイルとは、トップレベルの変数・関数で共有しています（index.html に書いた順で読み込みます） */

/* ========== スキルエンジン：マスタのカードテキストを読んで処理する ========== */
const PK = { サーブ: 'sv', ブロック: 'bl', レシーブ: 'rc', トス: 'ts', アタック: 'at' };
const PHK = {
  サーブ: 'serve',
  ブロック: 'block',
  ドロー: 'draw',
  レシーブ: 'receive',
  トス: 'toss',
  アタック: 'attack',
};
const AREAK = {
  サーブ: 'serve',
  ブロック: 'center',
  レシーブ: 'receive',
  トス: 'toss',
  アタック: 'attack',
};
const ROLEK = {
  サーブ: 'serve',
  ブロック: 'block',
  レシーブ: 'receive',
  トス: 'toss',
  アタック: 'attack',
};
const APPA = {
  サーブエリア: 'serve',
  ブロックエリア: 'block',
  レシーブエリア: 'receive',
  トスエリア: 'toss',
  アタックエリア: 'attack',
  コート: 'any',
};
const POSMAP = {
  ウイングスパイカー: 'WS',
  ミドルブロッカー: 'MB',
  セッター: 'S',
  リベロ: 'Li',
  オポジット: 'OP',
};
const PHP = { serve: 'sv', block: 'bl', draw: 'rc', receive: 'rc', toss: 'ts', attack: 'at' };
const AN = {
  serve: 'サーブ',
  center: 'ブロック',
  receive: 'レシーブ',
  toss: 'トス',
  attack: 'アタック',
};
/* スキル文をそろえる：カードの文は手で打っているので、全角・半角や空白のゆれをここでなくす
 *   ・全角の英数字と記号（０-９ ＋ － ： ［ ］ ！ など）→ 半角。ただし（ ）は注釈を消すのに使うのでそのまま
 *     （[=ドシャット（2）] のように、[= ] の中の括弧だけは半角にする）
 *   ・＜ ＞ → 〈 〉、｢ ｣ → 「 」、半角カナ → 全角カナ、いろいろな横棒 → -
 *   ・空白：「」の中（カード名）は半角スペース1つに、外はすべて取る（改行は残す） */
const normW = s =>
  String(s || '')
    .replace(/＜/g, '〈')
    .replace(/＞/g, '〉')
    .replace(/｢/g, '「')
    .replace(/｣/g, '」')
    .replace(/[\uff61-\uff9f]+/g, m => m.normalize('NFKC'))
    .replace(/[\uff01-\uff5e]/g, ch => (ch === '（' || ch === '）' ? ch : String.fromCharCode(ch.charCodeAt(0) - 0xfee0)))
    .replace(/[−‐‑–]/g, '-')
    .replace(/擬似/g, '疑似'); /* 「擬似ユース」と「疑似ユース」は同じ所属 */
/* 同じ文は1回だけ計算する控え（CPUの先読みで何万回も使うため）。増えすぎたら空にする */
const memoStr = f => {
  const m = new Map();
  return s => {
    s = String(s || '');
    let r = m.get(s);
    if (r === undefined) {
      if (m.size > 8000) m.clear();
      m.set(s, (r = f(s)));
    }
    return r;
  };
};
const normT = memoStr(s =>
  normW(String(s || '').replace(/\r/g, ''))
    .replace(/\[=[^\]\n]*\]/g, m => m.replace(/（/g, '(').replace(/）/g, ')'))
    .replace(/「[^」\n]*」|[^「]+|「/g, seg =>
      seg.length > 1 && seg[0] === '「' && seg.endsWith('」')
        ? seg.replace(/[\s\u00a0\u200b]+/g, ' ').replace(/「 | 」/g, x => x.trim())
        : seg.replace(/[^\S\n]|\u200b/g, ''),
    ),
);
/* カード名を比べるときの形（空白を取り、全角・半角をそろえる）。「五色　工」「五色工」も「五色 工」と同じに */
const nameKey = memoStr(s => normW(s).replace(/[\s\u00a0\u200b]+/g, ''));
const SKC = new Map(),
  SKO = new WeakMap(); // カードごとの控え（文が同じ間だけ使う）
function skillsOf(c) {
  const o = SKO.get(c);
  if (o && o.t === c.text) return o.r;
  const key = c.id + '|' + c.text;
  if (!SKC.has(key)) SKC.set(key, parseSk(c));
  SKO.set(c, { t: c.text, r: SKC.get(key) });
  return SKC.get(key);
}
function parseSk(c) {
  let t = normT(c.text).trim();
  if (!t || t === '-') return [];
  const tags = [];
  let m;
  while ((m = t.match(/^\s*\[=([^\]]+)\]/))) {
    /* 「ドシャット(N)」「同時多発位置差攻撃〈所属〉(N)」など数値付きのキーワードは効果なので本文に残す */
    if (/[(〈<]/.test(m[1])) break;
    tags.push(m[1]);
    t = t.slice(m[0].length);
  }
  t = t.trim();
  let turn1 = tags.includes('ターン1');
  if (/^\[=ターン1\]/.test(t)) {
    turn1 = true;
    t = t.replace(/^\[=ターン1\]\s*/, '');
  }
  const sk = { tags, turn1, body: t };
  if (c.type === 'event') {
    sk.kind = 'event';
    sk.phases = tags.map(x => PHK[x]).filter(Boolean);
  } else if (tags.includes('登場')) {
    sk.kind = 'appear';
    sk.areas = tags.map(x => APPA[x]).filter(Boolean);
  } else if (tags.includes('手札')) {
    sk.kind = 'hand';
    sk.phases = tags.map(x => PHK[x.replace('フェイズ', '')]).filter(Boolean);
    const b = t.match(/^〔(.+?)〕\s*:\s*([\s\S]*)$/);
    if (b) {
      sk.cost = b[1];
      sk.body = b[2];
    }
  } else if (/カード名を.+?の代わりに/.test(t)) {
    sk.kind = 'alias';
  } else {
    sk.kind = 'trig';
    const b = t.match(/^([\s\S]+?時)、([\s\S]+)$/);
    if (b) {
      sk.trigger = b[1];
      sk.body = b[2];
    }
  }
  return [sk];
}
const evPh = c =>
  c.type !== 'event' ? [] : c.ph && c.ph.length ? c.ph : (skillsOf(c)[0] || {}).phases || [];
const hasSkill = c => {
  const t = String(c.text || '').trim();
  return !!t && t !== '-';
};
const posSet = c =>
  String(c.pos || '')
    .split(/[,、/／]/)
    .map(s => POSMAP[s.trim()] || s.trim())
    .filter(Boolean);
let AFFS = null;
function affList() {
  if (!AFFS) {
    const s = new Set();
    for (const c of DB)
      for (const a of String(c.aff || '').split(/[/／・·･,、]/)) {
        const x = a.trim();
        if (x.length > 1 && !/^[1-3]年$/.test(x) && x !== '-') s.add(x);
      }
    AFFS = [...s].sort((a, b) => b.length - a.length);
  }
  return AFFS;
}
const affsOf = c =>
  normW(c.aff)
    .split(/[/／・·･,、]/)
    .map(s => s.trim())
    .filter(Boolean);
const cmp = (v, n, op) => v != null && (op === '以上' ? v >= n : op === '以下' ? v <= n : v === n);
/* フィルタ文（「烏野の3年の」「音駒のS」「スキルを持たない伊達工業の」など）にカードが合うか */
/* 先読み中は、同じカード・同じ条件の答えを控えておく（カードは対戦中に書きかえない。名前を変える時は新しくする） */
const FMC = new WeakMap();
function fMatch(c, f) {
  if (!SIM) return fMatch0(c, f);
  let m = FMC.get(c);
  if (!m) FMC.set(c, (m = new Map()));
  let r = m.get(f);
  if (r === undefined) m.set(f, (r = fMatch0(c, f)));
  return r;
}
function fMatch0(c, f) {
  f = String(f || '');
  /* 「[=アタック]のみでプレイできる」「[=トス]や[=アタック]でプレイできる」：イベントのプレイできるフェイズ */
  const pm = f.match(/((?:\[=\S+?\](?:や)?)+)(のみ)?でプレイできる/);
  if (pm) {
    const ks = phasesIn(pm[1]),
      ph = c.type === 'event' ? c.ph || [] : [];
    if (pm[2] ? !(ph.length && ph.every(x => ks.includes(x))) : !ks.some(k => ph.includes(k))) return false;
    f = f.replace(pm[0], ' ');
  }
  if (/スキルを持たない/.test(f) && hasSkill(c)) return false;
  if (/イベントカード/.test(f) && c.type !== 'event') return false;
  if (/キャラカード/.test(f) && c.type !== 'char') return false;
  const inc = [],
    exc = [];
  for (const m of f.matchAll(/「(.+?)」(以外)?/g)) (m[2] ? exc : inc).push(nameKey(m[1]));
  const nm = nameKey(c.name);
  if (inc.length && !inc.includes(nm)) return false;
  if (exc.includes(nm)) return false;
  let g = f.replace(/「.+?」(以外)?/g, ' ');
  const gr = [...g.matchAll(/([1-3])年/g)].map(m => m[1] + '年');
  if (
    gr.length &&
    !gr.some(x => String(c.grade).includes(x) || affsOf(c).includes(x) || String(c.aff).includes(x))
  )
    return false;
  const ps = posSet(c);
  const pin = [...g.matchAll(/(?<![A-Za-z])(WS|MB|OP|Li|S)(?![A-Za-z])(?!以外)/g)].map(m => m[1]),
    pex = [...g.matchAll(/(?<![A-Za-z])(WS|MB|OP|Li|S)以外/g)].map(m => m[1]);
  if (pin.length && !pin.some(x => ps.includes(x))) return false;
  /* 「Li以外」：それ以外のポジションも持っていれば当てはまる（「西谷・東峰」Li,WS は Li以外に当てはまる。公式の裁定） */
  if (pex.length && ps.length && ps.every(x => pex.includes(x))) return false;
  if (/ボール拾い|ボールひろい/.test(g) && !/ボール/.test(c.pos)) return false;
  const want = [];
  for (const a of affList())
    if (g.includes(a)) {
      want.push(a);
      g = g.split(a).join(' ');
    }
  if (want.length) {
    const my = affsOf(c);
    if (!want.some(a => my.includes(a) || my.some(x => x.startsWith(a + '･')))) return false;
  }
  const b = f.match(rx`元々の(${RX_P})ポイントが(\d+)(以上|以下)?`);
  if (b && !cmp(c[PK[b[1]]], +b[2], b[3])) return false;
  return true;
}
function courtTops(p) {
  const c = p.court,
    r = [],
    t = (a, role) => {
      const i = topOf(c[a]);
      if (i) r.push({ i, role, area: a });
    };
  t('serve', 'serve');
  if (topOf(c.center)) r.push({ i: topOf(c.center), role: 'block', center: true, area: 'center' });
  c.sides.forEach(i => r.push({ i, role: 'block', side: true, area: 'sides' }));
  t('receive', 'receive');
  t('toss', 'toss');
  t('attack', 'attack');
  return r;
}
function gutsOf(p, areas) {
  const r = [];
  for (const a of areas) {
    const s = p.court[a] || [];
    for (let k = 0; k < s.length - 1; k++) r.push({ i: s[k], a });
  }
  return r;
}
const ALLA = ['serve', 'center', 'receive', 'toss', 'attack'];
const areasIn = s => [...String(s).matchAll(rxg`(${RX_P})エリア`)].map(m => AREAK[m[1]]);
/* 「このカードのカード名を「A・B」の代わりに「A」か「B」にする」のカード名の候補（ペアカードでなければ null） */
const ALIAS_CACHE = new WeakMap();
function aliasNames(c) {
  let r = ALIAS_CACHE.get(c);
  if (r === undefined) ALIAS_CACHE.set(c, (r = aliasNames0(c)));
  return r;
}
function aliasNames0(c) {
  const sk = skillsOf(c)[0];
  if (!sk || sk.kind !== 'alias') return null;
  const m = normT(c.text).match(/の代わりに((?:「[^」]+」か?)+)にする/);
  const names = m ? [...m[1].matchAll(/「([^」]+)」/g)].map(x => x[1]) : [];
  return names.length >= 2 ? names : null;
}
/* 一緒に出すキャラが、全員ちがうカード名になれるか（ブロック）。ペアカードは、どちらかの名前になる
   例：「日向・百沢」2枚は、日向 翔陽と百沢 雄大で出せる。そこに日向 翔陽を足すと、名前が足りないので出せない */
const canNames = i => (!i.c0 && aliasNames(i.c)) || [i.c.name];
function namesFit(list, used = []) {
  if (!list.length) return true;
  const [i, ...rest] = list;
  return canNames(i).some(n => !used.includes(nameKey(n)) && namesFit(rest, [...used, nameKey(n)]));
}
/* そのエリアに、その名前で出せない理由（トスはレシーブと、アタックはトスと同じカード名にできない） */
function nameClash(p, area, name) {
  const t = area === 'toss' ? topOf(p.court.receive) : area === 'attack' ? topOf(p.court.toss) : null;
  if (t && sameName(t.c.name, name))
    return `${area === 'toss' ? 'レシーブ' : 'トス'}キャラと同じカード名は出せません`;
  return '';
}
/* ペアカードは登場の時にカード名だけを選ぶ（所属・学年・ポジションはカードに書かれたまま）。
   ターンの終わり（またはコートを離れた時）に元に戻す。others：一緒に出す他のカード（ブロック）。残りの人も、ちがう名前になれる名前だけを選べる */
async function chooseAlias(pi, i, area, others = []) {
  if (i.c0) return;
  const names = aliasNames(i.c);
  if (!names) return;
  const p = G.p[pi];
  const ok = names.filter(n => !nameClash(p, area, n) && namesFit(others, [nameKey(n)]));
  const list = ok.length ? ok : names;
  let k = 0;
  if (list.length > 1) {
    const r = await pick(
      pi,
      `「${i.c.name}」のカード名を選ぶ（このターンの終わりまで）`,
      list.map((n, j) => ({ val: j, label: n, score: 0 })),
      1,
      1,
    );
    k = r[0] ?? 0;
  }
  /* 変えるのはカード名だけ。ポジション・学年・所属は両方のものを持ったまま（「西谷 夕」で出してもWSでありLiでもある） */
  i.c0 = { name: i.c.name };
  i.c = { ...i.c, name: list[k] };
  log(`${i.c0.name}：カード名を「${list[k]}」にする（このターンの終わりまで）`);
}
function restoreAlias(i) {
  if (!i.c0) return;
  i.c = { ...i.c, ...i.c0 };
  delete i.c0;
}
function pull(i) {
  for (const p of G.p)
    for (const z of [p.hand, p.drop, p.ev, p.deck, p.set, p.court.sides, ...ALLA.map(a => p.court[a])]) {
      const k = z.indexOf(i);
      if (k >= 0) {
        z.splice(k, 1);
        restoreAlias(i);
        return p;
      }
    }
  return null;
}
/* カードを今の場所から取り出して zone へ動かす。bottom なら配列の先頭（デッキなら一番下）へ */
function moveTo(list, zone, bottom = false) {
  const wait = (G.cur && G.cur.evDropDraw) || {},
    hits = [];
  for (const i of list) {
    const own = wait[i.u] && G.p.find(p => p.ev.includes(i) && p.drop === zone);
    pull(i);
    bottom ? zone.unshift(i) : zone.push(i);
    if (own) hits.push([own, i]);
  }
  handSoon();
  /* 「このカードが自分のイベントエリアからドロップされた時、カードN枚を引く」（11-skill-effects.js の EFFECT_SPLITS で予約） */
  for (const [p, i] of hits) {
    const n = wait[i.u];
    delete wait[i.u];
    log(`${p.name}：「${cn(i.c)}」がイベントエリアからドロップされたので、カード${draw(p, n)}枚を引く`);
  }
  return list;
}
/* デッキの上から n 枚をドロップする（デッキは配列の最後が一番上） */
function millTop(p, n) {
  const got = [];
  for (let j = 0; j < n && p.deck.length; j++) {
    const i = p.deck.pop();
    p.drop.push(i);
    got.push(i);
  }
  return got;
}

/* ========== スキル文を読むための部品 ==========
 * スキルの処理は「ルール表」で書きます：[正規表現, 処理] を並べ、上から順に最初に合ったものを使う。
 * 新しい書き方のカードに対応するときは、表に1行足すだけで済むようにしています。
 *   正規表現の欄には、正規表現・その配列（順に試す）・文字列を受け取って match 結果を返す関数が書けます
 *   よく使う「サーブ|ブロック|…」は RX_P、正規表現の組み立ては rx`…`（01-core.js） */
function matchRe(re, s) {
  for (const r of [].concat(re)) {
    const m = typeof r === 'function' ? r(s) : s.match(r);
    if (m) return m;
  }
  return null;
}
/* ルール表の中で、文 s に合うルール（合った結果つき）。表と文が同じなら答えも同じなので、控えておく（CPUの先読みで何万回も使うため） */
const RULE_HIT = new Map();
function ruleHits(rules, s) {
  let m = RULE_HIT.get(rules);
  if (!m) RULE_HIT.set(rules, (m = new Map()));
  let r = m.get(s);
  if (!r) {
    r = [];
    rules.forEach(([re, fn], n) => {
      const x = matchRe(re, s);
      if (x) r.push([fn, x, n]);
    });
    if (m.size > 4000) m.clear();
    m.set(s, r);
  }
  return r;
}
/* 同期で処理するルール表を使う。処理が false を返したら「当てはまらなかった」として次のルールを試す */
function applyRule(rules, s, ...args) {
  for (const [fn, m] of ruleHits(rules, s)) if (fn(...args, m, s) !== false) return true;
  return false;
}
/* 最初に合ったルールの処理の戻り値を返す（どれにも合わなければ null） */
function ruleValue(rules, s, ...args) {
  const h = ruleHits(rules, s)[0];
  return h ? h[0](...args, h[1], s) : null;
}
/* イベントエリアに置けるカード：イベントカードと、ボール拾いのキャラカードだけ */
const canEvArea = c => c.type === 'event' || /ボール/.test(c.pos);
/* カードの価値（CPUが選ぶ・捨てる時の目安）。イベントは、ガッツ・イベントエリア・ドロップエリアから手札に戻せる
   「回収」のイベント（山本 あかね・灰羽 アリサ、おれにバレーボール…など）は大事、それ以外は先に捨ててよい（管理者の考え方） */
const RECOVER_EV = /(ガッツ|イベントエリア|ドロップエリア)\S*?から[^。]*?手札に加える/;
/* デッキの「ドロップエリアにあるカード名の異なる〇〇のキャラカードが合計N種類以上」の目標（烏野_8種・稲荷崎など）。
   まだ届いていなければ { f, n, have（いま何種類） } を返す */
function dropGoal(p) {
  if (!p) return null;
  if (p._dg === undefined) {
    p._dg = null;
    for (const id of Object.keys(p.deckCards || {})) {
      const c = card(id),
        m =
          c &&
          normT(c.text).match(/ドロップエリアにあるカード名の異なる(.+?)のキャラカードが合計(\d+)種類以上/);
      if (m) {
        p._dg = { f: m[1], n: +m[2] };
        break;
      }
    }
  }
  const g = p._dg;
  if (!g) return null;
  const have = new Set(
    p.drop.filter(i => i.c.type === 'char' && fMatch(i.c, g.f)).map(i => nameKey(i.c.name)),
  );
  return have.size >= g.n ? null : { ...g, have };
}
/* このラリーで使う予定のカード（CPUの計画のレシーブ・トス・アタック）。捨てないように守る */
function rallyIds(p) {
  const pl = G && G.cur && G.p[G.turn] === p ? G.cur.plan : null;
  return new Set(pl && pl.type === 'r' ? [pl.r, pl.t, pl.a].filter(Boolean).map(i => i.c.id) : []);
}
/* 種類を貯めるデッキで、ドロップエリアにまだない名前のキャラカードか（このラリーで使うカードは除く） */
function newDropName(p, c) {
  const g = dropGoal(p);
  return !!g && c.type === 'char' && fMatch(c, g.f) && !g.have.has(nameKey(c.name)) && !rallyIds(p).has(c.id);
}
/* 手札に、このカードのほかにも同じ名前のキャラカードがあるか（dropDup） */
function dupInHand(p, c) {
  const k = p.hand.findIndex(i => i.c.id === c.id); // このカード自身の1枚は数えない
  return p.hand.some((i, n) => n !== k && i.c.type === 'char' && sameName(i.c.name, c.name));
}
function cval(c, p) {
  return cval0(c, p) + (p && cpuW(p).keepDef && needDef(p, c) ? 40 : 0);
}
function cval0(c, p) {
  if (c.type !== 'event') {
    let v = P.reduce((s, k) => s + (c[k] || 0), 0) + (hasSkill(c) ? 2 : 0);
    /* 奇数の木兎など、攻めの決め手（oddAtk）は、手札にほかになければ大事にする */
    if (p && cpuW(p).oddAtk && oddOf(c) && p.hand.filter(i => oddOf(i.c)).length <= 1) v += 20;
    if (p && cpuW(p).hsKeep && isHsRc(c)) v += cpuW(p).hsKeep;
    /* 同じ名前は同時に並べられないので、手札で重なっているキャラから捨てる（みんなのプレイ） */
    if (p && cpuW(p).dropDup && dupInHand(p, c)) v -= cpuW(p).dropDup;
    /* 種類を貯めるデッキ：このラリーで使わない、ドロップエリアにまだない名前のキャラは捨てる候補にしやすく */
    return p && cpuW(p).dropSafe && newDropName(p, c) ? v - cpuW(p).dropSafeW : v;
  }
  const ev = (p ? cpuW(p) : CPU_W).evVal;
  if (!ev) return 6;
  return RECOVER_EV.test(normT(c.text)) ? 12 : ev;
}
const newPend = () => ({ deb: [], ban: [], evBan: [] });
const stStr = c =>
  c.type === 'char'
    ? P.map(k => PS[k] + (c[k] == null ? '－' : c[k])).join(' ')
    : 'イベント ' +
      evPh(c)
        .map(x => PH[x])
        .join('/');
const thumbs = list =>
  `<span class="tstrip">${list.map(i => (IMG[i.c.id] ? `<span class="pth" style="${imgCss(i.c.id)}" title="${esc(i.c.name)}"></span>` : `<span class="tnm">${esc(i.c.name)}</span>`)).join('')}</span>`;
/* 選択肢のカード表示。オンライン対戦で相手の端末に同じ表示を作れるよう、どのカードかの印（pk）も付けておく
   （文字列として使えるオブジェクト。HTML そのものは相手に送らない） */
const pkHTML = (i, sub) =>
  SIM ? '' :
  Object.assign(
    new String(
      `<span class="pk">${IMG[i.c.id] ? `<span class="pth" style="${imgCss(i.c.id)}"></span>` : ''}<span><b>${esc(i.c.name)}</b><br><span class="mute">${esc(sub || stStr(i.c))}</span></span></span>`,
    ),
    { pk: { u: i.u, cid: i.c.id, n: i.c.name, sub: sub || null } },
  );
/* カード名の比べ方は nameKey（ファイルの上の方。空白・全角半角の違いは同じ名前とみなす） */
const sameName = (a, b) => nameKey(a) === nameKey(b);
/* カードがいまどこにあるか（「レシーブエリア」「トスエリアのガッツ」など） */
function whereIs(i) {
  for (const q of G.p) {
    const t = courtTops(q).find(x => x.i === i);
    if (t)
      return t.center
        ? 'ブロックエリア（センター）'
        : t.side
          ? 'ブロックエリア（サイド）'
          : AN[t.area] + 'エリア';
    for (const a of ALLA) if ((q.court[a] || []).includes(i)) return AN[a] + 'エリアのガッツ';
    if (q.hand.includes(i)) return '手札';
    if (q.drop.includes(i)) return 'ドロップエリア';
    if (q.ev.includes(i)) return 'イベントエリア';
  }
  return '';
}
/* いまのフェイズのエリア（ブロックはセンター。エリアのないフェイズなら null） */
const curArea = () => {
  const a = G && G.phase === 'block' ? 'center' : G && G.phase;
  return AN[a] ? a : null;
};
/* ガッツを選ぶときの選択肢：エリアごとに見出しを付け、いまのフェイズのエリアを先頭に（gutsOf の結果を渡す）。
   「いまのフェイズ」の表示と色付けは、エリアそのものを選ぶ画面だけ（ガッツのカードを選ぶ画面では付けない） */
const gutsItems = gl => {
  const ca = curArea();
  return gl
    .map((g, n) => ({ g, n }))
    .sort((a, b) => (b.g.a === ca) - (a.g.a === ca) || a.n - b.n)
    .map(({ g }) => ({
      val: g.i,
      name: g.i.c.name,
      group: AN[g.a] + 'エリアのガッツ',
      html: pkHTML(g.i),
      score: cval(g.i.c),
    }));
};
/* CPUの選び方（点の高い順。worst は低い順に最低限だけ、uniq は同じ名前を選ばない）。
   mode.cpuVal があれば、呼び出し側がCPUならこれを選ぶと決めている（学習の記録で比べるのに使う） */
function cpuPickVals(items, min, max, mode) {
  if (typeof mode === 'object' && 'cpuVal' in mode) return [mode.cpuVal];
  if (typeof mode === 'object') mode = mode.uniq ? 'uniq' : mode.mode || 'best';
  const s = items
    .slice()
    .sort((a, b) => (mode === 'worst' ? (a.score || 0) - (b.score || 0) : (b.score || 0) - (a.score || 0)));
  let r = s;
  if (mode === 'uniq') {
    const seen = new Set();
    r = s.filter(x => !x.name || (!seen.has(nameKey(x.name)) && seen.add(nameKey(x.name))));
  }
  return r.slice(0, mode === 'worst' ? min : max).map(x => x.val);
}
/* 学習した判断（13b-cpu-deep.js）を使うCPUは、ふだんの選び方を材料に、勝ちにつながるものを選ぶ */
function cpuPickN(who, items, min, max, mode) {
  if (SIM && SCR) return pkReplay(items); // 先読みの中で、本物と同じ所まで打ち直している時
  const base = cpuPickVals(items, min, max, mode);
  if (!cpuW(G.p[who]).net || CPU_DRY) return base;
  const r = netItems(who, items, base, mode);
  if (SIM) return TREE && cpuW(G.p[who]).pks ? treePk(who, items, base, r, min, max, mode) : r;
  return !ACT ? r : pkReal(who, items, base, r, min, max, mode); // 本物の試合では、さらに先読みして選ぶ（答えは Promise）
}
/* ダイアログを開いて、最初の選択肢に枠が付かないよう、ダイアログ自体にフォーカスを置く */
/* 選択ダイアログ（CPUは自動で選ぶ）。min が0なら「選択しない」も出す */
const BACK = Symbol('back');
function pick(who, title, items, min, max, mode) {
  const r = pick0(who, title, items, min, max, mode), a = !SIM && ACT;
  /* CPUの手の途中で人が選んだものも控える（CPUの「途中の選択の先読み」で、同じ所まで打ち直すため） */
  if (a && a.G === G && !G.p[who].cpu) r.then(v => Array.isArray(v) && a.a.push(v.map(x => items.findIndex(i => i.val === x))));
  return r;
}
function pick0(who, title, items, min, max, mode) {
  max = Math.min(max, items.length);
  min = Math.min(min, max);
  if (!items.length || max <= 0) return Promise.resolve([]);
  if (G.p[who].cpu) return Promise.resolve(cpuPickN(who, items, min, max, mode));
  /* オンライン対戦：相手が選ぶ時は、相手の端末に選ぶ画面を出してもらう */
  if (onlineRemote(who)) return Online.remotePick(who, title, items, min, max, mode);
  const uniq = mode === 'uniq' || (typeof mode === 'object' && mode.uniq),
    back = typeof mode === 'object' && mode.back;
  /* order：タップした順に 1,2,3… と番号をつけ、その順番で返す */
  const ordered = typeof mode === 'object' && mode.order;
  const sorted = typeof mode === 'object' && mode.sort;
  const mode0 = mode;
  if (typeof mode === 'object') mode = mode.uniq ? 'uniq' : mode.mode || 'best';
  return new Promise(res => {
    /* オンライン対戦：選んでいる間に対戦が終わったら、自動で選んで閉じる */
    let closed = null;
    const sel = new Set();
    /* 同じカードは1つにまとめ（×枚数）、グループ分けがなければキャラ→イベント・名前順に並べる（ドロップエリアの確認と同じ） */
    let ents = items.map((x, n) => ({ idx: [n] }));
    if (!ordered && items.every(x => x.val && x.val.c)) {
      const m = new Map();
      items.forEach((x, n) => {
        const k = (x.group || '') + '|' + x.val.c.id + '|' + (x.html || x.label || '');
        if (!m.has(k)) m.set(k, { idx: [] });
        m.get(k).idx.push(n);
      });
      ents = [...m.values()];
      if (sorted && !items.some(x => x.group)) {
        const C = E => items[E.idx[0]].val.c;
        ents.sort((a, b) => byKindName(C(a), C(b)));
      }
    }
    G.picking = true;
    /* 2人対面：いま端末を持っていない側が選ぶ時は「画面切り替え」を挟む（その間は両方の手札を隠す） */
    const gate = isDuo() && who !== G.holder;
    let opened = !gate;
    if (gate) {
      G.holder = null;
      if (view === 'game') renderGame();
    }
    const done = v => {
      if (closed) closed();
      if (v !== BACK) learnCount();
      G.picking = false;
      window.peeking = false;
      dlg.close();
      $('.pkret')?.remove();
      /* 選び終わったら、手番の人に戻す時も「画面切り替え」 */
      if (isDuo() && G.wait && !G.over && G.wait.who !== G.holder) G.switchTo = G.wait.who;
      if (gate && view === 'game') renderGame();
      res(v);
    };
    const draw = () => {
      if (!opened) {
        const me = esc(G.p[who].name),
          other = esc(G.p[who ^ 1].name);
        dlgf.innerHTML = `<h3>画面切り替え</h3><p class="m0"><b>${me}</b> が選ぶ番です。<br>${other} は画面を見ないでください。<br>OK を押すと、選ぶ画面（手札など）が表示されます。</p><button type="button" id="pkopen" class="hot">OK</button>`;
        $('#pkopen').onclick = () => {
          opened = true;
          G.holder = who;
          if (view === 'game') renderGame();
          draw();
          placePick(who);
        };
        return;
      }
      dlgf.innerHTML = `<h3>${modeOf(G.mode).named ? esc(G.p[who].name) + '：' : ''}${esc(title)}</h3>${min === 1 && max === 1 ? '' : `<p class="mute m0">${min === max ? max + 'つ' : min + '〜' + max + 'つ'}選んでください（${sel.size}）</p>`}<div class="pick">${ents
        .map((E, e) => {
          const n = E.idx[0],
            x = items[n],
            k = E.idx.filter(j => sel.has(j)).length;
          return `${x.group && (e === 0 || items[ents[e - 1].idx[0]].group !== x.group) ? `<div class="pkg${x.cur ? ' cur' : ''}">${esc(x.group)}${x.cur ? '<span class="pkcurt">いまのフェイズ</span>' : ''}</div>` : ''}<button type="button" data-pk="${e}" class="${k ? 'on' : ''}${ordered ? ' pko' : ''}${E.idx.length > 1 ? ' pkm' : ''}${x.cur ? ' pkcur' : ''}"${uniq && !k && [...sel].some(j => items[j].name && sameName(items[j].name, x.name)) ? ' disabled' : ''}>${ordered && sel.has(n) ? `<span class="pkn">${[...sel].indexOf(n) + 1}</span>` : ''}${E.idx.length > 1 ? `<span class="pkc">×${E.idx.length}${k ? `<br>${k}枚選択` : ''}</span>` : ''}${x.cur && !x.group ? '<span class="pkcurt">いまのフェイズ</span>' : ''}${x.html || esc(x.label)}</button>`;
        })
        .join(
          '',
        )}</div><div class="row">${back ? '<button type="button" id="pkback">← 戻る</button>' : ''}${min === 1 && max === 1 ? '' : `<button type="button" id="pkok" class="pri"${sel.size < min ? ' disabled' : ''}>決定</button>`}${min === 0 ? '<button type="button" id="pknone">選択しない</button>' : ''}${view === 'game' && items.some(x => x.html) ? '<button type="button" id="pkpeek">盤面を確認</button>' : ''}</div>`;
      dlgf.querySelectorAll('[data-pk]').forEach(
        b =>
          (b.onclick = () => {
            const E = ents[+b.dataset.pk],
              n = E.idx[0];
            if (min === 1 && max === 1) return done([items[n].val]);
            /* まとめた同じカード：タップごとに1枚ずつ選び、全部選んだ（または上限）ら次のタップで外す */
            const free = uniq && E.idx.some(j => sel.has(j)) ? null : E.idx.find(j => !sel.has(j)); /* 「カード名の異なるもの」は、同じカードを2枚選べない */
            if (max === 1) {
              const had = sel.has(n);
              sel.clear();
              if (!had) sel.add(n);
            } else if (free != null && sel.size < max) sel.add(free);
            else E.idx.forEach(j => sel.delete(j));
            draw();
          }),
      );
      const ok = $('#pkok');
      if (ok) ok.onclick = () => done([...sel].map(n => items[n].val));
      const nn = $('#pknone');
      if (nn) nn.onclick = () => done([]);
      const bk = $('#pkback');
      if (bk) bk.onclick = () => done(BACK);
      /* 盤面を確認：選択をいったん閉じ、「選択に戻る」で再び開く */
      const pe = $('#pkpeek');
      if (pe)
        pe.onclick = () => {
          dlg.close();
          window.peeking = true;
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'hot pkret' + (flipFor(who) ? ' flip' : '');
          b.textContent = '選択に戻る';
          b.onclick = () => {
            b.remove();
            window.peeking = false;
            showDlg(dlg);
            placePick(who);
          };
          document.body.appendChild(b);
        };
    };
    dlgf.onsubmit = e => e.preventDefault();
    dlg.classList.toggle('flip', flipFor(who));
    if (G.online && !G.over)
      closed = Online.pickOpen(() => done(cpuPickVals(items, min, max, mode0)));
    draw();
    handSoon();
    showDlg(dlg);
    placePick(who);
    Online.paint();
  });
}
function ask2(who, q, yes = 'はい', no = 'いいえ', cpuDef = true, fix = false) {
  if (G.p[who].cpu && fix) return Promise.resolve(cpuDef); // fix … CPUは、考えずに cpuDef を選ぶ
  if (G.p[who].cpu) return Promise.resolve(cpuPickN(who, [{ val: true, label: yes }, { val: false, label: no }], 1, 1, { cpuVal: cpuDef })).then(r => r[0]);
  return pick(
    who,
    q,
    [
      { val: true, label: yes },
      { val: false, label: no },
    ],
    1,
    1,
    { cpuVal: cpuDef },
  ).then(r => r[0]);
}
const pickCards = (ctx, who, title, list, min, max, mode) =>
  pick(
    who,
    title,
    list.map(i => ({
      val: i,
      html: pkHTML(i),
      /* ドロップされると引けるカード（喧しブタ）は、CPUが先に払う */
      score: cval(i.c, ctx && ctx.p) - (G.cur && G.cur.evDropDraw && G.cur.evDropDraw[i.u] ? 30 : 0),
    })),
    min,
    max,
    /* エリアや手札のカードの一覧は、ドロップエリアの確認と同じ並び（キャラ→イベント・名前順） */
    typeof mode === 'object'
      ? { sort: true, ...mode }
      : { mode: mode || 'best', uniq: mode === 'uniq', sort: true },
  );
function manualNote(ctx, t) {
  log(`（手動で処理）${t}`);
  ctx.manual = (ctx.manual || 0) + 1;
}
