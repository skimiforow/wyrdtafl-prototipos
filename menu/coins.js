// Moedas da abertura: a pintura de cada modo em relevo num disco e um aro de bronze torneado, que tapa a borda e fecha o verso. Nada é
// recortado por transparência, que era o que deixava riscos pretos à volta. O relevo vem já feito de tools/bake.js.
import * as THREE from '../shared/vendor/three.min.js?v=4';

export const MODES = ['fio', 'avalanche', 'brasas', 'jarls', 'drakkar'];
/** Disco em anéis, com vértices que cheguem para o relevo. */
function discGeometry(radius, rings, sides) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= rings; i++) for (let j = 0; j <= sides; j++) { const r = i / rings, a = (j / sides) * Math.PI * 2, x = Math.cos(a) * r, y = Math.sin(a) * r; pos.push(x * radius, y * radius, 0); uv.push(x / 2 + 0.5, y / 2 + 0.5); }
  for (let i = 0; i < rings; i++) for (let j = 0; j < sides; j++) { const a = i * (sides + 1) + j, b = a + sides + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** Pequeno "céu" para o metal ter o que refletir: brasas de um lado, aurora do outro. */
export function reflections(renderer) {
  const s = new THREE.Scene(), box = (color, x, y, z, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  s.background = new THREE.Color(0x0c1420);
  box(new THREE.Color(5.5, 3.6, 2), -5, 0, 2, 3, 6); box(new THREE.Color(1.6, 2.6, 2.8), 5, 2, -1, 4, 6); box(new THREE.Color(5, 4.6, 4), 0, 6, 1, 6, 2);
  const p = new THREE.PMREMGenerator(renderer), t = p.fromScene(s, 0.03).texture; p.dispose(); return t;
}


/**
 * Cria as cinco moedas, ainda escondidas.
 * @param {THREE.WebGLRenderer} renderer @param {THREE.TextureLoader} loader @param {string} base Pasta da arte, vista da página.
 * @returns {Promise<{coins:THREE.Group[],environment:THREE.Texture}>}
 */
export async function createCoins(renderer, loader, base = 'art/') {
  const bronze = new THREE.MeshStandardMaterial({ color: 0x8a5c2c, metalness: 0.85, roughness: 0.42, envMapIntensity: 0.9 }), face = discGeometry(0.87, 56, 112);
  const rim = new THREE.LatheGeometry([[0, -0.13], [0.86, -0.13], [0.925, -0.115], [0.95, -0.08], [0.95, 0.08], [0.94, 0.13], [0.91, 0.155], [0.88, 0.15], [0.86, 0.115], [0.85, 0.04]].map(([r, y]) => new THREE.Vector2(r, y)), 96).rotateX(Math.PI / 2);
  const coins = await Promise.all(MODES.map(async (m) => {
    const [map, normalMap, displacementMap] = await Promise.all(['face', 'normal', 'height'].map((k) => loader.loadAsync(`${base}coin/${m}_${k}.webp`)));
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    const mat = new THREE.MeshStandardMaterial({ metalness: 0.3, roughness: 0.5, envMapIntensity: 0.9, map, normalMap, displacementMap, displacementScale: 0.13 }), g = new THREE.Group(), front = new THREE.Mesh(face, mat);
    mat.normalScale.set(1.4, 1.4); front.position.z = 0.055; g.add(new THREE.Mesh(rim, bronze), front); g.visible = false; return g;
  }));
  return { coins, environment: reflections(renderer) };
}
