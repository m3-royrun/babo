/* 対戦の準備の画面の「CPUの強さ」（普通・強い。CPU戦のある対戦ゲームで共用。ユーザー用だけ）— 16t-cpulv.js
 *   CPULV.of(mode, gt) … その試合の強さの印。'n'＝普通、null＝強い（勝ち抜きバトル・CPU戦でない時も null）
 *   CPULV.show()       … CPU戦を選んでいる時だけ、選ぶ欄を出す（勝ち抜きバトルは、いつも強い）
 * 選んだ値は、この端末の中だけに控える。普通の時に何を弱めるかは、各ゲームのCPUの入口（バボカ 13-cpu.js の cpuW、カードゲーム card/c-play.js の cpuAnswer） */
const CPULV = (() => {
  let v = store.get('cpulv', 's') === 'n' ? 'n' : 's';
  const box = document.createElement('div'),
    mode = () => document.querySelector('[name=mode]:checked')?.value;
  box.id = 'cpulv';
  box.className = 'onl';
  box.innerHTML = `<b>CPUの強さ</b><div class="seg" role="radiogroup" aria-label="CPUの強さ">${[['n', '普通'], ['s', '強い']].map(([k, t]) => `<label><input type="radio" name="cpulv" value="${k}"${k === v ? ' checked' : ''}>${t}</label>`).join('')}</div>`;
  const at = $('#ssp').closest('.hopt') || $('#ssp').closest('.spd'),
    show = () => {
      box.hidden = mode() !== 'cpu';
    };
  at.before(box);
  box.addEventListener('change', e => {
    v = e.target.value === 'n' ? 'n' : 's';
    store.set('cpulv', v);
  });
  document.querySelectorAll('[name=mode]').forEach(r => r.addEventListener('change', show));
  show();
  return { show, of: (m, gt) => (m === 'cpu' && !gt && v === 'n' ? 'n' : null) };
})();
