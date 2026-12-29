/* ゲームで共用 — 03e-guide.js：「設定」から開くルールの説明（にじななは「遊び方」、ほかは「ルール」）
 * 中身は各ゲームの guide.js（バボカは user/91-guide.js）の GUIDE。{ name, lead, secs: ['章の名前', [見出し, 前置き, { cards, list, steps, phases, table, note, after }]] }
 * 中身は自分たちで書いた文（外からの文字は入れない）なので、<b> や <ul> をそのまま使ってよい */
function guideBody(o) {
  const tb = L => `<dl class="gtb">${L.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>`;
  return [
    o.cards ? `<div class="gcs">${o.cards.map(([a, b]) => `<div><b>${a}</b><span>${b}</span></div>`).join('')}</div>` : '',
    o.steps ? `<ol class="gst">${o.steps.map(x => `<li><span>${x}</span></li>`).join('')}</ol>` : '',
    o.phases ? `<ol class="gst gph">${o.phases.map(([a, b]) => `<li><div><b>${a}</b><div>${b}</div></div></li>`).join('')}</ol>` : '',
    o.list ? `<ul class="gul">${o.list.map(x => `<li>${x}</li>`).join('')}</ul>` : '', o.table ? tb(o.table) : '',
    o.after ? `<h4>${o.after.head}</h4>${tb(o.after.table)}` : '', o.note ? `<p class="gnt">${o.note}</p>` : '',
  ].join('');
}
/* 章ごとに分けて、1つの章だけを出す。n … 出す章（0から） */
function renderGuide(n = 0) {
  const C = []; for (const x of GUIDE.secs) typeof x === 'string' ? C.push([x, []]) : C.at(-1)[1].push(x);
  const go = (k, cls, t) => (C[k] ? `<button type="button" class="${cls}" data-gc="${k}">${t}</button>` : '<span></span>');
  $('#guide').innerHTML = `<h2 class="vtitle mb12">${GUIDE.name}</h2>${n ? '' : `<p>${GUIDE.lead}</p>`}
<nav class="gnv" aria-label="章">${C.map(([t], k) => `<button type="button" data-gc="${k}"${k === n ? ' class="on" aria-current="true"' : ''}><i>第${k + 1}章</i>${t}</button>`).join('')}</nav>
${C[n][1].map(([h, p, o]) => `<section class="box gsc"><h3>${h}</h3>${p ? `<p>${p}</p>` : ''}${guideBody(o)}</section>`).join('')}
<div class="gpg">${go(n - 1, '', '← 前の章')}${go(n + 1, 'pri', '次の章 →')}</div>`;
}
document.addEventListener('click', e => {
  const g = e.target.closest('[data-gc]');
  if (g) { renderGuide(+g.dataset.gc); scrollTo(0, 0); }
  if (e.target.closest('#setguide')) { renderGuide(); show('guide'); }
});
