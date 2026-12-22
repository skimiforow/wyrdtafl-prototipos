// Altar (comum a todos os modos): imagens e texturas. As pintadas vêm de art/; o resto desenha-se aqui em canvas.
import * as THREE from '../vendor/three.min.js?v=4';

export const image = (path) => new Promise((done) => { const i = new Image(); i.onload = () => done(i); i.onerror = () => done(null); i.src = '../art/' + path + '.webp'; });

/** Textura desenhada em canvas, pronta a repetir. */
export function canvas(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
/** Fenda irregular: traço escuro largo e brasa fina por dentro. */
function crack(cx, lines, wide, glow) {
  cx.lineJoin = cx.lineCap = 'round';
  for (const [style, w, blur] of [['#120c0a', wide, 0], ['#ff5a1c', wide * 0.5, glow], ['#ffd27a', wide * 0.2, 0]]) {
    cx.strokeStyle = style; cx.lineWidth = w; cx.shadowColor = '#ff6a20'; cx.shadowBlur = blur;
    for (const l of lines) { cx.beginPath(); l.forEach(([x, y], i) => (i ? cx.lineTo(x, y) : cx.moveTo(x, y))); cx.stroke(); }
  }
  cx.shadowBlur = 0;
}

/** Carrega e desenha todas as texturas. Uma imagem em falta não impede o jogo: fica a cor lisa. */
export async function loadTextures() {
  const names = ['tile/cell_empty', 'tile/cinza', 'tile/basalto', 'tile/gelo', 'item/raven', 'ui/btn_wood', 'ui/spark', 'ui/halo'];
  const [cell, ash, basalt, ice, raven, wood, spark, halo] = await Promise.all(names.map(image));
  // As imagens têm cantos transparentes: recorta-se por dentro sobre uma cor opaca.
  const block = (img, back, after) => canvas(192, 192, (cx) => { cx.fillStyle = back; cx.fillRect(0, 0, 192, 192); if (img) cx.drawImage(img, 12, 12, 168, 168, 0, 0, 192, 192); if (after) after(cx); });
  const lighten = (cx) => { cx.globalCompositeOperation = 'multiply'; cx.fillStyle = '#c3cad2'; cx.fillRect(0, 0, 192, 192); cx.globalCompositeOperation = 'source-over'; };
  return {
    cell: block(cell, '#1b232b'),
    stone: block(ash, '#a5a7a8', lighten),
    cracked: block(ash, '#a5a7a8', (cx) => { lighten(cx); cx.fillStyle = '#2016128c'; cx.fillRect(0, 0, 192, 192); crack(cx, [[[6, 70], [58, 84], [92, 66], [126, 98], [188, 88]], [[92, 66], [82, 30], [104, 2]], [[126, 98], [116, 138], [142, 190]], [[58, 84], [48, 126], [14, 150]]], 17, 14); }),
    basalt: block(basalt, '#2b3036'),
    ice: block(ice, '#a9ddf0'),
    raven: canvas(192, 192, (cx) => {
      // O corvo da arte é escuro sobre escuro: uma lua fria por trás recorta-o à distância de um telemóvel.
      const g = cx.createRadialGradient(96, 88, 8, 96, 96, 100); g.addColorStop(0, '#f4fbff'); g.addColorStop(0.6, '#a9cfe2'); g.addColorStop(1, '#3f6c86');
      cx.fillStyle = g; cx.fillRect(0, 0, 192, 192);
      cx.translate(96, 98); cx.scale(2.35, 2.35); cx.fillStyle = '#10161d'; cx.fill(new Path2D(RAVEN));
      cx.fillStyle = '#ffb443'; cx.beginPath(); cx.arc(13, -15, 2.2, 0, 7); cx.fill();
    }),
    ember: canvas(256, 128, (cx) => {
      cx.fillStyle = '#231c1b'; cx.fillRect(0, 0, 256, 128);
      const lines = []; for (let k = 0; k < 4; k++) { const x = k * 64; lines.push([[x + 6, 0], [x + 26, 34], [x + 14, 62], [x + 36, 92], [x + 24, 128]], [[x + 26, 34], [x + 52, 46], [x + 70, 34]], [[x + 14, 62], [x - 10, 84]]); }
      crack(cx, lines, 11, 12);
    }, true),
    wood: canvas(512, 64, (cx) => {
      if (wood) cx.drawImage(wood, 90, 62, 520, 130, 0, 0, 512, 64); else { cx.fillStyle = '#5a3a20'; cx.fillRect(0, 0, 512, 64); }
      cx.fillStyle = '#1a0d0440'; cx.fillRect(0, 0, 512, 64);
      // Entrançado nórdico: dois fios que passam um por cima do outro, com friso de ouro.
      const wave = (phase, from, to) => { cx.beginPath(); for (let x = from; x <= to; x += 2) { const y = 32 + Math.sin((x / 64) * Math.PI * 2 + phase) * 15; x === from ? cx.moveTo(x, y) : cx.lineTo(x, y); } };
      const strand = (phase, from, to) => { for (const [c, w] of [['#140a04', 15], ['#8f5a26', 10], ['#e2a24c', 4.5]]) { cx.strokeStyle = c; cx.lineWidth = w; wave(phase, from, to); cx.stroke(); } };
      strand(0, -8, 520); strand(Math.PI, -8, 520);
      for (let x = 0; x <= 512; x += 64) { cx.save(); cx.beginPath(); cx.rect(x - 13, 0, 26, 64); cx.clip(); strand(0, x - 20, x + 20); cx.restore(); }
      cx.fillStyle = '#d79a43'; cx.fillRect(0, 0, 512, 3); cx.fillRect(0, 61, 512, 3);
    }, true),
    // Soco do altar: o basalto pintado, aclarado e em blocos, com uma faixa de runas quase apagadas.
    rock: canvas(256, 128, (cx) => {
      cx.fillStyle = '#4b5661'; cx.fillRect(0, 0, 256, 128);
      if (basalt) for (const x of [0, 128]) cx.drawImage(basalt, 14, 14, 164, 164, x, 0, 128, 128);
      cx.globalCompositeOperation = 'color-dodge'; cx.fillStyle = '#7d8794'; cx.fillRect(0, 0, 256, 128); cx.globalCompositeOperation = 'source-over';
    }, true),
    chevron: canvas(64, 64, (cx) => {
      cx.fillStyle = '#000'; cx.fillRect(0, 0, 64, 64); cx.strokeStyle = '#fff'; cx.lineWidth = 11; cx.lineJoin = 'miter';
      for (const y of [-32, 0, 32, 64]) { cx.globalAlpha = 1; cx.beginPath(); cx.moveTo(8, y + 4); cx.lineTo(32, y + 20); cx.lineTo(56, y + 4); cx.stroke(); }
    }, true),
    blob: canvas(64, 64, (cx) => { const g = cx.createRadialGradient(32, 32, 4, 32, 32, 32); g.addColorStop(0, '#000f'); g.addColorStop(0.55, '#000b'); g.addColorStop(1, '#0000'); cx.fillStyle = g; cx.fillRect(0, 0, 64, 64); }),
    beam: canvas(64, 32, (cx) => { const g = cx.createLinearGradient(0, 0, 0, 32); g.addColorStop(0, '#fff0'); g.addColorStop(0.35, '#fff5'); g.addColorStop(0.5, '#ffff'); g.addColorStop(0.65, '#fff5'); g.addColorStop(1, '#fff0'); cx.fillStyle = g; cx.fillRect(0, 0, 64, 32); }),
    spark: canvas(64, 64, (cx) => { if (spark) cx.drawImage(spark, 0, 0, 64, 64); }),
    halo: canvas(256, 256, (cx) => { if (halo) cx.drawImage(halo, 0, 0, 256, 256); }),
  };
}
/** Silhueta do corvo, em coordenadas de -32 a 32. */
export const RAVEN = 'M-30 6C-14 4-10-10 2-14C4-24 16-26 21-18L32-13L21-10C20 4 10 14-4 14L-10 26L-12 14C-20 14-26 12-30 6Z';
