/* バボカ!!BREAK 対戦シミュレーター — 18-learn.js
 * 管理者のプレイを学習：管理者が「あなた vs CPU」で対戦し、あなたが選んだ手を記録する
 *   ・記録するもの：その時の盤面（試合の状態まるごと）、あなたが選んだ手、同じ場面でCPUが選ぶ手
 *   ・記録はマスタ（データベース）の learn（1手ずつ）と learnGames（1試合のまとめ）に保存
 *   ・学習（CPUの重みの調整）は、記録がたまってから Claude が行い、CPUどうしの対戦で強くなったか確かめてから反映する
 * ほかのファイルとは、トップレベルの変数・関数で共有しています（index.html に書いた順で読み込みます） */

const LEARN_VER = 1;
/* いま記録している試合（G.learn にはこの試合のID と、何手目か だけを持たせる：一手戻ると一緒に戻る） */
let LEARN = null;
const learnQ = store.get('vbsim.learnQ', []); // まだ保存できていない書き込み（マスタにつながらない時の待ち行列）

/* ---------- 試合の状態を文字にする／戻す ----------
 * カードは同じIDのマスタと同じならIDだけにして小さくする（ペアのカードなどで変わっていればそのまま） */
function learnSer(g) {
  const same = new Map();
  return JSON.stringify({ ...g, log: undefined, from: undefined, learn: undefined }, (k, v) => {
    if (v && typeof v === 'object' && v.u != null && v.c && typeof v.c === 'object' && 'fx' in v) {
      const m = card(v.c.id);
      let j = same.get(v.c.id);
      if (j === undefined) same.set(v.c.id, (j = m ? JSON.stringify(m) : null));
      return { ...v, c: j && JSON.stringify(v.c) === j ? '#' + v.c.id : v.c };
    }
    return v;
  });
}

/* ---------- 同じ場面でCPUならどうするか（実際には動かさない） ---------- */
/* 学習の記録は、管理者の端末（IndexedDB）にだけ保存する。以前のマスタ（RDB）と同じ使い方ができる小さな置き場 */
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
let CPU_DRY = null;
function cpuWould() {
  const w = G && G.wait;
  if (!w || G.busy || G.picking || G.over) return null;
  const p = G.p[w.who],
    cur = G.cur || {},
    sv = { cpu: p.cpu, plan: cur.plan, cpuN: cur.cpuN && { ...cur.cpuN }, hadN: 'cpuN' in cur };
  CPU_DRY = { got: null };
  p.cpu = true;
  try {
    cpuStep();
  } catch (e) {
  } finally {
    p.cpu = sv.cpu;
    if (G.cur) {
      G.cur.plan = sv.plan;
      if (sv.hadN) G.cur.cpuN = sv.cpuN;
      else delete G.cur.cpuN;
    }
  }
  const got = CPU_DRY.got;
  CPU_DRY = null;
  clearTimeout(cpuT); // cpuStep が予約したかもしれない次の手は取り消す
  return got;
}
/* u（カード1枚ごとの番号）からカードを探す（手札・コート・イベントエリア） */
function itemByU(u) {
  for (const p of G.p)
    for (const i of [...p.hand, ...Object.values(p.court).flat(), ...(p.ev || [])])
      if (i && i.u === u) return i;
  return null;
}
/* 2つの手が同じか（出すキャラ・引き直すカードは、カードの種類で比べる） */
function sameMove(x, y) {
  if (!x || !y || x[0] !== y[0]) return false;
  const ids = a =>
    (Array.isArray(a) ? a : [a])
      .map(u => itemByU(u)?.c.id || String(u))
      .sort()
      .join();
  if (x[0] === 'appear' || x[0] === 'mull' || x[0] === 'event' || x[0] === 'hskill' || x[0] === 'tskill')
    return ids(x[1]) === ids(y[1]);
  return JSON.stringify(x[1]) === JSON.stringify(y[1]);
}
/* 記録の分類（一致率を出す単位） */
function learnKind(w, a) {
  if (w.kind === 'servechoice') return 'serve';
  if (w.kind === 'mulligan') return 'mull';
  if (w.kind === 'choose') return 'choose';
  if (w.kind === 'appear') return 'appear';
  if (a === 'lost') return 'lost';
  return 'free';
}
const LEARN_KINDS = {
  choose: '受け方（ブロック／レシーブ）',
  appear: '登場させるキャラ',
  free: 'イベント・スキル・パス',
  lost: 'ロスト宣言',
  mull: '引き直し',
  serve: 'サーブ権',
  skill: 'スキルを使うか',
  order: 'スキルを処理する順番',
  pick: 'スキルの対象・コストの選択',
};
/* 手を見やすい言葉にする（一覧用） */
function moveText(m) {
  if (!m) return '—';
  const [a, arg] = m;
  const nm = u => itemByU(u)?.c.name || '?';
  if (a === 'choose') return arg === 'block' ? 'ブロック' : 'レシーブ';
  if (a === 'servechoice') return arg ? 'サーブ権を取る' : '相手に渡す';
  if (a === 'mull') return arg.length ? `${arg.length}枚引き直し` : '引き直しなし';
  if (a === 'appear') return '登場：' + arg.map(nm).join('・');
  if (a === 'noappear') return '登場なし';
  if (a === 'event' || a === 'hskill' || a === 'tskill')
    return (a === 'event' ? 'イベント：' : 'スキル：') + nm(arg);
  if (a === 'pass') return 'パス';
  if (a === 'lost') return 'ロスト';
  return a;
}

