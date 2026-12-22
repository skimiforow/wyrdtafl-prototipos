// Drakkar no Fiorde: regras puras. O barco desliza até bater em algo.
// Nível: { n, start, port, rocks:[casas], runes:[casas], currents:{casa:direção}, whirls:[a,b]|null, best }
// Direções: 0 cima, 1 direita, 2 baixo, 3 esquerda.
(function (root) {
  const STEP = [[-1, 0], [0, 1], [1, 0], [0, -1]];
  /**
   * Desliza numa direção.
   * @param {object} lv Nível. @param {{at:number,got:number}} s Casa do barco e máscara das runas apanhadas.
   * @param {number} dir Direção.
   * @returns {{at:number,got:number,path:{c:number,dir:number,jump:boolean}[],won:boolean}|null} null se não se mexe.
   */
  function slide(lv, s, dir) {
    let at = s.at, got = s.got;
    const path = [], all = (1 << lv.runes.length) - 1, seen = new Set();
    for (;;) {
      const r = Math.floor(at / lv.n) + STEP[dir][0], x = (at % lv.n) + STEP[dir][1], to = r * lv.n + x;
      if (r < 0 || x < 0 || r >= lv.n || x >= lv.n || lv.rocks.includes(to)) break;
      at = to; path.push({ c: at, dir, jump: false });
      const k = lv.runes.indexOf(at);
      if (k >= 0) got |= 1 << k;
      // O porto só abre com todas as runas; até lá o barco passa por cima.
      if (at === lv.port && got === all) return { at, got, path, won: true };
      if (lv.whirls && lv.whirls.includes(at)) { at = lv.whirls[lv.whirls[0] === at ? 1 : 0]; path.push({ c: at, dir, jump: true }); }
      if (lv.currents[at] != null) dir = lv.currents[at];
      const key = at + '|' + dir + '|' + got;
      if (seen.has(key)) return null; // correntes em círculo: a jogada não vale
      seen.add(key);
    }
    return path.length ? { at, got, path, won: false } : null;
  }
  /** Caminho mais curto a partir de um estado. @returns {{moves:number[]|null,states:number}} moves=null se já não se chega ao porto */
  function solve(lv, from = { at: lv.start, got: 0 }) {
    const id = (s) => s.at * 16 + s.got, seen = new Map([[id(from), null]]);
    let layer = [from];
    while (layer.length) {
      const next = [];
      for (const s of layer) for (let d = 0; d < 4; d++) {
        const t = slide(lv, s, d);
        if (!t || (!t.won && seen.has(id(t)))) continue;
        if (t.won) {
          const moves = [d];
          for (let p = seen.get(id(s)); p; p = seen.get(p.from)) moves.unshift(p.d);
          return { moves, states: seen.size };
        }
        seen.set(id(t), { from: id(s), d }); next.push(t);
      }
      layer = next;
    }
    return { moves: null, states: seen.size };
  }
  const api = { STEP, slide, solve };
  root.DrakkarLogic = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
