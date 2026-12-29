/* バボカ — 16h-room.js（全部のゲームで共用）
 * オンライン対戦の土台：通信（RT）と、ルームを作る・参加する画面（onlineSetup）
 * ゲームごとの部分は、各ゲームのオンライン対戦のファイルで用意する：
 *   Online（create・join・leave・active・state・err・clearErr） / ON_WHAT（選ぶもの） / ON_NOTE（待っている時の一言）
 *   onLock(S)（ルームに入っている間、選んだものを固定する。S が null なら戻す） / onLeft()（対戦の途中で退出した時） */

/* ========== Realtime（Phoenix の WebSocket を fetch 版の SB と同じく、ライブラリなしで） ========== */
const RT = (() => {
  function open(topic, on) {
    const T = 'realtime:' + topic;
    const url =
      CFG.url.replace(/\/+$/, '').replace(/^https:/, 'wss:') +
      '/realtime/v1/websocket?apikey=' +
      encodeURIComponent(CFG.key) +
      '&vsn=1.0.0';
    let ws = null,
      ref = 0,
      joinRef = null,
      hb = null,
      tk = null,
      ck = null,
      wait = false,
      up = false,
      gone = false;
    const raw = o => {
      if (ws && ws.readyState === 1) ws.send(JSON.stringify(o));
    };
    const stop = () => {
      clearInterval(hb);
      clearInterval(tk);
      clearTimeout(ck);
      ck = null;
      if (ws) {
        ws.onclose = ws.onmessage = ws.onerror = null;
        try {
          ws.close();
        } catch (e) {}
      }
    };
    const api = {
      send(obj) {
        if (!up) return false;
        raw({ topic: T, event: 'broadcast', payload: { type: 'broadcast', event: 'm', payload: obj }, ref: String(++ref), join_ref: joinRef });
        return true;
      },
      close() {
        gone = true;
        up = false;
        stop();
      },
      /* 本当につながっているか、すぐに確かめる（4秒返事がなければ切れたとみなす） */
      check: () => {},
    };
    return new Promise((res, rej) => {
      const fail = (why, denied) => {
        if (gone) return;
        gone = true;
        const was = up;
        up = false;
        stop();
        if (was) on.down(why);
        else rej(Object.assign(new Error(why), { denied: !!denied }));
      };
      const beat = () => {
        wait = true;
        raw({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(++ref) });
      };
      api.check = () => {
        if (gone || !up || ck) return;
        beat();
        ck = setTimeout(() => {
          ck = null;
          if (wait) fail('通信が切れました');
        }, 4000);
      };
      /* つながるまでの時間切れ */
      setTimeout(() => {
        if (!up) fail('通信できません');
      }, 12000);
      SB.token()
        .then(tok => {
          if (gone) return;
          if (!tok) return fail('ログインし直してください');
          try {
            ws = new WebSocket(url);
          } catch (e) {
            return fail('通信できません');
          }
          ws.onopen = () => {
            joinRef = String(++ref);
            raw({
              topic: T,
              event: 'phx_join',
              payload: {
                config: { broadcast: { self: false, ack: false }, presence: { key: '', enabled: false }, postgres_changes: [], private: true },
                access_token: tok,
              },
              ref: joinRef,
              join_ref: joinRef,
            });
            /* 前の確認に返事がないままなら、切れている */
            hb = setInterval(() => (wait ? fail('通信が切れました') : beat()), 25000);
            /* トークンの期限が切れる前に、新しいトークンを渡す */
            tk = setInterval(async () => {
              try {
                const t = await SB.token();
                if (t) raw({ topic: T, event: 'access_token', payload: { access_token: t }, ref: String(++ref), join_ref: joinRef });
              } catch (e) {}
            }, 4 * 60 * 1000);
          };
          ws.onmessage = e => {
            wait = false;
            let m;
            try {
              m = JSON.parse(e.data);
            } catch (x) {
              return;
            }
            if (!m || m.topic !== T) return;
            if (m.event === 'phx_reply' && m.ref === joinRef) {
              if (m.payload && m.payload.status === 'ok') {
                up = true;
                res(api);
              } else fail('ルームに入れませんでした', true);
              return;
            }
            if (m.event === 'broadcast' && m.payload && m.payload.event === 'm' && m.payload.payload && typeof m.payload.payload === 'object')
              return on.msg(m.payload.payload);
            if (m.event === 'phx_error' || m.event === 'phx_close') return fail('通信が切れました');
            if (m.event === 'system' && m.payload && m.payload.status === 'error') return fail('通信が切れました');
          };
          ws.onerror = () => fail('通信できません');
          ws.onclose = () => fail('通信が切れました');
        })
        .catch(() => fail('通信できません'));
    });
  }
  return { open };
})();

