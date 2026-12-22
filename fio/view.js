// Fio das Nornas: ecrã e toque. As regras vivem em logic.js.
(function () {
  const L = FioLogic, { store, sound, buzz } = Wyrd, ses = Wyrd.session('fio'), log = ses.log;
  const $ = (id) => document.getElementById(id), cv = $('board'), cx = cv.getContext('2d');
  const TIPS = {
    1: 'Traça um fio do 1 até ao último número e passa por todas as casas.',
    2: 'Os números seguem-se por ordem. Para voltar atrás, recua com o dedo.',
    3: 'O fio não atravessa os muros.', 6: 'No gelo, o fio segue sempre em frente.',
    10: 'Um corvo leva o fio até ao outro. Continua a partir de lá.',
    15: 'O portão só abre depois de passares pela chave.',
    20: 'Na ponte, o fio passa duas vezes e cruza-se.',
  };
  const WHY = { start: 'Começa no 1.', wall: 'Há um muro.', ice: 'No gelo, segue em frente.', bridge: 'Na ponte, segue em frente.', gate: 'Falta a chave.', order: 'Falta um número antes deste.', end: 'O último número é o fim do fio.' };
  const RAVEN = new Path2D('M-30 6C-14 4-10-10 2-14C4-24 16-26 21-18L32-13L21-10C20 4 10 14-4 14L-10 26L-12 14C-20 14-26 12-30 6Z');
  let n, lv, path, started, box, dragging = false, last = -1, demo = 0, won = false, glow = 0, tipTimer;

  /** Abre um nível. @param {number} k Número do nível (depois do último, a lista repete-se). */
  function load(k) {
    n = k; lv = FIO_LEVELS[(k - 1) % FIO_LEVELS.length]; path = []; won = false; glow = 0; started = 0;
    demo = k === 1 ? performance.now() : 0;
    $('title').textContent = ses.title(k); $('sheet').hidden = true;
    say(TIPS[k] || '');
    layout();
    if (demo) requestAnimationFrame(playDemo);
  }
  function say(text, bad) {
    clearTimeout(tipTimer);
    $('tip').textContent = text; $('tip').classList.toggle('bad', !!bad);
    if (bad) tipTimer = setTimeout(() => say(TIPS[n] || ''), 1800);
  }
  function layout() {
    const dpr = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
    cv.width = w * dpr; cv.height = h * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const s = Math.min((w - 28) / lv.w, (h - 16) / lv.h, 96);
    box = { s, x: (w - s * lv.w) / 2, y: (h - s * lv.h) / 2, w, h };
    draw();
  }
  const mid = (c) => [box.x + ((c % lv.w) + 0.5) * box.s, box.y + (Math.floor(c / lv.w) + 0.5) * box.s];
  function round(x, y, w, h, r) { cx.beginPath(); cx.roundRect(x, y, w, h, r); }

  function draw() {
    const { s } = box;
    cx.clearRect(0, 0, box.w, box.h);
    const visited = new Set(path), hasKey = visited.has(lv.key);
    for (let c = 0; c < lv.w * lv.h; c++) {
      const [x, y] = mid(c), a = s / 2 - 2, ice = lv.ice.includes(c);
      round(x - a, y - a, a * 2, a * 2, s * 0.13);
      cx.fillStyle = ice ? '#8fc3da' : visited.has(c) ? '#3b3a2e' : '#22394a'; cx.fill();
      if (ice) {
        cx.strokeStyle = 'rgba(255,255,255,.75)'; cx.lineWidth = 2; cx.beginPath();
        cx.moveTo(x - a * 0.6, y - a * 0.2); cx.lineTo(x - a * 0.1, y - a * 0.7); cx.moveTo(x + a * 0.1, y + a * 0.7); cx.lineTo(x + a * 0.7, y + a * 0.1); cx.stroke();
      }
      if (c === lv.bridge) {
        cx.fillStyle = '#8a6238';
        for (const q of [-0.62, 0.62]) { cx.fillRect(x - a, y + q * a - 3, a * 2, 6); cx.fillRect(x + q * a - 3, y - a, 6, a * 2); }
      }
      if (c === lv.gate) {
        cx.strokeStyle = hasKey ? '#6d7f88' : '#e08a4a'; cx.lineWidth = s * 0.07;
        round(x - a + 4, y - a + 4, a * 2 - 8, a * 2 - 8, s * 0.1); cx.stroke();
        if (!hasKey) { cx.beginPath(); for (const q of [-0.4, 0, 0.4]) { cx.moveTo(x + q * a, y - a + 4); cx.lineTo(x + q * a, y + a - 4); } cx.stroke(); }
      }
    }
    // O fio: parte-se nos corvos, porque o salto não é uma linha.
    cx.lineCap = cx.lineJoin = 'round';
    const segs = [[]];
    path.forEach((c, i) => { if (i && !L.adjacent(lv, path[i - 1], c)) segs.push([]); segs[segs.length - 1].push(c); });
    const trace = (list) => { cx.beginPath(); list.forEach((c, i) => { const [x, y] = mid(c); i ? cx.lineTo(x, y) : cx.moveTo(x, y); }); if (list.length === 1) cx.lineTo(...mid(list[0])); };
    for (const [w, color] of [[0.42, '#5c3d12'], [0.34, glow ? '#ffe6a6' : '#e0ae4a']]) for (const g of segs) if (g.length) { trace(g); cx.strokeStyle = color; cx.lineWidth = s * w; cx.stroke(); }
    // Na ponte, a segunda passagem desenha-se por cima com margem, para se ver o cruzamento.
    const second = path.lastIndexOf(lv.bridge);
    if (lv.bridge >= 0 && second !== path.indexOf(lv.bridge)) {
      const [x, y] = mid(lv.bridge), [px, py] = mid(path[second - 1]), dx = (x - px) * 0.42, dy = (y - py) * 0.42;
      for (const [w, color] of [[0.5, '#22394a'], [0.34, glow ? '#ffe6a6' : '#e0ae4a']]) { cx.lineCap = 'butt'; cx.beginPath(); cx.moveTo(x - dx, y - dy); cx.lineTo(x + dx, y + dy); cx.strokeStyle = color; cx.lineWidth = s * w; cx.stroke(); }
      cx.lineCap = 'round';
    }
    if (lv.ravens) lv.ravens.forEach((c) => {
      const [x, y] = mid(c);
      cx.beginPath(); cx.arc(x, y, s * 0.36, 0, 7); cx.fillStyle = '#b9c7d0'; cx.fill();
      cx.save(); cx.translate(x, y); cx.scale(s / 105, s / 105); cx.fillStyle = '#121a22'; cx.fill(RAVEN); cx.restore();
    });
    if (lv.key >= 0) {
      const [x, y] = mid(lv.key), k = s * 0.13;
      cx.strokeStyle = hasKey ? '#20160a' : '#ffd98a'; cx.lineWidth = s * 0.07; cx.beginPath();
      cx.arc(x - k * 1.1, y, k, 0, 7); cx.moveTo(x - k * 0.1, y); cx.lineTo(x + k * 2, y); cx.moveTo(x + k * 1.9, y); cx.lineTo(x + k * 1.9, y + k); cx.moveTo(x + k, y); cx.lineTo(x + k, y + k * 0.8); cx.stroke();
    }
    cx.textAlign = 'center'; cx.textBaseline = 'middle';
    for (const c in lv.nums) {
      const [x, y] = mid(+c);
      cx.beginPath(); cx.arc(x, y, s * 0.3, 0, 7); cx.fillStyle = '#efe6d2'; cx.fill();
      cx.fillStyle = '#1b2730'; cx.font = `700 ${s * 0.34}px system-ui,sans-serif`; cx.fillText(lv.nums[c], x, y + s * 0.02);
    }
    cx.strokeStyle = '#f0d9ae'; cx.lineWidth = Math.max(5, s * 0.09); cx.lineCap = 'round';
    for (const [a, b] of lv.walls) {
      const [ax, ay] = mid(a), [bx, by] = mid(b), x = (ax + bx) / 2, y = (ay + by) / 2, h = s * 0.42;
      cx.beginPath(); if (ay === by) { cx.moveTo(x, y - h); cx.lineTo(x, y + h); } else { cx.moveTo(x - h, y); cx.lineTo(x + h, y); } cx.stroke();
    }
  }

  /** No 1.º nível, um ponto percorre o início da solução até ao primeiro toque. */
  function playDemo(t) {
    if (!demo) return;
    draw();
    const k = ((t - demo) / 420) % 7, i = Math.floor(k), a = mid(lv.solution[i]), b = mid(lv.solution[i + 1]), f = k - i;
    cx.beginPath(); cx.arc(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, box.s * 0.2, 0, 7);
    cx.fillStyle = 'rgba(255,255,255,.55)'; cx.fill();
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
      if (!started) started = Date.now();
      path = L.step(lv, path, c);
      sound.step(path.length); buzz(6); draw();
      if (L.isWon(lv, path)) finish();
      return;
    }
    if (press && path.includes(c)) { cut(path.lastIndexOf(c) + 1); return draw(); }
    if (WHY[why] && (press || L.adjacent(lv, cur ?? c, c))) { say(WHY[why], true); sound.no(); }
  }
  function finish() {
    won = true; dragging = false; glow = 1; draw(); sound.win(); buzz(40);
    ses.won(n);
    const s = Math.round((Date.now() - started) / 1000);
    $('time').textContent = s < 60 ? s + ' segundos' : Math.floor(s / 60) + ' min ' + (s % 60) + ' s';
    setTimeout(() => { $('sheet').hidden = false; }, 650);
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
    demo = 0; log.bump('hints');
    let k = 0;
    while (k < path.length && path[k] === lv.solution[k]) k++;
    if (!started) started = Date.now();
    cut(k);
    const want = Math.min(lv.solution.length - 1, path.length + 3);
    while (path.length < want) path = L.step(lv, path, lv.solution[path.length]);
    sound.step(path.length); draw();
    if (L.isWon(lv, path)) finish();
  };
  $('next').onclick = () => ses.next(n, load);
  const soundLabel = () => { $('sound').textContent = store.get('sound', true) ? '♪' : '×'; };
  $('sound').onclick = () => { store.set('sound', !store.get('sound', true)); soundLabel(); };
  soundLabel();
  addEventListener('resize', layout);
  load(ses.first);
  window.__test = { get level() { return lv; }, get path() { return path; }, get n() { return n; }, point: (c) => { const r = cv.getBoundingClientRect(), [x, y] = mid(c); return [x + r.left, y + r.top]; } };
})();
