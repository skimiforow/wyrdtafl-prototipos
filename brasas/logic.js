// Brasas e Geada: regras puras. Casa: 0 vazia, 1 brasa, 2 geada.
// Nível: { n, givens:{casa:valor}, links:[[a,b,iguais]], eyes:{casa:brasas à volta}, solution:[...] }
(function (root) {
  const around = (n, c) => {
    const x = c % n, y = Math.floor(c / n), out = [];
    if (y > 0) out.push(c - n);
    if (x < n - 1) out.push(c + 1);
    if (y < n - 1) out.push(c + n);
    if (x > 0) out.push(c - 1);
    return out;
  };
  /** Casas de cada linha e depois de cada coluna. @returns {number[][]} */
  function lines(n) {
    const out = [];
    for (let i = 0; i < n; i++) out.push(Array.from({ length: n }, (_, j) => i * n + j));
    for (let i = 0; i < n; i++) out.push(Array.from({ length: n }, (_, j) => j * n + i));
    return out;
  }

  /**
   * Casas que quebram alguma regra (a grelha pode estar incompleta).
   * @param {object} lv Nível. @param {number[]} grid Valores. @returns {Set<number>}
   */
  function violations(lv, grid) {
    const bad = new Set(), n = lv.n;
    for (const line of lines(n)) {
      for (const v of [1, 2]) {
        const same = line.filter((c) => grid[c] === v);
        if (same.length > n / 2) same.forEach((c) => bad.add(c));
      }
      for (let i = 0; i + 2 < n; i++) {
        const t = [line[i], line[i + 1], line[i + 2]];
        if (grid[t[0]] && grid[t[0]] === grid[t[1]] && grid[t[1]] === grid[t[2]]) t.forEach((c) => bad.add(c));
      }
    }
    for (const [a, b, same] of lv.links) if (grid[a] && grid[b] && (grid[a] === grid[b]) !== same) { bad.add(a); bad.add(b); }
    for (const k in lv.eyes) {
      const near = around(n, +k), fire = near.filter((c) => grid[c] === 1).length, open = near.filter((c) => !grid[c]).length;
      if (fire > lv.eyes[k] || fire + open < lv.eyes[k]) bad.add(+k);
    }
    return bad;
  }
  const isWon = (lv, grid) => grid.every(Boolean) && violations(lv, grid).size === 0;

  /**
   * Próxima casa que se consegue deduzir, sem adivinhar.
   * Primeiro a dedução simples (um dos valores quebra logo uma regra); se `deep`, também a de linha
   * (só um valor serve em todas as maneiras de acabar a linha).
   * @returns {{c:number,v:number,deep:boolean}|null}
   */
  function deduce(lv, grid, deep) {
    for (let c = 0; c < grid.length; c++) {
      if (grid[c]) continue;
      for (const v of [1, 2]) {
        grid[c] = v;
        const broken = violations(lv, grid).size > 0;
        grid[c] = 0;
        if (broken) return { c, v: 3 - v, deep: false };
      }
    }
    if (!deep) return null;
    for (const line of lines(lv.n)) {
      const open = line.filter((c) => !grid[c]);
      if (!open.length) continue;
      const seen = open.map(() => 0);
      for (let m = 0; m < 1 << open.length; m++) {
        open.forEach((c, i) => (grid[c] = (m >> i) & 1 ? 1 : 2));
        if (!violations(lv, grid).size) open.forEach((c, i) => (seen[i] |= grid[c]));
      }
      open.forEach((c) => (grid[c] = 0));
      const i = seen.findIndex((s) => s === 1 || s === 2);
      if (i >= 0) return { c: open[i], v: seen[i], deep: true };
    }
    return null;
  }
  const startGrid = (lv) => Array.from({ length: lv.n * lv.n }, (_, c) => lv.givens[c] || 0);
  /** Resolve só por dedução. @returns {{solved:boolean,deep:number}} nº de deduções de linha usadas */
  function solveByLogic(lv, deep) {
    const grid = startGrid(lv);
    let hard = 0;
    for (let s = deduce(lv, grid, deep); s; s = deduce(lv, grid, deep)) { grid[s.c] = s.v; if (s.deep) hard++; }
    return { solved: isWon(lv, grid), deep: hard };
  }
  /** Conta soluções por força bruta, para confirmar a unicidade por outra via. @returns {number} */
  function countSolutions(lv, limit = 2) {
    const grid = startGrid(lv);
    let found = 0;
    (function go(c) {
      if (found >= limit) return;
      while (c < grid.length && grid[c]) c++;
      if (c === grid.length) { found++; return; }
      for (const v of [1, 2]) { grid[c] = v; if (!violations(lv, grid).size) go(c + 1); }
      grid[c] = 0;
    })(0);
    return found;
  }
  const api = { around, violations, isWon, deduce, startGrid, solveByLogic, countSolutions };
  root.BrasasLogic = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
