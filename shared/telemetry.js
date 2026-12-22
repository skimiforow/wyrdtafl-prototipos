// Registo do teste: o que se jogou, em que aparelho e como correu. Serve só para quem faz o teste e nunca aparece na aplicação.
// Fica numa fila no telemóvel e segue para o serviço (servico/) no fim de cada nível. Só a página publicada envia: experiências no
// computador não se misturam com os dados do teste.
// Não recolhe localização, contactos nem identificadores do sistema: o aparelho é um número ao acaso criado aqui.
(function () {
  const ENDPOINT = 'https://func-wyrdteste7k2.azurewebsites.net/api/recolha', SEND = location.hostname === 'skimiforow.github.io', VERSION = 5, MAX = 3000;
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem('wyrd.' + k)) ?? d; } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem('wyrd.' + k, JSON.stringify(v)); } catch (e) { /* sem espaço ou janela privada: o jogo não pode parar por causa do registo */ } };
  const random = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
  let install = read('install', null); if (!install) { install = random(); write('install', install); }
  // Uma visita atravessa as várias páginas do jogo.
  let visit; try { visit = sessionStorage.getItem('wyrd.visit') || random(); sessionStorage.setItem('wyrd.visit', visit); } catch (e) { visit = random(); }

  /** Acrescenta um acontecimento à fila. @param {string} type Tipo. @param {object} data Pormenores. */
  function event(type, data = {}) {
    const q = read('queue', []); q.push({ id: random(), t: Date.now(), type, who: read('player', ''), visit, ...data });
    write('queue', q.slice(-MAX)); // cheia, perde-se o mais antigo
  }

  /** Características do aparelho que explicam lentidão ou problemas de ecrã. */
  async function device() {
    const n = navigator, d = { ua: n.userAgent, lang: n.language, zone: Intl.DateTimeFormat().resolvedOptions().timeZone, screen: `${screen.width}x${screen.height}`, view: `${innerWidth}x${innerHeight}`, dpr: devicePixelRatio, touch: n.maxTouchPoints, cores: n.hardwareConcurrency, memory: n.deviceMemory, net: n.connection?.effectiveType, installed: matchMedia('(display-mode: standalone)').matches, calm: matchMedia('(prefers-reduced-motion: reduce)').matches };
    try { Object.assign(d, await n.userAgentData.getHighEntropyValues(['model', 'platformVersion'])); delete d.brands; } catch (e) { /* Safari e Firefox não dizem o modelo */ }
    try { const gl = document.createElement('canvas').getContext('webgl2'), x = gl.getExtension('WEBGL_debug_renderer_info'); d.gpu = gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER); gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch (e) { d.gpu = 'sem WebGL2'; }
    return d;
  }

  // --- Nível em curso ---
  /** Resolução em uso; cada modo mostra-a à sua maneira, e o registo nunca pode parar o jogo. */
  function sharpness() { try { const s = window.__test?.stats; return (typeof s === 'function' ? s() : s)?.ratio; } catch (e) { return undefined; } }
  let level = null, last = 0;
  /** Começa a medir um nível. Se havia outro por acabar, fica registado como abandonado ou recomeçado. */
  function start(mode, n, saga) { stop('left'); level = { mode, n, saga: saga || undefined, from: performance.now(), hidden: 0, first: null, taps: 0, frames: 0, slow: 0, worst: 0, sum: 0 }; }
  /** Fecha o nível. @param {string} how 'won', 'lost', 'skip' ou 'left'. @param {object} rec Resultado, se houver. */
  function stop(how, rec) {
    if (!level) return; const l = level; level = null;
    event('level', { mode: l.mode, n: l.n, saga: l.saga, end: how, ms: Math.round(performance.now() - l.from - l.hidden), firstTouch: l.first, taps: l.taps, hints: l.hints, undos: l.undos, restarts: l.restarts, rotations: l.rotations, fps: l.sum ? Math.round((l.frames * 1000) / l.sum) : null, slowFrames: l.slow, worstFrame: Math.round(l.worst), ratio: sharpness(), sound: read('sound', true), v: rec?.v, stars: rec?.s });
    flush(); // nível a nível: quem fecha a aplicação de repente perde no máximo o que estava a jogar
  }
  const count = (key) => { if (level) level[key] = (level[key] || 0) + 1; };
  addEventListener('pointerdown', (e) => {
    if (!level) return;
    if (level.first == null) level.first = Math.round(performance.now() - level.from);
    level.taps++; const id = e.target.closest?.('button')?.id; if (id === 'clear') count('restarts'); if (id === 'undo') count('undos');
  }, true);
  (function pace(now) { requestAnimationFrame(pace); const d = now - last; last = now; if (level && !document.hidden && d > 0 && d < 1000) { level.frames++; level.sum += d; if (d > 50) level.slow++; if (d > level.worst) level.worst = d; } })(0);

  // --- Visita, erros e envio ---
  let away = 0, errors = 0, leaving = false;
  document.addEventListener('visibilitychange', () => { if (leaving) return; /* mudar de página não é uma pausa */ if (document.hidden) { away = performance.now(); event('pause'); flush(); } else { if (level) level.hidden += performance.now() - away; event('resume', { ms: Math.round(performance.now() - away) }); } });
  addEventListener('pagehide', () => { leaving = true; stop('left'); flush(); }); addEventListener('pageshow', () => { leaving = false; });
  const fail = (m, where) => { if (errors++ < 10) event('error', { message: String(m).slice(0, 300), where: String(where || '').slice(0, 200), page: location.pathname }); };
  addEventListener('error', (e) => fail(e.message, `${e.filename}:${e.lineno}`)); addEventListener('unhandledrejection', (e) => fail(e.reason?.message || e.reason, e.reason?.stack));
  /** Envia a fila e só apaga o que o servidor confirmou. Vai como texto simples para o browser não fazer um pedido prévio, que se perdia ao fechar a página. */
  async function flush() {
    if (!SEND) return; const q = read('queue', []).slice(0, 200); if (!q.length) return;
    try { const r = await fetch(ENDPOINT, { method: 'POST', keepalive: q.length < 60, body: JSON.stringify({ install, version: VERSION, events: q }) }); if (r.ok) { const sent = new Set(q.map((e) => e.id)); write('queue', read('queue', []).filter((e) => !sent.has(e.id))); } } catch (e) { /* sem rede: fica para a próxima */ }
  }
  addEventListener('load', async () => {
    const nav = performance.getEntriesByType('navigation')[0]; event('page', { page: location.pathname.split('/').slice(-2).join('/'), load: nav ? Math.round(nav.loadEventStart) : null, version: VERSION });
    // O aparelho regista-se uma vez por visita: não muda entre páginas.
    if (read('deviceVisit', '') !== visit) { write('deviceVisit', visit); event('device', await device()); }
    flush();
  });
  window.Telemetry = { event, start, stop, count, flush, on: SEND };
})();
