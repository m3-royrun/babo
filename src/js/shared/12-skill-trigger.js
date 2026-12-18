/* バボカ!!BREAK 対戦シミュレーター — 12-skill-trigger.js
 * スキルの発動：手札から使うスキル・誘発（〜した時）・同時に発生したスキルの処理
 * ほかのファイルとは、トップレベルの変数・関数で共有しています（index.html に書いた順で読み込みます） */

/* その場で使えるスキル（手札から・コートのキャラ） */
function skillNull(i) {
  const p = G.p.find(q => allCourt(q).includes(i));
  if (p && p === cp()) {
    const x = courtTops(p).find(t => t.i === i),
      r = (G.cur.opp && G.cur.opp.nullRoles) || [];
    if (
      x &&
      (r.includes('any') ||
        r.includes(x.role) ||
        (x.center && r.includes('center')) ||
        (x.side && r.includes('side')))
    )
      return true;
  }
  return (G.cur.selfNull || []).some(f => fMatch(i.c, f));
}
/* 「このターン中、自分は「…」のスキルを使えない」の対象か */
const usedUp = i => (G.cur.noUse || []).some(n => sameName(n, i.c.name));
function evPlayable(p, i) {
  if (i.c.type !== 'event' || G.turn !== G.p.indexOf(p)) return false;
  const ph = evPh(i.c);
  if (!ph.includes(G.phase)) return false;
  if ((G.cur.opp.evBan || []).some(x => ph.includes(x))) return false;
  return true;
}
/* イベントのスキルを使えるか。[=ターン1] の2枚目や「このターン中、スキルを使えない」カードは、
   プレイしてイベントエリアに置くことはできるが、スキルは使えない */
