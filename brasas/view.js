// Brasas e Geada: ecrã e toque, em 3D. As regras vivem em logic.js.
import * as THREE from '../shared/vendor/three.min.js?v=4';
import { createTable, commonBatches, numberFace, sorry, calm } from '../shared/altar/table.js?v=12';
import { loft, roundPoly, radial, merge, tint, bar } from '../shared/altar/geometry.js?v=12';
import { GOLD, box, medal, runeBody, enamel } from '../shared/altar/shapes.js?v=12';

const B = BrasasLogic, { sound, buzz } = Wyrd, ui = UI.mount('brasas', [{ id: 'clear', label: 'Recomeçar', icon: 'reroll' }, { id: 'hint', label: 'Dica', icon: 'flame' }]);
const ses = Wyrd.session('brasas'), log = ses.log, clock = UI.timer(), $ = (id) => document.getElementById(id);
const TIPS = {
  1: 'Toca numa casa para pôr fogo; toca outra vez para gelo. Cada linha e coluna leva metade de cada.',
  2: 'Nunca três iguais seguidos.', 3: 'Metade de cada, e nunca três iguais seguidos.',
  5: 'O elo (=) diz que as duas casas são iguais.', 9: 'A cruz (×) diz que as duas casas são diferentes.',
  15: 'O número diz quantas brasas tocam nessa casa, em cruz.',
};
const HEX = Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; return [Math.cos(a) * 0.485, Math.sin(a) * 0.485]; });

/** Chama em relevo: duas línguas de fogo, uma dentro da outra. */
function flame() {
  const tongue = (k, y, h, c1, c2) => {
    const s = new THREE.Shape(); s.moveTo(0, -0.27);
    s.bezierCurveTo(0.2, -0.27, 0.25, -0.08, 0.17, 0.06); s.bezierCurveTo(0.15, 0.1, 0.12, 0.05, 0.1, 0.01); s.bezierCurveTo(0.12, 0.16, 0.04, 0.24, 0.01, 0.33);
    s.bezierCurveTo(-0.02, 0.2, -0.17, 0.12, -0.2, -0.04); s.bezierCurveTo(-0.23, -0.18, -0.14, -0.27, 0, -0.27);
    const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.025, bevelSegments: 3, curveSegments: 10 });
    g.scale(k, k, 1).rotateX(-Math.PI / 2).translate(0, y, k < 1 ? 0.055 : 0);
    // O vértice de cima é mais claro: a chama parece acesa por dentro.
    const p = g.attributes.position, col = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const c = p.getY(i) > y + h * 0.7 ? c2 : c1; col.set(c, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
  };
  return merge([tongue(1, 0.3, 0.05, [.75, .2, .02], [1, .62, .12]), tongue(0.52, 0.36, 0.05, [1, .55, .1], [1, .95, .62])]);
}
/** Floco de neve em relevo: seis braços com farpas. */
function flake() {
  const p = [{ y: 0.3, c: [.3, .6, .8] }, { y: 0.35, c: [.85, .97, 1] }, { o: 0.012, y: 0.37, c: 1.25 }], out = [];
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 2, d = [Math.cos(a), Math.sin(a)], at = (r, t) => [d[0] * r - d[1] * t, d[1] * r + d[0] * t]; out.push(bar(0, 0, ...at(0.31, 0), 0.028, p)); for (const s of [1, -1]) out.push(bar(...at(0.17, 0), ...at(0.255, s * 0.085), 0.021, p)); }
  return merge(out);
}
/** Engaste de ouro e ferro à volta das casas dadas, que não se podem mudar. */
function socket() {
  const out = [];
  for (let i = 0; i < 4; i++) out.push(bar(-0.47, -0.47, 0.47, -0.47, 0.036, [{ y: 0, c: [.3, .18, .06] }, { y: 0.17, c: GOLD }, { o: 0.014, y: 0.2, c: [1, .82, .46] }]).rotateY((i * Math.PI) / 2));
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) out.push(loft(radial(() => 0.085, 16), [{ y: 0, c: 0.12 }, { y: 0.24, c: [.4, .43, .48] }, { o: 0.03, y: 0.28, c: [.8, .84, .9] }]).translate(a * 0.45, 0, b * 0.45));
  return merge(out);
}

