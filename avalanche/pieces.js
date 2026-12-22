// Avalanche: aspeto das peças. Cada tipo é um InstancedMesh: 60 peças custam cerca de 20 desenhos.
import * as THREE from '../shared/vendor/three.min.js?v=4';
import { loft, roundPoly, radial, merge, tint, bar } from './geometry.js?v=4';

export const COLORS = ['#d74527', '#f9d743', '#45ca7f', '#206ff0', '#d774cb'];
// Uma silhueta por cor, para se distinguirem também sem ver a cor.
const box = (h) => [[h, h], [-h, h], [-h, -h], [h, -h]];
const CROSS = [[.18, .44], [-.18, .44], [-.18, .18], [-.44, .18], [-.44, -.18], [-.18, -.18], [-.18, -.44], [.18, -.44], [.18, -.18], [.44, -.18], [.44, .18], [.18, .18]];
const HEX = Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * Math.PI * 2 + Math.PI / 6; return [Math.cos(a) * 0.475, Math.sin(a) * 0.475]; });
const SHAPES = [
  { c: roundPoly(box(0.4), 0.11), b: 0.8 }, { c: radial(() => 0.425), b: 1.1 },
  { c: radial((a) => 0.335 + 0.115 * Math.pow(Math.abs(Math.sin(2 * a)), 0.8), 72), b: 0.8 },
  { c: roundPoly(HEX, 0.09), b: 0.8 }, { c: roundPoly(CROSS, 0.07), b: 0.5 },
];
// Runas em traços: nem todos os telemóveis têm letra rúnica.
const GLYPHS = [[[.12, -.2, -.12, 0], [-.12, 0, .12, .2]], [[.1, -.2, -.1, -.05], [-.1, -.05, .1, .05], [.1, .05, -.1, .2]], [[0, -.2, 0, .2], [0, 0, -.14, -.17], [0, 0, .14, -.17]], [[-.11, -.2, -.11, .2], [.11, -.2, .11, .2], [-.11, -.05, .11, .05]], [[0, -.2, .12, -.06], [.12, -.06, -.12, .2], [0, -.2, -.12, -.06], [-.12, -.06, .12, .2]]];
const GOLD = [1, 0.66, 0.24], IRON = [0.025, 0.03, 0.045];