function evSkillOk(i) {
  const sk = skillsOf(i.c)[0];
  return !(sk && sk.turn1 && G.cur.t1?.[i.c.name]) && !usedUp(i);
}
function handSkills(p) {
  return p.hand.filter(i => {
    const sk = skillsOf(i.c)[0];
    return (
      sk &&
      sk.kind === 'hand' &&
      sk.phases.includes(G.phase) &&
      !(sk.turn1 && G.cur.t1?.[i.c.name]) &&
      !usedUp(i) &&
      !(G.cur.opp.nullHand || []).includes(G.phase)
    );
  });
}
function trigSkills(p) {
  return courtTops(p)
    .map(x => x.i)
    .filter(i => {
      const sk = skillsOf(i.c)[0];
      return (
        sk &&
        sk.kind === 'trig' &&
        sk.trigger &&
        !trigParse(sk) &&
        selfRoleOk(i, sk) &&
        !G.cur.used['tr' + i.u] &&
        !skillNull(i)
      );
    });
}
async function afterSk(ctx) {
  const a = ctx.after;
  if (!a) return false;
  const p = ctx.p;
  if (a.t === 'onetouch' && G.phase === 'block') {
    const d = curDef(),
      o = G.inc.off,
      lock = !!G.inc.lock;
    if (
      !(await ask2(
        ctx.pi,
        `ワンタッチ${a.n}を使いますか？（いまのブロック ${d} vs オフェンス ${o}）${lock ? '\n※相手の効果でオフェンスは－されません' : ''}`,
        lock ? 'ワンタッチ（オフェンスはそのままでドローへ）' : `ワンタッチ（オフェンス−${a.n}してドローへ）`,
        `使わずにブロックで勝負`,
        d < o,
      ))
    ) {
      log(`${p.name}：ワンタッチを使わずブロックで勝負`);
      return false;
    }
    if (lock) log(`ワンタッチ${a.n}：相手のオフェンスは－されない（${G.inc.off}のまま）。ドローフェイズへ`);
    else {
      G.inc.off -= a.n;
      G.inc.onetouch = (G.inc.onetouch || 0) + a.n;
      log(`ワンタッチ${a.n}：相手のオフェンス－${a.n}（→${G.inc.off}）。ドローフェイズへ`);
    }
    dropSides(p);
    G.phase = 'draw';
    if (!G.cur.opp.noDrawHand && draw(p, 1)) log(`${p.name}：レシーブドロー`);
    G.busy = false;
    ask(G.turn, 'free');
    return true;
  }
  if (a.t === 'todraw' && G.phase === 'block') {
    log('ブロックフェイズを終了し、ドローフェイズへ');
    dropSides(p);
    G.phase = 'draw';
    if (!G.cur.opp.noDrawHand && draw(p, 1)) log(`${p.name}：レシーブドロー`);
    G.busy = false;
    ask(G.turn, 'free');
    return true;
  }
  if (a.t === 'two') {
    log(`ツーアタック${a.n}：オフェンス ${a.n}、相手は次のターンブロック不可`);
    G.busy = false;
    endTurn(a.n, { noBlock: true });
    return true;
  }
  return false;
}
async function useHand(i) {
  const p = cp(),
    sk = skillsOf(i.c)[0];
  G.cur.t1[i.c.name] = sk.turn1 ? 1 : 0;
  G.busy = true;
  renderGame();
  log(`${p.name}：手札の「${i.c.name}」のスキル`);
  const ctx0 = { pi: G.turn, p, op: G.p[G.turn ^ 1], self: i, sk, paid: [], last: [], revealed: [] };
  const ct = normT(sk.cost || '');
  if (/手札からこのカードをドロップ/.test(ct)) moveTo([i], p.drop);
  else if (/手札からこのカードを(?:自分の)?イベントエリアに置/.test(ct)) moveTo([i], p.ev);
  else if (ct) {
    const c = costOf(ctx0, ct);
    if (!c || !c.can) {
      toast('コストを払えません');
      G.busy = false;
      return ask(G.turn, 'free');
    }
    await c.pay();
  }
  const ctx = await runSkill(G.turn, sk, i, { paid: ctx0.paid });
  if (await afterSk(ctx)) return;
  if (await resolvePend()) return;
  G.busy = false;
  ask(G.turn, 'free');
}
async function useTrig(i) {
  const p = cp(),
    sk = skillsOf(i.c)[0];
  G.cur.used['tr' + i.u] = 1;
  G.busy = true;
  renderGame();
  log(`${p.name}：「${i.c.name}」のスキル（${sk.trigger}）`);
  const ctx = await runSkill(G.turn, sk, i);
  if (await afterSk(ctx)) return;
  if (await resolvePend()) return;
  G.busy = false;
  ask(G.turn, 'free');
}
/* 「〜が登場した時」の誘発条件を読む（読めない文は null → 手動の⚡ボタン） */
function trigParse(sk) {
  if (!sk || sk.kind !== 'trig' || !sk.trigger) return null;
  const t = normT(sk.trigger);
  if (/^このキャラが登場した時$/.test(t)) return { self: true };
  let o = t.match(rx`^この(${RX_P})キャラの上に(.*?)(?:キャラ)?が登場した時$`);
  if (o) return { onTop: true, area: ROLEK[o[1]], f: o[2] };
  o = t.match(rx`^(?:自分の(${RX_PH})フェイズ中、)?自分の手札から(.*?)イベントカードがプレイされた時$`);
  if (o) return { evPlay: true, phase: o[1] ? PHK[o[1]] : null, f: o[2] };
  /* 自分の「超インナークロス!!!」がプレイされた時 */
  o = t.match(/^自分の(?:手札から)?(「.+?」)がプレイされた時$/);
  if (o) return { evPlay: true, phase: null, f: o[1] };
  /* このキャラが「日向 翔陽」の上に登場した時 */
  o = t.match(/^このキャラが(.+?)の上に登場した時$/);
  if (o) return { self: true, below: o[1].replace(/キャラの?/g, ' ') };
  /* 自分のブロックエリアかアタックエリアに「百沢 雄大」が登場した時／自分の手札からアタックエリアに〜 */
  o = t.match(
    rx`^自分の(手札から)?((?:(?:${RX_P})エリアか)*(?:${RX_P})エリア)に(.+?)(?:キャラ)?が登場した時$`,
  );
  if (o)
    return { hand: !!o[1], f: o[3], roles: [...o[2].matchAll(rxg`(${RX_P})エリア`)].map(x => ROLEK[x[1]]) };
  const m = t.match(rx`^(?:自分の)?(手札から)?(.*?)(?:(${RX_P})キャラ|キャラ)が登場した時$`);
  if (!m || /相手/.test(m[2])) return null;
  return { hand: !!m[1], f: m[2], role: m[3] ? ROLEK[m[3]] : null };
}
/* スキル文の頭にある「このキャラが〇〇キャラか〇〇キャラの場合」を読む（なければ null）。管理者用の点検（03-ui-common.js）でも使う */
const selfRoleCond = sk =>
  normT(sk && sk.body).match(
    rx`^(?:[^。]*?で、)?このキャラが((?:(?:${RX_P})キャラか)*(?:${RX_P})キャラ)の場合`,
  );
