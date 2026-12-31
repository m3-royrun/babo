/* バボカ!!BREAK 対戦シミュレーター — 03-ui-common.js
 * カード表示の部品、上のタブの画面切替
 * ほかのファイルとは、トップレベルの変数・関数で共有しています（index.html に書いた順で読み込みます） */

/* ========== テキスト解析（タイミング） ========== */
function parsePh(str) {
  return Object.entries(PH)
    .filter(([k, n]) => String(str || '').includes(n) || String(str || '').includes(k))
    .map(([k]) => k);
}

/* ========== カード表示部品 ========== */
const statsHTML = c =>
  `<div class="stats">${P.map(k => `<span><i>${PS[k]}</i><b>${c[k] == null ? '－' : c[k]}</b></span>`).join('')}</div>`;
function cardInfo(c) {
  return `<div class="ci${IMG[c.id] ? ' hasimg' : ''}">${IMG[c.id] ? `<div class="cimg" style="${imgCss(c.id)}"></div>` : ''}<div class="t"><b>${esc(c.name)}</b><span class="mute">${esc(c.no)}${c.rar ? ' <span class="tag">' + esc(c.rar) + '</span>' : ''}${parallelOf(c) ? ' <span class="tag kw">パラレル</span>' : ''}</span></div>
<div>${
    c.type === 'event'
      ? '<span class="tag ev">イベント</span>' +
        evPh(c)
          .map(p => `<span class="tag">${PH[p]}</span>`)
          .join('')
      : `<span class="tag">${esc(c.pos)}</span><span class="tag">${esc(c.grade)}</span>`
  }<span class="tag">${esc(c.aff)}</span></div>
${c.type === 'char' ? statsHTML(c) : ''}${c.text ? `<div class="ctext">${esc(c.text)}</div>` : ''}${
    hasSkill(c) ? `<div class="swhere">▶ スキル：${esc(skillWhere(c).text)}</div>` : ''
  }</div>`;
}
/* ---------- カードの並べ方・探し方（デッキ画面・カードリスト・エリアの一覧などで共通） ---------- */
const byNo = (a, b) => String(a.no).localeCompare(String(b.no)) || String(a.id).localeCompare(String(b.id));
const byKind = (a, b) => (a.type === b.type ? 0 : a.type === 'char' ? -1 : 1);
/* キャラ→イベント、名前順（同じ名前なら番号順） */
const byKindName = (a, b) => byKind(a, b) || a.name.localeCompare(b.name, 'ja') || byNo(a, b);
/* so：''（番号順）| 'name'（名前順）| パラメータのキー（高い順） */
function sortCards(list, so) {
  if (so === 'name') return list.sort((a, b) => a.name.localeCompare(b.name, 'ja') || byNo(a, b));
  if (so) return list.sort((a, b) => (b[so] ?? -1) - (a[so] ?? -1) || byNo(a, b));
  return list.sort(byNo);
}
/* フリーワード（空白区切り・すべて含む）で、名前・番号・所属・テキストなどを探す */
const wordsOf = q =>
  String(q || '')
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
const textHit = (c, w) =>
  !w.length ||
  w.every(t => [c.name, c.no, c.rar, c.aff, c.pos, c.grade, c.text].join(' ').toLowerCase().includes(t));

/* カード1枚の情報を「閉じる」だけのダイアログで見せる */
const cardDlg = c => openDlg(`${cardInfo(c)}${typeof Own === 'undefined' ? '' : Own.row(c)}<button value="x">閉じる</button>`); // Own.row … 持っている枚数（16p-own.js）
/* ログ1行の HTML。カード名（01-core.js の cnLinks が控えた所）は水色のボタンにして、タップでそのカードを見せる
   控えはオンライン対戦で相手からも届くので、形を確かめてから使う */
