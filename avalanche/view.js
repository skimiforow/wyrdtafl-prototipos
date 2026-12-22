// Avalanche: ecrã, câmara e toque. As regras vivem em logic.js, que devolve os acontecimentos a animar.
// O 3D é uma projeção própria em canvas (sem biblioteca): chega para sentir a mesa a rodar.
(function () {
  const A = AvaLogic, { store, sound, buzz } = Wyrd, ses = Wyrd.session('avalanche'), log = ses.log;
  const $ = (id) => document.getElementById(id), cv = $('board'), cx = cv.getContext('2d');
  const COLORS = ['#d74527', '#f9d743', '#45ca7f', '#206ff0', '#d774cb'];
  const TIPS = {
    1: 'Arrasta uma runa para juntar três ou mais iguais.', 2: 'Roda o altar: as runas caem para o novo fundo.',
    3: 'Leva o anel de ouro até ao portão. Roda para o portão ficar em baixo.', 6: 'Junta runas ao lado das pedras para as partir.',
    9: 'O gelo parte quando limpas a runa que está por cima.', 12: 'Quatro ou mais runas juntas criam peças especiais.',
  };
  const ring = (n, r, f = () => 1) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 + Math.PI / n; return [Math.cos(a) * r * f(a), Math.sin(a) * r * f(a)]; });
  // Uma silhueta por cor, para se distinguirem também sem ver a cor.
  const SHAPES = [
    ring(16, 0.42, (a) => Math.min(1.22, 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))))),
    ring(18, 0.42), ring(32, 0.4, (a) => 0.86 + 0.24 * Math.abs(Math.sin(2 * a))),
    ring(6, 0.46),
    [[-.16, -.44], [.16, -.44], [.16, -.16], [.44, -.16], [.44, .16], [.16, .16], [.16, .44], [-.16, .44], [-.16, .16], [-.44, .16], [-.44, -.16], [-.16, -.16]],
  ];
  // Runas em traços: nem todos os telemóveis têm letra rúnica.
  const GLYPHS = [[[.12, -.2, -.12, 0], [-.12, 0, .12, .2]], [[.1, -.2, -.1, -.05], [-.1, -.05, .1, .05], [.1, .05, -.1, .2]], [[0, -.2, 0, .2], [0, 0, -.14, -.17], [0, 0, .14, -.17]], [[-.11, -.2, -.11, .2], [.11, -.2, .11, .2], [-.11, -.05, .11, .05]], [[0, -.2, .12, -.06], [.12, -.06, -.12, .2], [0, -.2, -.12, -.06], [-.12, -.06, .12, .2]]];
  const SQUARE = [[-.47, -.47], [.47, -.47], [.47, .47], [-.47, .47]];
  const RAVEN = new Path2D('M-30 6C-14 4-10-10 2-14C4-24 16-26 21-18L32-13L21-10C20 4 10 14-4 14L-10 26L-12 14C-20 14-26 12-30 6Z');
  const YAW = Math.PI / 2;
  let n, lv, g, busy = false, sel = -1, yaw = 0, look = 0, S = 40, W, H, dirty = true, idleAt = 0, hintPair = null, run = 0;
  // A inclinação e o zoom são do jogador: guardam-se e nunca se repõem sozinhos.
  let cam = store.get('camera', { pitch: 1.05, zoom: 1 });
  const sprites = new Map(), effects = [];
  let shown = { ice: [] };

  function load(k) {
    run++; n = k; lv = AVA_LEVELS[(k - 1) % AVA_LEVELS.length];
    g = A.newGame(lv, makeRng((Math.random() * 4294967296) >>> 0)); // sorte nova em cada tentativa
    sprites.clear(); effects.length = 0; busy = false; sel = -1; yaw = 0; look = 0;
    place(g.cells); shown = { ice: g.ice.slice() };
    $('title').textContent = ses.title(k); $('sheet').hidden = true;
    say(TIPS[k] || ''); hud(g.got); layout(); touch();
  }
  function say(t, bad) { $('tip').textContent = t; $('tip').classList.toggle('bad', !!bad); if (bad) setTimeout(() => $('tip').textContent === t && say(TIPS[n] || ''), 1900); }
  const touch = () => { idleAt = performance.now(); hintPair = null; dirty = true; };
  const cr = (i) => [i % g.n, Math.floor(i / g.n)];
  function place(cells) { cells.forEach((p, i) => { if (p) { const [x, y] = cr(i); sprites.set(p.id, { p, x, y, s: 1, z: 0 }); } }); }

  function layout() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    dirty = true;
  }
  /** Casa (coluna, linha, altura) -> ecrã. A mesa roda no seu centro e inclina-se para o jogador. */
  function project(x, y, z = 0) {
    const m = (g.n - 1) / 2, a = yaw + look, u = x - m, v = y - m;
    const X = u * Math.cos(a) - v * Math.sin(a), Y = u * Math.sin(a) + v * Math.cos(a);
    const f = 1 + Y * 0.035 * Math.cos(cam.pitch);
    return [W / 2 + X * S * f, H / 2 + (Y * Math.sin(cam.pitch) - z * Math.cos(cam.pitch)) * S * f, Y];
  }
  const poly = (pts) => { cx.beginPath(); pts.forEach((p, i) => (i ? cx.lineTo(p[0], p[1]) : cx.moveTo(p[0], p[1]))); cx.closePath(); };
  function shade(hex, k) { const v = parseInt(hex.slice(1), 16); return `rgb(${[16, 8, 0].map((b) => Math.max(0, Math.min(255, Math.round(((v >> b) & 255) * k)))).join(',')})`; }
  /** Prisma: camadas do fundo para o topo dão a espessura sem calcular faces. */
  function prism(shape, sp, h, color, size = 1) {
    const pts = (z) => shape.map(([a, b]) => project(sp.x + a * sp.s * size, sp.y + b * sp.s * size, z + sp.z));
    const layers = Math.max(3, Math.round(h * 14));
    for (let k = 0; k <= layers; k++) { poly(pts((h * k) / layers)); cx.fillStyle = k === layers ? color : shade(color, 0.42 + 0.14 * (k / layers)); cx.fill(); }
    return pts(h);
  }
  function drawPiece(sp) {
    const p = sp.p, top = (h) => project(sp.x, sp.y, sp.z + h), flat = Math.sin(cam.pitch), k = S * sp.s;
    const onTop = (h, fn) => { const [x, y] = top(h); cx.save(); cx.translate(x, y); cx.scale(k, k * flat); fn(); cx.restore(); };
    cx.lineCap = cx.lineJoin = 'round';
    if (p.k === 'rune') {
      const c = COLORS[p.c], rim = prism(SHAPES[p.c], sp, 0.3, c);
      poly(rim); cx.strokeStyle = shade(c, 1.35); cx.lineWidth = S * 0.035; cx.stroke();
      // O glifo fica sempre direito no ecrã, rode a mesa como rodar.
      onTop(0.3, () => { cx.strokeStyle = p.c === 1 ? '#5a3d06' : '#fff6e0'; cx.lineWidth = 0.075; cx.beginPath(); GLYPHS[p.c].forEach(([a, b, c2, d]) => { cx.moveTo(a, b); cx.lineTo(c2, d); }); cx.stroke(); });
    } else if (p.k === 'stone') {
      const cracked = p.hp < 2;
      prism(SQUARE, sp, 0.55, cracked ? '#6f7a80' : '#87939a');
      onTop(0.55, () => {
        if (cracked) { cx.strokeStyle = '#2b3338'; cx.lineWidth = 0.05; cx.beginPath(); cx.moveTo(-.4, -.1); cx.lineTo(-.1, .05); cx.lineTo(.05, -.2); cx.lineTo(.4, .1); cx.moveTo(-.1, .05); cx.lineTo(0, .4); cx.stroke(); }
        cx.fillStyle = '#ffcf6b'; for (let i = 0; i < p.hp; i++) { cx.beginPath(); cx.arc((i - (p.hp - 1) / 2) * 0.3, 0.2, 0.09, 0, 7); cx.fill(); }
      });
    } else if (p.k === 'pillar') prism(SHAPES[3], sp, 0.95, '#3c4a54', 1.05);
    else if (p.k === 'relic') {
      prism(SHAPES[1], sp, 0.2, '#4a3208');
      onTop(0.3, () => { cx.strokeStyle = '#8a5d10'; cx.lineWidth = 0.2; cx.beginPath(); cx.arc(0, 0.04, 0.3, 0, 7); cx.stroke(); cx.strokeStyle = '#ffd35c'; cx.lineWidth = 0.14; cx.beginPath(); cx.arc(0, 0, 0.3, 0, 7); cx.stroke(); cx.strokeStyle = '#fff4c9'; cx.lineWidth = 0.05; cx.beginPath(); cx.arc(0, 0, 0.32, 3.5, 5); cx.stroke(); });
    } else {
      prism(SHAPES[1], sp, 0.36, p.k === 'raven' ? '#c3d0d8' : '#1c232b');
      if (p.k === 'lance') {
        // A seta segue o tabuleiro, porque é o tabuleiro que diz que linha ela limpa.
        const d = p.axis === 'h' ? [1, 0] : [0, 1], P = (t, o = 0) => project(sp.x + d[0] * t + d[1] * o, sp.y + d[1] * t + d[0] * o, 0.38 + sp.z);
        cx.strokeStyle = '#ffcf5a'; cx.lineWidth = S * 0.1; cx.beginPath();
        for (const [a, b] of [[P(-.34), P(.34)], [P(.34), P(.18, .16)], [P(.34), P(.18, -.16)], [P(-.34), P(-.18, .16)], [P(-.34), P(-.18, -.16)]]) { cx.moveTo(a[0], a[1]); cx.lineTo(b[0], b[1]); }
        cx.stroke();
      } else onTop(0.36, () => {
        if (p.k === 'raven') { cx.scale(0.0125, 0.0125); cx.fillStyle = '#121a22'; cx.fill(RAVEN); }
        else if (p.k === 'bomb') { for (const [r, c] of [[.3, '#8c2710'], [.21, '#ff7a2a'], [.1, '#ffe9a8']]) { cx.fillStyle = c; cx.beginPath(); cx.arc(0, 0, r, 0, 7); cx.fill(); } }
        else COLORS.forEach((c, i) => { cx.fillStyle = c; cx.beginPath(); cx.moveTo(0, 0); cx.arc(0, 0, 0.34, (i / 5) * 6.2832, ((i + 1) / 5) * 6.2832); cx.fill(); });
      });
    }
  }
  function draw(now) {
    // O tabuleiro tem de caber também a 45°, a meio da rotação; por isso encolhe só enquanto roda.
    const a = yaw + look, spread = Math.abs(Math.cos(a)) + Math.abs(Math.sin(a));
    S = (Math.min(W - 40, (H - 30) / Math.max(0.72, Math.sin(cam.pitch))) / (g.n + 0.5) / (1 + (spread - 1) * 0.8)) * cam.zoom;
    cx.clearRect(0, 0, W, H);
    const e = g.n - 0.5, b = 0.22, slab = (z, k) => [[-.5 - k, -.5 - k], [e + k, -.5 - k], [e + k, e + k], [-.5 - k, e + k]].map(([x, y]) => project(x, y, z));
    for (let k = 0; k <= 6; k++) { poly(slab(-0.7 + k * 0.1, b)); cx.fillStyle = k === 6 ? '#4b5f6c' : '#22303a'; cx.fill(); }
    for (let i = 0; i < g.cells.length; i++) {
      const [x, y] = cr(i);
      poly([[-.47, -.47], [.47, -.47], [.47, .47], [-.47, .47]].map(([p, q]) => project(x + p, y + q)));
      cx.fillStyle = shown.ice[i] ? '#a9ddf0' : (x + y) % 2 ? '#1b2a35' : '#203240'; cx.fill();
      if (shown.ice[i]) { cx.strokeStyle = '#fff'; cx.lineWidth = 2; cx.stroke(); }
    }
    if (lv.portal) {
      const down = lv.portal.side === g.gravity, [dr, dc] = A.DIRS[lv.portal.side];
      for (const c of lv.portal.cells) {
        const [x, y] = cr(c), at = (t, o) => project(x + dc * t + dr * o, y + dr * t + dc * o, 0.02);
        poly([at(.5, -.5), at(.5, .5), at(.74, .5), at(.74, -.5)]); cx.fillStyle = down ? '#ffd35c' : '#4fc6dd'; cx.fill();
      }
    }
    const list = [...sprites.values()].map((sp) => [project(sp.x, sp.y)[2], sp]).sort((p, q) => p[0] - q[0]);
    const pulse = hintPair ? Math.sin(now / 160) * 0.09 : 0;
    for (const [, sp] of list) {
      const i = Math.round(sp.y) * g.n + Math.round(sp.x), extra = i === sel ? 0.22 : hintPair && hintPair.includes(i) ? pulse : 0;
      sp.z += extra; drawPiece(sp); sp.z -= extra;
    }
    for (let k = effects.length - 1; k >= 0; k--) {
      const f = effects[k], t = (now - f.t0) / f.ms;
      if (t >= 1) { effects.splice(k, 1); continue; }
      if (t < 0) continue;
      cx.globalAlpha = 1 - t;
      if (f.line) { const p = project(...f.line[0], 0.4), q = project(...f.line[1], 0.4); cx.strokeStyle = f.color; cx.lineWidth = S * 0.5 * (1 - t); cx.lineCap = 'round'; cx.beginPath(); cx.moveTo(p[0], p[1]); cx.lineTo(q[0], q[1]); cx.stroke(); }
      else if (f.ring) { const p = project(f.x, f.y, 0.4); cx.strokeStyle = f.color; cx.lineWidth = S * 0.2 * (1 - t); cx.beginPath(); cx.ellipse(p[0], p[1], S * f.ring * t, S * f.ring * t * Math.sin(cam.pitch), 0, 0, 7); cx.stroke(); }
      else { const p = project(f.x, f.y, 0.4); cx.fillStyle = f.color; cx.fillRect(p[0] + f.vx * t * S - 3, p[1] + (f.vy * t + 1.6 * t * t) * S - 3, 6, 6); }
      cx.globalAlpha = 1;
    }
  }

  function frame(now) {
    if (!busy && !hintPair && now - idleAt > 7000 && $('sheet').hidden) { hintPair = A.validSwaps(g)[0] || null; }
    if (dirty || busy || effects.length || hintPair) { dirty = false; draw(now); }
    requestAnimationFrame(frame);
  }
  /** Anima até ao fim e resolve; se o nível mudar a meio, a animação antiga deixa de mexer em nada. */
  const tween = (ms, fn) => new Promise((done) => { const t0 = performance.now(), mine = run; (function go(t) { if (mine !== run) return; const k = Math.min(1, Math.max(0, (t - t0) / ms)); fn(k); k < 1 ? requestAnimationFrame(go) : done(); })(t0); });
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const land = (t) => (t < 0.8 ? Math.pow(t / 0.8, 2) : 1 - 0.05 * Math.sin(((t - 0.8) / 0.2) * Math.PI));

  /** Reproduz os acontecimentos da lógica, um a seguir ao outro. */
  async function play(ev) {
    for (const e of ev) {
      if (e.kind === 'clear') {
        const chain = e.chain || 0;
        e.fx.forEach(showEffect);
        const dying = e.popped.map(({ i, p }) => { const sp = sprites.get(p.id), [x, y] = cr(i); burst(x, y, p); return sp; }).filter(Boolean);
        sound.step(chain * 2 + 4); buzz(e.popped.length > 6 ? 30 : 12);
        await tween(170, (t) => dying.forEach((sp) => { sp.s = 1 - t; sp.z = t * 0.4; }));
        e.popped.forEach(({ p }) => sprites.delete(p.id));
        e.cells.forEach((p, i) => { if (!p) return; const sp = sprites.get(p.id); if (sp) sp.p = p; else { const [x, y] = cr(i); sprites.set(p.id, { p, x, y, s: 1.2, z: 0 }); } });
      } else {
        const moves = [], [dr, dc] = A.DIRS[g.gravity], alive = new Set();
        e.cells.forEach((p, i) => {
          if (!p) return;
          alive.add(p.id);
          const [x, y] = cr(i);
          let sp = sprites.get(p.id);
          if (!sp) { const up = g.n - 1 - (dr ? (dr > 0 ? g.n - 1 - y : y) : dc > 0 ? g.n - 1 - x : x); sp = { p, x: x - dc * (up + 2), y: y - dr * (up + 2), s: 1, z: 0, born: true }; sprites.set(p.id, sp); }
          sp.p = p; sp.s = 1; sp.z = 0;
          const d = Math.abs(sp.x - x) + Math.abs(sp.y - y);
          if (d) moves.push([sp, sp.x, sp.y, x, y, d]);
        });
        // O que já não está no altar sem ter sido limpo é uma relíquia que saiu pelo portão.
        const leaving = [...sprites.values()].filter((sp) => !alive.has(sp.p.id));
        if (leaving.length) { sound.win(); buzz(50); }
        const far = Math.max(0, ...moves.map((m) => m[5])), ms = e.kind === 'swap' ? 130 : 130 + 75 * Math.sqrt(far) + far * 14;
        if (moves.length || leaving.length) await tween(Math.max(ms, leaving.length ? 350 : 0), (t) => {
          for (const m of moves) { const k = e.kind === 'swap' ? easeOut(t) : land(Math.min(1, t * Math.max(1, Math.sqrt(far / m[5]) * 0.9))); m[0].x = m[1] + (m[3] - m[1]) * k; m[0].y = m[2] + (m[4] - m[2]) * k; }
          leaving.forEach((sp) => { sp.x += dc * 0.12; sp.y += dr * 0.12; sp.s = 1 - t * 0.6; });
        });
        leaving.forEach((sp) => sprites.delete(sp.p.id));
        if (e.kind === 'fall' && moves.length > 8) sound.thud();
        if (e.kind === 'rescue') say('Sem trocas possíveis: tens uma rotação grátis.', true);
        if (e.kind === 'shuffle') say('Runas baralhadas.', true);
      }
      shown = { ice: e.ice }; hud(e.got);
    }
  }
  function burst(x, y, p) { const color = p.k === 'rune' ? COLORS[p.c] : p.k === 'stone' ? '#9aa6ad' : '#ffcf5a', t0 = performance.now(); for (let i = 0; i < 4; i++) effects.push({ x, y, color, vx: Math.random() * 2 - 1, vy: -Math.random() * 1.3, t0, ms: 420 }); }
  function showEffect(f) {
    const [x, y] = cr(f.i), t0 = performance.now(), m = g.n - 0.5;
    if (f.t === 'lance') { effects.push({ line: f.axis === 'h' ? [[-.5, y], [m, y]] : [[x, -.5], [x, m]], color: '#ffe08a', t0, ms: 320 }); sound.tone(700, 0.2, 'sawtooth', 0.05, 0.4); }
    else if (f.t === 'bomb') { effects.push({ x, y, ring: f.r * 2 + 0.6, color: '#ff8a3a', t0, ms: 380 }); sound.thud(); }
    else if (f.t === 'raven') effects.push({ line: [[x, y], cr(f.to)], color: '#dfe9f0', t0, ms: 420 });
    else if (f.t === 'prism' || f.t === 'ragnarok') { effects.push({ x, y, ring: g.n, color: '#fff', t0, ms: 600 }); sound.win(); }
    else if (f.t === 'ice') effects.push({ x, y, ring: 0.8, color: '#d8f4ff', t0, ms: 300 });
    else { effects.push({ x, y, ring: 0.7, color: '#e8d9b0', t0, ms: 260 }); sound.thud(); }
  }

  function icon(x) {
    const pts = (s) => s.map(([a, b]) => `${a * 36 + 20},${b * 36 + 20}`).join(' ');
    if (x.k === 'color') return `<polygon points="${pts(SHAPES[x.c])}" fill="${COLORS[x.c]}"/>`;
    if (x.k === 'stone') return `<polygon points="${pts(SQUARE)}" fill="#87939a"/><circle cx="14" cy="26" r="3.5" fill="#ffcf6b"/><circle cx="26" cy="26" r="3.5" fill="#ffcf6b"/>`;
    if (x.k === 'ice') return `<polygon points="${pts(SQUARE)}" fill="#a9ddf0" stroke="#fff" stroke-width="2"/>`;
    return '<circle cx="20" cy="20" r="12" fill="none" stroke="#ffd35c" stroke-width="6"/>';
  }
  const LABEL = { color: 'Runas', stone: 'Pedras', ice: 'Gelo', relic: 'Anéis' };
  function hud(got) {
    $('moves').textContent = g.moves;
    $('goals').innerHTML = A.goalsLeft({ lv, got }).map((x) => `<div class="goal${x.left ? '' : ' done'}"><svg viewBox="0 0 40 40" role="img" aria-label="${LABEL[x.k]}">${icon(x)}</svg>${x.left || '✓'}</div>`).join('');
    const pips = (k, on) => Array.from({ length: k }, (_, i) => `<i class="${i < on ? 'on' : ''}"></i>`).join('');
    $('charges').innerHTML = pips(2, g.charges); $('steps').innerHTML = pips(3, g.charges >= 2 ? 3 : g.chargeStep);
    $('left').classList.toggle('off', !A.canRotate(g, 1)); $('right').classList.toggle('off', !A.canRotate(g, -1));
    const call = (n === 2 || n === 3) && g.charges > 0 && !(lv.portal && lv.portal.side === g.gravity);
    ['left', 'right'].forEach((id) => $(id).classList.toggle('call', call));
  }

  /** Corre uma ação da lógica, anima-a e vê se o nível acabou. */
  async function act(ev) {
    if (!ev) return false;
    const mine = run;
    busy = true; sel = -1; touch();
    await play(ev);
    if (mine !== run) return true;
    busy = false; touch();
    const won = A.isWon(g);
    if (won || g.moves <= 0) {
      if (won) { sound.win(); ses.won(n); } else log.bump('lost');
      $('endTitle').textContent = won ? 'Nível concluído' : 'Acabaram as jogadas';
      $('endText').textContent = won ? (g.moves === 1 ? 'Sobrou 1 jogada' : `Sobraram ${g.moves} jogadas`) : 'Faltou: ' + A.goalsLeft(g).filter((x) => x.left).map((x) => `${x.left} ${LABEL[x.k].toLowerCase()}`).join(', ');
      $('go').textContent = won ? 'Próximo nível' : 'Tentar outra vez';
      $('go').onclick = () => (won ? ses.next(n, load) : load(n));
      busy = true;
      setTimeout(() => { if (mine === run) $('sheet').hidden = false; }, 450);
    }
    return true;
  }
  /** @param {number} dir 1 = para a esquerda, -1 = para a direita (passo na lista de gravidades). */
  async function spin(dir) {
    if (busy) return;
    if (!A.canRotate(g, dir)) { look && springBack(); sound.no(); say(g.charges ? 'Rodar para aí não mexe em nada.' : 'Cada 3 jogadas dão uma rotação.', true); return; }
    busy = true; sel = -1; log.bump('rotations');
    const from = yaw + look, to = yaw - dir * YAW, mine = run;
    look = 0; sound.tone(150, 0.3, 'sine', 0.15, 1.5);
    await tween(330, (t) => { yaw = from + (to - from) * easeOut(t); });
    if (mine !== run) return;
    yaw = to;
    act(A.rotate(g, dir));
  }
  function springBack() { const l = look; tween(220, (t) => { look = l * (1 - easeOut(t)); dirty = true; }); }

  // --- Toque -------------------------------------------------------------------------------
  const pts = new Map();
  let drag = null, pinch = null;
  const pos = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function cellAt([x, y]) {
    let best = -1, d = S * 0.62;
    for (let i = 0; i < g.cells.length; i++) { const p = project(...cr(i), 0.25), q = Math.hypot(p[0] - x, p[1] - y); if (q < d) { d = q; best = i; } }
    return best;
  }
  const angle = ([x, y]) => Math.atan2((y - H / 2) / Math.sin(cam.pitch), x - W / 2);
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const spread = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), a: Math.atan2(b[1] - a[1], b[0] - a[0]) }; };
  cv.addEventListener('pointerdown', (e) => {
    const p = pos(e);
    pts.set(e.pointerId, p); cv.setPointerCapture(e.pointerId); touch();
    if (pts.size === 2) { drag = null; pinch = { ...spread(), zoom: cam.zoom, turn: 0 }; return; }
    const c = cellAt(p);
    drag = c >= 0 ? { c, p } : { free: true, p, prev: p };
  });
  cv.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    const p = pos(e);
    pts.set(e.pointerId, p); dirty = true;
    if (pinch && pts.size === 2) {
      const s = spread();
      cam.zoom = Math.min(1.5, Math.max(0.7, (pinch.zoom * s.d) / pinch.d));
      if (!busy) look += wrap(s.a - (pinch.last ?? pinch.a));
      pinch.last = s.a;
    } else if (drag && drag.free) {
      // Fora do tabuleiro: à volta roda a mesa, para cima e para baixo inclina.
      const dy = p[1] - drag.prev[1];
      if (!drag.mode) {
        // O início do gesto decide: à volta do centro roda; a afastar ou aproximar do centro inclina.
        const mx = p[0] - drag.p[0], my = p[1] - drag.p[1], rx = drag.p[0] - W / 2, ry = drag.p[1] - H / 2;
        if (Math.hypot(mx, my) < 10) return;
        // Na dúvida roda, que é o gesto principal.
        drag.mode = Math.abs(mx * -ry + my * rx) * 1.6 >= Math.abs(mx * rx + my * ry) ? 'turn' : 'tilt';
      }
      if (drag.mode === 'turn' && !busy) look += wrap(angle(p) - angle(drag.prev));
      if (drag.mode === 'tilt') cam.pitch = Math.min(1.5, Math.max(0.6, cam.pitch + dy * 0.004));
      drag.prev = p;
    } else if (drag && !busy) {
      const dx = p[0] - drag.p[0], dy = p[1] - drag.p[1], len = Math.hypot(dx, dy);
      if (len < S * 0.35) return;
      // Escolhe o vizinho cuja direção no ecrã, já com a mesa rodada, mais se parece com o arrasto.
      const [x, y] = cr(drag.c), o = project(x, y);
      let best = -1, dot = 0.75;
      for (const [r, c] of A.DIRS) {
        if (x + c < 0 || y + r < 0 || x + c >= g.n || y + r >= g.n) continue;
        const q = project(x + c, y + r), l = Math.hypot(q[0] - o[0], q[1] - o[1]), k = ((q[0] - o[0]) * dx + (q[1] - o[1]) * dy) / l / len;
        if (k > dot) { dot = k; best = drag.c + r * g.n + c; }
      }
      const from = drag.c;
      drag = null;
      if (best >= 0) trySwap(from, best);
    }
  });
  function end(e) {
    if (!pts.delete(e.pointerId)) return;
    if (pinch || (drag && drag.free)) {
      if (pts.size) return;
      pinch = null; drag = null; store.set('camera', cam);
      // Passar dos 45° confirma a rotação; menos do que isso era só espreitar e a mesa volta.
      if (Math.abs(look) > YAW / 2 && !busy) spin(look > 0 ? -1 : 1); else if (look) springBack();
      return;
    }
    if (drag && !busy && e.type === 'pointerup') tap(drag.c);
    drag = null; dirty = true;
  }
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  /** Toque e toque: seleciona, troca com o vizinho ou ativa a especial já selecionada. */
  function tap(c) {
    const p = g.cells[c], near = sel >= 0 && Math.abs((c % g.n) - (sel % g.n)) + Math.abs(Math.floor(c / g.n) - Math.floor(sel / g.n)) === 1;
    if (sel === c) { sel = -1; if (A.isSpecial(p)) act(A.activate(g, c)); }
    else if (near) { const s = sel; sel = -1; trySwap(s, c); }
    else sel = A.movable(p) ? c : -1;
  }
  async function trySwap(a, b) {
    const p = g.cells[a], q = g.cells[b];
    if (await act(A.swap(g, a, b))) return;
    // Troca sem efeito: a peça avança um pouco e volta, sem gastar jogada.
    sound.no();
    if (!p || !A.movable(p)) return;
    const sp = sprites.get(p.id), [x, y] = cr(a), [u, v] = cr(b), reach = q ? 0.3 : 0.15;
    busy = true;
    await tween(200, (t) => { const k = Math.sin(t * Math.PI) * reach; sp.x = x + (u - x) * k; sp.y = y + (v - y) * k; });
    busy = false; touch();
  }

  $('left').onclick = () => { touch(); spin(1); };
  $('right').onclick = () => { touch(); spin(-1); };
  $('camera').onclick = () => { cam = { pitch: 1.05, zoom: 1 }; store.set('camera', cam); dirty = true; };
  const soundLabel = () => { $('sound').textContent = store.get('sound', true) ? '♪' : '×'; };
  $('sound').onclick = () => { store.set('sound', !store.get('sound', true)); soundLabel(); };
  soundLabel();
  addEventListener('resize', layout);
  load(ses.first);
  requestAnimationFrame(frame);
  window.__test = { get g() { return g; }, get busy() { return busy; }, get n() { return n; }, get cam() { return cam; }, spin, point: (c) => { const r = cv.getBoundingClientRect(), p = project(...cr(c), 0.25); return [p[0] + r.left, p[1] + r.top]; } };
})();
