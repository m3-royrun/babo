/* バボカ!!BREAK 対戦シミュレーター — 04-admin.js
 * 管理者用：カード一覧・点検・カード編集・取り込み/書き出し・パラレル（番号＋レアリティ）判定
 * ほかのファイルとは、トップレベルの変数・関数で共有しています（index.html に書いた順で読み込みます） */

/* ========== カード画面 ========== */
function renderCards() {
  const q = $('#cf').value.trim(),
    t = $('#cft').value;
  const list = DB.filter(
    c => (!t || c.type === t) && (!q || [c.name, c.aff, c.pos, c.no, c.rar, c.text].join(' ').includes(q)),
  );
  $('#ccount').textContent = `${list.length} / ${DB.length} 枚`;
  $('#mstat').innerHTML = msHTML();
  const el = $('#clist'),
    grid = acView === 'grid';
  el.className = grid ? 'cgrid' : 'clist';
  document.querySelectorAll('#acv [data-av]').forEach(b => b.classList.toggle('on', b.dataset.av === acView));
  $('#accols').hidden = !grid;
  if (grid) {
    /* 画像で並べる（「カード」タブと同じ。タップで編集） */
    setCols(el, acCols);
    el.innerHTML =
      list
        .slice(0, cardMax)
        .map(
          c =>
            `<div class="ct"><button class="cti${IMG[c.id] ? ' pic' : ''}" data-edit="${esc(c.id)}" style="${imgCss(c.id)}" aria-label="${esc(c.name)}を編集">${IMG[c.id] ? '' : `<b>${esc(c.name)}</b><span>${esc(c.type === 'event' ? 'イベント' : stStr(c))}</span>`}${unsynced.has(c.id) ? '<span class="acnew">未公開</span>' : ''}</button>${acCols >= 4 ? '' : `<div class="ctl">${esc(c.name)}<span class="mute">${esc(c.no)}${c.rar ? ' ' + esc(c.rar) : ''}</span></div>`}</div>`,
        )
        .join('') +
        (list.length > cardMax ? `<button class="w100 span-all" id="cmore">もっと見る（残り${list.length - cardMax}枚）</button>` : '') ||
      '<p class="mute span-all">該当するカードがありません。</p>';
    $('#accols').innerHTML = colSelHTML(acCols);
    return;
  }
  el.innerHTML =
    list
      .slice(0, cardMax)
      .map(
        c =>
          `<div>${cardInfo(c)}<div class="row mt4"><button data-edit="${esc(c.id)}">編集</button><button class="ng" data-delc="${esc(c.id)}">削除</button></div></div>`,
      )
      .join('') +
      (list.length > cardMax
        ? `<button class="span-all" id="cmore">もっと見る（残り${list.length - cardMax}枚）</button>`
        : '') || '<p class="mute">該当するカードがありません。</p>';
}
/* カード一覧の見せ方：画像（1行に5〜1枚）／リスト（文字・編集と削除のボタンつき） */
let acView = store.get('vbsim.acView', 'grid'),
  acCols = store.get('vbsim.acCols', 4);
$('#acv').addEventListener('click', e => {
  const b = e.target.closest('[data-av]');
  if (!b) return;
  acView = b.dataset.av;
  store.set('vbsim.acView', acView);
  renderCards();
});
$('#accols').addEventListener('click', e => {
  const b = e.target.closest('[data-cols]');
  if (!b) return;
  acCols = +b.dataset.cols;
  store.set('vbsim.acCols', acCols);
  renderCards();
});
let cardMax = 60,
  adminTab = 'cards';