/* ルームIDの入力をととのえる：全角→半角、小文字→大文字、空白や記号は取る（6文字まで） */
const onCodeNorm = v =>
  String(v || '')
    .normalize('NFKC')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 6);

/* ルームID（や誘いの文章）をコピーする。コピーの機能が使えない時は、文字を選んでコピーする前からの方法で行う */
async function copyCode(code, what = 'ルームID') {
  if (!code) return;
  let ok = true;
  try {
    await navigator.clipboard.writeText(code);
  } catch (e) {
    const t = document.createElement('textarea');
    t.value = code;
    t.readOnly = true;
    t.style.cssText = 'position:fixed;top:0;opacity:0;font-size:16px';
    document.body.appendChild(t);
    t.select();
    try {
      ok = document.execCommand('copy');
    } catch (x) {
      ok = false;
    }
    t.remove();
  }
  toast(ok ? `${what}をコピーしました` : `コピーできませんでした。${what}を長押ししてコピーしてください`);
}

/* ========== 対戦準備の画面（オンライン対戦を選んだ時） ========== */
function onlineSetup() {
  const box = $('#onl');
  if (!box) return;
  const on = document.querySelector('[name=mode]:checked')?.value === 'online';
  box.hidden = !on;
  $('#pside1').hidden = on;
  $('#sgo').hidden = on;
  gtSetup(); /* タブと勝ち抜きバトルの欄（16j-gaunt.js） */
  /* ルームを作った・参加したあとは、押した時に選んでいたものと名前で決まり */
  onLock(on && Online.active() ? Online.state : null);
  if (!on) return;
  $('#sd0l').textContent = 'あなたの' + ON_WHAT;
  if (typeof ME !== 'undefined' && ME) $('#sn0').placeholder = (ME.display_name || ME.login_id || 'あなた').slice(0, 12);
  const S = Online.state,
    err = Online.err ? `<p class="bad m0">${esc(Online.err)}</p>` : '';
  let h;
  if (!S || S.phase === 'end') {
    h = `<div class="onrow"><button type="button" class="hot" id="oncreate">ルームを作成</button><span class="mute fs13">出てきたルームIDを、相手に伝えてください</span></div>
<div class="onrow"><input id="oncode" type="text" maxlength="12" autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" placeholder="ルームID（6文字）" inputmode="text" /><button type="button" class="pri" id="onjoin">ルームに参加</button></div>`;
  } else if (S.phase === 'creating') {
    h = `<p class="m0">${S.role === 'host' ? 'ルームを作っています…' : 'ルームに参加しています…'}</p><div class="onrow"><button type="button" id="oncancel">やめる</button></div>`;
  } else if (S.phase === 'wait') {
    h = `<p class="m0">ルームID</p><p class="oncode" aria-label="ルームID">${esc(S.code)}</p><div class="onrow"><button type="button" class="pri" id="oncopy">ルームIDをコピー</button><button type="button" data-view="friend">アプリ内で誘う</button><button type="button" id="onsns">SNSで誘う</button></div><p class="mute m0">相手がこのIDで参加すると、対戦が始まります。${ON_NOTE}</p><div class="onrow"><button type="button" id="oncancel">ルームを閉じる</button></div>`;
  } else if (S.phase === 'join') {
    h = `<p class="m0">ルーム ${esc(S.code)} の相手を待っています…</p><div class="onrow"><button type="button" id="oncancel">やめる</button></div>`;
  } else if (!G || !G.online) {
    h = `<p class="m0">とちゅうの対戦に戻っています…</p><div class="onrow"><button type="button" id="oncancel">退出する</button></div>`;
  } else {
    $('#resume').innerHTML = '';
    h = `<p class="m0">オンライン対戦中：${esc(S.peer || 'ルーム ' + (S.code || ''))}</p><div class="onrow"><button type="button" class="hot" data-view="game">対戦に戻る</button><button type="button" id="oncancel">退出する</button></div>`;
  }
  /* 中身が前と同じなら作り直さない（入力中のルームIDが消えたり、キーボードが閉じたりしないように）
     画面の再描画（画像の読み込み・アプリに戻った時など）のたびにここが呼ばれるため */
  if (box.dataset.h === h + err && box.firstChild) return;
  const keep = $('#oncode') ? $('#oncode').value : '';
  box.innerHTML = h + err;
  box.dataset.h = h + err;
  if ($('#oncode') && keep) $('#oncode').value = keep;
  const b = id => $('#' + id);
  if (b('oncreate')) b('oncreate').onclick = () => Online.create();
  if (b('oncopy')) b('oncopy').onclick = () => copyCode(Online.state?.code);
  if (b('onsns')) b('onsns').onclick = () => Friend.sns();
  if (b('onjoin')) b('onjoin').onclick = () => Online.join();
  if (b('oncode')) {
    /* 日本語キーボードで打っている途中（変換中）は書きかえない。全角の英数字は半角にする */
    const tidy = el => (el.value = onCodeNorm(el.value));
    b('oncode').oninput = e => {
      if (!e.isComposing) tidy(e.target);
    };
    b('oncode').addEventListener('compositionend', e => tidy(e.target));
    b('oncode').onkeydown = e => {
      if (e.key === 'Enter' && !e.isComposing) Online.join();
    };
  }
  if (b('oncancel'))
    b('oncancel').onclick = () => {
      Online.clearErr();
      const S = Online.state; /* 押した時点の状態で判断する（画面は作り直さないことがあるため） */
      if (S && S.phase === 'play' && G && G.online && !G.over && !G.online.ended)
        return confirmDlg('退出すると、この対戦は終わります。よろしいですか？', () => {
          Online.leave();
          onLeft();
          renderSetup();
        });
      Online.leave();
    };
}

