/* バボカ!!BREAK 対戦シミュレーター — 15-input.js
 * ゲーム画面の操作：スワイプで出す・タップ・ボタン
 * ほかのファイルとは、トップレベルの変数・関数で共有しています（index.html に書いた順で読み込みます） */

/* このまま進めるとロストする時（ブロック・レシーブのポイントが足りない）は、確かめてから進む */
function shortCheck(go) {
  const w = humanWait();
  if (!w || w.kind !== 'free' || !G.inc || !['block', 'receive'].includes(G.phase)) return go();
  const d = curDef(),
    off = G.inc.off;
  if (defOk(d, off)) return go();
  const nm = G.phase === 'block' ? 'ブロック' : 'レシーブ';
  openDlg(
    `<h3>${nm}ポイントが足りません</h3><p class="m0">${nm} ${d} ／ オフェンス ${off}${d >= off ? `<br>（相手のスキルで、ディフェンス${G.cur.opp.blockFail}以下はブロック失敗）` : ''}<br>このまま進めるとロストします。</p><div class="row"><button value="x" class="pri">やめる</button><button value="go" class="ng">ロストする</button></div>`,
    v => {
      if (v === 'go') go();
    },
  );
}
/* 自分のデッキレシピ（キャラ・イベントごと、枚数つき） */
async function recipeDlg() {
  const w = humanWait();
  const p = G.p[G.online ? G.online.me : w ? w.who : G.p.findIndex(q => !q.cpu)];
  if (!p) return;
  const d = {
    name: p.deckName || '',
    cards: p.deckCards || {},
    roles: p.deckRoles || undefined,
    key: p.deckKey || undefined,
  };
  /* ラベル（役割）がついているデッキは、ラベル順に並べる */
  const hasRoles = d.roles && Object.keys(d.roles).length,
    sort0 = deckCardSort;
  if (hasRoles) deckCardSort = 'role';
  toast('画像を作っています…');
  let url = '';
  try {
    url = (await deckImageURL(d, false)).url;
  } catch (e) {}
  deckCardSort = sort0;
  const rows = Object.entries(d.cards)
    .map(([id, n]) => ({ c: card(id), n }))
    .filter(x => x.c)
    .sort((a, b) => byKind(a.c, b.c) || b.n - a.n);
  const list = rows.map(x => `<div class="rcp">${pkHTML({ c: x.c })}<b>×${x.n}</b></div>`).join('');
  openDlg(
    `<h3>${esc(deckLabel(p))}</h3>${url ? `<img src="${url}" alt="${esc(deckLabel(p))}" style="width:100%;border-radius:8px">` : ''}<details${url ? '' : ' open'}><summary class="mute">文字で見る</summary><div class="pick">${list}</div></details><div class="row"><button value="x" class="pri">閉じる</button></div>`,
    () => {},
  );
}
/* ロストになる操作の前に確認する（やめる／ロストする） */
function lostConfirm(why, go) {
  openDlg(
    `<h3>この操作をするとロストになります</h3><p class="m0">${why}<br>よろしいですか？</p><div class="row"><button value="x" class="pri">やめる</button><button value="go" class="ng">ロストする</button></div>`,
    v => {
      if (v === 'go') go();
    },
  );
}
/* ブロックアウト（元々のブロックが N 以下のキャラを出すとロスト）に当たる登場なら確認 */
function appearCheck(us, go) {
  const w = humanWait();
  const bo = G.inc && G.inc.blockout;
  if (!w || w.kind !== 'appear' || w.area !== 'block' || bo == null) return go();
  const p = G.p[w.who],
    hit = us.map(u => p.hand.find(i => i.u === u)).filter(i => i && i.c.bl != null && i.c.bl <= bo);
  if (!hit.length) return go();
  lostConfirm(
    `ブロックアウト${bo}：元々のブロックが${bo}以下のキャラ（${hit.map(i => esc(i.c.name)).join('、')}）を出すとロストします。`,
    go,
  );
}
/* スワイプで手札から出す */
function dropTo(zone, u) {
  const w = humanWait();
  if (!w) return;
  const p = G.p[w.who],
    i = p.hand.find(x => x.u === u);
  if (!i) return;
  if (w.kind === 'mulligan') {
    if (zone !== 'deck') return;
    const ix = G.sel.indexOf(u);
    if (ix >= 0) G.sel.splice(ix, 1);
    else G.sel.push(u);
    return renderGame();
  }
  if (w.kind === 'choose') {
    if (!['center', 'side0', 'side1'].includes(zone))
      return toast('ブロックするならブロックエリアへ。レシーブはボタンで');
    if (G.inc && G.inc.noBlock) return toast('このボールはブロックできません');
    const err = validAppear('block', [i]);
    if (err) return toast(err);
    /* オンライン対戦の子：ブロックを選んだ結果が届いたら、このカードをセンターに置いた状態にする */
    if (onlineChild()) {
      Online.pendSel = { kind: 'appear', area: 'block', sel: [u] };
      return act('choose', 'block');
    }
    act('choose', 'block');
    return dropTo('center', u);
  }
  if (w.kind === 'appear') {
    if (w.area === 'block') {
      if (!['center', 'side0', 'side1'].includes(zone)) return toast('ブロックエリアへ出してください');
      let s = G.sel.filter(x => x !== u);
      if (zone === 'center') s.unshift(u);
      else {
        if (!s.length) toast('最初の1枚はセンターになります');
        s.push(u);
      }
      s = s.slice(0, 3);
      const list = s.map(x => p.hand.find(y => y.u === x));
      const err = validAppear('block', list);
      if (err) return toast(err);
      G.sel = s;
      return renderGame();
    }
    if (zone !== w.area) return toast(`${PH[w.area]}エリアへ出してください`);
    const err = validAppear(w.area, [i]);
    if (err) return toast(err);
    return appearCheck([u], () => act('appear', [u]));
  }
  if (w.kind === 'free') {
    if (zone === 'event' && i.c.type !== 'event') return toast('イベントカードのみ');
    if (i.c.type === 'event') {
      if (!evPlayable(p, i)) return toast('いまはプレイできません');
      return act('event', u);
    }
    const nx = NEXTA[G.phase];
    if (zone === 'drop') return toast('手札から直接ドロップには置けません');
    if (nx && zone === nx) {
      const err = validAppear(nx, [i]);
      if (err) return toast(err);
      /* オンライン対戦の子：「次へ」と「登場」をまとめて親に送る */
      if (onlineChild())
        return shortCheck(() => Online.sendAct([['pass'], ['appear', [u], { kind: 'appear', area: nx }]]));
      return shortCheck(() => {
        snap();
        actDepth++;
        try {
          act('pass');
          const w2 = G.wait;
          if (w2 && w2.kind === 'appear' && w2.area === nx && !G.busy) act('appear', [u]);
        } finally {
          actDepth--;
        }
      });
    }
    if (nx) return toast(`${PH[nx]}エリアへ出してください`);
  }
}
let drag = null,
  noClick = 0;