function logTx(l) {
  const t = String(l.t);
  let h = '',
    at = 0;
  for (const x of Array.isArray(l.c) ? l.c : []) {
    if (!Array.isArray(x)) continue;
    const [a, n, id] = x;
    if (!Number.isInteger(a) || !Number.isInteger(n) || n < 1 || a < at || a + n > t.length || typeof id !== 'string') continue;
    h += `${esc(t.slice(at, a))}<button type="button" class="lgc" data-lgc="${esc(id)}">${esc(t.slice(a, a + n))}</button>`;
    at = a + n;
  }
  return h + esc(t.slice(at));
}
/* ログのカード名をタップ：ログやメニューは開いたまま、その上にカードを重ねて出す */
document.addEventListener(
  'click',
  e => {
    const b = e.target.closest?.('[data-lgc]');
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    const id = b.dataset.lgc,
      was = window.peeking;
    window.peeking = true; // 2枚目のダイアログ（03b-dialog.js の dlg2）に出す
    FLIPNEXT = !!b.closest('dialog.flip');
    try {
      if (typeof infoDlg === 'function') infoDlg(id);
      else if (card(id)) cardDlg(card(id));
    } finally {
      window.peeking = was;
      FLIPNEXT = false;
    }
  },
  true,
);
/* エリアの一覧の並べ方（ドロップエリア・墓地など）。選んだものは端末に残す。opts：[[値, 名前], …]（はじめの1つが、いつもの並び） */
const zoneOrd = opts => (opts.find(o => o[0] === store.get('zoneOrd', '')) || opts[0])[0];
const zoneOrdH = opts => `<div class="zord" role="group" aria-label="並べ方">${opts.map(([v, n]) => `<button type="button" data-zord="${v}" aria-pressed="${v === zoneOrd(opts)}">${n}</button>`).join('')}</div>`;
/* 一覧を開いたあとに呼ぶ。again：並べなおして、もう一度開く */
function zoneOrdOn(again) {
  document.querySelectorAll('dialog[open] [data-zord]').forEach(b => {
    b.onclick = () => {
      const D = b.closest('dialog'),
        was = window.peeking;
      store.set('zoneOrd', b.dataset.zord);
      window.peeking = D.id === 'dlg2';
      FLIPNEXT = D.classList.contains('flip');
      again();
      window.peeking = was;
    };
  });
}
/* スキルをいつ・どこで使えるかを、読み取った結果から文章にする（ng：読み取れていない） */
function skillWhere(c) {
  let sk;
  try {
    sk = skillsOf(c)[0];
  } catch (e) {
    return { text: '読み取れません（' + e.message + '）', ng: true };
  }
  if (!sk) return { text: 'なし', ng: false };
  const A = { serve: 'サーブ', block: 'ブロック', receive: 'レシーブ', toss: 'トス', attack: 'アタック' };
  const turn1 = sk.turn1 ? '（ターン1）' : '';
  if (sk.kind === 'appear')
    return sk.areas.length
      ? {
          text:
            (sk.areas.includes('any') ? 'コートのどこか' : sk.areas.map(a => A[a] + 'エリア').join('・')) +
            'に登場した時' +
            turn1,
        }
      : { text: '登場時スキルだが、登場するエリアが読めません', ng: true };
  if (sk.kind === 'hand')
    return sk.phases.length
      ? { text: '手札から：' + sk.phases.map(p => PH[p] + 'フェイズ').join('・') + turn1 }
      : { text: '手札から使うスキルだが、フェイズが読めません', ng: true };
  if (sk.kind === 'event') {
    const ph = evPh(c);
    return ph.length
      ? { text: 'イベント：' + ph.map(p => PH[p]).join('・') + turn1 }
      : { text: 'イベントだが、使うタイミングが読めません', ng: true };
  }
  if (sk.kind === 'alias') return { text: 'カード名の扱い（常に有効）' };
  if (sk.kind === 'trig') {
    if (!sk.trigger) return { text: '発動の条件が読めません（⚡手動）', ng: true };
    const m = selfRoleCond(sk);
    return {
      text:
        sk.trigger +
        (m ? `（${m[1]}の時だけ）` : '') +
        (trigParse(sk) ? '' : '（自動で判定できないので⚡で手動）'),
    };
  }
  return { text: '種類が読めません', ng: true };
}

/* ========== 画面切替 ========== */
let view = 'play';
function show(v) {
  /* 自己テスト中は試合画面を開かない（テスト用の試合が動いているため） */
  if (v === 'game' && window.selfTestBusy) return toast('自己テスト中です。終わるまで待ってください');
  view = v;
  document.body.classList.toggle('ingame', v === 'game');
  document.querySelectorAll('.view').forEach(e => e.classList.toggle('on', e.id === 'v-' + v));
  document
    .querySelectorAll('#nav button')
    .forEach(b =>
      b.classList.toggle('on', b.dataset.view === navOf(v)),
    );
  if (v === 'cards') renderCards();
  if (v === 'clist') renderCardList();
  if (v === 'decks') {
    deckMode = 'list';
    if (typeof Many !== 'undefined') Many.reset();
    renderDecks();
  }
  if (v === 'recs') renderRecs();
  if (v === 'friend') Friend.open();
  if (v === 'set') renderSettings();
  if (v === 'play') renderSetup();
  if (v === 'game') renderGame();
  window.scrollTo(0, 0);
}
/* 管理者用の画面は、管理者用アプリ（Supabase で role = admin を確かめた人だけが開ける）にだけある。
   以前のアプリ内パスワードは使わない */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-view]');
  if (b) {
    const go = () => {
      if (b.dataset.view === 'play' && G && !G.over) {
        show('game');
        return;
      }
      show(b.dataset.view);
    };
    /* デッキを編集中で保存していない時は、ほかのタブへ移る前に聞く */
    if (view === 'decks' && typeof guardLeave === 'function') return guardLeave(go);
    go();
  }
});

