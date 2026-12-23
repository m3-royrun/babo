/* バボカ!!BREAK 対戦シミュレーター — 14-render.js
 * ゲーム画面の描画：盤面・手札・ネットの帯・操作バー・2人対戦・決着表示・エリア一覧
 * ほかのファイルとは、トップレベルの変数・関数で共有しています（index.html に書いた順で読み込みます） */

/* 「〇〇デッキ」の表示名 */
const deckLabel = p => {
  const n = String(p.deckName || '').trim();
  return n ? (/デッキ$/.test(n) ? n : n + 'デッキ') : 'デッキ';
};
/* 手札のカード画像に重ねるポイント：サーブ・ブロックは左上に縦（カードと同じ位置）、
   レシーブ・トス・アタックは下にカードの枠と同じ色で */
const pv0 = (c, k) => (c[k] == null ? '－' : c[k]);
const pstHTML = c =>
  `<span class="psb"><b class="k-sv">${pv0(c, 'sv')}</b><b class="k-bl">${pv0(c, 'bl')}</b></span><span class="pst">${['rc', 'ts', 'at'].map(k => `<b class="k-${k}">${pv0(c, k)}</b>`).join('')}</span>`;
/* エリアの中身を一覧で見る */
function zoneDlg(pi, key) {
  const p = G.p[pi];
  if (key === 'deck')
    return openDlg(
      `<h3>${esc(p.name)}のデッキ</h3><p>残り <b>${p.deck.length}</b> 枚</p><button value="x">閉じる</button>`,
    );
  if (key === 'set')
    return openDlg(
      `<h3>${esc(p.name)}のセットカード</h3><p>残り <b>${p.set.length}</b> 枚（裏向き）</p><button value="x">閉じる</button>`,
    );
  let list,
    title,
    court = false;
  let total = 0;
  const nOf = new Map();
  if (key === 'drop' || key === 'event') {
    const z = key === 'drop' ? p.drop : p.ev;
    total = z.length;
    for (const i of z) {
      if (!nOf.has(i.c.id)) nOf.set(i.c.id, { i, n: 0 });
      nOf.get(i.c.id).n++;
    }
    list = [...nOf.values()]
      .map(x => x.i)
      .sort((a, b) => byKindName(a.c, b.c));
    title = key === 'drop' ? 'ドロップエリア' : 'イベントエリア';
  } else if (key === 'side0' || key === 'side1') {
    const s = p.court.sides[key === 'side0' ? 0 : 1];
    list = s ? [s] : [];
    title = 'サイドブロッカー';
  } else {
    list = p.court[key].slice().reverse();
    title = PH[key === 'center' ? 'block' : key] + 'エリア' + (key === 'center' ? '（センター）' : '');
    court = true;
  }
  const g = court ? Math.max(0, list.length - 1) : 0;
  openDlg(`<h3>${esc(p.name)}の${title}</h3><p class="mute m0">${court ? `キャラ ${list.length ? 1 : 0}人 ・ ガッツ <b>${g}</b>枚` : `${total || list.length}枚${nOf.size ? `（${nOf.size}種類・名前順）` : ''}`}${court && g ? '（上が新しい順）' : ''}</p>
<div class="zl">${
    list
      .map(
        (i, n) =>
          `<details class="zr"><summary>${IMG[i.c.id] ? `<span class="pth" style="${imgCss(i.c.id)}"></span>` : ''}<span class="zt ${court && n === 0 ? 'k' : court ? 'g' : nOf.get(i.c.id)?.n > 1 ? 'k' : ''}">${court ? (n === 0 ? 'キャラ' : 'ガッツ') : nOf.get(i.c.id)?.n > 1 ? '×' + nOf.get(i.c.id).n : ''}</span><span><b>${esc(i.c.name)}</b><br><span class="mute">${esc(affsOf(i.c)[0] || '')} ${esc(stStr(i.c))}${(() => {
            const md =
              court && n === 0
                ? P.filter(k => pv(i, k) != null && (i.m[k] || i.fx[k] != null))
                    .map(k => PS[k] + pv(i, k))
                    .join(' ')
                : '';
            return md ? ' → いま ' + md : '';
          })()}</span></span></summary>${cardInfo(i.c)}</details>`,
      )
      .join('') || '<p class="mute">カードなし</p>'
  }</div><button value="x">閉じる</button>`);
}

/* ========== ゲーム描画 ========== */
const SL = [
  ['set', 'SET', 1, 1, 4],
  ['side0', 'SIDE', 2, 1, 2],
  ['center', 'CENTER', 3, 1, 2],
  ['side1', 'SIDE', 4, 1, 2],
  ['deck', 'DECK', 5, 2, 2],
  ['receive', 'RECEIVE', 2, 3, 2],
  ['toss', 'TOSS', 3, 3, 2],
  ['attack', 'ATTACK', 4, 3, 2],
  ['drop', 'DROP', 5, 4, 2],
  ['serve', 'SERVE', 3, 5, 2],
  ['event', 'EVENT', 4, 5, 2],
];
const SLK = {
  serve: 'sv',
  center: 'bl',
  side0: 'bl',
  side1: 'bl',
  receive: 'rc',
  toss: 'ts',
  attack: 'at',
};
function mini(i, k, cls = '') {
  const v = k ? pv(i, k) : null,
    up = k && ((i.m[k] || 0) > 0 || i.fx[k] != null);
  const im = IMG[i.c.id];
  return `<button class="mc ${cls}${im ? ' pic' : ''}" data-u="${i.u}"${cls.includes('stg') ? ' data-stg="1"' : ''}${im ? ` style="${imgCss(i.c.id)}" aria-label="${esc(i.c.name)}"` : ''}>${im ? '' : `<b>${esc(i.c.name)}</b>`}${k ? `<span class="big${up ? ' up' : ''}">${v == null ? '－' : v}</span>` : ''}</button>`;
}
function meIx() {
  if (G.online) return G.online.me;
  return modeOf(G.mode).view === 0 ? 0 : G.wait ? G.wait.who : G.turn;
}
function humanWait() {
  const w = G.wait;
  return w && !G.p[w.who].cpu && !onlineRemote(w.who) ? w : null;
}
function targets(ix = meIx()) {
  const w = humanWait();
  if (!w || w.who !== ix) return [];
  if (w.kind === 'mulligan') return ['deck'];
  if (w.kind === 'choose') return G.inc && G.inc.noBlock ? [] : ['center', 'side0', 'side1'];
  if (w.kind === 'appear') return w.area === 'block' ? ['center', 'side0', 'side1'] : [w.area];
  if (w.kind === 'free') {
    const p = G.p[w.who],
      t = [];
    if (p.hand.some(i => evPlayable(p, i))) t.push('event');
    const nx = NEXTA[G.phase];
    if (nx && p.hand.some(i => !validAppear(nx, [i]))) t.push(nx);
    return t;
  }
  return [];
}
function staged(ix = meIx()) {
  const w = humanWait();
  if (!w || w.kind !== 'appear' || w.who !== ix) return {};
  const p = G.p[w.who],
    s = G.sel.map(u => p.hand.find(i => i.u === u)).filter(Boolean);
  return w.area === 'block' ? { center: s[0], side0: s[1], side1: s[2] } : { [w.area]: s[0] };
}
/* プレイヤー ix に掛かっている「登場したら－X」（相手のスキル）を、下がるエリアごとにまとめた小さな札。
   相手のレシーブが－1されるなら相手のレシーブエリアに「レ-1」、アタックなら相手のアタックエリアに「ア-1」 */
