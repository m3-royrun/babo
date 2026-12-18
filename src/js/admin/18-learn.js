/* バボカ!!BREAK 対戦シミュレーター — 18-learn.js（管理者用アプリだけ）
 * 「プレイ学習」タブ：全員の記録（Supabase）と、旧アプリから引き継いだ記録（この端末）をまとめて見る・書き出す・片付ける */

const LDB = (() => {
  let dbp = null;
  const open = () =>
    dbp ||
    (dbp = new Promise((ok, ng) => {
      const q = indexedDB.open(CFG.ns + 'learn', 1);
      q.onupgradeneeded = () => q.result.createObjectStore('docs');
      q.onsuccess = () => ok(q.result);
      q.onerror = () => ng(q.error);
    }));
  const tx = async (mode, f) => {
    const db = await open();
    return new Promise((ok, ng) => {
      const t = db.transaction('docs', mode),
        r = f(t.objectStore('docs'));
      t.oncomplete = () => ok(r && r.result);
      t.onerror = () => ng(t.error);
    });
  };
  const all = async col => {
    const db = await open();
    return new Promise((ok, ng) => {
      const out = [],
        q = db
          .transaction('docs')
          .objectStore('docs')
          .openCursor(IDBKeyRange.bound(col + '/', col + '/\uffff'));
      q.onsuccess = () => {
        const c = q.result;
        if (c) {
          out.push([String(c.key).slice(col.length + 1), c.value]);
          c.continue();
        } else ok(out);
      };
      q.onerror = () => ng(q.error);
    });
  };
  return {
    doc: path => ({
      set: data => tx('readwrite', st => st.put(JSON.parse(JSON.stringify(data)), path)),
      delete: () => tx('readwrite', st => st.delete(path)),
    }),
    collection: col => ({
      get: async () => ({ docs: (await all(col)).map(([id, v]) => ({ id, data: () => v })) }),
    }),
  };
})();
/* ---------- 管理者用「学習」タブ ---------- */
function renderLearn() {
  $('#alearn').innerHTML = `<div class="box">
<h3 class="mb6">みんなのプレイを学習</h3>
<p class="mute fs14">対戦準備で「自分 vs CPU」「自分 vs 自分」「2人で対戦」のどれかを選び、「この対戦を学習に使う」にチェックを入れて対戦すると、人が選んだ手（自分 vs 自分・2人対戦は両方のプレイヤーの手）（受け方・出すキャラ・イベントやスキル・パス・ロスト・スキルを使うかや順番など）と、その時の盤面を記録します。記録がたまったら、Claudeに「学習して」と伝えてください。</p>
<p class="mute fs13">・ユーザー用アプリでも、対戦準備で「この対戦を学習に使う」にチェックを入れた対戦は、ここに集まります（試合ごとの一覧の太字がプレイした人のID）</p>
<p class="mute fs13">・一手戻した手は記録から消えます</p>
<p class="mute fs13">・管理者用アプリには対戦のタブがありません。学習用の対戦は下のボタンから始めてください（デッキは「データ」→「バックアップから戻す」で、ユーザー用アプリのものを持ってこられます）。終わったら上の「管理者用」で戻れます</p>
<div class="row"><button type="button" data-view="play" class="pri">学習用の対戦をする</button></div>
</div>
<div class="box mt10"><h3 class="mb6">記録</h3><div id="lstat"><p class="mute">読み込み中…</p></div></div>
<div class="box mt10"><h3 class="mb6">記録の書き出し</h3><p class="mute fs13">記録した手と盤面をすべて1つのテキストファイル（learn.txt）に保存します。Claudeに渡すと、まとめて学習できます。</p><div class="row"><button type="button" id="lexp" class="hot">記録を書き出す</button><button type="button" id="lpurge" class="ng">学習済みの記録を消す</button></div><p class="mute fs13">「学習済みの記録を消す」は、Claudeが学習し終わったあとに使ってください。試合数・手数・CPUと同じ割合などの累計は残ります。</p></div>`;
  $('#lexp').onclick = learnExport;
  $('#lpurge').onclick = learnPurge;
  learnStatus();
}
/* 「場面」の表の並び順：key = 'kind'（いつもの順）| 'n'（手）| 'rate'（CPUと同じ）、dir = 1 / -1 */
let ksort = store.get('vbsim.ksort', { key: 'kind', dir: 1 });
/* 記録をすべて書き出す（learn.txt。Claudeに渡すと学習に使える） */
async function learnExport() {
  toast('記録を読み込んでいます…');
  let docs, games;
  try {
    ({ docs, games } = await learnAll(n => toast(`記録を読み込んでいます… ${n}手`)));
  } catch (e) {
    return toast('記録を読み込めませんでした');
  }
  if (!docs.length) return toast('書き出す記録がありません');
  const txt = JSON.stringify({ v: LEARN_VER, at: Date.now(), games, recs: docs });
  saveFile('learn.txt', new Blob([txt], { type: 'text/plain' }));
  toast(`${docs.length}手（${Math.round(txt.length / 1024)}KB）を保存しました`);
}
/* 全員の記録（サーバー）と、この端末に引き継いだ記録をまとめて読む */
async function learnAll(onPage, gamesOnly) {
  const games = (await SB.rpc('learn_games_all', {})) || [];
  const docs = [];
  if (!gamesOnly)
    for (let off = 0; ; off += 500) {
      const page = (await SB.rpc('learn_moves_page', { p_offset: off, p_limit: 500 })) || [];
      docs.push(...page);
      if (onPage) onPage(docs.length);
      if (page.length < 500) break;
    }
  try {
    games.push(...(await LDB.collection('learnGames').get()).docs.map(d => d.data()));
    if (!gamesOnly) docs.push(...(await LDB.collection('learn').get()).docs.map(d => d.data()));
  } catch (e) {}
  return { docs, games };
}
/* 学習に使い終わった記録（1手ごとの盤面）を消す。試合ごとの累計（learnGames）は残す */
function learnPurge() {
  confirmDlg(
    '学習に使った記録（1手ごとの盤面）を消します。試合ごとの累計は残ります。よろしいですか？',
    async () => {
      toast('記録を消しています…');
      try {
        /* サーバーの全員分（管理者は消せる）と、この端末に引き継いだ分 */
        await SB.rpc('learn_purge', {});
        const s = await LDB.collection('learn').get();
        for (let k = 0; k < s.docs.length; k += 20)
          await Promise.all(s.docs.slice(k, k + 20).map(d => LDB.doc('learn/' + d.id).delete()));
        toast('学習に使った記録を消しました（累計は残っています）');
      } catch (e) {
        toast('消せませんでした。もう一度試してください');
      }
      learnStatus();
    },
  );
}
async function learnStatus() {
  const el = $('#lstat');
  if (!el) return;
  let games = [];
  try {
    games = (await learnAll(null, true)).games.filter(g => g && g.n > 0);
  } catch (e) {
    el.innerHTML = '<p class="bad">記録を読み込めませんでした。</p>';
    return;
  }
  games.sort((a, b) => (b.at || 0) - (a.at || 0));
  const tot = { n: 0, ok: 0 },
    kinds = {};
  for (const g of games) {
    tot.n += g.n;
    tot.ok += g.ok;
    for (const [k, [o, n]] of Object.entries(g.kinds || {})) {
      const x = (kinds[k] = kinds[k] || [0, 0]);
      x[0] += o;
      x[1] += n;
    }
  }
  const pct = (o, n) => (n ? Math.round((o / n) * 100) + '%' : '—');
  const ymd = t => {
    const d = new Date(t);
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };
  el.innerHTML =
    `<div class="tiles"><div><i>試合</i><b>${games.length}</b></div><div><i>記録した手</i><b>${tot.n}</b></div><div><i>CPUと同じ手</i><b>${pct(tot.ok, tot.n)}</b></div></div>` +
    (learnQ.length ? `<p class="mute fs13">送信待ち ${learnQ.length}件</p>` : '') +
    `<p class="mute fs13 mt6">目安：まずは20〜30試合（数百〜千手）くらいたまると、学習しやすくなります。「CPUと同じ手」は、同じ場面でCPUもあなたと同じ手を選んだ割合です。</p>` +
    (tot.n
      ? `<table class="ltab mt6"><tr>${[
          ['kind', '場面'],
          ['n', '手'],
          ['rate', 'CPUと同じ'],
        ]
          .map(
            ([k, t]) =>
              `<th data-ks="${k}" class="ks${ksort.key === k ? ' on' : ''}">${t}${ksort.key === k ? (ksort.dir > 0 ? ' ▲' : ' ▼') : ''}</th>`,
          )
          .join('')}</tr>${Object.keys(LEARN_KINDS)
          .filter(k => kinds[k])
          .map((k, n) => ({ k, n }))
          .sort((a, b) => {
            const v = x =>
              ksort.key === 'n' ? kinds[x.k][1] : ksort.key === 'rate' ? kinds[x.k][0] / kinds[x.k][1] : x.n;
            return (v(a) - v(b)) * ksort.dir || a.n - b.n;
          })
          .map(x => x.k)
          .map(k => `<tr><td>${LEARN_KINDS[k]}</td><td>${kinds[k][1]}</td><td>${pct(...kinds[k])}</td></tr>`)
          .join('')}</table>`
      : '') +
    (games.length
      ? `<h4 class="mt10 mb6">試合ごと</h4><div class="llist">${games
          .slice(0, 50)
          .map(
            g =>
              `<div class="lrow"><span>${ymd(g.at)}</span><span class="f1">${g.by ? `<b>${esc(g.by)}</b> ` : ''}${esc(g.me || '')} <span class="mute">vs</span> ${esc(g.cpu || '')}${g.mode && g.mode !== 'cpu' ? ` <span class="mute">（${g.mode === 'hot' ? '自分vs自分' : '2人対戦'}）</span>` : ''}</span><span>${g.n}手・${pct(g.ok, g.n)}</span><span class="${g.result === 'win' ? 'ok' : g.result === 'lose' ? 'bad' : 'mute'}">${g.result === 'win' ? '勝ち' : g.result === 'lose' ? '負け' : '途中'}${g.score ? ' ' + esc(g.score) : ''}</span></div>`,
          )
          .join('')}</div>`
      : '<p class="mute mt6">まだ記録がありません。</p>');
  /* 表の見出しをタップで並べ替え（同じ見出しをもう一度タップで逆順） */
  el.querySelectorAll('[data-ks]').forEach(
    th =>
      (th.onclick = () => {
        const k = th.dataset.ks;
        ksort = { key: k, dir: ksort.key === k ? -ksort.dir : k === 'kind' ? 1 : -1 };
        store.set('vbsim.ksort', ksort);
        learnStatus();
      }),
  );
}
