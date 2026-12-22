// Brasas e Geada: ecrã e toque. As regras vivem em logic.js.
(function () {
  const B = BrasasLogic, { sound, buzz } = Wyrd, ui = UI.mount('brasas', [{ id: 'clear', label: 'Recomeçar', icon: 'reroll' }, { id: 'hint', label: 'Dica', icon: 'flame' }]), ses = Wyrd.session('brasas'), log = ses.log, clock = UI.timer();
  const $ = (id) => document.getElementById(id), board = UI.el('div', 'board'), gridEl = UI.el('div');
  board.append(gridEl); ui.stage.append(board);
  const TIPS = {
    1: 'Toca numa casa para pôr fogo; toca outra vez para gelo. Cada linha e coluna leva metade de cada.',
    2: 'Nunca três iguais seguidos.', 3: 'Metade de cada, e nunca três iguais seguidos.',
    5: 'O elo diz que as duas casas são iguais.', 9: 'As espadas dizem que as duas casas são diferentes.',
    15: 'O número diz quantas brasas tocam nessa casa, em cruz.',
  };
  const LINK = {
    true: '<svg viewBox="0 0 24 24"><path d="M6 9.5h12M6 14.5h12" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>',
    false: '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>' };
  let n, lv, grid, cells, won, checkTimer, paint = null;

  /** Abre um nível. @param {number} k Número do nível (depois do último, a lista repete-se). */
  function load(k) {
    n = k; lv = BRASAS_LEVELS[(k - 1) % BRASAS_LEVELS.length]; won = false; paint = null;
    ui.title(ses.title(k)); ui.tip(TIPS[k] || ''); ui.rival(k); clock.restart(); ui.clock(clock.seconds);
    gridEl.className = ''; gridEl.textContent = ''; gridEl.style.gridTemplate = `repeat(${lv.n},minmax(0,1fr)) / repeat(${lv.n},minmax(0,1fr))`; gridEl.style.setProperty('--n', lv.n);
    cells = Array.from({ length: lv.n * lv.n }, (_, c) => {
      const d = document.createElement('div');
      d.className = 'cell' + (lv.givens[c] ? ' given' : '') + (c in lv.eyes ? ' seer' : '');
      d.dataset.c = c; d.style.setProperty('--k', c); d.append(document.createElement('i'));
      if (c in lv.eyes) { const e = document.createElement('span'); e.className = 'eye'; e.textContent = lv.eyes[c]; d.append(e); }
      gridEl.append(d);
      return d;
    });
    for (const [a, b, same] of lv.links) {
      const s = document.createElement('span'), at = (f) => ((f(a) + f(b)) / 2 + 0.5) / lv.n * 100 + '%';
      s.className = 'link'; s.innerHTML = LINK[same]; s.style.left = at((c) => c % lv.n); s.style.top = at((c) => Math.floor(c / lv.n));
      gridEl.append(s);
    }
    reset();
  }
  function reset() { grid = B.startGrid(lv); cells.forEach((_, c) => show(c)); check(); }
  function show(c, pop) {
    cells[c].firstChild.className = ['', 'f', 'g'][grid[c]];
    cells[c].classList.toggle('pop', !!pop); cells[c].classList.remove('hint');
  }
  /** Marca erros só depois de uma pausa: a passar de fogo para gelo, o fogo a meio não é um erro. */
  function check() {
    clearTimeout(checkTimer);
    const bad = B.violations(lv, grid);
    cells.forEach((el, c) => { if (!bad.has(c)) el.classList.remove('bad'); });
    checkTimer = setTimeout(() => { if (bad.size && !won) { bad.forEach((c) => cells[c].classList.add('bad')); } }, 650);
  }
  function set(c, v) {
    grid[c] = v; show(c, true); check();
    sound.play(v === 1 ? 'fire' : v === 2 ? 'ice' : 'pick', v === 1 ? 0.3 : 0.35, 1.2); buzz(6);
    if (B.isWon(lv, grid)) finish();
  }
  function finish() {
    won = true; paint = null; clearTimeout(checkTimer); gridEl.classList.add('won'); clock.stop();
    UI.victory(ses, 'brasas', n, UI.timed(clock), { title: 'Fogo e gelo em paz', text: '', load, delay: 1000 });
  }

  const cellOf = (e) => { const el = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.cell'); return el ? +el.dataset.c : -1; };
  gridEl.addEventListener('pointerdown', (e) => {
    const c = cellOf(e);
    if (won || !e.isPrimary || c < 0) return;
    if (lv.givens[c]) { sound.no(); return; }
    const v = (grid[c] + 1) % 3;
    paint = { v, from: c }; set(c, v);
  });
  // Arrastar pinta casas vazias com o mesmo valor; nunca apaga nem troca o que já lá está.
  addEventListener('pointermove', (e) => {
    if (!paint || !paint.v || !e.isPrimary) return;
    const c = cellOf(e);
    if (c >= 0 && c !== paint.from && !grid[c]) set(c, paint.v);
  });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { paint = null; });

  $('clear').onclick = () => { if (!won) reset(); };
  $('hint').onclick = () => {
    if (won) return;
    log.bump('hints'); clock.hint(); ui.hitClock();
    // Primeiro corrige um erro, se houver; senão dá a próxima casa que se podia deduzir.
    const wrong = grid.findIndex((v, c) => v && v !== lv.solution[c]);
    const c = wrong >= 0 ? wrong : (B.deduce(lv, grid, true) || { c: grid.indexOf(0) }).c;
    set(c, lv.solution[c]); cells[c].classList.add('hint');
  };
  load(ses.first);
  window.__test = { get level() { return lv; }, get grid() { return grid; }, point: (c) => { const r = cells[c].getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; } };
})();