const K2SLOT = { sv: 'serve', bl: 'center', rc: 'receive', ts: 'toss', at: 'attack' };
function debOn(ix) {
  const o = G.turn === ix ? G.cur.opp : G.p[ix].pend;
  const by = {};
  for (const d of (o && o.deb) || []) {
    if (d.set == null && !(d.n < 0)) continue;
    const slot =
      d.role === 'center' || d.role === 'block' ? 'center' : d.role === 'any' ? K2SLOT[d.k] : K2SLOT[ROLEP[d.role]] || K2SLOT[d.k];
    (by[slot] = by[slot] || []).push(d.set != null ? `${PS[d.k]}=${d.set}` : `${PS[d.k]}${d.n}`);
  }
  return by;
}
function debChip(ix, key) {
  const L = debOn(ix)[key];
  return L ? `<span class="dbf" title="登場したら（相手のスキル）">${esc(L.join(' '))}</span>` : '';
}
function slotInner(p, key, st) {
  const k = SLK[key];
  let inner = '',
    badge = '';
  if (key === 'set')
    inner = `<div class="stk set" aria-label="セットカード${p.set.length}枚">${'<div class="cb"></div>'.repeat(Math.min(3, p.set.length))}${p.set.length ? '' : '<span class="none">なし</span>'}<span class="cnum">${p.set.length}</span></div>`;
  else if (key === 'deck')
    inner = `<div class="stk deck" aria-label="デッキ${p.deck.length}枚">${p.deck.length ? '<div class="cb"></div>' : '<span class="none">なし</span>'}<span class="cnum">${p.deck.length}</span></div>`;
  else if (key === 'drop' || key === 'event') {
    const z = key === 'drop' ? p.drop : p.ev,
      t = topOf(z);
    inner = t ? mini(t, null) : '';
    if (z.length) badge = z.length;
  } else if (key === 'side0' || key === 'side1') {
    const s = p.court.sides[key === 'side0' ? 0 : 1];
    inner = st[key] ? mini(st[key], k, 'stg') : s ? mini(s, k) : '';
  } else {
    const a = p.court[key],
      t = topOf(a);
    inner = st[key] ? mini(st[key], k, 'stg') : t ? mini(t, k) : '';
    /* このエリアに登場すると下がる、相手のスキルの札（かつての"小さな巨人"に など） */
    inner += debChip(G.p.indexOf(p), key);
    /* キャラとガッツを合わせた枚数（ガッツがある時だけ） */
    if (a.length > 1) badge = a.length;
  }
  return { inner, badge };
}
function matHTML(ix, own) {
  const p = G.p[ix],
    opp = !own,
    tg = own ? targets(ix) : [],
    st = own ? staged(ix) : {};
  const R = (r, s) => (opp ? 8 - r - s : r);
  const live = G.wait && G.wait.who === ix && !G.over;
  let h = `<div class="frame" style="grid-row:${R(1, 4)}/span 4"></div>`;
  for (const [key, lab, c, r, s] of SL) {
    const { inner, badge } = slotInner(p, key, st),
      on = tg.includes(key);
    h += `<div class="slot${on ? ' tgt' : ''}" data-zone="${key}" data-p="${ix}"${own ? ' data-own="1"' : ''} style="grid-column:${opp ? 6 - c : c};grid-row:${R(r, s)}/span ${s}">${inner}${badge ? `<span class="gb">${badge}</span>` : ''}<span class="tab${on ? ' on' : ''}">${lab}</span></div>`;
  }
  /* プレイヤー表示（自分側はデッキの上、相手側は左上の空き）。場所が小さいので「P1」と名前だけ
     （デッキ名は決着の表示で出す。CPU戦の相手のデッキは試合中は秘密のため） */
  h += `<div class="plabel" style="grid-column:${opp ? 1 : 5};grid-row:${R(own ? 1 : 6, 1)}/span 1" title="${esc(p.deckName || '')}"><b>P${ix + 1}</b><span>${esc(p.name)}</span></div>`;
  const role = ix === G.server ? 'サーブ' : 'レシーブ';
  if (G.phase !== 'setup' || G.serverSet)
    h += `<div class="role" style="grid-column:${opp ? '4/span 2' : '1/span 2'};grid-row:${R(5, 2)}/span 2" aria-label="${p.name}は${role}側"><span>${role}</span></div>`;
  return `<div class="mat${opp ? ' top' : ''}${ix === 1 ? ' p2' : ''}${live ? ' act' : ''}">${h}</div>`;
}
function handCard(i, drag, ix0) {
  const c = i.c,
    ix = G.sel.indexOf(i.u);
  const w = humanWait();
  let ok = false;
  if (drag && w) {
    if (w.kind === 'choose')
      ok = c.type === 'char' && !(G.inc && G.inc.noBlock) && !validAppear('block', [i]);
    if (w.kind === 'appear') ok = c.type === 'char' && !validAppear(w.area, [i]);
    if (w.kind === 'free') ok = evPlayable(G.p[w.who], i) || handSkills(G.p[w.who]).includes(i);
  }
  const st =
    c.type === 'char'
      ? `<div class="st">${P.map(k => `<span><i>${PS[k]}</i><b>${c[k] == null ? '－' : c[k]}</b></span>`).join('')}</div>`
      : `<span class="sub">${esc(
          evPh(c)
            .map(p => PH[p])
            .join('/'),
        )}</span>`;
  /* [=ターン1] のカード：目印を付け、このターンにもう使ったら「使用済」にする */
  const t1 = skillsOf(c).some(sk => sk.turn1)
    ? G.turn === ix0 && (G.cur?.t1?.[c.name] || usedUp(i))
      ? `<span class="t1b used">ターン1 使用済${c.type === 'event' ? '・置くだけ' : ''}</span>`
      : '<span class="t1b">ターン1</span>'
    : '';
  if (IMG[c.id])
    return `<button class="hc pic${ix >= 0 ? ' sel' : ''}${ok ? ' can' : ''}" data-u="${i.u}" data-h="1"${drag ? ' data-drag="1"' : ''} style="${imgCss(c.id)}" aria-label="${esc(c.name)}">${t1}${c.type === 'char' ? pstHTML(c) : ''}</button>`;
  return `<button class="hc${c.type === 'event' ? ' ev' : ''}${ix >= 0 ? ' sel' : ''}${ok ? ' can' : ''}" data-u="${i.u}" data-h="1"${drag ? ' data-drag="1"' : ''}>${t1}<span class="nm">${esc(c.name)}</span><span class="sub">${c.type === 'event' ? 'イベント' : esc(c.pos)}${hasSkill(c) ? ' ★' : ''}</span>${st}</button>`;
}
const BALL = `<svg viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="24" fill="#fff" stroke="#111" stroke-width="2.5"/><path d="M26 2.5c-7 9-8 19-.5 23.5 9 1 17.5-4 22-12.5M25.5 26c-4 8-13 13.5-22 13M25.5 26c4.5 8 4.5 16-2.5 23.5" fill="none" stroke="#b9b9bf" stroke-width="2"/><path d="M12 8.5c3 7 9 13.5 13.5 17.5M49 30c-7 1.5-15.5-.5-23.5-4M8 41c6-1 13 3.5 17.5 8" fill="none" stroke="#e0242b" stroke-width="3.2" stroke-linecap="round" opacity=".55"/></svg>`;
const ballBadge = n => `<div class="vb" role="img" aria-label="手札${n}枚">${BALL}<b>${n}</b></div>`;
function showHand(ix) {
  if (G.online) return ix === G.online.me;
  if (G.mode === 'cpu') return ix === 0 || G.peek;
  if (G.mode === 'cvc') return true;
  if (isDuo()) {
    if (G.over) return true;
    /* 画面切り替え中は両方隠す。それ以外は、いま端末を持っている人の手札だけ */
    if (G.switchTo != null) return false;
    return G.holder === ix;
  }
  return !G.hide || ix === meIx();
}
const otHTML = () =>
  G.inc && G.inc.onetouch ? `<span class="pill">ワンタッチ −${G.inc.onetouch}</span>` : '';
