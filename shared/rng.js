// Gerador pseudoaleatório com semente (mulberry32): os níveis têm de sair iguais em todos os
// telemóveis, por isso o desenho dos níveis nunca usa Math.random().
(function (root) {
  /** @param {number} seed @returns {{next:()=>number,int:(n:number)=>number,pick:Function,shuffle:Function,state:number}} */
  function makeRng(seed) {
    const rng = {
      state: seed >>> 0,
      next() {
        rng.state = (rng.state + 0x6d2b79f5) >>> 0;
        let t = rng.state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      },
      int: (n) => Math.floor(rng.next() * n),
      pick: (list) => list[rng.int(list.length)],
      shuffle(list) {
        for (let i = list.length - 1; i > 0; i--) {
          const j = rng.int(i + 1);
          [list[i], list[j]] = [list[j], list[i]];
        }
        return list;
      },
    };
    return rng;
  }
  root.makeRng = makeRng;
  if (typeof module !== 'undefined') module.exports = { makeRng };
})(typeof window !== 'undefined' ? window : globalThis);