$('#cf').addEventListener('input', () => {
  cardMax = 60;
  renderCards();
});
$('#atabs').addEventListener('click', e => {
  const b = e.target.closest('[data-at]');
  if (!b) return;
  adminTab = b.dataset.at;
  document.querySelectorAll('#atabs [data-at]').forEach(x => x.classList.toggle('on', x === b));
  $('#acards').hidden = adminTab !== 'cards';
  $('#achk').hidden = adminTab !== 'check';
  $('#atest').hidden = adminTab !== 'test';
  $('#alearn').hidden = adminTab !== 'learn';
  $('#apub').hidden = adminTab !== 'pub';
  $('#ausers').hidden = adminTab !== 'users';
  $('#adist').hidden = adminTab !== 'dist';
  $('#alog').hidden = adminTab !== 'log';
  $('#aplog').hidden = adminTab !== 'plog';
  if (adminTab === 'dist') renderDist();
  if (adminTab === 'log') renderLogAdmin();
  if (adminTab === 'plog') renderPlayLog();
  if (adminTab === 'pub') renderPublish();
  if (adminTab === 'users') renderUsers();
  if (adminTab === 'learn') renderLearn();
  if (adminTab === 'check') renderCheck();
  if (adminTab === 'test') renderSelfTest();
});
/* ---------- 点検：マスタ（カード・デッキ・対戦記録）とコードの状態を一覧にする ---------- */
const KNOWN_KW = [
  '登場',
  '手札',
  'ターン1',
  'ドシャット',
  'ワンタッチ',
  'フェイント',
  'ツーアタック',
  'Aパス',
  'バックアタック',
  'ブロックアウト',
  '同時多発位置差攻撃',
  'サーブ',
  'ブロック',
  'ドロー',
  'レシーブ',
  'トス',
  'アタック',
  'サーブフェイズ',
  'ブロックフェイズ',
  'ドローフェイズ',
  'レシーブフェイズ',
  'トスフェイズ',
  'アタックフェイズ',
  'サーブエリア',
  'ブロックエリア',
  'レシーブエリア',
  'トスエリア',
  'アタックエリア',
  'コート',
];
function checkItems() {
  const sec = [],
    add = (title, items, level = 'w', note = '') => sec.push({ title, items, level, note });
  const label = c => `${c.no || c.id} ${c.name}`;
  /* カード */
  add('名前・番号がないカード', DB.filter(c => !c.name || !c.no).map(label), 'e');
  const byNo = new Map();
  for (const c of DB) if (c.no) byNo.set(c.no, [...(byNo.get(c.no) || []), c]);
  add(
    '同じ番号のカード（パラレル）',
    [...byNo.values()]
      .filter(a => a.length > 1)
      .map(a => `${a[0].no}：${a.map(c => c.id + (c.rar ? `（${c.rar}）` : '')).join(' / ')}`),
    'i',
    '画像が違う場合は正常です',
  );
  add(
    'プレイタイミングがないイベント',
    DB.filter(c => c.type === 'event' && !evPh(c).length).map(label),
    'e',
  );
  add(
    'パラメータがすべて「－」のキャラ',
    /* ボール拾いはパラメータを持たないのが正しいので除く */
    DB.filter(c => c.type === 'char' && P.every(k => c[k] == null) && !/ボール/.test(c.pos)).map(label),
    'e',
  );
  add('所属が空のカード', DB.filter(c => !c.aff).map(label));
  add(
    '番号とレアリティが同じカードが複数',
    [...byNo.values()]
      .flatMap(a => a.filter((c, k) => c.rar && a.some((x, j) => j < k && x.rar === c.rar)))
      .map(label),
    'e',
  );
  add(
    'レアリティが空のカード',
    DB.filter(c => !c.rar).map(label),
    'i',
    '公式カードリストから取り込み直すと入ります',
  );
  add(
    '学年が空のキャラ',
    DB.filter(c => c.type === 'char' && !c.grade && !/[1-3]年/.test(c.aff)).map(label),
    'i',
  );
  add('画像がないカード', DB.filter(c => !IMG[c.id]).map(label), 'i');
  add('まだ公開していない変更があるカード', DB.filter(c => unsynced.has(c.id)).map(label), 'i');
  /* スキル */
  const errs = [],
    manual = [],
    unknownKw = [];
  for (const c of DB) {
    if (!hasSkill(c)) continue;
    let sk;
    try {
      sk = skillsOf(c)[0];
    } catch (e) {
      errs.push(`${label(c)}：${e.message}`);
      continue;
    }
    if (sk && sk.kind === 'trig' && !trigParse(sk))
      manual.push(`${label(c)}：${sk.trigger || '（誘発条件が読めません）'}`);
    for (const m of normT(c.text).matchAll(/\[=([^\](]+)/g))
      if (!KNOWN_KW.includes(m[1].replace(/[〈<].*$/, ''))) unknownKw.push(`${label(c)}：[=${m[1]}]`);
  }
  add('スキル解析でエラーが出るカード', errs, 'e');
  add('自動で発動しない誘発スキル（⚡ボタンで手動）', manual, 'i', '「〜した時」の条件が登場以外のもの');
  add('未対応のキーワード', unknownKw, 'w');
  /* スキルが使える場所・タイミング */
  const where = DB.filter(hasSkill).map(c => ({ c, w: skillWhere(c) }));
  add(
    'スキルが使える場所・タイミングが読めないカード',
    where.filter(x => x.w.ng).map(x => `${label(x.c)}：${x.w.text}`),
    'e',
  );
  add(
    'イベントのタイミングがテキストと違うカード',
    DB.filter(c => {
      if (c.type !== 'event' || !(c.ph || []).length) return false;
      const t = ((skillsOf(c)[0] || {}).phases || []).slice().sort().join();
      return t && t !== c.ph.slice().sort().join();
    }).map(label),
    'w',
    '登録されたタイミングとテキストの [=〜] が一致していません',
  );
  add(
    'スキルが使える場所の一覧（全カード）',
    where.filter(x => !x.w.ng).map(x => `${label(x.c)}：${x.w.text}`),
    'i',
    'カードのテキストから読み取った結果です。実際のカードと違うものがあれば教えてください',
  );
  /* デッキ */
  const deckIssues = [];
  for (const d of DECKS) {
    const k = deckCheck(d);
    if (k.errs.length) deckIssues.push(`${d.name}：${k.errs.join('、')}`);
  }
  add('構築条件を満たさないデッキ', deckIssues, 'w');
  /* 対戦記録 */
  const unk = v => !String(v || '').trim() || /^[？?]$/.test(String(v).trim());
  add(
    '相手のデッキか名前が不明の記録',
    RECS.filter(r => unk(r.opp) || unk(r.name)).map(
      r => `${r.date} ${recDeckName(r)} vs ${r.opp || '？'}（${r.name || '名前なし'}）`,
    ),
    'w',
  );
  add(
    '日付がおかしい記録',
    RECS.filter(r => !/^\d{4}-\d{2}-\d{2}$/.test(r.date)).map(r => `${r.id} ${r.date}`),
    'e',
  );
  const envOrder = [...new Set(RECS.map(r => r.env).filter(Boolean))];
  const oddDate = [];
  for (const env of envOrder) {
    const ds = RECS.filter(r => r.env === env)
      .map(r => r.date)
      .sort();
    const mid = ds[ds.length >> 1];
    for (const r of RECS)
      if (r.env === env && mid && Math.abs(new Date(r.date) - new Date(mid)) > 1000 * 60 * 60 * 24 * 200)
        oddDate.push(`${r.date} ${env} ${recDeckName(r)} vs ${r.opp}`);
  }
  add('環境と日付が大きくずれている記録', oddDate, 'w', '入力ミスの可能性');
  add(
    '環境が空の記録',
    RECS.filter(r => !r.env).map(r => `${r.date} ${recDeckName(r)} vs ${r.opp}`),
    'i',
  );
  /* コード */
  add('このページで起きたエラー', ERRLOG.slice(-30), 'e');
  return sec;
}
function renderCheck() {
  const sec = checkItems(),
    bad = sec.filter(x => x.items.length && x.level === 'e').length;
  $('#achk').innerHTML =
    `<div class="tiles"><div><i>カード</i><b>${DB.length}</b></div><div><i>デッキ</i><b>${DECKS.length}</b></div><div><i>対戦記録</i><b>${RECS.length}</b></div><div><i>要対応</i><b class="${bad ? 'bad' : 'ok'}">${bad}</b></div></div>
<p class="mb8">${msHTML()}</p>
<div class="row mb8"><button type="button" id="chkre" class="pri">もう一度点検</button><span class="mute">マスタ：${esc(MS)}・未公開 ${unsynced.size}枚</span></div>
<div class="chk">${sec
      .map(
        x =>
          `<details${x.items.length && x.level === 'e' ? ' open' : ''}><summary>${esc(x.title)}<span class="n${x.items.length ? (x.level === 'e' ? ' e' : x.level === 'w' ? ' w' : '') : ''}">${x.items.length ? x.items.length + '件' : 'なし'}</span></summary>${x.note ? `<p class="mute m0 mt4">${esc(x.note)}</p>` : ''}${
            x.items.length
              ? `<ul>${x.items
                  .slice(0, 2000)
                  .map(t => `<li>${esc(t)}</li>`)
                  .join('')}${x.items.length > 2000 ? `<li>…ほか${x.items.length - 2000}件</li>` : ''}</ul>`
              : ''
          }</details>`,
      )
      .join('')}</div>`;
}
$('#achk').addEventListener('click', e => {
  if (e.target.id === 'chkre') renderCheck();
});
$('#cft').addEventListener('change', renderCards);
$('#clist').addEventListener('click', e => {
  if (e.target.id === 'cmore') {
    cardMax += 60;
    renderCards();
    return;
  }
  const ed = e.target.closest('[data-edit]');
  if (ed) editCard(ed.dataset.edit);
  const d = e.target.closest('[data-delc]');
  if (d)
    confirmDlg(`「${card(d.dataset.delc)?.name}」を削除しますか？`, () => {
      delImg(d.dataset.delc);
      masterDel([d.dataset.delc]);
      DB = DB.filter(c => c.id !== d.dataset.delc);
      saveDB();
      renderCards();
    });
});
$('#cadd').addEventListener('click', () => editCard(null));
$('#cio').addEventListener('click', ioDlg);

function editCard(id) {
  /* 画像の選択（undefined：変更なし／null：外す／data URL：新しい画像） */
  let pic;
  const c = id
    ? card(id)
    : {
        id: '',
        no: '',
        name: '',
        type: 'char',
        aff: '',
        grade: '',
        pos: '',
        sv: null,
        bl: null,
        rc: null,
        ts: null,
        at: null,
        ph: [],
        text: '',
      };
  openDlg(
    `<h3>${id ? 'カードを編集' : '新規カード'}</h3>
<div class="f2"><label>カード番号<input name="no" value="${esc(c.no)}" placeholder="HV-P01-001"></label><label>種類<select name="type"><option value="char"${c.type === 'char' ? ' selected' : ''}>キャラ</option><option value="event"${c.type === 'event' ? ' selected' : ''}>イベント</option></select></label></div>
<label>カード名<input name="name" value="${esc(c.name)}" required></label>
<div class="f2"><label>所属（複数は / 区切り）<input name="aff" value="${esc(c.aff)}"></label><label>ポジション<input name="pos" value="${esc(c.pos)}" placeholder="WS / MB / S / Li …"></label></div>
<div class="f2"><label>学年<input name="grade" value="${esc(c.grade)}"></label><label>レアリティ<input name="rar" value="${esc(c.rar || '')}" placeholder="R / SR / P …"></label></div>
<div class="f5">${P.map(k => `<label>${PN[k]}<input name="${k}" inputmode="numeric" value="${c[k] == null ? '-' : c[k]}"></label>`).join('')}</div>
<div><span class="mute">プレイタイミング（イベント）</span><div class="phs">${Object.entries(PH)
      .map(
        ([k, n]) =>
          `<label><input type="checkbox" name="ph" value="${k}"${(c.ph || []).includes(k) ? ' checked' : ''}>${n}</label>`,
      )
      .join('')}</div></div>
<label>テキスト（公式のスキル文をそのまま貼ると、対戦中にスキルとして動きます）<textarea name="text" rows="4">${esc(c.text)}</textarea></label>
<div class="edimg"><div class="edimg-p" id="cimgp"></div><div class="edimg-b"><span class="mute">カード画像</span><label class="filebtn">端末から画像を選ぶ<input type="file" id="cimgf" accept="image/*"></label><button type="button" class="ng" id="cimgx">画像を外す</button><span class="mute fs13" id="cimgm"></span></div></div>
<div class="row"><button value="save" class="pri">保存</button><button value="cancel" formnovalidate>キャンセル</button></div>`,
    v => {
      if (v !== 'save') return;
      const f = new FormData(dlgf),
        g = k => String(f.get(k) || '').trim();
      const n = {
        id: c.id || g('no') || 'c' + Date.now(),
        no: g('no'),
        name: g('name'),
        type: g('type'),
        aff: g('aff'),
        grade: g('grade'),
        pos: g('pos'),
        text: g('text'),
        ph: f.getAll('ph'),
      };
      if (g('rar')) n.rar = g('rar');
      P.forEach(k => (n[k] = n.type === 'event' ? null : toNum(g(k))));
      /* カード番号＋レアリティで見分ける：同じ番号が既にあれば「番号-レアリティ」をIDにする */
      if (!id && card(n.id) && n.rar && !card(n.no + '-' + n.rar)) n.id = n.no + '-' + n.rar;
      if (!id && card(n.id)) n.id = n.id + '-' + Date.now().toString(36);
      if (id) {
        const old = card(id);
        /* 画像を変えていなければ、マスタの画像（imgKey）をそのまま使う */
        if (old && old.imgKey && pic === undefined) n.imgKey = old.imgKey;
        DB[DB.findIndex(x => x.id === id)] = n;
      } else DB.push(n);
      /* 画像：選んだ画像は端末に保存し、マスタへは「公開」のときにアップロードする */
      if (pic) setImg(n.id, pic);
      else if (pic === null) delImg(n.id);
      saveDB();
      renderCards();
      masterPut([n]);
    },
  );
  const preview = () => {
    const d = pic === undefined ? IMG[c.id] : pic;
    $('#cimgp').style.backgroundImage = d && okImg(d) ? `url('${d}')` : '';
    $('#cimgp').textContent = d && okImg(d) ? '' : '画像なし';
    $('#cimgx').hidden = !(d && okImg(d));
  };
  preview();
  $('#cimgf').addEventListener('change', async e => {
    const f = e.target.files[0];
    if (!f) return;
    $('#cimgm').textContent = '読み込み中…';
    try {
      pic = await cardThumb(f);
      $('#cimgm').textContent = '保存すると反映されます';
    } catch (err) {
      $('#cimgm').textContent = 'この画像は読み込めませんでした（JPEG・PNG・WebP を選んでください）';
    }
    preview();
  });
  $('#cimgx').addEventListener('click', () => {
    pic = null;
    $('#cimgf').value = '';
    $('#cimgm').textContent = '保存すると画像を外します';
    preview();
  });
}
/* 取り込む画像の横幅。ブックマークレット（BM_SRC）の IW と同じにする */
const IMG_W = 480;
/* きれいに縮める：一度に縮めると線がギザギザになるので、半分ずつ縮めていく */
function shrinkImg(src, w, h) {
  const tw = Math.min(IMG_W, w),
    th = Math.round((h * tw) / w);
  for (;;) {
    const nw = Math.max(tw, Math.ceil(w / 2)),
      nh = nw === tw ? th : Math.ceil(h / 2),
      cv = document.createElement('canvas');
    cv.width = nw;
    cv.height = nh;
    const g = cv.getContext('2d');
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, 0, 0, w, h, 0, 0, nw, nh);
    if (nw === tw) return cv.toDataURL('image/jpeg', 0.85);
    src = cv;
    w = nw;
    h = nh;
  }
}
/* 端末の画像を、取り込み時と同じ大きさの JPEG にする */
async function cardThumb(file) {
  let src;
  try {
    src = await createImageBitmap(file);
  } catch (e) {
    /* createImageBitmap が使えない端末では <img> で読む */
    src = await new Promise((ok, ng) => {
      const im = new Image(),
        u = URL.createObjectURL(file);
      im.onload = () => {
        URL.revokeObjectURL(u);
        ok(im);
      };
      im.onerror = () => {
        URL.revokeObjectURL(u);
        ng(new Error('decode'));
      };
      im.src = u;
    });
  }
  const sw = src.width || src.naturalWidth,
    sh = src.height || src.naturalHeight;
  if (!sw || !sh) throw new Error('size');
  const d = shrinkImg(src, sw, sh);
  if (!okImg(d)) throw new Error('encode');
  return d;
}

