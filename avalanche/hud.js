// Avalanche: painel de cima, botões de rodar e textos por cima do altar (pontos, combos, ganhos).
const LABEL = { color: 'Runas', stone: 'Pedras', ice: 'Gelo', relic: 'Anéis' };
const A = AvaLogic;

/**
 * Cria os elementos do ecrã.
 * @param {object} ui Moldura (UI.mount). @param {(x:object)=>string} iconOf Imagem de um objetivo, desenhada com as peças do jogo.
 */
export function createHud(ui, iconOf) {
  const { el, art } = UI, img = (src, alt = '') => Object.assign(el('img'), { src, alt }), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const moves = el('div', 'box'), movesText = el('span'), goals = el('div'), score = el('div', 'box'), scoreText = el('span');
  movesText.id = 'moves'; goals.id = 'goals'; score.id = 'score'; moves.append(img(art('ui/icon_moves'), 'Jogadas'), movesText); score.append(el('small', '', 'pontos'), scoreText);
  ui.hud.prepend(moves, goals, score);
  const spin = (id, label) => { const b = el('button', 'spin'); b.id = id; b.setAttribute('aria-label', label); b.append(img(art('ui/icon_undo'))); return b; };
  const left = spin('left', 'Rodar para a esquerda'), right = spin('right', 'Rodar para a direita'), charge = el('div', 'charge'), big = el('div', 'pips'), small = el('div', 'pips small');
  big.id = 'charges'; small.id = 'steps'; for (let i = 0; i < 2; i++) big.append(el('i')); for (let i = 0; i < 3; i++) small.append(el('i'));
  charge.append(el('span', '', 'Rotações'), big, small); ui.tools.append(left, charge, right);
  const camera = el('button', 'round'); camera.id = 'camera'; camera.setAttribute('aria-label', 'Repor a vista');
  camera.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="6"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/></svg>';
  const over = el('div', 'over'); ui.stage.append(over);
  // Na barra e não junto ao altar: aí ficava no caminho do dedo que roda a mesa.
  document.querySelector('.bar').lastElementChild.before(camera);
  // Reservas de elementos: criar e apagar HTML a meio de uma cascata dava soluços.
  const reserve = (count, make) => { const all = Array.from({ length: count }, make); all.forEach((e) => over.append(e)); let i = 0; return () => all[i++ % count]; };
  const nextPts = reserve(8, () => el('div', 'pts')), nextGain = reserve(10, () => el('img', 'gain')), combo = el('div', 'combo metal'); over.append(combo);
  let last = {}, shownScore = 0, target = 0, counting = false;
  const count = () => { shownScore += Math.max(1, Math.ceil((target - shownScore) / 7)); if (shownScore >= target) { shownScore = target; counting = false; } else requestAnimationFrame(count); scoreText.textContent = shownScore.toLocaleString('pt-PT'); };

  return {
    left, right, camera, LABEL,
    /** Recomeça as contagens num nível novo. */
    reset() { last = {}; shownScore = target = 0; scoreText.textContent = '0'; goals.replaceChildren(); },
    /** @param {object} g Partida. @param {object} got O que já foi recolhido neste ponto da animação. @param {boolean} call Chamar a atenção para rodar. */
    update(g, got, call) {
      movesText.textContent = g.moves; moves.classList.toggle('low', g.moves <= 3 && !A.isWon(g));
      for (const x of A.goalsLeft({ lv: g.lv, got })) {
        const key = x.k + (x.c ?? '');
        let box = goals.querySelector(`[data-k="${key}"]`);
        if (!box) { box = el('div', 'box goal'); box.dataset.k = key; box.append(img(iconOf(x), LABEL[x.k]), el('span')); goals.append(box); }
        if (last[key] !== undefined && last[key] !== x.left) { box.classList.remove('hit'); void box.offsetWidth; box.classList.add('hit'); }
        last[key] = x.left; box.lastChild.textContent = x.left || '✓'; box.classList.toggle('done', !x.left);
      }
      [...big.children].forEach((e, i) => e.classList.toggle('on', i < g.charges));
      [...small.children].forEach((e, i) => e.classList.toggle('on', i < (g.charges >= 2 ? 3 : g.chargeStep)));
      left.classList.toggle('off', !A.canRotate(g, 1)); right.classList.toggle('off', !A.canRotate(g, -1));
      [left, right].forEach((b) => b.classList.toggle('call', call && !b.classList.contains('off')));
    },
    score(v) { target = v; if (!counting && v !== shownScore) { counting = true; count(); } },
    /** Número a subir. @param {number[]} at Posição na página. */
    points([x, y], value, strong) {
      const e = nextPts(), r = over.getBoundingClientRect(); e.textContent = '+' + value; e.className = 'pts' + (strong ? ' big' : '');
      const p = `translate(${x - r.left}px,${y - r.top}px) translate(-50%,-50%)`;
      e.animate([{ transform: p + ' scale(.4)', opacity: 0 }, { transform: p + ' translateY(-8px) scale(1.15)', opacity: 1, offset: 0.2 }, { transform: p + ' translateY(-22px) scale(1)', opacity: 1, offset: 0.65 }, { transform: p + ' translateY(-44px) scale(.9)', opacity: 0 }], { duration: 850, easing: 'ease-out' });
    },
    combo(text) {
      combo.textContent = text;
      combo.animate(calm ? [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }] : [{ transform: 'scale(2.2) rotate(-5deg)', opacity: 0 }, { transform: 'scale(1) rotate(-3deg)', opacity: 1, offset: 0.18 }, { transform: 'scale(1.05) rotate(-3deg)', opacity: 1, offset: 0.7 }, { transform: 'scale(1.2) rotate(-3deg) translateY(-24px)', opacity: 0 }], { duration: 1050, easing: 'cubic-bezier(.2,.9,.3,1)' });
    },
    /** Leva uma cópia da peça até ao objetivo a que contou. */
    fly([x, y], key, wait) {
      const box = goals.querySelector(`[data-k="${key}"]`);
      if (!box || calm || box.classList.contains('done')) return;
      const e = nextGain(), r = over.getBoundingClientRect(), t = box.firstChild.getBoundingClientRect(), x0 = x - r.left - 16, y0 = y - r.top - 16, x1 = t.left - r.left + 2, y1 = t.top - r.top + 2;
      e.src = box.firstChild.src;
      e.animate([{ transform: `translate(${x0}px,${y0}px)`, opacity: 1 }, { transform: `translate(${x0 + (x1 - x0) * 0.25 + (x0 < x1 ? -30 : 30)}px,${y0 + (y1 - y0) * 0.45}px) scale(1.15)`, opacity: 1, offset: 0.5 }, { transform: `translate(${x1}px,${y1}px) scale(.8)`, opacity: 0.9 }], { duration: 520, delay: wait, easing: 'ease-in' });
    },
  };
}