/** Pedra polida: base escura, chanfro claro, sulco e almofada de esmalte. `b` encurta os recuos nas silhuetas estreitas. */
function runeBody({ c, b }) {
  return loft(c, [
    { o: 0.05 * b, y: 0, c: 0.25 }, { o: 0.005, y: 0.05, c: 0.34 }, { o: 0, y: 0.18, c: 0.62 }, { o: 0.012 * b, y: 0.235, c: 0.92 }, { o: 0.045 * b, y: 0.275, c: 1.3 }, { o: 0.08 * b, y: 0.29, c: 1.3 },
    { o: 0.105 * b, y: 0.28, c: 0.8 }, { o: 0.125 * b, y: 0.262, c: 0.55 }, { o: 0.15 * b, y: 0.268, c: 0.78 }, { o: 0.15 * b, k: 0.86, y: 0.288, c: 0.98 }, { o: 0.15 * b, k: 0.6, y: 0.306, c: 1.08 }, { o: 0.15 * b, k: 0.3, y: 0.314, c: 1.14 },
  ], { y: 0.316, c: 1.16 });
}
/** Glifo: sulco escuro largo com ouro por dentro, para se ler sobre qualquer cor. */
function glyph(strokes, k) {
  const groove = strokes.map(([a, b, c, d]) => bar(a * k, b * k, c * k, d * k, 0.062, [{ y: 0.3, c: 0.02 }, { y: 0.32, c: 0.02 }]));
  const gold = strokes.map(([a, b, c, d]) => bar(a * k, b * k, c * k, d * k, 0.036, [{ y: 0.31, c: 0.8 }, { o: 0.004, y: 0.33, c: 0.9 }, { o: 0.014, y: 0.338, c: 1 }]));
  return merge([...groove, ...gold]);
}
/** Medalha de ferro e ouro: a base comum da lança e do corvo. */
const medal = () => loft(radial(() => 0.44), [{ o: 0.05, y: 0, c: [.2, .12, .04] }, { y: 0.06, c: [.5, .3, .1] }, { y: 0.2, c: GOLD }, { o: 0.03, y: 0.26, c: [1, .78, .4] }, { o: 0.075, y: 0.27, c: GOLD }, { o: 0.09, y: 0.225, c: [.3, .18, .06], cut: true }, { o: 0.1, y: 0.22, c: IRON }]);
/** Argola torcida de dois fios, como os braceletes viking. */
function armRing() {
  class Strand extends THREE.Curve {
    constructor(phase) { super(); this.phase = phase; }
    getPoint(t, out = new THREE.Vector3()) { const a = t * Math.PI * 2, w = a * 7 + this.phase, r = 0.285 + Math.cos(w) * 0.052; return out.set(Math.cos(a) * r, 0.2 + Math.sin(w) * 0.052, Math.sin(a) * r); }
  }
  return merge([0, Math.PI].map((p) => tint(new THREE.TubeGeometry(new Strand(p), 110, 0.064, 8, true), [1, 0.6, 0.18])));
}
function lanceArrow() {
  const p = [{ y: 0.22, c: [.5, .3, .08] }, { y: 0.31, c: [1, .72, .3] }, { o: 0.02, y: 0.335, c: [1, .86, .5] }];
  return merge([medal(), bar(-.24, 0, .24, 0, 0.062, p), ...[1, -1].flatMap((s) => [bar(s * .32, 0, s * .15, .17, 0.062, p), bar(s * .32, 0, s * .15, -.17, 0.062, p)])]);
}
function crystal() {
  const g = new THREE.IcosahedronGeometry(0.45, 0), n = g.attributes.position.count, col = new Float32Array(n * 3), c = new THREE.Color();
  for (let i = 0; i < n; i += 3) { c.set(COLORS[(i / 3) % 5]).lerp(new THREE.Color('#fff'), 0.06); for (let j = 0; j < 3; j++) c.toArray(col, (i + j) * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
  return g.scale(1, 1.05, 1).translate(0, 0.36, 0);
}
/** Gelo: placa clara com cristais nos cantos, que se veem mesmo com uma runa em cima. */
function iceSlab() {
  const spike = (x, z, h, r) => tint(new THREE.ConeGeometry(r, h, 5).translate(x, h / 2, z), 1.25);
  return merge([loft(roundPoly(box(0.49), 0.07, 3), [{ y: 0.005, c: 0.7 }, { y: 0.07, c: 1 }, { o: 0.035, y: 0.1, c: 1.5 }, { o: 0.07, y: 0.085, c: 0.9 }]), ...[[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([a, b], i) => [spike(a * 0.42, b * 0.42, 0.3 + (i % 2) * 0.07, 0.075), spike(a * 0.33, b * 0.45, 0.17, 0.05), spike(a * 0.46, b * 0.31, 0.2, 0.05)])]);
}

/**
 * Prepara todos os tipos de peça.
 * @param {THREE.Object3D} parent Onde entram (a mesa). @param {object} tex Texturas. @param {THREE.Material} metal Metal partilhado com o altar.
 */
export function createPieces(parent, tex, metal) {
  const glint = { value: -99 }, batches = {}, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), pos = new THREE.Vector3(), size = new THREE.Vector3(), color = new THREE.Color();
  /** Esmalte: orla luminosa e um reflexo que atravessa o altar de vez em quando. */
  const enamel = (o) => {
    const m = new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: 0.2, metalness: 0.02, envMapIntensity: 1 }, o));
    m.onBeforeCompile = (s) => {
      s.uniforms.uGlint = glint;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vAlong;\nvarying vec3 vSpot;').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nvec4 wp = modelMatrix * instanceMatrix * vec4(transformed, 1.0);\n#else\nvec4 wp = modelMatrix * vec4(transformed, 1.0);\n#endif\nvAlong = wp.xz;\n#ifdef USE_INSTANCING\nvSpot = vec3(wp.xz - (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz, transformed.y);\n#else\nvSpot = vec3(0.0);\n#endif');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlint;\nvarying vec2 vAlong;\nvarying vec3 vSpot;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat rim = 1.0 - abs(dot(normal, normalize(vViewPosition)));\ntotalEmissiveRadiance += diffuseColor.rgb * (0.10 + 0.35 * rim * rim);\n// Crescente de brilho no alto da almofada, sempre do lado da luz, rode a mesa como rodar.\nfloat gloss = smoothstep(0.335, 0.30, length(vSpot.xy)) * smoothstep(0.25, 0.36, length(vSpot.xy - vec2(0.05, 0.13))) * smoothstep(0.255, 0.275, vSpot.z);\ntotalEmissiveRadiance += vec3(1.0, 0.98, 0.94) * 0.34 * gloss;\ntotalEmissiveRadiance += vec3(1.0, 0.95, 0.85) * 0.5 * smoothstep(0.55, 0.0, abs(vAlong.x + vAlong.y * 0.6 - uGlint));');
    };
    return m;
  };
  const batch = (name, geometry, material, order = 0, cap = 80) => {
    const mesh = new THREE.InstancedMesh(geometry, material, cap);
    mesh.setColorAt(0, color.set('#fff')); mesh.frustumCulled = false; mesh.renderOrder = order; mesh.count = 0; mesh.visible = false;
    parent.add(mesh); batches[name] = mesh;
  };
  batch('shadow', new THREE.PlaneGeometry(1.25, 1.25).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex.blob, transparent: true, opacity: 0.62, depthWrite: false }), 1);
  batch('halo', new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex.spark, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), 2);
  SHAPES.forEach((s, i) => {
    batch('rune' + i, runeBody(s), enamel({ color: COLORS[i] }));
    const g = new THREE.MeshBasicMaterial({ vertexColors: true, color: i === 1 ? '#6b3d00' : '#fff0c4', toneMapped: false });
    batch('glyph' + i, glyph(GLYPHS[i], i === 4 ? 0.9 : 1), g);
  });
  const block = (h) => loft(roundPoly(box(0.47), 0.1, 4), [{ o: 0.03, y: 0, c: 0.35 }, { y: 0.06, c: 0.5 }, { y: h - 0.09, c: 0.8 }, { o: 0.02, y: h - 0.03, c: 1.1 }, { o: 0.07, y: h, c: 1.25, cut: true }, { o: 0.075, y: h, c: 1 }]);
  batch('stone', block(0.5), new THREE.MeshStandardMaterial({ map: tex.stone, vertexColors: true, roughness: 0.7 }));
  batch('cracked', block(0.44), new THREE.MeshStandardMaterial({ map: tex.cracked, emissiveMap: tex.cracked, emissive: '#5a2a14', vertexColors: true, roughness: 0.75 }));
  const column = roundPoly(HEX, 0.05, 3), ringAt = (y) => loft(column, [{ o: -0.02, y, c: [.5, .3, .1] }, { o: -0.035, y: y + 0.03, c: GOLD }, { o: -0.035, y: y + 0.1, c: [1, .78, .4] }, { o: 0.02, y: y + 0.13, c: GOLD }]);
  batch('pillar', loft(column, [{ y: 0, c: 0.6 }, { o: 0.02, y: 0.5, c: 1.3 }, { o: 0.07, y: 0.56, c: 2.2, cut: true }, { o: 0.08, y: 0.56, c: 1.9 }]), new THREE.MeshStandardMaterial({ map: tex.basalt, vertexColors: true, roughness: 0.5, metalness: 0.2 }));
  batch('band', ringAt(0.36), metal);
  batch('relic', armRing(), metal);
  batch('lance', lanceArrow(), metal);
  batch('medal', medal(), metal);
  batch('raven', new THREE.CircleGeometry(0.35, 32).rotateX(-Math.PI / 2).translate(0, 0.235, 0), new THREE.MeshStandardMaterial({ map: tex.raven, roughness: 0.4, emissive: '#7fb6d0', emissiveIntensity: 0.12 }));
  batch('bomb', new THREE.SphereGeometry(0.37, 24, 16).translate(0, 0.34, 0), new THREE.MeshStandardMaterial({ map: tex.ember, emissiveMap: tex.ember, emissive: '#ff9a50', emissiveIntensity: 1.5, roughness: 0.35, metalness: 0.4 }));
  batch('fuse', merge([tint(new THREE.TorusGeometry(0.375, 0.045, 8, 32).rotateX(Math.PI / 2).translate(0, 0.32, 0), GOLD), tint(new THREE.CylinderGeometry(0.1, 0.13, 0.1, 14).translate(0, 0.71, 0), GOLD)]), metal);
  batch('prism', crystal(), enamel({ flatShading: true, roughness: 0.08, metalness: 0.25, envMapIntensity: 2 }));
  batch('ice', iceSlab(), new THREE.MeshStandardMaterial({ map: tex.ice, vertexColors: true, transparent: true, opacity: 0.88, roughness: 0.15, emissive: '#3f9cc4', emissiveIntensity: 0.35, envMapIntensity: 1.4 }), 0);

  const put = (name, x, y, z, turn, sx, sy, sz, tone = 1) => {
    const b = batches[name];
    if (b.count >= 80) return;
    b.setMatrixAt(b.count, m4.compose(pos.set(x, y, z), q.setFromAxisAngle(up, turn), size.set(sx, sy, sz)));
    if (tone.isColor) b.setColorAt(b.count, tone); else b.setColorAt(b.count, color.setScalar(tone));
    b.count++;
  };
  const amber = new THREE.Color();
  /**
   * Põe uma peça no desenho deste frame.
   * @param {object} sp { p, x, y, z, s, sqx, sqy, flash, spin } em casas; `sqx`/`sqy` esmagam no sentido da queda.
   * @param {number} n Lado do altar. @param {number} a Rotação da mesa. @param {number} now Tempo em ms.
   */
  function draw(sp, n, a, now) {
    const m = (n - 1) / 2, x = sp.x - m, z = sp.y - m, y = sp.z || 0, s = sp.s, p = sp.p, sx = s * (1 + (sp.sqx || 0)), sz = s * (1 + (sp.sqy || 0)), tall = s * (1 - 0.6 * ((sp.sqx || 0) + (sp.sqy || 0))), tone = 1 + (sp.flash || 0), spin = sp.spin || 0;
    if (s <= 0.01) return;
    // A sombra foge da luz quente, que está sempre à esquerda do ecrã, e abre quando a peça sobe.
    const off = 0.07 + y * 0.22, sc = s * (1 + y * 0.35);
    if (Math.abs(x) < n / 2 && Math.abs(z) < n / 2) put('shadow', x + (Math.cos(a) - Math.sin(a) * 0.2) * off, 0.012, z + (-Math.sin(a) - Math.cos(a) * 0.2) * off, 0, sc, 1, sc);
    const pulse = 0.5 + 0.5 * Math.sin(now / 420);
    if (p.k === 'rune') { put('rune' + p.c, x, y, z, spin, sx, tall, sz, tone); put('glyph' + p.c, x, y, z, a + spin, s, tall, s, sp.flash ? 1.2 : 1); }
    else if (p.k === 'stone') put(p.hp > 1 ? 'stone' : 'cracked', x, y, z, 0, sx, s, sz, tone);
    else if (p.k === 'pillar') { put('pillar', x, y, z, 0, s, s, s); put('band', x, y, z, 0, s, s, s); }
    else if (p.k === 'relic') { if (!sp.still) put('halo', x, 0.03, z, 0, 1.75, 1, 1.75, amber.setRGB(0.42, 0.17, 0.02).multiplyScalar(0.6 + 0.6 * pulse)); put('relic', x, y + 0.02 + 0.05 * pulse, z, a, sx * 1.06, tall, sz * 1.06, tone); }
    else {
      const glowOf = { lance: [0.6, 0.42, 0.1], raven: [0.2, 0.5, 0.7], bomb: [0.9, 0.28, 0.05], prism: [0.6, 0.5, 0.7] }[p.k];
      put('halo', x, 0.03, z, 0, 1.55 * s, 1, 1.55 * s, amber.setRGB(...glowOf).multiplyScalar(0.6 + 0.5 * pulse));
      if (p.k === 'lance') put('lance', x, y, z, (p.axis === 'h' ? 0 : Math.PI / 2) + spin, s, tall, s, tone);
      else if (p.k === 'raven') { put('medal', x, y, z, spin, sx, tall, sz, tone); put('raven', x, y, z, a + spin, sx, tall, sz, tone); }
      else if (p.k === 'bomb') { put('bomb', x, y, z, a + spin, sx, tall, sz, tone * (0.85 + 0.4 * pulse)); put('fuse', x, y, z, 0, sx, tall, sz, tone); }
      else put('prism', x, y + 0.03 * pulse, z, now / 1500 + spin, sx, tall, sz, tone);
    }
  }
  return {
    draw, glint,
    begin() { for (const k in batches) batches[k].count = 0; },
    end() { for (const k in batches) { const b = batches[k]; b.visible = b.count > 0; if (b.visible) { b.instanceMatrix.needsUpdate = true; b.instanceColor.needsUpdate = true; } } },
    ice(x, y, n, s = 1) { put('ice', x - (n - 1) / 2, 0, y - (n - 1) / 2, 0, s, s, s); },
    ringUnder(x, y, n, now) { const k = 1.75 + 0.12 * Math.sin(now / 140); put('halo', x - (n - 1) / 2, 0.035, y - (n - 1) / 2, 0, k, 1, k, amber.setRGB(1.5, 1.1, 0.5)); },
  };
}
