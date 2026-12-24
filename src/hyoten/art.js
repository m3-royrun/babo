/* 氷点 — art.js：絵（全部コードで描く。敵は、氷を切り出したような多面体。左半分だけ書いて、右は折り返す） */
const Art = (() => {
  /* 色の段（0 暗い 〜 5 明るい） */
  const RAMP = { ice: ['#0c2038', '#17385a', '#2a5a84', '#4a86b2', '#86b9d8', '#d3ecf8'], stone: ['#0d1c2e', '#1c3247', '#345068', '#577890', '#8ba9bb', '#cfe0e8'], king: ['#0a1628', '#12304f', '#1f5078', '#4583ab', '#93c4de', '#eefaff'] };
  /* [段, 点…]（x は左半分の 0〜100、まん中が100） */
  const FOE = {
    wolf: { r: 'ice', eye: '62,90 80,99 75,104 64,98', p: [
      [1, '40,14 28,82 62,62'], [0, '43,32 38,72 57,61'], [2, '40,14 62,62 76,50'], [3, '62,62 76,50 100,44 100,94'], [4, '62,62 100,94 84,99 50,84'],
      [2, '28,82 62,62 50,84 40,106 12,112'], [1, '12,112 40,106 52,129 28,142'], [0, '28,142 52,129 68,154 54,166'], [3, '50,84 84,99 78,127 52,129 40,106'],
      [5, '84,99 100,94 100,140 89,136'], [4, '84,99 89,136 78,127'], [2, '78,127 89,136 90,156 68,154 52,129'], [0, '89,136 100,140 100,153 92,149'], [1, '92,149 100,153 100,172 80,166 68,154 90,156'] ] },
    monkey: { r: 'ice', eye: '66,92 84,95 82,103 68,101', p: [
      [2, '100,22 70,26 44,48 72,58 100,50'], [1, '44,48 30,80 52,86 72,58'], [0, '30,80 22,112 42,120 52,86'], [1, '22,112 32,146 56,150 42,120'], [0, '32,146 56,176 78,166 56,150'],
      [2, '56,176 100,190 100,168 78,166'], [4, '100,50 72,58 60,82 86,86 100,78'], [3, '72,58 52,86 60,82'], [5, '100,78 86,86 88,112 100,116'], [4, '60,82 86,86 88,112 62,110'], [3, '52,86 60,82 62,110 42,120'],
      [4, '62,110 88,112 100,116 100,136 74,136'], [3, '42,120 62,110 74,136 56,150'], [0, '74,136 100,136 100,144 82,144'], [2, '74,136 82,144 100,144 100,168 78,166 56,150'], [1, '91,110 100,112 100,117 93,116'], [3, '30,80 14,76 12,96 24,102'] ] },
    owl: { r: 'ice', eye: '58,66 74,58 88,68 84,84 66,86', p: [
      [2, '46,18 44,52 74,40'], [3, '100,34 74,40 44,52 58,66 74,58 100,72'], [1, '44,52 34,84 58,100 58,66'], [4, '58,66 58,100 80,102 84,84 66,86'], [5, '74,58 100,72 88,68'], [0, '88,72 100,72 100,104 90,90'],
      [3, '58,100 80,102 90,90 100,104 100,120 70,118'], [2, '34,84 14,120 40,136 58,100'], [1, '14,120 10,166 34,158 40,136'], [0, '34,158 40,136 54,170 44,184'], [4, '58,100 70,118 62,136 40,136'], [3, '70,118 100,120 100,138 62,136'], [2, '62,136 100,138 100,156 58,154'], [3, '40,136 62,136 58,154 54,170'], [1, '58,154 100,156 100,178 62,174 54,170'], [0, '70,176 86,177 82,190 72,190'] ] },
    bear: { r: 'stone', eye: '70,82 82,86 78,91 70,88', p: [
      [2, '44,28 32,42 40,60 58,48 60,32'], [0, '46,36 42,46 50,48 54,38'], [4, '60,32 100,24 100,58 72,60 58,48'], [3, '58,48 40,60 44,86 66,78 72,60'], [5, '72,60 100,58 100,92 84,94 66,78'], [2, '40,60 24,96 44,86'], [3, '44,86 66,78 84,94 80,118 52,112'],
      [4, '84,94 100,92 100,104 88,106'], [0, '88,106 100,104 100,118 92,116'], [5, '80,118 84,94 88,106 92,116 100,118 100,134 82,132'], [2, '52,112 80,118 82,132 66,136'], [1, '66,136 82,132 100,134 100,146 78,146'],
      [1, '24,96 44,86 52,112 34,132 8,130'], [2, '8,130 34,132 52,112 66,136 60,176 0,186'], [3, '66,136 78,146 100,146 100,190 60,190 60,176'], [1, '0,186 60,176 60,190 0,192'] ] },
    giant: { r: 'stone', eye: '74,64 92,68 90,74 76,72', p: [
      [3, '74,20 100,12 100,44 80,46'], [2, '74,20 60,44 66,66 80,46'], [5, '80,46 100,44 100,62 72,58'], [1, '72,58 100,62 100,82 74,80 66,66'], [3, '66,66 74,80 78,98 64,86'], [4, '74,80 100,82 100,104 78,98'], [0, '84,90 100,92 100,96 86,95'],
      [4, '60,44 34,40 14,62 40,78 66,66'], [5, '34,40 28,18 46,30 60,44'], [3, '14,62 2,96 30,108 40,78'], [2, '2,96 6,140 26,142 30,108'], [1, '6,140 0,176 24,184 32,160 26,142'], [2, '40,78 66,66 64,86 78,98 74,124 30,108'], [3, '78,98 100,104 100,136 74,124'], [1, '30,108 74,124 62,152 26,142'], [2, '74,124 100,136 100,166 62,152'], [0, '26,142 62,152 58,188 32,160'], [1, '62,152 100,166 100,190 58,188'] ] },
    nushi: { r: 'king', w: 1, eye: '74,112 90,120 86,125 75,119', p: [
      [4, '84,82 70,60 48,48 66,66 76,84'], [3, '48,48 22,46 6,24 14,52 40,58 66,66'], [4, '22,46 24,16 34,48'], [3, '48,48 44,18 56,52'], [4, '70,60 66,26 78,66'], [5, '6,24 0,8 14,38'], [2, '40,58 20,70 48,62'],
      [2, '84,82 100,76 100,106 82,100'], [3, '76,84 84,82 82,100 72,108 66,98'], [1, '66,98 40,86 34,96 52,110 72,108'], [0, '60,99 44,92 54,104'], [5, '82,100 100,106 100,162 90,150 90,122'], [3, '72,108 82,100 90,122 90,150 78,132'], [2, '90,150 100,162 100,176 86,166 78,132'], [0, '88,158 100,164 100,172 92,168'],
      [1, '72,108 78,132 86,166 66,154 58,126'], [2, '58,126 66,154 86,166 100,176 100,196 52,196 40,150'], [1, '58,126 40,150 52,196 22,196 30,150'] ] },
  };
  const flip = s => s.split(' ').map(p => { const [x, y] = p.split(','); return 200 - x + ',' + y; }).join(' ');
  function foe(k) {
    const f = FOE[k], R = RAMP[f.r], sh = c => c; let h = '';
    for (const [t, pts] of f.p) { const a = R[t], b = R[Math.max(0, t - 1)]; h += `<polygon points="${pts}" fill="${sh(a)}" stroke="${a}"/><polygon points="${flip(pts)}" fill="${t > 0 ? b : a}" stroke="${t > 0 ? b : a}"/>`; } // 光は左上から
    return `<svg class="foeart" viewBox="${f.w ? '-4 0 208 200' : '0 6 200 190'}" aria-hidden="true"><g stroke-width=".7" stroke-linejoin="round">${h}</g><g class="eyes"><polygon points="${f.eye}"/><polygon points="${flip(f.eye)}"/></g></svg>`;
  }
  /* カードの絵（150×92）。B 背景の色 ／ それぞれ、ひと目でわかる形だけ */
  const BG = { i: ['#0e3558', '#4b9ccb'], s: ['#243a5e', '#a9bfdc'], w: ['#123c44', '#6fb8b0'], f: ['#401a12', '#ea7a2c'], z: ['#1c2430', '#46566a'] };
  const I = '#d9f1fb', M = '#8cc8e6', D = '#2b6d9c', O = '#ffb45a', Y = '#ffe3a6', A = '#d9501c';
  const flake = (x, y, r, o = 1) => `<g transform="translate(${x} ${y})" stroke="#fff" stroke-width="${r > 8 ? 2 : 1.3}" stroke-linecap="round" opacity="${o}">${[0, 60, 120].map(a => `<path d="M0 ${-r}V${r}M${-r * 0.3} ${-r * 0.75}L0 ${-r * 0.45}L${r * 0.3} ${-r * 0.75}M${-r * 0.3} ${r * 0.75}L0 ${r * 0.45}L${r * 0.3} ${r * 0.75}" fill="none" transform="rotate(${a})"/>`).join('')}</g>`;
  const spike = (x, y, w, h, a = 0) => `<g transform="translate(${x} ${y}) rotate(${a})"><path d="M${-w} 0L0 ${h}L0 0z" fill="${I}"/><path d="M${w} 0L0 ${h}L0 0z" fill="${M}"/></g>`;
  const wind = (y, x, l, o = 1) => `<path d="M${x} ${y}h${l}c14 0 14-16 2-16-7 0-9 7-4 10" fill="none" stroke="#eafff9" stroke-width="3" stroke-linecap="round" opacity="${o}"/>`;
  const flame = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0-40C5-26 20-19 18-2 17 9 9 14 0 14S-18 9-18-3C-18-13-9-16-8-26-4-23-1-29 0-40z" fill="${A}"/><path d="M1-24C4-15 12-11 11 0 10 8 6 12 0 12S-11 8-11 1C-11-6-5-8-4-14-1-12 1-17 1-24z" fill="${O}"/><path d="M0-9C3-4 6-2 5 4 4 9 2 11 0 11S-5 9-5 4 0-3 0-9z" fill="${Y}"/></g>`;
  const mound = (y, c = '#eef6fd') => `<path d="M0 ${y}C30 ${y - 14} 52 ${y + 2} 78 ${y - 8}S126 ${y - 14} 150 ${y - 4}V92H0z" fill="${c}"/>`;
  const wall = (x, y, w, h) => `<path d="M${x} ${y}l${w * 0.3}-9h${w * 0.7}v${h + 9}h${-w}z" fill="${M}"/><path d="M${x} ${y}h${w * 0.72}v${h}h${-w * 0.72}z" fill="${I}"/><path d="M${x + w * 0.16} ${y + 6}l${w * 0.3} ${h * 0.45}" stroke="#fff" stroke-width="2.500"/>`;
  const PIC = {
    tsurara: () => `<path d="M0 0H150V14L0 10z" fill="${I}"/>` + spike(38, 10, 9, 40) + spike(75, 12, 13, 66) + spike(112, 12, 8, 34) + spike(56, 11, 5, 22) + spike(95, 12, 6, 26),
    kabe: () => wall(30, 32, 34, 60) + wall(60, 20, 34, 72) + wall(92, 36, 32, 56),
    kooru: () => `<circle cx="75" cy="46" r="30" fill="${M}" opacity=".35"/>` + flake(75, 46, 30),
    yari: () => `<g transform="rotate(-32 75 46)"><path d="M8 43h88v6H8z" fill="${D}"/><path d="M92 30L146 46H86z" fill="${I}"/><path d="M92 62L146 46H86z" fill="${M}"/></g>`,
    atsui: () => `<path d="M24 26l18-12h84v56l-18 14H24z" fill="${M}"/><path d="M24 26h84v58H24z" fill="${I}"/><path d="M108 26l18-12v56l-18 14z" fill="${D}"/><path d="M36 38l22 30M66 34l10 16" stroke="#fff" stroke-width="3"/>`,
    yaiba: () => `<path d="M26 78C40 40 74 18 128 12 104 34 78 62 26 78z" fill="${I}"/><path d="M44 86C66 60 96 44 136 40 116 56 90 78 44 86z" fill="${M}"/>`,
    iki: () => [[40, 54, 20], [66, 44, 24], [98, 50, 22], [120, 40, 13], [84, 64, 16]].map(([x, y, r], i) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity="${0.35 + i * 0.09}"/>`).join('') + flake(106, 26, 9) + flake(44, 28, 7),
    hibi: () => `<path d="M0 0H150V92H0z" fill="${M}"/><path d="M0 0H150V92H0z" fill="${I}" opacity=".5"/><path d="M72 46L30 0M72 46L0 58M72 46L58 92M72 46L118 92M72 46L150 40M72 46L104 0M46 18L14 24M34 52L22 92M96 70L150 78M88 24L132 20M62 72L30 78" stroke="${D}" stroke-width="2.500" fill="none"/><circle cx="72" cy="46" r="5" fill="#0c2a45"/>`,
    usu: () => `<ellipse cx="75" cy="56" rx="58" ry="20" fill="${D}"/><ellipse cx="75" cy="52" rx="58" ry="20" fill="${I}" opacity=".9"/><path d="M38 48l26 8M80 44l34 6" stroke="#fff" stroke-width="3"/>`,
    kooriduke: () => `<path d="M46 14L92 8L116 30V72L88 86H50L32 64V32z" fill="${M}" opacity=".75"/><path d="M75 28c10 0 14 8 12 16l8 26H55l8-26c-2-8 2-16 12-16z" fill="#0c2a45"/><path d="M46 14L62 34L32 32M62 34L58 86M92 8L84 26" stroke="#fff" stroke-width="2" fill="none"/>`,
    yukidama: () => mound(80) + `<circle cx="82" cy="42" r="25" fill="#c5d6ea"/><circle cx="78" cy="38" r="22" fill="#fff"/><path d="M14 56h26M20 42h18M10 30h30" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".7"/>`,
    shinshin: () => mound(72) + [[24, 18, 6], [58, 34, 8], [92, 14, 6], [122, 36, 9], [40, 52, 5], [84, 52, 6]].map(a => flake(...a)).join(''),
    nadare: () => `<path d="M0 0L62 16L150 92H0z" fill="#6f86a8"/><path d="M34 8C70 20 92 44 146 78 120 96 60 92 40 70 20 52 18 22 34 8z" fill="#fff"/><g fill="#e3edf8"><circle cx="96" cy="50" r="12"/><circle cx="120" cy="66" r="14"/><circle cx="74" cy="66" r="11"/><circle cx="124" cy="42" r="5"/><circle cx="106" cy="30" r="4"/></g>`,
    yukikaki: () => mound(70) + `<g transform="rotate(28 75 46)"><path d="M72 0h7v50h-7z" fill="#8a5a36"/><path d="M56 48h40v30c0 6-40 6-40 0z" fill="#d9501c"/></g>`,
    fubuki: () => [14, 34, 54, 74].map((y, i) => `<path d="M${-10 + i * 8} ${y + 10}L${120 + i * 8} ${y - 10}" stroke="#fff" stroke-width="${i % 2 ? 2 : 4}" opacity=".55" stroke-linecap="round"/>`).join('') + flake(44, 32, 11) + flake(100, 48, 15) + flake(66, 68, 8) + flake(122, 20, 8),
    kamakura: () => mound(76, '#c9d9ec') + `<path d="M28 80C28 34 52 18 77 18s49 16 49 62z" fill="#fff"/><path d="M60 80C60 58 66 50 77 50s17 8 17 30z" fill="#20304c"/><circle cx="77" cy="72" r="7" fill="${O}"/><path d="M36 58h22M42 40h20M94 40h18M98 58h22" stroke="#c9d9ec" stroke-width="2"/>`,
    neyuki: () => `<path d="M66 0C70 30 58 50 40 92h70C94 54 88 30 90 0z" fill="#4a3a34"/><path d="M0 78C20 56 48 70 60 60S96 66 108 58s30 4 42 14v20H0z" fill="#fff"/><path d="M62 20c8-8 18-6 28 0" stroke="#fff" stroke-width="7" stroke-linecap="round" fill="none"/>`,
    oikaze: () => wind(34, 20, 74) + wind(54, 34, 78) + wind(74, 14, 60, 0.7),
    kakeru: () => `<circle cx="92" cy="17" r="9" fill="#fff"/><path d="M80 34l22 6 14-6M80 34L62 56l18 10-8 22M66 52L44 60M80 34l-20-2-10 10" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>` + wind(30, 4, 30, 0.6) + wind(78, 2, 26, 0.6),
    tsumuji: () => [[20, 46], [36, 36], [50, 27], [63, 18], [75, 10]].map(([y, r], i) => `<ellipse cx="${75 + (i % 2 ? 5 : -4)}" cy="${y}" rx="${r}" ry="${r * 0.2}" fill="none" stroke="#eafff9" stroke-width="4" opacity="${1 - i * 0.1}"/>`).join(''),
    kawasu: () => `<g opacity=".3" transform="translate(-26 4)"><circle cx="70" cy="22" r="9" fill="#fff"/><path d="M58 84L64 38h14l8 46z" fill="#fff"/></g><g transform="rotate(14 96 60)"><circle cx="92" cy="20" r="10" fill="#fff"/><path d="M80 92L84 36h18l8 56z" fill="#fff"/></g>` + wind(52, 8, 44, 0.8),
    mukai: () => `<g transform="translate(150 0) scale(-1 1)">${wind(28, 8, 80)}${wind(50, 22, 86)}${wind(72, 8, 70)}</g>`,
    shinkokyu: () => `<circle cx="75" cy="46" r="34" fill="#fff" opacity=".14"/><circle cx="75" cy="46" r="24" fill="#fff" opacity=".25"/><circle cx="75" cy="46" r="13" fill="#fff"/>` + wind(84, 28, 60, 0.6),
    tsuranaru: () => [0, 1, 2, 3].map(i => `<path d="M${16 + i * 26} 78C${28 + i * 26} 54 ${30 + i * 26} 36 ${22 + i * 26} 14c${18} 14 ${24} 40 -6 64z" fill="#eafff9" opacity="${0.4 + i * 0.2}"/>`).join(''),
    taimatsu: () => `<path d="M70 50h12l-3 42h-6z" fill="#7a4c2c"/><path d="M66 44h20v10H66z" fill="#4c2d1a"/>` + flame(76, 40, 0.95),
    takibi: () => `<g stroke="#6d4327" stroke-width="9" stroke-linecap="round"><path d="M42 82L108 70M42 70L108 82"/></g>` + flame(75, 58, 1.2),
    atatameru: () => `<circle cx="75" cy="42" r="30" fill="${O}" opacity=".35"/>` + flame(75, 44, 0.6) + `<path d="M30 58c14 0 20 16 45 16s31-16 45-16v14c-14 0-22 16-45 16S44 72 30 72z" fill="${Y}"/>`,
    hibashira: () => `<path d="M52 92C60 60 48 40 66 0h20c14 34 2 62 14 92z" fill="${A}"/><path d="M60 92C68 64 60 44 72 14c18 22 8 50 20 78z" fill="${O}"/><path d="M68 92c4-20 2-34 8-48 8 14 4 30 10 48z" fill="${Y}"/><circle cx="36" cy="40" r="3" fill="${O}"/><circle cx="116" cy="28" r="4" fill="${O}"/><circle cx="122" cy="62" r="2.500" fill="${Y}"/>`,
    joki: () => `<path d="M0 78h150v14H0z" fill="${A}"/>` + [[34, 60, 16], [60, 44, 20], [92, 50, 22], [118, 34, 15], [78, 22, 14]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" opacity=".6"/>`).join(''),
    moesakaru: () => flame(32, 70, 1.4) + flame(118, 70, 1.4) + flame(75, 72, 1.9),
    kajikami: () => `<path d="M50 84V46c0-6 8-6 8 0V26c0-6 9-6 9 0v-6c0-6 9-6 9 0v6c0-6 9-6 9 0v14c0-6 8-6 8 0v26c0 12-8 18-20 18z" fill="#8aa0b8"/>` + flake(112, 28, 10, 0.7) + flake(30, 34, 8, 0.7),
  };
  const fix = s => s.replace(/(\d\.\d)00/g, '$1');
  let gid = 0;
  const pic = (id, t) => { const g = 'g' + ++gid, [a, b] = BG[t]; return fix(`<svg viewBox="0 0 150 92" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><path d="M0 0H150V92H0z" fill="url(#${g})"/>${PIC[id]()}</svg>`); };
  /* 小さい印（線の絵） */
  const IC = {
    atk: '<path d="M19 3h2v2L10 16l-2-2zM5 13l6 6M8 16l-4 4" />', blk: '<path d="M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z"/>', str: '<path d="M12 20V6M6 11l6-7 6 7M7 21h10"/>', cold: '<path d="M12 2v20M3.500 7l17 10M20.500 7l-17 10M9 4l3 3 3-3M9 20l3-3 3 3"/>', junk: '<path d="M7 21V11a2 2 0 0 1 3 0V5a2 2 0 0 1 3 0v0a2 2 0 0 1 3 0v4a2 2 0 0 1 3 0v6c0 4-3 6-6 6z"/>',
    snow: '<path d="M3 18c3-6 6-4 9-8 3 4 6 2 9 8z"/>', weak: '<path d="M12 4v14M6 13l6 7 6-7"/>', fight: '<path d="M4 4l14 14M20 4L6 18M15 20l5-5M9 20l-5-5"/>', elite: '<path d="M12 3l3 6 6 1-4 5 1 6-6-3-6 3 1-6-4-5 6-1z"/>', rest: '<path d="M12 3c1 5 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 3-6 1 1 2 1 3-5zM5 22h14"/>', event: '<path d="M8 8a4 4 0 1 1 6 4c-2 1-2 2-2 4M12 20v.5"/>', relic: '<path d="M7 8V6a5 5 0 0 1 10 0v2M5 8h14v12H5zM5 13h14M10 13v3h4v-3"/>', boss: '<path d="M8 13L3 9V3M8 13L8 5M16 13l5-4V3M16 13V5M8 13h8l-2 8h-4z"/>',
    deck: '<path d="M8 4h11v14H8zM5 7v14h11"/>', menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    coat: '<path d="M9 3l-6 5 2 4 2-1v10h10V11l2 1 2-4-6-5-3 3z"/>', thermo: '<path d="M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0zM12 9v8"/>', pick: '<path d="M3 9c6-6 12-6 18 0-6-3-12-3-18 0zM12 6v16"/>', yutanpo: '<path d="M9 3h6v3H9zM6 10c0-3 12-3 12 0v9c0 3-12 3-12 0zM9 11v7M15 11v7"/>', goggle: '<path d="M3 9h18v7c-3 2-6 1-7-2h-4c-1 3-4 4-7 2z"/>', hiuchi: '<path d="M4 18l5-9 6 3 5 8zM15 3l-2 5M20 6l-5 3M11 2v4"/>', kessho: '<path d="M12 2v20M3.500 7l17 10M20.500 7l-17 10"/><circle cx="12" cy="12" r="4"/>', muffler: '<path d="M4 7c5 4 11 4 16 0v4c-5 4-11 4-16 0zM14 13l3 8-4 1-3-8"/>',
  };
  const ic = k => fix(`<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k] || ''}</svg>`);
  /* 山の景色（h 0〜1：高く登るほど、手前の木がなくなり、空が近くなる） */
  const range = (y, a, seed, n) => { let s = seed, L = []; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i <= n; i++) L.push([(400 / n) * i, y - (i % 2 ? a * (0.55 + r() * 0.45) : a * r() * 0.25)]); return L; };
  function ridge(y, a, seed, n, c, snow) {
    const L = range(y, a, seed, n); let h = `<path d="M0 800V${L[0][1].toFixed(0)}${L.map(p => 'L' + p.map(v => v.toFixed(0)).join(' ')).join('')}V800z" fill="${c}"/>`;
    if (snow) L.forEach(([x, py], i) => { if (i % 2 && i < n) { const [x0, y0] = L[i - 1], [x1, y1] = L[i + 1], t = 0.42; const lx = x + (x0 - x) * t, ly = py + (y0 - py) * t, rx = x + (x1 - x) * t, ry = py + (y1 - py) * t; h += `<path d="M${x.toFixed(0)} ${py.toFixed(0)}L${lx.toFixed(0)} ${ly.toFixed(0)}L${(x - 6).toFixed(0)} ${(ly - 8).toFixed(0)}L${(x + 3).toFixed(0)} ${(ly + 6).toFixed(0)}L${rx.toFixed(0)} ${ry.toFixed(0)}z" fill="${snow}"/>`; } });
    return h;
  }
  const trees = (y, c) => { let h = '', s = 77; for (let x = -6; x < 410; x += 15) { s = (s * 16807) % 2147483647; const z = 22 + (s % 26); h += `<path d="M${x} ${y + 30}l8-${z}l8 ${z}z"/>`; } return `<g fill="${c}">${h}<path d="M0 ${y + 24}H400V800H0z"/></g>`; };
  const scene = h => `<svg viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${h > 0.7 ? '#030914' : '#07182c'}"/><stop offset=".55" stop-color="${h > 0.7 ? '#0f3352' : '#1c4c70'}"/><stop offset=".8" stop-color="#5f93b3"/></linearGradient></defs><path d="M0 0H400V800H0z" fill="url(#sky)"/>${h > 0.7 ? '<g class="aurora"><path d="M-20 200C80 90 160 230 260 120S400 90 430 60V210C360 200 330 260 250 240S90 330-20 300z" fill="#4fe0b0"/></g>' : ''}${ridge(470 + h * 90, 210, 31, 6, '#33688c', '#b9d8e8')}${ridge(560 + h * 60, 170, 57, 8, '#1f4a6b', '#8db7cf')}${h < 0.45 ? trees(560, '#0d2740') : ridge(640, 110, 99, 10, '#0f2c47', '')}</svg>`;
  return { foe, pic, ic, scene };
})();
