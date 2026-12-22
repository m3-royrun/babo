/* デッキを組むカードゲームの共通部分 — d-online.js：オンライン対戦のうち、デッキを使う部分（c-online.js の ONG の一部） */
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