const learnPath = (g, i) => 'learn/' + docId(g + '_' + String(i).padStart(4, '0'));
/* いまの試合が、記録中の学習用の対戦か */
const learnOn = () => !!(G && G.learn && LEARN && LEARN.id === G.learn.id);

/* ---------- 記録する（act の最初に呼ばれる） ---------- */
function learnRec(a, arg) {
  if (!learnOn() || SIM || CPU_DRY) return;
  const w = G.wait;
  if (!w || G.p[w.who].cpu || G.busy || G.picking || G.over) return;
  let st;
  try {
    st = learnSer(G);
  } catch (e) {
    return;
  }
  const cpu = cpuWould(),
    me = [a, Array.isArray(arg) ? arg.slice() : arg],
    n = G.learn.n++;
  const r = {
    v: LEARN_VER,
    g: G.learn.id,
    i: n,
    at: Date.now(),
    kind: learnKind(w, a),
    wk: w.kind,
    area: w.area || null,
    ph: G.phase,
    set: G.setNo,
    who: w.who,
    me,
    cpu,
    ok: sameMove(me, cpu),
    meT: moveText(me),
    cpuT: moveText(cpu),
    uid: uidc,
    st,
  };
  LEARN.recs = LEARN.recs.filter(x => x.i < n);
  LEARN.recs.push({ i: n, kind: r.kind, ok: r.ok });
  learnPut(learnPath(r.g, n), r);
  learnSum();
}
/* ---------- 選択ダイアログの記録（スキルを使うか・どれを先に処理するか・対象やコストの選択） ---------- */
function learnPickKind(title) {
  if (/使いますか/.test(title)) return 'skill';
  if (/先に処理する/.test(title)) return 'order';
  return 'pick';
}
/* 選択肢を見やすい言葉に（カードなら名前） */
const pickLabel = x => (x.val && x.val.c ? x.val.c.name : x.label != null ? String(x.label) : x.name || '');
function learnPickStart(title, items, min, max, mode) {
  if (!learnOn() || SIM || CPU_DRY) return null;
  let st, cpu;
  try {
    st = learnSer(G);
    cpu = cpuPickVals(items, min, max, mode);
  } catch (e) {
    return null;
  }
  return {
    title,
    items,
    min,
    max,
    st,
    cpu: cpu.map(v => items.findIndex(x => x.val === v)).filter(n => n >= 0),
  };
}
function learnPickEnd(L, vals) {
  if (!learnOn()) return;
  const me = vals.map(v => L.items.findIndex(x => x.val === v)).filter(n => n >= 0),
    n = G.learn.n++,
    key = a => a.slice().sort().join();
  const r = {
    v: LEARN_VER,
    g: G.learn.id,
    i: n,
    at: Date.now(),
    kind: learnPickKind(L.title),
    wk: 'pick',
    title: L.title,
    opts: L.items.map(pickLabel),
    min: L.min,
    max: L.max,
    ph: G.phase,
    set: G.setNo,
    me,
    cpu: L.cpu,
    ok: key(me) === key(L.cpu),
    meT: me.map(k => pickLabel(L.items[k])).join('・') || '選択しない',
    cpuT: L.cpu.map(k => pickLabel(L.items[k])).join('・') || '選択しない',
    uid: uidc,
    st: L.st,
  };
  LEARN.recs = LEARN.recs.filter(x => x.i < n);
  LEARN.recs.push({ i: n, kind: r.kind, ok: r.ok });
  learnPut(learnPath(r.g, n), r);
  learnSum();
}
/* 一手戻した時：戻した先より後の記録を消す */
function learnUndo() {
  if (!learnOn()) return;
  const n = G.learn.n,
    gone = LEARN.recs.filter(x => x.i >= n);
  if (!gone.length) return;
  LEARN.recs = LEARN.recs.filter(x => x.i < n);
  for (const x of gone) learnPut(learnPath(LEARN.id, x.i), null);
  learnSum();
}
/* 試合のまとめ（一覧と一致率に使う） */
function learnSum() {
  if (!LEARN) return;
  const kinds = {};
  for (const x of LEARN.recs) {
    const k = (kinds[x.kind] = kinds[x.kind] || [0, 0]);
    k[1]++;
    if (x.ok) k[0]++;
  }
  const s = {
    v: LEARN_VER,
    id: LEARN.id,
    at: LEARN.at,
    me: LEARN.me,
    cpu: LEARN.cpu,
    mode: LEARN.mode || 'cpu',
    n: LEARN.recs.length,
    ok: LEARN.recs.filter(x => x.ok).length,
    kinds,
    result: learnOn() ? learnResult() : null,
    score: learnOn() ? `${G.p[0].taken}-${G.p[1].taken}` : '',
  };
  LEARN.sum = s;
  clearTimeout(LEARN.t);
  LEARN.t = setTimeout(() => learnPut('learnGames/' + docId(s.id), s), 600);
}
const learnResult = () => (G.over ? (G.over.winner === 0 ? 'win' : 'lose') : null);
/* 決着がついたら結果を書く（画面を描くたびに呼ばれる。軽い） */
function learnTick() {
  if (!learnOn()) return;
  if (LEARN.sum && LEARN.sum.result === learnResult()) return;
  learnSum();
}

