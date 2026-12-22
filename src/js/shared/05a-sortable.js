/* バボカ!!BREAK 対戦シミュレーター — 05a-sortable.js
 * 一覧の並べ替え（つかんだ行が指についてきて、ほかの行がよける）。ほろるーむと共用
 * ほかのファイルとは、トップレベルの変数・関数で共有しています（index.html に書いた順で読み込みます） */

/* list の中の .dkw（data-row = id）を、[data-dh] をつかんで並べ替える。1列でも複数列でも動く
 * save(ids)：並びが変わった時だけ、離した瞬間に呼ぶ。draw()：着地の動きが終わったら呼ぶ（描き直し）
 * ドラッグ中は DOM の順番を変えず、translate だけで動かす（scale と一緒に使うので transform は使わない。拡大のぶん指からずれるため） */
const SORT_MS = 200;
function makeSortable(list, save, draw) {
  let D = null,
    landing = null;
  const rowsOf = () => [...list.querySelectorAll('.dkw')];

  /* ord の順に並べた時の、各行の左上（ページ座標）。同じ段の高さは、いちばん高い行にそろえる */
  function place(ord) {
    const out = [];
    let y = D.y0;
    for (let n = 0; n < ord.length; n += D.cols) {
      const seg = ord.slice(n, n + D.cols);
      seg.forEach((k, c) => (out[k] = { x: D.xs[c], y }));
      y += Math.max(...seg.map(k => D.box[k].h)) + D.gap;
    }
    return out;
  }
  const orderAt = to => {
    const o = D.box.map((_, k) => k).filter(k => k !== D.from);
    o.splice(to, 0, D.from);
    return o;
  };
  const shift = (k, p) => {
    const dx = p.x - D.box[k].x,
      dy = p.y - D.box[k].y;
    D.rows[k].style.translate = dx || dy ? `${dx}px ${dy}px` : '';
  };

  function follow() {
    let dx = D.cx + scrollX - D.sx;
    const dy = D.cy + scrollY - D.sy;
    /* 1列の時、横は少しだけついてくる（画面からはみ出さない） */
    if (D.cols === 1) dx = Math.max(-8, Math.min(8, dx * 0.2));
    D.row.style.translate = `${dx}px ${dy}px`;
    /* つかんだ行の中心に、いちばん近い場所へ入れる */
    const b = D.box[D.from];
    let to = 0,
      best = Infinity;
    D.spots.forEach((s, n) => {
      const d = (s.x - b.x - dx) ** 2 + (s.y - b.y - dy) ** 2;
      if (d < best) {
        best = d;
        to = n;
      }
    });
    if (to === D.to) return;
    D.to = to;
    place(orderAt(to)).forEach((p, k) => k !== D.from && shift(k, p));
  }

  /* 画面の端に近いほど速くスクロール（指が止まっていても続く） */
  function tick(t) {
    if (!D) return;
    if (!D.row.isConnected) return lost();
    const dt = Math.min(40, t - (D.t || t)),
      E = 80;
    D.t = t;
    const v = D.cy < E ? D.cy - E : D.cy > innerHeight - E ? D.cy - innerHeight + E : 0;
    if (v && D.moved) {
      const y = scrollY;
      window.scrollBy({ top: (Math.max(-E, Math.min(E, v)) / E) * 0.9 * dt, behavior: 'instant' });
      if (scrollY !== y) follow();
    }
    D.raf = requestAnimationFrame(tick);
  }

  function stop() {
    if (!D) return;
    cancelAnimationFrame(D.raf);
    document.documentElement.classList.remove('sorting');
    D = null;
  }
  /* つかんでいる間に一覧が描き直された時：何も変えずにやめる */
  function lost() {
    stop();
    list.classList.remove('sorting');
  }
  /* 着地の動きを終わらせて、元の見た目に戻す */
  function land() {
    if (!landing) return;
    const L = landing;
    landing = null;
    clearTimeout(L.timer);
    list.classList.remove('sorting');
    for (const r of L.rows) {
      r.classList.remove('drag', 'drop');
      r.style.translate = '';
    }
    if (L.changed) draw();
  }

  list.addEventListener('pointerdown', e => {
    const h = e.target.closest('[data-dh]');
    if (!h || D || e.button) return;
    e.preventDefault();
    const id = h.dataset.dh;
    land(); // 前の着地の途中なら、先に終わらせる（描き直すので、行は id で探し直す）
    const rows = rowsOf(),
      from = rows.findIndex(r => r.dataset.row === id);
    if (from < 0) return;
    /* 高さは、同じ段の高い行に引きのばされる前のものを測る */
    list.style.alignItems = 'start';
    const box = rows.map(r => {
      const b = r.getBoundingClientRect();
      return { x: b.left + scrollX, y: b.top + scrollY, h: b.height };
    });
    list.style.alignItems = '';
    const next = box.findIndex(b => b.y > box[0].y + 1),
      cols = next < 0 ? box.length : next;
    D = {
      id: e.pointerId, row: rows[from], rows, box, from, to: from, cols,
      xs: box.slice(0, cols).map(b => b.x),
      y0: box[0].y,
      gap: parseFloat(getComputedStyle(list).rowGap) || 0,
      cx: e.clientX, cy: e.clientY, sx: e.clientX + scrollX, sy: e.clientY + scrollY,
    };
    D.spots = box.map((_, n) => place(orderAt(n))[from]);
    list.classList.add('sorting');
    document.documentElement.classList.add('sorting');
    D.row.classList.add('drag');
    try {
      list.setPointerCapture(e.pointerId);
    } catch {}
    navigator.vibrate?.(10);
    D.raf = requestAnimationFrame(tick);
  });
  window.addEventListener(
    'pointermove',
    e => {
      if (!D || e.pointerId !== D.id) return;
      e.preventDefault();
      D.cx = e.clientX;
      D.cy = e.clientY;
      D.moved = true;
      follow();
    },
    { passive: false },
  );
  const end = (e, cancel) => {
    if (!D || e.pointerId !== D.id) return;
    if (!D.row.isConnected) return lost();
    const { rows, row, from } = D,
      to = cancel ? from : D.to,
      ord = orderAt(to);
    row.classList.add('drop');
    place(ord).forEach((p, k) => shift(k, p));
    const changed = to !== from;
    stop();
    landing = { rows, changed, timer: setTimeout(land, SORT_MS + 20) };
    if (changed) save(ord.map(k => rows[k].dataset.row));
  };
  window.addEventListener('pointerup', e => end(e, false));
  window.addEventListener('pointercancel', e => end(e, true));
}
