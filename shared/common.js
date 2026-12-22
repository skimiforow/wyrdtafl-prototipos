// Partes comuns aos protótipos: jogador, registo de uso, progresso, sons e vibração.
// Tudo fica no telemóvel (localStorage). Nada é enviado para lado nenhum.
(function () {
  // Se o browser não deixar gravar (janela privada, ficheiro aberto diretamente), joga-se na mesma.
  const mem = {};
  const store = {
    get(k, d) { try { const v = localStorage.getItem('wyrd.' + k); return v == null ? (k in mem ? mem[k] : d) : JSON.parse(v); } catch (e) { return k in mem ? mem[k] : d; } },
    set(k, v) { mem[k] = v; try { localStorage.setItem('wyrd.' + k, JSON.stringify(v)); } catch (e) { /* fica em memória */ } },
  };
  const day = (t = Date.now()) => { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const player = () => store.get('player', '');

  /**
   * Abre o registo de um jogo: conta aberturas, tempo ativo, níveis e contadores por dia.
   * O tempo só conta com o ecrã visível e um toque nos últimos 30 s, para um telemóvel esquecido não contar.
   * @param {string} game 'fio' ou 'avalanche'.
   */
  const T = window.Telemetry; // opcional: os testes e o painel correm sem ele
  function openLog(game) {
    let lastTouch = Date.now();
    const bump = (key, by = 1) => {
      const all = store.get('log', {}), k = [player() || '?', game, day()].join('|');
      const row = all[k] || {};
      row[key] = (row[key] || 0) + by;
      if (T) { if (key === 'lost') T.stop('lost'); else if (key.startsWith('skip_')) T.stop('skip'); else if (key === 'hints' || key === 'rotations') T.count(key); }
      all[k] = row;
      store.set('log', all);
    };
    addEventListener('pointerdown', () => { lastTouch = Date.now(); }, true);
    setInterval(() => { if (!document.hidden && Date.now() - lastTouch < 30000) bump('seconds', 5); }, 5000);
    // Uma abertura é uma visita: voltar ao fim de 30 minutos conta, mudar de nível não.
    const seen = store.get('seen', {}), id = player() + '|' + game;
    if (!(Date.now() - (seen[id] || 0) < 1800000)) bump('opens');
    const mark = () => { const s = store.get('seen', {}); s[id] = Date.now(); store.set('seen', s); };
    mark(); addEventListener('pointerdown', mark, true);
    return { bump };
  }

  const progress = {
    level: (game) => store.get('level.' + (player() || '?') + '.' + game, 1),
    setLevel: (game, n) => store.set('level.' + (player() || '?') + '.' + game, n),
  };

  /**
   * Resultados por nível e por jogador. Guarda-se só o melhor de cada um.
   * Registo: v = valor que conta (segundos, jogadas ou pontos), t = tempo em ms (desempate), s = estrelas.
   */
  const LOWER = { fio: true, brasas: true, jarls: true, drakkar: true, avalanche: false };
  const better = (mode, a, b) => !b || (a.v === b.v ? a.t < b.t : LOWER[mode] ? a.v < b.v : a.v > b.v);
  const scores = {
    /** Junta um resultado. @returns {boolean} true se é o melhor desta pessoa neste nível */
    put(mode, n, rec, who = player() || 'Viajante') {
      const all = store.get('scores', {}), row = ((all[mode] = all[mode] || {})[n] = all[mode][n] || {}), old = row[who], win = better(mode, rec, old);
      // As estrelas e o valor podem vir de tentativas diferentes: nunca se perde uma estrela por ir mais depressa.
      row[who] = Object.assign({}, win ? rec : old, { s: Math.max(rec.s, old ? old.s : 0) });
      store.set('scores', all);
      // Só vai para a classificação online quem joga neste telemóvel, não os resultados que chegaram num convite.
      if (who === player()) { window.Service?.pending(who, mode, n); window.Service?.sync(); }
      return win;
    },
    /** Classificação de um nível, do melhor para o pior. @returns {{who:string,v:number,t:number,s:number,me:boolean}[]} */
    table(mode, n) {
      const row = (store.get('scores', {})[mode] || {})[n] || {}, me = player() || 'Viajante', top = window.Service?.top, mine = store.get('names', []);
      // Com classificação online, os daqui vêm do telemóvel (sempre atuais) e os outros do servidor.
      const here = Object.keys(row).filter((who) => !top || who === me || mine.includes(who)), ids = here.map((who) => window.Service?.id(who));
      const others = ((top?.niveis[mode] || {})[n] || []).filter((x) => !ids.includes(x.id));
      return here.map((who) => Object.assign({ who, me: who === me }, row[who])).concat(others.map((x) => ({ ...x, me: false }))).sort((a, b) => (better(mode, a, b) ? -1 : 1));
    },
    /** Melhor resultado dos outros, para mostrar quem há a bater. */
    rival(mode, n) { return scores.table(mode, n).find((x) => !x.me) || null; },
    /** Lugar do jogador num nível: 0 sem resultado, 1 a 10, ou 11 para "fora dos dez primeiros" (o servidor só manda dez). */
    place(mode, n) { const at = scores.table(mode, n).findIndex((x) => x.me); return Math.min(at, 10) + 1; },
    /** Valor por extenso. */
    text(mode, v) { return mode === 'avalanche' ? v.toLocaleString('pt-PT') + ' pts' : mode === 'drakkar' ? v + (v === 1 ? ' jogada' : ' jogadas') : Math.floor(v / 60) + ':' + String(v % 60).padStart(2, '0'); },
    /** Resultados do jogador atual num texto curto, para enviar noutro telemóvel dentro de um endereço. */
    pack() {
      const me = player(), all = store.get('scores', {}), s = {};
      for (const m in all) for (const n in all[m]) if (all[m][n][me]) { const x = all[m][n][me]; (s[m] = s[m] || {})[n] = [x.v, x.t, x.s]; }
      return btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify({ n: me, s })))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    },
    /**
     * Junta os resultados recebidos num endereço. O texto vem de fora: só entram números dentro dos limites.
     * @returns {{who:string,count:number}|null} null se o texto não presta
     */
    unpack(text) {
      try {
        const raw = atob(text.replace(/-/g, '+').replace(/_/g, '/')), d = JSON.parse(new TextDecoder().decode(Uint8Array.from(raw, (c) => c.charCodeAt(0))));
        const who = String(d.n || '').replace(/\|/g, '').trim().slice(0, 16);
        if (!who || who === '__proto__') return null;
        let count = 0;
        for (const m of MODES) for (const n in (d.s && d.s[m]) || {}) {
          const [v, t, st] = d.s[m][n], k = Number(n);
          if (![v, t, st, k].every(Number.isFinite) || k < 1 || k > 9999 || v < 0 || v > 1e7 || t < 0) continue;
          scores.put(m, k, { v, t, s: Math.min(3, Math.max(1, Math.round(st))) }, who); count++;
        }
        return { who, count };
      } catch (e) { return null; }
    },
  };

  /** Muda de página com um escurecer curto. @param {boolean} replace true para não deixar rasto no botão voltar. */
  function leave(url, replace) {
    document.body.classList.add('leaving');
    setTimeout(() => (replace ? location.replace(url) : (location.href = url)), 240);
  }
  addEventListener('pageshow', () => document.body.classList.remove('leaving'));
  document.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('a[href]'); if (a && !a.target && !e.defaultPrevented && !a.getAttribute('href').startsWith('#')) { e.preventDefault(); sound.click(); leave(a.href); } });

  let ctx = null;
  const samples = {}, BASE = new URL('../art/sfx/', document.currentScript.src).href;
  const audio = () => { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); return ctx; };
  /**
   * Toca um som gravado (art/sfx). O primeiro pedido carrega-o; os seguintes saem logo.
   * @param {string} name Ficheiro sem extensão. @param {number} vol Volume. @param {number} rate Velocidade (tom).
   */
  function play(name, vol = 0.6, rate = 1) {
    if (!store.get('sound', true)) return;
    try {
      const c = audio();
      samples[name] = samples[name] || fetch(BASE + name + '.mp3').then((r) => r.arrayBuffer()).then((b) => c.decodeAudioData(b));
      const asked = c.currentTime;
      samples[name].then((buf) => {
        if (c.currentTime - asked > 0.6) return; // chegou tarde demais: um som fora de tempo é pior do que nenhum
        const src = c.createBufferSource(), g = c.createGain();
        src.buffer = buf; src.playbackRate.value = rate; g.gain.value = vol;
        src.connect(g).connect(c.destination); src.start();
      }).catch(() => {});
    } catch (e) { /* sem som */ }
  }
  /** Nota curta sintetizada, para melodias que sobem com o progresso. */
  function tone(freq, dur = 0.12, type = 'triangle', gain = 0.12, slide = 1) {
    if (!store.get('sound', true)) return;
    try {
      const c = audio(), o = c.createOscillator(), g = c.createGain(), t = c.currentTime;
      o.type = type; o.frequency.setValueAtTime(freq, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
      g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur);
    } catch (e) { /* sem som */ }
  }
  const scale = [0, 2, 3, 5, 7, 9, 10];
  const sound = {
    play, tone,
    /** Nota de uma escala menor: passos seguidos soam a melodia que sobe. */
    step: (i) => { tone(196 * Math.pow(2, (scale[i % 7] + 12 * Math.floor((i % 21) / 7)) / 12), 0.16, 'triangle', 0.09); play(i % 2 ? 'put1' : 'put2', 0.22, 1.15 + (i % 7) * 0.05); },
    win: () => play('win', 0.7), no: () => play('button', 0.5, 0.6), thud: () => play('stone', 0.4, 0.8), click: () => play('button', 0.5),
  };
  const buzz = (ms) => { if (store.get('sound', true) && navigator.vibrate) navigator.vibrate(ms); };
  document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend() : ctx.resume(); });

  const FIRST_MODES = ['fio', 'avalanche'], MODES = ['fio', 'avalanche', 'brasas', 'jarls', 'drakkar'];
  /**
   * Nível da Saga a partir do qual este jogador recebe todos os modos. Quem já ia a meio quando entrou
   * os modos novos mantém os níveis que já fez; sem isto a mistura mudava e repetiam-se níveis.
   */
  function mixStart() {
    const key = 'sagaMix.' + (player() || '?');
    let from = store.get(key, 0);
    if (!from) { from = progress.level('saga'); store.set(key, from); }
    return from;
  }
  /**
   * Modo de um nível da Saga: mistura fixa (igual para todos os que começam agora), com cada modo uma vez em cada grupo de cinco níveis.
   * @param {number} k Nível da Saga. @returns {{mode:string,n:number}} modo e nível dentro desse modo.
   */
  function sagaLevel(k) {
    const count = {}, last = [], from = mixStart();
    let mode, seed = 41, bag = [];
    const roll = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 16) % n; };
    for (let i = 1; i <= k; i++) {
      if (i < from) {
        const free = FIRST_MODES.filter((m) => !(last[0] === m && last[1] === m));
        mode = free[roll(free.length)];
      } else {
        // Saco com um nível de cada modo: a ordem surpreende, mas nenhum modo desaparece muito tempo.
        if (!bag.length) bag = MODES.slice();
        const free = bag.filter((m) => m !== last[0]);
        mode = free.length ? free[roll(free.length)] : bag[0];
        bag.splice(bag.indexOf(mode), 1);
      }
      last.unshift(mode); last.length = 2;
      count[mode] = (count[mode] || 0) + 1;
    }
    return { mode, n: count[mode] };
  }

  /**
   * Liga um ecrã de jogo à Saga ou ao modo solto, conforme o endereço (?saga=1).
   * @param {string} mode Modo deste ecrã.
   * @returns {{saga:boolean,first:number,title:Function,won:Function,next:Function,log:object}}
   */
  function session(mode) {
    const q = new URLSearchParams(location.search), saga = q.has('saga'), key = saga ? 'saga' : mode;
    // Repetição escolhida no mapa (?n=5&mapa=saga&k=7): não mexe no progresso e, no fim, volta ao mapa nesse nível.
    const map = [...MODES, 'saga'].includes(q.get('mapa')) ? q.get('mapa') : '', spot = Number(q.get('k')) || 0;
    const k = progress.level('saga'), log = openLog(key), at = sagaLevel(k);
    const goto = (j) => leave('../' + sagaLevel(j).mode + '/index.html?saga=1', true);
    if (saga && at.mode !== mode) location.replace('../' + at.mode + '/index.html?saga=1');
    const skip = document.getElementById('skip');
    if (saga && skip) {
      skip.hidden = false;
      // Guarda-se o tipo de nível saltado: é o sinal mais direto de que um modo não agrada.
      skip.onclick = () => { log.bump('skip_' + mode); progress.setLevel('saga', k + 1); goto(k + 1); };
    }
    return {
      saga, log, replay: !!map,
      // ?n=12 abre um nível à escolha, para testar.
      first: Number(q.get('n')) || (saga ? at.n : progress.level(mode)),
      // Cada ecrã pede o título ao abrir um nível: é aí que o registo do teste começa a contar.
      title: (n) => { T?.start(mode, n, saga ? k : 0); return saga ? 'Saga · ' + k : map === 'saga' && spot ? 'Saga · ' + spot : 'Nível ' + n; },
      won: (n, rec) => { T?.stop('won', rec); if (rec) scores.put(mode, n, rec); log.bump('won'); if (saga) log.bump('won_' + mode); if (!map) progress.setLevel(key, Math.max(progress.level(key), (saga ? k : n) + 1)); },
      next: (n, load) => (map ? leave(`../index.html#mapa=${map}:${spot}`) : saga ? goto(k + 1) : load(n + 1)),
    };
  }

  /** @param {number} ms Duração. @returns {string} por extenso, para o ecrã de vitória */
  function duration(ms) { const s = Math.round(ms / 1000); return s < 60 ? s + ' segundos' : Math.floor(s / 60) + ' min ' + (s % 60) + ' s'; }
  /** Liga o botão de som de um ecrã. @param {HTMLElement} btn */
  function wireSound(btn) {
    const label = () => { btn.textContent = '♪'; btn.classList.toggle('mute', !store.get('sound', true)); };
    btn.onclick = () => { store.set('sound', !store.get('sound', true)); label(); };
    label();
  }

  /** Apaga um perfil deste telemóvel e pede ao servidor que o tire da classificação. @param {string} who Nome. */
  function forget(who) {
    const all = store.get('scores', {}), log = store.get('log', {}), seen = store.get('seen', {}), mine = (k) => k.startsWith(who + '|');
    for (const m in all) for (const n in all[m]) delete all[m][n][who];
    for (const o of [log, seen]) for (const k in o) if (mine(k)) delete o[k];
    store.set('scores', all); store.set('log', log); store.set('seen', seen); store.set('names', store.get('names', []).filter((n) => n !== who));
    for (const g of [...MODES, 'saga']) localStorage.removeItem('wyrd.level.' + who + '.' + g);
    localStorage.removeItem('wyrd.sagaMix.' + who);
    if (store.get('player', '') === who) store.set('player', '');
    window.Service?.erase(who);
  }

  // --- Escala ---
  /**
   * Tamanho dos painéis (--z), do que rodeia o altar (--zg) e do menu (--zm). Ao alto o desenho é para 430x900 e um telemóvel fica como está;
   * deitado há menos altura e mais largura, por isso o menu e os botões têm outra medida de referência.
   */
  function fit() {
    const w = innerWidth, h = innerHeight, wide = w / h >= 1.1, css = document.documentElement.style, set = (n, v, min, max) => css.setProperty(n, Math.min(max, Math.max(min, v)).toFixed(3));
    const k = Math.min(w, h) < 560 ? 1 : Math.min(w / 430, h / 900);
    set('--z', wide && h < 560 ? h / 500 : k, wide ? 0.76 : 1, 2.2); set('--zg', wide ? Math.min(w / 1130, h / 600) : k, wide ? 0.72 : 1, 2.2); set('--zm', wide ? Math.min(w / 1010, h / 590) : k, wide ? 0.55 : 0.75, 2.2);
  }
  fit(); addEventListener('resize', fit);

  // --- Ecrã inteiro ---
  // O browser sai do ecrã inteiro ao mudar de página e só o deixa pedir num toque: guarda-se a escolha e pede-se outra vez no primeiro.
  const enterFull = () => document.documentElement.requestFullscreen({ navigationUI: 'hide' }).then(() => store.set('full', true), () => {}); // recusado, não fica guardado
  // Instalado como app já abre sem as barras do browser: não há nada a pedir nem botão a mostrar.
  const canFull = document.fullscreenEnabled && !(matchMedia('(display-mode: fullscreen)').matches && !document.fullscreenElement);
  if (canFull) {
    addEventListener('pointerup', (e) => { if (e.target.closest?.('.full')) return; if (store.get('full', false) && !document.fullscreenElement) enterFull(); }, true); // em todos os toques: logo a seguir a mudar de página o primeiro pedido pode ser recusado
    // Sair pelo gesto do sistema também conta como escolha. A espera distingue-o de uma mudança de página, onde isto já não chega a correr.
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) setTimeout(() => { if (!document.fullscreenElement) store.set('full', false); }, 400); });
  }
  /** Ecrã inteiro ao entrar no jogo, exceto para quem já escolheu sair dele. Tem de ser chamada dentro de um toque. */
  const autoFull = () => { if (canFull && !document.fullscreenElement && store.get('full', true)) enterFull(); };
  /** Liga um botão de ecrã inteiro; esconde-o onde o browser não deixa (iPhone). @param {HTMLElement} btn Botão. */
  function wireFull(btn) {
    btn.hidden = !canFull;
    const label = () => { const on = !!document.fullscreenElement; btn.setAttribute('aria-label', on ? 'Sair do ecrã inteiro' : 'Ecrã inteiro'); btn.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${on ? 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5' : 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'}"/></svg>`; };
    btn.addEventListener('click', () => { if (document.fullscreenElement) { store.set('full', false); document.exitFullscreen(); } else enterFull(); });
    document.addEventListener('fullscreenchange', label); label();
  }
  window.Wyrd = { MODES, scores, leave, sagaLevel, session, duration, wireSound, wireFull, autoFull, forget, store, day, player, openLog, progress, sound, buzz };
})();
