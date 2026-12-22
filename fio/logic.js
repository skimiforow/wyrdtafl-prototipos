// Fio das Nornas: regras puras (sem ecrã), usadas pelo jogo, pelo gerador e pelos testes.
// Nível: { w, h, nums:{casa:número}, walls:[[a,b]], ice:[casas], ravens:[a,b]|null,
//          key, gate (casa ou -1), bridge (casa ou -1), solution:[casas] }
(function (root) {
  const adjacent = (lv, a, b) => {
    const dc = Math.abs((a % lv.w) - (b % lv.w));
    const dr = Math.abs(Math.floor(a / lv.w) - Math.floor(b / lv.w));
    return dc + dr === 1;
  };
  const twin = (lv, c) => (lv.ravens ? (lv.ravens[0] === c ? lv.ravens[1] : lv.ravens[1] === c ? lv.ravens[0] : -1) : -1);
  const wallKey = (a, b) => (a < b ? a + '|' + b : b + '|' + a);
  const totalSteps = (lv) => lv.w * lv.h + (lv.bridge >= 0 ? 1 : 0);
  const maxNumber = (lv) => Math.max(...Object.values(lv.nums));

  /** Casas ortogonalmente vizinhas. @returns {number[]} */
  function neighbors(lv, c) {
    const out = [], x = c % lv.w, y = Math.floor(c / lv.w);
    if (y > 0) out.push(c - lv.w);
    if (x < lv.w - 1) out.push(c + 1);
    if (y < lv.h - 1) out.push(c + lv.w);
    if (x > 0) out.push(c - 1);
    return out;
  }

  /**
   * Diz porque é que o fio não pode avançar para uma casa.
   * @param {object} lv Nível. @param {number[]} path Casas já percorridas, por ordem.
   * @param {number} next Casa pretendida.
   * @returns {string} '' se pode; senão o motivo (serve para o aviso no ecrã).
   */
  function blockReason(lv, path, next) {
    if (path.length === 0) return lv.nums[next] === 1 ? '' : 'start';
    const cur = path[path.length - 1];
    const prev = path.length > 1 ? path[path.length - 2] : -1;
    const tw = twin(lv, cur);
    if (tw >= 0 && prev !== tw) return next === tw ? '' : 'raven';
    if (lv.nums[cur] === maxNumber(lv)) return 'end';
    if (!adjacent(lv, cur, next)) return 'far';
    if (lv.wallSet ? lv.wallSet.has(wallKey(cur, next)) : lv.walls.some((w) => wallKey(w[0], w[1]) === wallKey(cur, next))) return 'wall';
    // No gelo e na ponte o fio segue sempre em frente.
    if ((cur === lv.bridge || lv.ice.includes(cur)) && prev >= 0 && next - cur !== cur - prev) return cur === lv.bridge ? 'bridge' : 'ice';
    const first = path.indexOf(next);
    if (first >= 0) {
      if (next !== lv.bridge || path.indexOf(next, first + 1) >= 0) return 'used';
      // A segunda passagem na ponte tem de cruzar a primeira, não repeti-la.
      if (Math.abs(path[first] - path[first - 1]) === Math.abs(next - cur)) return 'used';
    }
    if (next === lv.gate && !path.includes(lv.key)) return 'gate';
    const n = lv.nums[next];
    if (n) {
      let reached = 0;
      for (const c of path) if (lv.nums[c]) reached = lv.nums[c];
      if (n !== reached + 1) return 'order';
    }
    return '';
  }

  /** Avança uma casa; ao entrar num corvo, segue logo para o par. @returns {number[]} novo caminho */
  function step(lv, path, next) {
    const out = path.concat(next);
    const tw = twin(lv, next);
    if (tw >= 0 && path[path.length - 1] !== tw) out.push(tw);
    return out;
  }

  /** @returns {boolean} true se o fio ocupa tudo e acaba no último número */
  const isWon = (lv, path) => path.length === totalSteps(lv) && lv.nums[path[path.length - 1]] === maxNumber(lv);

  /**
   * Procura soluções por pesquisa em profundidade com poda.
   * @param {object} lv Nível. @param {number} limit Pára ao chegar a este número de soluções.
   * @param {number} budget Máximo de nós visitados.
   * @returns {{solutions:number[][],nodes:number,complete:boolean}} complete=false se o orçamento acabou.
   */
  function solve(lv, limit = 2, budget = 400000) {
    const n = lv.w * lv.h, total = totalSteps(lv), last = maxNumber(lv);
    const level = Object.assign({}, lv, { wallSet: new Set(lv.walls.map((w) => wallKey(w[0], w[1]))) });
    const capacity = Array.from({ length: n }, (_, c) => (c === lv.bridge ? 2 : 1));
    const links = Array.from({ length: n }, (_, c) => {
      const l = neighbors(lv, c).filter((x) => !level.wallSet.has(wallKey(c, x)));
      const t = twin(lv, c);
      return t >= 0 && !l.includes(t) ? l.concat(t) : l;
    });
    const solutions = [];
    let nodes = 0;
    const seen = new Int32Array(n);
    let stamp = 0;
    // Condição necessária: tudo o que falta continua ligado à ponta e não há becos a mais.
    function feasible(cur) {
      stamp++;
      const stack = [cur];
      seen[cur] = stamp;
      while (stack.length) for (const x of links[stack.pop()]) if (capacity[x] > 0 && seen[x] !== stamp) { seen[x] = stamp; stack.push(x); }
      for (let c = 0; c < n; c++) {
        if (capacity[c] <= 0) continue;
        if (seen[c] !== stamp) return false;
        let open = 0;
        for (const x of links[c]) if (capacity[x] > 0 || x === cur) open++;
        if (open < (lv.nums[c] === last ? 1 : 2)) return false;
      }
      return true;
    }
    function visit(path) {
      if (solutions.length >= limit || nodes > budget) return;
      nodes++;
      if (path.length === total) { if (isWon(lv, path)) solutions.push(path.slice()); return; }
      const cur = path[path.length - 1];
      if (!feasible(cur)) return;
      for (const x of links[cur]) {
        if (capacity[x] <= 0 || blockReason(level, path, x)) continue;
        if (lv.nums[x] === last && path.length + 1 !== total) continue;
        path.push(x); capacity[x]--;
        visit(path);
        path.pop(); capacity[x]++;
      }
    }
    const start = Number(Object.keys(lv.nums).find((c) => lv.nums[c] === 1));
    capacity[start]--;
    visit([start]);
    return { solutions, nodes, complete: nodes <= budget };
  }

  const api = { adjacent, twin, wallKey, totalSteps, maxNumber, neighbors, blockReason, step, isWon, solve };
  root.FioLogic = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
