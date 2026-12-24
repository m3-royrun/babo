/* 全部のゲームで共用 — 16j-chat.js：オンライン対戦のチャット
 *   ・対戦中だけ、画面の右はしに吹き出しのボタンを出す。押すと、ひとこと（定型文）と自由入力（60文字まで）を送れる
 *   ・やりとりは対戦と同じ非公開チャンネル（{ t: 'chat', x: 文 }）。サーバーにも端末にも残さず、ルームが変わったら消える
 *   ・相手から届いた文は「データ」：長さを切り、esc() を通して文字としてだけ出す（リンクにもしない）。送りすぎは受けとらない
 *   ・「相手のチャットを見ない」で、届いた文を出さなくできる（端末に保存） */
const Chat = (() => {
  const MAX = 60, KEEP = 80, WORDS = ['よろしくお願いします！', 'ありがとうございました！', 'ナイス！', '考え中です', 'ちょっと待ってください', 'やられた～！', 'もう1回やりましょう！', '👏', '😂', '😭'];
  let L = [], room = null, unread = 0, open = false, last = 0, got = [], popT = null, mute = !!store.get('chatmute', false);
  const clean = v => (typeof v === 'string' ? v : '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2060-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX);
  const live = () => Online.state?.phase === 'play', peer = () => Online.state?.peer || '相手';
  document.body.insertAdjacentHTML('beforeend', `<button type="button" id="chatb" hidden aria-label="チャット">💬<b id="chatn" hidden></b></button><div id="chatpop" role="status" hidden></div>
<section id="chat" hidden aria-label="チャット"><div class="chh"><b>チャット</b><label><input type="checkbox" id="chatm"> 相手のチャットを見ない</label><button type="button" id="chatx" aria-label="閉じる">✕</button></div><div id="chatl"></div><div id="chatw">${WORDS.map(w => `<button type="button">${esc(w)}</button>`).join('')}</div><form id="chatf"><input id="chati" maxlength="${MAX}" autocomplete="off" enterkeyhint="send" placeholder="メッセージ（${MAX}文字まで）"><button class="hot">送る</button></form></section>`);
  const e = id => $('#' + id); e('chatm').checked = mute;
  function paint() {
    const s = Online.state; if (s && s !== room) { room = s; L = []; unread = 0; got = []; } // 新しいルームになったら、前の話は消す
    const on = live() && view === 'game'; e('chatb').hidden = !on || open; if (!on && open) open = false; e('chat').hidden = !open; if (!on) e('chatpop').hidden = true;
    e('chatn').hidden = !unread; e('chatn').textContent = unread > 9 ? '9+' : unread;
  }
  function list() { e('chatl').innerHTML = L.filter(x => x.me || !mute).map(x => `<p class="${x.me ? 'me' : ''}"><span>${esc(x.t)}</span></p>`).join('') || '<p class="mute">まだメッセージはありません</p>'; e('chatl').scrollTop = 1e6; }
  const add = (t, me) => { L.push({ t, me }); if (L.length > KEEP) L.shift(); if (open) list(); };
  function send(v) {
    const t = clean(v); if (!t || !live()) return false; if (Date.now() - last < 800) { toast('少し間をあけて送ってください'); return false; }
    if (!Online.send({ t: 'chat', x: t })) { toast('送れませんでした。通信を確かめてください'); return false; } last = Date.now(); add(t, true); return true;
  }
  function on(m) { // 届いた文。10秒に8通まで
    const t = clean(m.x), now = Date.now(); if (!t || !live()) return; paint(); got = got.filter(x => now - x < 10000); if (got.length >= 8) return; got.push(now); add(t, false); if (mute || open) return;
    unread++; const p = e('chatpop'); p.innerHTML = `<b>${esc(peer())}</b>${esc(t)}`; p.hidden = view !== 'game'; clearTimeout(popT); popT = setTimeout(() => (p.hidden = true), 5000); paint();
  }
  const show1 = v => { open = v; if (v) { unread = 0; e('chatpop').hidden = true; list(); } paint(); };
  e('chatb').onclick = e('chatpop').onclick = () => show1(true); e('chatx').onclick = () => show1(false);
  e('chatw').onclick = v => { const b = v.target.closest('button'); if (b && send(b.textContent)) show1(false); };
  e('chatf').onsubmit = v => { v.preventDefault(); if (send(e('chati').value)) e('chati').value = ''; };
  e('chatm').onchange = v => { mute = v.target.checked; store.set('chatmute', mute); list(); };
  setInterval(paint, 500);
  return { on };
})();