function ioDlg() {
  /* 選んだファイルの中身。大きい（全カードで約100MB）ので入力欄には入れず、ここに持つ */
  let ioText = null,
    ioLoading = false;
  openDlg(
    `<h3>取り込み / 書き出し</h3>
<div class="row"><button type="button" id="bmcopy" class="pri">ブックマークレットをコピー</button><a href="https://www.takaratomy.co.jp/products/haikyuvobacabreak/cardlist/" target="_blank" rel="noopener">公式カードリストを開く</a></div>
<textarea id="bmtext" rows="2" readonly style="font-size:13px;margin-top:6px;display:none"></textarea>
<textarea id="iot" rows="8" placeholder="ここに貼り付け"></textarea>
<label class="mute">またはファイルを選択（PCのブックマークレットの「ファイルに保存」はこちら）<input type="file" id="iofile" accept=".json,.csv,.txt"></label>
<label class="mute"><input type="checkbox" id="ioimg"> 画像だけ更新する（名前・数値・テキストは変えない。登録していないカードは足さない）</label>
<div class="row"><button value="add" class="pri">追加で取り込み</button><button type="button" id="ioexp">現在のカードを書き出し</button><button type="button" id="iocopy">コピー</button></div>
<div class="row"><button value="close">閉じる</button></div>
<p id="iomsg" class="mute"></p>`,
    v => {
      if (v !== 'add') return;
      try {
        if (ioLoading) throw new Error('ファイルを読み込み中です。少し待ってください');
        const imgOnly = $('#ioimg').checked;
        const list = parseImport(ioText ?? $('#iot').value);
        if (!list.length) throw new Error('カードが見つかりません');
        const apply = async () => {
          $('#iomsg').textContent = '画像を照合しています…';
          toast('取り込み中…');
          await assignIds(list, DB);
          /* 取り込む前の状態をこの端末に保存しておく（もしもの時に戻せるように） */
          store.set('vbsim.cards.backup', { at: Date.now(), cards: DB });
          if (imgOnly) return applyImgs(list);
          let ni = 0,
            kept = 0;
          for (const c of list) {
            const i = DB.findIndex(x => x.id === c.id),
              old = i >= 0 ? DB[i] : null;
            if (c.img) {
              setImg(c.id, c.img);
              delete c.img;
              ni++;
            } else if (old && old.imgKey) {
              /* 新しいデータに画像がなければ、登録済みの画像をそのまま使う（画像を消さない） */
              c.imgKey = old.imgKey;
              if (old.imgHash) c.imgHash = old.imgHash;
              kept++;
            }
            if (i >= 0) DB[i] = c;
            else DB.push(c);
          }
          saveDB();
          renderCards();
          toast(
            `${list.length}枚を取り込みました${ni ? `（新しい画像${ni}枚）` : ''}${kept ? `（画像は登録済みのものを${kept}枚使用）` : ''}`,
          );
          masterPut(list.map(c => card(c.id)).filter(Boolean), 'マスタに保存中');
        };
        apply().catch(e => toast('取り込めませんでした：' + ((e && e.message) || '')));
      } catch (e) {
        $('#iomsg').textContent = '取り込めませんでした：' + e.message;
        return false;
      }
    },
  );
  $('#bmcopy').onclick = async () => {
    const u = bmURL(),
      ta = $('#bmtext');
    ta.value = u;
    try {
      await navigator.clipboard.writeText(u);
      $('#bmcopy').textContent = 'コピーしました';
    } catch (e) {
      ta.style.display = 'block';
      ta.select();
      $('#bmcopy').textContent = '下の欄を長押ししてコピー';
    }
  };
  $('#ioexp').onclick = () => {
    $('#iot').value = JSON.stringify(DB, null, 1);
    $('#iomsg').textContent = `${DB.length}枚を書き出しました。コピーして保存してください。`;
  };
  $('#iocopy').onclick = async () => {
    try {
      await navigator.clipboard.writeText($('#iot').value);
      $('#iomsg').textContent = 'コピーしました';
    } catch (e) {
      $('#iot').select();
      $('#iomsg').textContent = '選択しました。長押しでコピーしてください';
    }
  };
  $('#iofile').onchange = async e => {
    const f = e.target.files[0];
    ioText = null;
    if (!f) return;
    ioLoading = true;
    $('#iomsg').textContent = '読み込み中…';
    try {
      const t = await f.text();
      if (t.length > 1000000) {
        ioText = t;
        $('#iot').value = '';
        $('#iomsg').textContent = `「${f.name.slice(0, 80)}」（${Math.round(f.size / 1048576)}MB）を読み込みました。「追加で取り込み」を押してください。`;
      } else {
        $('#iot').value = t;
        $('#iomsg').textContent = '';
      }
    } catch (err) {
      $('#iomsg').textContent = 'このファイルは読み込めませんでした';
    }
    ioLoading = false;
  };
  /* 入力欄に書いたら、そちらを使う */
  $('#iot').oninput = () => (ioText = null);
}
/* 画像だけ更新：登録済みのカードの画像を入れかえる。カードの中身と、登録していないカードには触らない */
function applyImgs(list) {
  const done = [];
  let same = 0,
    skip = 0,
    none = 0;
  for (const c of list) {
    const old = DB.find(x => x.id === c.id);
    if (!old) skip++;
    else if (!c.img) none++;
    else if (old.imgHash && old.imgHash === c.imgHash && IMG[old.id]) same++;
    else {
      setImg(old.id, c.img);
      delete old.imgKey;
      if (c.imgHash) old.imgHash = c.imgHash;
      done.push(old);
    }
  }
  if (done.length) {
    saveDB();
    renderCards();
    masterPut(done, 'マスタに保存中');
  }
  toast(
    `画像を${done.length}枚更新しました${same ? `（同じ画像${same}枚）` : ''}${none ? `（画像なし${none}枚）` : ''}${skip ? `（登録していないカード${skip}枚は飛ばしました）` : ''}`,
  );
}
function csvRows(t) {
  const rows = [];
  let row = [],
    cell = '',
    q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) {
      if (ch === '"') {
        if (t[i + 1] === '"') {
          cell += '"';
          i++;
        } else q = false;
      } else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',' || ch === '\t') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (ch !== '\r') cell += ch;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter(r => r.some(x => x.trim()));
}
/* ブックマークレットの画像の選び方：
   一覧の画像 → 同じレアリティの画像の URL から作った URL → 詳細ページの og:image（横長 1200×600 なので、中央のカードだけ切り抜く）の順に試し、
   横 IW px 以上のものが見つかればそれを、なければ一番大きいものを使う。通信の失敗は2回まで取り直す */
