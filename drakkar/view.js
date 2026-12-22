// Drakkar no Gelo: ecrã e toque, em 3D. As regras vivem em logic.js.
import * as THREE from '../shared/vendor/three.min.js?v=4';
import { createTable, commonBatches, sorry, calm } from '../shared/altar/table.js?v=6';
import { loft, roundPoly, radial, merge, tint, bar } from '../shared/altar/geometry.js?v=6';
import { GOLD, box, runeBody, glyph, enamel } from '../shared/altar/shapes.js?v=6';
import { canvas } from '../shared/altar/textures.js?v=6';

const D = DrakkarLogic, { sound, buzz } = Wyrd, ui = UI.mount('drakkar', [{ id: 'undo', label: 'Desfazer', icon: 'undo' }, { id: 'clear', label: 'Recomeçar', icon: 'reroll' }, { id: 'hint', label: 'Dica', icon: 'flame' }]);
const ses = Wyrd.session('drakkar'), log = ses.log, clock = UI.timer(), $ = (id) => document.getElementById(id), label = UI.el('div', 'clock'); ui.hud.append(label);
const TIPS = {
  1: 'Desliza o dedo: o barco só para quando bate em algo. Leva-o ao porto dourado.', 2: 'Usa as rochas para parar no sítio certo.',
  4: 'Apanha a runa primeiro: só depois o porto abre.', 9: 'As correntes mudam a direção do barco.', 15: 'Um remoinho leva o barco ao outro.',
};