function limHTML() {
  const o = G.cur && G.cur.opp;
  if (!o) return '';
  const R = {
      serve: 'サーブ',
      block: 'ブロック',
      receive: 'レシーブ',
      toss: 'トス',
      attack: 'アタック',
      center: 'センター',
      side: 'サイド',
      any: '全キャラ',
    },
    L = [];
  if ((o.nullRoles || []).length) L.push(o.nullRoles.map(x => R[x]).join('・') + 'のスキル無効');
  if ((o.nullHand || []).length) L.push('手札スキル無効');
  if ((o.evNull || []).length || (o.evBan || []).length)
    L.push(
      [...new Set([...(o.evNull || []), ...(o.evBan || [])])].map(x => PH[x]).join('・') + 'イベント無効',
    );
  if (o.noDoshat) L.push('ドシャット無効');
  if (o.noOnetouch) L.push('ワンタッチ無効');
  if (o.blockMax != null) L.push(`ブロック${o.blockMax}人まで`);
  if (o.noSkillHand) L.push('スキルで手札に加えられない');
  if (o.addDrop) L.push(`引く以外で手札に加えるたび${o.addDrop}枚ドロップ`);
  if (o.centerZero) L.push('センターのブロック0');
  if (o.lostDraw) L.push(`ロストすると相手は手札${o.lostDraw}枚まで引く`);
  /* 「次の相手のターン中、相手の〇〇キャラが登場するたび〜」：どのカードの効果で、何が下がるか */
  for (const d of o.deb || []) {
    /* 「Liの」「白鳥沢の」などの条件も出す（条件に合うキャラにだけ効く） */
    const fl = String(d.f || '')
      .replace(/^.*相手(?:の|が)/, '')
      .replace(/の?\s*$/, '')
      .trim();
    const who =
      (d.base ? `元々の${PN[d.base.k]}${d.base.n}${d.base.ge ? '以上' : '以下'}の` : '') +
      (fl ? fl + 'の' : '') +
      (d.role === 'any' ? 'キャラ' : d.role === 'center' ? 'センター' : PH[d.role] + 'キャラ');
    const what = d.set != null ? `${PN[d.k]}を${d.set}に` : `${PN[d.k]}${d.n < 0 ? '－' + -d.n : '＋' + d.n}`;
    L.push(`${d.src ? d.src + '：' : ''}${who}が登場したら${what}`);
  }
  if ((G.cur.selfNull || []).length) L.push('自分のスキル一部無効');
  /* 帯には件数と1つ目だけ（タップで全部を見られる） */
  return L.length
    ? `<span class="pill lim" data-g="lim" data-all="${esc(L.join(' / '))}">⚠ ${L.length > 1 ? L.length + '件：' : ''}${esc(L[0])}</span>`
    : '';
}
/* ネットの帯：いまのオフェンスポイントと、受ける側のディフェンスポイントを大きく表示 */
function netHTML() {
  const p = cp(),
    ph = G.phase,
    L = [];
  const big = (cls, label, n, note) =>
    `<span class="pill pts ${cls}">${label}<b>${n}</b>${note ? `<i>${note}</i>` : ''}</span>`;
  if (G.over || ph === 'setup')
    return `<div class="net"><span class="pill">第${G.setNo}セット</span></div>`;
  if (G.inc && ['start', 'block', 'draw', 'receive'].includes(ph)) {
    /* 相手のボールを受けている：受けるオフェンスと、いまのディフェンス */
    L.push(big('hot', `<span class="nm">${esc(p.name)}</span>が受ける`, G.inc.off, G.inc.lock ? '－されない' : ''));
    if (G.inc.via) L.push(`<span class="pill via">${esc(G.inc.via)}</span>`);
    /* キャラを出す前は、ディフェンスを出さない */
    const d = G.wait && G.wait.kind === 'appear' ? null : curDef();
    if (d != null)
      L.push(
        big(
          defOk(d, G.inc.off) ? 'win' : 'lose',
          ph === 'block' ? 'ブロック' : 'レシーブ',
          d,
          defOk(d, G.inc.off) ? 'OK' : d < G.inc.off ? '足りない' : `${G.cur.opp.blockFail}以下は失敗`,
        ),
      );
    if (G.inc.noBlock && ph === 'start') L.push('<span class="pill">ブロック不可</span>');
    if (G.inc.blockout != null) L.push(`<span class="pill">Bアウト${G.inc.blockout}</span>`);
  } else if (ph === 'serve' || ph === 'toss' || ph === 'attack') {
    /* 自分の攻撃を組み立て中：いまのオフェンスと内訳 */
    const ts = pv(topOf(p.court.toss), 'ts'),
      at = pv(topOf(p.court.attack), 'at'),
      add = G.cur.offAdd || 0;
    let n, note;
    if (G.cur.feint != null) ((n = G.cur.feint), (note = 'フェイント'));
    else if (ph === 'serve')
      ((n = curOff()), (note = add ? `サーブ${n - add}${add > 0 ? '+' : ''}${add}` : ''));
    else if (ph === 'toss') ((n = (ts || 0) + add), (note = 'トスのみ'));
    else ((n = curOff()), (note = `ト${ts || 0}+ア${at || 0}${add ? (add > 0 ? '+' : '') + add : ''}`));
    L.push(big('hot', `${esc(p.name)}のオフェンス`, n, note));
  } else L.push(`<span class="pill">第${G.setNo}セット</span>`);
  return `<div class="net">${L.join('')}${otHTML()}${limHTML()}</div>`;
}
/* オンライン対戦：相手がいま何を選んでいるか */
function remoteWhat(w) {
  if (G.busy) return 'スキルを処理しています';
  if (w.kind === 'servechoice') return 'サーブ権を取るか選んでいます';
  if (w.kind === 'mulligan') return '手札を引き直すか選んでいます';
  if (w.kind === 'choose') return `オフェンス ${G.inc ? G.inc.off : ''} をレシーブするかブロックするか選んでいます`;
  if (w.kind === 'appear') return `${AN[w.area] || ''}エリアに出すキャラを選んでいます`;
  if (w.kind === 'free') return 'イベントやスキルを使うか考えています';
  return '考えています';
}
function actHTML() {
  if (G.online && G.online.ended)
    return `<div class="banner"><h3>${esc(G.online.ended)}</h3><div class="btns jc"><button class="hot" data-g="exit">ホームへ戻る</button></div></div>`;
  if (G.over) {
    /* オンライン対戦は「もう一度」なし（もう一度遊ぶ時は、ルームを作り直す） */
    return `<div class="banner"><h3>${esc(winLabel(G.over.winner))}の勝利</h3><div class="btns jc">${G.online ? '' : '<button class="hot" data-g="again">もう一度</button>'}<button data-g="exit">ホームへ戻る</button></div></div>`;
  }
  const w = G.wait;
  if (!w) return '';
  const p = G.p[w.who];
  if (G.busy)
    return `<div class="q">${p.cpu ? esc(p.name) + ' が' : ''}スキルを処理中…</div><div class="btns"><button disabled>処理中</button><button data-g="menu">ログ</button></div>`;
  if (onlineRemote(w.who))
    return `<div class="q opq"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span>${esc(p.name)} が${remoteWhat(w)}<span>相手の番</span></div><div class="btns"><button disabled>待機中</button><button data-g="menu">ログ</button></div>`;
  if (p.cpu && G.mode === 'cvc')
    return `<div class="q">${esc(p.name)} が考えています…<span>${G.pause ? '一時停止中' : G.fast ? '速い' : 'ふつう'}</span></div><div class="btns"><button class="hot" data-g="pause">${G.pause ? '▶ 再開' : '⏸ 一時停止'}</button><button data-g="speed">${G.fast ? 'ふつうの速さ' : '速くする'}</button><button data-g="menu">ログ</button></div>`;
  if (p.cpu)
    return `<div class="q">CPU が考えています…</div><div class="btns"><button disabled>待機中</button></div>`;
  const who = modeOf(G.mode).named ? `${esc(p.name)}：` : '';
  const sel = G.sel.map(u => p.hand.find(i => i.u === u)).filter(Boolean);
  const info = sel.length === 1 ? `<button data-g="info">ⓘ 詳細</button>` : '';
  if (w.kind === 'servechoice')
    return `<div class="q">${who}サーブ権を取りますか？</div><div class="btns"><button class="hot" data-a="servechoice" data-v="1">サーブ権を取る</button><button data-a="servechoice" data-v="0">相手に渡す</button><button class="dkname" data-g="recipe" title="タップでデッキレシピ">${esc(deckLabel(p))}</button></div>`;
  if (w.kind === 'mulligan')
    return `<div class="q">${who}引き直すカードをDECKへ（1度だけ）<span>${sel.length}枚選択</span></div><div class="btns"><button class="hot" data-a="mull">${sel.length ? sel.length + '枚を引き直す' : 'このまま始める'}</button>${info}</div>`;
  if (w.kind === 'choose') {
    const nb = G.inc && G.inc.noBlock;
    return `<div class="q">${who}オフェンス ${G.inc.off} をどう受ける？<span>${nb ? '' : 'ブロックはキャラをスワイプ'}</span></div><div class="btns"><button class="hot" data-a="choose" data-v="receive">レシーブ（1枚引く）</button><button class="pri" data-a="choose" data-v="block"${nb ? ' disabled' : ''}>ブロック${nb ? '（不可）' : ''}</button></div>`;
  }
  if (w.kind === 'appear') {
    const err = validAppear(w.area, sel),
      any = canAppear(w.area);
    const q = {
      serve: 'キャラ1枚を SERVE へ',
      block: '1〜3枚を CENTER→SIDE へ',
      receive: 'キャラ1枚を RECEIVE へ',
      toss: 'キャラ1枚を TOSS へ',
      attack: 'キャラ1枚を ATTACK へ',
    }[w.area];
    let pvw = '';
    if (sel.length && !err) {
      if (w.area === 'block') pvw = `${sel.reduce((s, i) => s + pv(i, 'bl'), 0)} vs ${G.inc.off}`;
      if (w.area === 'receive') pvw = `${pv(sel[0], 'rc')} vs ${G.inc.off}`;
    } else if (sel.length && err) pvw = `<b class="bad">${esc(err)}</b>`;
    else if (G.inc && (w.area === 'receive' || w.area === 'block')) pvw = `相手 ${G.inc.off}`;
    return `<div class="q">${who}${PH[w.area]}：${q}<span>${pvw}</span></div><div class="btns">${sel.length ? `<button class="hot" data-a="appear"${err ? ' disabled' : ''}>${w.area === 'block' ? 'ブロック確定' : '登場'}</button>` : ''}${info}${any ? '' : '<span class="bad">出せるカードなし</span>'}<button class="ng" data-a="noappear">出さない（ロスト）</button></div>`;
  }
  if (w.kind === 'free') {
    const ph = G.phase,
      evs = p.hand.filter(i => evPlayable(p, i)),
      hs = handSkills(p),
      ts = trigSkills(p);
    let pvw = '',
      nxt = '次へ';
    const off = G.inc ? G.inc.off : 0;
    if (ph === 'block' || ph === 'receive') {
      const d = curDef();
      const ok = defOk(d, off);
      pvw = `<b class="${ok ? 'ok' : 'bad'}">${d} vs ${off} ${ok ? '成功' : d < off ? '失敗' : `失敗（${G.cur.opp.blockFail}以下は失敗）`}</b>`;
      nxt = 'ジャッジ';
    }
    if (ph === 'serve' || ph === 'attack') {
      pvw = `オフェンス ${G.cur.feint != null ? G.cur.feint + '（フェイント）' : curOff()}`;
      nxt = ph === 'attack' ? 'アタック確定' : 'サーブ確定';
    }
    if (ph === 'draw') {
      pvw = `次 レシーブ vs ${off}`;
      nxt = 'レシーブへ';
    }
    if (ph === 'toss') {
      pvw = `トス ${pv(topOf(p.court.toss), 'ts')}`;
      nxt = 'アタックへ';
    }
    return `<div class="q">${who}${PH[ph]}フェイズ<span>${pvw}</span></div><div class="btns"><button class="hot" data-a="pass">${nxt} ▶</button>${evs.map(i => `<button data-a="event" data-v="${i.u}">🎴${esc(i.c.name)}${evSkillOk(i) ? '' : '（置くだけ）'}</button>`).join('')}${hs.map(i => `<button data-a="hskill" data-v="${i.u}" title="手札から使うスキル">✋${esc(i.c.name)}</button>`).join('')}${ts.map(i => `<button data-a="tskill" data-v="${i.u}" title="${esc(skillsOf(i.c)[0].trigger)}">⚡${esc(i.c.name)}</button>`).join('')}${info}<button data-g="menu">手動調整</button><button class="ng" data-a="lost">ロスト</button></div>`;
  }
  return '';
}
const dots = n => '●'.repeat(n) + '○'.repeat(Math.max(0, 3 - n));
/* スコアボード（up：上側のプレイヤー、bot：下側のプレイヤー） */
function sbHTML(up, bot) {
  const T = G.p[up],
    B = G.p[bot];
  return `<div class="sb"><button class="menu" data-g="menu" aria-label="メニュー">≡</button><div class="pn">${esc(T.name)} <span class="dots">${dots(T.taken)}</span></div><div class="mid"><b>${T.taken}−${B.taken}</b>${G.over ? '試合終了' : esc(G.phase === 'start' ? 'スタート' : PH[G.phase] || '準備')}</div><div class="pn r"><span class="dots">${dots(B.taken)}</span> ${esc(B.name)}</div></div>`;
}
/* 手札（見せない時は裏向き） */
const handHTML = (ix, drag) =>
  showHand(ix)
    ? G.p[ix].hand.map(i => handCard(i, drag, ix)).join('')
    : G.p[ix].hand.map(() => '<div class="back"></div>').join('');
