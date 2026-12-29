/* 対戦の準備の画面の「演出を表示しない」（全部の対戦ゲームで共用）— 16l-nofx.js
 * 選んだ値は、この端末の中だけに控える。NOFX.on() … 表示しないか */
const NOFX = (() => {
  const box = $('#nofx');
  let v = store.get('nofx', false) === true;
  const set = x => {
    v = box.checked = !!x;
    store.set('nofx', v);
  };
  box.checked = v;
  box.addEventListener('change', () => set(box.checked));
  return { on: () => v, set };
})();
/* 演出速度のバー（1.0〜2.0倍。0.1ずつ）。OPT.sp には、演出の時間にかける数（1÷速さ）を入れる。カードゲーム3つで共用（バボカにはない） */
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
