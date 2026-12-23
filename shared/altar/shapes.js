// Altar (comum a todos os modos): peças e materiais que mais do que um modo usa.
import * as THREE from '../vendor/three.min.js?v=4';
import { loft, roundPoly, radial, merge, tint, bar } from './geometry.js?v=12';

export const box = (h) => [[h, h], [-h, h], [-h, -h], [h, -h]];
export const GOLD = [1, 0.66, 0.24], IRON = [0.025, 0.03, 0.045];

/** Posição do reflexo que atravessa o altar; partilhada por todos os esmaltes. */
export const glint = { value: -99 };
/** Pedra polida: base escura, chanfro claro, sulco e almofada de esmalte. `b` encurta os recuos nas silhuetas estreitas. */
export function runeBody({ c, b }) {
  return loft(c, [
    { o: 0.05 * b, y: 0, c: 0.25 }, { o: 0.005, y: 0.05, c: 0.34 }, { o: 0, y: 0.18, c: 0.62 }, { o: 0.012 * b, y: 0.235, c: 0.92 }, { o: 0.045 * b, y: 0.275, c: 1.3 }, { o: 0.08 * b, y: 0.29, c: 1.3 },
    { o: 0.105 * b, y: 0.28, c: 0.8 }, { o: 0.125 * b, y: 0.262, c: 0.55 }, { o: 0.15 * b, y: 0.268, c: 0.78 }, { o: 0.15 * b, k: 0.86, y: 0.288, c: 0.98 }, { o: 0.15 * b, k: 0.6, y: 0.306, c: 1.08 }, { o: 0.15 * b, k: 0.3, y: 0.314, c: 1.14 },
  ], { y: 0.316, c: 1.16 });
}
/** Glifo: sulco escuro largo com ouro por dentro, para se ler sobre qualquer cor. */
export function glyph(strokes, k) {
  const groove = strokes.map(([a, b, c, d]) => bar(a * k, b * k, c * k, d * k, 0.062, [{ y: 0.3, c: 0.02 }, { y: 0.32, c: 0.02 }]));
  const gold = strokes.map(([a, b, c, d]) => bar(a * k, b * k, c * k, d * k, 0.036, [{ y: 0.31, c: 0.8 }, { o: 0.004, y: 0.33, c: 0.9 }, { o: 0.014, y: 0.338, c: 1 }]));
  return merge([...groove, ...gold]);
}
/** Medalha de ferro e ouro: a base comum da lança e do corvo. */
export const medal = () => loft(radial(() => 0.44), [{ o: 0.05, y: 0, c: [.2, .12, .04] }, { y: 0.06, c: [.5, .3, .1] }, { y: 0.2, c: GOLD }, { o: 0.03, y: 0.26, c: [1, .78, .4] }, { o: 0.075, y: 0.27, c: GOLD }, { o: 0.09, y: 0.225, c: [.3, .18, .06], cut: true }, { o: 0.1, y: 0.22, c: IRON }]);
/** Gelo: placa clara com cristais nos cantos, que se veem mesmo com uma runa em cima. */
export function iceSlab() {
  const spike = (x, z, h, r) => tint(new THREE.ConeGeometry(r, h, 5).translate(x, h / 2, z), 1.25);
  return merge([loft(roundPoly(box(0.49), 0.07, 3), [{ y: 0.005, c: 0.7 }, { y: 0.07, c: 1 }, { o: 0.035, y: 0.1, c: 1.5 }, { o: 0.07, y: 0.085, c: 0.9 }]), ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([a, b], i) => [spike(a * 0.42, b * 0.42, 0.3 + (i % 2) * 0.07, 0.075), spike(a * 0.33, b * 0.45, 0.17, 0.05), spike(a * 0.46, b * 0.31, 0.2, 0.05)])]);
}

/** Esmalte: orla luminosa e um reflexo que atravessa o altar de vez em quando. */
export const enamel = (o) => {
  const m = new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: 0.2, metalness: 0.02, envMapIntensity: 1 }, o));
  m.onBeforeCompile = (s) => {
    s.uniforms.uGlint = glint;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAlong;\nvarying vec3 vSpot;').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nvec4 wp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);\n#else\nvec4 wp = modelMatrix * vec4(transformed, 1.0);\n#endif\nvAlong = wp.xz;\n#ifdef USE_INSTANCING\nvSpot = vec3(wp.xz - (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz, transformed.y);\n#else\nvSpot = vec3(0.0);\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlint;\nvarying vec2 vAlong;\nvarying vec3 vSpot;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat rim = 1.0 - abs(dot(normal, normalize(vViewPosition)));\ntotalEmissiveRadiance += diffuseColor.rgb * (0.10 + 0.35 * rim * rim);\n// Crescente de brilho no alto da almofada, sempre do lado da luz, rode a mesa como rodar.\nfloat gloss = smoothstep(0.335, 0.30, length(vSpot.xy)) * smoothstep(0.25, 0.36, length(vSpot.xy - vec2(0.05, 0.13))) * smoothstep(0.255, 0.275, vSpot.z);\ntotalEmissiveRadiance += vec3(1.0, 0.98, 0.94) * 0.34 * gloss;\ntotalEmissiveRadiance += vec3(1.0, 0.95, 0.85) * 0.5 * smoothstep(0.55, 0.0, abs(vAlong.x + vAlong.y * 0.6 - uGlint));');
  };
  return m;
};