/* ---------- マスタへの書き込み（つながらない時は端末にためて、あとで送る） ---------- */
let learnBusy = false;
function learnPut(path, data) {
  /* 同じ場所への古い書き込みは捨てる */
  const k = learnQ.findIndex(x => x.path === path);
  if (k >= 0) learnQ.splice(k, 1);
  learnQ.push({ path, data });
  learnSave();
  learnFlush();
}
function learnSave() {
  try {
    store.set('vbsim.learnQ', learnQ.slice(-400));
  } catch (e) {}
}
async function learnFlush() {
  if (learnBusy || !LDB) return;
  learnBusy = true;
  try {
    while (learnQ.length) {
      const x = learnQ[0];
      try {
        if (x.data) await LDB.doc(x.path).set(x.data);
        else await LDB.doc(x.path).delete();
      } catch (e) {
        break;
      }
      learnQ.shift();
      learnSave();
    }
  } finally {
    learnBusy = false;
  }
  if (adminTab === 'learn') learnStatus();
}
setInterval(() => learnQ.length && learnFlush(), 15000);

/* ---------- 学習用の対戦を始める ---------- */
function learnBegin() {
  const id = 'L' + Date.now().toString(36);
  G.learn = { id, n: 0 };
  LEARN = { id, at: Date.now(), me: G.p[0].deckName, cpu: G.p[1].deckName, mode: G.mode, recs: [], sum: null };
  if (G.from) G.from.learn = true;
  learnSum();
}

