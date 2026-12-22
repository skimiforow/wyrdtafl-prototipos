// Fio das Nornas: ecrã e toque. As regras vivem em logic.js.
(function () {
  const L = FioLogic, { sound, buzz } = Wyrd, ui = UI.mount('fio', [{ id: 'clear', label: 'Recomeçar', icon: 'reroll' }, { id: 'hint', label: 'Dica', icon: 'flame' }]), ses = Wyrd.session('fio'), log = ses.log, clock = UI.timer();
  const $ = (id) => document.getElementById(id), cv = UI.el('canvas'), cx = cv.getContext('2d');
  cv.id = 'board'; ui.stage.append(cv);
  const img = UI.images(['ui/board', 'tile/cell_empty', 'tile/gelo', 'item/raven', 'item/key', 'item/gate', 'item/bridge'], () => draw());
  const TIPS = {
    1: 'Traça um fio do 1 até ao último número e passa por todas as casas.',
    2: 'Os números seguem-se por ordem. Para voltar atrás, recua com o dedo.',
    3: 'O fio não atravessa os muros.', 6: 'No gelo, o fio segue sempre em frente.',
    10: 'Um corvo leva o fio até ao outro. Continua a partir de lá.',
    15: 'O portão só abre depois de passares pela chave.',
    20: 'Na ponte, o fio passa duas vezes e cruza-se.',
  };
  const WHY = { start: 'Começa no 1.', wall: 'Há um muro.', ice: 'No gelo, segue em frente.', bridge: 'Na ponte, segue em frente.', gate: 'Falta a chave.', order: 'Falta um número antes deste.', end: 'O último número é o fim do fio.' };
  let n, lv, path = [], box, dragging = false, last = -1, demo = 0, won = false, glow = -1, pop = 0;

  /** Abre um nível. @param {number} k Número do nível (depois do último, a lista repete-se). */
  function load(k) {
    n = k; lv = FIO_LEVELS[(k - 1) % FIO_LEVELS.length]; path = []; won = false; glow = -1;
    demo = k === 1 ? performance.now() : 0;
    ui.title(ses.title(k)); ui.tip(TIPS[k] || ''); ui.rival(k); clock.restart(); ui.clock(clock.seconds);
    layout();
    if (demo) requestAnimationFrame(playDemo);
  }
  const say = ui.tip;
  function layout() {
    const dpr = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
    cv.width = w * dpr; cv.height = h * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const s = Math.min((w - 44) / lv.w, (h - 48) / lv.h, 104);
    box = { s, x: (w - s * lv.w) / 2, y: (h - s * lv.h) / 2, w, h };
    draw();
  }
  const mid = (c) => [box.x + ((c % lv.w) + 0.5) * box.s, box.y + (Math.floor(c / lv.w) + 0.5) * box.s];
  const pic = (im, x, y, size) => { if (im.naturalWidth) cx.drawImage(im, x - size / 2, y - size / 2, size, size); };
  /** Clarão atrás de uma peça importante, para se destacar da pedra escura. */
  function glowAt(x, y, rgb, a) { const r = box.s * 0.55, g = cx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`); cx.fillStyle = g; cx.fillRect(x - r, y - r, r * 2, r * 2); }
  /** Traço em camadas: sombra, corda e brilho. @param {[number,string,number[]?][]} layers largura (em casas), cor e tracejado */
  function rope(trace, layers) { for (const [w, color, dash] of layers) { cx.setLineDash(dash ? dash.map((d) => d * box.s) : []); trace(); cx.strokeStyle = color; cx.lineWidth = box.s * w; cx.stroke(); } cx.setLineDash([]); }
  const ROPE = [[0.46, 'rgba(255,170,50,.16)'], [0.36, '#2b1604'], [0.29, '#b9741c'], [0.21, '#f0b640'], [0.21, '#c98524', [0.045, 0.085]], [0.06, 'rgba(255,246,205,.75)']];

  function draw() {
    if (!box) return;
    const { s } = box, now = performance.now();
    cx.clearRect(0, 0, box.w, box.h);
    UI.frame(cx, img.board, box.x, box.y, s * lv.w, s * lv.h, Math.min(20, s * 0.34));
    const visited = new Set(path), hasKey = visited.has(lv.key);
    for (let c = 0; c < lv.w * lv.h; c++) {
      const [x, y] = mid(c);
      pic(lv.ice.includes(c) ? img.gelo : img.cell_empty, x, y, s * 1.05);
      if (visited.has(c)) { cx.fillStyle = 'rgba(255,166,48,.17)'; cx.fillRect(x - s / 2 + 1, y - s / 2 + 1, s - 2, s - 2); }
      if (c === lv.bridge) pic(img.bridge, x, y, s * 1.02);
      if (c === lv.gate) { if (!hasKey) glowAt(x, y, '255,120,50', 0.75); cx.globalAlpha = hasKey ? 0.3 : 1; pic(img.gate, x, y, s * 1.02); cx.globalAlpha = 1; if (!hasKey) { cx.strokeStyle = '#ff9a4a'; cx.lineWidth = Math.max(2, s * 0.05); cx.strokeRect(x - s * 0.45, y - s * 0.45, s * 0.9, s * 0.9); } }
    }
    // O fio: parte-se nos corvos, porque o salto não é uma linha.
    cx.lineCap = cx.lineJoin = 'round';
    const segs = [[]];
    path.forEach((c, i) => { if (i && !L.adjacent(lv, path[i - 1], c)) segs.push([]); segs[segs.length - 1].push(c); });
    const trace = (list) => { cx.beginPath(); list.forEach((c, i) => { const [x, y] = mid(c); i ? cx.lineTo(x, y) : cx.moveTo(x, y); }); if (list.length === 1) cx.lineTo(...mid(list[0])); };
    for (const g of segs) if (g.length) rope(() => trace(g), ROPE);
    // Na ponte, a segunda passagem desenha-se por cima com margem, para se ver o cruzamento.
    const second = path.lastIndexOf(lv.bridge);
    if (lv.bridge >= 0 && second !== path.indexOf(lv.bridge)) {
      const [x, y] = mid(lv.bridge), [px, py] = mid(path[second - 1]), dx = (x - px) * 0.42, dy = (y - py) * 0.42;
      cx.lineCap = 'butt';
      rope(() => { cx.beginPath(); cx.moveTo(x - dx, y - dy); cx.lineTo(x + dx, y + dy); }, [[0.5, '#1a130c'], ...ROPE.slice(2)]);
      cx.lineCap = 'round';
    }
    // Na vitória, um clarão percorre o fio do princípio ao fim.
    if (glow >= 0) path.forEach((c, i) => { const f = 1 - Math.abs(i / path.length - glow) * 5; if (f > 0) { const [x, y] = mid(c), g = cx.createRadialGradient(x, y, 0, x, y, s * 0.8); g.addColorStop(0, `rgba(255,240,190,${f})`); g.addColorStop(1, 'rgba(255,170,60,0)'); cx.fillStyle = g; cx.fillRect(x - s, y - s, s * 2, s * 2); } });
    if (lv.ravens) lv.ravens.forEach((c) => { const [x, y] = mid(c); pic(img.raven, x, y, s * 1.16); const g = cx.createRadialGradient(x, y, 0, x, y, s * 0.38); g.addColorStop(0, 'rgba(120,205,255,.6)'); g.addColorStop(0.75, 'rgba(70,150,230,.42)'); g.addColorStop(1, 'rgba(60,140,220,0)'); cx.globalCompositeOperation = 'screen'; cx.fillStyle = g; cx.fillRect(x - s / 2, y - s / 2, s, s); cx.globalCompositeOperation = 'source-over'; });
    if (lv.key >= 0) { const [x, y] = mid(lv.key); if (!hasKey) glowAt(x, y, '255,214,110', 0.95); cx.globalAlpha = hasKey ? 0.4 : 1; pic(img.key, x, y, s * 1.1); cx.globalAlpha = 1; }
    cx.textAlign = 'center'; cx.textBaseline = 'middle';
    for (const c in lv.nums) {
      // Moeda de osso com aro de ouro; o número acabado de alcançar dá um salto.
      const [x, y] = mid(+c), hit = +c === path[path.length - 1] ? Math.max(0, 1 - (now - pop) / 260) : 0, q = s * 0.33 * (1 + hit * 0.3), done = visited.has(+c);
      cx.beginPath(); cx.arc(x, y + s * 0.03, q, 0, 7); cx.fillStyle = 'rgba(0,0,0,.6)'; cx.fill();
      const rim = cx.createLinearGradient(x, y - q, x, y + q); rim.addColorStop(0, '#ffe7a0'); rim.addColorStop(1, '#94591a');
      cx.beginPath(); cx.arc(x, y, q, 0, 7); cx.fillStyle = rim; cx.fill();
      const bone = cx.createRadialGradient(x - q * 0.3, y - q * 0.4, 0, x, y, q); bone.addColorStop(0, done ? '#ffe9a6' : '#fffaf0'); bone.addColorStop(1, done ? '#e9a836' : '#d8c6a0');
      cx.beginPath(); cx.arc(x, y, q * 0.82, 0, 7); cx.fillStyle = bone; cx.fill();
      cx.fillStyle = '#2a1605'; cx.font = `900 ${q * 1.12}px Cinzel,Georgia,serif`; cx.fillText(lv.nums[c], x, y + s * 0.015);
    }
    cx.lineCap = 'round';
    for (const [a, b] of lv.walls) {
      const [ax, ay] = mid(a), [bx, by] = mid(b), x = (ax + bx) / 2, y = (ay + by) / 2, h = s * 0.44, up = ay === by;
      rope(() => { cx.beginPath(); if (up) { cx.moveTo(x, y - h); cx.lineTo(x, y + h); } else { cx.moveTo(x - h, y); cx.lineTo(x + h, y); } }, [[0.17, '#0b0703'], [0.12, '#e2b36a'], [0.05, '#fff0c6']]);
    }
    // Ponta do fio acesa, para o olho a encontrar logo.
    if (path.length && !won) { const [x, y] = mid(path[path.length - 1]); cx.strokeStyle = 'rgba(255,238,180,.95)'; cx.lineWidth = 3; cx.beginPath(); cx.arc(x, y, s * 0.42, 0, 7); cx.stroke(); }
    if (now - pop < 260 && !won) requestAnimationFrame(draw);
  }

  /** No 1.º nível, um ponto percorre o início da solução até ao primeiro toque. */
  function playDemo(t) {
    if (!demo) return;
    draw();
    const k = ((t - demo) / 420) % 7, i = Math.floor(k), a = mid(lv.solution[i]), b = mid(lv.solution[i + 1]), f = k - i;
    cx.beginPath(); cx.arc(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, box.s * 0.2, 0, 7);
    cx.fillStyle = 'rgba(255,244,200,.8)'; cx.fill();
    requestAnimationFrame(playDemo);
  }

  const cellAt = (x, y) => { const c = Math.floor((x - box.x) / box.s), r = Math.floor((y - box.y) / box.s); return c < 0 || r < 0 || c >= lv.w || r >= lv.h ? -1 : r * lv.w + c; };
  /** Corta o fio; nunca o deixa parado num corvo de entrada, porque daí não se pode sair. */
  function cut(len) {
    path = path.slice(0, len);
    const c = path[path.length - 1], t = L.twin(lv, c ?? -1);
    if (t >= 0 && path[path.length - 2] !== t) path.pop();
  }
  /** @param {number} c Casa tocada. @param {boolean} press true no início do toque. */
  function enter(c, press) {
    if (c < 0 || won) return;
    const cur = path[path.length - 1];
    if (path.length > 1 && path[path.length - 2] === c) { cut(path.length - 1); sound.step(path.length); return draw(); }
    if (c === cur) return;
    const why = L.blockReason(lv, path, c);
    if (!why) {
      path = L.step(lv, path, c); if (c in lv.nums) pop = performance.now();
      sound.step(path.length); buzz(6); draw();
      if (L.isWon(lv, path)) finish();
      return;
    }
    if (press && path.includes(c)) { cut(path.lastIndexOf(c) + 1); return draw(); }
    if (WHY[why] && (press || L.adjacent(lv, cur ?? c, c))) { say(WHY[why], true); sound.no(); }
  }
  function finish() {
    won = true; dragging = false; clock.stop();
    const t0 = performance.now();
    (function shine(t) { glow = Math.max(0, t - t0) / 700; draw(); if (glow < 1.2 && won) requestAnimationFrame(shine); else { glow = -1; draw(); } })(t0);
    UI.victory(ses, 'fio', n, UI.timed(clock), { title: 'O fio está inteiro', text: '', load, delay: 950 });
  }

  let from = null;
  const pos = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener('pointerdown', (e) => { if (!e.isPrimary) return; demo = 0; dragging = true; from = pos(e); cv.setPointerCapture(e.pointerId); last = cellAt(...from); enter(last, true); draw(); });
  cv.addEventListener('pointermove', (e) => {
    if (!dragging || !e.isPrimary) return;
    // Percorre a reta entre dois eventos: num gesto rápido o browser salta casas.
    const to = pos(e), steps = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / (box.s * 0.25));
    for (let i = 1; i <= steps; i++) {
      const c = cellAt(from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps);
      if (c !== last) { last = c; enter(c, false); }
    }
    from = to;
  });
  for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, () => { dragging = false; });

  $('clear').onclick = () => { if (!won) { path = []; draw(); } };
  $('hint').onclick = () => {
    if (won) return;
    demo = 0; log.bump('hints'); clock.hint(); ui.hitClock();
    let k = 0;
    while (k < path.length && path[k] === lv.solution[k]) k++;
    cut(k);
    const want = Math.min(lv.solution.length - 1, path.length + 3);
    while (path.length < want) path = L.step(lv, path, lv.solution[path.length]);
    sound.step(path.length); draw();
    if (L.isWon(lv, path)) finish();
  };
  addEventListener('resize', layout);
  load(ses.first);
  document.fonts?.load('900 20px Cinzel').then(() => draw());
  window.__test = { get level() { return lv; }, get path() { return path; }, get n() { return n; }, point: (c) => { const r = cv.getBoundingClientRect(), [x, y] = mid(c); return [x + r.left, y + r.top]; } };
})();
