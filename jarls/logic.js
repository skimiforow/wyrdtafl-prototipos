// Jarls: regras puras. Um jarl por linha, por coluna e por clã; dois jarls nunca se tocam, nem na diagonal.
// Nível: { n, clans:[clã de cada casa], solution:[casa do jarl de cada linha] }
(function (root) {
  const touch = (n, a, b) => Math.abs((a % n) - (b % n)) <= 1 && Math.abs(Math.floor(a / n) - Math.floor(b / n)) <= 1;
  /** true se dois jarls não podem existir ao mesmo tempo nestas casas. */
  const clash = (lv, a, b) => a !== b && (a % lv.n === b % lv.n || Math.floor(a / lv.n) === Math.floor(b / lv.n) || lv.clans[a] === lv.clans[b] || touch(lv.n, a, b));
  /** Linhas, colunas e clãs. @returns {number[][]} */
  function units(lv) {
    const n = lv.n, out = Array.from({ length: n * 3 }, () => []);
    for (let c = 0; c < n * n; c++) { out[Math.floor(c / n)].push(c); out[n + (c % n)].push(c); out[2 * n + lv.clans[c]].push(c); }
    return out;
  }
  /** Jarls em conflito. @param {number[]} placed Casas com jarl. @returns {Set<number>} */
  const conflicts = (lv, placed) => new Set(placed.filter((a) => placed.some((b) => clash(lv, a, b))));
  const isWon = (lv, placed) => placed.length === lv.n && conflicts(lv, placed).size === 0;

  /**
   * Próxima conclusão certa, sem adivinhar: um jarl obrigatório, ou uma casa que não o pode ter porque
   * deixava alguma linha, coluna ou clã sem lugar.
   * @param {Set<number>} open Casas ainda possíveis. @param {number[]} placed Jarls já postos.
   * @returns {{c:number,jarl:boolean}|null}
   */
  function deduce(lv, open, placed, all = units(lv)) {
    const todo = all.filter((u) => !u.some((c) => placed.includes(c)));
    for (const u of todo) { const left = u.filter((c) => open.has(c)); if (left.length === 1) return { c: left[0], jarl: true }; }
    for (const c of open) for (const u of todo) if (!u.includes(c) && u.every((x) => !open.has(x) || clash(lv, c, x))) return { c, jarl: false };
    return null;
  }
  /** Casas possíveis depois de pôr estes jarls. @returns {Set<number>} */
  const openCells = (lv, placed) => new Set([...Array(lv.n * lv.n).keys()].filter((c) => !placed.includes(c) && !placed.some((p) => clash(lv, p, c))));
  /** Resolve só por dedução. @returns {{solved:boolean,steps:number,placed:number[],open:Set<number>}} */
  function solveByLogic(lv) {
    const placed = [], all = units(lv), open = openCells(lv, placed);
    let steps = 0;
    for (let s = deduce(lv, open, placed, all); s; s = deduce(lv, open, placed, all)) {
      steps++; open.delete(s.c);
      if (s.jarl) { placed.push(s.c); for (const x of [...open]) if (clash(lv, s.c, x)) open.delete(x); }
    }
    return { solved: isWon(lv, placed), steps, placed, open };
  }
  /** Soluções por força bruta, linha a linha. @returns {number[][]} */
  function solutions(lv, limit = 2) {
    const out = [], placed = [];
    (function go(r) {
      if (out.length >= limit) return;
      if (r === lv.n) { out.push(placed.slice()); return; }
      for (let x = 0; x < lv.n; x++) { const c = r * lv.n + x; if (!placed.some((p) => clash(lv, p, c))) { placed.push(c); go(r + 1); placed.pop(); } }
    })(0);
    return out;
  }
  const api = { clash, conflicts, isWon, deduce, openCells, solveByLogic, solutions };
  root.JarlsLogic = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
