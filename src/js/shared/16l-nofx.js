/* 対戦の準備の画面の「演出を表示しない」（全部の対戦ゲームで共用）— 16l-nofx.js
 * 選んだ値は、この端末の中だけに控える。NOFX.on() … 表示しないか */
const NOFX = (() => {
  const box = $('#nofx');
  let v = store.get('nofx', false) === true;
  const show = () => {
    box.checked = v;
    $('#ssp').closest('.spd').hidden = v; /* 演出がない時は、演出速度のバーもいらない */
  };
  const set = x => {
    v = !!x;
    store.set('nofx', v);
    show();
  };
  show();
  box.addEventListener('change', () => set(box.checked));
  return { on: () => v, set };
})();
/* 演出の途中で画面をタップしたら、その演出を飛ばす（全部の対戦ゲームで共用）
 *   FXSKIP.wait(ms) … 演出を見せる間の待ち時間。飛ばされたら、すぐ次へ進む
 *   FXSKIP.on(f)    … 飛ばした時に呼ぶもの（かけらを消す・CPUの待ち時間をちぢめるなど）
 * オンライン対戦では、自分の画面の演出を消すだけ（待ち時間は変えない。相手がまだ見ているため）。
 * 自分が選ぶ番に残っている演出は、消すだけで、押した操作もそのまま通す */
const FXSKIP = (() => {
  const W = new Set(),
    F = [],
    SEL = '.fxl, .cutin, .bn, .lostfx';
  let eat = 0; /* この時刻までのクリックは、演出を飛ばすために使った */
  const wait = ms =>
    new Promise(r => {
      const f = () => {
          clearTimeout(t);
          W.delete(f);
          r();
        },
        t = setTimeout(f, ms);
      W.add(f);
    });
  /* 自分が選ぶ番か（カードゲームは M.req、バボカは G.wait） */
  const mine = () => (typeof M === 'object' && M && 'req' in M ? !!M.req : !G || (!!G.wait && !G.busy && !G.picking && !G.p[G.wait.who].cpu && !(G.online && G.wait.who !== G.online.me)));
  addEventListener(
    'pointerdown',
    e => {
      if (typeof view === 'undefined' || view !== 'game' || document.querySelector('dialog[open]')) return;
      const L = document.querySelectorAll(SEL);
      if (!L.length) return;
      L.forEach(x => x.remove());
      F.forEach(f => f());
      if (!G?.online) for (const f of [...W]) f();
      if (mine() || e.target.closest('button')) return; /* 見えているボタンは、演出の間でも1回で押せる */
      eat = Date.now() + 500;
      e.stopImmediatePropagation();
    },
    true,
  );
  addEventListener(
    'click',
    e => {
      if (Date.now() > eat) return;
      eat = 0;
      e.stopImmediatePropagation();
      e.preventDefault();
    },
    true,
  );
  return { wait, on: f => F.push(f) };
})();
/* 演出速度のバー（1.0〜2.0倍。0.1ずつ）。OPT.sp には、演出の時間にかける数（1÷速さ）を入れる。カードゲーム3つは c-play.js、バボカは 14b-fx.js に OPT がある */
const SPD = {
  x: () => Math.min(2, Math.max(1, Math.round(10 / (+OPT.sp || 1)) / 10)),
  draw() {
    const v = SPD.x();
    $('#ssp').value = v;
    $('#sspv').textContent = v.toFixed(1) + '倍';
    $('#ssp').setAttribute('aria-valuetext', v.toFixed(1) + '倍');
  },
};
$('#ssp')?.addEventListener('input', e => {
  OPT.sp = String(+(1 / +e.target.value).toFixed(4));
  store.set('opt', OPT);
  SPD.draw();
});