const zoneAt = (x, y) => {
  const e = document.elementFromPoint(x, y);
  const z = e && e.closest('[data-own][data-zone]'),
    w = humanWait();
  return z && w && +z.dataset.p === w.who ? z : null;
};
$('#game').addEventListener('pointerdown', e => {
  if (SIM) return; /* CPUが先読み中（裏で試合のコピーを進めている間）は操作しない */
  const hc = e.target.closest('.hc[data-drag]');
  if (!hc || !G) return;
  drag = {
    u: +hc.dataset.u,
    x: e.clientX,
    y: e.clientY,
    el: hc,
    on: false,
    id: e.pointerId,
    top: !!hc.closest('.duoTop'),
  };
});
window.addEventListener(
  'pointermove',
  e => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!drag.on) {
      if (Math.hypot(dx, dy) < 10) return;
      drag.on = true;
      const g = document.createElement('div');
      g.className = 'ghost';
      g.innerHTML = drag.el.outerHTML;
      document.body.appendChild(g);
      drag.g = g;
      drag.el.style.opacity = 0.3;
      const hw0 = humanWait(),
        t = hw0 ? targets(hw0.who) : [];
      document.querySelectorAll('[data-own][data-zone]').forEach(z => {
        if (hw0 && +z.dataset.p === hw0.who && t.includes(z.dataset.zone)) z.classList.add('tgt');
      });
    }
    e.preventDefault();
    drag.g.style.left = e.clientX + 'px';
    drag.g.style.top = e.clientY + 'px';
    const z = zoneAt(e.clientX, e.clientY);
    document.querySelectorAll('.slot.hover').forEach(s => s !== z && s.classList.remove('hover'));
    if (z) z.classList.add('hover');
  },
  { passive: false },
);
function endDrag(e, cancel) {
  if (!drag) return;
  const d = drag;
  drag = null;
  if (!d.on) return;
  d.g.remove();
  d.el.style.opacity = '';
  noClick = Date.now() + 400;
  document.querySelectorAll('.slot.hover').forEach(s => s.classList.remove('hover'));
  if (cancel) return renderGame();
  const z = zoneAt(e.clientX, e.clientY);
  let zone = z && z.dataset.zone;
  const dy = d.top ? d.y - e.clientY : e.clientY - d.y;
  if (!zone && dy < -50) {
    const hw0 = humanWait(),
      t = hw0 ? targets(hw0.who) : [],
      ci = findU(d.u);
    zone = t.includes('center')
      ? G.sel.length
        ? 'side0'
        : 'center'
      : ci && ci.c.type === 'event' && t.includes('event')
        ? 'event'
        : t.filter(x => x !== 'event')[0] || t[0];
  }
  if (zone) dropTo(zone, d.u);
  else renderGame();
}
window.addEventListener('pointerup', e => endDrag(e, false));
window.addEventListener('pointercancel', e => endDrag(e, true));

