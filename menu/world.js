// Cenário vivo da abertura e do menu: o altar pintado ganha profundidade, aurora a mexer, tochas,
// neve e cinco medalhões em 3D, um por modo. Se o WebGL falhar, fica a imagem de fundo do CSS.
import * as THREE from '../shared/vendor/three.min.js?v=4';

const canvas = document.getElementById('world'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const MODES = ['fio', 'avalanche', 'brasas', 'jarls', 'drakkar'];

const BACKDROP = {
  vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,1.,1.); }',
  // A profundidade é inventada: o centro (céu) está longe e as bordas (arco) perto, por isso mexem menos ou mais.
  fragmentShader: `
    varying vec2 vUv; uniform sampler2D map; uniform float t, zoom, aspect, img; uniform vec2 sway, fireA, fireB;
    float n(vec2 p){ return sin(p.x*2.1+sin(p.y*1.7+t*.23))*.5+sin(p.x*4.3-t*.31+p.y*2.)*.3+sin(p.x*9.1+t*.47)*.2; }
    void main(){
      vec2 p=vUv-.5;
      if(aspect>img) p.y*=img/aspect; else p.x*=aspect/img;
      vec2 c=vec2(0.,.05); float d=smoothstep(.05,.62,length((p-c)*vec2(1.25,.8)));
      p=(p-c)/zoom*mix(1.,1./(1.+(zoom-1.)*.5),d)+c;
      vec2 uv=p*.955+.5+sway*mix(.004,.02,d);
      vec3 base=texture2D(map,uv).rgb;
      float sky=smoothstep(.5,.6,uv.y);
      vec2 w=uv+vec2(n(uv*3.)*.016,n(uv.yx*4.+3.)*.014)*sky;
      vec3 flow=texture2D(map,w).rgb;
      float a=smoothstep(.02,.22,max(base.g,base.b)-base.r)*smoothstep(.02,.22,max(flow.g,flow.b)-flow.r)*sky;
      vec3 col=mix(base,flow,a);
      float band=pow(max(0.,n(vec2(uv.x*5.+uv.y*1.5,uv.y*2.))),2.);
      col+=vec3(.08,.62,.42)*a*band*.42+vec3(.35,.12,.5)*a*(1.-band)*.08;
      float f=.75+.25*sin(t*9.)*sin(t*13.7+1.)+.12*sin(t*23.);
      vec2 q=vec2(img<1.?.62:1.78,1.); float fire=exp(-length((uv-fireA)*q)*9.)*f+exp(-length((uv-fireB)*q)*9.)*(1.55-f);
      col+=col*vec3(2.1,1.05,.35)*fire*1.1+vec3(.22,.09,.02)*fire;
      gl_FragColor=vec4(col,1.);
    }`,
};

/** Textura redonda e macia para neve e faíscas. */
function dot() {
  const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, '#fff'); g.addColorStop(1, '#fff0'); x.fillStyle = g; x.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c);
}
/**
 * Relevo a partir da pintura: o claro sobe, o escuro afunda, e o aro fica acima do centro, como numa medalha cunhada.
 * @param {CanvasImageSource} image Emblema já recortado (crop). @returns {{normalMap:THREE.Texture,displacementMap:THREE.Texture}}
 */
