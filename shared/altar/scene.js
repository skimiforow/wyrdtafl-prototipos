// Altar (comum a todos os modos): cena 3D, câmara, luzes e o altar (mesa, moldura, portão).
import * as THREE from '../vendor/three.min.js?v=4';
import { loft, roundPoly, merge, tint } from './geometry.js?v=10';

const BEAM = 0.34, GAP = 0.03, TOP = 0.24, DEPTH = 1.7;

/** Sala pequena só para os reflexos: brasas de um lado, aurora do outro e uma claraboia que dá o brilho do esmalte. */
function environment(renderer) {
  const room = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer), trash = [];
  const panel = (color, power, w, h, x, y, z) => {
    const g = new THREE.PlaneGeometry(w, h), m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide });
    const p = new THREE.Mesh(g, m); p.position.set(x, y, z); p.lookAt(0, 0, 0); room.add(p); trash.push(g, m);
  };
  const g = new THREE.SphereGeometry(20, 16, 12), m = new THREE.MeshBasicMaterial({ color: '#26384c', side: THREE.BackSide });
  room.add(new THREE.Mesh(g, m)); trash.push(g, m);
  panel('#ffffff', 7, 5, 2.4, -2, 9, -5); panel('#ffb066', 9, 4, 6, -10, 4, 2); panel('#5affc8', 1.8, 8, 2, 8, 5, -6); panel('#6f9bff', 3, 4, 6, 10, 3, 4); panel('#ffd9a8', 1.6, 14, 4, 0, 2, 12);
  const target = pm.fromScene(room, 0.03);
  pm.dispose(); trash.forEach((x) => x.dispose());
  return target;
}

