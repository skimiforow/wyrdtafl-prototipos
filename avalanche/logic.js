// Avalanche: regras puras do match-3 com gravidade rotativa (sem ecrã).
// O altar nunca está cheio: é o ar que faz a pilha desabar quando se roda.
(function (root) {
  const DIRS = [[1, 0], [0, -1], [-1, 0], [0, 1]]; // [linha, coluna] para Sul, Oeste, Norte, Este
  const CHARGE_EVERY = 3, MAX_CHARGES = 2;
  const SPECIAL_OF = { line5: 'prism', cross: 'bomb', line4: 'lance', square: 'raven' };

  /**
   * Cria uma partida.
   * @param {object} lv { size, colors, target, moves, goals:{color:[n..],stone,ice,relic}, stones:[casas],
   *   pillars:[casas], ice:[casas], relics:[casas], portal:{side,cells} | null }
   * @param {object} rng Gerador com semente (makeRng).
   */
  function newGame(lv, rng) {
    const n = lv.size, g = {
      lv, rng, n, cells: new Array(n * n).fill(null), ice: new Array(n * n).fill(0), gravity: 0,
      moves: lv.moves, charges: 1, chargeStep: 0, nextId: 1, score: 0,
      got: { color: new Array(lv.colors).fill(0), stone: 0, ice: 0, relic: 0 },
    };
    lv.ice.forEach((c) => (g.ice[c] = 1));
    lv.pillars.forEach((c) => (g.cells[c] = piece(g, 'pillar')));
    lv.stones.forEach((c) => (g.cells[c] = piece(g, 'stone', { hp: 2 })));
    lv.relics.forEach((c) => (g.cells[c] = piece(g, 'relic')));
    for (let tries = 0; tries < 200; tries++) {
      for (let i = 0; i < n * n; i++) if (g.cells[i] && g.cells[i].k === 'rune') g.cells[i] = null;
      settle(g); rain(g);
      for (let i = 0; i < n * n; i++) if (g.cells[i] && g.cells[i].k === 'rune') {
        const order = rng.shuffle([...Array(lv.colors).keys()]);
        g.cells[i].c = order.find((c) => { g.cells[i].c = c; return !matchAt(g, i); }) ?? order[0];
      }
      if (!findGroups(g).length && validSwaps(g).length >= 3) break;
    }
    return g;
  }
  const piece = (g, k, extra) => Object.assign({ id: g.nextId++, k }, extra);
  const isFixed = (p) => p && (p.k === 'stone' || p.k === 'pillar');
  const isSpecial = (p) => !!p && ['lance', 'raven', 'bomb', 'prism'].includes(p.k);
  const movable = (p) => !!p && (p.k === 'rune' || isSpecial(p));
  const at = (g, r, c) => (r < 0 || c < 0 || r >= g.n || c >= g.n ? -1 : r * g.n + c);
  const clone = (g) => Object.assign({}, g, {
    cells: g.cells.slice(), ice: g.ice.slice(), rng: root.makeRngFrom(g.rng),
    got: Object.assign({}, g.got, { color: g.got.color.slice() }),
  });
  root.makeRngFrom = (rng) => { const r = makeRngRef(0); r.state = rng.state; return r; };
  const makeRngRef = typeof require !== 'undefined' && typeof module !== 'undefined' ? require('../shared/rng.js').makeRng : root.makeRng;

  /** Casas de cada pista, do fundo para o topo da gravidade atual. */
  function lanes(g) {
    const n = g.n, out = [];
    for (let k = 0; k < n; k++) {
      const lane = [];
      for (let j = 0; j < n; j++) {
        const d = g.gravity;
        lane.push(d === 0 ? (n - 1 - j) * n + k : d === 2 ? j * n + k : d === 1 ? k * n + j : k * n + (n - 1 - j));
      }
      out.push(lane);
    }
    return out;
  }

  /** Deixa cair tudo; pedras e pilares fazem prateleira. @returns {number} peças que se mexeram */
  function settle(g) {
    let moved = 0;
    for (const lane of lanes(g)) {
      let floor = 0;
      for (let j = 0; j < lane.length; j++) {
        const p = g.cells[lane[j]];
        if (!p) continue;
        if (isFixed(p)) { floor = j + 1; continue; }
        if (j !== floor) { g.cells[lane[floor]] = p; g.cells[lane[j]] = null; moved++; }
        floor++;
      }
    }
    return moved;
  }

  /** Relíquias pousadas no portão, com a gravidade a apontar para ele, saem. @returns {number} */
  function exitRelics(g) {
    const p = g.lv.portal;
    if (!p || p.side !== g.gravity) return 0;
    let out = 0;
    for (const c of p.cells) if (g.cells[c] && g.cells[c].k === 'relic') { g.cells[c] = null; out++; }
    g.got.relic += out;
    return out;
  }

  /** Repõe runas até ao alvo, em pistas sorteadas (na pista da limpeza um dos botões de rodar ficava morto). */
  function rain(g) {
    const loose = g.cells.filter(movable).length;
    const all = lanes(g), slots = all.map((lane) => {
      const s = [];
      for (let j = lane.length - 1; j >= 0 && !g.cells[lane[j]]; j--) s.push(lane[j]);
      return s.reverse();
    });
    for (let need = g.lv.target - loose; need > 0; need--) {
      const open = slots.filter((s) => s.length);
      if (!open.length) break;
      g.cells[g.rng.pick(open).shift()] = piece(g, 'rune', { c: g.rng.int(g.lv.colors) });
    }
  }

  const colorAt = (g, i) => (i >= 0 && g.cells[i] && g.cells[i].k === 'rune' ? g.cells[i].c : -1);
  function run(g, i, dr, dc) {
    const col = colorAt(g, i), out = [i];
    let r = Math.floor(i / g.n) + dr, c = (i % g.n) + dc;
    while (colorAt(g, at(g, r, c)) === col) { out.push(at(g, r, c)); r += dr; c += dc; }
    return out;
  }
  function squaresAt(g, i) {
    const col = colorAt(g, i), r = Math.floor(i / g.n), c = i % g.n, out = [];
    for (const [a, b] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
      const q = [at(g, r + a, c + b), at(g, r + a, c + b + 1), at(g, r + a + 1, c + b), at(g, r + a + 1, c + b + 1)];
      if (q.every((x) => colorAt(g, x) === col)) out.push(q);
    }
    return out;
  }
  /** @returns {boolean} true se a runa da casa faz parte de uma linha de 3 ou de um quadrado */
  function matchAt(g, i) {
    if (colorAt(g, i) < 0) return false;
    return run(g, i, 0, 1).length + run(g, i, 0, -1).length > 3 || run(g, i, 1, 0).length + run(g, i, -1, 0).length > 3 || squaresAt(g, i).length > 0;
  }

  /** Grupos a limpar e a especial que cada um cria. @returns {{cells:number[],shape:string,pivot:number,axis:string}[]} */
  function findGroups(g) {
    const marked = new Set();
    for (let i = 0; i < g.cells.length; i++) if (matchAt(g, i)) marked.add(i);
    const out = [], seen = new Set();
    for (const i of marked) {
      if (seen.has(i)) continue;
      const cells = [], stack = [i];
      seen.add(i);
      while (stack.length) {
        const x = stack.pop(), r = Math.floor(x / g.n), c = x % g.n;
        cells.push(x);
        for (const [a, b] of DIRS) {
          const y = at(g, r + a, c + b);
          if (marked.has(y) && !seen.has(y) && colorAt(g, y) === colorAt(g, x)) { seen.add(y); stack.push(y); }
        }
      }
      let longest = 0, cross = -1, axis = 'h', square = false;
      for (const x of cells) {
        const h = run(g, x, 0, 1).length + run(g, x, 0, -1).length - 1, v = run(g, x, 1, 0).length + run(g, x, -1, 0).length - 1;
        if (Math.max(h, v) > longest) { longest = Math.max(h, v); axis = h >= v ? 'h' : 'v'; }
        if (h >= 3 && v >= 3) cross = x;
        if (squaresAt(g, x).length) square = true;
      }
      const shape = longest >= 5 ? 'line5' : cross >= 0 ? 'cross' : longest === 4 ? 'line4' : square ? 'square' : 'line3';
      out.push({ cells, shape, pivot: cross >= 0 ? cross : cells[0], axis });
    }
    return out;
  }

  function swapWorks(g, a, b) {
    const p = g.cells[a], q = g.cells[b];
    if (!movable(p) || !movable(q)) return false;
    if (isSpecial(p) || isSpecial(q)) return true;
    if (p.c === q.c) return false;
    g.cells[a] = q; g.cells[b] = p;
    const ok = matchAt(g, a) || matchAt(g, b);
    g.cells[a] = p; g.cells[b] = q;
    return ok;
  }
  /** @returns {number[][]} pares de casas cuja troca vale */
  function validSwaps(g) {
    const out = [];
    for (let i = 0; i < g.cells.length; i++) {
      if (i % g.n < g.n - 1 && swapWorks(g, i, i + 1)) out.push([i, i + 1]);
      if (i + g.n < g.cells.length && swapWorks(g, i, i + g.n)) out.push([i, i + g.n]);
    }
    return out;
  }

  /** Uma vaga de limpeza: aplica golpes e esvazia a fila de especiais apanhadas. */
  function makeWave(g, chain) {
    const w = { popped: [], fx: [], queue: [], hitStones: new Set(), keep: new Set() };
    w.removeRune = (i) => {
      const p = g.cells[i];
      if (p.k === 'rune') { g.got.color[p.c]++; g.score += Math.round(10 * Math.min(5, 1 + chain * 0.5)); }
      g.cells[i] = null; w.popped.push({ i, p });
      if (g.ice[i]) { g.ice[i] = 0; g.got.ice++; g.score += 20; w.fx.push({ t: 'ice', i }); }
    };
    w.stone = (i) => {
      const p = i >= 0 && g.cells[i];
      if (!p || p.k !== 'stone' || w.hitStones.has(i)) return;
      w.hitStones.add(i);
      g.score += 20;
      if (p.hp > 1) { g.cells[i] = Object.assign({}, p, { hp: p.hp - 1 }); w.fx.push({ t: 'crack', i }); }
      else { g.cells[i] = null; g.got.stone++; w.popped.push({ i, p }); w.fx.push({ t: 'break', i }); }
    };
    w.hit = (i) => {
      const p = i >= 0 && g.cells[i];
      if (!p || w.keep.has(i)) return;
      if (p.k === 'rune') w.removeRune(i);
      else if (p.k === 'stone') w.stone(i);
      else if (isSpecial(p)) { w.removeRune(i); w.queue.push({ k: p.k, axis: p.axis, i }); }
    };
    w.drain = () => { while (w.queue.length) fire(g, w, w.queue.shift()); };
    return w;
  }
  const line = (g, i, axis) => Array.from({ length: g.n }, (_, j) => (axis === 'h' ? Math.floor(i / g.n) * g.n + j : j * g.n + (i % g.n)));
  function area(g, i, rad) {
    const r = Math.floor(i / g.n), c = i % g.n, out = [];
    for (let a = -rad; a <= rad; a++) for (let b = -rad; b <= rad; b++) { const x = at(g, r + a, c + b); if (x >= 0) out.push(x); }
    return out;
  }
  function commonColor(g) {
    const count = new Array(g.lv.colors).fill(0);
    g.cells.forEach((p) => p && p.k === 'rune' && count[p.c]++);
    const best = Math.max(...count);
    return best ? count.indexOf(best) : -1;
  }
  /** Alvo do Corvo: por baixo de uma Relíquia, depois Pedra, Gelo, runa pedida e qualquer runa. */
  function ravenTarget(g, from, taken) {
    const dist = (i) => Math.abs(Math.floor(i / g.n) - Math.floor(from / g.n)) + Math.abs((i % g.n) - (from % g.n));
    const [dr, dc] = DIRS[g.gravity], goals = g.lv.goals;
    const under = g.cells.map((p, i) => (p && p.k === 'relic' ? at(g, Math.floor(i / g.n) + dr, (i % g.n) + dc) : -1));
    const tests = [
      (p, i) => under.includes(i) && (p.k === 'rune' || p.k === 'stone'),
      (p) => p.k === 'stone',
      (p, i) => p.k === 'rune' && g.ice[i] > 0,
      (p) => p.k === 'rune' && goals.color && goals.color[p.c] > g.got.color[p.c],
      (p) => p.k === 'rune',
    ];
    for (const test of tests) {
      let best = -1;
      g.cells.forEach((p, i) => { if (p && !taken.has(i) && test(p, i) && (best < 0 || dist(i) < dist(best))) best = i; });
      if (best >= 0) return best;
    }
    return -1;
  }
  function fire(g, w, s) {
    if (s.k === 'lance') { w.fx.push({ t: 'lance', i: s.i, axis: s.axis }); line(g, s.i, s.axis).forEach(w.hit); }
    else if (s.k === 'bomb') { w.fx.push({ t: 'bomb', i: s.i, r: s.r || 1 }); area(g, s.i, s.r || 1).forEach(w.hit); }
    else if (s.k === 'prism') {
      const c = s.color ?? commonColor(g);
      w.fx.push({ t: 'prism', i: s.i });
      g.cells.forEach((p, i) => p && p.k === 'rune' && p.c === c && w.hit(i));
    } else if (s.k === 'raven') {
      const r = Math.floor(s.i / g.n), c = s.i % g.n;
      if (!s.quiet) DIRS.forEach(([a, b]) => w.hit(at(g, r + a, c + b)));
      const to = ravenTarget(g, s.i, w.hitStones);
      if (to < 0) return;
      w.fx.push({ t: 'raven', i: s.i, to });
      w.hit(to);
      if (s.cargo) fire(g, w, { k: s.cargo, axis: s.axis, i: to });
    }
  }
  /** Combinação de duas especiais trocadas; o efeito parte da casa de destino. */
  function combo(g, w, p, q, i) {
    const kinds = [p.k, q.k], has = (k) => kinds.includes(k), axis = p.axis || q.axis || 'h';
    if (kinds[0] === 'prism' && kinds[1] === 'prism') {
      w.fx.push({ t: 'ragnarok', i });
      g.cells.forEach((_, x) => w.hit(x));
    } else if (has('prism')) {
      const k = kinds.find((x) => x !== 'prism'), c = commonColor(g);
      w.fx.push({ t: 'prism', i });
      g.cells.forEach((x, j) => { if (x && x.k === 'rune' && x.c === c) { w.removeRune(j); w.queue.push({ k, axis: j % 2 ? 'h' : 'v', i: j, quiet: true }); } });
    } else if (has('bomb') && has('lance')) {
      const r = Math.floor(i / g.n), c = i % g.n;
      for (const d of [-1, 0, 1]) {
        if (at(g, r + d, c) >= 0) fire(g, w, { k: 'lance', axis: 'h', i: at(g, r + d, c) });
        if (at(g, r, c + d) >= 0) fire(g, w, { k: 'lance', axis: 'v', i: at(g, r, c + d) });
      }
    } else if (kinds[0] === 'lance' && kinds[1] === 'lance') ['h', 'v'].forEach((a) => fire(g, w, { k: 'lance', axis: a, i }));
    else if (kinds[0] === 'bomb' && kinds[1] === 'bomb') fire(g, w, { k: 'bomb', r: 2, i });
    else if (kinds[0] === 'raven' && kinds[1] === 'raven') for (let j = 0; j < 3; j++) fire(g, w, { k: 'raven', i, quiet: j > 0 });
    else fire(g, w, { k: 'raven', i, cargo: kinds.find((x) => x !== 'raven'), axis });
  }

  const snap = (g, kind, extra) => Object.assign({ kind, cells: g.cells.slice(), ice: g.ice.slice(), got: JSON.parse(JSON.stringify(g.got)) }, extra);

  /** Queda, saídas, chuva, matches e limpeza até o altar estabilizar. */
  function resolve(g, ev, hint) {
    for (let chain = 0; chain < 40; chain++) {
      let relics = 0;
      settle(g);
      for (let out = exitRelics(g); out; out = exitRelics(g)) { relics += out; settle(g); }
      rain(g);
      ev.push(snap(g, 'fall', { relics }));
      const groups = findGroups(g);
      if (!groups.length) return;
      clearGroups(g, ev, groups, chain, chain === 0 ? hint : null);
    }
  }
  function clearGroups(g, ev, groups, chain, hint) {
    const w = makeWave(g, chain), born = [];
    for (const gr of groups) {
      const k = SPECIAL_OF[gr.shape];
      if (k) {
        const moved = hint && hint.cells.find((c) => gr.cells.includes(c));
        born.push({ i: moved ?? gr.pivot, k, axis: moved != null ? hint.axis : gr.axis === 'h' ? 'v' : 'h' });
      }
      for (const i of gr.cells) if (g.cells[i] && g.cells[i].k === 'rune') w.removeRune(i);
    }
    for (const gr of groups) for (const i of gr.cells) for (const [a, b] of DIRS) w.stone(at(g, Math.floor(i / g.n) + a, (i % g.n) + b));
    for (const s of born) { g.cells[s.i] = piece(g, s.k, s.k === 'lance' ? { axis: s.axis } : {}); w.keep.add(s.i); }
    w.drain();
    ev.push(snap(g, 'clear', { popped: w.popped, fx: w.fx, chain, born: born.map((s) => s.i) }));
  }

  /** Fecha uma ação: cargas e socorro quando não há trocas. */
  function finish(g, ev) {
    if (!isWon(g) && !validSwaps(g).length) {
      if (g.charges === 0) { g.charges = 1; ev.push(snap(g, 'rescue')); }
      const useful = [1, 2, 3].some((d) => {
        const t = clone(g);
        t.gravity = (t.gravity + d) % 4; settle(t);
        return findGroups(t).length || validSwaps(t).length;
      });
      if (!useful) {
        for (let k = 0; k < 40; k++) {
          const idx = g.cells.map((p, i) => (p && p.k === 'rune' ? i : -1)).filter((i) => i >= 0);
          // Cores novas e não só trocadas de sítio: com poucas runas a mesma mistura pode não ter saída.
          idx.forEach((i) => (g.cells[i] = Object.assign({}, g.cells[i], { c: g.rng.int(g.lv.colors) })));
          if (!findGroups(g).length && validSwaps(g).length) break;
        }
        ev.push(snap(g, 'shuffle'));
        resolve(g, ev, null);
      }
    }
    return ev;
  }
  function spendMove(g) {
    g.moves--;
    if (++g.chargeStep >= CHARGE_EVERY) { g.chargeStep = 0; g.charges = Math.min(MAX_CHARGES, g.charges + 1); }
  }

  /**
   * Troca duas peças vizinhas.
   * @returns {object[]|null} acontecimentos para a vista, ou null se a troca não vale.
   */
  function swap(g, a, b) {
    if (g.moves <= 0 || !swapWorks(g, a, b)) return null;
    const p = g.cells[a], q = g.cells[b], ev = [], axis = Math.abs(a - b) === 1 ? 'h' : 'v';
    spendMove(g);
    g.cells[a] = q; g.cells[b] = p;
    ev.push(snap(g, 'swap'));
    if (isSpecial(p) || isSpecial(q)) {
      const w = makeWave(g, 0);
      if (isSpecial(p) && isSpecial(q)) {
        w.removeRune(a); w.removeRune(b);
        combo(g, w, p, q, b);
      } else {
        const i = isSpecial(p) ? b : a, s = g.cells[i], other = isSpecial(p) ? q : p;
        w.removeRune(i);
        fire(g, w, { k: s.k, axis: s.axis, i, color: s.k === 'prism' ? other.c : undefined });
      }
      w.drain();
      ev.push(snap(g, 'clear', { popped: w.popped, fx: w.fx, chain: 0, born: [] }));
    } else {
      const groups = findGroups(g);
      clearGroups(g, ev, groups, 0, { cells: [b, a], axis });
    }
    resolve(g, ev, null);
    return finish(g, ev);
  }

  /** Ativa uma especial no sítio. @returns {object[]|null} */
  function activate(g, i) {
    const p = g.cells[i];
    if (g.moves <= 0 || !isSpecial(p)) return null;
    const ev = [], w = makeWave(g, 0);
    spendMove(g);
    w.hit(i); w.drain();
    ev.push(snap(g, 'clear', { popped: w.popped, fx: w.fx, chain: 0, born: [] }));
    resolve(g, ev, null);
    return finish(g, ev);
  }

  /** @returns {boolean} true se rodar para essa gravidade muda alguma coisa */
  function canRotate(g, dir) {
    if (g.charges <= 0) return false;
    const t = clone(g);
    t.gravity = (g.gravity + dir + 4) % 4;
    return settle(t) > 0 || exitRelics(t) > 0;
  }
  /**
   * Roda o altar 90° e gasta uma carga.
   * @param {object} g Partida. @param {number} dir 1 ou -1 (passo na lista de gravidades).
   * @returns {object[]|null}
   */
  function rotate(g, dir) {
    if (!canRotate(g, dir)) return null;
    g.charges--;
    g.gravity = (g.gravity + dir + 4) % 4;
    const ev = [];
    resolve(g, ev, null);
    return finish(g, ev);
  }

  /** Objetivos com o que falta. @returns {{k:string,c?:number,left:number}[]} */
  function goalsLeft(g) {
    const t = g.lv.goals, out = [];
    (t.color || []).forEach((n, c) => n && out.push({ k: 'color', c, left: Math.max(0, n - g.got.color[c]) }));
    for (const k of ['stone', 'ice', 'relic']) if (t[k]) out.push({ k, left: Math.max(0, t[k] - g.got[k]) });
    return out;
  }
  const isWon = (g) => goalsLeft(g).every((x) => x.left === 0);

  const api = { DIRS, newGame, swap, activate, rotate, canRotate, validSwaps, swapWorks, goalsLeft, isWon, isSpecial, isFixed, movable, clone, findGroups, settle };
  root.AvaLogic = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
