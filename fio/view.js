// Fio das Nornas: ecrã e toque, em 3D. As regras vivem em logic.js.
import * as THREE from '../shared/vendor/three.min.js?v=4';
import { createTable, commonBatches, numberFace, sorry, calm } from '../shared/altar/table.js?v=6';
import { loft, roundPoly, merge, tint, bar } from '../shared/altar/geometry.js?v=6';
import { GOLD, box, medal, iceSlab } from '../shared/altar/shapes.js?v=6';
import { canvas } from '../shared/altar/textures.js?v=6';

const L = FioLogic, { sound, buzz } = Wyrd, ui = UI.mount('fio', [{ id: 'clear', label: 'Recomeçar', icon: 'reroll' }, { id: 'hint', label: 'Dica', icon: 'flame' }]);
const ses = Wyrd.session('fio'), log = ses.log, clock = UI.timer(), $ = (id) => document.getElementById(id), say = ui.tip;
const TIPS = {
  1: 'Traça um fio do 1 até ao último número e passa por todas as casas.',
  2: 'Os números seguem-se por ordem. Para voltar atrás, recua com o dedo.',
  3: 'O fio não atravessa os muros.', 6: 'No gelo, o fio segue sempre em frente.',
  10: 'Um corvo leva o fio até ao outro. Continua a partir de lá.',
  15: 'O portão só abre depois de passares pela chave.',
  20: 'Na ponte, o fio passa duas vezes e cruza-se.',
};
const WHY = { start: 'Começa no 1.', wall: 'Há um muro.', ice: 'No gelo, segue em frente.', bridge: 'Na ponte, segue em frente.', gate: 'Falta a chave.', order: 'Falta um número antes deste.', end: 'O último número é o fim do fio.' };
const ROPE_Y = 0.19, ROPE_R = 0.135;

/** Chave de ouro deitada, com o anel, a haste e os dentes. */
function keyShape() {
  const p = [{ y: 0, c: [.5, .3, .1] }, { y: 0.07, c: GOLD }, { o: 0.02, y: 0.1, c: [1, .82, .45] }];
  return merge([tint(new THREE.TorusGeometry(0.13, 0.045, 10, 28).rotateX(Math.PI / 2).translate(-0.22, 0.05, 0), GOLD), tint(new THREE.SphereGeometry(0.05, 12, 8).translate(-0.22, 0.05, 0), [1, .3, .12]), bar(-0.09, 0, 0.36, 0, 0.045, p), bar(0.33, 0, 0.33, 0.17, 0.04, p), bar(0.2, 0, 0.2, 0.13, 0.04, p)]);
}
/** Grade do portão; desce para dentro da pedra quando a chave é apanhada. */
function gateShape() {
  const iron = [{ y: 0, c: [.1, .1, .12] }, { y: 0.3, c: [.34, .36, .4] }, { o: 0.02, y: 0.34, c: [.62, .65, .7] }], out = [];
  for (const k of [-0.27, 0, 0.27]) out.push(bar(-0.36, k, 0.36, k, 0.042, iron), bar(k, -0.36, k, 0.36, 0.042, iron));
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) out.push(loft(roundPoly(box(0.085), 0.03, 3), [{ y: 0, c: 0.15 }, { y: 0.42, c: GOLD }, { o: 0.03, y: 0.47, c: [1, .8, .42] }]).translate(a * 0.4, 0, b * 0.4));
  return merge(out);
}
/** Ponte: tabuado em cruz com quatro postes, para o fio passar por baixo e por cima. */
function bridgeShape() {
  const out = [], plank = (x, z, w, d, c) => out.push(tint(new THREE.BoxGeometry(w, 0.05, d).translate(x, 0.035, z), c));
  for (let i = 0; i < 6; i++) { const t = -0.4 + i * 0.16, c = i % 2 ? [.34, .18, .08] : [.46, .26, .12]; plank(t, 0, 0.135, 0.44, c); if (Math.abs(t) > 0.25) plank(0, t, 0.44, 0.135, c); }
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) out.push(loft(roundPoly(box(0.07), 0.03, 3), [{ y: 0, c: [.2, .1, .04] }, { y: 0.44, c: [.52, .3, .14] }, { o: 0.02, y: 0.47, c: GOLD }, { o: 0.03, y: 0.52, c: [1, .8, .42] }]).translate(a * 0.33, 0, b * 0.33));
  return merge(out);
}

