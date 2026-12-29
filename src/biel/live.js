/* 嘘つきのリボン — live.js：ライブ本番（リズムゲーム）。曲は scene.js の LIVE、旋律がそのまま、たたく所になる
 * run(曲, 置く場所, 設定, 終わったら) … 3本のリボンを流れてくる光を、いちばん下の輪に重なった時にたたく */
const BLive = (() => {
  const COL = ['#b58ae6', '#f0c863', '#6fa6ee'], W3 = [0.2, 0.5, 0.8];
  /* 旋律の高さで、3本のどれを流れるか決める。かんたんは、1秒に1つくらいまでにする */
  function chart(o, lv) {
    const L = o.N.map(n => ({ t: n[0] * o.st, m: n[1], i: n[0] })), s = [...L].map(n => n.m).sort((a, b) => a - b), lo = s[s.length / 3 | 0], hi = s[s.length * 2 / 3 | 0], gap = [.95, .24, .12][lv];
    let last = -9, out = [];
    for (const n of L) {
      if (lv === 0 && n.i % 2) continue;
      if (n.t - last < gap) continue;
      let k = n.m <= lo ? 0 : n.m <= hi ? 1 : 2;
      if (out.length > 1 && out.at(-1).k === k && out.at(-2).k === k) k = (k + 1) % 3;
      out.push({ t: n.t, k, s: 0 });
      last = n.t;
    }
    /* むずかしい：旋律のあいだを、手拍子（裏拍）でうめて、ときどき2本同時 */
    if (lv === 2) {
      const add = [];
      out.forEach((n, i) => {
        const nx = out[i + 1];
        if (nx) {
          const c = Math.round((nx.t - n.t) / o.st);
          if (c >= 4 && c <= 8) add.push({ t: n.t + (c >> 1) * o.st, k: n.k === nx.k ? (n.k + 1) % 3 : 3 - n.k - nx.k, s: 0 });
        }
        if (i % 6 === 5) add.push({ t: n.t, k: (n.k + 1) % 3, s: 0 });
      });
      out.push(...add);
      out.sort((a, b) => a.t - b.t);
    }
    return out;
  }
  function run(id, el, { lv = 1, off = 0, auto = false } = {}, fin) {
    const S = BScene.startLive(id), N = chart(S.o, lv), cv = el.querySelector('canvas'), cx = cv.getContext('2d'), FALL = lv === 2 ? 1.25 : lv === 1 ? 1.55 : 1.9;
    let w = 0, h = 0, dpr = 1, raf = 0, combo = 0, best = 0, sc = 0, ok = 0, done = false, say = null, P = [], pr = [0, 0, 0], hitN = [0, 0, 0];
    const size = () => {
      dpr = Math.min(2, devicePixelRatio || 1);
      w = el.clientWidth;
      h = el.clientHeight;
      cv.width = w * dpr;
      cv.height = h * dpr;
    };
    size();
    addEventListener('resize', size);
    const Y = () => h * .84,
      X = (k, y) => w * W3[k] + Math.sin(y / h * 5 + k * 2.1 + S.now() * .5) * w * .035 * (1 - y / Y()),
      $c = el.querySelector('.lc'), $s = el.querySelector('.ls');
    const show = (t, c) => { say = { t, c, at: performance.now() }; };
    function judge(k) {
      pr[k] = 1;
      const t = S.now() - off;
      let n = null;
      for (const x of N) if (!x.s && x.k === k && Math.abs(x.t - t) < .17 && (!n || Math.abs(x.t - t) < Math.abs(n.t - t))) n = x;
      if (!n) return;
      const d = Math.abs(n.t - t), g = d < .065 ? 2 : d < .125 ? 1 : 0;
      n.s = g ? 2 : 3;
      hitN[g]++;
      if (g) {
        combo++;
        best = Math.max(best, combo);
        sc += g === 2 ? 1 : .7;
        ok++;
        BScene.sfx(g === 2 ? 'hit' : 'good');
        show(g === 2 ? 'きらめき' : 'いいね', g === 2 ? '#ffe9b8' : '#cfe0ff');
        for (let i = 0; i < (g === 2 ? 14 : 7); i++) P.push({
        x: X(k, Y()), y: Y(), a: Math.random() * 6.3, v: 60 + Math.random() * 190, l: 1, c: COL[k] });
        } else { combo = 0;
        show('おしい', '#c9b7c9');
      }
      hud();
    }
    const hud = () => {
      $c.textContent = combo > 2 ? combo : '';
      el.classList.toggle('hot', combo >= 15);
      $s.style.width = Math.min(100, sc / N.length * 100) + '%';
    };
    const down = e => {
      e.preventDefault();
      if (e.target.closest('[data-q]')) return end(true);
      const r = el.getBoundingClientRect(), k = Math.min(2, Math.max(0, (e.clientX - r.left) / r.width * 3 | 0));
      if (!auto) judge(k);
    },
      key = e => {
      const k = {
        a: 0, s: 1, d: 2, j: 0, k: 1, l: 2, ArrowLeft: 0, ArrowDown: 1, ArrowRight: 2 }[e.key];
        if (k != null && !e.repeat && !auto) { e.preventDefault(); judge(k);
      }
    };
    el.addEventListener('pointerdown', down); addEventListener('keydown', key);
    let pt = performance.now(), ln = -1; const ly = el.querySelector('.ly'), two = S.o.per * 2 * S.o.st;
    const words = t => {
      const i = t < -.15 ? -1 : Math.floor((t + .15) / two);
      if (i === ln || !ly) return;
      ln = i;
      ly.textContent = S.o.w?.[i] || '';
      ly.classList.remove('on');
      void ly.offsetWidth;
      ly.classList.add('on');
    };
    function draw() {
      const nowp = performance.now(), dt = Math.min(.05, (nowp - pt) / 1000), t = S.now() - off, y0 = Y();
      pt = nowp;
      words(t + off);
      cx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cx.clearRect(0, 0, w, h);
      cx.lineCap = 'round';
      for (let k = 0; k < 3; k++) {
        pr[k] = Math.max(0, pr[k] - dt * 4);
        const g = cx.createLinearGradient(0, 0, 0, y0);
        g.addColorStop(0, COL[k] + '00');
        g.addColorStop(.35, COL[k] + '55');
        g.addColorStop(1, COL[k] + 'dd');
        cx.strokeStyle = g;
        for (const [lw, al] of [[9 + pr[k] * 12, .18], [2.6, 1]]) {
          cx.lineWidth = lw;
          cx.globalAlpha = al;
          cx.beginPath();
          for (let y = 0; y <= y0; y += 14) y ? cx.lineTo(X(k, y), y) : cx.moveTo(X(k, y), y);
          cx.stroke();
        }
        cx.globalAlpha = 1;
        cx.lineWidth = 2.4 + pr[k] * 3;
        cx.strokeStyle = COL[k];
        cx.beginPath();
        cx.arc(w * W3[k], y0, 27 + pr[k] * 5, 0, 6.3);
        cx.stroke();
        cx.globalAlpha = .16 + pr[k] * .5;
        cx.fillStyle = COL[k];
        cx.fill();
        cx.globalAlpha = 1;
      }
      for (const n of N) {
        if (n.s === 2 || n.s === 3) continue;
        const u = 1 - (n.t - t) / FALL;
        if (u < 0) break;
        if (auto && t >= n.t) {
          n.s = 2;
          sc += .75;
          ok++;
          combo++;
          pr[n.k] = .8;
          hud();
          for (let i = 0; i < 6; i++) P.push({ x: w * W3[n.k], y: y0, a: Math.random() * 6.3, v: 60 + Math.random() * 120, l: 1, c: COL[n.k] });
          continue;
        }
        if (t - n.t > .17) {
          n.s = 3;
          combo = 0;
          hud();
          continue;
        }
        const y = u * y0, x = X(n.k, y), r = 9 + 13 * u;
        cx.save();
        cx.translate(x, y);
        cx.rotate(.785);
        cx.shadowColor = COL[n.k];
        cx.shadowBlur = 16;
        cx.fillStyle = COL[n.k];
        cx.fillRect(-r * .72, -r * .72, r * 1.44, r * 1.44);
        cx.shadowBlur = 0;
        cx.fillStyle = '#fff';
        cx.globalAlpha = .85;
        cx.fillRect(-r * .34, -r * .34, r * .68, r * .68);
        cx.restore();
      }
      P = P.filter(p => (p.l -= dt * 1.9) > 0);
      for (const p of P) {
        p.x += Math.cos(p.a) * p.v * dt;
        p.y += Math.sin(p.a) * p.v * dt;
        p.v *= .95;
        cx.globalAlpha = p.l;
        cx.fillStyle = p.c;
        cx.beginPath();
        cx.arc(p.x, p.y, 1 + 3 * p.l, 0, 6.3);
        cx.fill();
      }
      cx.globalAlpha = 1;
      if (say) {
        const a = (nowp - say.at) / 620;
        if (a < 1) {
          cx.globalAlpha = 1 - a * a;
          cx.fillStyle = say.c;
          cx.textAlign = 'center';
          cx.font = '600 25px "Shippori Mincho",serif';
          cx.shadowColor = '#000';
          cx.shadowBlur = 8;
          cx.fillText(say.t, w / 2, y0 - 74 - a * 14);
          cx.shadowBlur = 0;
          cx.globalAlpha = 1;
        }
      }
      if (t < 0) {
        const c = Math.ceil(-t / (S.o.st * 2));
        if (c <= 3) {
          cx.fillStyle = '#fff';
          cx.textAlign = 'center';
          cx.font = '700 74px "Shippori Mincho",serif';
          cx.shadowColor = '#000';
          cx.shadowBlur = 18;
          cx.fillText(c, w / 2, h * .46);
          cx.shadowBlur = 0;
        }
      }
      if (t > S.end + .5 || t > N.at(-1).t + 2.2) return end(false);
      if (document.hidden) {
        raf = setTimeout(draw, 300);
        return;
      }
      raf = requestAnimationFrame(draw);
    }
    function end(quit) {
      if (done) return;
      done = true;
      cancelAnimationFrame(raf);
      clearTimeout(raf);
      S.stop();
      el.removeEventListener('pointerdown', down);
      removeEventListener('keydown', key);
      removeEventListener('resize', size);
      fin({ p: quit ? 0 : sc / N.length, ok, n: N.length, best, quit, full: !quit && !auto && ok === N.length, auto, hit: hitN });
    }
    draw(); return { end, N, S };
  }
  return { run, chart };
})();
