// Abertura e menu: nome do jogador, Saga em destaque, escolha de um modo e Salão dos heróis.
(function () {
  const { store, player, scores, sound, MODES } = Wyrd, { el, art, button } = UI, $ = (id) => document.getElementById(id);
  const ABOUT = {
    fio: 'Traça um só fio que passe por todas as casas.', avalanche: 'Junta runas e roda o altar para as fazer cair.',
    brasas: 'Fogo e gelo em equilíbrio, sem três iguais seguidos.', jarls: 'Um chefe por linha, por coluna e por clã.', drakkar: 'Desliza o barco pelo fiorde até ao porto.',
  };
  const stars = (k) => '★'.repeat(k) + '☆'.repeat(3 - k);
  // O cenário 3D é um módulo à parte e pode falhar: fala-se com ele por este nome, se existir.
  const world = (name) => { document.body.classList.toggle('in-menu', name === 'menu'); dispatchEvent(new CustomEvent('world', { detail: name })); };

  // A ordem dos modos é sorteada uma vez por telemóvel, para o primeiro não ganhar só por ser o primeiro.
  let order = store.get('order', null);
  if (!order || order.length !== MODES.length) { order = MODES.map((_, i) => i).sort(() => Math.random() - 0.5); store.set('order', order); }

  // --- Abertura ---
  /** Com um só perfil, abre com ele; com vários (ou ao trocar), mostra a escolha e um toque no nome entra logo. */
  function profiles(choosing) {
    const all = store.get('names', []);
    if (all.length === 1 && !player()) store.set('player', all[0]);
    const known = all.length === 1 && !choosing, box = $('names');
    $('profile').hidden = $('swap').hidden = !known; $('name').hidden = known; box.hidden = known;
    // Havendo perfis para tocar, o botão só aparece quando se escreve um nome novo.
    $('play').hidden = !known && all.length > 0; $('play').firstChild.textContent = known || !all.length ? 'Entrar' : 'Criar perfil';
    $('profile').children[0].textContent = player(); $('profile').children[1].textContent = `Saga ${Wyrd.progress.level('saga')} · ${total(player())} ★`;
    box.textContent = '';
    all.forEach((n) => { const b = el('button', '', n); b.type = 'button'; b.setAttribute('aria-pressed', n === player()); b.onclick = () => { sound.click(); store.set('player', n); enter(); }; const x = el('button', 'drop', '✕'), pair = el('span'); x.type = 'button'; x.setAttribute('aria-label', 'Apagar ' + n); x.onclick = () => dropProfile(n); pair.append(b, x); box.append(pair); });
    $('name').placeholder = all.length ? 'Novo perfil' : 'O teu nome';
  }
  const line = (title, text) => { const p = el('p', 'info'); p.append(el('b', '', title + ' '), text); return p; };
  $('info').onclick = () => {
    sound.click(); const p = sheet('Informação');
    p.append(line('Classificação.', 'O teu nome e os teus resultados aparecem a quem joga: usa uma alcunha.'), line('Teste.', 'Registamos tempos de jogo, aparelho e erros, para melhorar o jogo. Só quem o faz vê esses dados.'), line('Perfis.', 'Para apagar um, abre a lista de perfis e toca no ✕ ao lado do nome.'));
  };
  /** Pede confirmação e apaga um perfil: progresso, resultados e lugar na classificação. */
  function dropProfile(n) {
    sound.click(); const p = sheet('Apagar ' + n + '?'), row = el('div', 'row'), no = button('Cancelar', { gold: true }), yes = button('Apagar');
    p.append(el('p', '', 'Perdem-se os níveis, as estrelas e o lugar na classificação. Não dá para voltar atrás.'));
    no.onclick = () => { sound.click(); p.parentNode.remove(); };
    yes.onclick = () => { sound.play('stone', 0.4); Wyrd.forget(n); p.parentNode.remove(); profiles(true); };
    row.append(yes, no); p.append(row);
  }
  $('name').oninput = () => { if (store.get('names', []).length) $('play').hidden = !$('name').value.trim(); };
  function enter() { Wyrd.autoFull(); $('name').blur(); $('name').value = ''; sound.play('horn', 0.45); Telemetry.event('enter', { profiles: store.get('names', []).length }); openMenu(); }
  $('swap').onclick = () => { sound.click(); profiles(true); };
  $('enter').onsubmit = (e) => {
    e.preventDefault();
    const n = $('name').value.trim().replace(/\|/g, '');
    if (n) {
      // "ana" e "Ana" são a mesma pessoa: reutiliza o perfil em vez de começar outro do zero.
      const all = store.get('names', []), same = all.find((x) => x.toLocaleLowerCase('pt') === n.toLocaleLowerCase('pt'));
      if (!same) store.set('names', all.concat(n));
      store.set('player', same || n);
    }
    if (!n && $('profile').hidden) { $('name').focus(); $('name').placeholder = 'Escreve o teu nome'; return; }
    enter();
  };
  function openOpening(choosing) { profiles(choosing); $('menu').hidden = true; $('opening').hidden = false; requestAnimationFrame(() => $('opening').classList.remove('gone')); world('opening'); }

  // --- Menu ---
  function openMenu(fast) {
    try { sessionStorage.setItem('wyrd.entered', '1'); } catch (e) { /* sem sessão: volta a mostrar a abertura */ }
    $('opening').classList.add('gone'); world('menu'); render();
    setTimeout(() => { $('menu').hidden = false; $('opening').hidden = true; }, fast ? 0 : 420);
  }
  /** Percorre os resultados de um jogador. @returns {number} total de estrelas */
  const total = (who) => { const all = store.get('scores', {}); let s = 0; for (const m in all) for (const n in all[m]) s += all[m][n][who]?.s || 0; return s; };
  function render() {
    $('who').children[0].textContent = player(); $('who').children[1].textContent = total(player()) + ' ★';
    const k = Wyrd.progress.level('saga'), at = Wyrd.sagaLevel(k), r = scores.rival(at.mode, at.n);
    $('saga').href = at.mode + '/index.html?saga=1';
    $('sagaGo').textContent = k === 1 ? 'Começar' : 'Nível ' + k;
    $('sagaNext').textContent = r ? `A bater: ${r.who}, ${scores.text(at.mode, r.v)}` : 'A seguir: ' + UI.MODES[at.mode].name;
    const box = $('modes'); box.textContent = '';
    order.map((i) => MODES[i]).forEach((m) => {
      const b = el('button'), im = el('img'); im.src = window.Medals?.[m] || art('item/emblem_' + m); im.dataset.mode = m; im.alt = '';
      b.append(im, el('b', '', UI.MODES[m].short), el('small', '', 'Nível ' + Wyrd.progress.level(m)));
      b.onclick = () => { sound.click(); openMode(m); };
      box.append(b);
    });
  }

  /** Janela por cima do menu. @returns {HTMLElement} painel onde juntar o conteúdo */
  function sheet(title, image) {
    const s = el('div', 'sheet'), p = el('div', 'panel wide'), x = el('button', 'round close', '✕');
    x.setAttribute('aria-label', 'Fechar'); x.onclick = () => { sound.click(); s.remove(); };
    s.onclick = (e) => { if (e.target === s) s.remove(); };
    if (image) { const im = el('img'); im.src = image; im.alt = ''; p.append(im); }
    p.append(x, el('h2', '', title)); s.append(p); document.body.append(s);
    return p;
  }

  /** Modo escolhido: jogar o próximo nível ou rever um já jogado e quem o fez melhor. */
  function openMode(m) {
    const p = sheet(UI.MODES[m].name, art('item/emblem_' + m)), next = Wyrd.progress.level(m), all = store.get('scores', {})[m] || {};
    p.append(el('p', '', ABOUT[m]));
    const go = button('Jogar nível ' + next, { gold: true }), detail = el('div', 'detail'); let chosen = next;
    go.onclick = () => Wyrd.leave(m + '/index.html' + (chosen === next ? '' : '?n=' + chosen));
    const list = Object.keys(all).map(Number).sort((a, b) => a - b);
    if (list.length) {
      const grid = el('div', 'levels');
      list.forEach((n) => {
        const t = scores.table(m, n), at = t.findIndex((x) => x.me);
        const b = el('button', at === 0 && t.length > 1 ? 'top' : at > 0 ? 'lost' : '', n);
        b.append(el('small', '', at < 0 ? '–' : '★'.repeat(t[at].s))); b.setAttribute('aria-label', 'Nível ' + n);
        b.onclick = () => { sound.click(); chosen = n; [...grid.children].forEach((c) => c.setAttribute('aria-pressed', c === b)); detail.replaceChildren(el('h3', '', 'Nível ' + n), UI.ranking(m, n)); go.lastChild.textContent = at < 0 ? 'Jogar nível ' + n : 'Repetir nível ' + n; };
        grid.append(b);
      });
      p.append(grid);
      requestAnimationFrame(() => { grid.scrollTop = grid.scrollHeight; });
    }
    p.append(detail, go);
  }

  /** Totais de cada pessoa, em todos os modos ou só num. @returns {{rows:object[],lost:object[]}} linhas por ordem e níveis que o jogador perdeu */
  function standings(only) {
    const all = store.get('scores', {}), who = {}, lost = [];
    for (const m of only ? [only] : MODES) for (const n in all[m] || {}) {
      const t = scores.table(m, n), at = t.findIndex((x) => x.me);
      t.forEach((x, i) => { const w = (who[x.who] = who[x.who] || { who: x.who, stars: 0, levels: 0, first: 0, me: x.me }); w.stars += x.s; w.levels++; if (!i && t.length > 1) w.first++; });
      if (at > 0) lost.push({ m, n, best: t[0] });
    }
    // Online, as contas vêm feitas do servidor: dez melhores e, se for o caso, o lugar de quem joga.
    const top = window.Service?.top, list = top && (only ? top.modos[only] : top.geral);
    if (list) { const id = Service.id(player()); return { rows: list.map((x) => ({ ...x, me: !!id && x.id === id })), lost }; }
    return { rows: Object.values(who).sort((a, b) => b.stars - a.stars || b.first - a.first || b.levels - a.levels), lost };
  }
  /** Salão: classificação geral e por jogo, níveis a reconquistar e convite. */
  function openHall() {
    Telemetry.event('hall');
    const p = sheet('Salão dos heróis', art('item/emblem_saga')), tabs = el('div', 'tabs'), body = el('div', 'hall');
    tabs.setAttribute('role', 'tablist');
    const show = (only) => {
      const { rows, lost } = standings(only); body.replaceChildren(el('h3', '', (window.Service?.top ? 'Top 10 · ' : '') + (only ? UI.MODES[only].name : 'Geral')));
      if (!rows.length) body.append(el('p', '', only ? 'Ainda ninguém terminou um nível deste jogo.' : 'Ainda ninguém terminou um nível. O primeiro lugar está livre.'));
      else {
        const list = el('ol', 'rank heroes');
        rows.forEach((w, i) => { const li = el('li', w.me ? 'me' : ''), txt = el('div'); txt.append(el('b', '', w.who), el('small', '', `${w.levels} ${w.levels === 1 ? 'nível' : 'níveis'} · ${w.first} em 1.º lugar`)); li.append(el('i', 'place p' + (w.pos || i + 1), w.pos || i + 1), txt, el('span', 'val', w.stars + ' ★')); list.append(li); });
        body.append(list);
      }
      if (lost.length) {
        const b = el('div', 'beat'); b.append(el('h3', '', 'A reconquistar'));
        lost.slice(-3).forEach((x) => { const a = el('a'); a.href = `${x.m}/index.html?n=${x.n}`; a.append(el('b', '', `${UI.MODES[x.m].short} ${x.n}`), el('span', '', `${x.best.who} · ${scores.text(x.m, x.best.v)}`)); b.append(a); });
        body.append(b);
      }
    };
    [null, ...MODES].forEach((m) => {
      const b = el('button'), im = el('img'); im.src = m ? window.Medals?.[m] || art('item/emblem_' + m) : art('item/emblem_saga'); im.alt = ''; b.append(im, el('span', '', m ? UI.MODES[m].short : 'Geral'));
      b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', !m); b.onclick = () => { sound.click(); [...tabs.children].forEach((c) => c.setAttribute('aria-selected', c === b)); show(now = m); }; tabs.append(b);
    });
    let now = null; const late = () => (body.isConnected ? show(now) : document.removeEventListener('wyrd:top', late));
    document.addEventListener('wyrd:top', late); window.Service?.sync();
    show(null); p.append(tabs, body);
    const s = button('Enviar convite', { gold: true });
    s.onclick = async () => {
      // O convite leva só o nome e os resultados de quem o envia, nunca os dos outros.
      const url = location.href.split('#')[0] + '#r=' + scores.pack(); Telemetry.event('invite');
      try { if (navigator.share) await navigator.share({ title: 'Wyrdtafl', text: player() + ' desafia-te no Wyrdtafl!', url }); else { await navigator.clipboard.writeText(url); toast('Convite copiado. Cola-o numa mensagem.'); } }
      catch (e) { if (e.name !== 'AbortError') prompt('Copia este convite:', url); }
    };
    p.append(el('p', 'note', 'Quem abrir o convite compara-se contigo.'), s);
  }
  function toast(text) { document.querySelector('.toast')?.remove(); const t = el('div', 'toast', text); t.setAttribute('role', 'status'); document.body.append(t); setTimeout(() => t.remove(), 4500); }
  /** Convite recebido: junta os resultados e limpa o endereço, para não os voltar a juntar. */
  function invite() {
    const m = location.hash.match(/^#r=([\w-]+)$/);
    if (!m) return;
    history.replaceState(null, '', location.pathname);
    const got = scores.unpack(m[1]); Telemetry.event('invited', { from: got?.who, count: got?.count });
    toast(!got ? 'Este convite não se consegue ler.' : got.count ? `${got.who} desafia-te: ${got.count} ${got.count === 1 ? 'nível' : 'níveis'} para bater.` : `${got.who} ainda não tem resultados.`);
    if (!$('menu').hidden) render();
  }

  /** Fumo a sair do logótipo: uma camada por trás das letras e outra, mais fina, pela frente. */
  function smoke() {
    const logo = document.querySelector('.logo'), puff = new Image(), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    puff.src = art('ui/fog');
    const layer = (count, alpha, first) => {
      const cv = el('canvas'), cx = cv.getContext('2d'); first ? logo.prepend(cv) : logo.append(cv);
      const born = (p, age) => Object.assign(p, { x: 0.18 + Math.random() * 0.64, age, life: 4200 + Math.random() * 3600, r: 0.07 + Math.random() * 0.08, drift: (Math.random() - 0.4) * 0.16, spin: (Math.random() - 0.5) * 1.6, warm: Math.random() < 0.35 });
      const list = Array.from({ length: count }, () => born({}, Math.random() * 7000));
      return (dt, now) => {
        const w = Math.round(cv.clientWidth), h = Math.round(cv.clientHeight);
        if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
        cx.clearRect(0, 0, w, h);
        for (const p of list) {
          if ((p.age += dt) > p.life) born(p, 0);
          const k = p.age / p.life, y = 0.8 - k * 0.7, x = p.x + p.drift * k + Math.sin(now / 1700 + p.spin * 5) * 0.025 * k, r = w * p.r * (0.55 + k * 1.7);
          cx.save(); cx.globalAlpha = alpha * Math.sin(Math.PI * Math.pow(k, 0.55)); cx.translate(x * w, y * h); cx.rotate(p.spin * k * 2); cx.drawImage(puff, -r, -r, r * 2, r * 2); cx.restore();
          // Junto às letras o fumo apanha a luz das brasas.
          if (p.warm && k < 0.3) { const g = cx.createRadialGradient(x * w, y * h, 0, x * w, y * h, r * 0.6); g.addColorStop(0, `rgba(255,140,50,${1.4 * alpha * (1 - k / 0.3)})`); g.addColorStop(1, 'rgba(255,120,30,0)'); cx.fillStyle = g; cx.fillRect(x * w - r, y * h - r, r * 2, r * 2); }
        }
      };
    };
    const back = layer(20, 0.24, true), front = layer(8, 0.1);
    let last = performance.now();
    puff.onload = () => (function frame(now) { if (!calm) requestAnimationFrame(frame); if (now - last < 30 && !calm) return; const dt = Math.min(80, Math.max(0, now - last)); last = now; if (document.hidden || $('opening').hidden) return; back(dt, now); front(dt, now); })(performance.now());
  }
  smoke();

  $('who').onclick = () => { sound.click(); openOpening(true); };
  $('hall').onclick = () => { sound.click(); openHall(); };
  Wyrd.wireSound($('sound')); document.querySelectorAll('.full').forEach(Wyrd.wireFull);
  let entered = false; try { entered = !!sessionStorage.getItem('wyrd.entered'); } catch (e) { /* sem sessão */ }
  // Quem volta de um jogo vai direto ao menu; a abertura é só para quem chega.
  if (entered && player()) { $('opening').hidden = true; openMenu(true); } else openOpening();
  invite(); addEventListener('hashchange', invite);
  addEventListener('pageshow', (e) => { if (e.persisted && !$('menu').hidden) { document.querySelector('.sheet')?.remove(); render(); } });
})();
