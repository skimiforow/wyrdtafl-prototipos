// Jarls: ecrã e toque, em 3D. As regras vivem em logic.js.
import * as THREE from '../shared/vendor/three.min.js?v=4';
import { createTable, commonBatches, sorry, calm } from '../shared/altar/table.js?v=12';
import { loft, roundPoly, radial, merge, tint, bar } from '../shared/altar/geometry.js?v=12';
import { GOLD, box } from '../shared/altar/shapes.js?v=12';
import { canvas, image } from '../shared/altar/textures.js?v=12';

const J = JarlsLogic, { sound, buzz } = Wyrd, ui = UI.mount('jarls', [{ id: 'clear', label: 'Recomeçar', icon: 'reroll' }, { id: 'hint', label: 'Dica', icon: 'flame' }]);
const ses = Wyrd.session('jarls'), log = ses.log, clock = UI.timer(), $ = (id) => document.getElementById(id);
const COLORS = ['#d8492b', '#2f7fd6', '#f0b92a', '#3fa14c', '#9a4fc4', '#ece3cc', '#7d5535', '#1fb0a2', '#ee7fa2'].map((c) => new THREE.Color(c));
const TIPS = {
  1: 'Um jarl em cada linha, cada coluna e cada cor. Toca uma vez para riscar a casa, outra para pôr o jarl.',
  2: 'Dois jarls nunca se tocam, nem na diagonal.', 3: 'Começa pela cor com menos casas.', 4: 'Arrasta para riscar várias casas.',
};

