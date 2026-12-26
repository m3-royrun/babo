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