async function start() {
  const table = await createTable(ui), { fx, put, at, tween } = table;
  commonBatches(table);
  table.batch('wall', bar(-0.44, 0, 0.44, 0, 0.075, [{ y: 0, c: [.12, .12, .14] }, { y: 0.3, c: [.36, .38, .43] }, { o: 0.01, y: 0.34, c: GOLD }, { o: 0.03, y: 0.4, c: [1, .82, .45] }, { o: 0.05, y: 0.41, c: GOLD }]), table.metal);
  table.batch('ice', iceSlab(), new THREE.MeshStandardMaterial({ map: table.tex.ice, vertexColors: true, transparent: true, opacity: 0.94, roughness: 0.12, emissive: '#3f9cc4', emissiveIntensity: 0.4, envMapIntensity: 1.4 }));
  table.batch('medal', medal(), table.metal); table.batch('key', keyShape(), table.metal); table.batch('gate', gateShape(), table.metal);
  table.batch('bridge', bridgeShape(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }));
  table.batch('raven', new THREE.CircleGeometry(0.35, 32).rotateX(-Math.PI / 2).translate(0, 0.235, 0), new THREE.MeshStandardMaterial({ map: table.tex.raven, roughness: 0.4, emissive: '#7fb6d0', emissiveIntensity: 0.2 }));
  // Corda de ouro torcida: as riscas na diagonal dão as voltas dos fios.
  const twist = canvas(64, 64, (x) => { x.fillStyle = '#c9842a'; x.fillRect(0, 0, 64, 64); x.lineCap = 'butt'; for (const [c, w, o] of [['#6a3a0c', 9, 0], ['#ffe29a', 9, 20]]) { x.strokeStyle = c; x.lineWidth = w; for (let i = -3; i < 5; i++) { x.beginPath(); x.moveTo(i * 32 + o, -4); x.lineTo(i * 32 + 68 + o, 68); x.stroke(); } } }, true);
  const gold = new THREE.MeshStandardMaterial({ map: twist, bumpMap: twist, bumpScale: 1.6, metalness: 0.45, roughness: 0.34, envMapIntensity: 1.5, emissive: '#ff9a2a', emissiveIntensity: 0.12, emissiveMap: twist });
  const ropes = [], knob = new THREE.Mesh(new THREE.SphereGeometry(ROPE_R * 1.45, 24, 16), new THREE.MeshStandardMaterial({ color: '#ffcf6a', metalness: 0.5, roughness: 0.25, emissive: '#ff9b2e', emissiveIntensity: 0.55 })); table.board.add(knob);
  let faces = [], n, lv = FIO_LEVELS[0], path = [], dragging = false, last = -1, from = null, won = false, demo = 0, pop = { c: -1, t: 0 }, head = 1, gate = 0, wave = -1, amber = new THREE.Color();

  /** Abre um nível. @param {number} k Número do nível (depois do último, a lista repete-se). */
  function load(k) {
    n = k; lv = FIO_LEVELS[(k - 1) % FIO_LEVELS.length]; path = []; won = false; gate = 0; wave = -1; pop.c = -1;
    demo = k === 1 ? performance.now() : 0;
    table.open(lv.w); ui.title(ses.title(k)); say(TIPS[k] || ''); ui.rival(k); clock.restart(); ui.clock(clock.seconds);
    faces.forEach((f) => { table.board.remove(f.mesh); f.mesh.material.map.dispose(); f.lit.dispose(); f.dark.dispose(); f.mesh.material.dispose(); });
    faces = Object.keys(lv.nums).map((c) => {
      const dark = numberFace(lv.nums[c]), lit = numberFace(lv.nums[c], true), mesh = new THREE.Mesh(disc, new THREE.MeshStandardMaterial({ map: dark, roughness: 0.42, emissive: '#fff', emissiveMap: dark, emissiveIntensity: 0.12 }));
      const [x, z] = at(+c); mesh.position.set(x, 0, z); table.board.add(mesh); return { c: +c, mesh, dark, lit };
    });
    rope();
  }
  const disc = new THREE.CircleGeometry(0.345, 36).rotateX(-Math.PI / 2).translate(0, 0.236, 0);

  /** Refaz o tubo do fio. Os cantos arredondam e, na segunda passagem pela ponte, o fio sobe. */
  function rope() {
    ropes.splice(0).forEach((m) => { table.board.remove(m); m.geometry.dispose(); });
    const second = path.lastIndexOf(lv.bridge), over = lv.bridge >= 0 && second !== path.indexOf(lv.bridge) ? second : -1;
    const segs = []; path.forEach((c, i) => { if (!i || !L.adjacent(lv, path[i - 1], c)) segs.push([]); segs[segs.length - 1].push(i); });
    for (const s of segs) {
      const pts = [], add = (x, z, y = ROPE_Y) => pts.push(new THREE.Vector3(x, y, z)), P = (i) => at(path[i]);
      s.forEach((i, j) => {
        const [x, z] = P(i), a = j ? P(i - 1) : null, b = j < s.length - 1 ? P(i + 1) : null, lift = i === over ? 0.34 : 0;
        if (!a && !b) return;
        const e1 = a && [(x + a[0]) / 2, (z + a[1]) / 2], e2 = b && [(x + b[0]) / 2, (z + b[1]) / 2];
        if (!a) { add(x, z); return; }
        if (!b) { const grow = i === path.length - 1 ? head : 1; add(...e1); add(e1[0] + (x - e1[0]) * grow, e1[1] + (z - e1[1]) * grow); return; }
        add(e1[0], e1[1], ROPE_Y + lift * 0.35);
        const straight = Math.abs(a[0] - b[0]) > 1.5 || Math.abs(a[1] - b[1]) > 1.5;
        if (straight) add(x, z, ROPE_Y + lift);
        else for (const t of [0.17, 0.34, 0.5, 0.66, 0.83]) { const q = 1 - t, r = 0, c1 = [e1[0] + (x - e1[0]) * (1 - r) , e1[1] + (z - e1[1]) * (1 - r)], c2 = [e2[0] + (x - e2[0]) * (1 - r), e2[1] + (z - e2[1]) * (1 - r)]; add(q * q * q * e1[0] + 3 * q * q * t * c1[0] + 3 * q * t * t * c2[0] + t * t * t * e2[0], q * q * q * e1[1] + 3 * q * q * t * c1[1] + 3 * q * t * t * c2[1] + t * t * t * e2[1]); }
      });
      if (pts.length < 2 || pts[0].distanceTo(pts[pts.length - 1]) < 0.02 && pts.length < 3) continue;
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'); curve.arcLengthDivisions = pts.length * 8;
      const g = new THREE.TubeGeometry(curve, pts.length * 5, ROPE_R, 12), uv = g.attributes.uv, len = curve.getLength();
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len * 2.4, uv.getY(i) * 2);
      const m = new THREE.Mesh(g, gold); ropes.push(m); table.board.add(m);
    }
    const c = path[path.length - 1]; knob.visible = path.length > 0 && !(c in lv.nums); // numa moeda, a ponta ficaria a tapar o número
    if (path.length) { const [x, z] = at(c), p = path.length > 1 && L.adjacent(lv, path[path.length - 2], c) ? at(path[path.length - 2]) : [x, z], k = 0.5 + head / 2; knob.position.set(p[0] + (x - p[0]) * k, over === path.length - 1 ? ROPE_Y + 0.34 : ROPE_Y, p[1] + (z - p[1]) * k); }
    table.redraw();
  }
  /** O último troço cresce até à casa em vez de aparecer feito. */
  function grow() { if (calm) return rope(); head = 0; const len = path.length; tween(90, (t) => { if (path.length !== len) { head = 1; return; } head = t; rope(); }); }

  table.onDraw = (now) => {
    const seen = new Set(path), hasKey = seen.has(lv.key), bob = Math.sin(now / 420), goal = Math.min(...faces.filter((f) => !seen.has(f.c)).map((f) => lv.nums[f.c]));
    gate += ((hasKey ? 1 : 0) - gate) * 0.16;
    for (const c of lv.ice) put('ice', ...at(c));
    // Casas já percorridas ficam quentes: vê-se num relance o que falta.
    path.forEach((c, i) => { const w = wave < 0 ? 0 : Math.max(0, 1 - Math.abs(i / path.length - wave) * 6); put('halo', ...at(c), { y: 0.025, s: 1.5 + w, tone: amber.setRGB(0.3 + w, 0.15 + w * 0.7, 0.03 + w * 0.3) }); });
    for (const [a, b] of lv.walls) { const [ax, az] = at(a), [bx, bz] = at(b), x = (ax + bx) / 2, z = (az + bz) / 2; put('shadow', x + 0.06, z + 0.03, { y: 0.02, sx: az === bz ? 0.4 : 1.2, sz: az === bz ? 1.2 : 0.4 }); put('wall', x, z, { turn: az === bz ? Math.PI / 2 : 0 }); }
    if (lv.bridge >= 0) put('bridge', ...at(lv.bridge));
    if (lv.gate >= 0) { if (gate < 0.9) put('halo', ...at(lv.gate), { y: 0.03, s: 1.7, tone: amber.setRGB(0.9, 0.24, 0.04).multiplyScalar((1 - gate) * (0.75 + 0.25 * bob)) }); put('gate', ...at(lv.gate), { y: -0.4 * gate }); }
    if (lv.key >= 0 && !hasKey) { const [x, z] = at(lv.key); put('halo', x, z, { y: 0.03, s: 1.7, tone: amber.setRGB(0.85, 0.55, 0.12).multiplyScalar(0.8 + 0.2 * bob) }); put('shadow', x, z, { y: 0.02, s: 0.8 }); put('key', x, z, { y: 0.24 + bob * 0.05, turn: -0.7 + Math.sin(now / 900) * 0.25, tilt: 0.2, s: 1.15 }); }
    for (const c of lv.ravens || []) { const p = at(c); put('halo', ...p, { y: 0.03, s: 1.6, tone: amber.setRGB(0.15, 0.45, 0.7) }); put('shadow', p[0] + 0.05, p[1] + 0.04, { y: 0.02, s: 1.15 }); put('medal', ...p, { y: 0.05 }); put('raven', ...p, { y: 0.05 }); }
    for (const f of faces) {
      const hit = f.c === pop.c ? Math.max(0, 1 - (now - pop.t) / 300) : 0, lit = seen.has(f.c), next = lv.nums[f.c] === goal, y = 0.12 + hit * 0.22 + (next ? 0.03 + 0.03 * bob : 0), s = 0.94 + hit * 0.14 + (next ? 0.06 : 0), [x, z] = at(f.c);
      if (next) put('halo', x, z, { y: 0.03, s: 2.3 + bob * 0.2, tone: amber.setRGB(1.2, 0.72, 0.18).multiplyScalar(0.85 + 0.15 * bob) }); // o próximo número chama a atenção
      put('shadow', x + 0.06, z + 0.05, { y: 0.02, s: 1.2 }); put('medal', x, z, { y, s });
      f.mesh.position.y = y; f.mesh.scale.setScalar(s); const map = lit ? f.lit : f.dark; if (f.mesh.material.map !== map) f.mesh.material.map = f.mesh.material.emissiveMap = map;
      f.mesh.material.emissiveIntensity = lit ? 0.3 : next && !won ? 0.42 + 0.2 * bob : 0.12;
    }
    // No 1.º nível, uma centelha percorre o início da solução até ao primeiro toque.
    if (demo) { const k = ((now - demo) / 420) % 7, i = Math.floor(k), a = at(lv.solution[i]), b = at(lv.solution[i + 1]), f = k - i, x = a[0] + (b[0] - a[0]) * f, z = a[1] + (b[1] - a[1]) * f; put('halo', x, z, { y: 0.45, s: 1.1, tone: amber.setRGB(1.4, 1.1, 0.6) }); table.redraw(); }
    if (path.length && !won) put('halo', knob.position.x, knob.position.z, { y: 0.34, s: 1.05 + bob * 0.08, tone: amber.setRGB(0.8, 0.48, 0.14) });
  };

  /** Corta o fio; nunca o deixa parado num corvo de entrada, porque daí não se pode sair. */
  function cut(len) {
    path = path.slice(0, len);
    const c = path[path.length - 1], t = L.twin(lv, c ?? -1);
    if (t >= 0 && path[path.length - 2] !== t) path.pop();
  }
  /** Festeja o que há na casa acabada de alcançar. */
  function reach(before) {
    const c = path[path.length - 1], [x, z] = at(c), prev = path[path.length - 2];
    fx.sparkle(x, z, '#ffc35a', 2, 0.5);
    if (c in lv.nums) { pop = { c, t: performance.now() }; fx.ring(x, z, 0.75, '#ffb84a', 380); sound.play('put1', 0.4, 1 + lv.nums[c] * 0.04); }
    if (path.includes(lv.key) && !before.includes(lv.key)) { fx.sparkle(...at(lv.key), '#ffd76a', 16); fx.ring(...at(lv.gate), 1, '#ff8a3a', 500); sound.play('star', 0.35); }
    if (lv.ice.includes(c)) { fx.sparkle(x, z, '#a8e6ff', 5, 0.6); sound.play('ice', 0.2, 1.4); }
    if (lv.ravens && lv.ravens.includes(c) && lv.ravens.includes(prev)) { fx.raven(...at(prev), x, z, 520); sound.play('multi', 0.3); }
  }
  /** @param {number} c Casa tocada. @param {boolean} press true no início do toque. */
  function enter(c, press) {
    if (c < 0 || won) return;
    const cur = path[path.length - 1];
    if (path.length > 1 && path[path.length - 2] === c) { cut(path.length - 1); sound.step(path.length); head = 1; return rope(); }
    if (c === cur) return;
    const why = L.blockReason(lv, path, c);
    if (!why) { const before = path; path = L.step(lv, path, c); sound.step(path.length); buzz(6); grow(); reach(before); if (L.isWon(lv, path)) finish(); return; }
    if (press && path.includes(c)) { cut(path.lastIndexOf(c) + 1); head = 1; return rope(); }
    if (WHY[why] && (press || L.adjacent(lv, cur ?? c, c))) { say(WHY[why], true); sound.no(); table.shake(0.03); }
  }
  function finish() {
    won = true; dragging = false; clock.stop(); sound.play('epic', 0.4);
    const list = path.slice(), done = new Set();
    tween(900, (t) => { wave = t * 1.25; gold.emissiveIntensity = 0.12 + Math.sin(t * Math.PI) * 0.7; const i = Math.min(list.length - 1, Math.floor(t * list.length)); if (!done.has(i)) { done.add(i); fx.sparkle(...at(list[i]), '#ffcf6a', 3, 0.9); } }).then(() => { wave = -1; });
    UI.victory(ses, 'fio', n, UI.timed(clock), { title: 'O fio está inteiro', text: '', load, delay: 1050 });
  }

  const cv = table.canvas;
  cv.addEventListener('pointerdown', (e) => { if (!e.isPrimary) return; demo = 0; dragging = true; from = [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); last = table.cellAt(...from); enter(last, true); table.redraw(); });
  cv.addEventListener('pointermove', (e) => {
    if (!dragging || !e.isPrimary) return;
    // Percorre a reta entre dois eventos: num gesto rápido o browser salta casas.
    const to = [e.clientX, e.clientY], steps = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / 9));
    for (let i = 1; i <= steps; i++) { const c = table.cellAt(from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps); if (c !== last) { last = c; enter(c, false); } }
    from = to;
  });
  for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, () => { dragging = false; });
  $('clear').onclick = () => { if (!won) { path = []; rope(); } };
  $('hint').onclick = () => {
    if (won) return;
    demo = 0; log.bump('hints'); clock.hint(); ui.hitClock();
    let k = 0; while (k < path.length && path[k] === lv.solution[k]) k++;
    cut(k);
    const before = path, want = Math.min(lv.solution.length - 1, path.length + 3);
    while (path.length < want) path = L.step(lv, path, lv.solution[path.length]);
    sound.step(path.length); grow(); reach(before);
    if (L.isWon(lv, path)) finish();
  };
  load(ses.first);
  window.__test = { get level() { return lv; }, get path() { return path; }, get n() { return n; }, point: (c) => table.point(c), stats: table.stats };
}
start().catch((e) => sorry(ui, e));