/** Jarl em ferro e ouro: ombros, elmo com crista e viseira. */
function jarlMetal() {
  const steel = [.42, .46, .52], pale = [.7, .75, .82];
  const dome = new THREE.LatheGeometry([[0.27, 0.42], [0.275, 0.5], [0.255, 0.6], [0.2, 0.71], [0.11, 0.79], [0, 0.82]].map((p) => new THREE.Vector2(...p)), 32);
  const ring = (r, t, y, c) => tint(new THREE.TorusGeometry(r, t, 10, 36).rotateX(Math.PI / 2).translate(0, y, 0), c), eye = (s) => tint(new THREE.TorusGeometry(0.075, 0.022, 8, 20).rotateY(s * 0.35).translate(s * 0.095, 0.43, 0.245), GOLD);
  const crest = tint(new THREE.TorusGeometry(0.3, 0.04, 8, 24, Math.PI).rotateY(Math.PI / 2).scale(1, 1.05, 0.95).translate(0, 0.5, 0), [1, .78, .36]);
  return merge([loft(radial(() => 0.43, 40), [{ o: 0.04, y: 0, c: [.2, .12, .04] }, { y: 0.05, c: GOLD }, { o: 0.02, y: 0.1, c: [1, .8, .42] }, { o: 0.07, y: 0.11, c: [.3, .2, .08] }, { o: 0.1, y: 0.2, c: steel }, { o: 0.2, y: 0.29, c: pale }]), tint(dome, steel), ring(0.275, 0.04, 0.47, GOLD), crest, eye(1), eye(-1),
    bar(0, 0, 0, 0.12, 0.028, [{ y: 0, c: GOLD }, { y: 0.05, c: [1, .85, .5] }]).rotateX(Math.PI / 2 - 0.1).translate(0, 0.48, 0.27), ...[-1, 1].map((s) => tint(new THREE.SphereGeometry(0.06, 14, 10).translate(s * 0.27, 0.54, 0), GOLD))]);
}
/** Partes sem brilho: rosto, barba entrançada, chifres e capa. */
function jarlSoft() {
  const horn = (s) => {
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(s * 0.27, 0.54, 0), new THREE.Vector3(s * 0.5, 0.56, 0), new THREE.Vector3(s * 0.45, 0.92, -0.02)), g = new THREE.TubeGeometry(curve, 14, 0.062, 10), p = g.attributes.position, c = new THREE.Vector3(), col = new Float32Array(p.count * 3);
    // Afina do pé para a ponta, que fica escura.
    for (let i = 0; i < p.count; i++) { const t = Math.floor(i / 11) / 14, k = 1 - t * 0.9; curve.getPointAt(t, c); p.setXYZ(i, c.x + (p.getX(i) - c.x) * k, c.y + (p.getY(i) - c.y) * k, c.z + (p.getZ(i) - c.z) * k); col.set([.95 - t * .55, .86 - t * .6, .66 - t * .5], i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
  };
  const beard = (x, z, r, h, y) => tint(new THREE.ConeGeometry(r, h, 12).rotateX(Math.PI - 0.5).translate(x, y, z), [.78, .27, .05]);
  return merge([tint(new THREE.SphereGeometry(0.22, 22, 14).translate(0, 0.4, 0.03), [.86, .56, .4]), beard(0, 0.27, 0.12, 0.3, 0.25), beard(0.11, 0.23, 0.09, 0.24, 0.29), beard(-0.11, 0.23, 0.09, 0.24, 0.29), tint(new THREE.SphereGeometry(0.17, 18, 12).scale(1.1, 0.75, 0.6).translate(0, 0.33, 0.2), [.7, .22, .04]), horn(1), horn(-1)]);
}

async function start() {
  const table = await createTable(ui, { pitch: 1.0, tiles: false }), { fx, put, at, tween } = table;
  commonBatches(table);
  // A cor vem do clã; a textura só dá relevo e nós entalhados, por isso trabalha-se em cinzento muito claro.
  const cell = await image('tile/cell_empty'), carve = canvas(192, 192, (x) => { if (cell) { x.filter = 'grayscale(1) brightness(3.1) contrast(1.15)'; x.drawImage(cell, 14, 14, 164, 164, 0, 0, 192, 192); x.filter = 'none'; } x.fillStyle = cell ? '#ffffff55' : '#eee'; x.fillRect(0, 0, 192, 192); });
  table.batch('slab', loft(roundPoly(box(0.492), 0.05, 4), [{ y: 0, c: 0.3 }, { y: 0.1, c: 0.72 }, { o: 0.02, y: 0.145, c: 1.25 }, { o: 0.05, y: 0.16, c: 1.1, cut: true }, { o: 0.055, y: 0.16, c: 1 }]), new THREE.MeshStandardMaterial({ map: carve, bumpMap: carve, bumpScale: 2.2, vertexColors: true, roughness: 0.36, envMapIntensity: 0.9 }));
  table.batch('ridge', bar(-0.5, 0, 0.5, 0, 0.052, [{ y: 0.02, c: [.06, .06, .08] }, { y: 0.2, c: [.2, .21, .25] }, { o: 0.012, y: 0.235, c: [.75, .5, .2] }, { o: 0.03, y: 0.25, c: [1, .76, .36] }]), table.metal, 0, 200);
  const cutX = merge([bar(-0.17, -0.17, 0.17, 0.17, 0.042, [{ y: 0.162, c: 1 }, { y: 0.168, c: 1 }]), bar(-0.17, 0.17, 0.17, -0.17, 0.042, [{ y: 0.162, c: 1 }, { y: 0.168, c: 1 }])]);
  table.batch('mark', cutX, new THREE.MeshBasicMaterial({ color: '#1a0f08', transparent: true, opacity: 0.82 }), 3); table.batch('auto', cutX, new THREE.MeshBasicMaterial({ color: '#1a0f08', transparent: true, opacity: 0.34 }), 3);
  table.batch('jarl', jarlMetal(), table.metal); table.batch('soft', jarlSoft(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 }));
  let n, lv, state = [], born = [], won, paint = null, bad = new Set(), open = new Set(), placed = [], hint = { c: -1, t: 0 }, wave = -1, entry = 0, ridges = [], done = new Set(); const tone = new THREE.Color();

  /** Abre um nível. @param {number} k Número do nível (depois do último, a lista repete-se). */
  function load(k) {
    n = k; lv = JARLS_LEVELS[(k - 1) % JARLS_LEVELS.length]; won = false; paint = null; wave = -1; hint.c = -1; entry = performance.now();
    state = new Array(lv.n * lv.n).fill(0); born = state.map(() => 0); ridges = [];
    // Muros de ferro entre clãs: a divisão lê-se mesmo sem distinguir as cores.
    state.forEach((_, c) => { const x = c % lv.n, y = Math.floor(c / lv.n); if (x < lv.n - 1 && lv.clans[c + 1] !== lv.clans[c]) ridges.push([c, 0.5, 0, Math.PI / 2]); if (y < lv.n - 1 && lv.clans[c + lv.n] !== lv.clans[c]) ridges.push([c, 0, 0.5, 0]); });
    table.open(lv.n); ui.title(ses.title(k)); ui.tip(TIPS[k] || ''); ui.rival(k); clock.restart(); ui.clock(clock.seconds); update(); tween(1100, () => {});
  }
  const jarls = () => state.map((v, c) => (v === 2 ? c : -1)).filter((c) => c >= 0);
  function update() { placed = jarls(); bad = J.conflicts(lv, placed); done = new Set(placed.filter((c) => !bad.has(c)).map((c) => lv.clans[c])); open = J.openCells(lv, placed); table.redraw(); }
  function set(c, v, hinted) {
    state[c] = v; born[c] = performance.now(); if (hinted) hint = { c, t: born[c] }; update(); tween(420, () => {});
    const [x, z] = at(c), wrong = v === 2 && bad.size;
    if (v === 2) { setTimeout(() => { fx.ring(x, z, 0.9, wrong ? '#ff3a20' : '#ffc35a', 380); for (let i = 0; i < 4; i++) fx.dust(x, z); fx.sparkle(x, z, wrong ? '#ff5a30' : '#ffcf6a', 7, 0.8); table.shake(wrong ? 0.07 : 0.035); }, calm ? 0 : 190); sound.play('stone', 0.5); if (wrong) sound.no(); else sound.step(4 + placed.length); }
    else sound.play('pick', 0.35);
    buzz(v === 2 ? 14 : 5);
    if (J.isWon(lv, placed)) finish();
  }
  function finish() {
    won = true; paint = null; clock.stop(); sound.play('horn', 0.35);
    tween(1000, (t) => { wave = t; }).then(() => { wave = -1; }); placed.forEach((c, i) => setTimeout(() => { fx.sparkle(...at(c), '#ffd76a', 9, 1.1); fx.ring(...at(c), 1, '#ffb84a', 420); }, 150 + i * 80));
    UI.victory(ses, 'jarls', n, UI.timed(clock), { title: 'Os clãs têm chefe', text: '', load, delay: 1250 });
  }

  table.onDraw = (now) => {
    const lift = (c) => { if (calm) return 0; const t = (now - entry - (c % lv.n) * 30 - Math.floor(c / lv.n) * 40) / 380; return t >= 1 ? 0 : t < 0 ? -1.2 : -1.2 * Math.pow(1 - t, 3); };
    state.forEach((v, c) => {
      const [x, z] = at(c), wrong = bad.has(c), lit = c === hint.c && now - hint.t < 2600 ? 0.3 + 0.2 * Math.sin(now / 120) : 0;
      tone.copy(COLORS[lv.clans[c]]).multiplyScalar(1 + lit + ((c % lv.n) + Math.floor(c / lv.n)) % 2 * 0.06); if (wrong) tone.lerp(new THREE.Color(1.3, 0.05, 0.02), 0.55 + 0.25 * Math.sin(now / 130));
      // Clãs já com chefe escurecem: o olho vai para os que faltam.
      if (!won && !wrong && done.has(lv.clans[c])) tone.multiplyScalar(0.5);
      put('slab', x, z, { y: lift(c), tone });
      if (v === 1) put('mark', x, z, { s: Math.min(1, 0.5 + (now - born[c]) / 200) }); else if (!v && placed.length && !open.has(c)) put('auto', x, z, { s: 0.62 });
      if (v !== 2) return;
      const k = calm ? 1 : Math.min(1, (now - born[c]) / 200), after = Math.min(1, Math.max(0, (now - born[c] - 200) / 200)), flat = calm ? 0 : 0.16 * Math.sin(after * Math.PI), i = placed.indexOf(c), hop = wave < 0 ? 0 : Math.max(0, Math.sin(Math.min(1, Math.max(0, wave * 1.7 - i * 0.09)) * Math.PI)) * 0.45, y = 0.155 + 1.6 * (1 - k * k) + hop, jig = wrong ? Math.sin(now / 30) * 0.02 : 0;
      put('shadow', x + 0.09, z + 0.05, { y: 0.17, s: 1.2 });
      const o = { y, s: 1, sx: 1 + flat, sz: 1 + flat, sy: 1 - flat * 1.3, turn: Math.sin(now / 1300 + c) * 0.09 }; put('jarl', x + jig, z, o); put('soft', x + jig, z, o);
    });
    for (const [c, dx, dz, turn] of ridges) { const [x, z] = at(c); put('ridge', x + dx, z + dz, { turn, y: lift(c) }); }
  };

  const cv = table.canvas;
  cv.addEventListener('pointerdown', (e) => { const c = table.cellAt(e.clientX, e.clientY); if (won || !e.isPrimary || c < 0) return; const v = (state[c] + 1) % 3; cv.setPointerCapture(e.pointerId); paint = { v, from: c }; set(c, v); });
  // Arrastar só risca casas vazias: pôr jarls por arrasto seria quase sempre engano.
  cv.addEventListener('pointermove', (e) => { if (!paint || paint.v !== 1 || !e.isPrimary) return; const c = table.cellAt(e.clientX, e.clientY); if (c >= 0 && c !== paint.from && !state[c]) set(c, 1); });
  for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, () => { paint = null; });
  // Recomeçar é uma tentativa nova: o tempo e as dicas também voltam a zero. O registo do teste continua a somar tudo.
  $('clear').onclick = () => { if (!won) { clock.restart(); state.fill(0); update(); } };
  $('hint').onclick = () => {
    if (won) return;
    log.bump('hints'); clock.hint(); ui.hitClock();
    const wrong = jarls().find((c) => !lv.solution.includes(c));
    if (wrong != null) return set(wrong, 1, true);
    // Avança a dedução até ao próximo jarl certo: dizer só "aqui não" ajudava pouco.
    const now = jarls(), free = J.openCells(lv, now); let s = J.deduce(lv, free, now);
    while (s && !s.jarl) { free.delete(s.c); s = J.deduce(lv, free, now); }
    set(s ? s.c : lv.solution.find((c) => state[c] !== 2), 2, true);
  };
  load(ses.first);
  window.__test = { get level() { return lv; }, point: (c) => table.point(c, 0.16), stats: table.stats };
}
start().catch((e) => sorry(ui, e));
