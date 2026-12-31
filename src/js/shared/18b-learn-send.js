/* プレイ学習のあるゲーム（ばぼ・ほろ・にじ）で共用 — 18b-learn-send.js：試合のまとめをサーバーへ送る（つながらない時は端末にためて、あとで送る）
 * 書けるのは自分の記録だけ（RLS）。表は直接書き換えず、本人確認つきの関数だけを通す
 * ゲームごとの部分は LEARN_OUT（ばぼは 18-learn-rec.js、ほろ・にじは card/d-learn.js）：put(id, d) … 送る ／ max … ためておく数 ／ old(x) … 前の版の控えの形をいまの形に */

let learnQ = null, /* まだ送れていない記録 [{ id, d }, …] */
  learnBusy = false;
const learnList = () => (learnQ ||= store.get('learnQ', []).map(x => LEARN_OUT.old?.(x) || x).filter(x => x && x.id && x.d));
const learnSave = L => store.set('learnQ', (learnQ = L.slice(-LEARN_OUT.max)));
/* 同じ試合の古い記録は、新しいものに入れかえる */
function learnAdd(id, d) {
  learnSave([...learnList().filter(x => x.id !== id), { id, d }]);
  learnFlush();
}
async function learnFlush() {
  if (learnBusy || !SB.session || !navigator.onLine) return;
  learnBusy = true;
  try {
    for (let x; (x = learnList()[0]); ) {
      try {
        await LEARN_OUT.put(x.id, x.d);
      } catch (e) {
        /* 通信できない時は待つ。形がおかしい・上限などで断られた記録は捨てる */
        if (!e || e.code === 'offline' || e.status === 401 || e.status >= 500) break;
      }
      learnSave(learnList().filter(y => y !== x)); /* 送っている間に新しくなった記録は残す */
    }
  } finally {
    learnBusy = false;
  }
  if (typeof adminTab !== 'undefined' && adminTab === 'learn' && typeof learnStatus === 'function') learnStatus();
}
setInterval(() => learnList().length && learnFlush(), 15000);
window.addEventListener('online', () => learnList().length && learnFlush());