/* その条件を満たしているか（満たさないなら発動の候補に出さない） */
function selfRoleOk(i, sk) {
  const m = selfRoleCond(sk);
  if (!m) return true;
  const roles = [...m[1].matchAll(rxg`(${RX_P})`)].map(x => ROLEK[x[1]]);
  return G.p.some(q => courtTops(q).some(t => t.i === i && roles.includes(t.role)));
}
function trigHits(tp, owner, ev) {
  if (tp.evPlay) return false;
  if (tp.self && tp.below) {
    if (ev.i !== owner) return false;
    const arr = cp().court[ev.area === 'block' ? 'center' : ev.area] || [],
      k = arr.indexOf(owner);
    return k > 0 && fMatch(arr[k - 1].c, tp.below);
  }
  if (tp.self) return ev.i === owner;
  if (tp.roles && !tp.roles.includes(ev.area)) return false;
  if (tp.onTop) return false;
  if (tp.hand && !ev.fromHand) return false;
  if (tp.role && tp.role !== ev.area) return false;
  return fMatch(ev.i.c, tp.f);
}
/* 登場で発生するスキル（登場時スキル＋他のキャラの「登場した時」スキル）を集める */
function appearQueue(evs, seen) {
  const q = [],
    p = cp(),
    tops = courtTops(p);
  for (const ev of evs) {
    const sk = skillsOf(ev.i.c)[0];
    if (!sk || sk.kind !== 'appear') continue;
    if (!(sk.areas.includes('any') || sk.areas.includes(ev.area))) continue;
    if (!selfRoleOk(ev.i, sk)) continue;
    if (seen.has('ap' + ev.i.u)) continue;
    seen.add('ap' + ev.i.u);
    q.push({ kind: 'appear', i: ev.i, sk, fromHand: ev.fromHand });
  }
  /* 「このキャラの上に〜が登場した時」：登場したキャラのすぐ下のカード（ガッツ）が持つスキル */
  for (const ev of evs) {
    const arr = p.court[ev.area === 'block' ? 'center' : ev.area] || [],
      k = arr.indexOf(ev.i),
      below = k > 0 ? arr[k - 1] : null;
    if (!below) continue;
    const sk = skillsOf(below.c)[0],
      tp = trigParse(sk);
    if (!tp || !tp.onTop || tp.area !== ev.area || G.cur.used['tr' + below.u] || seen.has('tr' + below.u))
      continue;
    if (!fMatch(ev.i.c, tp.f) || !selfRoleOk(ev.i, sk)) continue;
    seen.add('tr' + below.u);
    q.push({ kind: 'trig', i: below, sk, tgt: ev.i, guts: true });
  }
  for (const x of tops) {
    const sk = skillsOf(x.i.c)[0],
      tp = trigParse(sk);
    if (!tp || G.cur.used['tr' + x.i.u] || seen.has('tr' + x.i.u)) continue;
    const hit = evs.find(ev => trigHits(tp, x.i, ev));
    if (!hit) continue;
    if (!selfRoleOk(x.i, sk)) continue;
    seen.add('tr' + x.i.u);
    /* 「そのキャラ」＝登場したキャラ（月島 蛍 HV-PR-098：「五色 工」が登場した時、そのキャラのアタックポイントに+2） */
    q.push({ kind: 'trig', i: x.i, sk, tgt: hit.i });
  }
  return q;
}
async function runAppear(list, area) {
  return resolveAppear(list.map(i => ({ i, area, fromHand: !i.bySkill })));
}
/* スキルでキャラが登場していたら、その登場で起きるスキルを処理する */
async function resolvePend() {
  const pa = G.pendAppear || [];
  G.pendAppear = [];
  return pa.length ? resolveAppear(pa) : false;
}
function cpuFirst(q) {
  const sc = x => {
    const b = normT((x.sk && x.sk.body) || '');
    return (/手札が\d+枚以下/.test(b) ? -10 : 0) + (/引|手札に加え/.test(b) ? 5 : 0);
  };
  return q
    .map((x, n) => ({ x, n }))
    .sort((a, b) => sc(a.x) - sc(b.x) || a.n - b.n)[0].x;
}
async function resolveAppear(evs) {
  const seen = new Set(),
    p = cp();
  G.pendAppear = [];
  const q = appearQueue(evs, seen);
  let ot = null;
  const alive = x =>
    (x.guts ? allCourt(p).includes(x.i) : courtTops(p).some(t => t.i === x.i)) &&
    !(x.kind === 'trig' && G.cur.used['tr' + x.i.u]);
  while (q.length) {
    for (let n = q.length - 1; n >= 0; n--) if (!alive(q[n])) q.splice(n, 1);
    if (!q.length) break;
    /* CPU：「手札がN枚以下の場合」のスキルは、カードを引くスキルより先に処理する（宮 治 HV-P02-021 と宮 侑 HV-P02-016 など） */
    let e = q.length > 1 ? cpuFirst(q) : q[0];
    if (q.length > 1 && !p.cpu) {
      const r = await pick(
        G.turn,
        '同時に発生したスキル：先に処理するものを選んでください',
        q.map(x => ({
          val: x,
          html: pkHTML(
            x.i,
            `【${whereIs(x.i)}】${x.kind === 'appear' ? '登場時スキル' : '⚡ ' + x.sk.trigger}`,
          ),
        })),
        1,
        1,
        { cpuVal: e }, // CPUならこれを先に処理する
      );
      if (r[0]) e = r[0];
    }
    q.splice(q.indexOf(e), 1);
    if (!alive(e)) continue;
    if (!e.guts && skillNull(e.i)) {
      log(`「${e.i.c.name}」のスキルは相手の効果で無効`);
      continue;
    }
    let ctx;
    if (e.kind === 'appear') {
      log(`${p.name}：「${e.i.c.name}」の登場時スキル`);
      ctx = await runSkill(G.turn, e.sk, e.i, { fromHand: e.fromHand });
    } else {
      if (G.cur.used['tr' + e.i.u]) continue;
      G.cur.used['tr' + e.i.u] = 1;
      log(`${p.name}：「${e.i.c.name}」のスキル（${e.sk.trigger}）`);
      ctx = await runSkill(G.turn, e.sk, e.i, e.tgt ? { tgt: e.tgt } : {});
    }
    const pa = G.pendAppear || [];
    G.pendAppear = [];
    if (pa.length) q.push(...appearQueue(pa, seen));
    if (ctx.after && ctx.after.t === 'onetouch') {
      ot = ot && ot.after.n >= ctx.after.n ? ot : ctx;
      continue;
    }
    if (await afterSk(ctx)) return true;
  }
  if (ot && (await afterSk(ot))) return true;
  return false;
}
