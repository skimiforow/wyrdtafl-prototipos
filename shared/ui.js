// Moldura comum dos jogos: cenário, barra, objetivos, botões e ecrã de fim com a classificação.
(function () {
  const { store, scores, sound } = Wyrd;
  const ROOT = new URL('../', document.currentScript.src).href, art = (p) => ROOT + 'art/' + p + '.webp';
  const MODES = {
    fio: { name: 'Fio das Nornas', short: 'Fio', bg: 'santuario_yggdrasil', motes: 'leaf' },
    avalanche: { name: 'Avalanche', short: 'Avalanche', bg: 'altar_aurora', motes: 'snow' },
    brasas: { name: 'Brasas e Geada', short: 'Brasas', bg: 'forja_muspelheim', motes: 'ember' },
    jarls: { name: 'Jarls', short: 'Jarls', bg: 'salao_jarl', motes: 'ember' },
    drakkar: { name: 'Drakkar no Fiorde', short: 'Drakkar', bg: 'cais_fiorde', motes: 'snow' },
  };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** Partículas leves por cima do cenário: brasas a subir, neve a cair ou folhas de luz. */
  function motes(cv, kind) {
    const cx = cv.getContext('2d'), list = [];
    let w, h;
    const size = () => { w = cv.width = cv.clientWidth; h = cv.height = cv.clientHeight; };
    const born = (p, any) => { p.x = Math.random() * w; p.y = any ? Math.random() * h : kind === 'ember' ? h + 8 : -8; p.r = 0.8 + Math.random() * 2.2; p.v = 0.25 + Math.random() * 0.7; p.a = Math.random() * 7; return p; };
    size(); addEventListener('resize', size);
    for (let i = 0; i < 34; i++) list.push(born({}, true));
    const color = kind === 'ember' ? '255,150,60' : kind === 'snow' ? '225,240,255' : '190,235,140';
    let skip = false;
    (function frame(t) {
      requestAnimationFrame(frame);
      // Metade dos frames chega para partículas lentas e poupa bateria.
      if ((skip = !skip) || document.hidden) return;
      cx.clearRect(0, 0, w, h);
      for (const p of list) {
        p.y += (kind === 'ember' ? -p.v : p.v) * 2; p.x += Math.sin(t / 900 + p.a) * 0.7;
        if (p.y < -10 || p.y > h + 10) born(p);
        cx.fillStyle = `rgba(${color},${0.25 + 0.35 * Math.abs(Math.sin(t / 500 + p.a))})`;
        cx.beginPath(); cx.arc(p.x, p.y, p.r, 0, 7); cx.fill();
      }
    })(0);
  }

  /** Botão com placa de madeira ou ouro. */
  function button(label, { gold, icon, id } = {}) {
    const b = el('button', 'btn' + (gold ? ' gold' : '') + (icon && !label ? ' round' : ''));
    if (id) b.id = id;
    if (icon) { const i = el('img'); i.src = art('ui/icon_' + icon); i.alt = ''; b.append(i); }
    if (label) b.append(el('span', '', label));
    b.addEventListener('click', () => sound.click());
    return b;
  }

  /**
   * Monta a moldura de um jogo na página.
   * @param {string} mode Modo. @param {{id:string,label:string,icon:string}[]} tools Botões de baixo.
   * @returns {{stage:HTMLElement,hud:HTMLElement,tools:HTMLElement,title:Function,tip:Function,rival:Function,clock:Function}}
   */
  function mount(mode, tools = []) {
    const m = MODES[mode], b = document.body;
    b.className = 'game'; b.dataset.mode = mode;
    const bg = el('div', 'bg'); bg.style.backgroundImage = `url(${art('bg/' + m.bg)})`; bg.style.setProperty('--wide', `url(${new URL(art('bg/wide_' + m.bg), location.href)})`);
    const cv = el('canvas', 'motes'), bar = el('header', 'bar'), back = el('a', 'round');
    const from = new URLSearchParams(location.search), map = from.get('mapa');
    back.href = ROOT + 'index.html' + (/^[a-z]+$/.test(map || '') ? `#mapa=${map}:${Number(from.get('k')) || 0}` : ''); back.setAttribute('aria-label', 'Voltar'); back.append(Object.assign(el('img'), { src: art('ui/icon_back'), alt: '' }));
    const plate = el('div', 'plate'), title = el('h1'), sub = el('small', '', m.name);
    plate.append(title, sub);
    const skip = el('button', 'round', '⇥'); skip.id = 'skip'; skip.hidden = true; skip.setAttribute('aria-label', 'Saltar nível');
    const snd = el('button', 'round'); snd.setAttribute('aria-label', 'Som'); Wyrd.wireSound(snd);
    bar.append(back, plate, skip, snd);
    const hud = el('div', 'hud'), tip = el('div', 'tip'), stage = el('main', 'stage'), foot = el('footer', 'tools');
    tip.setAttribute('aria-live', 'polite');
    tools.forEach((t) => {
      const c = el('button', 'tool'), i = el('i'), im = el('img'); c.id = t.id; im.src = art('ui/icon_' + t.icon); im.alt = ''; i.append(im); c.append(i, el('span', '', t.label));
      c.addEventListener('click', () => sound.click()); foot.append(c);
    });
    b.append(bg, cv, bar, hud, tip, stage, foot);
    if (!calm) motes(cv, m.motes);
    let base = '', timer, tick;
    const say = (text) => { tip.textContent = text; tip.classList.toggle('empty', !text); };
    return {
      stage, hud, tools: foot,
      title: (t) => { title.textContent = t; },
      /** Texto de ajuda; com `bad` é um aviso que passa e devolve o texto anterior. */
      tip(text, bad) { clearTimeout(timer); tip.classList.toggle('bad', !!bad); say(text); if (bad) timer = setTimeout(() => { tip.classList.remove('bad'); say(base); }, 1900); else base = text; },
      /** Mostra o melhor resultado dos outros neste nível. */
      rival(n) {
        hud.querySelector('.rival')?.remove(); plate.querySelector('.medal')?.remove();
        const place = scores.place(mode, n); if (place) plate.append(medal(place));
        const r = scores.rival(mode, n);
        if (!r) return;
        const d = el('div', 'rival'); d.append(el('small', '', 'A bater'), el('b', '', r.who), el('span', '', scores.text(mode, r.v)));
        hud.append(d);
      },
      /** Relógio à vista. @param {()=>number} seconds Segundos a mostrar. */
      clock(seconds) {
        clearInterval(tick);
        let c = hud.querySelector('.clock');
        if (!c) { c = el('div', 'clock'); hud.prepend(c); }
        const show = () => { c.textContent = scores.text('fio', seconds()); };
        show(); tick = setInterval(show, 250);
      },
      /** Faz o relógio saltar à vista, quando uma dica soma segundos. */
      hitClock() { const c = hud.querySelector('.clock'); c.classList.remove('hit'); void c.offsetWidth; c.classList.add('hit'); },
    };
  }

  /** Medalha com o lugar num nível: ouro, prata, bronze ou simples. @param {number} place 1 a 11. @returns {HTMLElement} */
  function medal(place) { const m = el('span', 'medal ' + (['', 'gold', 'silver', 'copper'][place] || ''), place > 10 ? '+10' : place + '.º'); m.title = place > 10 ? 'Fora do top 10' : place + '.º lugar neste nível'; return m; }
  /** Faixa que diz em que lugar está quem joga e quem vem à frente. Atualiza-se quando chega a classificação do servidor. */
  function placeBanner(mode, n) {
    const box = el('div');
    const fill = () => {
      const t = scores.table(mode, n), p = scores.place(mode, n), ahead = p > 1 ? t[Math.min(p, 11) - 2] : null, txt = el('div'); box.className = 'standing ' + (['', 'gold', 'silver', 'copper'][p] || '');
      txt.append(el('b', '', !p ? 'Ainda não jogaste este nível' : p === 1 ? 'És o 1.º lugar!' : p > 10 ? 'Ainda fora do top 10' : `Estás em ${p}.º lugar`));
      if (ahead) txt.append(el('small', '', `À tua frente: ${ahead.who}, ${scores.text(mode, ahead.v)}`)); else if (p === 1 && t[1]) txt.append(el('small', '', `Persegue-te: ${t[1].who}, ${scores.text(mode, t[1].v)}`));
      box.replaceChildren(...(p ? [medal(p)] : []), txt);
    };
    fill(); const late = () => (box.isConnected ? fill() : document.removeEventListener('wyrd:top', late)); document.addEventListener('wyrd:top', late); return box;
  }

  /** Classificação de um nível em linhas. @returns {HTMLElement} */
  function ranking(mode, n) {
    const box = el('ol', 'rank top');
    const fill = () => {
      box.textContent = '';
      scores.table(mode, n).forEach((r, i) => {
        if (i >= 10 && !r.me) return; // os dez melhores e, mais abaixo, quem está a jogar
        const li = el('li', r.me ? 'me' : '');
        li.append(el('i', 'place p' + (i + 1), i < 10 ? i + 1 : '+'), el('b', '', r.who), el('span', 'st', '★'.repeat(r.s)), el('span', 'val', scores.text(mode, r.v)));
        box.append(li);
      });
    };
    fill();
    // A lista abre na linha de quem joga, mesmo que esteja lá para baixo.
    requestAnimationFrame(() => { const me = box.querySelector('.me'); if (me) box.scrollTop = me.offsetTop - box.offsetTop - box.clientHeight / 2 + me.offsetHeight / 2; });
    // A classificação do servidor chega um instante depois da vitória.
    const late = () => (box.isConnected ? fill() : document.removeEventListener('wyrd:top', late)); document.addEventListener('wyrd:top', late);
    return box;
  }

  /**
   * Ecrã de fim de nível.
   * @param {{won:boolean,title:string,text:string,stars:number,mode:string,n:number,record:boolean,button:string,go:Function}} o
   */
  function end(o) {
    document.querySelector('.sheet')?.remove();
    const s = el('div', 'sheet' + (o.won ? ' won' : '')), p = el('div', 'panel');
    s.id = 'sheet';
    if (o.won) {
      const st = el('div', 'stars');
      for (let i = 1; i <= 3; i++) { const im = el('img', i <= o.stars ? 'on' : 'off'); im.src = art('ui/icon_star_gold'); im.alt = ''; im.style.animationDelay = 0.15 + i * 0.22 + 's'; st.append(im); if (i <= o.stars) setTimeout(() => sound.play('star', 0.35, 0.9 + i * 0.12), 150 + i * 220); }
      p.append(st);
    }
    p.append(el('h2', '', o.title));
    if (o.text) p.append(el('p', '', o.text));
    if (o.won && o.record) p.append(el('p', 'record', o.record));
    if (o.won) p.append(placeBanner(o.mode, o.n));
    if (o.won || scores.table(o.mode, o.n).length) p.append(ranking(o.mode, o.n));
    const go = button(o.button, { gold: true, id: 'next' });
    go.addEventListener('click', () => { s.remove(); o.go(); });
    const row = el('div', 'row'); row.append(go);
    if (o.won && o.again) { const a = el('button', 'round big'); a.setAttribute('aria-label', 'Repetir'); a.append(Object.assign(el('img'), { src: art('ui/icon_reroll'), alt: '' })); a.addEventListener('click', () => { s.remove(); o.again(); }); row.prepend(a); }
    p.append(row); s.append(p); document.body.append(s);
    if (o.won) burst(s); else sound.play('lose', 0.5);
  }
  /** Chuva de faíscas douradas na vitória. */
  function burst(host) {
    if (calm) return;
    for (let i = 0; i < 26; i++) {
      const f = el('i', 'fly'), a = Math.random() * 6.28, d = 120 + Math.random() * 190;
      f.style.setProperty('--x', Math.cos(a) * d + 'px'); f.style.setProperty('--y', Math.sin(a) * d - 60 + 'px');
      f.style.animationDelay = Math.random() * 0.25 + 's'; host.prepend(f);
    }
  }
  /** Frase para um recorde: passou alguém, foi o primeiro ou bateu a própria marca. */
  function recordText(mode, n, improved, before) {
    const t = scores.table(mode, n), at = t.findIndex((x) => x.me), beat = before.filter((x) => !x.me && t.findIndex((y) => y.who === x.who) > at && !before.some((y) => y.me && before.indexOf(y) < before.indexOf(x)));
    if (improved && beat.length) return 'Passaste ' + beat[0].who + '!';
    if (improved && before.some((x) => x.me)) return 'Novo recorde pessoal!';
    return '';
  }

  /**
   * Regista a vitória e mostra o ecrã de fim.
   * @param {object} ses Sessão (Wyrd.session). @param {string} mode Modo. @param {number} n Nível.
   * @param {{v:number,t:number,s:number}} rec Resultado. @param {{title:string,text:string,load:Function,delay:number}} o
   */
  function victory(ses, mode, n, rec, o) {
    const before = scores.table(mode, n), mine = before.find((x) => x.me);
    ses.won(n, rec);
    const now = scores.table(mode, n).find((x) => x.me), improved = !mine || now.v !== mine.v || now.t !== mine.t;
    sound.win(); Wyrd.buzz(40);
    setTimeout(() => end({ won: true, title: o.title, text: o.text, stars: rec.s, mode, n, record: recordText(mode, n, improved, before), button: ses.replay ? 'Voltar ao mapa' : 'Seguinte', go: () => ses.next(n, o.load), again: () => o.load(n) }), o.delay ?? 650);
  }

  /** Cronómetro que para com o ecrã escondido: uma chamada a meio não estraga o tempo. Cada dica soma 10 s. */
  function timer() {
    let sum = 0, from = performance.now(), extra = 0, over = false;
    // O tempo de abrir não é de quem joga: conta-se a partir do primeiro desenho.
    document.addEventListener('wyrd:drawn', () => { sum = 0; from = performance.now(); }, { once: true });
    const ms = () => sum + (over || document.hidden ? 0 : performance.now() - from);
    document.addEventListener('visibilitychange', () => { if (over) return; if (document.hidden) sum += performance.now() - from; else from = performance.now(); });
    return {
      restart() { sum = extra = 0; over = false; from = performance.now(); },
      stop() { if (!over) { sum = ms(); over = true; } },
      hint() { extra++; }, get hints() { return extra; },
      ms: () => Math.round(ms() + extra * 10000), seconds: () => Math.floor(ms() / 1000) + extra * 10,
    };
  }
  /** Resultado de um modo que se joga contra o relógio. */
  const timed = (clock) => ({ v: clock.seconds(), t: clock.ms(), s: clock.hints === 0 ? 3 : clock.hints < 3 ? 2 : 1 });

  /** Carrega imagens de art/. @param {string[]} names Caminhos. @param {Function} ready Chamado quando chegam todas. @returns {Object<string,HTMLImageElement>} por nome curto */
  function images(names, ready) {
    const out = {};
    Promise.all(names.map((p) => { const im = out[p.split('/').pop()] = new Image(); im.src = art(p); return im.decode().catch(() => {}); })).then(ready);
    return out;
  }
  /** Desenha a moldura de carvalho à volta de um retângulo; os cantos não esticam. */
  function frame(cx, im, x, y, w, h, b) {
    if (!im.naturalWidth) return;
    // Os cantos de ferro (120 px) são maiores do que a madeira (75 px): entram por baixo das casas.
    const N = im.naturalWidth, c = 120, q = (b * c) / 75, X = [x - b, x - b + q, x + w + b - q, x + w + b], Y = [y - b, y - b + q, y + h + b - q, y + h + b], S = [0, c, N - c, N];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) cx.drawImage(im, S[i], S[j], S[i + 1] - S[i], S[j + 1] - S[j], X[i], Y[j], X[i + 1] - X[i] + 0.5, Y[j + 1] - Y[j] + 0.5);
  }

  window.UI = { medal, placeBanner, timer, timed, images, frame, MODES, art, el, button, mount, ranking, end, victory, motes };
})();