/* 直近のできごと（ログを開かなくても、いま何が起きたかわかるように操作欄の上に2行だけ出す）
   前回の描画より後に増えた行は「new」で少し目立たせる。タップでログを開く */
let recentSeen = 0;
function recentHTML() {
  if (!G || !G.log.length) return '';
  if (recentSeen > G.log.length) recentSeen = 0;
  const rows = [];
  const nRows = G.online ? 3 : 2; /* オンライン対戦は相手の動きを追いやすいよう3行 */
  for (let k = G.log.length - 1; k >= 0 && rows.length < nRows; k--)
    if (!G.log[k].h) rows.unshift(`<div class="${k >= recentSeen ? 'new' : ''}">${esc(G.log[k].t)}</div>`);
  recentSeen = G.log.length;
  if (!rows.length) return '';
  /* 2人対面ではログ欄がないので、タップできない表示だけにする */
  return isDuo()
    ? `<div class="recent">${rows.join('')}</div>`
    : `<button type="button" class="recent" data-g="log" aria-label="直近のできごと（タップでログを開く）">${rows.join('')}</button>`;
}
/* 操作バーの中身。「戻る」は、ほかのボタンと離して、いつもログの右下に出す（押しまちがいを防ぐ） */
function actBarInner() {
  const un = canUndo() && (humanWait() || G.over) ? '<button data-g="undo" class="undo">↶ 戻る</button>' : '',
    log = recentHTML();
  return (log || un ? `<div class="rcw">${log}${un}</div>` : '') + actHTML();
}
function renderGame() {
  const el = $('#game');
  if (!G) {
    el.innerHTML = '<p>試合がありません。</p><button data-view="play">ホームへ戻る</button>';
    return;
  }
  el.classList.toggle('duo', isDuo());
  learnTick();
  if (!G.tut) playTick();
  /* オンライン対戦の親：描きなおすたびに、子の端末へいまの盤面を送る */
  if (G.online && G.online.role === 'host') Online.queueState();
  if (isDuo()) {
    renderDuo(el);
    return markHand(el);
  }
  const me = meIx(),
    op = me ^ 1,
    P1 = G.p[op];
  const hw = humanWait(),
    canDrag = !!hw && hw.who === me;
  const opHand = showHand(op)
    ? P1.hand.map(i => `<div class="tiny">${esc(i.c.name)}</div>`).join('')
    : P1.hand.map(() => '<div class="back"></div>').join('');
  el.innerHTML = `${sbHTML(op, me)}
<div class="hrow op">${ballBadge(P1.hand.length)}<div class="hand">${opHand}</div><button class="logbtn${G.showLog ? ' on' : ''}" data-g="log" aria-label="ログ">ログ</button>${
    G.showLog ? `<div class="logp" id="logp">${logHTML(120)}</div>` : ''
  }</div>
${matHTML(op, false)}${netHTML()}${matHTML(me, true)}
<div class="hrow me">${ballBadge(G.p[me].hand.length)}<div class="hand">${handHTML(me, canDrag)}</div></div>
${clockHTML()}<div class="actbar">${actBarInner()}</div>${winHTML()}`;
  if (G.online) Online.paint();
  fitHands();
  markFresh(el, op, hw);
  markHand(el);
  const lp = $('#logp');
  if (lp) lp.scrollTop = lp.scrollHeight;
  if (G.tut) Coach.draw();
}
/* 相手（CPU・オンラインの相手）が新しく場に出したカードを光らせる。
   オンライン対戦では、相手の番から自分の番にかわった時に操作欄も光らせる */
