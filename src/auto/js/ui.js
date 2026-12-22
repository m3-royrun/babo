/* おとるーむ — ui.js：カードの見せ方と、共用ファイルの同じ名前の関数の置きかえ（共用ファイルより後に読み込む） */
const effRow = (h, cost, tx, fx) => `<div class="ef"><b>${h}</b>${cost ? `<span class="tag">エネルギー ${cost}</span>` : ''}<p>${esc(tx || descFx(fx) || '効果を確認中です').replace(/\n/g, '<br>')}</p></div>`;
function cardInfo(c) {
  const e = c.e, im = [c.id, c.id + '@2'].filter(k => IMG[k]), m = e.t === 'M';
  const rows = m
    ? effRow('覚醒前／起動', 0, e.x1, e.f1) + (e.p1 ? `<div class="ef"><b>永続</b><p>${esc(PASS[e.p1])}</p></div>` : '') + `<div class="ef aw"><b>覚醒条件</b><p>${esc(e.ax || descAw(e.aw) || '確認中です')}</p></div>` + effRow(`覚醒後${e.n2 ? `「${esc(e.n2)}」` : ''}／起動`, 0, e.x2, e.f2) + (e.p2 ? `<div class="ef"><b>永続</b><p>${esc(PASS[e.p2])}</p></div>` : '')
    : e.t === 'X' ? effRow('いつでも', 0, e.x1, '') : effRow('起動', e.c1, e.x1, e.f1) + (e.f2 !== undefined ? effRow(`✦ 強化（${ATN[e.at]}舞台のとき）`, e.c2, e.x2, e.f2) : '');
  return `<div class="ci aci">${im.length ? `<div class="aimgs">${im.map(k => `<div class="cimg" style="${imgCss(k)}"></div>`).join('')}</div>` : ''}<div class="t"><b>${esc(c.name)}</b></div>
<div><span class="tag">${TYN[e.t]}</span>${e.t === 'A' ? `<span class="tag at-${e.at}">${ATN[e.at]}属性</span><span class="tag">数字 ${e.no}</span>` : ''}${m ? `<span class="tag">速度 ${e.sp}</span><span class="tag">難易度 ${'✦'.repeat(Math.min(5, e.lv || 1))}</span>` : ''}${e.q ? `<span class="tag">山札に${e.q}枚</span>` : ''}</div>${rows}${e.ok ? '' : '<p class="chk">この効果は、実物のカードとの見くらべがまだです（数字などがちがう場合があります）</p>'}</div>`;
}
/* カード1枚。c = { u, id, … }（盤面）または { id } だけ。画像があれば絵の上に数字だけ重ねる */
function cardH(db, c, o = {}) {
  const d = db[c.id], tag = o.tag || 'button', at = c.ma || d.at, no = c.mn || d.no, mod = c.ma || c.mn, ik = o.aw ? c.id + '@2' : c.id, im = IMG[ik], k = d.t === 'A' ? at : d.t;
  const big = d.t === 'A' ? no : d.t === 'X' ? 'X' : d.t === 'G' ? '原' : '機';
  return `<${tag} class="cd k${k}${im ? ' im' : ''}${mod ? ' mod' : ''} ${o.cls || ''}" ${o.attr || ''}${o.tag ? '' : ' type="button"'} aria-label="${esc(d.n)}${d.t === 'A' ? ` ${ATN[at]}${no}` : ''}${c.rest ? ' レスト' : ''}">${im ? `<img src="${im}" alt="">` : ''}<span class="no">${big}</span>${d.t === 'A' ? `<span class="at">${ATN[at]}</span>` : ''}<span class="md">${d.t === 'A' ? ATN[at] : d.t === 'X' ? '創生' : d.t === 'G' ? '原初' : ''}</span>${o.fx ? `<span class="fx">${o.fx}</span>` : ''}<span class="nm">${esc(d.t === 'A' || d.t === 'X' ? d.n : d.t === 'G' ? '原初' : d.n.split('・')[0])}</span></${tag}>`;
}
/* 上の「保存」ボタン：対戦記録は自動でアカウントに保存されるので、状態を見る・いま保存する */
function renderWho() {
  const el = $('#who'); if (!el || !ME) return;
  el.innerHTML = `${CFG.env !== 'prod' ? '<span class="envtag">開発用</span>' : ''}<button type="button" id="rnopen" class="who-name" title="表示名を変える">${esc(ME.display_name || ME.login_id)}</button>${ADMIN ? '' : `<button type="button" id="bkopen" class="${SY.ok ? '' : 'warn'}">保存</button>`}<button type="button" id="logout">ログアウト</button>`;
  $('#logout').onclick = () => confirmDlg('ログアウトしますか？（対戦記録はアカウントに残ります）', async () => { await SB.signOut(); store.set(PROF_KEY, null); location.reload(); });
}
function backupDlg() {
  openDlg(`<h3>保存</h3><p class="m0">対戦記録は、変えるたびにアカウントへ自動で保存されます。同じIDでログインすれば、PCでもスマホでも同じ内容です。</p><p class="mute m0" id="syst">${esc(SY.st)}</p><p class="mute m0">対戦記録${RECS.length}件</p><div class="row"><button type="button" class="pri" id="synow">いま保存する</button><button value="x">閉じる</button></div>`);
  $('#synow').onclick = sync;
}
function backupOffer() {}
/* 記録の登録・編集と削除（06-records.js の空の関数を置きかえる） */
function recPut(r) { RECAT[r.id] = Date.now(); store.set('recAt', RECAT); saveSoon(); }
function recDel(id) { DEAD[id] = Date.now(); store.set('dead', DEAD); saveSoon(); }
/* 相手の機士の入力候補に、4人の機士をいつも出す */
{ const f = renderRecs; renderRecs = () => { f(); const l = $('#roppl'), had = new Set([...l.children].map(o => o.value)); for (const d of DECKS) if (!had.has(d.name)) { const o = document.createElement('option'); o.value = d.name; l.appendChild(o); } }; }
