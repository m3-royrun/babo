/* 氷点・六刻の魔宴で共用 — 16s-sololog.js：プレイのログ（管理者用ホームの「ログ」に出る）
 * 送るのは、始めた時のモードと、終わった時の結果だけ（○○_play_start / ○○_play_end）。遊んだ中身は送らない
 * 途中でアプリを閉じても続きから終われるように、いま遊んでいる分の番号を端末に控える。届かなくても遊びには影響しない */
const SoloLog = (() => {
  const game = () => myApp().id, key = () => 'plog:' + String(SB.session?.uid || '').slice(0, 36);
  let now = Promise.resolve();
  const quiet = f => (now = now.then(f).catch(() => {}));
  return {
    start(mode) {
      store.set(key(), null);
      if (!SB.session || !navigator.onLine) return;
      quiet(async () => {
        const id = await SB.rpc(game() + '_play_start', { p_mode: mode });
        if (typeof id === 'string' && /^[0-9a-f-]{36}$/.test(id)) store.set(key(), id);
      });
    },
    /* result … win・lose・draw・p1・p2（どれでもなければ null） */
    end(result) {
      quiet(async () => {
        const id = store.get(key(), null);
        if (!id) return;
        store.set(key(), null);
        await SB.rpc(game() + '_play_end', { p_id: id, p_result: result });
      });
    },
  };
})();