let freshG = null,
  freshSeen = new Set(),
  freshAt = new Map(),
  freshMine = false;
function markFresh(el, op, hw) {
  const bs = [...el.querySelectorAll('.mat.top [data-u]')],
    t = Date.now();
  if (freshG !== G) {
    freshG = G;
    freshSeen = new Set(bs.map(b => b.dataset.u));
    freshAt = new Map();
    freshMine = !!hw;
    return;
  }
  for (const b of bs) if (!freshSeen.has(b.dataset.u)) freshAt.set(b.dataset.u, t);
  freshSeen = new Set(bs.map(b => b.dataset.u));
  /* 描きなおしても光り続けるように、出てからの時間だけ進めた所から再生する */
  for (const b of bs) {
    const at = freshAt.get(b.dataset.u);
    if (at == null) continue;
    if (t - at > 1800) freshAt.delete(b.dataset.u);
    else {
      b.classList.add('fresh');
      b.style.animationDelay = -(t - at) + 'ms';
    }
  }
  const mine = !!hw;
  if (G.online && mine && !freshMine) {
    const ab = el.querySelector('.actbar');
    if (ab) ab.classList.add('turnflash');
  }
  freshMine = mine;
}
/* 手札が増えた・減った時は、スキルの処理の途中でもすぐ描きなおす（引く・ドロップするなどの処理から呼ばれる）。
   前に描いた時と手札が同じなら何もしない。CPUの先読み（裏の試合）では描かない */