/* カードを並べる列の数：選んだ数（スマホの幅が基準）を、画面の幅に合わせて増やす
   （iPad・スマホ横向きは2倍、パソコンの広い画面は3倍。カードが大きくなりすぎないように） */
const gridK = () => (innerWidth >= 1100 ? 3 : innerWidth >= 700 ? 2 : 1);
function setCols(el, n) {
  el.dataset.cols0 = n;
  el.style.setProperty('--cols', n * gridK());
}
window.addEventListener('resize', () =>
  document.querySelectorAll('[data-cols0]').forEach(el => el.style.setProperty('--cols', +el.dataset.cols0 * gridK())),
);

/* ========== カード裏面（全部のゲームで共用） ==========
 * 管理者がマスタに入れた裏面の画像（IMG['@back']）を、デッキ・手札の裏・セットカード・ハートなどにあてる。
 * 画像がなければ、もとのデザインのまま。見た目は game.css の .hasback、管理者用の画面は 25-back.js
 * 2つ目（IMG['@back2']。にじななのカラーカード）は .hasback2 と --cbk2 で、使う所は各ゲームの css に書く */
const backNow = {}; // { '@back': { src, url } }
function applyBack() {
  const el = document.documentElement;
  for (const [id, n] of [['@back', ''], ['@back2', '2']]) {
    const d = IMG[id] || '',
      o = (backNow[id] = backNow[id] || { src: '', url: '' });
    if (d === o.src) continue;
    if (o.url) URL.revokeObjectURL(o.url);
    o.url = d.startsWith('data:') ? URL.createObjectURL(b64Blob(d)) : '';
    o.src = d;
    el.classList.toggle('hasback' + n, !!d);
    if (d) el.style.setProperty('--cbk' + n, `url("${o.url || d}")`);
    else el.style.removeProperty('--cbk' + n);
  }
  if (typeof drawBack === 'function') drawBack();
}

/* 操作欄のログ（.recent）とカードの説明（.sdt）を指でスクロールできるようにする。対戦画面を描きなおした後に呼ぶ。
 * 自分でスクロールした所は、中身が同じ間はそのまま。ログは、一番新しいできごとの頭から見せる。続きがある側をうすくして知らせる（クラス up・dn） */
const SCROLL_AT = {};
const recentBox = (rows, tap) => `<div class="recent"${tap ? ' data-g="log" role="button" tabindex="0" aria-label="直近のできごと（上下にスクロール・タップでログを開く）"' : ''}>${rows}</div>`;
function scrollFix(root) {
  root.querySelectorAll('.actbar .recent, .actbar .sdt, .pktx').forEach(e => {
    const n = e.classList[0], k = e.textContent, o = SCROLL_AT[n], keep = o && o.k === k && o.by, last = n === 'recent' && e.lastElementChild;
    e.scrollTop = keep ? o.y : last ? last.offsetTop : 0;
    const y0 = e.scrollTop, mark = by => { SCROLL_AT[n] = { k, y: e.scrollTop, by }; e.classList.toggle('up', e.scrollTop > 2); e.classList.toggle('dn', e.scrollHeight - e.scrollTop - e.clientHeight > 2); };
    mark(keep); e.addEventListener('scroll', () => mark(keep || Math.abs(e.scrollTop - y0) > 2), { passive: true });
  });
}
document.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('.recent[data-g]')) { e.preventDefault(); e.target.click(); } });
/* 対戦準備：自分と相手のデッキ（機士）を入れ替える（名前はそのまま） */
$('#sdswap')?.addEventListener('click', () => {
  const a = $('#sd0'),
    b = $('#sd1');
  [a.value, b.value] = [b.value, a.value];
  a.dispatchEvent(new Event('change', { bubbles: true }));
});
