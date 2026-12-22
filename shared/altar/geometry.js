// Altar (comum a todos os modos): geometria das peças. Tudo é gerado por "loft": um contorno (silhueta) que sobe por um perfil.
import * as THREE from '../vendor/three.min.js?v=4';

/**
 * Polígono com cantos redondos, no plano do tabuleiro.
 * @param {number[][]} pts Vértices [x, z], por ângulo crescente. @param {number} r Raio dos cantos. @param {number} seg Pontos por canto.
 * @returns {{x:number,z:number,nx:number,nz:number}[]} contorno com a normal para fora
 */
export function roundPoly(pts, r, seg = 5) {
  const out = [], count = pts.length;
  pts.forEach((v, i) => {
    const p = pts[(i + count - 1) % count], q = pts[(i + 1) % count];
    const unit = (a) => { const x = a[0] - v[0], z = a[1] - v[1], l = Math.hypot(x, z); return [x / l, z / l]; };
    const d1 = unit(p), d2 = unit(q), half = Math.acos(d1[0] * d2[0] + d1[1] * d2[1]) / 2;
    const bis = Math.hypot(d1[0] + d2[0], d1[1] + d2[1]), k = r / Math.sin(half) / bis;
    const cx = v[0] + (d1[0] + d2[0]) * k, cz = v[1] + (d1[1] + d2[1]) * k, t = r / Math.tan(half);
    const sign = d1[0] * d2[1] - d1[1] * d2[0] < 0 ? 1 : -1; // canto reentrante (cruz): a normal aponta para o centro do arco
    const a0 = Math.atan2(v[1] + d1[1] * t - cz, v[0] + d1[0] * t - cx), a1 = Math.atan2(v[1] + d2[1] * t - cz, v[0] + d2[0] * t - cx);
    const turn = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0));
    for (let j = 0; j <= seg; j++) { const a = a0 + (turn * j) / seg, c = Math.cos(a), s = Math.sin(a); out.push({ x: cx + c * r, z: cz + s * r, nx: c * sign, nz: s * sign }); }
  });
  return out;
}

/** Contorno a partir do raio em função do ângulo (círculo, trevo). */
export function radial(f, count = 48) {
  const at = (i) => { const a = (i / count) * Math.PI * 2, r = f(a); return [Math.cos(a) * r, Math.sin(a) * r]; };
  return Array.from({ length: count }, (_, i) => {
    const [x, z] = at(i), p = at(i - 1), q = at(i + 1), dx = q[0] - p[0], dz = q[1] - p[1], l = Math.hypot(dx, dz);
    return { x, z, nx: dz / l, nz: -dx / l };
  });
}

/**
 * Ergue um contorno por um perfil, do fundo para o topo, e fecha-o em cima.
 * @param {{x,z,nx,nz}[]} contour Silhueta.
 * @param {{o?:number,k?:number,y:number,c?:number|number[],cut?:boolean}[]} profile Por anel: recuo `o`, escala `k`, altura `y`,
 *   cor `c` (multiplica a do material: é daqui que vem a sombra na base e o brilho no chanfro) e `cut` para uma aresta viva.
 * @param {{y?:number,c?:number|number[]}} top Vértice central.
 */
export function loft(contour, profile, top = {}) {
  const pos = [], col = [], uv = [], idx = [], n = contour.length, H = profile[profile.length - 1].y;
  const paint = (c = 1) => (Array.isArray(c) ? col.push(...c) : col.push(c, c, c));
  const reach = Math.max(...contour.map((p) => Math.max(Math.abs(p.x), Math.abs(p.z)))) * 2;
  // A textura assenta de cima; os lados usam a orla da imagem em vez de um risco esticado.
  const map = (x, z, y) => { const k = 0.8 + 0.2 * Math.min(1, (H - y) / 0.4); uv.push(0.5 + (x / reach) * k, 0.5 - (z / reach) * k); };
  let ring = -1;
  profile.forEach((e, j) => {
    const o = e.o || 0, k = e.k ?? 1;
    const add = () => { for (const p of contour) { const x = (p.x - p.nx * o) * k, z = (p.z - p.nz * o) * k; pos.push(x, e.y, z); paint(e.c); map(x, z, e.y); } ring++; };
    add();
    if (j) for (let i = 0; i < n; i++) { const q = (i + 1) % n, a = (ring - 1) * n + i, b = (ring - 1) * n + q, c = ring * n + i, d = ring * n + q; idx.push(a, c, b, b, c, d); }
    if (e.cut) add(); // o anel repetido não partilha normais com o anterior
  });
  const o = pos.length / 3, last = profile[profile.length - 1];
  pos.push(0, top.y ?? last.y, 0); paint(top.c ?? last.c); uv.push(0.5, 0.5);
  for (let i = 0; i < n; i++) idx.push(o, ring * n + ((i + 1) % n), ring * n + i);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** Pinta uma geometria toda da mesma cor. */
export function tint(g, c) {
  const rgb = Array.isArray(c) ? c : [c, c, c], a = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < a.length; i++) a[i] = rgb[i % 3];
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}

/** Junta geometrias numa só, para serem um único desenho. As originais são libertadas. */
export function merge(list) {
  const names = ['position', 'normal', 'color', 'uv'], out = new THREE.BufferGeometry(), idx = [];
  let base = 0;
  for (const g of list) {
    const count = g.attributes.position.count;
    if (g.index) for (const i of g.index.array) idx.push(i + base); else for (let i = 0; i < count; i++) idx.push(i + base);
    base += count;
  }
  for (const name of names) {
    if (!list.every((g) => g.attributes[name])) continue;
    const size = list[0].attributes[name].itemSize, all = new Float32Array(base * size);
    let at = 0;
    for (const g of list) { all.set(g.attributes[name].array, at); at += g.attributes[name].array.length; }
    out.setAttribute(name, new THREE.BufferAttribute(all, size));
  }
  out.setIndex(idx); list.forEach((g) => g.dispose());
  return out;
}

/** Barra com pontas redondas entre dois pontos do plano: os traços das runas e da lança. */
export function bar(x1, z1, x2, z2, w, profile) {
  const len = Math.hypot(x2 - x1, z2 - z1) / 2, c = [];
  for (const side of [1, -1]) for (let i = 0; i <= 6; i++) { const a = (side > 0 ? -Math.PI / 2 : Math.PI / 2) + (Math.PI * i) / 6; c.push({ x: side * len + Math.cos(a) * w, z: Math.sin(a) * w, nx: Math.cos(a), nz: Math.sin(a) }); }
  return loft(c, profile).rotateY(-Math.atan2(z2 - z1, x2 - x1)).translate((x1 + x2) / 2, 0, (z1 + z2) / 2);
}