let handT = null,
  handSig = '',
  handG = null,
  handSeen = new Set(),
  handAt = new Map(),
  handN = [];
const handKey = () => G.p.map(p => p.hand.map(i => i.u).join()).join('/');
function handSoon() {
  if (SIM || CPU_DRY || handT || view !== 'game' || window.selfTestBusy) return;
  handT = setTimeout(() => {
    handT = null;
    if (G && !SIM && !CPU_DRY && view === 'game' && handSig !== handKey()) renderGame();
  }, 0);
}
/* 手札に新しく入ったカードを光らせ、枚数が変わったら枚数の表示も動かす */
function markHand(el) {
  const t = Date.now(),
    ns = G.p.map(p => p.hand.length),
    us = new Set(G.p.flatMap(p => p.hand.map(i => String(i.u))));
  handSig = handKey();
  if (handG && handG.p.length && sameGame(handG)) {
    for (const u of us) if (!handSeen.has(u)) handAt.set(u, t);
    ns.forEach((n, ix) => n !== handN[ix] && handAt.set('n' + ix, t));
  } else handAt = new Map();
  handG = G;
  handSeen = us;
  handN = ns;
  /* 描きなおしても続きから動くように、変わってからの時間だけ進めた所から再生する */
  const play = (b, k, cls) => {
    const at = handAt.get(k);
    if (at == null || !b) return;
    if (t - at > 1600) return void handAt.delete(k);
    b.classList.add(cls);
    b.style.animationDelay = -(t - at) + 'ms';
  };
  el.querySelectorAll('.hrow.me .hc').forEach(b => play(b, b.dataset.u, 'newc'));
  for (const ix of [0, 1]) play(handRow(ix, el)?.querySelector('.vb'), 'n' + ix, 'chg');
}
/* 同じ試合の続きか（オンライン対戦の子は、盤面が届くたびに G が新しくなる） */
const sameGame = g => g === G || (!!g.online && !!G.online);
/* その人の手札の行 */
function handRow(ix, el = $('#game')) {
  if (isDuo()) return el.querySelector(ix === 1 ? '.duoTop .hrow.me' : '.duoBot .hrow.me');
  return el.querySelector(ix === meIx() ? '.hrow.me' : '.hrow.op');
}
/* 選ぶ画面を、選ぶ人の手札にかぶらない所に出す（手札は暗くしない）。場所が足りない時はいつもの真ん中 */
function placePick(who) {
  dlg.classList.remove('byhand');
  if (!G || view !== 'game' || !dlg.open || !showHand(who)) return;
  const row = handRow(who);
  if (!row || !row.classList.contains('me')) return;
  const r = row.getBoundingClientRect(),
    W = innerWidth,
    H = innerHeight,
    g = 8;
  let box;
  if (r.left > W * 0.4) box = [g, g, r.left - g, H - g]; /* 横長の画面：手札は右の列 */
  else if (flipFor(who)) box = [0, r.bottom + g, W, H - g]; /* 2人対面の上側 */
  else box = [0, g, W, r.top - g];
  const [x0, y0, x1, y1] = box.map(Math.round);
  if (x1 - x0 < 300 || y1 - y0 < 300) return;
  const st = dlg.style,
    q = [r.left - 4, r.top - 4, r.right + 4, r.bottom + 4].map(n => Math.round(n) + 'px');
  st.setProperty('--pk-in', `${y0}px ${W - x1}px ${H - y1}px ${x0}px`);
  st.setProperty('--pk-h', y1 - y0 + 'px');
  st.setProperty('--pk-w', x1 - x0 - 2 * g + 'px');
  st.setProperty(
    '--pk-hole',
    `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${q[0]} ${q[1]}, ${q[2]} ${q[1]}, ${q[2]} ${q[3]}, ${q[0]} ${q[3]}, ${q[0]} ${q[1]})`,
  );
  dlg.classList.add('byhand');
  pickWho = who;
}
let pickWho = 0;
/* 2人対面：操作する人が変わる時の「画面切り替え」（OKを押すまで両方の手札は隠す） */
function switchHTML() {
  if (G.switchTo == null || G.over || G.picking) return '';
  const n = esc(G.p[G.switchTo].name),
    o = esc(G.p[G.switchTo ^ 1].name);
  return `<div class="winov" role="dialog" aria-label="画面切り替え"><div class="wincard"${G.switchTo === 1 ? ' style="rotate:180deg"' : ''}><span class="wt">画面切り替え</span><b>${n} の番です</b><span class="sw">${o} は画面を見ないでね。<br>${n} が OK を押すと、手札が表示されます。</span><div class="btns"><button class="hot" data-g="swok">OK</button></div></div></div>`;
}
/* 決着の大きな表示（「盤面を見る」で閉じられる） */
function winHTML() {
  if (G.online && G.online.ended && !G.hideWin)
    return `<div class="winov" role="dialog" aria-label="対戦終了"><div class="wincard"><span class="wt">対戦終了</span><b>${esc(G.online.ended)}</b><div class="btns"><button class="hot" data-g="exit">ホームへ戻る</button><button data-g="seeboard">盤面を見る</button></div></div></div>`;
  if (!G.over || G.hideWin) return '';
  const w = G.over.winner,
    W = G.p[w],
    L = G.p[w ^ 1],
    who = winLabel(w),
    msg = `<span class="wt">試合終了</span><b>${esc(who)}の勝利！</b><span class="ws">${W.taken} − ${L.taken}</span>`;
  return `<div class="winov" role="dialog" aria-label="${esc(who)}の勝利"><div class="wincard">${isDuo() ? `<div class="wflip">${msg}</div>` : ''}${msg}<div class="btns">${G.online ? '' : '<button class="hot" data-g="again">もう一度</button>'}<button data-g="exit"${G.online ? ' class="hot"' : ''}>ホームへ戻る</button><button data-g="seeboard">盤面を見る</button>${canUndo() ? '<button data-g="undo" class="undo">↶ 一手戻る</button>' : ''}</div></div></div>`;
}
/* ロストした時に「LOST！」を大きく出す（試合画面を見ている時だけ。先読み中は出さない） */
function lostFlash(ix) {
  if (G && G.online && G.online.role === 'host') Online.send({ t: 'fx', k: 'lost', ix });
  if (SIM || view !== 'game' || window.selfTestBusy) return Promise.resolve();
  document.querySelector('.lostfx')?.remove();
  const d = document.createElement('div');
  d.className = 'lostfx' + (isDuo() && ix === 1 ? ' flip' : '');
  d.setAttribute('aria-live', 'assertive');
  d.innerHTML = `<div><b>LOST！</b><span>${esc(winLabel(ix).replace(/（.*）$/, ''))}</span></div>`;
  d.addEventListener('animationend', () => d.remove());
  document.body.appendChild(d);
  return new Promise(r => setTimeout(r, 1100));
}
/* 「P2（青葉城西_14）」。名前が「P2」以外なら「P2 たなか（青葉城西_14）」 */
function winLabel(ix) {
  const p = G.p[ix],
    tag = 'P' + (ix + 1);
  return `${tag}${p.name && p.name !== tag ? ' ' + p.name : ''}（${p.deckName || ''}）`;
}
/* 2人対面：下がP1、上がP2（上側は180度回転）。操作していない側の手札は裏向き */
function renderDuo(el) {
  const hw = humanWait();
  const side = ix => {
    const p = G.p[ix],
      my = !G.over && !!hw && hw.who === ix && G.holder === ix && G.switchTo == null,
      live = G.over || my;
    const bar = live
      ? actBarInner()
      : `<div class="q">${esc(p.name)}：相手の番です<span>手札は隠しています</span></div>`;
    return `${matHTML(ix, true)}<div class="hrow me">${ballBadge(p.hand.length)}<div class="hand">${handHTML(ix, my)}</div></div><div class="actbar${live ? '' : ' idle'}">${bar}</div>`;
  };
  el.innerHTML = `<div class="duoTop">${side(1)}</div>${sbHTML(1, 0)}${netHTML()}<div class="duoBot">${side(0)}</div>${winHTML()}${switchHTML()}`;
  fitHands();
}
/* ログをターンごとのまとまりで表示 */
function logHTML(n) {
  let h = '',
    open = false;
  for (const l of G.log.slice(-n)) {
    if (l.h) {
      if (open) h += '</div>';
      h += `<div class="lt"><div class="lh${l.p === 1 ? ' p2' : ''}">${esc(l.t)}</div>`;
      open = true;
    } else h += `<div class="ll${l.s ? ' s' : ''}">${esc(l.t)}</div>`;
  }
  return h + (open ? '</div>' : '');
}
function fitHands() {
  document.querySelectorAll('#game .hand').forEach(h => {
    const cs = [...h.children];
    if (!cs.length) return;
    const W = h.clientWidth,
      cw = cs[0].offsetWidth,
      n = cs.length,
      gap = 4;
    let step = cw + gap;
    if (n > 1 && n * cw + (n - 1) * gap > W) step = (W - cw) / (n - 1);
    cs.forEach((c, i) => (c.style.marginLeft = i ? step - cw + 'px' : '0'));
  });
}
window.addEventListener('resize', () => {
  if (view === 'game') fitHands();
  if (G && G.picking && dlg.classList.contains('byhand')) placePick(pickWho);
});
function menuDlg() {
  const w = humanWait(),
    lock = !!G.tut && Tutor.lock(), // チュートリアルの台本の途中
    free = w && w.kind === 'free' && !lock;
  openDlg(`<h3>メニュー</h3>
${free ? `<div><b>手動調整</b>（自動処理されないスキル用）<div class="man mt6"><button type="button" data-m="off+">自オフェンス＋1</button><button type="button" data-m="off-">自オフェンス－1</button><button type="button" data-m="def+">自ディフェンス＋1</button><button type="button" data-m="def-">自ディフェンス－1</button>${G.inc ? '<button type="button" data-m="inc+">受けるボール＋1</button><button type="button" data-m="inc-">受けるボール－1</button>' : ''}<button type="button" data-m="draw">1枚引く</button><button type="button" data-m="salv">ドロップ一番上→手札</button></div>
<div class="mute fs13 mt6">カードを動かす</div><div class="man mt4"><button type="button" data-mv="hand">手札のカード →</button><button type="button" data-mv="">ほかの場所のカード →</button>${ALLA.filter(a => mzCards(G.p[w.who], 'g:' + a).length)
          .map(a => `<button type="button" data-mv="g:${a}" data-mvd="drop">${AN[a]}のガッツ1枚→ドロップ</button>`)
          .join('')}</div></div>` : ''}
<div class="row">${G.mode === 'hot' ? `<label class="row"><input type="checkbox" id="ghide"${G.hide ? ' checked' : ''}>相手側の手札を隠す</label>` : G.mode !== 'cpu' ? '' : `<label class="row"><input type="checkbox" id="gpeek"${G.peek ? ' checked' : ''}>CPUの手札を見る</label>`}</div>
<b>ログ</b><div class="log" id="glog">${logHTML(250)}</div>
<div class="row"><button value="x" class="pri">閉じる</button><button type="button" id="gexit">ホームへ戻る</button>${G.over || G.mode === 'cvc' || lock ? '' : '<button type="button" class="ng" id="gresign">投了</button>'}</div>`);
  const lg = $('#glog');
  if (lg) lg.scrollTop = lg.scrollHeight;
  dlgf.querySelectorAll('[data-m]').forEach(
    b =>
      (b.onclick = () => {
        manual(b.dataset.m);
        dlg.close();
      }),
  );
  dlgf.querySelectorAll('[data-mv]').forEach(
    b =>
      (b.onclick = () => {
        dlg.close();
        manualMove(b.dataset.mv || null, b.dataset.mvd || null);
      }),
  );
  const hd = $('#ghide'),
    pk = $('#gpeek');
  if (hd)
    hd.onchange = () => {
      G.hide = hd.checked;
      renderGame();
    };
  if (pk)
    pk.onchange = () => {
      G.peek = pk.checked;
      renderGame();
    };
  $('#gexit').onclick = () => {
    dlg.close();
    show('play');
  };
  const rs = $('#gresign');
  if (rs)
    rs.onclick = () => {
      if (onlineChild()) {
        dlg.close();
        return Online.send({ t: 'resign' });
      }
      const me = meIx();
      G.over = { winner: me ^ 1, why: '投了' };
      G.wait = null;
      log(`${G.p[me].name} 投了。${G.p[me ^ 1].name} の勝利`, 1);
      dlg.close();
      renderGame();
    };
}

let toastT;
function toast(m) {
  if (G && G.online && G.online.role === 'host') Online.fwdToast(m);
  let t = $('.toast');
  if (!t) {
    t = document.createElement('div');
    t.className = 'toast';
    document.body.appendChild(t);
  }
  t.textContent = m;
  t.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => (t.hidden = true), 2000);
}
