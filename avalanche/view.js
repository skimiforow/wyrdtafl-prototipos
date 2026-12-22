// Avalanche: junta a cena, as peças, os efeitos e o toque. As regras vivem em logic.js, que devolve os acontecimentos a animar.
import * as THREE from '../shared/vendor/three.min.js?v=4';
import { loadTextures } from '../shared/altar/textures.js?v=7';
import { createScene } from '../shared/altar/scene.js?v=7';
import { createPieces, COLORS } from './pieces.js?v=7';
import { createEffects } from '../shared/altar/effects.js?v=7';
import { createHud } from './hud.js?v=7';

const A = AvaLogic, { store, sound, buzz } = Wyrd;
const ui = UI.mount('avalanche', []), ses = Wyrd.session('avalanche'), log = ses.log;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const YAW = Math.PI / 2, VIEW = { pitch: 1.05, zoom: 1 };
const TIPS = {
  1: 'Arrasta uma runa para juntar três ou mais iguais.', 2: 'Roda o altar: as runas caem para o novo fundo.',
  3: 'Leva o anel de ouro até ao portão. Roda para o portão ficar em baixo.', 6: 'Junta runas ao lado das pedras para as partir.',
  9: 'O gelo parte quando limpas a runa que está por cima.', 12: 'Quatro ou mais runas juntas criam peças especiais.',
};
const COMBOS = ['Avalanche!', 'Fúria de Thor!', 'Ragnarök!'];

const cv = document.createElement('canvas'); cv.id = 'board'; ui.stage.append(cv);
start().catch((e) => {
  // Sem WebGL (ou com ele bloqueado) mais vale explicar do que deixar o ecrã vazio.
  console.warn(e); cv.remove();
  const p = document.createElement('p'); p.className = 'sorry'; p.textContent = 'Este jogo precisa de gráficos 3D (WebGL), que este browser não tem ou desligou. Atualiza o browser, ativa a aceleração gráfica ou experimenta noutro telemóvel.';
  ui.stage.append(p); ui.title('Avalanche'); ui.tip('');
});

