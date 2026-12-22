// Altar (comum a todos os modos): efeitos. Tudo sai de reservas fixas; nada se cria a meio de uma jogada.
import * as THREE from '../vendor/three.min.js?v=4';
import { RAVEN } from './textures.js?v=11';

/**
 * @param {THREE.Object3D} parent Mesa: os efeitos rodam com ela. @param {object} tex Texturas.
 */
export function createEffects(parent, tex) {
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), face = new THREE.Quaternion(), pos = new THREE.Vector3(), size = new THREE.Vector3(), color = new THREE.Color(), axis = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const add = (map) => new THREE.MeshBasicMaterial({ map, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false });
  const pool = (cap, geometry, material, order) => {
    const mesh = new THREE.InstancedMesh(geometry, material, cap);
    mesh.setColorAt(0, color.set('#fff')); mesh.frustumCulled = false; mesh.renderOrder = order; mesh.count = 0; mesh.visible = false; parent.add(mesh);
    return { mesh, cap, live: [], free: Array.from({ length: cap }, () => ({ c: new THREE.Color() })) };
  };
  const flat = () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const sparks = pool(220, new THREE.PlaneGeometry(1, 1), add(tex.spark), 12), rings = pool(24, flat(), add(tex.halo), 10), beams = pool(48, flat(), add(tex.beam), 11);
  const shards = pool(160, new THREE.TetrahedronGeometry(0.5), new THREE.MeshStandardMaterial({ roughness: 0.25, flatShading: true }), 0);
  const pools = [sparks, rings, beams, shards];
  /** Tira um elemento da reserva; com ela vazia o efeito simplesmente não aparece. */
  const take = (p, c, life, data) => { const e = p.free.pop(); if (!e) return; e.c.set(c); e.t = 0; e.life = life; Object.assign(e, data); p.live.push(e); };
  const rnd = (a, b) => a + Math.random() * (b - a);

  // Corvos: corpo e duas asas que batem.
  const body = new THREE.ShapeGeometry(outline()).scale(0.022, -0.022, 1).rotateX(-Math.PI / 2), wing = new THREE.BufferGeometry();
  wing.setAttribute('position', new THREE.Float32BufferAttribute([-.16, 0, 0, .2, 0, 0, .06, 0, .62, -.16, 0, 0, .06, 0, .62, -.2, 0, .5, -.16, 0, 0, -.2, 0, .5, -.36, 0, .3], 3)); wing.computeVertexNormals();
  const black = new THREE.MeshBasicMaterial({ color: '#0c1118', side: THREE.DoubleSide }), sheen = new THREE.MeshBasicMaterial({ color: '#2b4254', side: THREE.DoubleSide });
  const ravens = Array.from({ length: 5 }, () => { const g = new THREE.Group(), w = [1, -1].map((s) => { const x = new THREE.Mesh(wing, sheen); x.scale.z = s; return x; }); g.add(new THREE.Mesh(body, black), ...w); g.visible = false; parent.add(g); return { g, w, on: false }; });
  function outline() {
    // O mesmo corvo da medalha, amostrado do traçado SVG para não haver dois desenhos diferentes.
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('d', RAVEN);
    const len = p.getTotalLength(), s = new THREE.Shape();
    for (let i = 0; i < 48; i++) { const a = p.getPointAtLength((len * i) / 48); i ? s.lineTo(a.x, a.y) : s.moveTo(a.x, a.y); }
    return s;
  }

  const fx = {
    /** Estilhaços e faíscas de uma peça partida. Coordenadas já no referencial da mesa. */
    shatter(x, z, c, count = 5, power = 1) {
      for (let i = 0; i < count; i++) { const a = rnd(0, 6.28), v = rnd(0.8, 2.6) * power; take(shards, c, rnd(420, 700), { x: x + Math.cos(a) * 0.15, y: 0.25, z: z + Math.sin(a) * 0.15, vx: Math.cos(a) * v, vy: rnd(2.2, 4.6) * power, vz: Math.sin(a) * v, r: rnd(0.12, 0.24), w: rnd(4, 14), ax: rnd(-1, 1), ay: rnd(-1, 1) }); }
      fx.sparkle(x, z, c, 3, power);
      take(sparks, c, 260, { x, y: 0.35, z, vx: 0, vy: 0, vz: 0, r: 1.7 * power, g: 0 });
    },
    sparkle(x, z, c, count, power = 1) { for (let i = 0; i < count; i++) { const a = rnd(0, 6.28), v = rnd(0.4, 2.4) * power; take(sparks, c, rnd(350, 750), { x, y: rnd(0.2, 0.5), z, vx: Math.cos(a) * v, vy: rnd(1, 3.6) * power, vz: Math.sin(a) * v, r: rnd(0.12, 0.3), g: 5 }); } },
    /** Poeira curta onde uma peça aterra. */
    dust(x, z) { take(sparks, '#5a6470', 320, { x, y: 0.06, z, vx: rnd(-0.5, 0.5), vy: 0.4, vz: rnd(-0.5, 0.5), r: 0.7, g: 0 }); },
    ring(x, z, r, c, life) { take(rings, c, life, { x, y: 0.36, z, r }); },
    beam(x1, z1, x2, z2, w, c, life, y = 0.4) { take(beams, c, life, { x: (x1 + x2) / 2, y, z: (z1 + z2) / 2, len: Math.hypot(x2 - x1, z2 - z1), turn: -Math.atan2(z2 - z1, x2 - x1), w }); },
    /** Corvo que voa em arco de uma casa a outra. */
    raven(x1, z1, x2, z2, life) { const r = ravens.find((e) => !e.on); if (r) Object.assign(r, { on: true, t: 0, life, x1, z1, x2, z2 }); },
    clear() { for (const p of pools) while (p.live.length) p.free.push(p.live.pop()); ravens.forEach((r) => { r.on = false; r.g.visible = false; }); },
    get alive() { return pools.some((p) => p.live.length) || ravens.some((r) => r.on); },
    /** Avança `dt` ms. @param {THREE.Camera} camera Para as faíscas olharem para quem joga. */
    update(dt, camera) {
      const s = dt / 1000;
      face.copy(parent.quaternion).invert().multiply(camera.quaternion);
      for (const p of pools) {
        for (let i = p.live.length - 1; i >= 0; i--) { const e = p.live[i]; if ((e.t += dt) >= e.life) { p.live[i] = p.live[p.live.length - 1]; p.live.pop(); p.free.push(e); } }
        p.live.forEach((e, i) => {
          const k = e.t / e.life, fade = 1 - k;
          if (p === sparks || p === shards) { e.vy -= (p === shards ? 11 : e.g) * s; e.x += e.vx * s; e.y += e.vy * s; e.z += e.vz * s; if (p === shards && e.y < 0.05 && e.vy < 0) { e.y = 0.05; e.vy *= -0.35; e.vx *= 0.6; e.vz *= 0.6; } }
          pos.set(e.x, e.y, e.z);
          if (p === sparks) { q.copy(face); size.setScalar(e.r * (e.g ? 0.4 + 0.6 * fade : 0.6 + 0.6 * k)); color.copy(e.c).multiplyScalar(fade * (e.g ? 1.6 : 1)); }
          else if (p === shards) { q.setFromAxisAngle(axis.set(e.ax, e.ay, 0.5).normalize(), e.w * e.t / 1000); size.setScalar(e.r * Math.min(1, fade * 2.5)); color.copy(e.c); }
          else if (p === rings) { q.identity(); size.setScalar(e.r * 2 * (1 - Math.pow(fade, 3)) + 0.01); color.copy(e.c).multiplyScalar(fade * 1.3); }
          else { q.setFromAxisAngle(up, e.turn); size.set(e.len, 1, e.w * (0.25 + 0.75 * fade)); color.copy(e.c).multiplyScalar(Math.min(1, fade * 1.8) * 1.5); }
          p.mesh.setMatrixAt(i, m4.compose(pos, q, size)); p.mesh.setColorAt(i, color);
        });
        p.mesh.count = p.live.length; p.mesh.visible = p.live.length > 0;
        if (p.mesh.visible) { p.mesh.instanceMatrix.needsUpdate = true; p.mesh.instanceColor.needsUpdate = true; }
      }
      for (const r of ravens) {
        if (!r.on) continue;
        const k = Math.min(1, (r.t += dt) / r.life), e = k * k * (3 - 2 * k), h = Math.sin(k * Math.PI), flap = Math.sin(r.t / 38) * 0.75;
        r.on = r.g.visible = k < 1;
        r.g.position.set(r.x1 + (r.x2 - r.x1) * e, 0.6 + h * 1.5, r.z1 + (r.z2 - r.z1) * e); r.g.rotation.y = -Math.atan2(r.z2 - r.z1, r.x2 - r.x1); r.g.scale.setScalar(0.85 + h * 0.6);
        r.w[0].rotation.x = -flap; r.w[1].rotation.x = flap;
      }
    },
  };
  return fx;
}