/* 長押しでカードの詳細（手札・コート・選択中の「盤面を確認」でも）。動かしたらやめる */
let press = null;
const endPress = () => {
  if (press) clearTimeout(press.t);
  press = null;
};
$('#game').addEventListener('pointerdown', e => {
  if (SIM || !G) return;
  const el = e.target.closest('[data-u]');
  if (!el) return;
  endPress();
  press = {
    x: e.clientX,
    y: e.clientY,
    id: e.pointerId,
    t: setTimeout(() => {
      press = null;
      const i = findU(+el.dataset.u);
      if (!i || (drag && drag.on)) return;
      drag = null; // 長押しの後は、スワイプで出さない
      noClick = Date.now() + 600; // 指を離した時のタップは無視する
      cardDlg(i.c);
    }, 500),
  };
});
window.addEventListener('pointermove', e => {
  if (press && e.pointerId === press.id && Math.hypot(e.clientX - press.x, e.clientY - press.y) >= 10)
    endPress();
});
window.addEventListener('pointerup', endPress);
window.addEventListener('pointercancel', endPress);
/* 長押しで出る端末のメニュー（画像の保存など）を出さない */
$('#game').addEventListener('contextmenu', e => {
  if (e.target.closest('[data-u]')) e.preventDefault();
});

$('#game').addEventListener('click', e => {
  if (SIM) return;
  FLIPNEXT = isDuo() && !!e.target.closest('.duoTop');
  setTimeout(() => (FLIPNEXT = false));
  if (!G || Date.now() < noClick) return;
  /* 選択の途中は、「盤面を確認」中にカードやエリアの中身を見ることだけできる */
  if (G.picking) {
    if (!window.peeking) return;
    const u = e.target.closest('[data-u]'),
      z = e.target.closest('[data-zone]');
    if (z) return zoneDlg(+z.dataset.p, z.dataset.zone);
    const i = u && findU(+u.dataset.u);
    if (i) cardDlg(i.c);
    return;
  }
  const cu = e.target.closest('[data-u]');
  if (cu) {
    const u = +cu.dataset.u,
      w = humanWait();
    if (cu.dataset.stg) {
      G.sel = G.sel.filter(x => x !== u);
      return renderGame();
    }
    if (cu.dataset.h && w && G.p[w.who].hand.some(i => i.u === u)) {
      if (w.kind === 'mulligan' || (w.kind === 'appear' && w.area === 'block')) {
        const ix = G.sel.indexOf(u);
        if (ix >= 0) G.sel.splice(ix, 1);
        else if (w.kind === 'mulligan' || G.sel.length < 3) G.sel.push(u);
      } else G.sel = G.sel[0] === u ? [] : [u];
      return renderGame();
    }
    const sl = cu.closest('[data-zone]');
    if (sl) return zoneDlg(+sl.dataset.p, sl.dataset.zone);
    const i = findU(u);
    if (i) cardDlg(i.c);
    return;
  }
  const a = e.target.closest('[data-a]');
  if (a) {
    const k = a.dataset.a,
      v = a.dataset.v;
    if (k === 'servechoice') act(k, v === '1');
    else if (k === 'appear') {
      const us = G.sel.slice();
      appearCheck(us, () => act(k, us));
    } else if (k === 'mull') act(k, G.sel.slice());
    else if (k === 'noappear') lostConfirm('キャラを出さないとロストします。', () => act(k, v));
    else if (k === 'appearlost') {
      const us = G.sel.slice();
      lostConfirm('選んだキャラをブロックに置いて、ロストします。', () => act(k, us));
    } else if (k === 'lost') lostConfirm('ロストを宣言します。', () => act(k, v));
    else if (k === 'event' || k === 'hskill' || k === 'tskill') act(k, +v);
    else if (k === 'pass') shortCheck(() => act('pass'));
    else act(k, v);
    return;
  }
  const z = e.target.closest('[data-zone]');
  if (z) return zoneDlg(+z.dataset.p, z.dataset.zone);
  const g = e.target.closest('[data-g]');
  if (g) {
    const k = g.dataset.g;
    if (k === 'menu') return menuDlg();
    if (k === 'recipe') return recipeDlg();
    if (k === 'log') {
      G.showLog = !G.showLog;
      return renderGame();
    }
    if (k === 'undo') return undo();
    if (k === 'swok') {
      G.holder = G.switchTo;
      G.switchTo = null;
      return renderGame();
    }
    if (k === 'seeboard') {
      G.hideWin = true;
      return renderGame();
    }
    if (k === 'pause') {
      G.pause = !G.pause;
      renderGame();
      if (!G.pause) schedCpu(60);
      return;
    }
    if (k === 'lim')
      return openDlg(
        `<h3>${esc(cp().name)}にかかっている相手の効果</h3><p class="mute m0">このターンが終わると消えます</p><p>${esc(
          g.dataset.all || '',
        )
          .split(' / ')
          .join('<br>')}</p><button value="x">閉じる</button>`,
      );
    if (k === 'info') {
      const i = findU(G.sel[0]);
      if (i) cardDlg(i.c);
      return;
    }
    if (k === 'exit') {
      /* オンライン対戦が終わっていたら、ルームを閉じる */
      if (G.online && (G.over || G.online.ended)) Online.leave();
      return show('play');
    }
    if (k === 'again') {
      if (G.tut) return Tutor.start();
      if (G.gt) return gtNext();
      /* 同じ選び方でもう一度（ランダムならデッキを選び直す） */
      const from = G.from || {
        sel: [0, 1].map(k => DECKS.find(d => d.name === G.p[k].deckName)?.id || ''),
        free: true,
      };
      if (startFrom(from.sel, G.mode, from.free, from.names)) show('play');
      else {
        /* 学習用の対戦なら、次の試合も記録する */
        if (from.learn) learnBegin();
        renderGame();
      }
    }
  }
});
