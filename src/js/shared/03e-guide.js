/* ゲームで共用 — 03e-guide.js：「設定」から開くルールの説明（にじるーむは「遊び方」、ほかは「ルール」）
 * 中身は各ゲームの guide.js（ばぼるーむは user/91-guide.js）の GUIDE。{ name, lead, secs: [[見出し, 前置き, { cards, list, steps, phases, table, board, note, after }]] }
 * 中身は自分たちで書いた文（外からの文字は入れない）なので、<b> や <ul> をそのまま使ってよい */
function guideBody(o) {
  const tb = L => `<dl class="gtb">${L.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>`;
  return [
    o.board ? `<div class="gbd" role="img" aria-label="フロントが前、左右にウィング、フロントの後ろにバック、いちばん手前にベース"><i class="f">フロント</i><i class="w1">ウィング</i><i class="w2">ウィング</i><i class="k">バック</i><i class="s">ベース</i></div>` : '',
    o.cards ? `<div class="gcs">${o.cards.map(([a, b]) => `<div><b>${a}</b><span>${b}</span></div>`).join('')}</div>` : '',
    o.steps ? `<ol class="gst">${o.steps.map(x => `<li><span>${x}</span></li>`).join('')}</ol>` : '',
    o.phases ? `<ol class="gst gph">${o.phases.map(([a, b]) => `<li><div><b>${a}</b><div>${b}</div></div></li>`).join('')}</ol>` : '',
    o.list ? `<ul class="gul">${o.list.map(x => `<li>${x}</li>`).join('')}</ul>` : '', o.table ? tb(o.table) : '',
    o.after ? `<h4>${o.after.head}</h4>${tb(o.after.table)}` : '', o.note ? `<p class="gnt">${o.note}</p>` : '',
  ].join('');
}
function renderGuide() {
  $('#guide').innerHTML = `<h2 class="vtitle mb12">${GUIDE.name}</h2><p>${GUIDE.lead}</p><nav class="gnv" aria-label="もくじ">${GUIDE.secs.map(([h], i) => `<button type="button" data-gj="${i}">${h}</button>`).join('')}</nav>${GUIDE.secs.map(([h, p, o], i) => `<section class="box gsc" id="gs${i}"><h3>${h}</h3>${p ? `<p>${p}</p>` : ''}${guideBody(o)}</section>`).join('')}`;
}
document.addEventListener('click', e => { const g = e.target.closest('[data-gj]'); if (g) $('#gs' + g.dataset.gj).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth', block: 'start' }); if (e.target.closest('#setguide')) { renderGuide(); show('guide'); } });