async function start() {
  const table = await createTable(ui), { fx, put, at, tween } = table;
  commonBatches(table);
  table.batch('fire', runeBody({ c: roundPoly(box(0.405), 0.1), b: 0.8 }), enamel({ color: '#d8330f', emissive: '#ff4a10', emissiveIntensity: 0.12 }));
  table.batch('frost', runeBody({ c: roundPoly(HEX, 0.08), b: 0.8 }), enamel({ color: '#3f9fe0', roughness: 0.1, envMapIntensity: 1.5 }));
  const glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  table.batch('flame', flame(), glow); table.batch('flake', flake(), glow);
  table.batch('socket', socket(), table.metal); table.batch('coin', medal(), table.metal);
  const ink = [{ y: 0.24, c: [1, .85, .5] }, { y: 0.31, c: [1, .95, .75] }];
  table.batch('same', merge([bar(-0.2, -0.11, 0.2, -0.11, 0.065, ink), bar(-0.2, 0.11, 0.2, 0.11, 0.065, ink)]), glow); table.batch('diff', merge([bar(-0.18, -0.18, 0.18, 0.18, 0.065, ink), bar(-0.18, 0.18, 0.18, -0.18, 0.065, ink)]), glow);
  let n, lv, grid = [], won, checkTimer, paint = null, bad = new Set(), hint = { c: -1, t: 0 }, faces = [], born = [], wave = -1; const tone = new THREE.Color();

  /** Abre um nível. @param {number} k Número do nível (depois do último, a lista repete-se). */
  function load(k) {
    n = k; lv = BRASAS_LEVELS[(k - 1) % BRASAS_LEVELS.length]; won = false; paint = null; wave = -1;
    table.open(lv.n); ui.title(ses.title(k)); ui.tip(TIPS[k] || ''); ui.rival(k); clock.restart(); ui.clock(clock.seconds);
    faces.forEach((f) => { table.board.remove(f); f.material.map.dispose(); f.material.dispose(); });
    faces = Object.keys(lv.eyes).map((c) => { const map = numberFace(lv.eyes[c]), m = new THREE.Mesh(disc, new THREE.MeshStandardMaterial({ map, roughness: 0.4, emissive: '#fff', emissiveMap: map, emissiveIntensity: 0.2 })), [x, z] = at(+c); m.position.set(x + 0.31, 0.3, z - 0.31); m.scale.setScalar(0.47); table.board.add(m); return m; });
    reset(true);
  }
  const disc = new THREE.CircleGeometry(0.345, 32).rotateX(-Math.PI / 2).translate(0, 0.24, 0);
  function reset(enter) { grid = B.startGrid(lv); const t = performance.now(); born = grid.map((_, c) => (enter && !calm ? t + 120 + (c % lv.n) * 45 + Math.floor(c / lv.n) * 45 : t - 999)); hint.c = -1; tween(900, () => {}); check(); }
  /** Marca erros só depois de uma pausa: a passar de fogo para gelo, o fogo a meio não é um erro. */
  function check() {
    clearTimeout(checkTimer);
    const now = B.violations(lv, grid); bad.forEach((c) => { if (!now.has(c)) bad.delete(c); });
    checkTimer = setTimeout(() => { if (now.size && !won) { bad = now; table.shake(0.03); table.redraw(); } }, 650);
  }
  function set(c, v) {
    grid[c] = v; born[c] = performance.now(); if (hint.c === c) hint.c = -1; check(); tween(320, () => {});
    const [x, z] = at(c);
    if (v === 1) { fx.sparkle(x, z, '#ff8a2a', 9, 0.8); fx.ring(x, z, 0.6, '#ff6a1a', 260); } else if (v === 2) { fx.shatter(x, z, '#a8e4ff', 4, 0.55); fx.ring(x, z, 0.6, '#7fd0ff', 260); } else fx.dust(x, z);
    sound.play(v === 1 ? 'fire' : v === 2 ? 'ice' : 'pick', v === 1 ? 0.3 : 0.35, 1.2); buzz(6);
    if (B.isWon(lv, grid)) finish();
  }
  function finish() {
    won = true; paint = null; clearTimeout(checkTimer); bad.clear(); clock.stop(); sound.play('epic', 0.4);
    const seen = new Set();
    tween(900, (t) => { wave = t * (lv.n * 2 + 2); const d = Math.floor(wave); if (!seen.has(d)) { seen.add(d); grid.forEach((v, c) => { if ((c % lv.n) + Math.floor(c / lv.n) === d) fx.sparkle(...at(c), v === 1 ? '#ffab4a' : '#a8e6ff', 3, 0.9); }); } }).then(() => { wave = -1; });
    UI.victory(ses, 'brasas', n, UI.timed(clock), { title: 'Fogo e gelo em paz', text: '', load, delay: 1050 });
  }

  table.onDraw = (now) => {
    grid.forEach((v, c) => {
      const [x, z] = at(c), given = lv.givens[c], wrong = bad.has(c);
      if (given) put('socket', x, z);
      if (wrong) put('halo', x, z, { y: 0.03, s: 2, tone: tone.setRGB(1.3, 0.08, 0.03).multiplyScalar(0.7 + 0.3 * Math.sin(now / 130)) });
      if (c === hint.c && now - hint.t < 2600) put('halo', x, z, { y: 0.032, s: 2.1, tone: tone.setRGB(1, 0.75, 0.2) });
      if (!v) return;
      // Cai na casa e esmaga um pouco ao assentar.
      const k = Math.min(1, Math.max(0, (now - born[c]) / 280)), up = calm ? 0 : 1.1 * (1 - k * k), flat = calm ? 0 : 0.2 * Math.sin(Math.max(0, k - 0.72) / 0.28 * Math.PI), s = Math.min(1, k * 2.5), d = (c % lv.n) + Math.floor(c / lv.n), w = wave < 0 ? 0 : Math.max(0, 1 - Math.abs(wave - d - 0.6)), y = up + w * 0.45 + (given ? 0.03 : 0), jig = wrong ? Math.sin(now / 28 + c) * 0.015 : 0;
      if (s <= 0) return;
      const o = { y, s, sx: s * (1 + flat) * (given ? 0.95 : 1), sz: s * (1 + flat) * (given ? 0.95 : 1), sy: s * (1 - flat * 1.4), tone: wrong ? 0.8 : 1 + w * 0.5 };
      put('shadow', x + 0.06 + up * 0.2, z + 0.05, { y: 0.02, s: s * 1.25 });
      if (v === 1) { const f = 0.8 + 0.2 * Math.sin(now / 150 + c * 2.1) * Math.sin(now / 97 + c); put('halo', x, z, { y: 0.026, s: 1.75 * s, tone: tone.setRGB(0.75, 0.2, 0.03).multiplyScalar(f) }); put('fire', x + jig, z, o); put('flame', x + jig, z, { ...o, tone: 0.86 + 0.24 * f }); }
      else { put('frost', x + jig, z, o); put('flake', x + jig, z, o); }
    });
    for (const [a, b, same] of lv.links) { const p = at(a), q = at(b), x = (p[0] + q[0]) / 2, z = (p[1] + q[1]) / 2, broken = bad.has(a) && bad.has(b) && (grid[a] === grid[b]) !== !!same;
      // Só um lado preenchido: o outro já se pode deduzir, por isso o sinal acende. Desrespeitado, fica vermelho.
      if (broken) put('halo', x, z, { y: 0.5, s: 1.3, tone: tone.setRGB(1.5, 0.12, 0.04) }); else if (!won && !grid[a] !== !grid[b]) put('halo', x, z, { y: 0.34, s: 1.25, tone: tone.setRGB(1.1, 0.68, 0.18).multiplyScalar(0.75 + 0.25 * Math.sin(now / 380)) });
      put('shadow', x + 0.04, z + 0.04, { y: 0.33, s: 0.62 }); put('coin', x, z, { y: 0.32, s: 0.5 }); put(same ? 'same' : 'diff', x, z, { y: 0.32, s: 0.52 }); }
    for (const c in lv.eyes) { const [x, z] = at(+c); put('coin', x + 0.31, z - 0.31, { y: 0.3, s: 0.47 }); }
  };

  const cv = table.canvas;
  cv.addEventListener('pointerdown', (e) => {
    const c = table.cellAt(e.clientX, e.clientY);
    if (won || !e.isPrimary || c < 0) return;
    if (lv.givens[c]) { sound.no(); return; }
    const v = (grid[c] + 1) % 3; cv.setPointerCapture(e.pointerId); paint = { v, from: c }; set(c, v);
  });
  // Arrastar pinta casas vazias com o mesmo valor; nunca apaga nem troca o que já lá está.
  cv.addEventListener('pointermove', (e) => { if (!paint || !paint.v || !e.isPrimary) return; const c = table.cellAt(e.clientX, e.clientY); if (c >= 0 && c !== paint.from && !grid[c]) set(c, paint.v); });
  for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, () => { paint = null; });
  // Recomeçar é uma tentativa nova: o tempo e as dicas também voltam a zero. O registo do teste continua a somar tudo.
  $('clear').onclick = () => { if (!won) { clock.restart(); reset(); } };
  $('hint').onclick = () => {
    if (won) return;
    log.bump('hints'); clock.hint(); ui.hitClock();
    // Primeiro corrige um erro, se houver; senão dá a próxima casa que se podia deduzir.
    const wrong = grid.findIndex((v, c) => v && v !== lv.solution[c]), c = wrong >= 0 ? wrong : (B.deduce(lv, grid, true) || { c: grid.indexOf(0) }).c;
    set(c, lv.solution[c]); hint = { c, t: performance.now() };
  };
  load(ses.first);
  window.__test = { get level() { return lv; }, get grid() { return grid; }, point: (c) => table.point(c), stats: table.stats };
}
start().catch((e) => sorry(ui, e));