/* ========== 通信が切れている間のお知らせ（画面の上。全部のゲームで共用） ==========
 * o：null なら消す／{ re 自分の側か, peer 相手の名前, left 残りミリ秒, leave 退出する } */
let nbAsk = 0;
function netBarPaint(o) {
  let el = document.getElementById('netbar');
  if (!o) {
    el?.remove();
    nbAsk = 0;
    return;
  }
  if (!el) {
    el = document.createElement('div');
    el.id = 'netbar';
    el.setAttribute('role', 'status');
    const b = document.createElement('button');
    b.type = 'button';
    el.append(document.createElement('div'), b);
    document.body.appendChild(el);
  }
  /* 押しまちがいを防ぐため、2回押したら退出する */
  el.lastChild.onclick = () => {
    if (Date.now() - nbAsk <= 4000) return o.leave();
    nbAsk = Date.now();
    netBarPaint(o);
  };
  const left = Math.max(0, Math.ceil(o.left / 1000)),
    tx = o.re ? '通信が切れました。つなぎ直しています…' : `${o.peer || '相手'} さんの通信が切れました。戻るのを待っています…`;
  const put = (n, v) => n.textContent !== v && (n.textContent = v);
  put(el.firstChild, `${tx}（あと ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}）`);
  put(el.lastChild, Date.now() - nbAsk < 4000 ? '本当に退出する' : '退出する');
}

/* ========== もう一度対戦（決着のあと、同じルームのまま。2人とも押したら始まる） ==========
 * S.no … このルームで何試合目か ／ S.ag … 自分が押した ／ S.agp … 相手が押した
 * 中身は各オンライン対戦の本体：Online.again(d)（d … 選び直したデッキ・機士。同じなら省く）・Online.mine(err)（いま選ばれているものを読む） */
function onAgainH() {
  const S = Online.state;
  if (!G.over || !S) return '';
  if (S.phase !== 'play') return `<p class="agw">相手が退出しました</p>`;
  const who = esc(S.peer || '相手');
  if (S.ag) return `<p class="agw" role="status">${who} さんの返事を待っています…</p>`;
  return `${S.agp ? `<p class="agw" role="status">${who} さんが「もう一度」を待っています</p>` : ''}<button class="hot" data-g="onag">もう一度対戦</button><button data-g="onagd">${ON_WHAT}を変えてもう一度</button>`;
}
/* 決着の画面の「ホームへ戻る」の見た目。オンライン対戦で「もう一度」が出ている時は、目立たせない */
const exitCls = () => (G.online && Online.state?.phase !== 'play' ? ' class="hot"' : '');
function onAgainDlg() {
  renderSetup(); /* 選べるものを新しくする */
  const s = $('#sd0');
  openDlg(`<h3>${ON_WHAT}を変えてもう一度</h3><label>使う${ON_WHAT}<select id="agsel">${s.innerHTML}</select></label><div class="row"><button value="ok" class="pri">これで対戦する</button><button value="no">やめる</button></div>`, v => {
    if (v !== 'ok') return;
    s.value = $('#agsel').value;
    const d = Online.mine(toast);
    if (d) Online.again(d);
  });
  $('#agsel').value = s.value;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-g=onag],[data-g=onagd]');
  if (b && G?.online) b.dataset.g === 'onag' ? Online.again() : onAgainDlg();
});

/* ルームに入っている間（作った・参加した時から、退出するまで）は、ほかのアプリへの切り替え・ホーム・ログアウトを止める */
const roomBusy = () => typeof Online !== 'undefined' && Online.active() && !(G?.online && (G.over || G.online.ended));
function roomStop() {
  if (roomBusy()) {
    toast(Online.state.phase === 'play' ? 'オンライン対戦の途中です。対戦を終わらせてから移動してください' : 'オンライン対戦のルームに入っています。ルームを閉じてから移動してください');
    return true;
  }
  /* 決着のあとなら、ルームを出てから移る */
  if (typeof Online !== 'undefined' && Online.active()) Online.leave();
  return false;
}
