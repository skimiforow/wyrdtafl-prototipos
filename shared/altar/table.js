// Altar (comum a todos os modos): mesa 3D pronta a usar por um puzzle. Junta cena, efeitos, peças repetidas,
// animações e toque; cada modo só diz que peças existem e onde estão em cada frame.
import * as THREE from '../vendor/three.min.js?v=4';
import { loadTextures } from './textures.js?v=12';
import { createScene } from './scene.js?v=12';
import { createEffects } from './effects.js?v=12';
import { glint } from './shapes.js?v=12';

export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Explica a falta de WebGL em vez de deixar o ecrã vazio. */
export function sorry(ui, error) {
  console.warn(error); document.getElementById('board')?.remove();
  ui.stage.append(UI.el('p', 'sorry', 'Este jogo precisa de gráficos 3D (WebGL), que este browser não tem ou desligou. Atualiza o browser, ativa a aceleração gráfica ou experimenta noutro telemóvel.')); ui.tip('');
}

/**
 * Cria a mesa.
 * @param {object} ui Moldura (UI.mount). @param {{pitch?:number,tiles?:boolean,ambient?:number}} o Inclinação da câmara, chão de pedra e
 *   intervalo (ms) entre desenhos com tudo parado.
 * @returns {Promise<object>} mesa; o modo define `table.onDraw(now, dt)` e chama `table.put()` para cada peça
 */