const BM_SRC =
  "(function(){ if(window.__vbx){window.__vbx.style.display='block';return} var C=[],K={},seen,IM={},IW=480; function looks(x){if(!x||typeof x!=='object'||Array.isArray(x))return false;var s=Object.keys(x).join(' ').toLowerCase();return /name|\\u540d/.test(s)&&/serve|block|receive|toss|attack|\\u30b5\\u30fc\\u30d6|\\u30d6\\u30ed\\u30c3\\u30af|\\u30ec\\u30b7\\u30fc\\u30d6|card_?no|card_?num|\\u30ab\\u30fc\\u30c9\\u756a\\u53f7/.test(s)} function add(x){var j;try{j=JSON.stringify(x)}catch(e){return}if(K[j])return;K[j]=1;C.push(JSON.parse(j))} function scan(o,d){if(!o||typeof o!=='object'||d>9)return;try{if(seen.has(o))return;seen.add(o)}catch(e){return} if(typeof Node!=='undefined'&&o instanceof Node)return;if(o===window)return; if(looks(o)){add(o);return} var ks;try{ks=Object.keys(o)}catch(e){return} for(var n=0;n<ks.length&&n<800;n++){var k=ks[n];if(/^(\\$?parent|\\$?root|appContext|ownerDocument|vnode|subTree|el|\\$el)$/.test(k))continue;var v;try{v=o[k]}catch(e){continue}if(v&&typeof v==='object')scan(v,d+1)}} function grab(t){try{seen=new WeakSet();scan(JSON.parse(t),0);upd()}catch(e){}} function nk(s){return String(s||'').toUpperCase().replace(/[^A-Z0-9]/g,'')} function linkKey(href){try{var u=new URL(href,location.href),no=u.searchParams.get('no'),vb=u.searchParams.get('voba');return no?nk(no)+'|'+nk(vb||''):''}catch(e){return ''}} var LINK={},LINKNO={},SHOWNO={}; function domImgs(){var bg=document.querySelectorAll('[style*=\"background\"]');for(var b=0;b<bg.length;b++){var mm2=(bg[b].getAttribute('style')||'').match(/url\\([\"']?([^\"')]+)/);if(mm2&&!/\\.svg/i.test(mm2[1])){var u2=new URL(mm2[1],location.href).href;IM[u2]=1;var el2=bg[b],k2='';for(var d2=0;d2<6&&el2&&!k2;d2++){if(el2.tagName==='A'&&el2.href)k2=linkKey(el2.href);el2=el2.parentElement}if(k2&&!LINK[k2])LINK[k2]=u2}}var a=document.images;for(var i=0;i<a.length;i++){var im=a[i],s=im.currentSrc||im.src||'';if(!s||/^data:/.test(s))s=im.getAttribute('data-src')||im.getAttribute('data-original')||im.getAttribute('data-lazy')||s;if(!s||/^data:|\\.svg(\\?|$)/i.test(s))continue;IM[s]=1;var el=im,k='';for(var d=0;d<6&&el&&!k;d++){if(el.tagName==='A'&&el.href)k=linkKey(el.href);if(!k&&el.getAttribute){var h=el.getAttribute('href')||el.getAttribute('data-href')||'';if(/no=/.test(h))k=linkKey(h);var oc=el.getAttribute('onclick')||'';var mm=oc.match(/card\\.html\\?[^'\"\\s)]+/);if(!k&&mm)k=linkKey(mm[0])}el=el.parentElement}if(k){if(!LINK[k])LINK[k]=s;var kn=k.split('|')[0];LINKNO[kn]=LINKNO[kn]||[];if(LINKNO[kn].indexOf(s)<0)LINKNO[kn].push(s)}}} function shown(){var a=document.querySelectorAll('a[href*=\"card.html?no=\"]');for(var i=0;i<a.length;i++){if(p.contains(a[i]))continue;var k=linkKey(a[i].href);if(k)SHOWNO[k.split('|')[0]]=1}} function inShown(o){return !!SHOWNO[nk(numOf(o))]} function scanAll(){seen=new WeakSet(); var base={};try{var f=document.createElement('iframe');f.style.display='none';document.body.appendChild(f);Object.keys(f.contentWindow).forEach(function(k){base[k]=1});f.remove()}catch(e){} Object.keys(window).forEach(function(k){if(!base[k]&&k!=='__vbx'){try{scan(window[k],0)}catch(e){}}}); var els=document.querySelectorAll('*');for(var i=0;i<els.length;i++){var el=els[i];try{if(el.__vue__){scan(el.__vue__._data,0);scan(el.__vue__.$props,0)}var c=el.__vueParentComponent;if(c){scan(c.data,0);scan(c.setupState,0);scan(c.props,0);scan(c.ctx,0)}if(el.__vue_app__&&el.__vue_app__._instance){var r=el.__vue_app__._instance;scan(r.data,0);scan(r.setupState,0)}}catch(e){}} domImgs();shown();upd()} var of=window.fetch;if(of)window.fetch=function(){return of.apply(this,arguments).then(function(r){try{r.clone().text().then(grab)}catch(e){}return r})}; var os=XMLHttpRequest.prototype.send;XMLHttpRequest.prototype.send=function(){var x=this;x.addEventListener('load',function(){try{grab(x.responseText)}catch(e){}});return os.apply(this,arguments)}; function numOf(o){for(var k in o){if(/card_?(no|num|code)|^no$|^number$|^code$|\\u30ab\\u30fc\\u30c9\\u756a\\u53f7/i.test(k)&&o[k]&&typeof o[k]!=='object')return String(o[k])}return ''} function urlIn(o,d){if(!o||d>3)return '';var best='';for(var k in o){var v=o[k];if(typeof v==='string'&&/\\.(png|jpe?g|webp)(\\?|$)/i.test(v)){if(/img|image|thumb|pic/i.test(k))return v;best=best||v}else if(v&&typeof v==='object'){var r=urlIn(v,d+1);if(r)best=best||r}}return best} function vobaOf(o){if(o&&'image_end' in o)return String(o.image_end==null?'':o.image_end).trim();var num='';for(var k in o){if(/voba|rarity|^rare$|\u30ec\u30a2\u30ea\u30c6\u30a3|\u30d0\u30dc\u30ea\u30c6\u30a3/i.test(k)){var v=o[k];if(v&&typeof v==='object')v=v.name||v.label||v.code||v.value;if(v==null||typeof v==='object')continue;v=String(v).trim();if(!v)continue;if(/^\\d+$/.test(v)){num=num||v;continue}return v}}var u=urlIn(o,0),m=u&&u.match(/(HV[A-Z0-9]*-[A-Z0-9]+-\\d+(?:-EN)?)[-_]([A-Za-z0-9+]+)\\.(?:png|jpe?g|webp)/i);return m?m[2].toUpperCase():num} function rx(s){return s.replace(/[.*+?^${}()|[\\]\\\\]/g,'\\\\$&')} function urlsIn(o,d,out){out=out||[];if(!o||d>3)return out;for(var k in o){var v=o[k];if(typeof v==='string'&&/\\.(png|jpe?g|webp)(\\?|$)/i.test(v))out.push({k:k,u:v});else if(v&&typeof v==='object')urlsIn(v,d+1,out)}return out} function cands(o){var no=numOf(o),vb=vobaOf(o),L=[],add=function(u){if(u&&L.indexOf(u)<0)L.push(u)};if(!no)return L;var re=vb?new RegExp(rx(no)+'[-_]'+rx(vb)+'(?![A-Za-z0-9+])','i'):null,us=urlsIn(o,0),abs=function(u){try{return new URL(u,location.href).href}catch(e){return u}};if(LINK[nk(no)+'|'+nk(vb)])add(LINK[nk(no)+'|'+nk(vb)]);us.forEach(function(x){if(re&&re.test(x.u))add(abs(x.u))});us.forEach(function(x){if(/img|image|thumb|pic/i.test(x.k))add(abs(x.u))});us.forEach(function(x){add(abs(x.u))});if(re)for(var s in IM)if(re.test(s))add(s);var ln=LINKNO[nk(no)];if(ln&&ln.length===1)add(ln[0]);if(!L.length&&!vb){var k=nk(no);for(var s2 in IM)if(nk(s2).indexOf(k)>=0){add(s2);break}}return L} function detail(o){var no=numOf(o),vb=vobaOf(o);if(!no)return Promise.resolve('');var base=location.pathname.indexOf('/english/')>=0?'/products/haikyuvobacabreak/english/cardlist/':'/products/haikyuvobacabreak/cardlist/';return fetch(location.origin+base+'card.html?no='+encodeURIComponent(no)+(vb?'&voba='+encodeURIComponent(vb):''),{credentials:'include'}).then(function(r){return r.ok?r.text():''}).then(function(t){var m=t.match(/property=[\"']og:image[\"'][^>]*content=[\"']([^\"']+)/i)||t.match(/content=[\"']([^\"']+)[\"'][^>]*property=[\"']og:image/i);if(m&&!/\\/ogp\\.png/.test(m[1]))return new URL(m[1],location.href).href;var re=new RegExp('src=[\"\\']([^\"\\']*'+rx(no)+'[^\"\\']*)','i'),m2=t.match(re);return m2?new URL(m2[1],location.href).href:''}).catch(function(){return ''})} function guess(o){var no=numOf(o),vb=vobaOf(o),pre=no.replace(/\\d+$/,''),any='';if(!no||!vb)return '';for(var k in LINK){var a=k.split('|');if(a[1]!==nk(vb)||!a[1])continue;var m=LINK[k].match(/HV[A-Z0-9]*-[A-Z0-9]+-\\d+/i);if(!m||nk(m[0])!==a[0])continue;var u=LINK[k].split(m[0]).join(no);if(m[0].indexOf(pre)===0)return u;any=any||u}return any} function findImg(o){var L=cands(o),i=0,best=null,no=nk(numOf(o)),g=guess(o);if(g&&L.indexOf(g)<0)L.push(g);function better(r,u){if(r&&(!best||r.w>best.w)){best=r;o.__imgFrom=u}}function end(){return best?best.d:''}function tryNext(){if(best&&best.w>=IW)return end();if(i>=L.length)return detail(o).then(function(u){if(!u||nk(u).indexOf(no)<0)return end();return thumb(u).then(function(r){better(r,'detail');return end()})});var u=L[i++];if(best&&nk(u).indexOf(no)<0)return tryNext();return thumb(u).then(function(r){better(r,u);return tryNext()})}return Promise.resolve(tryNext())} function get(u,n){return fetch(u,{credentials:'include'}).then(function(r){if(!r.ok){var e=new Error('http');e.no=r.status===404||r.status===403;throw e}return r.blob()}).catch(function(e){if(n<=0||e.no)throw e;return new Promise(function(ok){setTimeout(ok,800)}).then(function(){return get(u,n-1)})})} function shrink(bm,x,y,w,h){var tw=Math.min(IW,Math.round(w)),th=Math.round(h*tw/w),src=bm;for(;;){var nw=Math.max(tw,Math.ceil(w/2)),nh=nw===tw?th:Math.ceil(h/2),c=document.createElement('canvas');c.width=nw;c.height=nh;var q=c.getContext('2d');q.imageSmoothingEnabled=true;q.imageSmoothingQuality='high';q.drawImage(src,x,y,w,h,0,0,nw,nh);if(nw===tw)return c.toDataURL('image/jpeg',.85);src=c;x=0;y=0;w=nw;h=nh}} function thumb(u){return get(u,2).then(function(b){return createImageBitmap(b)}).then(function(bm){var w=bm.width,h=bm.height,x=0,y=0;if(/\\/ogp\\//.test(u)&&w>h){y=h*.0167;h=h*.9666;x=w/2-h*.357;w=h*.714}return{d:shrink(bm,x,y,w,h),w:Math.round(w)}}).catch(function(){return null})} var p=document.createElement('div');window.__vbx=p; p.style.cssText='position:fixed;left:8px;right:8px;bottom:8px;z-index:2147483647;background:#111;color:#fff;border:3px solid #e0242b;border-radius:14px;padding:12px;font:15px/1.4 -apple-system,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.5)'; p.innerHTML='<b style=\"color:#e0242b\">\\u5bfe\\u6226\\u30b7\\u30df\\u30e5\\u30ec\\u30fc\\u30bf\\u30fc\\u53d6\\u308a\\u8fbc\\u307f</b> <span id=\"vbxn\">0</span>\\u679a <span id=\"vbxf\" style=\"color:#ccc;font-size:13px\"></span> <span id=\"vbxm\" style=\"color:#ccc;font-size:13px\"></span><div style=\"font-size:13px;color:#ccc;margin:4px 0\">\\u307b\\u3057\\u3044\\u30ab\\u30fc\\u30c9\\u306e\\u6761\\u4ef6\\u3067\\u691c\\u7d22\\u3057\\uff08\\u5168\\u90e8\\u306a\\u3089\\u7d5e\\u308a\\u8fbc\\u307e\\u305a\\u306b\\uff09\\u3001\\u300c\\u81ea\\u52d5\\u30da\\u30fc\\u30b8\\u9001\\u308a\\u300d\\u3067\\u5168\\u30da\\u30fc\\u30b8\\u3092\\u8868\\u793a\\u3055\\u305b\\u3066\\u304b\\u3089\\u300c\\u307e\\u3068\\u3081\\u308b\\u300d\\u3002\\u8868\\u793a\\u3057\\u305f\\u691c\\u7d22\\u7d50\\u679c\\u306e\\u30ab\\u30fc\\u30c9\\u3060\\u3051\\u3092\\u53d6\\u308a\\u8fbc\\u307f\\u307e\\u3059\\u3002\\uff08\\u8868\\u793a\\u30ab\\u30fc\\u30c9\\u306f\\u300cALL\\u300d\\u306b\\u3002\\u30d1\\u30e9\\u30ec\\u30eb\\u3082\\u53d6\\u308a\\u8fbc\\u307f\\u307e\\u3059\\uff09</div><label style=\"font-size:14px\"><input type=\"checkbox\" id=\"vbxi\" checked> \\u753b\\u50cf\\u3082\\u53d6\\u308a\\u8fbc\\u3080</label><div style=\"display:flex;flex-wrap:wrap;gap:6px;margin-top:6px\"><button id=\"vbxa\">\\u81ea\\u52d5\\u30da\\u30fc\\u30b8\\u9001\\u308a</button><button id=\"vbxb\">\\u307e\\u3068\\u3081\\u308b</button><button id=\"vbxc\" style=\"display:none\">\\u30b3\\u30d4\\u30fc</button><button id=\"vbxs\" style=\"display:none\">\u30d5\u30a1\u30a4\u30eb\u306b\u4fdd\u5b58\uff08PC\u5411\u3051\uff09</button><button id=\"vbxd\" style=\"display:none\">-</button><button id=\"vbxx\">\\u9589\\u3058\\u308b</button></div><textarea id=\"vbxt\" style=\"display:none;width:100%;height:70px;margin-top:6px;font-size:12px\"></textarea>'; document.body.appendChild(p); [].forEach.call(p.querySelectorAll('button'),function(b){b.style.cssText+=';min-height:40px;padding:6px 12px;border-radius:8px;border:0;font:inherit;font-weight:700;background:#fff;color:#111'}); var $=function(i){return document.getElementById(i)}; function upd(){var e=$('vbxn');if(!e)return;var sn=Object.keys(SHOWNO).length;e.textContent=sn?C.filter(inShown).length:C.length;var f=$('vbxf');if(f)f.textContent=sn?'\\uff08\\u691c\\u7d22\\u7d50\\u679c '+sn+'\\u7a2e\\u985e\\u306e\\u30ab\\u30fc\\u30c9\\u756a\\u53f7\\uff09':''} function nextBtn(){var a=document.querySelectorAll('a,button,li,span,div');for(var i=a.length-1;i>=0;i--){var e=a[i];if(p.contains(e))continue;var t=(e.textContent||'').trim();if(/^(\\u6b21\\u3078|\\u6b21|\\u6b21\\u306e\\u30da\\u30fc\\u30b8|\\u203a|\\u00bb|>|\\uff1e|NEXT)$/i.test(t)&&e.offsetParent&&!e.disabled&&!/disabled/.test(e.className))return e}return null} document.addEventListener('click',function(ev){var t=ev.target&&ev.target.closest&&ev.target.closest('button,a,input[type=submit]');if(!t||p.contains(t))return;if(/\\u3053\\u306e\\u6761\\u4ef6\\u3067\\u691c\\u7d22|\\u6761\\u4ef6\\u30af\\u30ea\\u30a2|\\u691c\\u7d22/.test(t.textContent||t.value||'')){SHOWNO={};setTimeout(scanAll,1200)}},true); var run=false,busy=false,CH=[],ci=0; $('vbxa').onclick=function(){if(run){run=false;this.textContent='\\u81ea\\u52d5\\u30da\\u30fc\\u30b8\\u9001\\u308a';return}run=true;this.textContent='\\u505c\\u6b62';var b=this,same=0,last='',n=0;function pg(){var a=document.querySelectorAll('a[href*=\"card.html?no=\"]'),t='';for(var q=0;q<a.length;q++)if(!p.contains(a[q]))t+=a[q].href+' ';return t} (function step(){if(!run)return;scanAll();var sg=C.length+'|'+Object.keys(LINK).length+'|'+Object.keys(SHOWNO).length;if(sg===last)same++;else same=0;last=sg;var nb=nextBtn();if(!nb||same>=3||n++>300){run=false;b.textContent='\\u30da\\u30fc\\u30b8\\u9001\\u308a\\u5b8c\\u4e86';return}var was=pg(),t0=Date.now();nb.click();(function wait(){var dt=Date.now()-t0;if(dt>4000||(dt>400&&pg()!==was))return setTimeout(step,300);setTimeout(wait,150)})()})()}; $('vbxx').onclick=function(){p.style.display='none'}; $('vbxb').onclick=function(){if(busy)return;busy=true;run=false;scanAll(); var seenNo={},list=[];C.forEach(function(o){var vb=vobaOf(o),n=(o.ID!=null?'id'+o.ID:'')+'|'+(numOf(o)||JSON.stringify(o))+'|'+vb+'|'+urlIn(o,0);if(seenNo[n])return;seenNo[n]=1;var c=JSON.parse(JSON.stringify(o));c.__voba=vb||('image_end' in o?'N':'');list.push(c)}); if(Object.keys(SHOWNO).length)list=list.filter(inShown);if(!list.length){busy=false;$('vbxm').textContent='\\u691c\\u7d22\\u7d50\\u679c\\u306e\\u30ab\\u30fc\\u30c9\\u304c\\u898b\\u3064\\u304b\\u308a\\u307e\\u305b\\u3093\\u3002\\u5168\\u30da\\u30fc\\u30b8\\u3092\\u8868\\u793a\\u3057\\u3066\\u304b\\u3089\\u3082\\u3046\\u4e00\\u5ea6';return} var useImg=$('vbxi').checked,i=0,ok=0,miss=[]; function done(){CH=[];var cur=[],len=2;list.forEach(function(o){var s=JSON.stringify(o).length+1;if(cur.length&&len+s>3000000){CH.push(cur);cur=[];len=2}cur.push(o);len+=s});if(cur.length)CH.push(cur);ci=0;busy=false; $('vbxm').textContent=list.length+'\\u679a\\uff08\\u756a\\u53f7\\uff0b\\u30d0\\u30dc\\u30ea\\u30c6\\u30a3\\uff09'+(useImg?'\\u30fb\\u753b\\u50cf'+ok+'\\u679a':'');var c=$('vbxc');c.style.display='';c.style.background='#e0242b';c.style.color='#fff';c.textContent='\\u30b3\\u30d4\\u30fc 1/'+CH.length;var sv=$('vbxs');sv.style.display='';sv.onclick=function(){var ps=['['];list.forEach(function(o,n){ps.push((n?',':'')+JSON.stringify(o))});ps.push(']');var u=URL.createObjectURL(new Blob(ps,{type:'application/json'})),a=document.createElement('a'),d=new Date(),z=function(n){return ('0'+n).slice(-2)};a.href=u;a.download='babo-cards-'+d.getFullYear()+z(d.getMonth()+1)+z(d.getDate())+'-'+z(d.getHours())+z(d.getMinutes())+'.json';document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(u)},60000);sv.textContent='\u30d5\u30a1\u30a4\u30eb\u306b\u4fdd\u5b58\u3057\u307e\u3057\u305f'};sv.textContent='\u30d5\u30a1\u30a4\u30eb\u306b\u4fdd\u5b58\uff08PC\u5411\u3051\uff09';var dg=$('vbxd');if(useImg&&miss.length){dg.style.display='';dg.textContent='\\u753b\\u50cf\\u306a\\u3057'+miss.length+'\\u679a\\u306e\\u60c5\\u5831\\u3092\\u30b3\\u30d4\\u30fc';dg.onclick=function(){var info={links:Object.keys(LINK).slice(0,6).map(function(k){return k+' => '+LINK[k]}),imgs:Object.keys(IM).filter(function(s){return !/\\/common\\//.test(s)}).slice(0,8),miss:miss.slice(0,5).map(function(o){var x={no:numOf(o),voba:vobaOf(o),keys:Object.keys(o).filter(function(k){return k!=='__img'}),urls:urlsIn(o,0).map(function(y){return y.k+'='+y.u}),cands:cands(o)};return x})};var s=JSON.stringify(info,null,1),ta=$('vbxt');ta.value=s;ta.style.display='block';if(navigator.clipboard)navigator.clipboard.writeText(s).then(function(){dg.textContent='\\u30b3\\u30d4\\u30fc\\u3057\\u307e\\u3057\\u305f'},function(){ta.select()});else ta.select()}}} var fin=0,live=0;function next(){if(!useImg)return done();if(fin>=list.length)return done();while(live<6&&i<list.length)one(list[i++])} function one(o){live++;findImg(o).catch(function(){return ''}).then(function(d){live--;fin++;if(d){o.__img=d;ok++}else miss.push(o);$('vbxm').textContent='\u753b\u50cf '+fin+'/'+list.length;next()})} next()}; $('vbxc').onclick=function(){if(!CH.length)return;var s=JSON.stringify(CH[ci]),ta=$('vbxt'),b=this,n=ci+1;ta.value=s; var fin=function(){b.textContent=n<CH.length?'\\u30b3\\u30d4\\u30fc\\u6e08\\u307f \\u2192 \\u6b21\\u3092\\u30b3\\u30d4\\u30fc '+(n+1)+'/'+CH.length:'\\u5168\\u90e8\\u30b3\\u30d4\\u30fc\\u6e08\\u307f\\uff08'+CH.length+'\\u56de\\u76ee\\uff09';ci=Math.min(n,CH.length-1)}; if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(s).then(fin,function(){ta.style.display='block';ta.select();fin()});else{ta.style.display='block';ta.select();try{document.execCommand('copy')}catch(e){}fin()}}; setInterval(function(){if(p.style.display!=='none'&&!run&&!busy)scanAll()},4000); scanAll()})(); ";