/** Quatro traves com cantos em meia-esquadria. O perfil vai da borda de dentro para a de fora. */
function frameGeometry(half, profile, repeat) {
  const pos = [], uv = [], idx = [], len = profile.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - profile[i - 1][0], p[1] - profile[i - 1][1]) : 0), 0);
  for (let side = 0; side < 4; side++) {
    const c = Math.round(Math.cos((side * Math.PI) / 2)), s = Math.round(Math.sin((side * Math.PI) / 2));
    let v = 0;
    for (let i = 1; i < profile.length; i++) {
      const base = pos.length / 3, step = Math.hypot(profile[i][0] - profile[i - 1][0], profile[i][1] - profile[i - 1][1]);
      for (const [p, q] of [[profile[i - 1], v], [profile[i], v + step]]) for (const e of [-1, 1]) {
        const d = half + p[0], x = e * d; pos.push(x * c + d * s, p[1], -x * s + d * c); uv.push((x / (half * 2)) * repeat, p[2] ?? q / len);
      }
      idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3); v += step;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/**
 * Cria a cena. Lança um erro se não houver WebGL.
 * @param {HTMLCanvasElement} canvas Destino. @param {HTMLElement} host Zona livre onde o altar se centra (o canvas é maior do que ela).
 * @param {object} tex Texturas. @param {{tiles?:boolean}} options `tiles: false` deixa o fundo livre para um chão próprio (o gelo do Drakkar).
 */
export function createScene(canvas, host, tex, { tiles: paved = true } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(0, 0);
  renderer.debug.checkShaderErrors = false; // a verificação obriga a esperar pela placa gráfica: num tablet lento custava segundos
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1, 1, 90), board = new THREE.Group();
  let env = environment(renderer);
  scene.environment = env.texture; scene.environmentIntensity = 0.55; scene.add(board);
  const warm = new THREE.DirectionalLight('#ffd9ae', 2.3), cold = new THREE.DirectionalLight('#6fd0ff', 1.1);
  warm.position.set(-6, 10, 3); cold.position.set(8, 5, -5);
  // Luz de frente, fraca: sem ela a face do altar virada ao jogador ficava preta.
  const front = new THREE.DirectionalLight('#cfe0f0', 0.9); front.position.set(1, 3, 9);
  scene.add(warm, cold, front, new THREE.HemisphereLight('#b9d2ea', '#3a2a1c', 0.75));
  // O telemóvel pode tirar o contexto a uma página em segundo plano; os reflexos têm de ser refeitos.
  canvas.addEventListener('webglcontextrestored', () => { env.dispose(); env = environment(renderer); scene.environment = env.texture; });

  const wood = new THREE.MeshStandardMaterial({ map: tex.wood, roughness: 0.55, metalness: 0.15 });
  const rock = new THREE.MeshStandardMaterial({ map: tex.rock, roughness: 0.8, color: '#d5e2f2' });
  const metal = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.9, roughness: 0.32, envMapIntensity: 1.6 });
  const floor = new THREE.MeshLambertMaterial({ map: tex.cell, color: '#c4d8f2' });
  const shade = new THREE.MeshBasicMaterial({ map: tex.blob, transparent: true, opacity: 0.75, depthWrite: false });
  const pit = new THREE.MeshBasicMaterial({ color: '#0b1016' });
  const flow = tex.chevron, gate = new THREE.MeshBasicMaterial({ map: flow, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
  const spill = new THREE.MeshBasicMaterial({ map: tex.spark, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false });
  // Cortina de luz: forte na soleira e a desfazer-se para cima e para os lados. Desvanece pela transparência, porque o canvas é transparente
  // e o preto taparia a imagem de fundo.
  const veil = document.createElement('canvas'); veil.width = veil.height = 64; { const x = veil.getContext('2d'), fade = (g, stops) => { stops.forEach(([k, a]) => g.addColorStop(k, `rgba(255,255,255,${a})`)); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }; fade(x.createLinearGradient(0, 64, 0, 0), [[0, 0.9], [0.3, 0.4], [1, 0]]); x.globalCompositeOperation = 'destination-in'; fade(x.createLinearGradient(0, 0, 64, 0), [[0, 0], [0.2, 1], [0.8, 1], [1, 0]]); }
  const curtain = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(veil), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  let own = [], n = 7, portal = null, W = 1, H = 1, extraTop = 0, stageH = 1, ratio = Math.min(2, devicePixelRatio || 1), lit = 0, run = 0;

  /** Refaz o altar para um nível e liberta o anterior. */
  function build(size, gateway) {
    own.forEach((o) => { board.remove(o); o.traverse((x) => { if (x.geometry) x.geometry.dispose(); if (x.isInstancedMesh) x.dispose(); }); });
    own = []; n = size; portal = gateway;
    const add = (o) => { board.add(o); own.push(o); return o; }, half = n / 2 + GAP, m4 = new THREE.Matrix4(), color = new THREE.Color();
    const tiles = add(new THREE.InstancedMesh(new THREE.PlaneGeometry(0.985, 0.985).rotateX(-Math.PI / 2), floor, n * n)); tiles.visible = paved;
    for (let i = 0; i < n * n; i++) {
      const x = i % n, y = Math.floor(i / n);
      tiles.setMatrixAt(i, m4.makeTranslation(x - (n - 1) / 2, 0, y - (n - 1) / 2));
      tiles.setColorAt(i, color.setScalar((x + y) % 2 ? 1.05 : 1.5)); // xadrez discreto, para contar casas
    }
    add(new THREE.Mesh(new THREE.PlaneGeometry(n + 0.2, n + 0.2).rotateX(-Math.PI / 2).translate(0, -0.03, 0), pit));
    // O friso entrançado fica no topo; os lados usam a madeira lisa junto à margem.
    add(new THREE.Mesh(frameGeometry(half, [[0, -0.05, 0.1], [0, TOP - 0.05, 0.1], [0.04, TOP, 0.02], [BEAM - 0.04, TOP, 0.98], [BEAM, TOP - 0.05, 0.9], [BEAM, -0.3, 0.9]], n / 4), wood));
    add(new THREE.Mesh(frameGeometry(half, [[BEAM + 0.03, -0.27, 0.99], [BEAM + 0.03, -0.42, 0.9], [BEAM - 0.12, -0.5, 0.86], [BEAM - 0.12, -DEPTH, 0]], n / 2), rock));
    // Cantoneiras de ferro com um cravo de ouro.
    const h = BEAM / 2 + 0.07, iron = loft(roundPoly([[h, h], [-h, h], [-h, -h], [h, -h]], 0.07, 3), [{ y: -0.34, c: [0.1, 0.11, 0.13] }, { y: TOP, c: [0.26, 0.28, 0.32] }, { o: 0.05, y: TOP + 0.05, c: [0.5, 0.53, 0.58] }, { o: 0.09, y: TOP + 0.05, c: [0.22, 0.24, 0.27] }]);
    const corners = add(new THREE.InstancedMesh(merge([iron, tint(new THREE.SphereGeometry(0.1, 14, 8, 0, 7, 0, 1.6).translate(0, TOP + 0.045, 0), [1, 0.66, 0.24])]), metal, 4));
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b], i) => corners.setMatrixAt(i, m4.makeTranslation(a * (half + BEAM / 2), 0, b * (half + BEAM / 2))));
    const under = add(new THREE.Mesh(new THREE.PlaneGeometry(n + 3, n + 2).rotateX(-Math.PI / 2).translate(0, -DEPTH, 1.1), shade));
    under.renderOrder = -1;
    if (portal) add(buildGate(half));
  }
  /** Portão: soleira com setas a correr para fora entre dois marcos de ouro. */
  function buildGate(half) {
    const [dr, dc] = AvaLogic.DIRS[portal.side], len = portal.cells.length, m = (n - 1) / 2;
    const along = portal.cells.reduce((s, c) => s + (dr ? c % n : Math.floor(c / n)) - m, 0) / len, out = half + BEAM / 2;
    const door = new THREE.Group(); door.position.set(dr ? along : dc * out, 0, dr ? dr * out : along); door.rotation.y = Math.atan2(dc, dr);
    const box = (w, h, d, x, y, z, c) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c), e = len / 2, gold = [1, 0.66, 0.24], dark = [0.07, 0.08, 0.1];
    door.add(new THREE.Mesh(merge([box(len, 0.06, BEAM + 0.06, 0, TOP + 0.01, 0, dark), box(len, 0.09, 0.05, 0, TOP + 0.02, BEAM / 2 + 0.02, gold), box(len, 0.09, 0.05, 0, TOP + 0.02, -BEAM / 2 - 0.02, gold), ...[-e, e].map((x) => box(0.16, 0.5, BEAM + 0.16, x, TOP, 0, gold)), ...[-e, e].map((x) => tint(new THREE.OctahedronGeometry(0.14).translate(x, TOP + 0.36, 0), [1, 0.8, 0.4]))]), metal));
    const sill = new THREE.PlaneGeometry(len - 0.16, BEAM - 0.03).rotateX(-Math.PI / 2).translate(0, TOP + 0.05, 0), uv = sill.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len * 2, uv.getY(i));
    door.add(new THREE.Mesh(sill, gate));
    const light = new THREE.Mesh(new THREE.PlaneGeometry(len + 1.4, 2.4).rotateX(-Math.PI / 2).translate(0, TOP + 0.07, 0), spill); light.renderOrder = 5;
    const rays = new THREE.Mesh(new THREE.PlaneGeometry(len - 0.1, 1.3).translate(0, TOP + 0.7, 0), curtain); rays.renderOrder = 6;
    door.add(light, rays);
    return door;
  }

  let sized = '';
  function resize() {
    const r = canvas.getBoundingClientRect(), s = host.getBoundingClientRect();
    W = Math.max(1, r.width); H = Math.max(1, r.height); extraTop = s.top - r.top; stageH = Math.max(1, s.height);
    // Mudar o tamanho refaz as memórias de imagem todas: só quando mudou mesmo.
    const now = [W, H, ratio].join(); if (now === sized) return; sized = now;
    renderer.setPixelRatio(ratio); renderer.setSize(W, H, false);
  }
  /** Menos píxeis quando o aparelho não acompanha. @returns {boolean} false se já está no mínimo */
  function lowerQuality() { if (ratio <= 0.8) return false; ratio = Math.max(0.8, ratio - 0.3); resize(); return true; }

  const corner = [], TAN = 0.235; // abertura horizontal fixa: a mesma perspetiva em telemóvel e tablet
  /**
   * Coloca a câmara de modo a que o altar encha a largura.
   * @param {number} a Rotação da mesa em radianos. @param {{pitch:number,zoom:number}} cam Vista do jogador. @param {number[]} jolt Tremor [x, y, z].
   */
  function aim(a, cam, jolt) {
    const aspect = (W - 6) / Math.max(60, stageH - 10), tanV = TAN / aspect, sp = Math.sin(cam.pitch), cp = Math.cos(cam.pitch), out = n / 2 + GAP + BEAM + 0.06;
    const fit = (angle) => {
      corner.length = 0;
      const c = Math.cos(angle), s = Math.sin(angle);
      for (const [x, z] of [[-out, -out], [out, -out], [out, out], [-out, out]]) for (const y of [TOP, -DEPTH * 0.65]) { const X = x * c - z * s, Z = x * s + z * c; corner.push([X, y * cp - Z * sp, -(y * sp + Z * cp)]); }
      let shift = 0, d = 0;
      for (let k = 0; k < 5; k++) { // aproximações: subir o alvo muda a distância e vice-versa
        let up = 0, down = 0, wide = 0;
        for (const [x, y, f] of corner) { wide = Math.max(wide, Math.abs(x) / TAN - f); up = Math.max(up, (y - shift) / tanV - f); down = Math.max(down, (shift - y) / tanV - f); }
        d = Math.max(wide, up, down);
        let hi = -9, lo = 9; for (const [, y, f] of corner) { const v = (y - shift) / (d + f); hi = Math.max(hi, v); lo = Math.min(lo, v); }
        shift += ((hi + lo) / 2) * d;
      }
      return [d, shift];
    };
    // A meio da rotação os cantos precisam de mais espaço: a câmara recua um pouco e volta.
    const f0 = fit(0), f1 = fit(a), k = 0.88, d = (f0[0] + (f1[0] - f0[0]) * k) / cam.zoom, shift = f0[1] + (f1[1] - f0[1]) * k;
    const ty = shift * cp, tz = -shift * sp;
    camera.position.set(0, ty + sp * d, tz + cp * d); camera.lookAt(0, ty, tz);
    camera.fov = (Math.atan((TAN * stageH) / (W - 6)) * 360) / Math.PI; camera.aspect = W / stageH;
    camera.near = Math.max(0.5, d - 14); camera.far = d + 16;
    camera.setViewOffset(W, stageH, 0, -extraTop, W, H); camera.updateMatrixWorld();
    board.rotation.y = -a; board.position.set(jolt[0], jolt[1], jolt[2]); board.updateMatrixWorld();
  }
  const v = new THREE.Vector3(), ray = new THREE.Raycaster(), plane = new THREE.Plane(), hit = new THREE.Vector3(), ndc = new THREE.Vector2();
  /** Casa (coluna, linha, altura) → píxeis dentro do canvas. */
  function project(x, y, h = 0.25) { const m = (n - 1) / 2; board.localToWorld(v.set(x - m, h, y - m)).project(camera); return [((v.x + 1) / 2) * W, ((1 - v.y) / 2) * H]; }
  /** Píxeis do canvas → [coluna, linha] com casas decimais, à altura do topo das peças. */
  function unproject([px, py]) {
    ray.setFromCamera(ndc.set((px / W) * 2 - 1, 1 - (py / H) * 2), camera);
    plane.set(v.set(0, 1, 0), -0.25 - board.position.y);
    if (!ray.ray.intersectPlane(plane, hit)) return [-9, -9];
    board.worldToLocal(hit); return [hit.x + (n - 1) / 2, hit.z + (n - 1) / 2];
  }
  /** O portão chama sempre a atenção: respira em âmbar e, virado para baixo (1), arde em ouro com as setas mais depressa. */
  function glowGate(target, now, dt) {
    if (!portal) return;
    lit += (target - lit) * Math.min(1, dt / 160);
    const beat = 0.5 + 0.5 * Math.sin(now / 420), glow = (0.5 + 0.35 * beat) * (1 - lit) + (1 + 0.25 * beat) * lit;
    run = (run + (dt / 1100) * (0.6 + 0.8 * lit)) % 0.5; flow.offset.y = run;
    gate.color.setRGB(1.5 * glow, 0.85 * glow, 0.22 * glow);
    spill.color.setRGB(glow, 0.52 * glow, 0.12 * glow);
    curtain.color.setRGB(0.75 * glow, 0.4 * glow, 0.1 * glow);
  }
  return { renderer, scene, camera, board, metal, build, resize, lowerQuality, aim, project, unproject, glowGate, get ratio() { return ratio; }, render: () => renderer.render(scene, camera),
    /** Prepara os programas gráficos em segundo plano, com o cenário já à vista. Resolve sempre, mesmo que o aparelho não saiba fazê-lo. */
    prepare: () => renderer.compileAsync(scene, camera).catch(() => {}) };
}