/** Barco longo com a proa para -z: casco em tábuas, cabeça de dragão, escudos e vela enfunada. */
function longship() {
  const g = new THREE.Group(), pos = [], col = [], idx = [], L = 30, W = 12;
  const half = (t) => 0.235 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), 2.3)), 0.75), rail = (t) => 0.23 + 0.2 * Math.pow(Math.abs(t), 3);
  for (let i = 0; i <= L; i++) for (let j = 0; j <= W; j++) {
    const t = (i / L) * 2 - 1, a = (j / W) * Math.PI, w = half(t), y0 = 0.02 + 0.16 * Math.pow(Math.abs(t), 4), y = rail(t) - (rail(t) - y0) * Math.pow(Math.sin(a), 0.6);
    pos.push(-Math.cos(a) * w, y, t * 0.5); const s = j % 2 ? 1 : 0.62, k = 0.55 + y * 1.4; col.push(0.55 * s * k, 0.27 * s * k, 0.11 * s * k);
  }
  for (let i = 0; i < L; i++) for (let j = 0; j < W; j++) { const a = i * (W + 1) + j, b = a + W + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const hull = new THREE.BufferGeometry(); hull.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); hull.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); hull.setIndex(idx); hull.computeVertexNormals();
  g.add(new THREE.Mesh(hull, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide })));
  const wood = [.5, .27, .12], bits = [], shine = [];
  for (let i = -3; i <= 3; i++) bits.push(tint(new THREE.BoxGeometry(half(i / 4.4) * 1.9, 0.025, 0.055).translate(0, 0.15, (i / 4.4) * 0.5), i % 2 ? [.62, .38, .18] : wood)); // bancos
  bits.push(tint(new THREE.CylinderGeometry(0.017, 0.024, 0.75, 8).translate(0, 0.45, 0.02), wood), tint(new THREE.CylinderGeometry(0.015, 0.015, 0.7, 8).rotateZ(Math.PI / 2).translate(0, 0.78, 0.02), wood));
  for (const side of [-1, 1]) {
    const line = []; for (let i = 0; i <= 24; i++) { const t = (i / 24) * 2 - 1; line.push(new THREE.Vector3(side * half(t), rail(t), t * 0.5)); }
    shine.push(tint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line), 40, 0.013, 6), GOLD));
    for (let i = -2; i <= 2; i++) { const t = i / 3.6, x = side * (half(t) + 0.012); bits.push(tint(new THREE.CylinderGeometry(0.052, 0.052, 0.02, 18).rotateZ(Math.PI / 2).translate(x, rail(t) - 0.03, t * 0.5), i % 2 ? [.1, .25, .5] : [.62, .08, .04])); shine.push(tint(new THREE.SphereGeometry(0.018, 10, 6).translate(x + side * 0.012, rail(t) - 0.03, t * 0.5), GOLD)); }
  }
  const neck = (z, s, h) => tint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0.4, z], [0, 0.52, z + s * 0.07], [0, 0.62, z + s * 0.05], [0, h, z + s * 0.1]].map((p) => new THREE.Vector3(...p))), 16, 0.028, 8), [.66, .36, .14]);
  bits.push(neck(-0.48, -1, 0.68), neck(0.48, 1, 0.66));
  shine.push(tint(new THREE.ConeGeometry(0.045, 0.16, 10).rotateX(-Math.PI / 2).translate(0, 0.69, -0.64), GOLD), ...[-1, 1].map((s) => tint(new THREE.ConeGeometry(0.014, 0.09, 6).rotateX(1).translate(s * 0.03, 0.75, -0.55), GOLD)), tint(new THREE.SphereGeometry(0.035, 10, 8).translate(0, 0.67, 0.6), GOLD));
  g.add(new THREE.Mesh(merge(bits), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })), new THREE.Mesh(merge(shine), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.9, roughness: 0.3, envMapIntensity: 1.6 })));
  // A vela enche para a proa e tem riscas largas, como nas crónicas.
  const cloth = new THREE.PlaneGeometry(0.74, 0.5, 14, 10), p = cloth.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / 0.37, v = (0.25 - p.getY(i)) / 0.5; p.setZ(i, -0.17 * (1 - u * u * 0.8) * Math.sin(Math.min(1, v * 1.1) * Math.PI * 0.75)); } cloth.computeVertexNormals();
  const map = canvas(256, 160, (x) => { for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#f6ead0' : '#c22a1c'; x.fillRect(i * 32, 0, 32, 160); } x.fillStyle = '#0002'; for (let y = 0; y < 160; y += 40) x.fillRect(0, y, 256, 3); });
  const sail = new THREE.Mesh(cloth, new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.8, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: 0.16 })); sail.position.set(0, 0.55, 0.02); sail.rotation.x = -0.5; g.add(sail);
  return g;
}
/** Porto: laje, dois pilares e um arco com luz dentro. */
function portShape() {
  const stone = [.36, .39, .45];
  const pillar = (x) => loft(roundPoly(box(0.095), 0.03, 3), [{ y: 0.05, c: stone }, { y: 0.5, c: [.5, .54, .6] }, { o: -0.02, y: 0.53, c: GOLD }, { o: -0.02, y: 0.6, c: [1, .8, .42] }, { o: 0.02, y: 0.62, c: GOLD }]).translate(x, 0, -0.18);
  return merge([loft(roundPoly(box(0.48), 0.08, 4), [{ y: 0, c: 0.12 }, { y: 0.05, c: stone }, { o: 0.03, y: 0.08, c: [.6, .64, .7] }, { o: 0.05, y: 0.08, c: GOLD, cut: true }, { o: 0.09, y: 0.085, c: GOLD, cut: true }, { o: 0.1, y: 0.07, c: [.25, .27, .32] }]), pillar(-0.34), pillar(0.34), tint(new THREE.TorusGeometry(0.34, 0.085, 10, 28, Math.PI).translate(0, 0.6, -0.18), GOLD), tint(new THREE.OctahedronGeometry(0.1).translate(0, 1.03, -0.18), [1, .5, .15])]);
}

