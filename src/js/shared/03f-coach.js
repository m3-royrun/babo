/* 全部のゲームで共用 — 03f-coach.js：チュートリアルの案内（吹き出し・照らす枠・指）。#v-game に重ねて出す
 * open({ pc, aim, quit }) … 始める（pc：進みぐあい 0〜1／aim：次に押す所を返す関数／quit：やめる時）
 * tell(文, 照らす場所, { btns, end }) … 読んでもらう（押したボタンの名前が返る）／ tip(文) … 操作してもらう ／ draw() … 画面を描き直した後に呼ぶ
 * 文は自分たちで書いた HTML。カードの名前などを入れる時は esc() を通す */
const Coach = (() => {
  let el = null, page = null, tip = '', o = null;
  const box = () => { if (!el) { el = document.createElement('div'); el.id = 'tut'; $('#v-game').append(el); el.addEventListener('click', e => { const b = e.target.closest('[data-tu]'); if (!b) return; if (b.dataset.tu === 'quit') return confirmDlg('チュートリアルをやめますか？', o.quit); const f = page?.ok; if (f) { page = null; f(b.dataset.tu); } }); } return el; };
  /* 手札は重なっているので、見えている左側だけを照らす */
  function seenRect(t) { const b = t.getBoundingClientRect(), n = t.dataset.h && t.nextElementSibling?.getBoundingClientRect(), w = n && n.left < b.right && n.left > b.left ? n.left - b.left : b.width; return { left: b.left, top: b.top, width: w, height: b.height }; }
  function draw() {
    const e = box(); if (!o || !G?.tut || view !== 'game' || G.over || (!page && !tip)) { e.hidden = true; return; } e.hidden = false;
    const t = page ? page.at && document.querySelector('#game ' + page.at) : o.aim(), b = t && seenRect(t), low = b ? b.top + b.height / 2 < innerHeight * 0.45 : true;
    e.className = page ? 'info' : 'do';
    e.innerHTML = `${b ? `<div class="tsp" style="left:${b.left - 6}px;top:${b.top - 6}px;width:${b.width + 12}px;height:${b.height + 12}px"></div>` : page ? '<div class="tdm"></div>' : ''}${b && !page ? `<div class="tfg" style="left:${b.left + b.width / 2}px;top:${b.top + b.height * 0.6}px" aria-hidden="true">👆</div>` : ''}
<div class="tbx ${low ? 'low' : 'top'}" role="status"><div class="thd"><b>案内</b><i><em style="width:${Math.round(Math.min(1, o.pc()) * 100)}%"></em></i>${page?.end ? '' : '<button type="button" data-tu="quit">やめる</button>'}</div><div class="ttx">${page ? page.t : tip}</div>${page ? `<div class="tbt">${(page.btns || [['next', '次へ']]).map(([k, l], j) => `<button type="button" data-tu="${k}" class="${j ? '' : 'hot'}">${l}</button>`).join('')}</div>` : ''}</div>`;
    if (page) e.querySelector('.tbt button').focus({ preventScroll: true });
  }
  const idsOf = (H, us) => us.map(u => H.find(x => x[0] === u)?.[1]).sort().join();
  return {
    draw,
    /* 手札から ids のカードを選ぶ時に、次に押すカード（全部選べていれば null）。H … [[u, 番号]]、sel … 選んでいる u。まちがえて選んだカードがあれば、それを先に。
       選んだカードは右どなりの上に重なるので、右のカードから順に選んでもらう */
    pick(ids, H, sel, el) {
      const need = ids.slice(); for (const u of sel) { const k = need.indexOf(H.find(x => x[0] === u)?.[1]); if (k < 0) return el(u); need.splice(k, 1); }
      return H.filter(x => !sel.includes(x[0]) && need.includes(x[1])).map(x => el(x[0])).filter(Boolean).sort((a, b) => b.getBoundingClientRect().left - a.getBoundingClientRect().left)[0] || null;
    },
    /* 同じ番号のカードなら、どの1枚を選んでもよい */
    same: (H, a, b) => a.length === b.length && idsOf(H, a) === idsOf(H, b),
    open(x) { o = x; page = null; tip = ''; },
    close() { o = page = null; tip = ''; if (el) el.hidden = true; },
    tip(t) { tip = t; draw(); },
    tell: (t, at, x = {}) => new Promise(ok => { page = { t, at, ok, ...x }; draw(); }),
  };
})();
addEventListener('resize', () => G?.tut && Coach.draw());
/* 「設定」のチュートリアルを始める（Tutor は、バボカ user/92-tutor.js・オートリカ auto/js/tutor.js・ほかは card/d-tutor.js） */
document.addEventListener('click', e => { if (e.target.closest('#settut')) Tutor.start(); });
