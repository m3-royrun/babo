/* 嘘つきのリボン — parts.js：画面の部品（状態を持たない。もらった値から HTML や名前を作るだけ）
 * 進み具合やセーブを見るもの・画面を書きかえるものは app.js に置く */
const BPart = (() => {
  /* ---------- 飾り ---------- */
  const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
  const petals = n => many(n, i => `<i style="left:${(i * 37) % 100}%;animation-delay:${-(i * 1.7) % 11}s;animation-duration:${8 + (i % 5) * 1.6}s;--s:${.6 + (i % 4) * .22}"></i>`);
  const air = t => (t === 'rain' ? `<div class="rain">${many(38, i => `<i style="left:${(i * 29) % 100}%;animation-delay:${-(i % 9) * .13}s"></i>`)}</div>` : t === 'snow' ? `<div class="snow">${petals(24)}</div>` : `<div class="du">${many(14, i => `<i style="left:${(i * 41) % 100}%;top:${20 + (i * 23) % 70}%;animation-delay:${-(i * 1.3)}s;--s:${.6 + (i % 4) * .4}"></i>`)}</div>`);
  const FU = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
  const tone = t => ({ night: ' nt', rain: ' rn', eve: ' ev' })[t] || '';
  const ribbon = '<svg class="rb" viewBox="0 0 330 26" aria-hidden="true"><path d="M0 18C70 2 120 26 180 12S290 4 330 10" stroke="#a884d6"/><path d="M0 10C80 24 130 2 190 14S300 20 330 6" stroke="#e2bd62"/><path d="M0 14C60 14 140 14 200 6S280 22 330 16" stroke="#5f93d6"/></svg>';

  /* ---------- 立ち絵（体の絵に、顔・まばたき・口の絵を重ねる） ---------- */
  const img = (i, e) => BScene.url(`${i}-${B.face(i, e)}`);
  const still = (i, e) => BFACE[i].fix.split(' ').includes(B.face(i, e)); // まばたきと口の絵がない表情
  const fc = (i, e = 'cool') => `<span class="fc" style="--c:${BCAST[i].col};background-image:url(${img(i, e)})" role="img" aria-label="${esc(BCAST[i].n)}"></span>`;
  /* 立ち絵：x は左からの位置（%） */
  const head = (i, e) => `<div class="hd"><img src="${img(i, e)}" alt="" draggable="false">${still(i, e) ? '' : `<img class="ey" src="${BScene.url(`${i}-${B.face(i, e)}-e`)}" alt="" style="animation-delay:${-(Math.random() * 5).toFixed(2)}s"><img class="mo" src="${BScene.url(`${i}-${B.face(i, e)}-m`)}" alt="">`}</div>`;
  /* 体の形：u … 肩が上がる ／ d … 肩が落ちる（絵は 人-b服u・人-b服d）。のけぞる・うつむく などの動きは index.html の [data-x=表情] */
  const PZ = { surprise: 'u', trouble: 'u', shy: 'u', sad: 'd', cry: 'd' },
    bodyN = (i, e, f) => `${i}-b${f}${PZ[B.face(i, e)] || ''}`;
  const spr = (i, e, x = 50, c = '', f = 1) => `<div class="sp ld ${c}" data-w="${i}" data-f="${f}" data-e="${B.face(i, e)}" data-x="${B.face(i, e)}" data-b="${bodyN(i, e, f)}" style="left:${x}%" role="img" aria-label="${esc(BCAST[i].n)}"><div class="br"><img class="bd" src="${BScene.url(bodyN(i, e, f))}" alt="" draggable="false">${head(i, e)}</div></div>`;
  /* 服：場所と時間で決まる（着がえはない）。お話ごとの決まりは data.js の BWEAR、途中で変わる時は物語の w 行
   * 1 衣装・2 ふだんの上着・3 最終夜の衣装・4 半そでの私服・5 部屋着・6 冬のコートとマフラー */
  const wear = (pl, tm, side) => (pl === 'room' ? 5 : ['sea', 'airport'].includes(pl) || tm === 'snow' ? 6 : (pl === 'street' && tm === 'day') || (side && pl === 'studio' && tm === 'night') ? 4 : ['stage', 'hall', 'set'].includes(pl) || (pl === 'dressing' && tm !== 'eve') || (!side && ['roof', 'office', 'studio'].includes(pl) && tm !== 'day') ? 1 : 2);

  /* ---------- 場面の決まり ---------- */
  const AIRS = (pl, tm) => (tm === 'rain' ? 'rain' : pl === 'sea' ? 'sea' : pl === 'stage' || pl === 'hall' ? 'crowd' : ['street', 'roof', 'car', 'fair', 'airport'].includes(pl) ? 'town' : '');
  const POS = { 1: [50], 2: [27, 75], 3: [15, 50, 82] };
  const RK = a => ['はじめまして', '顔なじみ', '気になる人', '特別な人', '離れられない人', '運命の人'][[20, 50, 90, 130, 175].filter(x => a >= x).length];

  /* ---------- 場面と結末の呼び名 ---------- */
  const CHN = ['', '第一章', '第二章', '第三章', '第四章', '第五章', '第六章', '第七章'];
  const label = k => (B.isEnd(k) ? '結末' : /after$/.test(k) ? '後日談' : B.URAS[k] ? '裏の章' : B.isSide(k) ? 'ふたりの時間' : k[0] === 'c' ? CHN[+k[1]] : k[0] === 'x' ? '三人・' + CHN[+k[1]] : BCAST[B.RT[k[0]]].c + '・' + CHN[+k[1]]);
  const EN = k => (k === 'xend' ? '真の結末' : /best$/.test(k) ? '幸せな結末' : /good$/.test(k) ? '静かな結末' : '苦い結末');
  const OWN = k => (/^(best|good|bad)$/.test(k.slice(1)) ? B.RT[k[0]] : ''); // その結末の相手
  const TIP = k => (k === 'xend' ? '' : k === 'bad1' ? 'ひとりで抱えこまずに、だれかに相談してみましょう。' : k === 'bad2' ? '名前を書かない道も、あったかもしれません。' : /best$/.test(k) ? '' : '自由時間に会いに行ったり、相手の気持ちによりそう言葉を選ぶと、別の結末に近づきます。');

  /* ---------- 線画 ---------- */
  const svg = p => `<svg class="ic" viewBox="0 0 48 48" aria-hidden="true">${p}</svg>`, icon = c => svg(BCLUE[c][0]);
  const MEDAL = '<circle cx="24" cy="18" r="11"/><path d="M24 11l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7zM17 27l-4 15 11-5 11 5-4-15"/>';

  /* 横に並べるアイコンのボタン。TI … 絵、tabs([[しるし, 値, 絵, 名前, 札]]) */
  const TI = {
    gear: '<circle cx="24" cy="24" r="6.5"/><path d="M24 5v6M24 37v6M5 24h6M37 24h6M10.6 10.6l4.2 4.2M33.2 33.200l4.2 4.200M10.6 37.400l4.2-4.200M33.2 14.800l4.2-4.2"/><circle cx="24" cy="24" r="13"/>',
    gal: '<rect x="6" y="9" width="36" height="30" rx="1.5"/><path d="M6 33l10-10 8 8 6-6 12 11"/><circle cx="32" cy="17.5" r="3.5"/>',
    album: '<path d="M24 12C19 8 12 7 5 8v30c7-1 14 0 19 4 5-4 12-5 19-4V8c-7-1-14 0-19 4zM24 12v30"/><path d="M33.5 25.500c-5-3.6-5-8.5-2-8.5 1.2 0 2 1 2 2 0-1 .8-2 2-2 3 0 3 4.9-2 8.500z"/>',
    load: '<path d="M13 6h22v36L24 33 13 42z"/><path d="M19 15h10M19 21h10"/>',
    chart: '<circle cx="24" cy="8" r="4"/><circle cx="10" cy="26" r="4"/><circle cx="24" cy="26" r="4"/><circle cx="38" cy="26" r="4"/><circle cx="24" cy="42" r="3"/><path d="M24 12v10M21 11L12 22M27 11l9 11M24 30v9M12 30l9.5 10M36 30l-9.5 10"/>',
    ach: '<path d="M7 14l8 8 9-13 9 13 8-8-4 23H11zM11 41h26"/>',
    phone: '<rect x="13" y="5" width="22" height="38" rx="3.5"/><path d="M21 38h6M18 14h12v9h-7l-3 3v-3h-2z"/>',
    note: '<circle cx="20" cy="20" r="13"/><path d="M30 30l12 12"/><path d="M14 18c1.5-3 4-4.5 7-4.5"/>',
    diary: '<path d="M10 6h26a3 3 0 0 1 3 3v33H13a3 3 0 0 1-3-3zM16 6v36"/><path d="M27.5 27c-6-4.2-6-10-2.4-10 1.4 0 2.4 1.2 2.4 2.4 0-1.2 1-2.4 2.4-2.4 3.6 0 3.6 5.8-2.4 10z"/>',
    full: '<path d="M7 17V7h10M31 7h10v10M41 31v10H31M17 41H7V31"/>',
    home: '<path d="M5 23L24 7l19 16M11 19v22h26V19M20 41V29h8v12"/>',
    save: '<path d="M40 7C24 9 14 19 11 34l-3 8M11 34c12 2 24-6 29-27M17 28l12-11"/>',
    log: '<path d="M6 9h36v23H22l-9 8v-8H6zM13 17h22M13 24h14"/>',
    ttl: '<path d="M6 7h36M9 7c0 14-1 24-3 34h11c3-10 4-20 3-34M39 7c0 14 1 24 3 34H31c-3-10-4-20-3-34"/>',
  };
  const tab = ([a, v, name, badge]) => `<button data-${a}="${v}">${svg(TI[v])}<span>${name}</span>${badge ? `<i class="bdg">${badge}</i>` : ''}</button>`;
  const tabs = L => `<div class="tabs">${L.map(x => (typeof x === 'string' ? x : tab(x))).join('')}</div>`;

  /* ---------- ひとこと ---------- */
  /* 話の終わりの幕に出る、エモートとひとこと */
  const BYE = {
    ritsu: [['👋', 'えへへ……。また、あした、です。'], ['🥺', 'もう、おしまい……？　……また、来てくださいね。'], ['🎵', '帰り道、鼻歌、うたっちゃいそうです。']],
    allen: [['😉', 'つづきは、また今度。……待たせないでよ？'], ['😏', '今日のぼく、高くつくからね。'], ['💫', '……ばいばい。ほんとに、来てよね。']],
    rei: [['☕', '……気をつけて、帰れ。'], ['🌙', '……もう、遅い。続きは、また。'], ['🤝', '……悪くない、時間だった。']],
  };
  /* 登場の札に出る言葉 */
  const LINE = { ritsu: '泣いた数だけ、強くなれる', allen: 'その笑顔は、いくらで売れる', rei: '言えなかった、ひとことがある' };
  const MARK = { heart: '♥', sweat: '💧', angry: '💢', note: '♪', bang: '！' };
  return {
    many, petals, air, FU, tone, ribbon, img, fc, head, spr, wear, AIRS, POS, RK, label, EN, OWN, TIP, svg, TI, tabs, MEDAL, BYE, LINE, MARK, bodyN, icon,
  };
})();