const bmURL = () => 'javascript:' + encodeURI(BM_SRC);
function flatV(v) {
  if (v == null) return '';
  if (Array.isArray(v)) return v.map(flatV).filter(Boolean).join('/');
  if (typeof v === 'object') return flatV(v.name ?? v.label ?? v.value ?? v.text ?? v.title ?? '');
  return String(v);
}
function flatText(v) {
  const s = flatV(v);
  return s
    .replace(/<img[^>]*alt=["']([^"']*)["'][^>]*>/gi, '$1')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .trim();
}
function pickK(o, re) {
  for (const k of Object.keys(o)) if (re.test(k) && o[k] != null && o[k] !== '') return o[k];
}
function foreignCard(o) {
  const g = re => flatV(pickK(o, re)).trim();
  const typ = g(/categor|^type$|card_?type|kind|種類/i),
    isEv =
      /event|イベント/i.test(typ) ||
      (!/character|キャラ/i.test(typ) &&
        [/serve|サーブ/i, /receiv|レシーブ/i, /attack|アタック/i].every(r => pickK(o, r) == null));
  const no = g(/card_?(no|num|code)|^no$|^number$|カード番号|^code$/i) || g(/^id$/i);
  const name = g(/^(card_?)?name$|カード名/i) || g(/^name|name$/i);
  const text = flatText(pickK(o, /text|skill|effect|ability|テキスト|効果/i));
  return {
    id: no || name,
    no,
    name,
    type: isEv ? 'event' : 'char',
    aff: g(/affil|school|team|所属/i),
    grade: g(/grade|学年/i),
    /* ブックマークレットが付けた __voba（公式の image_end：通常版は N、パラレルは P・S など）を優先 */
    rar: flatV(o.__voba).trim() || g(/^voba$|^vobarity$|rarity|^rare$|レアリティ|バボリティ/i),
    pos: g(/posit|ポジション/i),
    sv: g(/serve|サーブ/i),
    bl: g(/^(?!.*out).*(block|ブロック)/i),
    rc: g(/receiv|レシーブ/i),
    ts: g(/toss|トス/i),
    at: g(/attack|アタック/i),
    text,
    ph: parsePh(g(/timing|phase|icon|タイミング/i)),
    img: o.__img,
  };
}
const isOurs = o => o && typeof o === 'object' && 'name' in o && ('sv' in o || 'ph' in o || 'type' in o);
function normCard(o) {
  const c = {
    id: String(o.id || o.no || 'c' + Math.random().toString(36).slice(2)),
    no: String(o.no || ''),
    name: String(o.name || ''),
    type: o.type === 'event' ? 'event' : 'char',
    aff: String(o.aff || ''),
    grade: String(o.grade || ''),
    pos: String(o.pos || ''),
    text: String(o.text || ''),
    ph: Array.isArray(o.ph) ? o.ph.filter(p => PH[p]) : [],
  };
  P.forEach(k => (c[k] = c.type === 'event' ? null : toNum(o[k])));
  if (/[·・]/.test(c.aff)) {
    const parts = c.aff
        .split(/[·・]/)
        .map(x => x.trim())
        .filter(Boolean),
      gr = parts.filter(x => /^[1-3１-３]年$/.test(x));
    c.aff = parts.filter(x => !gr.includes(x)).join('/');
    if (gr.length && !c.grade) c.grade = gr.join('/');
  }
  if (c.type === 'event' && !c.ph.length) c.ph = (parseSk(c)[0] || {}).phases || [];
  if (!c.name) throw new Error('名前のないカードがあります');
  if (junkName(c.name)) {
    const e = new Error('junk');
    e.junk = 1;
    throw e;
  }
  if (okImg(o.img)) c.img = o.img;
  if (okImgKey(o.imgKey)) c.imgKey = o.imgKey;
  if (o.imgHash) c.imgHash = String(o.imgHash);
  if (o.rar) c.rar = String(o.rar).trim();
  return c;
}
/* ---------- パラレル：カード番号と画像が両方一致したときだけ同じカード ---------- */
async function hashBytes(buf) {
  const h = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(h)]
    .slice(0, 8)
    .map(x => x.toString(16).padStart(2, '0'))
    .join('');
}
async function imgHashOf(d) {
  try {
    if (isData(d)) return await hashBytes(await b64Blob(d).arrayBuffer());
  } catch (e) {}
  return null;
}
async function assignIds(list, base) {
  const used = new Set(base.map(c => c.id)),
    pool = base.slice(),
    claimed = new Set(); /* この取り込みで、すでに別の1枚と結び付けた登録済みカード */
  for (const c of list) if (c.img) c.imgHash = (await imgHashOf(c.img)) || undefined;
  for (const c of list) {
    if (!c.foreign) {
      used.add(c.id);
      pool.push(c);
      continue;
    }
    delete c.foreign;
    const no = c.no || c.id,
      same = pool.filter(x => (x.no || x.id) === no);
    let hit = null;
    if (same.length && c.rar) {
      /* レアリティがあれば「番号＋レアリティ」で同じカードを探す。
         まだレアリティを持たない登録済みカードは、画像で照合してレアリティを書き込む */
      /* 数字だけのレアリティは、前の取り込みで誤って入った並び順なので「なし」とみなす */
      const legacy = x => !x.rar || /^\d+$/.test(x.rar);
      hit = same.find(x => x.rar === c.rar && !claimed.has(x.id)) || null;
      const bare = same.filter(x => legacy(x) && !claimed.has(x.id));
      if (!hit && bare.length) {
        if (c.imgHash)
          for (const x of bare)
            if (!x.imgHash && IMG[x.id]) x.imgHash = (await imgHashOf(IMG[x.id])) || undefined;
        hit =
          (c.imgHash && bare.find(x => x.imgHash === c.imgHash)) ||
          (same.filter(legacy).length === 1 ? bare[0] : null) ||
          /* 通常版（N）は番号そのもののID、パラレルはそれ以外のIDを優先して結び付ける */
          (c.rar === 'N' ? bare.find(x => x.id === no) : bare.find(x => x.id !== no)) ||
          bare.find(x => !IMG[x.id]) ||
          bare[0] ||
          null;
      }
    } else if (same.length) {
      if (!c.imgHash) hit = same.find(x => !IMG[x.id]) || same[0];
      else {
        for (const x of same)
          if (!x.imgHash && IMG[x.id]) x.imgHash = (await imgHashOf(IMG[x.id])) || undefined;
        hit =
          same.find(x => x.imgHash === c.imgHash) ||
          same.find(x => !IMG[x.id]) ||
          same.find(x => !x.imgHash) /* 画像を確かめられないときは同じカードとみなす */ ||
          null;
      }
    }
    if (hit) {
      c.id = hit.id;
      claimed.add(hit.id);
    } else {
      let id = no;
      if (used.has(id) && c.rar) id = no + '-' + c.rar;
      if (used.has(id)) id = no + '-P' + String(c.imgHash || Math.random().toString(36).slice(2)).slice(0, 6);
      c.id = id;
    }
    used.add(c.id);
    pool.push(c);
  }
  return list;
}
function parseImport(t) {
  t = t.trim();
  if (!t) return [];
  if (t[0] === '[' || t[0] === '{') {
    const j = JSON.parse(t);
    const m = new Map();
    for (const o of Array.isArray(j) ? j : [j]) {
      let c;
      try {
        c = normCard(isOurs(o) ? o : foreignCard(o));
        if (!isOurs(o)) c.foreign = true;
      } catch (e) {
        continue;
      }
      const key = c.id + '|' + (c.rar || '') + '|' + (c.img ? c.img.length + ':' + c.img.slice(-64) : '');
      if (!m.has(key)) m.set(key, c);
    }
    return [...m.values()];
  }
  const rows = csvRows(t);
  if (rows[0] && /名|name/i.test(rows[0].join(''))) rows.shift();
  return rows.map(r => {
    const [no, name, type, aff, grade, pos, sv, bl, rc, ts, at, ph, text, rar] = r.map(x => (x || '').trim());
    return normCard({
      no,
      name,
      type: /イベント|event/i.test(type) ? 'event' : 'char',
      aff,
      grade,
      pos,
      sv,
      bl,
      rc,
      ts,
      at,
      text,
      ph: parsePh(ph),
      rar,
    });
  });
}
