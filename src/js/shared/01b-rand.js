/* 01b-rand.js：種（seed）から作る乱数。同じ種なら、いつも同じ並びになる（全部の対戦ゲームで共用）
 * 1手戻す・途中から再開・CPUの先読み・自己テストは、同じ並びになることをあてにしている。計算を変えないこと */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
