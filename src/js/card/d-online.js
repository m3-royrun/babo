/* デッキを組むカードゲームの共通部分 — d-online.js：オンライン対戦のうち、デッキを使う部分（c-online.js の ONG の一部） */
/* 届いた盤面・選ぶ場面のカードを、形を確かめてから使う（各ゲームの online.js の onDecode・reqDec） */
const onCard = a => { if (!Array.isArray(a) || !card(a[1])) throw 0; return { u: onInt(a[0], 1, 9999), id: a[1] }; };
const onCardS = a => { const o = onCard(a); if (a[2]) o.sil = onInt(+a[2], 0, 999); return o; }; // sil … 効果が消えている
const onDb = () => new Proxy({}, { get: (_, id) => (id === '?' ? HID : card(id) || HID) });
const reqOk = r => !!r && r.p === 1 && Array.isArray(r.opts) && r.opts.length > 0 && r.opts.length <= 400;
/* 選ぶ場面のカード。L … 盤面にあるカード（同じものがあればそれを使う）／more … ほかの項目 */
const reqCard = (L, more) => { const all = new Map(L.map(c => [c.u, c])); return a => { if (!Array.isArray(a) || !card(a[1]) || !Number.isInteger(a[0])) return undefined; if (!all.has(a[0])) all.set(a[0], { u: a[0], id: a[1], ...more?.(a) }); return all.get(a[0]); }; };
const ONG_DECK = {
  mine(err) {
    const d = pickDeck($('#sd0').value); if (!d) return void err('50枚そろったデッキを選んでください');
    const k = deckCheck(d); if (k.errs.length) return void err('構築条件を満たしていません：' + k.errs.join('、')); return { deck: structuredClone(d) }; // 押した時のデッキの写し（待っている間に編集・同期されても変わらない）
  },
  hello: S => ({ dn: S.deck.name.slice(0, 40), cards: S.deck.cards }),
  accept(m, S) {
    const cs = {}; let ok = !!m.cards && typeof m.cards === 'object'; for (const [id, k] of Object.entries(ok ? m.cards : {}).slice(0, 60)) if (card(id) && Number.isInteger(k) && k > 0 && k <= 4) cs[id] = k; else ok = false;
    const d = { id: '', name: onStr(m.dn, 40), cards: cs }; return !ok || deckCheck(d).errs.length ? '構築条件を満たしていないデッキです' : names => startGame(makeCfg('online', S.deck, d, names, ''));
  },
  auto: r => r.opts[Cpu.pick(M.G, r, 1)], pure: i => i, read: (r, i) => (Number.isInteger(i) && r.opts[i] ? i : null),
  clear() { M.sel = null; }, say: t => M.G.say(t),
};
const ON_WHAT = 'デッキ', onLock = S => deckLock(S); // shared/16b-deck-lock.js
