// Drakkar no Gelo: ecrã e toque. As regras vivem em logic.js.
(function () {
  const D = DrakkarLogic, { sound, buzz } = Wyrd, ui = UI.mount('drakkar', [{ id: 'undo', label: 'Desfazer', icon: 'undo' }, { id: 'clear', label: 'Recomeçar', icon: 'reroll' }, { id: 'hint', label: 'Dica', icon: 'flame' }]);
  const ses = Wyrd.session('drakkar'), log = ses.log, clock = UI.timer(), $ = (id) => document.getElementById(id), cv = UI.el('canvas'), cx = cv.getContext('2d'), label = UI.el('div', 'clock');
  cv.id = 'board'; ui.stage.append(cv); ui.hud.append(label);
  const img = UI.images(['ui/board', 'item/drakkar', 'item/rock', 'item/port', 'item/gate', 'item/runestone', 'item/current', 'item/whirlpool'], () => { ice = null; draw(); });
  const TIPS = {
    1: 'Desliza o dedo: o barco só para quando bate em algo. Leva-o ao porto dourado.', 2: 'Usa as rochas para parar no sítio certo.',
    4: 'Apanha a runa primeiro: só depois o porto abre.', 9: 'As correntes mudam a direção do barco.', 15: 'Um remoinho leva o barco ao outro.',
  };
  let n, lv, s, history, moves, box, busy, won, ship, trail = [], run = 0, ice = null;

  /** Abre um nível. @param {number} k Número do nível (depois do último, a lista repete-se). */
  function load(k) {
    n = k; lv = DRAKKAR_LEVELS[(k - 1) % DRAKKAR_LEVELS.length]; ice = null; clock.restart();
    ui.title(ses.title(k)); ui.tip(TIPS[k] || ''); ui.rival(k);
    reset(); layout();
  }
  function reset() { run++; s = { at: lv.start, got: 0 }; history = []; moves = 0; busy = won = false; trail = []; ship = { ...xy(s.at), dir: 0, size: 1 }; count(); if (box) draw(); }
  // Cada dica conta como uma jogada: senão, pedir dicas dava sempre o primeiro lugar.
  const value = () => moves + clock.hints;
  const count = () => { label.textContent = `${value()} / ${lv.best} `; label.append(UI.el('small', '', 'jogadas')); label.setAttribute('aria-label', `${value()} jogadas; o melhor caminho tem ${lv.best}`); $('undo').disabled = !history.length; };
  const xy = (c) => ({ x: c % lv.n, y: Math.floor(c / lv.n) });
  function layout() {
    const dpr = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight, size = Math.min((w - 44) / lv.n, (h - 48) / lv.n, 104);
    cv.width = w * dpr; cv.height = h * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    box = { s: size, x: (w - size * lv.n) / 2, y: (h - size * lv.n) / 2, w, h, dpr }; ice = null;
    draw();
  }
  const mid = (p) => [box.x + (p.x + 0.5) * box.s, box.y + (p.y + 0.5) * box.s];
  /** Desenha numa casa com a origem no centro e a casa a medir 1. */
  function on(p, fn, turn = 0, size = 1) { const [x, y] = mid(p); cx.save(); cx.translate(x, y); cx.rotate(turn); cx.scale(box.s * size, box.s * size); fn(); cx.restore(); }
  const path = (pts, close) => { cx.beginPath(); pts.forEach(([x, y], i) => (i ? cx.lineTo(x, y) : cx.moveTo(x, y))); if (close) cx.closePath(); };

  /** Placa de gelo desenhada uma só vez por nível: mar escuro por baixo, veios e reflexos por cima. */
  function sheet() {
    const m = Math.ceil(box.s * lv.n), k = box.dpr, c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = m * k; x.scale(k, k);
    let seed = n * 97 + 5; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const g = x.createLinearGradient(0, 0, m, m); g.addColorStop(0, '#d9f1f7'); g.addColorStop(0.45, '#9ccfe0'); g.addColorStop(1, '#5d9dbb'); x.fillStyle = g; x.fillRect(0, 0, m, m);
    for (let i = 0; i < 26; i++) { const r = m * (0.05 + rnd() * 0.17), px = rnd() * m, py = rnd() * m, q = x.createRadialGradient(px, py, 0, px, py, r); q.addColorStop(0, i % 3 ? 'rgba(255,255,255,.28)' : 'rgba(18,80,120,.25)'); q.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = q; x.fillRect(0, 0, m, m); }
    x.lineCap = 'round';
    for (let i = 0; i < 13; i++) { let px = rnd() * m, py = rnd() * m, a = rnd() * 6.3; x.beginPath(); x.moveTo(px, py); for (let j = 0; j < 6; j++) { a += (rnd() - 0.5) * 1.3; px += Math.cos(a) * m * 0.05; py += Math.sin(a) * m * 0.05; x.lineTo(px, py); } x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = 1 + rnd() * 1.6; x.stroke(); }
    // Grelha discreta: ajuda a contar casas sem parecer papel quadriculado.
    for (let c2 = 0; c2 < lv.n * lv.n; c2++) if ((c2 % lv.n + Math.floor(c2 / lv.n)) % 2) { x.fillStyle = 'rgba(20,78,112,.13)'; x.fillRect((c2 % lv.n) * box.s, Math.floor(c2 / lv.n) * box.s, box.s, box.s); }
    const e = x.createRadialGradient(m / 2, m / 2, m * 0.4, m / 2, m / 2, m * 0.75); e.addColorStop(0, 'rgba(6,34,54,0)'); e.addColorStop(1, 'rgba(6,34,54,.5)'); x.fillStyle = e; x.fillRect(0, 0, m, m);
    return c;
  }
  const pic = (im, size, y = 0) => { if (im.naturalWidth) cx.drawImage(im, -size / 2, -size / 2 + y, size, size); };
  const shade = (rx, ry, y) => { cx.fillStyle = 'rgba(8,36,54,.4)'; cx.beginPath(); cx.ellipse(0, y, rx, ry, 0, 0, 7); cx.fill(); };

  function draw() {
    if (!box || !ship) return;
    const { s: z, x, y } = box, m = z * lv.n, now = performance.now();
    ice = ice || sheet();
    cx.clearRect(0, 0, box.w, box.h); cx.lineCap = cx.lineJoin = 'round';
    UI.frame(cx, img.board, x, y, m, m, Math.min(20, z * 0.36)); cx.drawImage(ice, x, y, m, m);
    for (const c in lv.currents) on(xy(+c), () => pic(img.current, .98), (lv.currents[c] * Math.PI) / 2);
    (lv.whirls || []).forEach((c) => on(xy(c), () => pic(img.whirlpool, 1), now / 1400));
    const open = s.got === (1 << lv.runes.length) - 1;
    on(xy(lv.port), () => {
      // Fechado, o porto fica apagado e atrás de uma grade; aberto, brilha. Não depende só da cor.
      if (open) { const r = .74 + Math.sin(now / 350) * .05, g = cx.createRadialGradient(0, 0, .1, 0, 0, r); g.addColorStop(0, 'rgba(255,206,92,.95)'); g.addColorStop(1, 'rgba(255,190,70,0)'); cx.fillStyle = g; cx.fillRect(-1, -1, 2, 2); }
      cx.globalAlpha = open ? 1 : .55; pic(img.port, 1.04); cx.globalAlpha = 1; if (!open) pic(img.gate, .74);
    });
    lv.runes.forEach((c, i) => { if (!(s.got & (1 << i))) on(xy(c), () => { shade(.26, .1, .36); pic(img.runestone, .9, Math.sin(now / 420 + i) * .035 - .03); }); });
    for (const c of lv.rocks) on(xy(c), () => { shade(.46, .2, .3); pic(img.rock, 1.08, -.03); });
    // Rasto de espuma: largo e ténue, com um risco claro no meio.
    for (const g of trail) if (g.length > 1) for (const [w, a] of [[.34, .22], [.16, .45], [.05, .9]]) { path(g.map(mid)); cx.strokeStyle = `rgba(255,255,255,${a})`; cx.lineWidth = z * w; cx.stroke(); }
    on(ship, () => { shade(.27, .43, .06); pic(img.drakkar, 1.14); }, (ship.dir * Math.PI) / 2, ship.size);
  }
  // Remoinhos, runas e porto mexem devagar: 20 imagens por segundo chegam e poupam bateria.
  setInterval(() => { if (!busy && !document.hidden) draw(); }, 50);

  const tween = (ms, fn) => new Promise((done) => { const t0 = performance.now(), mine = run; (function go(t) { if (mine !== run) return; const k = Math.min(1, Math.max(0, (t - t0) / ms)); fn(k); draw(); k < 1 ? requestAnimationFrame(go) : done(); })(t0); });
  /** @param {number} dir Direção. */
  async function move(dir) {
    if (busy || won) return;
    ship.dir = dir;
    const t = D.slide(lv, s, dir);
    if (!t) { sound.no(); draw(); return; }
    busy = true; history.push(s); moves++; count();
    const mine = run; let last = s.at;
    trail = [[xy(last)]];
    sound.play('ice', 0.4, 1.3); sound.tone(260, 0.12 + t.path.length * 0.04, 'sine', 0.08, 1.6);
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
    won = true; clock.stop();
    const v = value();
    UI.victory(ses, 'drakkar', n, { v, t: clock.ms(), s: v <= lv.best ? 3 : v <= lv.best + 2 ? 2 : 1 }, { title: 'Chegaste ao porto', text: v <= lv.best ? 'O melhor caminho!' : `O melhor caminho tem ${lv.best} jogadas.`, load, delay: 500 });
  }

  let from = null;
  addEventListener('pointerdown', (e) => { if (e.isPrimary && !e.target.closest('button,a,.sheet')) from = [e.clientX, e.clientY]; });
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
    log.bump('hints'); clock.hint(); ui.hitClock(); count();
    const m = D.solve(lv, s).moves;
    if (m) return move(m[0]);
    // Daqui já não se chega ao porto: diz-se isso e volta-se ao início.
    ui.tip('Daqui já não se chegava ao porto. De novo, do início.', true);
    reset();
  };
  addEventListener('resize', layout);
  load(ses.first);
  window.__test = { get level() { return lv; }, get s() { return s; }, get busy() { return busy; } };
})();
