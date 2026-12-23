// Cenário vivo da abertura e do menu: o altar pintado ganha profundidade, aurora a mexer, tochas,
// neve e cinco medalhões em 3D, um por modo. Se o WebGL falhar, fica a imagem de fundo do CSS.
import * as THREE from '../shared/vendor/three.min.js?v=4';
import { createCoins } from './coins.js?v=12';

const canvas = document.getElementById('world'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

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
function start() {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.autoClear = false;
  renderer.debug.checkShaderErrors = false; // a verificação obriga a esperar pela placa gráfica: num tablet lento custava segundos
  const loader = new THREE.TextureLoader(), u = { map: { value: null }, t: { value: 0 }, zoom: { value: 1 }, aspect: { value: 1 }, img: { value: 0.5625 }, fireA: { value: new THREE.Vector2() }, fireB: { value: new THREE.Vector2() }, sway: { value: new THREE.Vector2() } };
  const back = new THREE.Scene(), flat = new THREE.Camera();
  back.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...BACKDROP, uniforms: u, depthTest: false, depthWrite: false })));

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60), ring = new THREE.Group();
  camera.position.set(0, 1.1, 9); camera.lookAt(0, 0, 0);
  const warm = new THREE.PointLight(0xffb880, 34), cold = new THREE.PointLight(0x9fd8e8, 9), key = new THREE.DirectionalLight(0xfff4e4, 2.4);
  warm.position.set(-4, 0.5, 4); cold.position.set(4, 3, -1); key.position.set(0, 4, 6); scene.add(warm, cold, key, ring);

  // As moedas só existem na abertura: quem volta de um jogo entra direto no menu e não paga por elas.
  let coins = [], asked = false;
  async function mint() {
    if (asked) return; asked = true;
    const made = await createCoins(renderer, loader); scene.environment = made.environment; made.coins.forEach((c) => { ring.add(c); });
    // Os programas gráficos preparam-se em segundo plano; só depois é que as moedas entram em cena.
    ring.visible = true; await renderer.compileAsync(scene, camera).catch(() => {}); coins = made.coins; coins.forEach((c) => { c.visible = true; });
  }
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
    if (state === 'opening') mint();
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