/* ---------- 管理者用「学習」タブ ---------- */
function renderLearn() {
  $('#alearn').innerHTML = `<div class="box">
<h3 class="mb6">管理者のプレイを学習</h3>
<p class="mute fs14">対戦準備で「自分 vs CPU」「自分 vs 自分」「2人で対戦」のどれかを選び、「この対戦を学習に使う」にチェックを入れて対戦すると、人が選んだ手（自分 vs 自分・2人対戦は両方のプレイヤーの手）（受け方・出すキャラ・イベントやスキル・パス・ロスト・スキルを使うかや順番など）と、その時の盤面を記録します。記録がたまったら、Claudeに「学習して」と伝えてください。</p>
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
  if (!LDB) return toast('記録の置き場を開けないため書き出せません');
  toast('記録を読み込んでいます…');
  let docs, games;
  try {
    docs = (await LDB.collection('learn').get()).docs.map(d => d.data());
    games = (await LDB.collection('learnGames').get()).docs.map(d => d.data());
  } catch (e) {
    return toast('記録を読み込めませんでした');
  }
  if (!docs.length) return toast('書き出す記録がありません');
  const txt = JSON.stringify({ v: LEARN_VER, at: Date.now(), games, recs: docs });
  saveFile('learn.txt', new Blob([txt], { type: 'text/plain' }));
  toast(`${docs.length}手（${Math.round(txt.length / 1024)}KB）を保存しました`);
}
/* 学習に使い終わった記録（1手ごとの盤面）を消す。試合ごとの累計（learnGames）は残す */
function learnPurge() {
  if (!LDB) return toast('記録の置き場を開けないため消せません');
  confirmDlg(
    '学習に使った記録（1手ごとの盤面）を消します。試合ごとの累計は残ります。よろしいですか？',
    async () => {
      toast('記録を消しています…');
      try {
        const s = await LDB.collection('learn').get();
        for (let k = 0; k < s.docs.length; k += 20) {
          await Promise.all(s.docs.slice(k, k + 20).map(d => LDB.doc('learn/' + d.id).delete()));
          toast(`記録を消しています… ${Math.min(k + 20, s.docs.length)}/${s.docs.length}`);
        }
        toast(`${s.docs.length}手の記録を消しました（累計は残っています）`);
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
  if (!LDB) {
    el.innerHTML = `<p class="mute">記録の置き場を開けないため、記録の一覧を表示できません。${learnQ.length ? `端末に${learnQ.length}件の記録が送信待ちです（つながったら自動で送ります）。` : ''}</p>`;
    return;
  }
  let games = [];
  try {
    const s = await LDB.collection('learnGames').get();
    games = s.docs.map(d => d.data()).filter(g => g && g.n > 0);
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
              `<div class="lrow"><span>${ymd(g.at)}</span><span class="f1">${esc(g.me || '')} <span class="mute">vs</span> ${esc(g.cpu || '')}${g.mode && g.mode !== 'cpu' ? ` <span class="mute">（${g.mode === 'hot' ? '自分vs自分' : '2人対戦'}）</span>` : ''}</span><span>${g.n}手・${pct(g.ok, g.n)}</span><span class="${g.result === 'win' ? 'ok' : g.result === 'lose' ? 'bad' : 'mute'}">${g.result === 'win' ? '勝ち' : g.result === 'lose' ? '負け' : '途中'}${g.score ? ' ' + esc(g.score) : ''}</span></div>`,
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
