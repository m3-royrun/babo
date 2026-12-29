/* バボカ!!BREAK 対戦シミュレーター — 05d-deck-many.js
 * デッキ一覧の「まとめて編集」（バボカ・ホロビート・にじななで共用）：デッキを何個か選んで、まとめて画像に保存・まとめて削除
 *   行の描き方は 05b-deck-common.js の renderDeckList（Many.on の間は「≡」が選ぶ印になる）。消すのは dropDecks、画像は deckImageBlob
 * ほかのファイルとは、トップレベルの変数・関数で共有しています（index.html に書いた順で読み込みます） */
const Many = (() => {
  const SHARE_N = 10; /* 共有シートに一度に渡す枚数（多いと、受け取れない端末がある） */
  let on = false,
    run = 0; /* 画像を作っている番号。画面を閉じたら変えて、途中でやめる */
  const sel = new Set();
  const picked = () => sortedDecks().filter(d => sel.has(d.id));
  function set(v) {
    on = v;
    sel.clear();
    renderDecksKeep();
  }
  /* 下の操作の帯と、上のボタン。一覧を描くたびに呼ばれる */
  function draw() {
    const n = picked().length,
      all = !!n && n === DECKS.length;
    $('#dmany').hidden = !DECKS.length && !on;
    $('#dmany').textContent = on ? 'やめる' : 'まとめて編集';
    $('#dmbar').hidden = !on;
    $('#dnew').hidden = on || deckMode !== 'list';
    $('#dmbar').innerHTML = on
      ? `<div class="row between"><b role="status">${n ? `${n}個を選択中` : 'デッキを選んでください'}</b><button type="button" data-dma="all">${all ? '全部はずす' : '全部選ぶ'}</button></div><div class="dmact"><button type="button" class="pri" data-dma="img"${n ? '' : ' disabled'}>画像を保存</button><button type="button" class="ng" data-dma="del"${n ? '' : ' disabled'}>削除</button></div>`
      : '';
  }
  function toggle(id) {
    if (!sel.delete(id)) sel.add(id);
    renderDecksKeep();
  }
  const names = L => `<ul class="dmlist">${L.map(d => `<li>${esc(d.name)}</li>`).join('')}</ul>`;
  function del() {
    const L = picked();
    if (!L.length) return;
    openDlg(
      `<h3>${L.length}個のデッキを削除しますか？</h3>${names(L)}<p class="bad m0">削除すると、元に戻せません</p><div class="row"><button value="x">やめる</button><button value="ok" class="ng">${L.length}個を削除する</button></div>`,
      v => {
        if (v !== 'ok') return;
        dropDecks(L.map(d => d.id));
        set(false);
        toast(`${L.length}個のデッキを削除しました`);
      },
    );
  }

  /* ---------- まとめて画像 ---------- */
  function img() {
    const L = picked(),
      own = typeof Own !== 'undefined';
    if (!L.length) return;
    openDlg(
      `<h3>${L.length}個のデッキを画像にする</h3>${names(L)}<div class="seg dimgmode"><label><input type="radio" name="dmm" value="0"${deckImgAll ? '' : ' checked'}>まとめて表示</label><label><input type="radio" name="dmm" value="1"${deckImgAll ? ' checked' : ''}>通常表示（${DECK_N}枚）</label></div>${own ? `<label class="row mb6"><input type="checkbox" id="dmown"${deckImgOwn ? ' checked' : ''}>持っている枚数を表示</label>` : ''}<div class="row"><button type="button" id="dmgo" class="hot">画像を作る</button><button value="x">閉じる</button></div>`,
    );
    $('#dmgo').onclick = () => {
      deckImgAll = $('input[name=dmm]:checked').value === '1';
      store.set('vbsim.deckImgAll', deckImgAll);
      if (own) {
        deckImgOwn = $('#dmown').checked;
        store.set('vbsim.deckImgOwn', deckImgOwn);
      }
      make(L, own && deckImgOwn);
    };
  }
  async function make(L, own) {
    const id = ++run,
      files = [],
      bad = [],
      used = new Set();
    openDlg('<h3>画像を作っています…</h3><p id="dmp" role="status"></p><progress id="dmbarp" class="dmprog" max="1" value="0"></progress><div class="row"><button value="x">やめる</button></div>');
    dlg.addEventListener('close', () => run === id && run++, { once: true });
    for (const [i, d] of L.entries()) {
      $('#dmp').textContent = `${i + 1} / ${L.length}　${d.name}`;
      $('#dmbarp').value = i / L.length;
      try {
        const b = await deckImageBlob(d, deckImgAll, own);
        /* 同じ名前のデッキは、うしろに番号を付ける */
        const f = deckImgName(d);
        let g = f;
        for (let k = 2; used.has(g); k++) g = f.replace(/\.jpg$/, `(${k}).jpg`);
        used.add(g);
        files.push(new File([b], g, { type: 'image/jpeg' }));
      } catch (e) {
        bad.push(d);
      }
      if (run !== id) return;
    }
    if (!files.length) return void (dlg.close(), toast('画像を作れませんでした'));
    done(files, bad);
  }
  /* できた画像を並べて、保存のボタンを出す（保存は、ボタンを押した時でないと始められない） */
  function done(files, bad) {
    const urls = files.map(f => URL.createObjectURL(f)),
      step = Math.ceil(files.length / SHARE_N);
    let at = 0;
    openDlg(
      `<h3>画像ができました（${files.length}枚）</h3>${bad.length ? `<p class="bad m0">作れなかったデッキ：${esc(bad.map(d => d.name).join('、'))}</p>` : ''}<div class="dmimgs">${urls.map((u, i) => `<img src="${u}" alt="${esc(files[i].name)}">`).join('')}</div>${step > 1 ? `<p class="mute m0">${SHARE_N}枚ずつ、${step}回に分けて保存します</p>` : ''}<p class="mute m0">うまく保存できない時は、画像を長押しして「写真に追加」（「画像を保存」）を選んでください</p><div class="row"><button type="button" id="dmsave" class="hot"></button><button value="x">閉じる</button></div>`,
    );
    dlg.addEventListener('close', () => urls.forEach(u => URL.revokeObjectURL(u)), { once: true });
    const btn = $('#dmsave'),
      label = () => (btn.textContent = step > 1 ? `写真に保存（${at + 1}〜${Math.min(files.length, at + SHARE_N)}枚目）` : '写真に保存');
    label();
    btn.onclick = async () => {
      btn.disabled = true;
      const r = await share(files.slice(at, at + SHARE_N));
      btn.disabled = false;
      if (r === 'stop') return;
      at += SHARE_N;
      if (at < files.length) return label();
      btn.disabled = true;
      btn.textContent = '保存しました ✓';
    };
  }
  /* 共有シート（「画像を保存」）に渡す。使えない環境では、1枚ずつファイルにする。閉じただけなら 'stop' */
  async function share(L) {
    try {
      if (navigator.canShare?.({ files: L })) {
        await navigator.share({ files: L });
        return 'ok';
      }
    } catch (e) {
      if (e?.name === 'AbortError') return 'stop';
    }
    for (const f of L) {
      saveFile(f.name, f);
      await new Promise(r => setTimeout(r, 350));
    }
    return 'ok';
  }

  $('#dmany').addEventListener('click', () => set(!on));
  $('#dmbar').addEventListener('click', e => {
    const a = e.target.closest('[data-dma]')?.dataset.dma;
    if (a === 'img') img();
    if (a === 'del') del();
    if (a !== 'all') return;
    const L = DECKS.map(d => d.id),
      full = L.every(i => sel.has(i));
    sel.clear();
    if (!full) L.forEach(i => sel.add(i));
    renderDecksKeep();
  });
  return {
    get on() {
      return on;
    },
    has: id => sel.has(id),
    toggle,
    draw,
    /* デッキ画面を開き直した時は、ふつうの一覧から */
    reset() {
      on = false;
      sel.clear();
    },
  };
})();
