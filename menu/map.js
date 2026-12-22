// Mapa de níveis: um caminho que sobe, na Saga ou num só modo. Cada nível mostra as estrelas e o lugar de quem joga; um toque abre o top 10 e deixa repetir.
(function () {
  const { store, scores, sound, progress, MODES } = Wyrd, { el, art, button } = UI, ROW = 124, NS = 'http://www.w3.org/2000/svg';
  const CROWN = '<svg viewBox="0 0 40 26" aria-hidden="true"><path d="M3 23 1 6l10 7L20 1l9 12 10-7-2 17z" fill="#ffcf4a" stroke="#4a2600" stroke-width="2.4" stroke-linejoin="round"/><circle cx="20" cy="17" r="3" fill="#d23b2a" stroke="#4a2600" stroke-width="1.4"/></svg>';
  const METAL = ['', 'gold', 'silver', 'copper'];

  /** Níveis de um mapa. @param {string} key 'saga' ou um modo. @returns {{k:number,mode:string,n:number,place:number,stars:number,state:string}[]} */
  function levels(key) {
    const saga = key === 'saga', next = progress.level(key), all = store.get('scores', {}), me = Wyrd.player();
    // Num modo solto contam também os níveis desse modo já feitos na Saga, que podem ir à frente.
    const far = saga ? next : Math.max(next, ...Object.keys(all[key] || {}).filter((n) => all[key][n][me]).map(Number)), out = [];
    for (let k = 1; k <= far + 4; k++) {
      const at = saga ? Wyrd.sagaLevel(k) : { mode: key, n: k }, mine = all[at.mode]?.[at.n]?.[me];
      out.push({ k, ...at, place: mine ? scores.place(at.mode, at.n) : 0, stars: mine?.s || 0, state: k === next ? 'next' : mine ? 'done' : k < next ? 'skipped' : 'locked' });
    }
    return out;
  }

  /** Endereço para jogar um nível: o seguinte conta para o progresso; um passado é uma repetição e no fim volta ao mapa. */
  const link = (key, x) => x.mode + '/index.html' + (x.state === 'next' ? (key === 'saga' ? '?saga=1' : '') : `?n=${x.n}&mapa=${key}&k=${x.k}`);

  /** Painel de um nível: o meu lugar, os dez melhores e o botão de jogar. */
  function detail(key, x, sheet) {
    const p = sheet((key === 'saga' ? 'Saga · ' : 'Nível ') + x.k), t = scores.table(x.mode, x.n);
    if (key === 'saga') p.append(el('p', 'note', UI.MODES[x.mode].name));
    p.append(UI.placeBanner(x.mode, x.n));
    if (t.length) p.append(el('h3', 'topten', 'Top 10'), UI.ranking(x.mode, x.n)); else p.append(el('p', '', 'Ainda ninguém terminou este nível. O primeiro lugar está livre.'));
    const go = button(x.stars ? 'Repetir' : 'Jogar', { gold: true }); go.onclick = () => Wyrd.leave(link(key, x)); p.append(go);
  }

  /**
   * Abre o mapa por cima do menu.
   * @param {string} key 'saga' ou um modo. @param {Function} sheet Cria um painel (menu.js). @param {{about:string,at:number}} o Texto do modo e nível a mostrar
   */
  function open(key, sheet, o = {}) {
    document.querySelector('.map')?.remove();
    const saga = key === 'saga', box = el('div', 'map'), head = el('header'), back = el('button', 'round'), name = el('div', 'plate'), tally = el('div', 'tally'), scroll = el('div', 'trail'), foot = el('footer');
    const bg = saga ? 'altar_aurora' : UI.MODES[key].bg; box.style.setProperty('--tall', `url(${new URL(art('bg/' + bg), location.href)})`); box.style.setProperty('--wide', `url(${new URL(art('bg/wide_' + bg), location.href)})`);
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Mapa de níveis');
    back.setAttribute('aria-label', 'Voltar ao menu'); back.append(Object.assign(el('img'), { src: art('ui/icon_back'), alt: '' }));
    name.append(el('h1', '', saga ? 'Mapa da Saga' : UI.MODES[key].name), el('small', '', o.about || 'Toca num nível para ver o top 10'));
    const next = progress.level(key), go = button('Jogar nível ' + next, { gold: true });
    head.append(back, name); foot.append(go); box.append(head, tally, scroll, foot); document.body.append(box);

    /** Desenha o caminho; volta a correr quando chega a classificação ou o ecrã muda. */
    function draw(first) {
      const list = levels(key), z = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--zg')) || 1, keep = scroll.scrollTop;
      const per = Math.max(3, Math.min(8, Math.floor((innerWidth / z - (innerWidth / innerHeight >= 1.1 ? 262 : 0)) / 104))), rows = Math.ceil(list.length / per), H = Math.max(rows * ROW + 50, 0);
      // O nível 1 fica em baixo e o caminho vai e vem enquanto sobe. x em percentagem, y em píxeis.
      const at = (i) => { const r = Math.floor(i / per), c = i % per, f = (c + 0.5) / per; return [(r % 2 ? 1 - f : f) * 100, H - 66 - r * ROW - Math.sin(((c + 0.5) / per) * Math.PI) * 16 + (c % 2 ? 7 : -7)]; };
      const land = el('div', 'land'), svg = document.createElementNS(NS, 'svg'); land.style.height = H + 'px'; svg.setAttribute('viewBox', `0 0 100 ${H}`); svg.setAttribute('preserveAspectRatio', 'none');
      const path = (count, cls) => {
        if (count < 2) return; let d = 'M' + at(0).join(' ');
        for (let i = 1; i < count; i++) { const [x, y] = at(i), [px, py] = at(i - 1), turn = i % per === 0; d += turn ? ` C${px + (px > 50 ? 7 : -7)} ${py - 30} ${x + (x > 50 ? 7 : -7)} ${y + 30} ${x} ${y}` : ` C${(px + x) / 2} ${py} ${(px + x) / 2} ${y} ${x} ${y}`; }
        const e = document.createElementNS(NS, 'path'); e.setAttribute('d', d); e.setAttribute('class', cls); svg.append(e);
      };
      path(list.length, 'road'); path(list.findIndex((x) => x.state === 'next') + 1, 'road walked');
      land.append(svg);
      let here = null;
      list.forEach((x, i) => {
        const b = el('button', 'node ' + x.state + (x.place && x.place < 4 ? ' ' + METAL[x.place] : '')), [px, py] = at(i); b.style.left = px + '%'; b.style.top = py + 'px';
        const disc = el('i'); if (saga) disc.append(Object.assign(el('img'), { src: window.Medals?.[x.mode] || art('item/emblem_' + x.mode), alt: '' })); else disc.textContent = x.k; b.append(disc);
        if (saga) b.append(el('span', 'num', x.k));
        if (x.place === 1) { const c = el('span', 'crown'); c.innerHTML = CROWN; b.append(c); }
        if (x.place) b.append(el('span', 'medal', x.place > 10 ? '+10' : x.place + '.º'));
        b.append(el('small', '', x.stars ? '★'.repeat(x.stars) : ''));
        b.setAttribute('aria-label', `Nível ${x.k}` + (saga ? ', ' + UI.MODES[x.mode].name : '') + (x.place ? `, ${x.place > 10 ? 'fora do top 10' : x.place + '.º lugar'}` : x.state === 'locked' ? ', por abrir' : ''));
        b.disabled = x.state === 'locked'; b.onclick = () => { sound.click(); detail(key, x, sheet); };
        if (x.k === (first && o.at ? o.at : next)) here = b; land.append(b);
      });
      scroll.replaceChildren(land);
      if (first && here) scroll.scrollTop = here.offsetTop - scroll.clientHeight * 0.5; else scroll.scrollTop = keep;
      const won = [1, 2, 3].map((p) => list.filter((x) => x.place === p).length); tally.replaceChildren(...won.map((c, i) => { const s = el('span', METAL[i + 1]); s.append(el('b', 'medal', i + 1 + '.º'), String(c)); s.setAttribute('aria-label', `${c} em ${i + 1}.º lugar`); return s; }));
    }
    const late = () => draw(), stop = () => { document.removeEventListener('wyrd:top', late); removeEventListener('resize', late); removeEventListener('popstate', close); };
    function close() { stop(); document.querySelector('.sheet')?.remove(); box.remove(); }
    // O botão voltar do Android fecha o mapa em vez de sair do jogo.
    history.pushState({ map: key }, ''); addEventListener('popstate', close); back.onclick = () => { sound.click(); history.back(); };
    go.onclick = () => Wyrd.leave(link(key, levels(key).find((x) => x.state === 'next')));
    document.addEventListener('wyrd:top', late); addEventListener('resize', late);
    draw(true); window.Service?.sync(); Telemetry.event('map', { key });
  }
  window.LevelMap = { open, levels };
})();
