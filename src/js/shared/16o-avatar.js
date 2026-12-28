/* 全部のゲームとホームで共用 — 16o-avatar.js
 * プロフィール画像（丸い形）：右上の名前の横・フレンドの一覧に出す。変えるのはプロフィールの画面（16a-backup.js の renameDlg）から
 *   ・選んだ写真は、端末の中で丸い枠に合わせて切り抜き、160×160 に小さくしてから送る（元の写真は送らない。位置情報なども残らない）
 *   ・画像は端末に控え（全部のゲームで共通）、変わった人の分だけ取り直す（profile_image_get）
 * 届いた画像はほかの人が入れた「データ」：webp・jpeg の data: だけを使う */
const Avatar = (() => {
  const KEY = CFG.ses + 'avatars', OK = /^data:image\/(webp|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/, SIZE = 160, MAX = 40000, WAIT = 5 * 60 * 1000;
  const okImg = s => typeof s === 'string' && s.length <= MAX && OK.test(s), me = () => SB.session?.uid || '';
  let C = {}; // { ユーザーのid: { v 中身の印, img } }
  try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const [k, x] of Object.entries(o || {})) if (x && okImg(x.img)) C[k] = { v: String(x.v || '').slice(0, 20), img: x.img }; } catch (e) {}
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(C)); } catch (e) {} };
  const seen = new Map(); // 確かめた時刻
  /* 丸い画像。まだ決めていない人は、名前の1文字目 */
  const html = (id, name) => { const x = C[id], t = [...String(name || '？')][0]; return `<span class="av" aria-hidden="true">${x ? `<img src="${x.img}" alt="">` : esc(t)}</span>`; };
  /* ids の画像を確かめる（同じ人は5分に1回まで）。変わっていたら true */
  async function load(ids) {
    const now = Date.now(), L = ids.filter(k => /^[0-9a-f-]{36}$/.test(k) && now - (seen.get(k) || 0) > WAIT).slice(0, 500); if (!L.length || !navigator.onLine || !SB.session) return false;
    L.forEach(k => seen.set(k, now));
    try {
      const r = await SB.rpc('profile_image_get', { p_have: Object.fromEntries(L.map(k => [k, C[k]?.v || ''])) }); let n = 0;
      for (const x of Array.isArray(r) ? r : []) { if (!x || !L.includes(x.id)) continue; if (okImg(x.img)) C[x.id] = { v: String(x.v || '').slice(0, 20), img: x.img }; else delete C[x.id]; n++; }
      if (n) keep(); return n > 0;
    } catch (e) { return false; }
  }
  /* 右上（renderWho から） */
  const mine = () => { load([me()]).then(ch => ch && renderWho()); return html(me(), ME?.display_name || ME?.login_id); };
  async function save(img) {
    const v = await SB.rpc('profile_image_set', { p_img: img }); if (img) C[me()] = { v: String(v || ''), img }; else delete C[me()];
    seen.set(me(), Date.now()); keep(); renderWho();
  }

  /* ---------- プロフィールの画面の、画像の部分 ---------- */
  const editH = () => `<div class="avedit">${html(me(), ME?.display_name || ME?.login_id)}<div class="row"><label class="btnlike">画像を選ぶ<input type="file" id="avfile" accept="image/*"></label>${C[me()] ? '<button type="button" id="avdel">画像を消す</button>' : ''}</div></div>`;
  function bind(back) {
    $('#avfile').onchange = async e => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      if (f.size > 40 * 1024 * 1024) return toast('画像が大きすぎます（40MBまで）');
      const im = await read(f); if (!im) return toast('この画像は読み込めませんでした。別の画像を選んでください');
      crop(im, back);
    };
    if ($('#avdel')) $('#avdel').onclick = () => confirmDlg('プロフィール画像を消しますか？', async () => { try { await save(null); toast('画像を消しました'); } catch (e) { toast('消せませんでした：' + bkErr(e)); } });
  }
  /* 写真を読み、長いほうを1200までに小さくする */
  function read(f) {
    return new Promise(res => {
      const u = URL.createObjectURL(f), im = new Image(), end = v => { URL.revokeObjectURL(u); res(v); };
      im.onerror = () => end(null);
      im.onload = () => {
        const w = im.naturalWidth, h = im.naturalHeight; if (!w || !h) return end(null);
        const s = Math.min(1, 1200 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s));
        try { const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); end(c); } catch (e) { end(null); }
      };
      im.src = u;
    });
  }
  /* 丸い枠に合わせる：指で動かす・2本の指かつまみで大きさを変える */
  function crop(im, back) {
    openDlg(`<h3>位置を合わせる</h3><canvas id="avcv" width="480" height="480" aria-label="丸い枠の中が画像になります"></canvas><p class="mute m0">画像を動かして、丸の中に合わせてください</p><label>大きさ<input type="range" id="avz" min="1" max="4" step="0.01" value="1"></label><p id="avmsg" class="bad m0"></p><div class="row"><button type="button" id="avok" class="pri">この画像にする</button><button type="button" id="avno">やめる</button></div>`, () => {});
    const cv = $('#avcv'), z = $('#avz'), base = 1 / Math.min(im.width, im.height); // 座標は、枠の1辺を1とした長さ
    let x = im.width * base / 2, y = im.height * base / 2, k = 1; // 枠の真ん中に来る、画像の中の点
    const fit = () => { const r = 0.5 / k, a = im.width * base, b = im.height * base; x = Math.max(r, Math.min(a - r, x)); y = Math.max(r, Math.min(b - r, y)); };
    const paint = (c, n) => { fit(); const g = c.getContext('2d'), s = n * k; g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, n, n); g.drawImage(im, n / 2 - x * s, n / 2 - y * s, im.width * base * s, im.height * base * s); };
    const draw = () => paint(cv, cv.width), zoom = v => { k = Math.max(1, Math.min(4, v)); z.value = k; draw(); };
    z.oninput = () => zoom(+z.value);
    const P = new Map(), dist = () => { const [a, b] = [...P.values()]; return Math.hypot(a.x - b.x, a.y - b.y); }; let d0 = 0, k0 = 1;
    cv.onpointerdown = e => { try { cv.setPointerCapture(e.pointerId); } catch (x) {} P.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (P.size === 2) { d0 = dist(); k0 = k; } };
    cv.onpointermove = e => {
      const p = P.get(e.pointerId); if (!p) return; const w = cv.clientWidth || 240, n = P.size; x -= (e.clientX - p.x) / w / k / n; y -= (e.clientY - p.y) / w / k / n; p.x = e.clientX; p.y = e.clientY;
      if (n === 2 && d0 > 0) zoom((k0 * dist()) / d0); else draw();
    };
    cv.onpointerup = cv.onpointercancel = e => P.delete(e.pointerId);
    cv.onwheel = e => { e.preventDefault(); zoom(k * (e.deltaY < 0 ? 1.08 : 0.92)); };
    draw(); $('#avno').onclick = back;
    $('#avok').onclick = async () => {
      const c = document.createElement('canvas'); c.width = c.height = SIZE; paint(c, SIZE); let img = '';
      /* webp を作れない端末（iPhone）は、png になって返るので jpeg にする */
      for (const q of [0.86, 0.7, 0.5]) { img = c.toDataURL('image/webp', q); if (!img.startsWith('data:image/webp')) img = c.toDataURL('image/jpeg', q); if (img.length <= 24000) break; }
      if (!okImg(img)) return ($('#avmsg').textContent = 'この画像は使えませんでした。別の画像を選んでください');
      $('#avok').disabled = true;
      try { await save(img); back(); toast('プロフィール画像を変えました'); } catch (e) { $('#avmsg').textContent = /could not find/i.test(e?.message || '') ? 'プロフィール画像はまだ準備中です' : '保存できませんでした：' + bkErr(e); $('#avok').disabled = false; }
    };
  }
  return { html, load, mine, editH, bind };
})();