async function start() {
  const table = await createTable(ui, { pitch: 1.0, tiles: false, ambient: 45 }), { fx, put, at, tween, tex } = table;
  commonBatches(table);
  // A rocha é a pintura original, de pé e virada para a câmara, que aqui não roda: mais detalhe do que uma malha leve daria.
  const cliff = await new THREE.TextureLoader().loadAsync('../art/item/rock_big.webp'); cliff.colorSpace = THREE.SRGBColorSpace; cliff.anisotropy = 8;
  table.batch('rock', new THREE.PlaneGeometry(1.12, 1.12).translate(0, 0.5, 0).rotateX(-0.72).translate(0, 0.02, 0.36), new THREE.MeshBasicMaterial({ map: cliff, transparent: true, alphaTest: 0.35, toneMapped: false, side: THREE.DoubleSide }), 2);
  table.batch('port', portShape(), table.metal);
  table.batch('bars', merge([-0.2, -0.07, 0.07, 0.2].map((x) => tint(new THREE.CylinderGeometry(0.022, 0.022, 0.72, 8).translate(x, 0.42, -0.18), [.35, .37, .42])).concat([0.3, 0.55].map((y) => tint(new THREE.BoxGeometry(0.56, 0.04, 0.04).translate(0, y, -0.18), [.45, .47, .52])))), table.metal);
  table.batch('light', new THREE.PlaneGeometry(0.62, 0.86).translate(0, 0.46, -0.18), new THREE.MeshBasicMaterial({ map: tex.halo, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }), 6);
  table.batch('rune', runeBody({ c: roundPoly(box(0.33), 0.09), b: 0.8 }), enamel({ color: '#d7321f' }));
  table.batch('glyph', glyph([[0, -.2, 0, .2], [0, -.2, .13, -.08], [.13, -.08, 0, .03]], 0.95), new THREE.MeshBasicMaterial({ vertexColors: true, color: '#ffe9ad', toneMapped: false }));
  table.batch('stream', loft(roundPoly(box(0.47), 0.09, 4), [{ y: 0, c: 0.5 }, { y: 0.035, c: 1.1 }, { o: 0.03, y: 0.05, c: 1.5 }, { o: 0.06, y: 0.035, c: 0.8 }]), enamel({ color: '#1668b8' }));
  const chevron = tex.chevron.clone(); chevron.needsUpdate = true;
  table.batch('arrow', new THREE.PlaneGeometry(0.66, 0.8).rotateX(-Math.PI / 2).translate(0, 0.055, 0), new THREE.MeshBasicMaterial({ map: chevron, color: '#8fe0ff', blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }), 4);
  const spiral = canvas(256, 256, (x) => { const g = x.createRadialGradient(128, 128, 4, 128, 128, 126); g.addColorStop(0, '#02101c'); g.addColorStop(0.55, '#0d4a78'); g.addColorStop(1, '#3fa6d8'); x.fillStyle = g; x.beginPath(); x.arc(128, 128, 126, 0, 7); x.fill(); x.lineCap = 'round'; for (let k = 0; k < 3; k++) for (let a = 0; a < 7; a += 0.08) { const r = 8 + a * 16.5, q = a * 1.25 + (k * Math.PI * 2) / 3; x.fillStyle = `rgba(205,238,250,${0.12 + a * 0.07})`; x.beginPath(); x.arc(128 + Math.cos(q) * r, 128 + Math.sin(q) * r, 2 + a * 1.1, 0, 7); x.fill(); } });
  table.batch('whirl', new THREE.CircleGeometry(0.45, 40).rotateX(-Math.PI / 2).translate(0, 0.022, 0), new THREE.MeshStandardMaterial({ map: spiral, transparent: true, roughness: 0.15, emissive: '#ffffff', emissiveMap: spiral, emissiveIntensity: 0.06, envMapIntensity: 0.5 }), 1);
  table.batch('lip', tint(new THREE.TorusGeometry(0.45, 0.035, 8, 40).scale(1, 1, 0.7).rotateX(Math.PI / 2).translate(0, 0.02, 0), [.75, .92, 1]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2 }));
  table.batch('foam', new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex.beam, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), 3);
  const boat = longship(); table.board.add(boat);
  let sheet = null, n, lv, s, history, moves, busy = false, won, ship = { x: 0, z: 0, dir: 0, size: 1, tilt: 0 }, trail = [], tone = new THREE.Color();

  /** Placa de gelo de um nível: azul profundo, bolhas presas e fendas brancas, com verniz por cima. */
  function pour() {
    if (sheet) { table.board.remove(sheet); sheet.geometry.dispose(); sheet.material.map.dispose(); sheet.material.dispose(); }
    let seed = n * 97 + 5; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), m = 1024, z = m / lv.n;
    const map = canvas(m, m, (x) => {
      const g = x.createLinearGradient(0, 0, m, m); g.addColorStop(0, '#a5dcee'); g.addColorStop(0.5, '#5fb0d2'); g.addColorStop(1, '#2f7fae'); x.fillStyle = g; x.fillRect(0, 0, m, m);
      for (let i = 0; i < 40; i++) { const r = m * (0.05 + rnd() * 0.16), a = rnd() * m, b = rnd() * m, q = x.createRadialGradient(a, b, 0, a, b, r); q.addColorStop(0, i % 3 ? 'rgba(235,252,255,.3)' : 'rgba(6,60,104,.34)'); q.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = q; x.fillRect(0, 0, m, m); }
      for (let c = 0; c < lv.n * lv.n; c++) { const a = c % lv.n, b = Math.floor(c / lv.n); x.fillStyle = (a + b) % 2 ? 'rgba(4,52,92,.2)' : 'rgba(255,255,255,.07)'; x.fillRect(a * z, b * z, z, z); }
      x.lineCap = 'round';
      for (let i = 0; i < 20; i++) { let a = rnd() * m, b = rnd() * m, d = rnd() * 6.3; const pts = [[a, b]]; for (let j = 0; j < 7; j++) { d += (rnd() - 0.5) * 1.3; a += Math.cos(d) * m * 0.045; b += Math.sin(d) * m * 0.045; pts.push([a, b]); } for (const [w, c, o] of [[5, 'rgba(8,60,100,.35)', 3], [2.6, 'rgba(255,255,255,.75)', 0]]) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); pts.forEach(([p, q], k) => (k ? x.lineTo(p + o, q + o) : x.moveTo(p + o, q + o))); x.stroke(); } }
      for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(255,255,255,${0.15 + rnd() * 0.35})`; x.beginPath(); x.arc(rnd() * m, rnd() * m, 1 + rnd() * 4, 0, 7); x.fill(); }
    });
    sheet = new THREE.Mesh(new THREE.PlaneGeometry(lv.n + 0.06, lv.n + 0.06).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ map, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 0.8 })); table.board.add(sheet);
  }
  /** Abre um nível. @param {number} k Número do nível (depois do último, a lista repete-se). */
  function load(k) {
    n = k; lv = DRAKKAR_LEVELS[(k - 1) % DRAKKAR_LEVELS.length]; clock.restart(); table.open(lv.n); pour();
    ui.title(ses.title(k)); ui.tip(TIPS[k] || ''); ui.rival(k); reset();
  }
  let turnRun = 0;
  function reset() { turnRun++; s = { at: lv.start, got: 0 }; history = []; moves = 0; busy = won = false; trail = []; place(); ship.dir = 0; ship.size = 1; count(); }
  function place() { const [x, z] = at(s.at); Object.assign(ship, { x, z, tilt: 0 }); table.redraw(); }
  // Cada dica conta como uma jogada: senão, pedir dicas dava sempre o primeiro lugar.
  const value = () => moves + clock.hints;
  function count() { label.textContent = `${value()} / ${lv.best} `; label.append(UI.el('small', '', 'jogadas')); label.setAttribute('aria-label', `${value()} jogadas; o melhor caminho tem ${lv.best}`); $('undo').disabled = !history.length; }

  table.onDraw = (now) => {
    chevron.offset.y = (now / 1100) % 0.5;
    const open = s.got === (1 << lv.runes.length) - 1, bob = Math.sin(now / 420);
    for (const c in lv.currents) { const p = at(+c), turn = -(lv.currents[c] * Math.PI) / 2; put('stream', ...p, { turn }); put('arrow', ...p, { turn: turn + Math.PI }); }
    for (const c of lv.whirls || []) { put('whirl', ...at(c), { turn: now / 650 }); put('lip', ...at(c)); put('halo', ...at(c), { y: 0.05, s: 1.7, tone: tone.setRGB(0.03, 0.2, 0.34).multiplyScalar(0.75 + 0.25 * bob) }); }
    // O porto chama sempre: em brasa enquanto está fechado, em ouro quando abre.
    { const p = at(lv.port); put('shadow', p[0] + 0.1, p[1] + 0.06, { y: 0.015, s: 1.5 }); put('port', ...p, { tone: open ? 1.1 : 0.95 }); if (!open) { put('halo', ...p, { y: 0.1, s: 2.3, tone: tone.setRGB(0.6, 0.3, 0.06).multiplyScalar(0.75 + 0.25 * bob) }); put('light', ...p, { tone: tone.setRGB(1, 0.42, 0.1).multiplyScalar(0.7 + 0.3 * bob) }); } if (open) { put('halo', ...p, { y: 0.1, s: 2.6 + bob * 0.15, tone: tone.setRGB(1, 0.58, 0.14) }); put('light', ...p, { tone: tone.setRGB(1.5, 1, 0.4).multiplyScalar(0.9 + 0.1 * bob) }); } else put('bars', ...p); }
    lv.runes.forEach((c, i) => { if (s.got & (1 << i)) return; const p = at(c), o = { y: 0.12 + 0.06 * Math.sin(now / 420 + i), turn: Math.sin(now / 1100 + i) * 0.18, tilt: 0.12 }; put('halo', ...p, { y: 0.03, s: 2 + 0.2 * bob, tone: tone.setRGB(1.25, 0.42, 0.12).multiplyScalar(0.8 + 0.2 * bob) }); put('shadow', ...p, { y: 0.02, s: 0.95 }); put('rune', ...p, o); put('glyph', ...p, o); });
    for (const c of lv.rocks) { const p = at(c); put('shadow', p[0] + 0.12, p[1] + 0.05, { y: 0.015, s: 1.55 }); put('rock', ...p, { sx: c % 2 ? 1 : -1 }); }
    for (const [x1, z1, x2, z2] of trail) { const len = Math.hypot(x2 - x1, z2 - z1), o = { sx: len + 0.12, turn: -Math.atan2(z2 - z1, x2 - x1) }; if (len < 0.01) continue; put('foam', (x1 + x2) / 2, (z1 + z2) / 2, { ...o, y: 0.02, sz: 0.62, tone: tone.setRGB(0.3, 0.42, 0.48) }); put('foam', (x1 + x2) / 2, (z1 + z2) / 2, { ...o, y: 0.024, sz: 0.2, tone: tone.setRGB(0.7, 0.8, 0.85) }); }
    put('shadow', ship.x + 0.07, ship.z + 0.04, { y: 0.03, sx: (ship.dir % 2 ? 1.35 : 0.85) * ship.size, sz: (ship.dir % 2 ? 0.85 : 1.35) * ship.size });
    boat.position.set(ship.x, 0.01 + (busy ? 0 : 0.012 * bob), ship.z); boat.rotation.set(0, -(ship.angle ?? 0), 0, 'YXZ'); boat.rotation.z = busy ? 0 : Math.sin(now / 700) * 0.035; boat.rotation.x = ship.tilt; boat.scale.setScalar(Math.max(0.001, ship.size) * 1.1);
  };
  /** Vira a proa pelo lado mais curto. */
  function face(dir, ms = 90) { const a = ship.angle ?? 0, to = (dir * Math.PI) / 2, d = Math.atan2(Math.sin(to - a), Math.cos(to - a)); ship.dir = dir; return tween(ms, (t) => { ship.angle = a + d * t; }); }

  /** @param {number} dir Direção: 0 cima, 1 direita, 2 baixo, 3 esquerda. */
  async function move(dir) {
    if (busy || won) return;
    const t = D.slide(lv, s, dir), mine = turnRun;
    if (!t) { sound.no(); face(dir); tween(200, (k) => { ship.tilt = -0.12 * Math.sin(k * Math.PI); }); return; }
    busy = true; history.push(s); moves++; count(); trail = [];
    face(dir); let last = s.at;
    sound.play('ice', 0.4, 1.3); sound.tone(260, 0.12 + t.path.length * 0.04, 'sine', 0.08, 1.6);
    for (const p of t.path) {
      const a = at(last), b = at(p.c);
      if (p.dir !== ship.dir) face(p.dir);
      if (p.jump) {
        fx.ring(...a, 0.8, '#7fd6ff', 300); sound.play('multi', 0.3, 0.8);
        await tween(150, (k) => { ship.size = 1 - k; ship.angle = (ship.angle ?? 0) + 0.35; }); if (mine !== turnRun) return;
        Object.assign(ship, { x: b[0], z: b[1] }); fx.ring(...b, 0.8, '#7fd6ff', 300);
        await tween(150, (k) => { ship.size = k; }); ship.angle = (ship.dir * Math.PI) / 2;
      } else {
        const seg = [...a, ...a]; trail.push(seg);
        await tween(62, (k) => { ship.x = a[0] + (b[0] - a[0]) * k; ship.z = a[1] + (b[1] - a[1]) * k; seg[2] = ship.x; seg[3] = ship.z; });
        fx.sparkle(...a, '#dff6ff', 2, 0.5);
      }
      if (mine !== turnRun) return;
      last = p.c;
      const r = lv.runes.indexOf(p.c);
      if (r >= 0 && !(s.got & (1 << r))) { s = { at: s.at, got: s.got | (1 << r) }; sound.step(9 + r * 2); sound.play('star', 0.3); buzz(15); fx.shatter(...b, '#ff5a30', 5, 0.8); fx.ring(...b, 0.9, '#ffb84a', 380); if (s.got === (1 << lv.runes.length) - 1) { fx.ring(...at(lv.port), 1.4, '#ffc35a', 600); fx.sparkle(...at(lv.port), '#ffd76a', 14); } }
    }
    s = { at: t.at, got: t.got }; busy = false; table.redraw();
    if (t.won) return finish();
    // Bate e para: baloiço, lascas de gelo e um tremor pequeno.
    const [dx, dz] = [[0, -1], [1, 0], [0, 1], [-1, 0]][ship.dir]; for (let i = 0; i < 2; i++) fx.shatter(ship.x + dx * 0.4, ship.z + dz * 0.4, '#d8f3ff', 3, 0.5);
    tween(260, (k) => { ship.tilt = 0.16 * Math.sin(k * Math.PI) * (1 - k); }); table.shake(0.05); sound.thud(); buzz(8);
  }
  function finish() {
    won = true; clock.stop(); const v = value(), p = at(lv.port);
    fx.ring(...p, 1.6, '#ffc35a', 700); for (let i = 0; i < 5; i++) setTimeout(() => fx.sparkle(...p, '#ffd76a', 9, 1.2), i * 110);
    tween(620, (k) => { ship.size = 1 - 0.55 * k * k; });
    UI.victory(ses, 'drakkar', n, { v, t: clock.ms(), s: v <= lv.best ? 3 : v <= lv.best + 2 ? 2 : 1 }, { title: 'Chegaste ao porto', text: v <= lv.best ? 'O melhor caminho!' : `O melhor caminho tem ${lv.best} jogadas.`, load, delay: 850 });
  }

  let from = null;
  addEventListener('pointerdown', (e) => { if (e.isPrimary && !e.target.closest('button,a,.sheet')) from = [e.clientX, e.clientY]; });
  addEventListener('pointermove', (e) => {
    if (!from || !e.isPrimary) return;
    const dx = e.clientX - from[0], dy = e.clientY - from[1];
    if (Math.hypot(dx, dy) < 26) return;
    from = null; // um gesto, uma jogada
    move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0);
  });
  addEventListener('pointerup', () => { from = null; });
  addEventListener('keydown', (e) => { const d = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].indexOf(e.key); if (d >= 0) { e.preventDefault(); move(d); } });
  $('undo').onclick = () => { if (busy || won || !history.length) return; s = history.pop(); moves--; trail = []; place(); count(); };
  $('clear').onclick = () => { if (!won) reset(); };
  $('hint').onclick = () => {
    if (busy || won) return;
    log.bump('hints'); clock.hint(); ui.hitClock(); count();
    const m = D.solve(lv, s).moves;
    if (m) return move(m[0]);
    // Daqui já não se chega ao porto: diz-se isso e volta-se ao início.
    ui.tip('Daqui já não se chegava ao porto. De novo, do início.', true); reset();
  };
  load(ses.first);
  window.__test = { get level() { return lv; }, get s() { return s; }, get busy() { return busy; }, stats: table.stats };
}
start().catch((e) => sorry(ui, e));
