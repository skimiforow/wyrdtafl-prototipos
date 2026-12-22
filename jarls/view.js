// Jarls: ecrã e toque. As regras vivem em logic.js.
(function () {
  const J = JarlsLogic, { sound, buzz } = Wyrd, ui = UI.mount('jarls', [{ id: 'clear', label: 'Recomeçar', icon: 'reroll' }, { id: 'hint', label: 'Dica', icon: 'flame' }]), ses = Wyrd.session('jarls'), log = ses.log, clock = UI.timer();
  const $ = (id) => document.getElementById(id), board = UI.el('div', 'board'), gridEl = UI.el('div');
  board.append(gridEl); ui.stage.append(board);
  const COLORS = ['#ee8468', '#6fb2e4', '#f3cf63', '#86c97f', '#c08fdc', '#f3ecda', '#b08d6c', '#5fcfc2', '#f5a9c0'];
  const TIPS = {
    1: 'Um jarl em cada linha, cada coluna e cada cor. Toca uma vez para riscar a casa, outra para pôr o jarl.',
    2: 'Dois jarls nunca se tocam, nem na diagonal.', 3: 'Começa pela cor com menos casas.', 4: 'Arrasta para riscar várias casas.',
  };
  const JARL = `<img src="${UI.art('item/jarl')}" alt="Jarl">`;
  let n, lv, state, cells, won, paint = null; // state: 0 vazia, 1 riscada, 2 jarl

  /** Abre um nível. @param {number} k Número do nível (depois do último, a lista repete-se). */
  function load(k) {
    n = k; lv = JARLS_LEVELS[(k - 1) % JARLS_LEVELS.length]; won = false; paint = null;
    state = new Array(lv.n * lv.n).fill(0);
    ui.title(ses.title(k)); ui.tip(TIPS[k] || ''); ui.rival(k); clock.restart(); ui.clock(clock.seconds); gridEl.className = '';
    gridEl.textContent = ''; gridEl.style.gridTemplate = `repeat(${lv.n},minmax(0,1fr)) / repeat(${lv.n},minmax(0,1fr))`; gridEl.style.setProperty('--n', lv.n);
    cells = state.map((_, c) => {
      const d = document.createElement('div'), x = c % lv.n, y = Math.floor(c / lv.n), k2 = lv.clans[c];
      d.dataset.c = c; d.style.setProperty('--k', c); d.style.backgroundColor = COLORS[k2];
      // Fronteira grossa entre clãs: a divisão lê-se mesmo sem distinguir as cores.
      if (x < lv.n - 1 && lv.clans[c + 1] !== k2) d.style.borderRightWidth = '3px';
      if (y < lv.n - 1 && lv.clans[c + lv.n] !== k2) d.style.borderBottomWidth = '3px';
      gridEl.append(d);
      return d;
    });
    draw();
  }
  const jarls = () => state.map((v, c) => (v === 2 ? c : -1)).filter((c) => c >= 0);
  function draw(hint = -1) {
    const placed = jarls(), bad = J.conflicts(lv, placed), open = J.openCells(lv, placed);
    cells.forEach((el, c) => {
      const jarl = state[c] === 2, cls = 'cell' + (jarl ? ' jarl' : state[c] === 1 ? ' mark' : placed.length && !open.has(c) ? ' auto' : '') + (bad.has(c) ? ' bad' : '') + (c === hint ? ' hint' : '');
      if (el.className !== cls) el.className = cls;
      if (jarl !== !!el.firstChild) el.innerHTML = jarl ? JARL : '';
    });
    return placed;
  }
  function set(c, v, hint) {
    state[c] = v;
    const placed = draw(hint ? c : -1);
    if (v === 2 && J.conflicts(lv, placed).size) sound.no(); else if (v === 2) { sound.play('stone', 0.5); sound.step(4 + placed.length); } else sound.play('pick', 0.35);
    buzz(v === 2 ? 14 : 5);
    if (J.isWon(lv, placed)) finish();
  }
  function finish() {
    won = true; paint = null; clock.stop(); gridEl.classList.add('won');
    UI.victory(ses, 'jarls', n, UI.timed(clock), { title: 'Os clãs têm chefe', text: '', load, delay: 1100 });
  }
  const cellOf = (e) => { const el = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.cell'); return el ? +el.dataset.c : -1; };
  gridEl.addEventListener('pointerdown', (e) => {
    const c = cellOf(e);
    if (won || !e.isPrimary || c < 0) return;
    const v = (state[c] + 1) % 3;
    paint = { v, from: c }; set(c, v);
  });
  // Arrastar só risca casas vazias: pôr jarls por arrasto seria quase sempre engano.
  addEventListener('pointermove', (e) => { if (!paint || paint.v !== 1 || !e.isPrimary) return; const c = cellOf(e); if (c >= 0 && c !== paint.from && !state[c]) set(c, 1); });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { paint = null; });

  $('clear').onclick = () => { if (!won) { state.fill(0); draw(); } };
  $('hint').onclick = () => {
    if (won) return;
    log.bump('hints'); clock.hint(); ui.hitClock();
    const wrong = jarls().find((c) => !lv.solution.includes(c));
    if (wrong != null) return set(wrong, 1, true);
    // Avança a dedução até ao próximo jarl certo: dizer só "aqui não" ajudava pouco.
    const placed = jarls(), open = J.openCells(lv, placed);
    let s = J.deduce(lv, open, placed);
    while (s && !s.jarl) { open.delete(s.c); s = J.deduce(lv, open, placed); }
    set(s ? s.c : lv.solution.find((c) => state[c] !== 2), 2, true);
  };
  load(ses.first);
  window.__test = { get level() { return lv; }, point: (c) => { const r = cells[c].getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; } };
})();
