// Ligação ao serviço do teste (servico/): onde está e a classificação online. Sem rede, ou fora da página publicada, o jogo usa só o que tem.
(function () {
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem('wyrd.' + k)) ?? d; } catch (e) { return d; } };
  const write = (k, v) => { try { localStorage.setItem('wyrd.' + k, JSON.stringify(v)); } catch (e) { /* sem espaço ou janela privada: joga-se na mesma */ } };
  const random = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');
  // Só a página publicada fala com o serviço, para as experiências no computador não se misturarem com o teste. Para experimentar o
  // serviço local: localStorage['wyrd.service'] = '"http://localhost:7071/api/"'.
  const url = location.hostname === 'skimiforow.github.io' ? 'https://func-wyrdteste7k2.azurewebsites.net/api/' : read('service', '');
  // Número ao acaso deste telemóvel. É também o que prova que um resultado é dele: nunca se mostra a ninguém.
  let install = read('install', null); if (!install) { install = random(); write('install', install); }
  let top = url ? read('top', null) : null, busy = false, again = false;

  const post = (path, body) => fetch(url + path, { method: 'POST', body: JSON.stringify({ install, ...body }) });
  /** Fica por enviar até o servidor confirmar. @param {string} who Jogador. @param {string} mode Modo. @param {number} n Nível. */
  function pending(who, mode, n) { if (!url) return; const p = read('pending', []), k = [who, mode, n].join('|'); if (!p.includes(k)) write('pending', p.concat(k)); }
  /** Tira uma pessoa da classificação; sem rede, fica para a próxima. @param {string} who Jogador. */
  function erase(who) { write('pending', read('pending', []).filter((k) => !k.startsWith(who + '|'))); if (!url) return; write('erase', read('erase', []).filter((x) => x !== who).concat(who)); sync(); }
  /** Envia os resultados por enviar e traz a classificação. Avisa a página com o acontecimento "wyrd:top". */
  async function sync() {
    if (!url) return; if (busy) { again = true; return; }
    busy = true;
    try {
      // Resultados de antes de haver classificação online: seguem uma vez.
      if (!read('sentAll', false)) { const all = read('scores', {}), names = read('names', []); for (const m in all) for (const n in all[m]) for (const who in all[m][n]) if (names.includes(who)) pending(who, m, n); write('sentAll', true); }
      // Apagar vem antes: se alguém criou outra vez o mesmo nome, os resultados novos ficam.
      for (const who of read('erase', [])) { const r = await post('pontos', { who, apagar: true, rows: [] }); if (!r.ok && r.status !== 400) throw new Error('apagar ' + r.status); write('erase', read('erase', []).filter((x) => x !== who)); const ids = read('ids', {}); delete ids[who]; write('ids', ids); }
      const byWho = {}; for (const k of read('pending', [])) { const [who, m, n] = k.split('|'); (byWho[who] = byWho[who] || []).push([k, m, Number(n)]); }
      for (const who in byWho) for (let i = 0; i < byWho[who].length; i += 100) {
        const part = byWho[who].slice(i, i + 100), all = read('scores', {}), sent = {}, rows = [];
        for (const [k, m, n] of part) { const r = all[m]?.[n]?.[who]; if (r) rows.push({ m, n, v: r.v, t: r.t, s: r.s }); sent[k] = JSON.stringify(r); }
        const r = await post('pontos', { who, rows }); if (!r.ok && r.status !== 400) throw new Error('pontos ' + r.status); // 400: nunca ia ser aceite, não vale a pena insistir
        if (r.ok) { const ids = read('ids', {}); ids[who] = (await r.json()).id; write('ids', ids); }
        const now = read('scores', {}); // um recorde feito durante o envio continua por enviar
        write('pending', read('pending', []).filter((k) => { if (!(k in sent)) return true; const [w, m, n] = k.split('|'); return JSON.stringify(now[m]?.[n]?.[w]) !== sent[k]; }));
      }
      const id = read('ids', {})[read('player', '')] || '', r = await fetch(url + 'top?eu=' + id); if (!r.ok) throw new Error('top ' + r.status);
      top = await r.json(); write('top', top); document.dispatchEvent(new Event('wyrd:top'));
    } catch (e) { /* sem rede: fica por enviar e mostra-se a última classificação conhecida */ }
    busy = false; if (again) { again = false; sync(); }
  }
  window.Service = {
    url, install, post, pending, erase, sync,
    /** @returns {object|null} última classificação recebida */
    get top() { return top; },
    /** Número público do jogador na classificação, ou undefined. */
    id: (who) => read('ids', {})[who],
  };
  addEventListener('load', sync); addEventListener('online', sync);
})();
