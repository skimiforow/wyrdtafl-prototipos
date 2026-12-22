// Drakkar no Gelo: ecrã e toque. As regras vivem em logic.js.
(function () {
  const D = DrakkarLogic, { sound, buzz } = Wyrd, ses = Wyrd.session('drakkar'), log = ses.log;
  const $ = (id) => document.getElementById(id), cv = $('board'), cx = cv.getContext('2d');
  const TIPS = {
    1: 'Desliza o dedo: o barco só para quando bate em algo. Leva-o ao porto dourado.', 2: 'Usa as rochas para parar no sítio certo.',
    4: 'Apanha a runa primeiro: só depois o porto abre.', 9: 'As correntes mudam a direção do barco.', 15: 'Um remoinho leva o barco ao outro.',
  };
  let n, lv, s, history, moves, box, busy, won, started, ship, trail = [], run = 0;

  /** Abre um nível. @param {number} k Número do nível (depois do último, a lista repete-se). */
  function load(k) {
    n = k; lv = DRAKKAR_LEVELS[(k - 1) % DRAKKAR_LEVELS.length]; started = 0;
    $('title').textContent = ses.title(k); $('sheet').hidden = true; $('tip').textContent = TIPS[k] || '';
    reset(); layout();
  }
  function reset() { run++; s = { at: lv.start, got: 0 }; history = []; moves = 0; busy = won = false; trail = []; ship = { ...xy(s.at), dir: 0, size: 1 }; count(); if (box) draw(); }
  const count = () => { $('count').textContent = `${moves} ${moves === 1 ? 'jogada' : 'jogadas'} · melhor caminho: ${lv.best}`; $('undo').disabled = !history.length; };
  const xy = (c) => ({ x: c % lv.n, y: Math.floor(c / lv.n) });
  function layout() {
    const dpr = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight, size = Math.min((w - 28) / lv.n, (h - 8) / lv.n, 96);
    cv.width = w * dpr; cv.height = h * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    box = { s: size, x: (w - size * lv.n) / 2, y: (h - size * lv.n) / 2, w, h };
    draw();
  }
  const mid = (p) => [box.x + (p.x + 0.5) * box.s, box.y + (p.y + 0.5) * box.s];
  /** Desenha numa casa com a origem no centro e a casa a medir 1. */
  function on(p, fn, turn = 0, size = 1) { const [x, y] = mid(p); cx.save(); cx.translate(x, y); cx.rotate(turn); cx.scale(box.s * size, box.s * size); fn(); cx.restore(); }
  const path = (pts, close) => { cx.beginPath(); pts.forEach(([x, y], i) => (i ? cx.lineTo(x, y) : cx.moveTo(x, y))); if (close) cx.closePath(); };

  function draw() {
    const { s: z, x, y } = box, m = z * lv.n;
    cx.clearRect(0, 0, box.w, box.h); cx.lineCap = cx.lineJoin = 'round';
    cx.beginPath(); cx.roundRect(x - 6, y - 6, m + 12, m + 12, 14); cx.fillStyle = '#5d7c8c'; cx.fill();
    for (let c = 0; c < lv.n * lv.n; c++) { const p = xy(c); cx.fillStyle = (p.x + p.y) % 2 ? '#c4e2ee' : '#d3ebf4'; cx.fillRect(x + p.x * z, y + p.y * z, z + 0.5, z + 0.5); }
    for (const c in lv.currents) on(xy(+c), () => {
      cx.fillStyle = '#3d94bd'; cx.beginPath(); cx.roundRect(-.44, -.44, .88, .88, .14); cx.fill();
      cx.strokeStyle = '#fff'; cx.lineWidth = .09; for (const q of [.16, -.12]) { path([[-.2, q + .08], [0, q - .12], [.2, q + .08]]); cx.stroke(); }
    }, (lv.currents[c] * Math.PI) / 2);
    (lv.whirls || []).forEach((c) => on(xy(c), () => {
      cx.fillStyle = '#174a68'; cx.beginPath(); cx.arc(0, 0, .42, 0, 7); cx.fill();
      cx.strokeStyle = '#8fd6f5'; cx.lineWidth = .06; cx.beginPath(); for (let a = 0; a < 12; a += 0.2) cx.lineTo(Math.cos(a) * a * .029, Math.sin(a) * a * .029); cx.stroke();
    }));
    const open = s.got === (1 << lv.runes.length) - 1;
    on(xy(lv.port), () => {
      // Fechado, o porto fica cinzento e com barras; aberto, dourado. Não depende só da cor.
      cx.fillStyle = open ? '#e0ae4a' : '#8c989e'; cx.beginPath(); cx.roundRect(-.46, -.46, .92, .92, .12); cx.fill();
      cx.fillStyle = open ? '#fff0c2' : '#5a666d'; cx.beginPath(); cx.arc(0, .02, .3, Math.PI, 0); cx.lineTo(.3, .36); cx.lineTo(-.3, .36); cx.fill();
      if (!open) { cx.strokeStyle = '#c9d3d8'; cx.lineWidth = .06; for (const q of [-.15, 0, .15]) { path([[q, -.24], [q, .34]]); cx.stroke(); } }
    });
    lv.runes.forEach((c, i) => { if (!(s.got & (1 << i))) on(xy(c), () => {
      path([[-.24, .28], [-.28, -.1], [-.1, -.32], [.14, -.3], [.27, -.06], [.24, .28]], true); cx.fillStyle = '#b3322a'; cx.fill();
      cx.strokeStyle = '#ffe3a3'; cx.lineWidth = .07; path([[-.06, .18], [-.06, -.2], [.1, -.08], [-.06, .03]]); cx.stroke();
    }); });
    for (const c of lv.rocks) on(xy(c), () => {
      path([[-.44, .4], [-.4, -.04], [-.16, -.4], [.14, -.3], [.42, .02], [.44, .4]], true); cx.fillStyle = '#47555e'; cx.fill();
      path([[-.16, -.4], [.14, -.3], [.05, .02], [-.2, -.04]], true); cx.fillStyle = '#6f808a'; cx.fill();
    });
    cx.strokeStyle = 'rgba(255,255,255,.85)'; cx.lineWidth = z * 0.12;
    for (const g of trail) if (g.length > 1) { path(g.map(mid)); cx.stroke(); }
    on(ship, () => {
      cx.beginPath(); cx.moveTo(0, -.46); cx.bezierCurveTo(.3, -.2, .26, .24, 0, .44); cx.bezierCurveTo(-.26, .24, -.3, -.2, 0, -.46); cx.fillStyle = '#6b431f'; cx.fill(); cx.strokeStyle = '#2c1a0a'; cx.lineWidth = .045; cx.stroke();
      cx.fillStyle = '#efe6d2'; cx.fillRect(-.32, -.09, .64, .2); cx.fillStyle = '#c23b2a'; for (const q of [-.32, -.064, .192]) cx.fillRect(q, -.09, .128, .2);
    }, (ship.dir * Math.PI) / 2, ship.size);
  }

  const tween = (ms, fn) => new Promise((done) => { const t0 = performance.now(), mine = run; (function go(t) { if (mine !== run) return; const k = Math.min(1, Math.max(0, (t - t0) / ms)); fn(k); draw(); k < 1 ? requestAnimationFrame(go) : done(); })(t0); });
  /** @param {number} dir Direção. */
  async function move(dir) {
    if (busy || won) return;
    ship.dir = dir;
    const t = D.slide(lv, s, dir);
    if (!t) { sound.no(); draw(); return; }
    if (!started) started = Date.now();
    busy = true; history.push(s); moves++; count();
    const mine = run; let last = s.at;
    trail = [[xy(last)]];
    sound.tone(260, 0.12 + t.path.length * 0.04, 'sine', 0.12, 1.6);
    for (const p of t.path) {
      const a = xy(last), b = xy(p.c);
      ship.dir = p.dir;
      if (p.jump) {
        await tween(110, (k) => { ship.size = 1 - k; });
        if (mine !== run) return;
        Object.assign(ship, b); trail.push([b]);
        await tween(110, (k) => { ship.size = k; });
      } else {
        trail[trail.length - 1].push({ ...a });
        const seg = trail[trail.length - 1];
        await tween(52, (k) => { ship.x = a.x + (b.x - a.x) * k; ship.y = a.y + (b.y - a.y) * k; seg[seg.length - 1] = { x: ship.x, y: ship.y }; });
      }
      if (mine !== run) return;
      last = p.c;
      const r = lv.runes.indexOf(p.c);
      if (r >= 0 && !(s.got & (1 << r))) { s = { at: s.at, got: s.got | (1 << r) }; sound.step(9 + r * 2); buzz(15); }
    }
    s = { at: t.at, got: t.got }; busy = false; draw();
    if (t.won) finish(); else { sound.thud(); buzz(8); }
  }
  function finish() {
    won = true; sound.win(); buzz(40); ses.won(n);
    $('time').textContent = moves <= lv.best ? `${moves} jogadas: o melhor caminho!` : `${moves} jogadas · o melhor caminho tem ${lv.best}`;
    setTimeout(() => { $('sheet').hidden = false; }, 500);
  }

  let from = null;
  addEventListener('pointerdown', (e) => { if (e.isPrimary && !e.target.closest('button,a')) from = [e.clientX, e.clientY]; });
  addEventListener('pointermove', (e) => {
    if (!from || !e.isPrimary) return;
    const dx = e.clientX - from[0], dy = e.clientY - from[1];
    if (Math.hypot(dx, dy) < 26) return;
    from = null; // um gesto, uma jogada
    move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0);
  });
  addEventListener('pointerup', () => { from = null; });
  addEventListener('keydown', (e) => { const d = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].indexOf(e.key); if (d >= 0) { e.preventDefault(); move(d); } });

  $('undo').onclick = () => { if (busy || won || !history.length) return; s = history.pop(); moves--; trail = []; Object.assign(ship, xy(s.at)); count(); draw(); };
  $('clear').onclick = () => { if (!won) reset(); };
  $('hint').onclick = () => {
    if (busy || won) return;
    log.bump('hints');
    const m = D.solve(lv, s).moves;
    if (m) return move(m[0]);
    // Daqui já não se chega ao porto: diz-se isso e volta-se ao início.
    $('tip').textContent = 'Daqui já não se chegava ao porto. De novo, do início.';
    reset();
  };
  $('next').onclick = () => ses.next(n, load);
  Wyrd.wireSound($('sound'));
  addEventListener('resize', layout);
  load(ses.first);
  window.__test = { get level() { return lv; }, get s() { return s; }, get busy() { return busy; } };
})();
