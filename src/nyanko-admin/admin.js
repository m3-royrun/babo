/* ドロボーにゃんこ 管理者用 — admin.js
 *   ・ログイン：ばぼるーむと同じアカウントで、role = admin の人だけ
 *   ・ユーザー：一覧（最後にクラウドへ保存されたコインなど）と、コインの調整（渡す・引く）
 *   ・ログ：ステージ・ガチャ・調整・金額変更の記録と、人ごとのまとめ
 *   ・ガチャ金額：猫ガチャ・衣装ガチャの1回の金額
 * サーバーの表は直接さわらず、関数（nyanko_*）だけを通す。画面に出す外からの文字はすべて esc() を通す */
(() => {
  const $ = id => document.getElementById(id);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const num = v => (v === null || v === undefined || v === '' ? '—' : Number(v).toLocaleString());
  const okUid = u => typeof u === 'string' && /^[0-9a-f-]{36}$/.test(u);
  const dt = v => {
    if (!v) return '—';
    const d = new Date(v);
    if (isNaN(d)) return '—';
    const p = n => String(n).padStart(2, '0');
    return `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
  };
  const signed = v => {
    const n = Number(v || 0);
    return n > 0 ? `<span class="plus">+${n.toLocaleString()}</span>` : n < 0 ? `<span class="minus">${n.toLocaleString()}</span>` : '0';
  };
  const errText = e => (e && e.code === 'offline' ? '通信できません' : e && e.status === 401 ? 'もう一度ログインしてください' : 'うまくいきませんでした（' + esc((e && e.message) || '') + '）');
  const KIND = { stage: 'ステージ', gacha: 'ガチャ', grant: '調整', claim: '受け取り', config: '金額変更' };

  let ME = null;
  let USERS = [];
  let SEL = null; // 選んだユーザーの user_id
  let TAB = 'users';

  /* ---------- 確認ダイアログ ---------- */
  function ask(text, okLabel, danger) {
    return new Promise(res => {
      const d = document.createElement('dialog');
      d.innerHTML = `<p>${esc(text)}</p><div class="row" style="justify-content:flex-end"><button class="btn ghost" data-a="0">やめる</button><button class="btn ${danger ? 'bad' : ''}" data-a="1">${esc(okLabel)}</button></div>`;
      d.addEventListener('click', e => {
        const b = e.target.closest('[data-a]');
        if (b) d.close(b.dataset.a);
      });
      d.addEventListener('close', () => {
        res(d.returnValue === '1');
        d.remove();
      });
      document.body.append(d);
      d.showModal();
    });
  }

  /* ---------- ログイン ---------- */
  function showLogin(msg) {
    document.body.querySelectorAll('#auth,header,main').forEach(e => e.remove());
    const box = document.createElement('div');
    box.id = 'auth';
    box.innerHTML = `<form autocomplete="on"><h1>ドロボーにゃんこ<br>管理者用${CFG.env !== 'prod' ? '<span class="envtag">開発用</span>' : ''}</h1>
      <label>ID<input name="username" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="80" required></label>
      <label>パスワード<input name="password" type="password" autocomplete="current-password" maxlength="72" required></label>
      <p class="msg"></p><button class="btn">ログイン</button><p class="sub">ばぼるーむの管理者アカウントで入れます</p></form>`;
    const f = box.querySelector('form');
    f.querySelector('.msg').textContent = msg || '';
    f.addEventListener('submit', async e => {
      e.preventDefault();
      const b = f.querySelector('button');
      b.disabled = true;
      f.querySelector('.msg').textContent = '';
      try {
        await SB.signIn(f.username.value, f.password.value);
        f.password.value = '';
        await check(true);
      } catch (x) {
        f.querySelector('.msg').textContent = x && x.code === 'offline' ? '通信できません' : 'IDかパスワードがちがいます';
      } finally {
        b.disabled = false;
      }
    });
    document.body.append(box);
  }

  async function check(fresh) {
    if (!SB.session || !okUid(SB.session.uid)) return showLogin();
    let p = null;
    try {
      const rows = await SB.select('profiles', `select=login_id,display_name,role,disabled&user_id=eq.${SB.session.uid}`);
      p = rows && rows[0];
    } catch (e) {
      if (e && e.code === 'offline') return showLogin('通信できません。電波のよいところで開いてください');
      await SB.signOut();
      return showLogin(fresh ? 'ログインできませんでした' : 'もう一度ログインしてください');
    }
    if (!p || p.disabled || p.role !== 'admin') {
      await SB.signOut();
      return showLogin('管理者のアカウントではありません');
    }
    ME = { login_id: String(p.login_id), display_name: String(p.display_name || '') };
    start();
  }

  /* ---------- 画面の骨組み ---------- */
  function start() {
    document.body.querySelectorAll('#auth,header,main').forEach(e => e.remove());
    const h = document.createElement('header');
    h.innerHTML = `<div class="hd"><h1>ドロボーにゃんこ 管理者用${CFG.env !== 'prod' ? '<span class="envtag">開発用</span>' : ''}<small>ログ・コイン調整・ガチャ金額</small></h1><span class="who">${esc(ME.display_name || ME.login_id)}</span><a class="homelink" href="${esc(CFG.home)}">ホームに戻る</a><button id="out">ログアウト</button></div>
      <nav><button data-tab="users">👥 ユーザー</button><button data-tab="log">📜 ログ</button><button data-tab="cost">🎰 ガチャ金額</button></nav>`;
    const m = document.createElement('main');
    m.id = 'main';
    document.body.append(h, m);
    $('out').addEventListener('click', async () => {
      if (!(await ask('ログアウトしますか？', 'ログアウト'))) return;
      await SB.signOut();
      location.reload();
    });
    h.querySelector('nav').addEventListener('click', e => {
      const b = e.target.closest('[data-tab]');
      if (b) show(b.dataset.tab);
    });
    show(TAB);
  }
  function show(tab) {
    TAB = tab;
    document.querySelectorAll('nav [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
    ({ users: usersView, log: logView, cost: costView })[tab]();
  }
  const main = () => $('main');

  /* ---------- ユーザー・コイン調整 ---------- */
  async function usersView() {
    main().innerHTML = `<div class="card"><div class="row"><h2 style="flex:1;margin:0">ユーザー</h2><button class="btn ghost" id="ur">↻ 更新</button></div>
      <p class="sub">コイン・ステージは、そのユーザーのアプリが最後にクラウドへ保存したときの値です。行をタップするとコインを調整できます。</p>
      <div id="ulist" class="scroll"><p class="empty">読みこみ中…</p></div></div><div id="upanel"></div>`;
    $('ur').addEventListener('click', usersView);
    try {
      const r = await SB.rpc('nyanko_admin_users');
      USERS = Array.isArray(r) ? r.filter(u => okUid(u.user_id)) : [];
    } catch (e) {
      $('ulist').innerHTML = `<p class="empty">${errText(e)}</p>`;
      return;
    }
    drawUsers();
    if (SEL && USERS.some(u => u.user_id === SEL)) userPanel(SEL);
  }
  function drawUsers() {
    if (!USERS.length) return ($('ulist').innerHTML = '<p class="empty">ユーザーがいません</p>');
    $('ulist').innerHTML = `<table class="tbl"><thead><tr><th>ID・表示名</th><th>コイン</th><th>STAGE</th><th>受け取り待ち</th><th>最後に遊んだ</th></tr></thead><tbody>${USERS.map(
      u => `<tr class="pick ${u.user_id === SEL ? 'sel' : ''} ${u.disabled ? 'dis' : ''}" data-u="${esc(u.user_id)}"><td><b>${esc(u.login_id)}</b>${u.display_name ? `<br><span class="sub">${esc(u.display_name)}</span>` : ''}${u.nick ? `<br><span class="sub">🐱 ${esc(u.nick)}</span>` : ''}${u.disabled ? ' <span class="tag">停止中</span>' : ''}</td><td class="n">${u.coins === null ? '<span class="sub">未プレイ</span>' : num(u.coins)}</td><td class="n">${num(u.best)}</td><td class="n">${Number(u.pending) ? signed(u.pending) : '—'}</td><td class="n">${dt(u.last_play || u.saved_at)}</td></tr>`,
    ).join('')}</tbody></table>`;
    $('ulist').querySelector('tbody').addEventListener('click', e => {
      const tr = e.target.closest('[data-u]');
      if (!tr) return;
      SEL = tr.dataset.u;
      drawUsers();
      userPanel(SEL);
      $('upanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }
  async function userPanel(uid) {
    const u = USERS.find(x => x.user_id === uid);
    if (!u) return;
    const P = $('upanel');
    P.innerHTML = `<div class="card"><h2>🪙 コインの調整：${esc(u.login_id)}${u.display_name ? `（${esc(u.display_name)}）` : ''}</h2>
      <div class="row"><div><span class="sub">いまのコイン（最後の保存）</span><div class="big">${u.coins === null ? '—' : num(u.coins)}</div></div>
      <div><span class="sub">受け取り待ち</span><div class="big">${signed(u.pending)}</div></div></div>
      <div class="quick">${[100, 500, 1000, 5000, -100, -500, -1000].map(v => `<button data-q="${v}">${v > 0 ? '+' : ''}${v.toLocaleString()}</button>`).join('')}</div>
      <div class="row"><input type="number" id="gamt" inputmode="numeric" step="1" min="-10000000" max="10000000" placeholder="例：500 / -200"><input type="text" id="gnote" maxlength="60" placeholder="メモ（例：おわび）" style="flex:1;min-width:10em"><button class="btn" id="ggo">調整する</button></div>
      <p class="msg" id="gmsg"></p>
      <p class="sub">マイナスにすると引きます（0より少なくはなりません）。ユーザーのアプリが次に開いたとき（開いたままなら、アプリに戻ってきたとき）に反映され、画面にお知らせが出ます。</p></div>
      <div class="card"><div class="row"><h2 style="flex:1;margin:0">この人の調整</h2></div><div id="glist" class="scroll"><p class="empty">読みこみ中…</p></div></div>
      <div class="card"><div class="row"><h2 style="flex:1;margin:0">この人のログ</h2><button class="btn ghost" id="glog">ログのタブで見る</button></div><div id="ulog" class="scroll"><p class="empty">読みこみ中…</p></div></div>`;
    P.querySelector('.quick').addEventListener('click', e => {
      const b = e.target.closest('[data-q]');
      if (b) $('gamt').value = b.dataset.q;
    });
    $('glog').addEventListener('click', () => {
      LOGF.user = uid;
      show('log');
    });
    $('ggo').addEventListener('click', async () => {
      const v = Number($('gamt').value);
      const note = $('gnote').value.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 60);
      const msg = $('gmsg');
      msg.className = 'msg';
      if (!Number.isInteger(v) || v === 0 || Math.abs(v) > 10000000) {
        msg.className = 'msg ng';
        msg.textContent = '0以外の整数を入れてください（±1000万まで）';
        return;
      }
      if (!(await ask(`${u.login_id} さんのコインを ${v > 0 ? '+' : ''}${v.toLocaleString()} 調整します。${note ? `\nメモ：${note}` : ''}`, '調整する', v < 0))) return;
      $('ggo').disabled = true;
      try {
        await SB.rpc('nyanko_grant', { p_user: uid, p_amount: v, p_note: note });
        msg.className = 'msg ok';
        msg.textContent = '調整しました。ユーザーが次に開いたときに反映されます';
        $('gamt').value = '';
        $('gnote').value = '';
        u.pending = Number(u.pending || 0) + v;
        drawUsers();
        const keep = msg.textContent;
        await userPanel(uid);
        $('gmsg').className = 'msg ok';
        $('gmsg').textContent = keep;
      } catch (e) {
        msg.className = 'msg ng';
        msg.innerHTML = errText(e);
      } finally {
        if ($('ggo')) $('ggo').disabled = false;
      }
    });
    // この人の調整（新しい順）・ログ
    try {
      const [gs, ls] = await Promise.all([SB.rpc('nyanko_grants_recent', { p_limit: 200 }), SB.rpc('nyanko_log_recent', { p_limit: 30, p_user: uid, p_kind: null })]);
      const mine = (Array.isArray(gs) ? gs : []).filter(g => g.login_id === u.login_id).slice(0, 30);
      $('glist').innerHTML = mine.length
        ? `<table class="tbl"><thead><tr><th>日時</th><th>コイン</th><th>メモ</th><th>状態</th></tr></thead><tbody>${mine
            .map(
              g =>
                `<tr><td class="n">${dt(g.created_at)}</td><td class="n">${signed(g.amount)}</td><td>${esc(g.note)}</td><td>${g.claimed_at ? `<span class="tag">受け取り ${dt(g.claimed_at)}</span>` : `<span class="tag grant">待ち</span> <button class="btn ghost" style="padding:3px 10px;font-size:12px" data-cancel="${Number(g.id)}">取り消す</button>`}</td></tr>`,
            )
            .join('')}</tbody></table>`
        : '<p class="empty">まだありません</p>';
      $('glist').addEventListener('click', async e => {
        const b = e.target.closest('[data-cancel]');
        if (!b) return;
        if (!(await ask('この調整を取り消しますか？（まだ受け取られていないものだけ）', '取り消す', true))) return;
        try {
          await SB.rpc('nyanko_grant_cancel', { p_id: Number(b.dataset.cancel) });
          await usersView();
        } catch (x) {
          $('gmsg').className = 'msg ng';
          $('gmsg').innerHTML = errText(x);
        }
      });
      $('ulog').innerHTML = logTable(Array.isArray(ls) ? ls : [], false);
    } catch (e) {
      $('glist').innerHTML = `<p class="empty">${errText(e)}</p>`;
      $('ulog').innerHTML = '';
    }
  }

  /* ---------- ログ ---------- */
  const LOGF = { user: '', kind: '', days: 7 };
  function logTable(rows, who) {
    if (!rows.length) return '<p class="empty">記録がありません</p>';
    return `<div class="logs">${rows
      .map(
        l =>
          `<div class="lg"><div class="l1"><span class="t">${dt(l.at)}</span>${who ? `<b>${esc(l.login_id)}</b>` : ''}<span class="tag ${esc(KIND[l.kind] ? l.kind : '')}">${esc(KIND[l.kind] || l.kind)}</span>${l.kind === 'stage' ? `<span>STAGE ${num(l.stage)} ${l.ok ? '✅' : '❌'}</span>` : ''}<span class="c">${l.coins === null || l.coins === undefined ? '' : signed(l.coins) + ' 🪙'}</span></div>${l.note ? `<div class="l2">${esc(l.note)}</div>` : ''}</div>`,
      )
      .join('')}</div>`;
  }
  async function logView() {
    if (!USERS.length) {
      try {
        const r = await SB.rpc('nyanko_admin_users');
        USERS = Array.isArray(r) ? r.filter(u => okUid(u.user_id)) : [];
      } catch (e) {}
    }
    main().innerHTML = `<div class="card"><h2>人ごとのまとめ</h2><div class="row"><select id="sdays"><option value="1">今日（24時間）</option><option value="7">7日</option><option value="30">30日</option><option value="0">ぜんぶ</option></select></div>
      <div id="stats" class="scroll" style="margin-top:8px"><p class="empty">読みこみ中…</p></div></div>
      <div class="card"><h2>ログ</h2><div class="row"><select id="fuser"><option value="">全員</option>${USERS.map(u => `<option value="${esc(u.user_id)}">${esc(u.login_id)}${u.display_name ? '（' + esc(u.display_name) + '）' : ''}</option>`).join('')}</select>
      <select id="fkind"><option value="">すべての種類</option>${Object.entries(KIND).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select><button class="btn ghost" id="fr">↻ 更新</button></div>
      <div id="logs" class="scroll" style="margin-top:8px"><p class="empty">読みこみ中…</p></div><p class="sub">新しい順に200件まで</p></div>`;
    $('sdays').value = String(LOGF.days);
    $('fuser').value = USERS.some(u => u.user_id === LOGF.user) ? LOGF.user : '';
    $('fkind').value = LOGF.kind;
    $('sdays').addEventListener('change', () => {
      LOGF.days = Number($('sdays').value);
      loadStats();
    });
    const re = () => {
      LOGF.user = $('fuser').value;
      LOGF.kind = $('fkind').value;
      loadLogs();
    };
    $('fuser').addEventListener('change', re);
    $('fkind').addEventListener('change', re);
    $('fr').addEventListener('click', () => {
      loadStats();
      loadLogs();
    });
    loadStats();
    loadLogs();
  }
  async function loadStats() {
    try {
      const r = await SB.rpc('nyanko_stats', { p_days: LOGF.days });
      const rows = Array.isArray(r) ? r : [];
      $('stats').innerHTML = rows.length
        ? `<table class="tbl"><thead><tr><th>だれ</th><th>プレイ</th><th>クリア</th><th>最高クリア</th><th>かせいだ</th><th>ガチャ</th><th>使った</th><th>最後</th></tr></thead><tbody>${rows
            .map(
              s =>
                `<tr><td><b>${esc(s.login_id)}</b>${s.display_name ? `<br><span class="sub">${esc(s.display_name)}</span>` : ''}</td><td class="n">${num(s.plays)}</td><td class="n">${num(s.clears)}</td><td class="n">${num(s.best_stage)}</td><td class="n">${num(s.earned)}</td><td class="n">${num(s.pulls)}回</td><td class="n">${num(s.spent)}</td><td class="n">${dt(s.last_at)}</td></tr>`,
            )
            .join('')}</tbody></table>`
        : '<p class="empty">この期間の記録はありません</p>';
    } catch (e) {
      $('stats').innerHTML = `<p class="empty">${errText(e)}</p>`;
    }
  }
  async function loadLogs() {
    $('logs').innerHTML = '<p class="empty">読みこみ中…</p>';
    try {
      const r = await SB.rpc('nyanko_log_recent', { p_limit: 200, p_user: okUid(LOGF.user) ? LOGF.user : null, p_kind: KIND[LOGF.kind] ? LOGF.kind : null });
      $('logs').innerHTML = logTable(Array.isArray(r) ? r : [], true);
    } catch (e) {
      $('logs').innerHTML = `<p class="empty">${errText(e)}</p>`;
    }
  }

  /* ---------- ガチャ金額 ---------- */
  async function costView() {
    main().innerHTML = `<div class="card"><h2>🎰 ガチャの金額（1回）</h2>
      <div class="row" style="gap:16px"><label>🐱 猫ガチャ<br><input type="number" id="ccat" inputmode="numeric" min="1" max="1000000" step="1"> コイン</label>
      <label>👗 衣装ガチャ<br><input type="number" id="ccos" inputmode="numeric" min="1" max="1000000" step="1"> コイン</label></div>
      <p class="sub" id="c10"></p>
      <div class="row" style="margin-top:10px"><button class="btn" id="csave" disabled>保存する</button></div><p class="msg" id="cmsg"></p>
      <p class="sub">10連は1回無料（9回分の金額で10回）。ユーザーのアプリには、次に開いたとき、またはガチャ画面を開いたとき（30秒に1回まで確認）に反映されます。</p></div>`;
    let cur = null;
    const hint = () => {
      const a = Number($('ccat').value),
        b = Number($('ccos').value);
      $('c10').textContent = Number.isInteger(a) && Number.isInteger(b) && a > 0 && b > 0 ? `10連：猫 ${(a * 9).toLocaleString()} コイン・衣装 ${(b * 9).toLocaleString()} コイン` : '';
      $('csave').disabled = !cur || (a === cur.cat && b === cur.cos);
    };
    $('ccat').addEventListener('input', hint);
    $('ccos').addEventListener('input', hint);
    try {
      cur = await SB.rpc('nyanko_config_get');
      if (!cur) throw new Error('読めませんでした');
      $('ccat').value = cur.cat;
      $('ccos').value = cur.cos;
      hint();
    } catch (e) {
      $('cmsg').className = 'msg ng';
      $('cmsg').innerHTML = errText(e);
      return;
    }
    $('csave').addEventListener('click', async () => {
      const a = Number($('ccat').value),
        b = Number($('ccos').value),
        ok = v => Number.isInteger(v) && v >= 1 && v <= 1000000;
      if (!ok(a) || !ok(b)) {
        $('cmsg').className = 'msg ng';
        $('cmsg').textContent = '1〜1,000,000 の整数を入れてください';
        return;
      }
      if (!(await ask(`ガチャの金額を変えます。\n猫ガチャ：${cur.cat} → ${a} コイン\n衣装ガチャ：${cur.cos} → ${b} コイン\n（全員に反映されます）`, '変える'))) return;
      $('csave').disabled = true;
      try {
        cur = await SB.rpc('nyanko_config_set', { p_cat: a, p_cos: b });
        $('cmsg').className = 'msg ok';
        $('cmsg').textContent = '保存しました';
      } catch (e) {
        $('cmsg').className = 'msg ng';
        $('cmsg').innerHTML = errText(e);
      }
      hint();
    });
  }

  check(false);
})();