async function start() {
  const tex = await loadTextures(), view = createScene(cv, ui.stage, tex), pieces = createPieces(view.board, tex, view.metal), fx = createEffects(view.board, tex);
  const hud = createHud(ui, goalIcons());

  // --- Estado -----------------------------------------------------------------------------
  let n, lv, g, busy = true, sel = -1, yaw = 0, look = 0, dirty = true, idleAt = 0, hintPair = null, run = 0, startedAt = 0, points = 0;
  // A inclinação e o zoom são do jogador: guardam-se e nunca se repõem sozinhos.
  let cam = store.get('camera', { ...VIEW });
  const sprites = new Map(), tweens = [], jolt = { t: 1e9, power: 0 };
  let ice = [], iceBorn = [];
  const cr = (i) => [i % g.n, Math.floor(i / g.n)], mid = () => (g.n - 1) / 2;
  const local = (i) => { const [x, y] = cr(i); return [x - mid(), y - mid()]; };
  const onPage = (x, y, h) => { const p = view.project(x, y, h), r = cv.getBoundingClientRect(); return [p[0] + r.left, p[1] + r.top]; };
  const touch = () => { idleAt = performance.now(); hintPair = null; dirty = true; };

  /** Desenha uma vez cada peça dos objetivos, para o painel mostrar exatamente o que está no altar. */
  function goalIcons() {
    const spot = new THREE.Group(), set = createPieces(spot, tex, view.metal), eye = new THREE.OrthographicCamera(-0.56, 0.56, 0.56, -0.56, 0.1, 20), made = {};
    eye.position.set(0, 8, 3.2); eye.lookAt(0, 0.16, 0);
    view.renderer.setPixelRatio(1); view.renderer.setSize(112, 112, false);
    view.scene.add(spot); view.board.visible = false;
    const draw = (key, p) => {
      set.begin(); if (p) set.draw({ p, x: 0, y: 0, s: 1, still: true }, 1, 0, 0); else set.ice(0, 0, 1); set.end();
      view.renderer.render(view.scene, eye);
      const c = document.createElement('canvas'); c.width = c.height = 112; c.getContext('2d').drawImage(cv, 0, 0); made[key] = c.toDataURL();
    };
    COLORS.forEach((_, c) => draw('color' + c, { k: 'rune', c })); draw('stone', { k: 'stone', hp: 2 }); draw('relic', { k: 'relic' }); draw('ice', null);
    view.scene.remove(spot); spot.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.dispose(); if (o.material !== view.metal) o.material.dispose(); } });
    view.board.visible = true;
    return (x) => made[x.k + (x.c ?? '')];
  }

  /** Abre um nível e deita fora tudo o que era do anterior. */
  function load(k) {
    run++; n = k; lv = AVA_LEVELS[(k - 1) % AVA_LEVELS.length];
    g = A.newGame(lv, makeRng((Math.random() * 4294967296) >>> 0)); // sorte nova em cada tentativa
    document.getElementById('sheet')?.remove();
    sprites.clear(); tweens.length = 0; fx.clear(); busy = false; sel = -1; yaw = 0; look = 0; startedAt = 0; points = 0; jolt.t = 1e9;
    g.cells.forEach((p, i) => { if (p) { const [x, y] = cr(i); sprites.set(p.id, { p, x, y, s: 1, z: 0 }); } });
    ice = g.ice.slice(); iceBorn = [];
    view.build(g.n, lv.portal); hud.reset(); ui.title(ses.title(k)); ui.tip(TIPS[k] || ''); ui.rival(k); showHud(g.got);
    view.resize(); touch(); enter();
    // Ao abrir, duas ondas de luz mostram por onde se sai.
    if (lv.portal && !calm) [650, 1050].forEach((ms) => later(ms, () => fx.ring(...gateAt(lv.portal.cells), 1.7, '#ffc04a', 700)));
  }
  /** Entrada: as peças assentam em onda. É só aparência e não bloqueia o primeiro toque. */
  function enter() {
    if (calm) return;
    for (const sp of sprites.values()) { const wait = (g.n - 1 - sp.y) * 34 + sp.x * 12; sp.z = 3; sp.s = 0; sp.arriving = true; tween(wait + 330, (t, ms) => { const k = Math.min(1, Math.max(0, (ms - wait) / 330)); if (!sp.arriving) return; sp.s = Math.min(1, k * 2.2); sp.z = 2.2 * (1 - k * k); }); }
  }
  /** Quem joga não espera pela entrada: a primeira ação põe tudo no sítio. */
  const settleNow = (sp) => { sp.s = 1; sp.z = 0; sp.arriving = false; };
  /** Desenha uma vez cada tipo de peça e de efeito: os shaders compilam agora e não na primeira explosão. */
  function warmUp() {
    const all = []; view.board.traverse((o) => { if (o.isInstancedMesh && !o.count) all.push(o); });
    all.forEach((o) => { o.count = 1; o.visible = true; });
    view.aim(0, cam, [0, 0, 0]); view.render();
    all.forEach((o) => { o.count = 0; o.visible = false; });
  }
  function showHud(got) { hud.update(g, got, (n === 2 || n === 3) && g.charges > 0 && !(lv.portal && lv.portal.side === g.gravity)); }

  // --- Relógio e desenho ------------------------------------------------------------------
  /** Anima até ao fim e resolve; load() esvazia a lista, por isso nada de um nível antigo mexe no novo. */
  const tween = (ms, fn) => new Promise((done) => tweens.push({ t0: performance.now(), ms, fn, done }));
  const later = (ms, fn) => tween(ms, () => {}).then(fn);
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  /** Rotação com peso: passa um pouco do ponto e volta. */
  const swing = (t) => 1 + 2.1 * Math.pow(t - 1, 3) + 1.1 * Math.pow(t - 1, 2);
  function shake(power) { if (!calm) { jolt.t = 0; jolt.power = Math.min(0.16, power); } }

  let last = 0, slow = 0, seen = 0, wasActive = false, nextSweep = performance.now() + 2500, nextEmber = 0;
  /** Meio do portão (ou de algumas das suas casas), já em cima da moldura. */
  function gateAt(cells) { const [dr, dc] = A.DIRS[lv.portal.side], ps = cells.map(local); return [ps.reduce((s, p) => s + p[0], 0) / ps.length + dc * 0.75, ps.reduce((s, p) => s + p[1], 0) / ps.length + dr * 0.75]; }
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) { last = now; wasActive = false; return; }
    if (!busy && !hintPair && now - idleAt > 7000 && !document.getElementById('sheet')) { hintPair = A.validSwaps(g)[0] || null; }
    for (let i = 0; i < tweens.length; i++) { const w = tweens[i], ms = now - w.t0, k = Math.min(1, Math.max(0, ms / w.ms)); w.fn(k, ms); if (k >= 1) { tweens.splice(i--, 1); w.done(); } }
    const sweeping = !calm && now > nextSweep, active = dirty || tweens.length > 0 || fx.alive || jolt.t < 400 || sweeping || hintPair;
    // Parado só respira o que tem luz própria, a um quarto do ritmo; sem nada disso não se desenha.
    if (!active && (calm || !glowing() || now - last < 62)) { wasActive = false; return; }
    const dt = Math.min(50, now - last || 16);
    if (wasActive) measure(now - last);
    wasActive = active; last = now; dirty = false; render(now, dt);
  }
  /** Desce a resolução se o aparelho não aguenta; só contam frames seguidos, com o altar em movimento. */
  function measure(ms) {
    if (ms > 200) return;
    slow += ms; if (++seen < 40) return;
    if (slow / seen > 24) view.lowerQuality();
    slow = seen = 0;
  }
  const glowing = () => sel >= 0 || !!lv.portal || g.cells.some((p) => p && (p.k === 'relic' || A.isSpecial(p)));
  function render(now, dt) {
    const a = yaw + look, offs = [0, 0, 0];
    if (jolt.t < 400) { jolt.t += dt; const k = Math.exp(-jolt.t / 90) * jolt.power; offs[0] = Math.sin(jolt.t / 17) * k * 0.6; offs[1] = -Math.abs(Math.cos(jolt.t / 26)) * k; offs[2] = Math.cos(jolt.t / 21) * k; }
    view.aim(a, cam, offs);
    view.glowGate(lv.portal && lv.portal.side === g.gravity ? 1 : 0, now, dt);
    // Reflexo que varre as peças de tempos a tempos, como numa montra.
    const t = (now - nextSweep) / 900;
    pieces.glint.value = !calm && t > 0 && t < 1 ? -8 + t * 16 : -99;
    if (t >= 1) nextSweep = now + 5500;
    // Fagulhas a sair pelo portão, para o olho o encontrar mesmo com o altar cheio.
    if (lv.portal && !calm && now > nextEmber) { nextEmber = now + 1300; const c = lv.portal.cells[Math.floor(Math.random() * lv.portal.cells.length)]; fx.sparkle(...gateAt([c]), '#ffb648', 3, 0.7); }
    pieces.begin();
    const pulse = hintPair ? 0.5 + 0.5 * Math.sin(now / 170) : 0;
    for (const sp of sprites.values()) {
      const i = Math.round(sp.y) * g.n + Math.round(sp.x), chosen = i === sel && !busy, hinted = hintPair && hintPair.includes(i), z = sp.z, f = sp.flash;
      if (chosen) { sp.z += 0.24; sp.flash = 0.25; pieces.ringUnder(sp.x, sp.y, g.n, now); } else if (hinted) { sp.z += pulse * 0.2; sp.flash = 0.15 + pulse * 0.75; }
      pieces.draw(sp, g.n, a, now); sp.z = z; sp.flash = f;
    }
    for (let i = 0; i < ice.length; i++) if (ice[i]) pieces.ice(...cr(i), g.n);
    pieces.end(); fx.update(dt, view.camera); view.render();
  }

  // --- Acontecimentos ---------------------------------------------------------------------
  /** Reproduz os acontecimentos da lógica, um a seguir ao outro. */
  async function play(ev) { for (const e of ev) { if (e.kind === 'clear') await playClear(e); else await playMove(e); } }

  /** Instante em que cada casa é atingida: a lança varre, a bomba alastra, o corvo demora a chegar. */
  function hitTimes(e) {
    const at = new Map(), hit = (i, ms) => { ms = Math.min(620, ms); if (!at.has(i) || at.get(i) > ms) at.set(i, ms); };
    const fired = e.fx.map((f) => {
      const from = at.get(f.i) || 0, [x, y] = cr(f.i);
      if (f.t === 'lance') for (let j = 0; j < g.n; j++) hit(f.axis === 'h' ? y * g.n + j : j * g.n + x, from + Math.abs(j - (f.axis === 'h' ? x : y)) * 30);
      else if (f.t === 'bomb') e.popped.forEach(({ i }) => { const [u, v] = cr(i), d = Math.max(Math.abs(u - x), Math.abs(v - y)); if (d <= f.r) hit(i, from + d * 55); });
      else if (f.t === 'raven') hit(f.to, from + 420);
      else if (f.t === 'prism' || f.t === 'ragnarok') { const lead = e.popped.find((p) => p.i !== f.i && p.p.k === 'rune'); e.popped.forEach(({ i, p }, j) => { if (f.t === 'ragnarok' || (lead && p.k === 'rune' && p.c === lead.p.c)) hit(i, from + 140 + (j % 9) * 32); }); }
      return [f, from];
    });
    return { at, fired };
  }
  async function playClear(e) {
    const chain = e.chain || 0, { at, fired } = hitTimes(e), quick = Math.max(0.75, 1 - chain * 0.06), POP = 190 * quick;
    fired.forEach(([f, ms]) => { if (f.t === 'ice' || f.t === 'crack' || f.t === 'break') ms = at.get(f.i) || 0; later(ms, () => showEffect(f, e)); });
    // As runas que fazem nascer uma especial fogem para ela em vez de só desaparecerem.
    const pull = new Map();
    for (const b of e.born) {
      const mine = e.popped.find((x) => x.i === b), stack = mine && mine.p.k === 'rune' ? [b] : [];
      while (stack.length) { const i = stack.pop(); if (pull.has(i)) continue; pull.set(i, b); for (const x of e.popped) if (x.p.k === 'rune' && x.p.c === mine.p.c && Math.abs((x.i % g.n) - (i % g.n)) + Math.abs(Math.floor(x.i / g.n) - Math.floor(i / g.n)) === 1) stack.push(x.i); }
    }
    let end = 0, sent = 0;
    const dying = e.popped.map(({ i, p }) => {
      const sp = sprites.get(p.id); if (!sp) return null;
      const t0 = at.get(i) || 0, [x, y] = cr(i), [lx, lz] = local(i), to = pull.has(i) ? cr(pull.get(i)) : null;
      end = Math.max(end, t0 + POP);
      later(t0 + POP * 0.4, () => { if (!to) fx.shatter(lx, lz, p.k === 'rune' ? COLORS[p.c] : p.k === 'stone' ? '#8d949a' : '#ffb84a', p.k === 'stone' ? 9 : e.popped.length > 14 ? 3 : 5); else fx.sparkle(lx, lz, COLORS[p.c], 3); });
      if (p.k === 'rune' && lv.goals.color && lv.goals.color[p.c] && sent < 8) hud.fly(onPage(x, y), 'color' + p.c, t0 + sent++ * 35);
      return { sp, t0, x, y, to };
    }).filter(Boolean);
    clearSounds(e, chain);
    await tween(Math.max(end, POP), (_, ms) => dying.forEach((d) => {
      const k = Math.min(1, Math.max(0, (ms - d.t0) / POP)); if (!k) return;
      // Primeiro incha e acende, depois some: o olho vê o que rebentou.
      const grow = Math.min(1, k / 0.4), fade = Math.max(0, (k - 0.4) / 0.6);
      d.sp.flash = grow * 1.1; d.sp.s = (1 + 0.16 * grow) * (1 - fade * fade); d.sp.z = 0.18 * grow;
      if (d.to) { d.sp.x = d.x + (d.to[0] - d.x) * fade; d.sp.y = d.y + (d.to[1] - d.y) * fade; d.sp.s = 1 - fade * 0.5; }
    }));
    showScore(e, chain);
    e.popped.forEach(({ p }) => sprites.delete(p.id));
    e.cells.forEach((p, i) => {
      if (!p) return;
      const sp = sprites.get(p.id), [x, y] = cr(i);
      if (sp) { sp.p = p; return; }
      const fresh = { p, x, y, s: 0.4, z: 0, flash: 1 }, [lx, lz] = local(i); sprites.set(p.id, fresh);
      fx.ring(lx, lz, 1, '#ffcf6a', 380); fx.sparkle(lx, lz, '#ffdc8a', 8); sound.play('pick', 0.5, 1.2);
      tween(300, (t) => { fresh.s = 0.4 + 0.6 * swing(t) + Math.sin(t * Math.PI) * 0.18; fresh.flash = 1 - t; fresh.spin = (1 - easeOut(t)) * 3; });
    });
    ice = e.ice; showHud(e.got);
  }
  function clearSounds(e, chain) {
    sound.step(chain * 2 + 4); sound.play(chain > 1 ? 'multi' : 'clear', 0.35, 1 + Math.min(6, chain) * 0.07); buzz(e.popped.length > 6 ? 30 : 12);
    if (chain >= 2) { hud.combo(COMBOS[Math.min(chain - 2, 2)]); sound.play('epic', 0.35, 1 + (chain - 2) * 0.08); }
    if (chain >= 1) shake(0.03 + chain * 0.025);
  }
  /** Mesmas contas de logic.js, vaga a vaga, para o total subir ao ritmo do que se vê. */
  function showScore(e, chain) {
    const runes = e.popped.filter((x) => x.p.k === 'rune'), gain = runes.length * Math.round(10 * Math.min(5, 1 + chain * 0.5)) + 20 * e.fx.filter((f) => ['ice', 'crack', 'break'].includes(f.t)).length;
    if (!gain) return;
    points += gain; hud.score(points);
    const all = e.popped.length ? e.popped : e.fx, x = all.reduce((s, p) => s + cr(p.i)[0], 0) / all.length, y = all.reduce((s, p) => s + cr(p.i)[1], 0) / all.length;
    hud.points(onPage(x, y, 0.6), gain, gain >= 150);
  }

  /** Trocas, quedas, chuva de runas novas e relíquias que saem. */
  async function playMove(e) {
    const moves = [], [dr, dc] = A.DIRS[g.gravity], alive = new Set(), swapping = e.kind === 'swap', queue = {}, deep = (i) => { const [x, y] = cr(i); return dr ? (dr > 0 ? y : g.n - 1 - y) : dc > 0 ? x : g.n - 1 - x; };
    // Do fundo para o topo: as novas de cada pista entram em fila, sem se atravessarem.
    const order = e.cells.map((_, i) => i).sort((a, b) => deep(b) - deep(a));
    order.forEach((i) => {
      const p = e.cells[i];
      if (!p) return;
      alive.add(p.id);
      const [x, y] = cr(i);
      let sp = sprites.get(p.id);
      if (!sp) { const lane = dr ? x : y, up = deep(i) + 1.6 + (queue[lane] = (queue[lane] ?? -1) + 1); sp = { p, x: x - dc * up, y: y - dr * up, s: 1, z: 0 }; sprites.set(p.id, sp); }
      const recolor = sp.p.c !== p.c;
      sp.p = p; sp.s = 1; sp.z = 0; sp.flash = 0; sp.spin = 0;
      if (recolor) tween(320, (t) => { sp.spin = (1 - t) * 6.28; sp.flash = 1 - t; });
      const d = Math.abs(sp.x - x) + Math.abs(sp.y - y);
      if (d) moves.push({ sp, x0: sp.x, y0: sp.y, x, y, d, ms: 95 + 92 * Math.sqrt(d) + (swapping ? 0 : Math.random() * 14), down: false, fresh: Math.max(-sp.x, -sp.y, sp.x - g.n + 1, sp.y - g.n + 1) > 1 });
    });
    // O que já não está no altar sem ter sido limpo é uma relíquia que saiu pelo portão.
    const leaving = [...sprites.values()].filter((sp) => !alive.has(sp.p.id)).map((sp) => ({ sp, x: sp.x, y: sp.y }));
    if (leaving.length) { sound.play('horn', 0.4); sound.win(); buzz(50); leaving.forEach(({ x, y }) => { const lx = x - mid(), lz = y - mid(); fx.ring(lx, lz, 2.2, '#ffc04a', 700); fx.sparkle(lx, lz, '#ffd56a', 22, 1.3); hud.fly(onPage(x, y), 'relic', 160); }); }
    if (e.kind === 'rescue') ui.tip('Sem trocas possíveis: tens uma rotação grátis.', true);
    if (e.kind === 'shuffle') ui.tip('Runas baralhadas.', true);
    if (swapping) {
      sound.play('put1', 0.35, 1.2);
      await tween(150, (t) => moves.forEach((m, j) => { const k = easeOut(t); m.sp.x = m.x0 + (m.x - m.x0) * k; m.sp.y = m.y0 + (m.y - m.y0) * k; m.sp.z = Math.sin(t * Math.PI) * (j ? 0.05 : 0.38); }));
    } else if (moves.length || leaving.length) {
      const SETTLE = 150, whole = Math.max(leaving.length ? 480 : 0, ...moves.map((m) => m.ms + SETTLE)), edge = g.n - 0.5;
      let landed = 0;
      await tween(whole, (_, ms) => {
        for (const m of moves) {
          const k = Math.min(1, ms / m.ms), q = k * k, sp = m.sp;
          sp.x = m.x0 + (m.x - m.x0) * q; sp.y = m.y0 + (m.y - m.y0) * q;
          // As novas passam por cima da moldura e só depois descem para o altar.
          const outside = Math.max(0, -0.5 - sp.x, -0.5 - sp.y, sp.x - edge, sp.y - edge); sp.z = Math.min(1.3, outside * 0.7);
          if (m.fresh) sp.s = Math.min(1, Math.max(0, 1.5 - (outside - 1.2))); // longe do altar ainda não se vê, para não tapar o painel
          if (k < 1) continue;
          if (!m.down) { m.down = true; landed++; if (m.d > 1 && landed % 2) fx.dust(sp.x - mid() + dc * 0.4, sp.y - mid() + dr * 0.4); if (landed % 7 === 1) sound.play(landed % 2 ? 'put2' : 'put1', 0.3, 0.85 + Math.random() * 0.3); }
          const s = Math.min(1, (ms - m.ms) / SETTLE), wave = Math.sin(s * Math.PI) * (1 - s * 0.4), hard = Math.min(1, 0.45 + m.d * 0.13);
          // Esmaga no sentido da queda e ressalta uma nesga, apoiada em quem está por baixo.
          const crush = -0.17 * wave * hard; sp.sqx = dc ? crush : -crush * 0.45; sp.sqy = dr ? crush : -crush * 0.45;
          sp.x = m.x - dc * crush * -0.45 ; sp.y = m.y - dr * crush * -0.45;
        }
        leaving.forEach(({ sp, x, y }) => { const t = Math.min(1, ms / 480), q = t * t; sp.x = x + dc * q * 3; sp.y = y + dr * q * 3; sp.z = Math.sin(Math.min(1, t * 1.6) * Math.PI / 2) * 0.7; sp.s = 1 + 0.35 * Math.sin(t * Math.PI) - q; sp.flash = t; });
      });
      if (e.kind === 'fall' && moves.length > 8) { sound.thud(); shake(0.04 + moves.length * 0.0025); buzz(15); }
    }
    moves.forEach(({ sp, x, y }) => { sp.x = x; sp.y = y; sp.z = 0; sp.s = 1; sp.sqx = sp.sqy = 0; });
    leaving.forEach(({ sp }) => sprites.delete(sp.p.id));
    ice = e.ice; showHud(e.got);
  }

  function showEffect(f, e) {
    const [x, z] = local(f.i), edge = g.n / 2;
    if (f.t === 'lance') {
      const [a, b] = f.axis === 'h' ? [[-edge, z], [edge, z]] : [[x, -edge], [x, edge]];
      fx.beam(...a, ...b, 1.5, '#ffb53c', 420); fx.beam(...a, ...b, 0.6, '#fff6d8', 300, 0.45); fx.sparkle(...a, '#ffd27a', 7); fx.sparkle(...b, '#ffd27a', 7);
      sound.play('put2', 0.6, 0.6); sound.tone(700, 0.2, 'sawtooth', 0.05, 0.4); shake(0.06);
    } else if (f.t === 'bomb') {
      fx.ring(x, z, f.r * 1.9 + 0.8, '#ff7a2a', 480); fx.ring(x, z, f.r * 1.2 + 0.5, '#fff0c8', 300); fx.sparkle(x, z, '#ff9a3c', 26, 1.6); fx.shatter(x, z, '#2a2420', 9, 1.4);
      sound.play('fire', 0.5); sound.play('stone', 0.6, 0.7); shake(0.15); buzz(40);
    } else if (f.t === 'raven') { fx.raven(x, z, ...local(f.to), 420); sound.play('pick', 0.5, 0.8); later(420, () => { fx.ring(...local(f.to), 0.9, '#a9e2ff', 320); }); }
    else if (f.t === 'prism' || f.t === 'ragnarok') {
      fx.ring(x, z, g.n * 0.8, '#54779c', 640); fx.ring(x, z, g.n * 0.45, '#a04a96', 480); fx.sparkle(x, z, '#ffffff', 20, 1.6);
      if (f.t === 'prism') { const lead = e.popped.find((p) => p.i !== f.i && p.p.k === 'rune'); if (lead) e.popped.filter((p) => p.p.k === 'rune' && p.p.c === lead.p.c).slice(0, 20).forEach((p) => fx.beam(x, z, ...local(p.i), 0.45, COLORS[p.p.c], 420, 0.6)); }
      sound.play('epic', 0.6); shake(0.12); buzz(50);
    } else if (f.t === 'ice') { fx.shatter(x, z, '#bfeeff', 9); fx.ring(x, z, 0.8, '#bfefff', 340); sound.play('ice', 0.5); }
    else {
      fx.ring(x, z, 0.8, f.t === 'crack' ? '#ff8a40' : '#e8d9b0', 300); fx.shatter(x, z, '#8d949a', f.t === 'crack' ? 5 : 10); sound.play('stone', 0.45, f.t === 'crack' ? 1.2 : 0.9); shake(0.05);
      // A fissura aparece no golpe e não só no fim da vaga.
      const hit = e.cells[f.i], sp = hit && sprites.get(hit.id); if (sp) { sp.p = hit; tween(200, (t) => { sp.flash = 1 - t; }); }
    }
  }

  // --- Ações ------------------------------------------------------------------------------
  /** Corre uma ação da lógica, anima-a e vê se o nível acabou. */
  async function act(ev) {
    if (!ev) return false;
    const mine = run;
    startedAt = startedAt || performance.now(); busy = true; sel = -1; touch(); sprites.forEach(settleNow);
    await play(ev);
    if (mine !== run) return true;
    busy = false; touch(); points = g.score; hud.score(points); showHud(g.got);
    const won = A.isWon(g);
    if (won || g.moves <= 0) { busy = true; won ? win() : lose(mine); }
    return true;
  }
  function win() {
    const left = g.moves / lv.moves, bonus = g.moves * 100;
    for (let i = 0; i < 9; i++) later(i * 70, () => { const a = Math.random() * 6.28, d = Math.random() * g.n * 0.4; fx.sparkle(Math.cos(a) * d, Math.sin(a) * d, ['#ffd56a', '#8effc8', '#ffffff'][i % 3], 12, 1.7); });
    sprites.forEach((sp) => later(sp.x * 35 + sp.y * 25, () => tween(320, (t) => { sp.z = Math.sin(t * Math.PI) * 0.5; sp.flash = Math.sin(t * Math.PI) * 0.6; })));
    hud.score(g.score + bonus);
    UI.victory(ses, 'avalanche', n, { v: g.score + bonus, t: Math.round(performance.now() - startedAt), s: left >= 0.25 ? 3 : left >= 0.1 ? 2 : 1 }, { title: 'Nível concluído', text: g.moves ? `${g.score.toLocaleString('pt-PT')} pontos + ${bonus.toLocaleString('pt-PT')} por ${g.moves === 1 ? 'sobrar 1 jogada' : `sobrarem ${g.moves} jogadas`}` : `${g.score.toLocaleString('pt-PT')} pontos`, load });
  }
  function lose(mine) {
    log.bump('lost');
    const text = 'Faltou: ' + A.goalsLeft(g).filter((x) => x.left).map((x) => `${x.left} ${hud.LABEL[x.k].toLowerCase()}`).join(', '), level = n;
    setTimeout(() => { if (mine === run) UI.end({ won: false, mode: 'avalanche', n: level, title: 'Acabaram as jogadas', text, button: 'Tentar outra vez', go: () => load(level) }); }, 450);
  }
  /** @param {number} dir 1 = para a esquerda, -1 = para a direita (passo na lista de gravidades). */
  async function spin(dir) {
    if (busy) return;
    if (!A.canRotate(g, dir)) { look && springBack(); sound.no(); ui.tip(g.charges ? 'Rodar para aí não mexe em nada.' : 'Cada 3 jogadas dão uma rotação.', true); return; }
    busy = true; sel = -1; log.bump('rotations'); sprites.forEach(settleNow); touch();
    const from = yaw + look, to = yaw - dir * YAW, mine = run;
    look = 0; sound.play('drum', 0.5); sound.play('stone', 0.35, 0.55);
    await tween(400, (t) => { yaw = from + (to - from) * swing(t); });
    if (mine !== run) return;
    yaw = to;
    act(A.rotate(g, dir));
  }
  function springBack() { const l = look; tween(240, (t) => { look = l * (1 - easeOut(t)); }); }
  async function trySwap(a, b) {
    const p = g.cells[a], q = g.cells[b];
    if (await act(A.swap(g, a, b))) return;
    // Troca sem efeito: a peça avança um pouco e volta, sem gastar jogada.
    sound.no();
    if (!p || !A.movable(p)) return;
    const sp = sprites.get(p.id), other = q && A.movable(q) ? sprites.get(q.id) : null, [x, y] = cr(a), [u, v] = cr(b), reach = q ? 0.34 : 0.15, mine = run;
    busy = true; settleNow(sp);
    await tween(230, (t) => { const k = Math.sin(t * Math.PI) * reach; sp.x = x + (u - x) * k; sp.y = y + (v - y) * k; if (other) { other.x = u - (u - x) * k * 0.4; other.y = v - (v - y) * k * 0.4; } });
    if (mine !== run) return;
    busy = false; touch();
  }

  // --- Toque ------------------------------------------------------------------------------
  const pts = new Map();
  let drag = null, pinch = null;
  const pos = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const inside = (x, y) => x >= 0 && y >= 0 && x < g.n && y < g.n;
  function cellAt(p) {
    const [x, y] = view.unproject(p), c = Math.round(x), r = Math.round(y);
    if (inside(c, r)) return r * g.n + c;
    // Tolerância na orla: um dedo gordo na última fila ainda é a última fila.
    const u = Math.min(g.n - 1, Math.max(0, c)), v = Math.min(g.n - 1, Math.max(0, r));
    return Math.hypot(x - u, y - v) < 0.62 ? v * g.n + u : -1;
  }
  const centre = () => view.project(mid(), mid(), 0);
  const angle = ([x, y]) => { const [a, b] = centre(); return Math.atan2((y - b) / Math.sin(cam.pitch), x - a); };
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const spread = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a[0] - b[0], a[1] - b[1]), a: Math.atan2(b[1] - a[1], b[0] - a[0]) }; };
  cv.addEventListener('pointerdown', (e) => {
    const p = pos(e);
    pts.set(e.pointerId, p); cv.setPointerCapture(e.pointerId); touch();
    if (pts.size === 2) { drag = null; pinch = { ...spread(), zoom: cam.zoom }; return; }
    const c = cellAt(p);
    drag = c >= 0 ? { c, p } : { free: true, p, prev: p };
  });
  cv.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    const p = pos(e);
    pts.set(e.pointerId, p); dirty = true;
    if (pinch && pts.size === 2) {
      const s = spread();
      cam.zoom = Math.min(1.5, Math.max(0.7, (pinch.zoom * s.d) / pinch.d));
      if (!busy) look += wrap(s.a - (pinch.last ?? pinch.a));
      pinch.last = s.a;
    } else if (drag && drag.free) moveTable(p); else if (drag && !busy) dragPiece(p);
  });
  /** Fora do tabuleiro: à volta roda a mesa, para cima e para baixo inclina. */
  function moveTable(p) {
    const dy = p[1] - drag.prev[1];
    if (!drag.mode) {
      // O início do gesto decide: à volta do centro roda; a afastar ou aproximar do centro inclina.
      const [cx, cy] = centre(), mx = p[0] - drag.p[0], my = p[1] - drag.p[1], rx = drag.p[0] - cx, ry = drag.p[1] - cy;
      if (Math.hypot(mx, my) < 10) return;
      // Na dúvida roda, que é o gesto principal.
      drag.mode = Math.abs(mx * -ry + my * rx) * 1.6 >= Math.abs(mx * rx + my * ry) ? 'turn' : 'tilt';
    }
    if (drag.mode === 'turn' && !busy) look += wrap(angle(p) - angle(drag.prev));
    if (drag.mode === 'tilt') cam.pitch = Math.min(1.5, Math.max(0.6, cam.pitch + dy * 0.004));
    drag.prev = p;
  }
  /** Escolhe o vizinho cuja direção no ecrã, já com a mesa rodada, mais se parece com o arrasto. */
  function dragPiece(p) {
    const dx = p[0] - drag.p[0], dy = p[1] - drag.p[1], len = Math.hypot(dx, dy), [x, y] = cr(drag.c), o = view.project(x, y), side = view.project(x + 1, y);
    if (len < Math.max(9, Math.hypot(side[0] - o[0], side[1] - o[1]) * 0.35)) return;
    let best = -1, dot = 0.75;
    for (const [r, c] of A.DIRS) {
      if (!inside(x + c, y + r)) continue;
      const q = view.project(x + c, y + r), l = Math.hypot(q[0] - o[0], q[1] - o[1]), k = ((q[0] - o[0]) * dx + (q[1] - o[1]) * dy) / l / len;
      if (k > dot) { dot = k; best = drag.c + r * g.n + c; }
    }
    const from = drag.c;
    drag = null;
    if (best >= 0) trySwap(from, best);
  }
  function end(e) {
    if (!pts.delete(e.pointerId)) return;
    if (pinch || (drag && drag.free)) {
      if (pts.size) return;
      pinch = null; drag = null; store.set('camera', cam);
      // Passar dos 45° confirma a rotação; menos do que isso era só espreitar e a mesa volta.
      if (Math.abs(look) > YAW / 2 && !busy) spin(look > 0 ? -1 : 1); else if (look) springBack();
      return;
    }
    if (drag && !busy && e.type === 'pointerup') tap(drag.c);
    drag = null; dirty = true;
  }
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  /** Toque e toque: seleciona, troca com o vizinho ou ativa a especial já selecionada. */
  function tap(c) {
    const p = g.cells[c], near = sel >= 0 && Math.abs((c % g.n) - (sel % g.n)) + Math.abs(Math.floor(c / g.n) - Math.floor(sel / g.n)) === 1;
    if (sel === c) { sel = -1; if (A.isSpecial(p)) act(A.activate(g, c)); }
    else if (near) { const s = sel; sel = -1; trySwap(s, c); }
    else { sel = A.movable(p) ? c : -1; if (sel >= 0) sound.play('pick', 0.35, 1.3); }
  }

  hud.left.onclick = () => { touch(); spin(1); };
  hud.right.onclick = () => { touch(); spin(-1); };
  hud.camera.onclick = () => { const from = { ...cam }; sound.click(); tween(260, (t) => { const k = easeOut(t); cam = { pitch: from.pitch + (VIEW.pitch - from.pitch) * k, zoom: from.zoom + (VIEW.zoom - from.zoom) * k }; }).then(() => store.set('camera', cam)); };
  // A zona do altar também muda quando a ajuda ocupa mais uma linha, e não só com a janela.
  new ResizeObserver(() => { view.resize(); dirty = true; }).observe(ui.stage);
  addEventListener('resize', () => { view.resize(); dirty = true; });
  load(ses.first); warmUp();
  requestAnimationFrame(frame);
  window.__test = {
    get g() { return g; }, get busy() { return busy; }, get n() { return n; }, get cam() { return cam; }, spin, point: (c) => onPage(...cr(c)),
    get stats() { const i = view.renderer.info; return { calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures, ratio: view.ratio, points }; },
    act, load, sprites,
  };
}