function relief(image) {
  const N = 256, cv = (f) => { const c = document.createElement('canvas'); c.width = c.height = N; f(c.getContext('2d')); return c; };
  const px = cv((x) => { x.filter = 'blur(1.2px)'; x.drawImage(image, 0, 0, N, N); }).getContext('2d').getImageData(0, 0, N, N).data, h = new Float32Array(N * N), at = (x, y) => h[Math.min(N - 1, Math.max(0, y)) * N + Math.min(N - 1, Math.max(0, x))];
  for (let i = 0; i < N * N; i++) {
    const r = Math.hypot((i % N) / N - 0.5, Math.floor(i / N) / N - 0.5) * 2, light = (px[i * 4] * 0.4 + px[i * 4 + 1] * 0.45 + px[i * 4 + 2] * 0.15) / 255, rim = Math.min(1, Math.max(0, (r - 0.66) / 0.08)) * Math.min(1, Math.max(0, (1.02 - r) / 0.06));
    h[i] = (px[i * 4 + 3] / 255) * (0.62 * light + 0.38 * rim);
  }
  const normal = cv((x) => { const im = x.createImageData(N, N); for (let i = 0; i < N * N; i++) { const a = i % N, b = Math.floor(i / N), dx = (at(a - 1, b) - at(a + 1, b)) * 3.2, dy = (at(a, b + 1) - at(a, b - 1)) * 3.2, l = Math.hypot(dx, dy, 1); im.data.set([(dx / l) * 127 + 128, (dy / l) * 127 + 128, (1 / l) * 127 + 128, 255], i * 4); } x.putImageData(im, 0, 0); });
  // Para deslocar a malha usa-se uma versão mais macia: o detalhe fino fica para as normais.
  const soft = cv((x) => { const im = x.createImageData(N, N); for (let i = 0; i < N * N; i++) { let s = 0; for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) s += at((i % N) + p, Math.floor(i / N) + q); const v = (s / 25) * 255; im.data.set([v, v, v, 255], i * 4); } x.putImageData(im, 0, 0); });
  return { normalMap: new THREE.CanvasTexture(normal), displacementMap: new THREE.CanvasTexture(soft) };
}
/** Centro e raio pintado de cada emblema (em metades da largura): as pinturas não estão todas à mesma escala nem bem centradas. */
function crop(image) {
  const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(image, 0, 0, N, N);
  const a = x.getImageData(0, 0, N, N).data, solid = (u, v) => a[(Math.round(v) * N + Math.round(u)) * 4 + 3] > 200, h = N / 2;
  const run = (dx, dy) => { let r = 0; for (let k = 0; k < h; k++) if (solid(Math.min(N - 1, h + dx * k), Math.min(N - 1, h + dy * k))) r = k; return r; };
  const cx = h + (run(1, 0) - run(-1, 0)) / 2, cy = h + (run(0, 1) - run(0, -1)) / 2; let r = h;
  for (let k = 0; k < 90; k++) { const t = (k / 90) * 6.2832; let e = 0; for (let q = 0; q < h; q++) { const u = cx + Math.cos(t) * q, v = cy + Math.sin(t) * q; if (u >= 0 && v >= 0 && u < N - 1 && v < N - 1 && solid(u, v)) e = q; } r = Math.min(r, e); }
  // Fica só o que está pintado a toda a volta: a borda irregular desaparece debaixo do aro.
  r *= 0.985; const out = document.createElement('canvas'), k = image.width / N; out.width = out.height = 640; out.getContext('2d').drawImage(image, (cx - r) * k, (cy - r) * k, 2 * r * k, 2 * r * k, 0, 0, 640, 640);
  return out;
}
/** Disco em anéis, com vértices que cheguem para o relevo. */
function discGeometry(radius, rings, sides) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= rings; i++) for (let j = 0; j <= sides; j++) { const r = i / rings, a = (j / sides) * Math.PI * 2, x = Math.cos(a) * r, y = Math.sin(a) * r; pos.push(x * radius, y * radius, 0); uv.push(x / 2 + 0.5, y / 2 + 0.5); }
  for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) { const a = i * (sides + 1) + j, b = a + sides + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** Pequeno "céu" para o metal ter o que refletir: brasas de um lado, aurora do outro. */
function reflections(renderer) {
  const s = new THREE.Scene(), box = (color, x, y, z, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  s.background = new THREE.Color(0x0c1420);
  box(new THREE.Color(5.5, 3.6, 2), -5, 0, 2, 3, 6); box(new THREE.Color(1.6, 2.6, 2.8), 5, 2, -1, 4, 6); box(new THREE.Color(5, 4.6, 4), 0, 6, 1, 6, 2);
  const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, 0.03).texture; p.dispose(); return t;
}

function start() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.autoClear = false;
  const loader = new THREE.TextureLoader(), u = { map: { value: null }, t: { value: 0 }, zoom: { value: 1 }, aspect: { value: 1 }, img: { value: 0.5625 }, fireA: { value: new THREE.Vector2() }, fireB: { value: new THREE.Vector2() }, sway: { value: new THREE.Vector2() } };
  const back = new THREE.Scene(), flat = new THREE.Camera();
  back.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...BACKDROP, uniforms: u, depthTest: false, depthWrite: false })));

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60), ring = new THREE.Group();
  camera.position.set(0, 1.1, 9); camera.lookAt(0, 0, 0);
  scene.environment = reflections(renderer);
  const warm = new THREE.PointLight(0xffb880, 34), cold = new THREE.PointLight(0x9fd8e8, 9), key = new THREE.DirectionalLight(0xfff4e4, 2.4);
  warm.position.set(-4, 0.5, 4); cold.position.set(4, 3, -1); key.position.set(0, 4, 6); scene.add(warm, cold, key, ring);

  /** Fotografa cada medalhão em relevo, para o menu usar os mesmos em vez da imagem plana. */
  function portraits() {
    const size = 320, target = new THREE.WebGLRenderTarget(size, size, { samples: 4, colorSpace: THREE.SRGBColorSpace }), eye = new THREE.PerspectiveCamera(24, 1, 0.1, 20), data = new Uint8Array(size * size * 4), out = {};
    const set = new THREE.Scene(); set.environment = scene.environment; const l = new THREE.DirectionalLight(0xffe2b8, 2.1); l.position.set(-3, 4, 4); set.add(l, new THREE.AmbientLight(0xffffff, 0.12)); eye.position.z = 4.9;
    MODES.forEach((m, i) => {
      const c = coins[i].clone(); c.position.set(0, 0, 0); c.scale.setScalar(1); c.rotation.set(-0.16, -0.2, 0); set.add(c);
      renderer.setRenderTarget(target); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(set, eye); renderer.readRenderTargetPixels(target, 0, 0, size, size, data); set.remove(c);
      const cv = document.createElement('canvas'); cv.width = cv.height = size; const x = cv.getContext('2d'), im = x.createImageData(size, size);
      // O alvo já guarda a cor pronta para o ecrã; só falta virá-la, porque o WebGL conta as linhas de baixo para cima.
      for (let y = 0; y < size; y++) im.data.set(data.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
      x.putImageData(im, 0, 0); out[m] = cv.toDataURL();
    });
    renderer.setRenderTarget(null); target.dispose(); window.Medals = out;
    document.querySelectorAll('.modes img').forEach((im) => { im.src = out[im.dataset.mode]; });
  }
  let ready = 0;
  // Medalhões: a pintura em relevo num disco e um aro de bronze torneado, que tapa a borda e fecha o verso. Nada é recortado por
  // transparência, que era o que deixava riscos pretos à volta das moedas.
  const bronze = new THREE.MeshStandardMaterial({ color: 0x8a5c2c, metalness: 0.85, roughness: 0.42, envMapIntensity: 0.9 }), face = discGeometry(0.87, 56, 112);
  const rim = new THREE.LatheGeometry([[0, -0.13], [0.86, -0.13], [0.925, -0.115], [0.95, -0.08], [0.95, 0.08], [0.94, 0.13], [0.91, 0.155], [0.88, 0.15], [0.86, 0.115], [0.85, 0.04]].map(([r, y]) => new THREE.Vector2(r, y)), 96).rotateX(Math.PI / 2);
  const coins = MODES.map((m) => {
    const mat = new THREE.MeshStandardMaterial({ metalness: 0.3, roughness: 0.5, envMapIntensity: 0.9 }), g = new THREE.Group(), front = new THREE.Mesh(face, mat);
    front.position.z = 0.055; g.add(new THREE.Mesh(rim, bronze), front); g.visible = false; ring.add(g);
    new THREE.ImageLoader().load(`art/item/emblem_${m}.webp`, (image) => {
      const cut = crop(image), map = new THREE.CanvasTexture(cut); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
      Object.assign(mat, relief(cut), { map, displacementScale: 0.13 }); mat.normalScale.set(1.4, 1.4); mat.needsUpdate = true; g.visible = true;
      if (++ready === MODES.length) requestAnimationFrame(portraits);
    });
    return g;
  });
  // Feixe de luz que sobe do círculo do altar.
  const halo = loader.load('art/ui/halo.webp'), beam = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 6.4), new THREE.MeshBasicMaterial({ map: halo, color: 0x4fd6b0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.4 }));
  beam.position.z = -2.4; scene.add(beam);

  /** Partículas num só desenho. @param {number} up 1 sobe (faíscas), -1 desce (neve). */
  const cloud = (count, color, size, up) => {
    const pos = new Float32Array(count * 3), seed = Array.from({ length: count }, () => [Math.random() * 6.3, 0.35 + Math.random() * 0.8]);
    for (let i = 0; i < count; i++) pos.set([(Math.random() - 0.5) * 9, (Math.random() - 0.5) * 11, Math.random() * 7 - 3], i * 3);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({ size, map: soft, color, transparent: true, depthWrite: false, blending: up > 0 ? THREE.AdditiveBlending : THREE.NormalBlending, opacity: 0.85 }));
    p.frustumCulled = false; scene.add(p);
    return (t, dt) => { for (let i = 0; i < count; i++) { let y = pos[i * 3 + 1] + up * seed[i][1] * dt; if (Math.abs(y) > 5.6) y = -5.5 * up; pos[i * 3 + 1] = y; pos[i * 3] += Math.sin(t + seed[i][0]) * dt * 0.22; } g.attributes.position.needsUpdate = true; };
  };
  const soft = dot(), snow = cloud(110, 0xe6f2ff, 0.075, -1), sparks = cloud(36, 0xff9a3c, 0.1, 1);

  let ratio = Math.min(2, devicePixelRatio || 1), state = document.body.classList.contains('in-menu') ? 'menu' : 'opening', mix = state === 'menu' ? 1 : 0, last = 0, slow = 0;
  const aim = new THREE.Vector2(), rooms = {};
  /** Escolhe a pintura ao alto ou ao baixo; só descarrega a que faz falta. As tochas ficam em sítios diferentes. @param {boolean} wide */
  function scenery(wide) {
    const name = wide ? 'wide_altar_aurora' : 'altar_aurora';
    const use = () => { if (wide !== camera.aspect >= 1.1) return; u.map.value = rooms[name]; u.img.value = wide ? 16 / 9 : 9 / 16; u.fireA.value.set(wide ? 0.388 : 0.16, 0.49); u.fireB.value.set(wide ? 0.612 : 0.84, 0.49); };
    if (!rooms[name]) rooms[name] = loader.load(`art/bg/${name}.webp`, () => { rooms[name].ready = true; use(); }); else if (rooms[name].ready) use();
  }
  function size() {
    const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
    camera.aspect = u.aspect.value = w / h; scenery(w / h >= 1.1);
    // Em ecrãs estreitos a câmara recua, para os medalhões caberem sempre à largura.
    camera.position.z = Math.max(8.4, 5.1 / Math.min(1, w / h)); camera.updateProjectionMatrix();
  }
  size(); addEventListener('resize', size);
  addEventListener('world', (e) => { state = e.detail; });
  addEventListener('pointermove', (e) => aim.set(e.clientX / innerWidth - 0.5, 0.5 - e.clientY / innerHeight));

  function frame(now) {
    requestAnimationFrame(frame);
    // No menu bastam 30 imagens por segundo: o cenário está por trás e a bateria agradece.
    if (document.hidden || !u.map.value || now - last < (state === 'menu' ? 30 : 12)) return;
    const raw = now - last, dt = Math.min(0.05, raw / 1000), t = now / 1000; last = now;
    if (state === 'opening' && raw < 400) { slow = slow * 0.95 + raw * 0.05; if (slow > 26 && ratio > 1) { ratio = Math.max(1, ratio - 0.5); slow = 0; size(); } }
    mix += ((state === 'menu' ? 1 : 0) - mix) * Math.min(1, dt * 3.6);
    const move = calm ? 0 : 1;
    u.t.value = t * move; u.zoom.value = 1 + mix * 0.28 + Math.sin(t * 0.3) * 0.012 * move;
    u.sway.value.lerp(new THREE.Vector2((aim.x * 1.6 + Math.sin(t * 0.37)) * move, (aim.y * 1.2 + Math.sin(t * 0.29) * 0.6) * move), Math.min(1, dt * 3));
    ring.visible = beam.visible = mix < 0.98;
    coins.forEach((c, i) => {
      const a = (i / 5) * Math.PI * 2 + t * 0.42 * move, r = 1.3 + mix * 7, front = (Math.cos(a) + 1) / 2;
      c.position.set(Math.sin(a) * r * Math.min(1.75, Math.max(1, camera.aspect)), -0.25 + Math.sin(t * 1.3 + i) * 0.09 * move - (1 - front) * -0.55, Math.cos(a) * r * 0.9 + mix * 3);
      // A que passa à frente inclina-se para cima, de face para quem vê.
      const near = Math.pow(front, 7); c.position.y += near * 0.1;
      c.rotation.set(0.05 - near * 0.42, Math.sin(a) * 0.55 + Math.sin(t * 0.8 + i * 2) * 0.16 * move, 0); c.scale.setScalar(0.46 + front * 0.26);
    });
    beam.material.opacity = (0.34 + Math.sin(t * 1.7) * 0.06 * move) * (1 - mix); warm.intensity = 30 + Math.sin(t * 11) * Math.sin(t * 7.3) * 8 * move;
    if (move) { snow(t, dt); sparks(t, dt); }
    renderer.clear(); renderer.render(back, flat); renderer.render(scene, camera);
    canvas.classList.add('on');
  }
  requestAnimationFrame(frame);
}
try { start(); } catch (e) { canvas.remove(); console.info('Sem WebGL: fica o fundo parado.', e.message); }