export async function createTable(ui, { pitch = 1.12, tiles = true, ambient = 60 } = {}) {
  const cv = document.createElement('canvas'); cv.id = 'board'; ui.stage.append(cv);
  const [tex] = await Promise.all([loadTextures(), document.fonts.load('900 40px Cinzel').catch(() => {})]);
  const view = createScene(cv, ui.stage, tex, { tiles }), fx = createEffects(view.board, tex), batches = {}, tweens = [], cam = { pitch, zoom: 1 }, jolt = { t: 1e9, power: 0 };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), pos = new THREE.Vector3(), size = new THREE.Vector3(), color = new THREE.Color();
  let n = 5, dirty = true, last = 0, slow = 0, run = 0;

  const table = {
    tex, fx, view, board: view.board, metal: view.metal, onDraw() {},
    get n() { return n; }, get run() { return run; },
    /** Regista um tipo de peça, desenhado de uma só vez por muitas que haja. */
    batch(name, geometry, material, order = 0, cap = 100) {
      const mesh = new THREE.InstancedMesh(geometry, material, cap);
      mesh.setColorAt(0, color.set('#fff')); mesh.frustumCulled = false; mesh.renderOrder = order; mesh.count = 0; mesh.visible = false; view.board.add(mesh);
      batches[name] = { mesh, cap };
    },
    /**
     * Põe uma peça neste frame.
     * @param {string} name Tipo. @param {number} x @param {number} z Posição na mesa. @param {object} o Altura `y`, volta `turn`, inclinação `tilt`,
     *   escala `s` ou `sx/sy/sz` e `tone` (número ou THREE.Color).
     */
    put(name, x, z, { y = 0, turn = 0, tilt = 0, s = 1, sx = s, sy = s, sz = s, tone = 1 } = {}) {
      const { mesh, cap } = batches[name];
      if (mesh.count >= cap || s <= 0.001) return;
      mesh.setMatrixAt(mesh.count, m4.compose(pos.set(x, y, z), q.setFromEuler(e.set(tilt, turn, 0, 'YXZ')), size.set(sx, sy, sz)));
      mesh.setColorAt(mesh.count, tone.isColor ? tone : color.setScalar(tone)); mesh.count++;
    },
    /** Casa → centro na mesa. */
    at: (c) => [(c % n) - (n - 1) / 2, Math.floor(c / n) - (n - 1) / 2],
    /** Abre um nível: refaz o altar e cancela o que ainda se mexia do anterior. */
    open(k) {
      if (!asked) { asked = true; setTimeout(begin); }
      run++; n = k; document.getElementById('sheet')?.remove(); tweens.length = 0; fx.clear(); jolt.t = 1e9; view.build(n, null); view.resize(); dirty = true;
      if (!calm) table.tween(750, (t) => { cam.pitch = pitch - 0.34 * Math.pow(1 - t, 3); }); else cam.pitch = pitch;
    },
    redraw() { dirty = true; },
    tween: (ms, fn, wait = 0) => new Promise((done) => tweens.push({ t0: performance.now() + wait, ms, fn, done })),
    shake(power) { if (!calm) { jolt.t = 0; jolt.power = power; } },
    /** @returns {number} casa debaixo do dedo, ou -1 */
    cellAt(x, y) { const r = cv.getBoundingClientRect(), [a, b] = view.unproject([x - r.left, y - r.top]), c = Math.round(a), d = Math.round(b); return c < 0 || d < 0 || c >= n || d >= n ? -1 : d * n + c; },
    /** Centro de uma casa em coordenadas da página. */
    point(c, h = 0.25) { const r = cv.getBoundingClientRect(), p = view.project(c % n, Math.floor(c / n), h); return [p[0] + r.left, p[1] + r.top]; },
    canvas: cv, stats: () => ({ calls: view.renderer.info.render.calls, triangles: view.renderer.info.render.triangles, ratio: view.ratio }),
  };

  let ready = false, asked = false;
  function frame(now) {
    requestAnimationFrame(frame); if (!ready) return;
    if (document.hidden) { last = now; return; }
    const busy = dirty || tweens.length || fx.alive || jolt.t < 260;
    if (!busy && now - last < ambient) return;
    const raw = now - last, dt = Math.min(50, raw); last = now;
    // Só conta a cadência com animação seguida: parado, o intervalo é de propósito.
    if (busy && raw < 200) { slow = slow * 0.94 + raw * 0.06; if (slow > 25 && view.lowerQuality()) slow = 12; }
    dirty = false;
    for (const t of tweens.slice()) { const k = Math.min(1, (now - t.t0) / t.ms); if (k < 0) continue; if (!tweens.includes(t)) continue; t.fn(k); if (k >= 1) { tweens.splice(tweens.indexOf(t), 1); t.done(); } }
    for (const k in batches) batches[k].mesh.count = 0;
    glint.value = calm ? -99 : ((now / 5200) % 1) * n * 5 - n * 2.5;
    table.onDraw(now, dt);
    for (const k in batches) { const { mesh } = batches[k]; if ((mesh.visible = mesh.count > 0)) { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; } }
    jolt.t += dt; const p = jolt.t < 260 ? jolt.power * (1 - jolt.t / 260) : 0;
    view.aim(0, cam, [Math.sin(jolt.t / 17) * p, Math.sin(jolt.t / 23) * p * 0.6, Math.cos(jolt.t / 19) * p]);
    fx.update(dt, view.camera); view.render();
  }
  /** Prepara os programas gráficos sem prender o ecrã, já com todas as peças do modo registadas; a entrada começa quando há o que ver. */
  async function begin() {
    const from = performance.now(); await view.prepare(); const late = performance.now() - from; tweens.forEach((t) => { t.t0 += late; });
    ready = true; last = performance.now(); dirty = true; document.dispatchEvent(new Event('wyrd:drawn'));
  }
  new ResizeObserver(() => { view.resize(); dirty = true; }).observe(ui.stage);
  requestAnimationFrame(frame);
  return table;
}

/** Sombra macia e clarão, que quase todas as peças usam. */
export function commonBatches(table) {
  const flat = () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  table.batch('shadow', flat(), new THREE.MeshBasicMaterial({ map: table.tex.blob, transparent: true, opacity: 0.62, depthWrite: false }), 1, 160);
  table.batch('halo', flat(), new THREE.MeshBasicMaterial({ map: table.tex.spark, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), 2, 160);
}
/** Disco com um número pintado. @returns {THREE.Texture} */
export function numberFace(text, lit) {
  const c = document.createElement('canvas'); c.width = c.height = 160; const x = c.getContext('2d'), g = x.createRadialGradient(60, 50, 6, 80, 80, 86);
  g.addColorStop(0, lit ? '#fff3bd' : '#fffaf0'); g.addColorStop(1, lit ? '#f0a92e' : '#cdb88c'); x.fillStyle = g; x.fillRect(0, 0, 160, 160);
  x.font = `900 ${String(text).length > 1 ? 82 : 104}px Cinzel,Georgia,serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff8'; x.fillText(text, 80, 90); x.fillStyle = '#2a1303'; x.fillText(text, 80, 86);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
