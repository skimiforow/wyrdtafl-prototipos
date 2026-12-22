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
  function openLog(game) {
    let lastTouch = Date.now();
    const bump = (key, by = 1) => {
      const all = store.get('log', {}), k = [player() || '?', game, day()].join('|');
      const row = all[k] || {};
      row[key] = (row[key] || 0) + by;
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

  let ctx = null;
  /** Nota curta sintetizada, para não haver ficheiros de som. */
  function tone(freq, dur = 0.12, type = 'triangle', gain = 0.12, slide = 1) {
    if (!store.get('sound', true)) return;
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume();
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime;
      o.type = type; o.frequency.setValueAtTime(freq, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
      g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur);
    } catch (e) { /* sem som */ }
  }
  const scale = [0, 2, 3, 5, 7, 9, 10];
  const sound = {
    tone,
    /** Nota de uma escala menor: passos seguidos soam a melodia que sobe. */
    step: (i) => tone(196 * Math.pow(2, (scale[i % 7] + 12 * Math.floor((i % 21) / 7)) / 12), 0.14),
    win: () => [0, 2, 4, 7].forEach((s, k) => setTimeout(() => sound.step(s + 7), k * 110)),
    no: () => tone(120, 0.12, 'square', 0.05, 0.7),
    thud: () => tone(90, 0.18, 'sine', 0.3, 0.5),
  };
  const buzz = (ms) => { if (store.get('sound', true) && navigator.vibrate) navigator.vibrate(ms); };
  document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend() : ctx.resume(); });

  const MODES = ['fio', 'avalanche'];
  /**
   * Modo de um nível da Saga: mistura fixa (igual para todos), nunca com três seguidos iguais.
   * @param {number} k Nível da Saga. @returns {{mode:string,n:number}} modo e nível dentro desse modo.
   */
  function sagaLevel(k) {
    const count = {}, last = [];
    let mode, seed = 41;
    for (let i = 1; i <= k; i++) {
      seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
      const free = MODES.filter((m) => !(last[0] === m && last[1] === m));
      mode = free[(seed >>> 16) % free.length];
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
    const k = progress.level('saga'), log = openLog(key), at = sagaLevel(k);
    const goto = (j) => location.replace('../' + sagaLevel(j).mode + '/index.html?saga=1');
    if (saga && at.mode !== mode) goto(k);
    const skip = document.getElementById('skip');
    if (saga && skip) {
      skip.hidden = false;
      // Guarda-se o tipo de nível saltado: é o sinal mais direto de que um modo não agrada.
      skip.onclick = () => { log.bump('skip_' + mode); progress.setLevel('saga', k + 1); goto(k + 1); };
    }
    return {
      saga, log,
      // ?n=12 abre um nível à escolha, para testar.
      first: Number(q.get('n')) || (saga ? at.n : progress.level(mode)),
      title: (n) => (saga ? 'Saga · ' + k : 'Nível ' + n),
      won: (n) => { log.bump('won'); if (saga) log.bump('won_' + mode); progress.setLevel(key, Math.max(progress.level(key), (saga ? k : n) + 1)); },
      next: (n, load) => (saga ? goto(k + 1) : load(n + 1)),
    };
  }

  window.Wyrd = { sagaLevel, session, store, day, player, openLog, progress, sound, buzz };
})();
